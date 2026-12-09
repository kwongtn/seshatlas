// M11 parallel claims in oauth/: since the async conversion another request can run at every await, so a check and the
// write that depends on it must be one statement or one transaction. Each test forces the interleaving (requests started
// in one tick, or a write injected just before the rotation transaction) and expects what a serial order gives.
import type { GrantableScope } from '@seshatlas/core';
import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  auditEvents,
  clientScopeUsage,
  oauthClients,
  oauthGrants,
  oauthTokens,
  permissionRequests,
} from '../db/schema.js';
import { type TestServer, testServer } from '../test/harness.js';
import { oauthState } from './issuer.js';
import { recordPermissionRequest, recordScopeUse, setClientScopes } from './permissions.js';
import { SlidingWindow } from './ratelimit.js';
import {
  authorize,
  connect,
  exchange,
  expectErrorPage,
  expectOAuthError,
  grantCode,
  pkce,
  REDIRECT,
  refresh,
  register,
} from './testing.js';

let srv: TestServer;
let proxied: TestServer;
beforeAll(async () => {
  srv = await testServer();
  await srv.client.setup();
  proxied = await testServer({ SESHATLAS_TRUST_PROXY: 'true' });
}, 60_000);
afterAll(async () => {
  await srv.close();
  await proxied.close();
});

const db = () => srv.ctx.db;
const audits = async (s: TestServer, action: string, clientId?: string) =>
  (
    await s.ctx.db.rows(
      s.ctx.db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.action, action),
            clientId === undefined ? undefined : eq(auditEvents.target_id, clientId),
          ),
        ),
    )
  ).length;
const grantOf = async (clientId: string) =>
  await db().row(db().select().from(oauthGrants).where(eq(oauthGrants.client_id, clientId)));
const liveTokens = async (clientId: string) =>
  (
    await db().rows(
      db()
        .select()
        .from(oauthTokens)
        .where(and(eq(oauthTokens.client_id, clientId), isNull(oauthTokens.revoked_ms))),
    )
  ).length;

/** Runs `between` once, just before the next root `db.tx` goes ahead (in a refresh: the rotation transaction). */
function beforeNextTx(between: () => Promise<unknown>) {
  const real = srv.ctx.db.tx.bind(srv.ctx.db);
  const hook = { fired: false, restore: () => spy.mockRestore() };
  const spy = vi.spyOn(srv.ctx.db, 'tx').mockImplementation(async (fn, opts) => {
    if (!hook.fired) {
      hook.fired = true; // first: `between`'s own transactions come back through this spy
      await between();
    }
    return await real(fn, opts);
  });
  return hook;
}

/** Runs `between` once, just before the next root `db.exec` goes ahead (in a code exchange: the claim of the code). */
function beforeNextExec(between: () => Promise<unknown>) {
  const real = srv.ctx.db.exec.bind(srv.ctx.db);
  const hook = { fired: false, restore: () => spy.mockRestore() };
  const spy = vi.spyOn(srv.ctx.db, 'exec').mockImplementation(async (q) => {
    if (!hook.fired) {
      hook.fired = true; // first: `between`'s own statements come back through this spy
      await between();
    }
    return await real(q);
  });
  return hook;
}

const revoke = (clientId: string, tok: string) =>
  srv.app.request('/oauth/revoke', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, token: tok }).toString(),
  });

describe('refresh token rotation (H-H2-01)', () => {
  it('8 refreshes of one token in one tick: one pair, the rest invalid_grant, one reuse revokes the grant', async () => {
    const g = await connect(srv, srv.client, { name: 'Parallel' });
    const res = await Promise.all(
      Array.from({ length: 8 }, () => refresh(srv.app, g.client_id, g.refresh_token)),
    );
    expect(res.map((r) => r.status).sort()).toEqual([200, 400, 400, 400, 400, 400, 400, 400]);
    for (const r of res.filter((x) => x.status !== 200))
      await expectOAuthError(r, 400, 'invalid_grant');
    // Serial order: the second refresh is a reuse (revokes the grant and the winner's pair), the rest meet a revoked grant.
    expect((await grantOf(g.client_id))?.revoked_ms).not.toBeNull();
    expect(await liveTokens(g.client_id)).toBe(0);
    expect(await audits(srv, 'oauth.refresh_reuse', g.client_id)).toBe(1);
  });

  it('a revoke committed while the refresh is under way wins: invalid_grant, no live token, no reuse alarm', async () => {
    const g = await connect(srv, srv.client, { name: 'Revoked' });
    const hook = beforeNextTx(async () => {
      expect((await revoke(g.client_id, g.refresh_token)).status).toBe(200);
    });
    try {
      await expectOAuthError(refresh(srv.app, g.client_id, g.refresh_token), 400, 'invalid_grant');
    } finally {
      hook.restore();
    }
    expect(hook.fired).toBe(true);
    expect((await grantOf(g.client_id))?.revoked_ms).not.toBeNull();
    expect(await liveTokens(g.client_id)).toBe(0);
    expect(await audits(srv, 'oauth.refresh_reuse', g.client_id)).toBe(0);
  });

  it('a scope widened while the refresh is under way is in the new pair', async () => {
    const g = await connect(srv, srv.client, {
      name: 'Widened',
      approve: { decision: 'approve', scopes: ['packs:read'] },
    });
    expect(g.scope).toBe('packs:read');
    const wider: GrantableScope[] = ['packs:read', 'readings:read'];
    const hook = beforeNextTx(() =>
      db().tx((tx) => setClientScopes(srv.ctx, tx, g.client_id, wider)),
    );
    let res: Response;
    try {
      res = await refresh(srv.app, g.client_id, g.refresh_token);
    } finally {
      hook.restore();
    }
    expect(hook.fired).toBe(true);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { scope: string }).scope.split(' ').sort()).toEqual(wider);
  });

  it('an app deleted while the refresh is under way: invalid_grant and no false reuse alarm', async () => {
    const g = await connect(srv, srv.client, { name: 'Deleted' });
    const hook = beforeNextTx(() =>
      db().exec(db().delete(oauthClients).where(eq(oauthClients.id, g.client_id))),
    );
    try {
      await expectOAuthError(refresh(srv.app, g.client_id, g.refresh_token), 400, 'invalid_grant');
    } finally {
      hook.restore();
    }
    expect(hook.fired).toBe(true);
    expect(await audits(srv, 'oauth.refresh_reuse', g.client_id)).toBe(0);
  });
});

