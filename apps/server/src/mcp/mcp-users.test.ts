// sqlite-only: raw SQLite handle (sqliteClient)
// MCP at two levels and bound to one account (MU.4, ADR-0029 and ADR-0116, contract 3.11, 3.16): the instance level (the operator's
// variable, else an administrator's switch, else off) and each account's own switch; a bearer token is refused for a disabled or
// revoked account; one account's apps together have a cap that another account does not share. A second account via `addUser()`.
import type { McpStatus } from '@seshatlas/core';
import { afterAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { oauthState } from '../oauth/issuer.js';
import { SlidingWindow } from '../oauth/ratelimit.js';
import { verifyBearer } from '../oauth/store.js';
import {
  authorize,
  connect,
  expectMcpOff,
  pkce,
  refresh,
  register,
  requestId,
} from '../oauth/testing.js';
import { revokeAccess } from '../people/revoke.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { MCP_USER_LIMIT_PER_MIN } from './http.js';
import { callTool, HEADERS, localToken, rowsOf } from './testing.js';

const servers: TestServer[] = [];
interface World {
  srv: TestServer;
  a: TestClient;
  b: TestClient & { readonly userId: string };
  aId: string;
  ta: { token: string; id: string };
  tb: { token: string; id: string };
}
/** Two accounts (A the administrator, B a member), a personal token each, and the operator's variable as given. */
async function world(env: Record<string, string> = { SESHATLAS_MCP_ENABLED: '' }): Promise<World> {
  const srv = await testServer(env);
  servers.push(srv);
  await srv.client.setup();
  const a = srv.client;
  const b = await srv.addUser({ name: 'Bea' });
  const aId =
    (await rowsOf<{ id: string }>(srv, "SELECT id FROM users WHERE role = 'admin'"))[0]?.id ?? '';
  const scopes = ['packs:read'];
  const ta = await localToken(a, { scopes });
  const tb = await localToken(b, { scopes });
  return { srv, a, b, aId, ta, tb };
}
afterAll(() => Promise.all(servers.map((s) => s.close())));

const status = (c: TestClient) => c.ok<McpStatus>(c.get('/api/mcp/status'));
const instance = (c: TestClient, enabled: boolean) => c.put('/api/mcp/enabled', { enabled });
const personal = (c: TestClient, enabled: boolean) => c.put('/api/me/mcp', { enabled });
const reach = (w: Pick<World, 'srv'>, token: string) =>
  w.srv.app.request('/mcp', {
    method: 'POST',
    headers: { ...HEADERS, 'mcp-protocol-version': '2025-06-18', authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });
const discovery = (w: Pick<World, 'srv'>) =>
  w.srv.app.request('/.well-known/oauth-protected-resource', { headers: { host: 'localhost' } });

describe('the two-level switch', () => {
  // The instance level is an administrator's (the operator's variable is unset here); the account level is each person's own.
  it.each([
    { inst: false, mine: false },
    { inst: false, mine: true },
    { inst: true, mine: false },
    { inst: true, mine: true },
  ])(
    'instance $inst, account $mine: MCP is on for the account only when both are',
    async ({ inst, mine }) => {
      const w = await world();
      await w.a.ok(instance(w.a, inst));
      await w.a.ok(personal(w.a, mine));
      const on = inst && mine;

      // /mcp with the account's own token: off for the account is what an off server gives (a plain 404, no OAuth challenge)
      if (on) expect((await reach(w, w.ta.token)).status).toBe(200);
      else await expectMcpOff(reach(w, w.ta.token));
      // discovery and registration answer for everybody on the INSTANCE level alone
      expect((await discovery(w)).status).toBe(inst ? 200 : 404);
      expect((await register(w.srv.app)).status).toBe(inst ? 201 : 404);
      // the consent page of a request: only for an account that has switched MCP on, on an instance that offers it
      if (inst) {
        const reg = (await (await register(w.srv.app)).json()) as { client_id: string };
        const rid = requestId(
          await authorize(w.srv.app, { client_id: reg.client_id, challenge: pkce().challenge }),
        );
        expect((await w.a.get(`/api/oauth/requests/${rid}`)).status).toBe(on ? 200 : 409);
        expect(
          (await w.a.post(`/api/oauth/requests/${rid}/decision`, { decision: 'deny' })).status,
        ).toBe(on ? 200 : 409);
      }
      // what the account is told
      expect(await status(w.a)).toMatchObject({
        enabled: on,
        instance_enabled: inst,
        personal_enabled: mine,
        source: 'setting',
        locked_by_operator: false,
        endpoint_url: on ? expect.stringContaining('/mcp') : null,
      });
    },
  );

  it('is per account: A switching on does not switch B on, and B still meets an off server', async () => {
    const w = await world();
    await w.a.ok(instance(w.a, true));
    await w.a.ok(personal(w.a, true));
    expect((await reach(w, w.ta.token)).status).toBe(200);
    await expectMcpOff(reach(w, w.tb.token));
    expect(await status(w.b)).toMatchObject({
      enabled: false,
      instance_enabled: true,
      personal_enabled: false,
    });
    await w.b.ok(personal(w.b, true));
    expect((await reach(w, w.tb.token)).status).toBe(200);
    // A turns its own off: B is unaffected
    await w.a.ok(personal(w.a, false));
    await expectMcpOff(reach(w, w.ta.token));
    expect((await reach(w, w.tb.token)).status).toBe(200);
  });

  it("the instance switch is the administrator's: a member is refused, and turning it off switches every account off", async () => {
    const w = await world();
    const refused = await instance(w.b, true);
    expect(refused.status).toBe(403);
    expect(((await refused.json()) as { code: string }).code).toBe('ADMIN_ONLY');
    await w.a.ok(instance(w.a, true));
    await w.a.ok(personal(w.a, true));
    await w.b.ok(personal(w.b, true));
    expect((await callTool(w.srv.app, w.tb.token, 'list_decks')).status).toBe(200);
    await w.a.ok(instance(w.a, false));
    await expectMcpOff(reach(w, w.ta.token));
    await expectMcpOff(reach(w, w.tb.token));
    // the accounts' own switches are kept
    expect(await status(w.b)).toMatchObject({
      enabled: false,
      instance_enabled: false,
      personal_enabled: true,
    });
  });

  it('tells only an administrator whether the instance has one account', async () => {
    const w = await world();
    expect((await status(w.a)).only_account).toBe(false);
    expect(await status(w.b)).not.toHaveProperty('only_account');
    const solo = await testServer({ SESHATLAS_MCP_ENABLED: '' });
    servers.push(solo);
    await solo.client.setup();
    expect((await status(solo.client)).only_account).toBe(true);
  });

  it('on a one-account instance the one switch moves both levels, as it did before accounts', async () => {
    const solo = await testServer({ SESHATLAS_MCP_ENABLED: '' });
    servers.push(solo);
    await solo.client.setup();
    const c = solo.client;
    const t = await localToken(c, { scopes: ['packs:read'] });
    await expectMcpOff(reach({ srv: solo }, t.token));
    await c.ok(instance(c, true));
    expect(await status(c)).toMatchObject({
      enabled: true,
      instance_enabled: true,
      personal_enabled: true,
    });
    expect((await reach({ srv: solo }, t.token)).status).toBe(200);
    await c.ok(instance(c, false));
    expect(await status(c)).toMatchObject({
      enabled: false,
      instance_enabled: false,
      personal_enabled: false,
    });
  });

  it("audits each change of the account's own switch, and only a change", async () => {
    const w = await world();
    await w.b.ok(personal(w.b, true));
    await w.b.ok(personal(w.b, true));
    await w.b.ok(personal(w.b, false));
    const events = await rowsOf<{ action: string; user_id: string; details: string }>(
      w.srv,
      "SELECT action, user_id, details FROM audit_events WHERE action IN ('mcp.enabled','mcp.disabled') ORDER BY rowid",
    );
    expect(events.map((e) => e.action)).toEqual(['mcp.enabled', 'mcp.disabled']);
    expect(events.every((e) => e.user_id === w.b.userId)).toBe(true);
    expect(JSON.parse(events[0]?.details ?? '{}')).toEqual({ enabled: true, own: true });
    // nothing of it shows in A's own audit list
    const mine = await w.a.ok<{ items: { action: string }[] }>(w.a.get('/api/audit-events'));
    expect(
      mine.items.filter((e) => e.action.startsWith('mcp.') && e.action.endsWith('abled')),
    ).toEqual([]);
  });
});

describe("the operator's variable decides both levels", () => {
  it('true: MCP works for every account whatever its own switch says, and the switches are locked', async () => {
    const w = await world({ SESHATLAS_MCP_ENABLED: 'true' });
    expect((await reach(w, w.tb.token)).status).toBe(200); // B never switched anything on
    expect(await status(w.b)).toMatchObject({
      enabled: true,
      source: 'operator',
      locked_by_operator: true,
      personal_enabled: false,
    });
    for (const enabled of [true, false]) {
      for (const [who, put] of [
        [w.b, personal],
        [w.a, personal],
        [w.a, instance],
      ] as const) {
        const res = await put(who, enabled);
        expect(res.status).toBe(409);
        expect(((await res.json()) as { code: string }).code).toBe('MCP_LOCKED_BY_OPERATOR');
      }
    }
    expect(await rowsOf(w.srv, 'SELECT mcp_enabled FROM settings WHERE mcp_enabled = 1')).toEqual(
      [],
    );
  });

  it('false: MCP is off for every account even if each switched it on', async () => {
    const w = await world();
    await w.a.ok(instance(w.a, true));
    await w.a.ok(personal(w.a, true));
    await w.b.ok(personal(w.b, true));
    (w.srv.ctx.config.mcp as { enabledOverride: boolean | undefined }).enabledOverride = false;
    await expectMcpOff(reach(w, w.ta.token));
    await expectMcpOff(reach(w, w.tb.token));
    expect(await status(w.b)).toMatchObject({
      enabled: false,
      source: 'operator',
      locked_by_operator: true,
    });
  });
});

describe('a bearer token and its account', () => {
  const resource = 'http://localhost/mcp';
  const setStatus = (w: World, id: string, s: 'active' | 'disabled') =>
    sqliteClient(w.srv.ctx.db).prepare('UPDATE users SET status = ? WHERE id = ?').run(s, id);

  it('is refused at once once the account is disabled, even while the token row is still valid, and works again when it is back', async () => {
    const w = await world({ SESHATLAS_MCP_ENABLED: 'true' });
    expect((await verifyBearer(w.srv.ctx, w.tb.token, resource))?.userId).toBe(w.b.userId);
    expect((await callTool(w.srv.app, w.tb.token, 'list_decks')).status).toBe(200);
    setStatus(w, w.b.userId, 'disabled');
    // the row is untouched ...
    expect(
      await rowsOf(
        w.srv,
        'SELECT 1 FROM oauth_tokens WHERE user_id = ? AND revoked_ms IS NULL',
        w.b.userId,
      ),
    ).toHaveLength(1);
    // ... and the bearer is refused: a 401 challenge, never a tool result; A's token is not touched
    expect(await verifyBearer(w.srv.ctx, w.tb.token, resource)).toBeUndefined();
    expect((await reach(w, w.tb.token)).status).toBe(401);
    expect((await reach(w, w.ta.token)).status).toBe(200);
    setStatus(w, w.b.userId, 'active');
    expect((await verifyBearer(w.srv.ctx, w.tb.token, resource))?.userId).toBe(w.b.userId);
  });

  it("is refused at once after revokeAccess (what disable and reset call): the personal token, the OAuth app and its refresh token, only that account's", async () => {
    const w = await world({ SESHATLAS_MCP_ENABLED: 'true' });
    const app = await connect(w.srv, w.b, { name: 'Bea app' });
    const mine = await connect(w.srv, w.a, { name: 'Ada app' });
    for (const t of [w.tb.token, app.access_token])
      expect((await verifyBearer(w.srv.ctx, t, resource))?.userId).toBe(w.b.userId);
    await w.srv.ctx.db.tx(async (tx) => await revokeAccess(w.srv.ctx, tx, w.b.userId));
    for (const t of [w.tb.token, app.access_token]) {
      expect(await verifyBearer(w.srv.ctx, t, resource)).toBeUndefined();
      expect((await reach(w, t)).status).toBe(401);
    }
    // the refresh token is dead too: no new pair can be minted from it
    const again = await refresh(w.srv.app, app.client_id, app.refresh_token);
    expect(again.status).toBe(400);
    expect(((await again.json()) as { error: string }).error).toBe('invalid_grant');
    // A is untouched
    for (const t of [w.ta.token, mine.access_token])
      expect((await verifyBearer(w.srv.ctx, t, resource))?.userId).toBe(w.aId);
  });

  it('cannot mint new tokens from a refresh token once the account is disabled, even before anything is revoked', async () => {
    const w = await world({ SESHATLAS_MCP_ENABLED: 'true' });
    const app = await connect(w.srv, w.b, { name: 'Bea app' });
    setStatus(w, w.b.userId, 'disabled');
    const refused = await refresh(w.srv.app, app.client_id, app.refresh_token);
    expect(refused.status).toBe(400);
    expect(((await refused.json()) as { error: string }).error).toBe('invalid_grant');
    // nothing was rotated: back again, the same refresh token still works
    setStatus(w, w.b.userId, 'active');
    expect((await refresh(w.srv.app, app.client_id, app.refresh_token)).status).toBe(200);
  });

  it("is refused at once when its tokens and grants are revoked by hand, and only that account's", async () => {
    const w = await world({ SESHATLAS_MCP_ENABLED: 'true' });
    const db = sqliteClient(w.srv.ctx.db);
    db.prepare('UPDATE oauth_tokens SET revoked_ms = 1 WHERE user_id = ?').run(w.b.userId);
    db.prepare('UPDATE oauth_grants SET revoked_ms = 1 WHERE user_id = ?').run(w.b.userId);
    expect(await verifyBearer(w.srv.ctx, w.tb.token, resource)).toBeUndefined();
    expect((await reach(w, w.tb.token)).status).toBe(401);
    expect((await verifyBearer(w.srv.ctx, w.ta.token, resource))?.userId).toBe(w.aId);
  });
});

describe("the per-account cap over all of an account's apps", () => {
  /** A JSON-RPC batch of `n` notifications: it counts `n` calls and costs the server almost nothing. */
  const batch = (w: World, token: string, n: number) =>
    w.srv.app.request('/mcp', {
      method: 'POST',
      headers: {
        ...HEADERS,
        'mcp-protocol-version': '2025-06-18',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(
        Array.from({ length: n }, () => ({ jsonrpc: '2.0', method: 'notifications/initialized' })),
      ),
    });

  it("one account's busy apps are cut off together, and the other account is not affected", async () => {
    const w = await world({ SESHATLAS_MCP_ENABLED: 'true' });
    // three apps of A, each allowed more calls than the cap leaves room for, and one app of B
    const second = await localToken(w.a, { scopes: ['packs:read'] });
    const third = await localToken(w.a, { scopes: ['packs:read'] });
    for (const id of [w.ta.id, second.id, third.id])
      await w.a.ok(w.a.patch(`/api/connected-apps/${id}`, { rate_limit_per_min: 700 }));
    oauthState(w.srv.ctx).mcp = new SlidingWindow();
    const rounds = MCP_USER_LIMIT_PER_MIN / 100;
    // 12 batches of 100 over three apps (4 each: 400 per app, under 700): the cap of the ACCOUNT is the 1200th call
    const apps = [w.ta.token, second.token, third.token];
    for (let i = 0; i < rounds; i++)
      expect((await batch(w, apps[i % 3] as string, 100)).status).toBeLessThan(300);
    const over = await batch(w, apps[0] as string, 100);
    expect(over.status).toBe(429);
    expect(Number(over.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await batch(w, third.token, 1)).status).toBe(429); // another app of A: the same account
    // B has its own: nothing of A's use was spent on it
    expect((await batch(w, w.tb.token, 50)).status).toBeLessThan(300);
    expect((await reach(w, w.tb.token)).status).toBe(200);
  });

  it('the cap never lowers what a single app was set to', async () => {
    const w = await world({ SESHATLAS_MCP_ENABLED: 'true' });
    await w.a.ok(w.a.patch(`/api/connected-apps/${w.ta.id}`, { rate_limit_per_min: 6000 }));
    oauthState(w.srv.ctx).mcp = new SlidingWindow();
    for (let i = 0; i < 13; i++) expect((await batch(w, w.ta.token, 100)).status).toBeLessThan(300);
  });
});