describe('client registration cap (H-H2-02, H-H2-10)', () => {
  it('8 registrations in one tick with one slot left: one 201, seven 429, 20 pending, one audit row each', async () => {
    const from = (i: number) => ({ 'x-forwarded-for': `203.0.113.${i}` }); // the per-address limit is not tested here
    for (let i = 0; i < 19; i++)
      expect((await register(proxied.app, {}, from(i))).status).toBe(201);
    const res = await Promise.all(
      Array.from({ length: 8 }, (_, i) => register(proxied.app, {}, from(100 + i))),
    );
    expect(res.map((r) => r.status).sort()).toEqual([201, 429, 429, 429, 429, 429, 429, 429]);
    const pending = await proxied.ctx.db.rows(
      proxied.ctx.db.select().from(oauthClients).where(eq(oauthClients.status, 'pending')),
    );
    expect(pending.length).toBe(20);
    expect(await audits(proxied, 'oauth.client_registered')).toBe(20);
  });
});

describe('connected apps: the app is read inside the transaction that changes it (H-H2-07, H-H2-08, H-H2-09)', () => {
  const url = (id: string) => `/api/connected-apps/${id}`;
  const clientRow = async (id: string) =>
    await db().row(db().select().from(oauthClients).where(eq(oauthClients.id, id)));

  it('two DELETEs in one tick: one 200, one 404, one audit row', async () => {
    const g = await connect(srv, srv.client, { name: 'DeleteTwice' });
    const res = await Promise.all([
      srv.client.delete(url(g.client_id)),
      srv.client.delete(url(g.client_id)),
    ]);
    expect(res.map((r) => r.status).sort()).toEqual([200, 404]);
    expect(await audits(srv, 'mcp.client_deleted', g.client_id)).toBe(1);
  });

  /** Runs `request` while `before` commits in the window between the handler's read of the app and its transaction. */
  async function racing(before: () => Promise<Response>, request: () => Promise<Response>) {
    let first: Response | undefined;
    const hook = beforeNextTx(async () => {
      first = await before();
    });
    let res: Response;
    try {
      res = await request();
    } finally {
      hook.restore();
    }
    expect(hook.fired).toBe(true);
    return { first: first as Response, res };
  }

  it('a revoke that meets an app deleted a moment before answers 404 and writes no audit row', async () => {
    const g = await connect(srv, srv.client, { name: 'RevokeAfterDelete' });
    const { first, res } = await racing(
      () => srv.client.delete(url(g.client_id)),
      () => srv.client.post(`${url(g.client_id)}/revoke`),
    );
    expect([first.status, res.status]).toEqual([200, 404]);
    expect(await audits(srv, 'mcp.client_deleted', g.client_id)).toBe(1);
    expect(await audits(srv, 'mcp.client_revoked', g.client_id)).toBe(0);
  });

  it('a rename that meets an app deleted a moment before answers 404 and writes no audit row', async () => {
    const g = await connect(srv, srv.client, { name: 'PatchAfterDelete' });
    const { first, res } = await racing(
      () => srv.client.delete(url(g.client_id)),
      () => srv.client.patch(url(g.client_id), { name: 'Late' }),
    );
    expect([first.status, res.status]).toEqual([200, 404]);
    expect(await audits(srv, 'mcp.client_updated', g.client_id)).toBe(0);
  });

  it('a scope edit that meets an app revoked a moment before answers 404 and leaves the scopes alone', async () => {
    const g = await connect(srv, srv.client, {
      name: 'ScopesAfterRevoke',
      approve: { decision: 'approve', scopes: ['packs:read'] },
    });
    const { first, res } = await racing(
      () => srv.client.post(`${url(g.client_id)}/revoke`),
      () => srv.client.patch(url(g.client_id), { add_scopes: ['readings:read'] }),
    );
    expect([first.status, res.status]).toEqual([200, 404]);
    expect((await clientRow(g.client_id))?.scopes).toEqual(['packs:read']);
    expect(await audits(srv, 'mcp.client_updated', g.client_id)).toBe(0);
    expect(await audits(srv, 'mcp.client_revoked', g.client_id)).toBe(1);
  });
});

/** The registration limit is per address and per hour, and this file registers more apps than that on one server. */
const resetRegisterLimit = () => {
  oauthState(srv.ctx).register = new SlidingWindow();
};

describe('an app deleted while a request of its own is under way (H-H2-05, H-H2-06)', () => {
  beforeEach(resetRegisterLimit);
  it('authorize: the error page, not a 500 from the foreign key, and no request row', async () => {
    const reg = (await (await register(srv.app)).json()) as { client_id: string };
    const { challenge } = pkce();
    const hook = beforeNextTx(() =>
      db().exec(db().delete(oauthClients).where(eq(oauthClients.id, reg.client_id))),
    );
    let res: Response;
    try {
      res = await authorize(srv.app, {
        client_id: reg.client_id,
        redirect_uri: REDIRECT,
        state: 'st-1',
        challenge,
      });
    } finally {
      hook.restore();
    }
    expect(hook.fired).toBe(true);
    await expectErrorPage(res, 400);
  });

  it('code exchange: invalid_grant and no false oauth.code_reuse alarm', async () => {
    const g = await grantCode(srv, srv.client);
    // The first root statement of the exchange after the read of the code row is the claim of the code.
    const hook = beforeNextExec(() =>
      db().exec(db().delete(oauthClients).where(eq(oauthClients.id, g.client_id))),
    );
    try {
      await expectOAuthError(exchange(srv.app, g), 400, 'invalid_grant');
    } finally {
      hook.restore();
    }
    expect(hook.fired).toBe(true);
    expect(await audits(srv, 'oauth.code_reuse', g.client_id)).toBe(0);
  });

  it('code exchange: a real replay still revokes the grant and writes the alarm once', async () => {
    const g = await grantCode(srv, srv.client);
    expect((await exchange(srv.app, g)).status).toBe(200);
    await expectOAuthError(exchange(srv.app, g), 400, 'invalid_grant');
    expect((await grantOf(g.client_id))?.revoked_ms).not.toBeNull();
    expect(await audits(srv, 'oauth.code_reuse', g.client_id)).toBe(1);
  });
});

describe('what the MCP side records for an app that is gone or revoked (H-H2-03, H-H2-04)', () => {
  beforeEach(resetRegisterLimit);
  it('recordScopeUse: an app deleted after its call ran is not a foreign-key error', async () => {
    const g = await connect(srv, srv.client, { name: 'UsedThenDeleted' });
    await recordScopeUse(srv.ctx, g.client_id, ['packs:read', 'readings:read']);
    await db().exec(db().delete(oauthClients).where(eq(oauthClients.id, g.client_id)));
    await expect(recordScopeUse(srv.ctx, g.client_id, ['packs:read'])).resolves.toBeUndefined();
    expect(
      await db().rows(
        db().select().from(clientScopeUsage).where(eq(clientScopeUsage.client_id, g.client_id)),
      ),
    ).toEqual([]);
  });

  it('recordScopeUse: a live app still counts every scope once per call', async () => {
    const g = await connect(srv, srv.client, { name: 'Counted' });
    await recordScopeUse(srv.ctx, g.client_id, ['packs:read', 'readings:read']);
    await recordScopeUse(srv.ctx, g.client_id, ['packs:read']);
    const rows = await db().rows(
      db().select().from(clientScopeUsage).where(eq(clientScopeUsage.client_id, g.client_id)),
    );
    expect(Object.fromEntries(rows.map((r) => [r.scope, r.call_count]))).toEqual({
      'packs:read': 2,
      'readings:read': 1,
    });
  });

  it('recordPermissionRequest: an app revoked after its call was refused queues nothing', async () => {
    const g = await connect(srv, srv.client, {
      name: 'RefusedThenRevoked',
      approve: { decision: 'approve', scopes: ['packs:read'] },
    });
    await srv.client.ok(srv.client.post(`/api/connected-apps/${g.client_id}/revoke`));
    await recordPermissionRequest(srv.ctx, g.client_id, 'get_reading', ['readings:read']);
    expect(
      await db().rows(
        db().select().from(permissionRequests).where(eq(permissionRequests.client_id, g.client_id)),
      ),
    ).toEqual([]);
  });

  it('recordPermissionRequest: a live app still gets its pending request', async () => {
    const g = await connect(srv, srv.client, {
      name: 'RefusedOnce',
      approve: { decision: 'approve', scopes: ['packs:read'] },
    });
    await recordPermissionRequest(srv.ctx, g.client_id, 'get_reading', ['readings:read']);
    const rows = await db().rows(
      db().select().from(permissionRequests).where(eq(permissionRequests.client_id, g.client_id)),
    );
    expect(rows.map((r) => [r.status, r.scopes_key])).toEqual([['pending', 'readings:read']]);
  });
});
