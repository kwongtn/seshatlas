// sqlite-only: raw SQLite handle (sqliteClient)
// Step-up permissions (decision 12, ADR-0030): an app without a scope is refused with the MCP
// `insufficient_scope` challenge and leaves a permission request; only the owner answers it; granting widens
// the grant the token is checked against, so the token the app holds works on its next call; narrowing and
// revoking keep taking effect at once; and a hostile app cannot flood the owner.
import {
  DEFAULT_OAUTH_SCOPES,
  GRANTABLE_SCOPES,
  type PermissionRequestView,
  type PermissionsOverview,
} from '@seshatlas/core';
import { TOOLS } from '@seshatlas/mcp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import {
  authorize,
  connect,
  decide,
  pkce,
  REDIRECT,
  RESOURCE,
  requestId,
  token as tokenRequest,
} from '../oauth/testing.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import {
  ALL_GRANTABLE,
  AUTHOR,
  count,
  newReading,
  pinClock,
  sql,
  tick,
  tokenWith,
} from './fixtures-a.js';
import { callTool, rpc } from './testing.js';

const METADATA = 'http://localhost/.well-known/oauth-protected-resource/mcp';
const MISSING = '01a1915b-e080-7257-b9b2-4b8f561d0000';

let srv: TestServer;
let owner: TestClient;
let r1: string;

beforeAll(async () => {
  pinClock();
  srv = await testServer();
  owner = srv.client;
  await owner.setup();
  r1 = await newReading(owner);
}, 60_000);
afterAll(async () => {
  vi.useRealTimers();
  await srv.close();
});

const tools = (token: string, name: string, args: Record<string, unknown> = {}) =>
  rpc(srv.app, token, 'tools/call', { name, arguments: args });
const patchApp = (id: string, body: Record<string, unknown>) =>
  owner.ok<{
    scopes: string[];
    permissions: { scope: string; granted: boolean; requested_by_app: boolean }[];
  }>(owner.patch(`/api/connected-apps/${id}`, body));
/** An app with some scopes and room to call. */
async function app(scopes: string[]) {
  const t = await tokenWith(owner, scopes);
  await patchApp(t.id, { rate_limit_per_min: 6000 });
  return t;
}
const pending = async () =>
  (await owner.ok<{ items: PermissionRequestView[] }>(owner.get('/api/permission-requests'))).items;
const allRequests = async () =>
  (
    await owner.ok<{ items: PermissionRequestView[] }>(
      owner.get('/api/permission-requests?status=all'),
    )
  ).items;
const grant = (id: string, body: Record<string, unknown> = {}) =>
  owner.post(`/api/permission-requests/${id}/grant`, body);
const deny = (id: string, body: Record<string, unknown> = {}) =>
  owner.post(`/api/permission-requests/${id}/deny`, body);

/** `Bearer error="...", scope="...", resource_metadata="..."` as a record. */
function challenge(h: string | null): Record<string, string> {
  expect(h?.startsWith('Bearer ')).toBe(true);
  return Object.fromEntries([...(h ?? '').matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
}

describe('the refusal follows the MCP step-up pattern', () => {
  it('is a 403 insufficient_scope naming the scopes the operation needs and the metadata URL', async () => {
    const t = await app(['packs:read']);
    const r = await tools(t.token, 'get_reading', { reading_id: r1 });
    expect(r.status).toBe(403);
    const h = challenge(r.headers.get('www-authenticate'));
    expect(h).toMatchObject({
      error: 'insufficient_scope',
      scope: 'readings:read',
      resource_metadata: METADATA,
    });
    expect(h.error_description).toMatch(/owner/);
    // Every scope the operation needs in ONE challenge (the spec asks servers not to challenge one by one).
    const chart = await tools(t.token, 'get_entity_chart', { entity_id: MISSING });
    expect(chart.status).toBe(403);
    expect(challenge(chart.headers.get('www-authenticate')).scope).toBe(
      'entities:read_sensitive context:read',
    );
    // Resources are challenged the same way.
    const res = await rpc(srv.app, t.token, 'resources/read', {
      uri: `seshatlas://readings/${r1}`,
    });
    expect(res.status).toBe(403);
    expect(challenge(res.headers.get('www-authenticate')).scope).toBe('readings:read');
    // The metadata the header points to is live and advertises the minimal scopes, not the whole catalogue.
    const meta = await srv.app.request('/.well-known/oauth-protected-resource/mcp', {
      headers: { host: 'localhost' },
    });
    expect(((await meta.json()) as { scopes_supported: string[] }).scopes_supported).toEqual([
      ...DEFAULT_OAUTH_SCOPES,
    ]);
  });

  it('reads the refusal from the grant on every call, not from what the token was issued with', async () => {
    const t = await app(['packs:read', 'readings:read']);
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(200);
    await patchApp(t.id, { scopes: ['packs:read'] });
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(403);
  });
});

describe('a refusal leaves a permission request', () => {
  it('one per app and set of missing scopes, counted, with the tool that was refused', async () => {
    const t = await app(['packs:read']);
    const before = (await pending()).length;
    await tools(t.token, 'get_reading', { reading_id: r1 });
    await tools(t.token, 'search_readings', {}); // same scope, another tool: the same request
    await tools(t.token, 'get_entity_chart', { entity_id: MISSING }); // two scopes missing: one request
    const mine = (await pending()).filter((p) => p.client.id === t.id);
    expect(mine.map((p) => p.scopes)).toEqual(
      expect.arrayContaining([['readings:read'], ['context:read', 'entities:read_sensitive']]),
    );
    expect(mine).toHaveLength(2);
    expect((await pending()).length).toBe(before + 2);
    const readings = mine.find((p) => p.scopes.join() === 'readings:read');
    expect(readings).toMatchObject({
      status: 'pending',
      count: 2,
      tool: 'search_readings',
      risk: 'medium',
      current_scopes: ['packs:read'],
      muted_until: null,
      client: { id: t.id, kind: 'local', status: 'approved' },
    });
    expect(mine.find((p) => p.scopes.length === 2)?.risk).toBe('high');
    // The refusal is audited with what was missing, never with content.
    const audit = (
      await sql<{ details: string }>(
        srv,
        "SELECT details FROM audit_events WHERE actor = ? AND action = 'mcp.tool_call' ORDER BY rowid",
        `mcp:${t.id}`,
      )
    ).map((a) => JSON.parse(a.details));
    expect(audit[0]).toEqual({
      tool: 'get_reading',
      result: 'FORBIDDEN',
      missing: ['readings:read'],
    });
    // The session summary counts them for the badge.
    const session = await owner.ok<{ permission_request_count: number }>(owner.get('/api/session'));
    expect(session.permission_request_count).toBe((await pending()).length);
    expect(
      (await owner.ok<{ count: number }>(owner.get('/api/permission-requests/count'))).count,
    ).toBe(session.permission_request_count);
  });

  it('is not made by a call that was allowed', async () => {
    const t = await app(['packs:read']);
    const n = await count(srv, 'permission_requests', 'client_id = ?', t.id);
    expect((await tools(t.token, 'list_decks')).status).toBe(200);
    expect(await count(srv, 'permission_requests', 'client_id = ?', t.id)).toBe(n);
  });
});

describe('only the owner answers', () => {
  it('refuses an app token, no session, a missing CSRF token and a foreign origin on every route', async () => {
    // Attack: an app reading its own requests, granting itself a scope, or silencing the owner's questions.
    const t = await app(ALL_GRANTABLE);
    await app(['packs:read']).then((u) => tools(u.token, 'get_reading', { reading_id: r1 }));
    const [req] = await pending();
    expect(req).toBeDefined();
    const id = req?.id ?? '';
    const bearer = { headers: { authorization: `Bearer ${t.token}` } };
    const anon = srv.newClient();
    const routes: [string, string, unknown?][] = [
      ['GET', '/api/permission-requests'],
      ['GET', '/api/permission-requests/count'],
      ['GET', '/api/permissions/overview'],
      ['POST', `/api/permission-requests/${id}/grant`, {}],
      ['POST', `/api/permission-requests/${id}/deny`, {}],
    ];
    const before = await allRequests();
    for (const [method, path, json] of routes) {
      const withBearer = await anon.request(method, path, { ...bearer, ...(json ? { json } : {}) });
      expect(withBearer.status, `bearer ${method} ${path}`).toBe(401);
      const without = await anon.request(method, path, json ? { json } : {});
      expect(without.status, `anonymous ${method} ${path}`).toBe(401);
    }
    // A session without the CSRF header, or with a foreign Origin, cannot answer either.
    for (const verb of ['grant', 'deny']) {
      const noCsrf = await owner.post(
        `/api/permission-requests/${id}/${verb}`,
        {},
        { noCsrf: true },
      );
      expect(noCsrf.status, verb).toBe(403);
      const foreign = await owner.post(
        `/api/permission-requests/${id}/${verb}`,
        {},
        { headers: { origin: 'https://evil.example' } },
      );
      expect(foreign.status, verb).toBe(403);
    }
    expect(await allRequests()).toEqual(before);
    expect(
      (await owner.ok<{ scopes: string[] }>(owner.get(`/api/connected-apps/${req?.client.id}`)))
        .scopes,
    ).toEqual(['packs:read']);
  });

  it('answers 404 for an id nobody has', async () => {
    expect((await grant(MISSING)).status).toBe(404);
    expect((await deny(MISSING)).status).toBe(404);
  });
});

describe('granting', () => {
  it('works on the very next call with the token the app already holds', async () => {
    const t = await app(['packs:read']);
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(403);
    const req = (await pending()).find((p) => p.client.id === t.id);
    const res = await owner.ok<{ request: PermissionRequestView; app: { scopes: string[] } }>(
      await grant(req?.id ?? ''),
    );
    expect(res.request).toMatchObject({ status: 'granted', scopes: ['readings:read'] });
    expect(res.app.scopes).toEqual(['packs:read', 'readings:read']);
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(200);
    // The token row follows the grant (write-through), and never holds what the client record lacks.
    const row = (
      await sql<{ scopes: string }>(
        srv,
        "SELECT scopes FROM oauth_tokens WHERE client_id = ? AND kind = 'pat'",
        t.id,
      )
    )[0];
    expect(JSON.parse(row?.scopes ?? '[]')).toEqual(['packs:read', 'readings:read']);
    expect((await pending()).some((p) => p.id === req?.id)).toBe(false);
    // The owner's decision is on the audit trail with what was added.
    const ev = (
      await sql<{ details: string }>(
        srv,
        "SELECT details FROM audit_events WHERE action = 'permission.granted' ORDER BY rowid DESC LIMIT 1",
      )
    )[0];
    expect(JSON.parse(ev?.details ?? '{}')).toMatchObject({
      request_id: req?.id,
      scopes_asked: ['readings:read'],
      scopes_added: ['readings:read'],
      scopes_beyond_request: [],
    });
    // A request that is answered stays answered.
    expect((await grant(req?.id ?? '')).status).toBe(409);
    expect((await deny(req?.id ?? '')).status).toBe(409);
  });

  it('can be narrower than the request, and the app is still refused for what was left out', async () => {
    const t = await app(['packs:read']);
    await tools(t.token, 'get_entity_chart', { entity_id: MISSING });
    const req = (await pending()).find((p) => p.client.id === t.id);
    expect(req?.scopes).toEqual(['context:read', 'entities:read_sensitive']);
    await owner.ok(await grant(req?.id ?? '', { scopes: ['context:read'] }));
    expect(
      (
        await tools(t.token, 'get_astro_context', {
          datetime: '2026-10-31T17:48:00+08:00',
          tz: 'Asia/Kuala_Lumpur',
        })
      ).status,
    ).toBe(200);
    const chart = await tools(t.token, 'get_entity_chart', { entity_id: MISSING });
    expect(chart.status).toBe(403); // entities:read_sensitive was not granted
    expect(challenge(chart.headers.get('www-authenticate')).scope).toBe(
      'entities:read_sensitive context:read',
    );
    // ... and the owner is asked again, for what is still missing.
    const again = (await pending()).filter((p) => p.client.id === t.id);
    expect(again.map((p) => p.scopes)).toEqual([['entities:read_sensitive']]);
  });

  it('can add scopes the app never asked for, bounded by the catalogue', async () => {
    const t = await app(['packs:read']);
    await tools(t.token, 'get_reading', { reading_id: r1 });
    const req = (await pending()).find((p) => p.client.id === t.id);
    for (const scopes of [['admin'], ['readings:write'], ['followups:write'], ['*'], []]) {
      const res = await grant(req?.id ?? '', { scopes });
      expect(res.status, JSON.stringify(scopes)).toBe(422);
    }
    expect(
      (await owner.ok<{ scopes: string[] }>(owner.get(`/api/connected-apps/${t.id}`))).scopes,
    ).toEqual(['packs:read']);
    await owner.ok(await grant(req?.id ?? '', { scopes: ['readings:read', 'stats:read'] }));
    expect((await tools(t.token, 'get_statistics')).status).toBe(200);
    const ev = (
      await sql<{ details: string }>(
        srv,
        "SELECT details FROM audit_events WHERE action = 'permission.granted' ORDER BY rowid DESC LIMIT 1",
      )
    )[0];
    expect(JSON.parse(ev?.details ?? '{}')).toMatchObject({
      scopes_beyond_request: ['stats:read'],
    });
  });

  it('is undone on the next call by narrowing or revoking in Settings', async () => {
    const t = await app(['packs:read']);
    await tools(t.token, 'get_reading', { reading_id: r1 });
    const req = (await pending()).find((p) => p.client.id === t.id);
    await owner.ok(await grant(req?.id ?? ''));
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(200);
    await patchApp(t.id, { scopes: ['packs:read'] });
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(403);
    // Back on, then revoked: nothing works, and a revoked app has no open requests.
    await tools(t.token, 'get_reading', { reading_id: r1 });
    await owner.ok(await grant((await pending()).find((p) => p.client.id === t.id)?.id ?? ''));
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(200);
    await owner.ok(owner.post(`/api/connected-apps/${t.id}/revoke`));
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(401);
    expect((await pending()).some((p) => p.client.id === t.id)).toBe(false);
    expect((await allRequests()).some((p) => p.client.id === t.id)).toBe(false);
  });

  it('keeps the P10 invariants: a granted write scope only ever makes a pending item', async () => {
    const t = await app(['packs:read']);
    const args = { reading_id: r1, body_markdown: 'a proposal', author: AUTHOR };
    expect((await tools(t.token, 'add_interpretation', args)).status).toBe(403);
    const req = (await pending()).find((p) => p.client.id === t.id);
    expect(req).toMatchObject({ scopes: ['interpretations:write'], risk: 'high' });
    // A powerful permission is only given when it is named (ADR-0035): an empty body would not give it.
    expect((await grant(req?.id ?? '')).status).toBe(422);
    await owner.ok(await grant(req?.id ?? '', { scopes: ['interpretations:write'] }));
    const made = await callTool(srv.app, t.token, 'add_interpretation', args);
    expect(made.status).toBe(200);
    const row = (
      await sql<{ id: string; status: string }>(
        srv,
        "SELECT id, status FROM interpretations WHERE channel = 'mcp' ORDER BY rowid DESC LIMIT 1",
      )
    )[0];
    expect(row?.status).toBe('pending');
    // The app cannot move its own item, whatever it holds, and no tool exists that could.
    for (const verb of ['accept', 'reject']) {
      const r = await srv
        .newClient()
        .post(
          `/api/interpretations/${row?.id}/${verb}`,
          {},
          { headers: { authorization: `Bearer ${t.token}` } },
        );
      expect(r.status, verb).toBe(401);
    }
    expect(TOOLS.some((x) => /accept|reject|draw|shuffle|pick|random/i.test(x.name))).toBe(false);
    expect(
      (
        await sql<{ status: string }>(
          srv,
          'SELECT status FROM interpretations WHERE id = ?',
          row?.id,
        )
      )[0]?.status,
    ).toBe('pending');
  });

  it('is also what the owner does proactively in Settings: widening, audited, and shown per scope', async () => {
    const t = await app(['packs:read']);
    const p = await patchApp(t.id, { scopes: ['packs:read', 'stats:read'] });
    expect(p.permissions.find((x) => x.scope === 'stats:read')).toMatchObject({
      granted: true,
      requested_by_app: false, // the owner gave it; the app never asked
    });
    expect(p.permissions.find((x) => x.scope === 'packs:read')).toMatchObject({
      granted: true,
      requested_by_app: true, // a local token asks for what it is created with
    });
    expect(p.permissions.find((x) => x.scope === 'readings:read')).toMatchObject({
      granted: false,
      requested_by_app: false,
    });
    expect((await tools(t.token, 'get_statistics')).status).toBe(200);
    const ev = (
      await sql<{ details: string }>(
        srv,
        "SELECT details FROM audit_events WHERE action = 'mcp.client_updated' ORDER BY rowid DESC LIMIT 1",
      )
    )[0];
    expect(JSON.parse(ev?.details ?? '{}')).toMatchObject({
      fields: ['scopes'],
      scopes_added: ['stats:read'],
    });
    // The catalogue bounds it, and an unapproved or revoked app has no grant to edit.
    expect(
      (await owner.patch(`/api/connected-apps/${t.id}`, { scopes: ['readings:write'] })).status,
    ).toBe(422);
    await owner.ok(owner.post(`/api/connected-apps/${t.id}/revoke`));
    expect(
      (await owner.patch(`/api/connected-apps/${t.id}`, { scopes: ['readings:read'] })).status,
    ).toBe(404);
  });
});

describe('denying', () => {
  it('keeps refusing, and asks again the next time unless the owner muted it', async () => {
    const t = await app(['packs:read']);
    await tools(t.token, 'get_reading', { reading_id: r1 });
    const req = (await pending()).find((p) => p.client.id === t.id);
    const denied = await owner.ok<PermissionRequestView>(await deny(req?.id ?? ''));
    expect(denied).toMatchObject({ status: 'denied', muted_until: null });
    expect((await pending()).some((p) => p.id === req?.id)).toBe(false);
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(403);
    // Not muted: the app asks again and the owner is asked again.
    expect((await pending()).find((p) => p.id === req?.id)).toMatchObject({
      status: 'pending',
      count: 2,
    });
    // A denied request can still be granted later: the owner changed their mind.
    await owner.ok(await deny(req?.id ?? ''));
    await owner.ok(await grant(req?.id ?? ''));
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(200);
  });

  it('with "do not ask again for 24 hours" the app stays refused and nothing is queued until then', async () => {
    const t = await app(['packs:read']);
    await tools(t.token, 'get_reading', { reading_id: r1 });
    const req = (await pending()).find((p) => p.client.id === t.id);
    const muted = await owner.ok<PermissionRequestView>(
      await deny(req?.id ?? '', { mute_24h: true }),
    );
    expect(muted.muted_until).not.toBeNull();
    const countBefore = (await allRequests()).find((p) => p.id === req?.id)?.count;
    for (let i = 0; i < 5; i++)
      expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(403);
    const after = (await allRequests()).find((p) => p.id === req?.id);
    expect(after).toMatchObject({ status: 'denied', count: countBefore });
    expect((await pending()).some((p) => p.client.id === t.id)).toBe(false);
    tick(srv, 24 * 3_600_000 + 1000);
    await tools(t.token, 'get_reading', { reading_id: r1 });
    expect((await pending()).find((p) => p.id === req?.id)).toMatchObject({
      status: 'pending',
      muted_until: null,
    });
  });
});

describe('a hostile app cannot flood the owner', () => {
  it('a few hundred refusals make at most one request per set of missing scopes', async () => {
    const t = await app(['packs:read']);
    const names = TOOLS.filter(
      (x) => x.scopes.length && !x.scopes.every((s) => s === 'packs:read'),
    ).map((x) => x.name);
    for (let i = 0; i < 300; i++) await tools(t.token, names[i % names.length] as string, {});
    const rows = await sql<{ scopes_key: string; count: number }>(
      srv,
      'SELECT scopes_key, count FROM permission_requests WHERE client_id = ?',
      t.id,
    );
    expect(rows.length).toBeLessThanOrEqual(12);
    expect(new Set(rows.map((r) => r.scopes_key)).size).toBe(rows.length);
    expect(rows.reduce((n, r) => n + r.count, 0)).toBe(300); // counted, not multiplied
  });

  it('many apps cannot push the waiting list past its cap, and are refused all the same', async () => {
    const names = [
      'get_reading',
      'list_entities',
      'get_statistics',
      'add_interpretation',
      'get_astro_context',
      'get_entity_chart',
    ];
    let last: Awaited<ReturnType<typeof app>> | undefined;
    for (let i = 0; i < 22; i++) {
      last = await app(['packs:read']);
      for (const n of names) expect((await tools(last.token, n, {})).status).toBe(403);
    }
    const waiting = await count(srv, 'permission_requests', "status = 'pending'");
    expect(waiting).toBeLessThanOrEqual(100);
    expect(waiting).toBeGreaterThan(90); // the cap was reached: 22 apps x 6 sets
    expect(
      (await owner.ok<{ count: number }>(owner.get('/api/permission-requests/count'))).count,
    ).toBe(waiting);
    // Past the cap a refusal is still a refusal, and nothing breaks.
    expect(
      (await tools((last as { token: string }).token, 'get_reading', { reading_id: r1 })).status,
    ).toBe(403);
    // Leave the table as the other tests expect it.
    sqliteClient(srv.ctx.db).prepare('DELETE FROM permission_requests').run();
  });

  it('requests expire seven days after they were last seen', async () => {
    const t = await app(['packs:read']);
    await tools(t.token, 'get_reading', { reading_id: r1 });
    expect((await pending()).some((p) => p.client.id === t.id)).toBe(true);
    tick(srv, 7 * 86_400_000 + 1000);
    expect((await pending()).some((p) => p.client.id === t.id)).toBe(false);
    expect(await count(srv, 'permission_requests', 'client_id = ?', t.id)).toBe(0);
  });

  it('holds no text a client chose: only scope names, tool names of this server and counters', async () => {
    const t = await app(['packs:read']);
    await tools(t.token, 'get_reading', { reading_id: 'x'.repeat(5000) });
    const row = (
      await sql<Record<string, unknown>>(
        srv,
        'SELECT * FROM permission_requests WHERE client_id = ?',
        t.id,
      )
    )[0];
    expect(Object.keys(row ?? {}).sort()).toEqual([
      'client_id',
      'count',
      'decided_ms',
      'expires_ms',
      'first_seen_ms',
      'id',
      'last_seen_ms',
      'muted_until_ms',
      'scopes',
      'scopes_key',
      'status',
      'tool',
    ]);
    expect(JSON.stringify(row)).not.toContain('xxxx');
  });
});

describe('one source of truth: refresh cannot exceed the grant', () => {
  it('only gets what the app holds now, widening and narrowing included', async () => {
    const g = await connect(srv, owner, {
      approve: { decision: 'approve', scopes: [...DEFAULT_OAUTH_SCOPES] },
    });
    expect(g.scope).toBe(DEFAULT_OAUTH_SCOPES.join(' '));
    const refresh = (scope?: string) =>
      tokenRequest(srv.app, {
        grant_type: 'refresh_token',
        client_id: g.client_id,
        refresh_token: current.refresh_token,
        ...(scope ? { scope } : {}),
        resource: RESOURCE,
      });
    const current = { refresh_token: g.refresh_token };
    // Attack: asking a refresh for a scope the owner never gave.
    for (const scope of [
      'packs:read readings:read',
      'interpretations:write',
      'entities:read_sensitive',
    ]) {
      const r = await refresh(scope);
      expect(r.status, scope).toBe(400);
      expect(((await r.json()) as { error: string }).error).toBe('invalid_scope');
    }
    // The owner widens the grant (here by hand; a permission request does the same): the refresh token follows.
    await owner.ok(
      owner.patch(`/api/connected-apps/${g.client_id}`, {
        scopes: ['packs:read', 'context:read', 'readings:read'],
      }),
    );
    const wide = await refresh('packs:read readings:read');
    expect(wide.status).toBe(200);
    const w = (await wide.json()) as { scope: string; access_token: string; refresh_token: string };
    expect(w.scope).toBe('packs:read readings:read');
    expect((await tools(w.access_token, 'get_reading', { reading_id: r1 })).status).toBe(200);
    current.refresh_token = w.refresh_token;
    // Still capped: a scope outside the grant is refused, and narrowing the client narrows the result.
    expect((await refresh('interpretations:write')).status).toBe(400);
    await owner.ok(owner.patch(`/api/connected-apps/${g.client_id}`, { scopes: ['packs:read'] }));
    const narrow = (await (await refresh()).json()) as { scope: string; access_token: string };
    expect(narrow.scope).toBe('packs:read');
    expect((await tools(narrow.access_token, 'get_reading', { reading_id: r1 })).status).toBe(403);
  });
});

describe('step-up through OAuth', () => {
  it('shows the owner what the app has and what it now asks for, and the new scope works', async () => {
    const g = await connect(srv, owner, {
      approve: { decision: 'approve', scopes: [...DEFAULT_OAUTH_SCOPES] },
    });
    const refused = await tools(g.access_token, 'get_reading', { reading_id: r1 });
    expect(refused.status).toBe(403);
    const scope = challenge(refused.headers.get('www-authenticate')).scope as string;
    // The client re-runs authorization asking for the union of what it asked before and the challenge.
    const asking = `${[...DEFAULT_OAUTH_SCOPES].join(' ')} ${scope}`;
    const { verifier, challenge: pk } = pkce();
    const rid = requestId(
      await authorize(srv.app, {
        client_id: g.client_id,
        redirect_uri: REDIRECT,
        challenge: pk,
        scope: asking,
      }),
    );
    const view = await owner.ok<{
      first_time: boolean;
      current: { scopes: string[] };
      scopes_new: string[];
      scopes_default: string[];
      scope_source: string;
    }>(owner.get(`/api/oauth/requests/${rid}`));
    expect(view).toMatchObject({
      first_time: false,
      scope_source: 'requested',
      current: { scopes: [...DEFAULT_OAUTH_SCOPES] },
      scopes_new: ['readings:read'], // "this app already has one permission and is asking for readings:read"
    });
    expect(view.scopes_default).toEqual([...DEFAULT_OAUTH_SCOPES, 'readings:read']);
    const done = await owner.ok<{ redirect_to: string }>(
      await decide(owner, rid, { decision: 'approve', scopes: view.scopes_default }),
    );
    const code = new URL(done.redirect_to).searchParams.get('code') as string;
    const t = await tokenRequest(srv.app, {
      grant_type: 'authorization_code',
      client_id: g.client_id,
      code,
      redirect_uri: REDIRECT,
      code_verifier: verifier,
      resource: RESOURCE,
    });
    const body = (await t.json()) as { access_token: string; scope: string };
    expect(body.scope).toBe([...DEFAULT_OAUTH_SCOPES, 'readings:read'].join(' '));
    expect((await tools(body.access_token, 'get_reading', { reading_id: r1 })).status).toBe(200);
    // The older token follows the same grant. The pending request for that scope is settled.
    expect((await tools(g.access_token, 'get_reading', { reading_id: r1 })).status).toBe(200);
    expect((await pending()).some((p) => p.client.id === g.client_id)).toBe(false);
  });
});

describe('the overview', () => {
  it('lists every approved app against the whole catalogue, with use, requests and risk', async () => {
    const t = await app(['packs:read', 'context:read']);
    await tools(t.token, 'list_decks');
    await tools(t.token, 'list_decks');
    await tools(t.token, 'get_reading', { reading_id: r1 });
    const o = await owner.ok<PermissionsOverview>(owner.get('/api/permissions/overview'));
    expect(o.default_scopes).toEqual([...DEFAULT_OAUTH_SCOPES]);
    expect(o.catalogue.map((c) => c.scope)).toEqual([...GRANTABLE_SCOPES]);
    expect(o.catalogue.find((c) => c.scope === 'entities:read_sensitive')?.risk).toBe('high');
    expect(o.catalogue.find((c) => c.scope === 'interpretations:write')?.risk).toBe('high');
    expect(
      o.catalogue.every((c) => /^permission\.[a-z_]+\.[a-z_]+$/.test(c.description_key ?? '')),
    ).toBe(true);
    const mine = o.apps.find((a) => a.id === t.id);
    expect(mine?.pending_requests).toBe(1);
    const by = (s: string) => mine?.permissions.find((p) => p.scope === s);
    expect(mine?.permissions.map((p) => p.scope)).toEqual([...GRANTABLE_SCOPES]);
    expect(by('packs:read')).toMatchObject({
      granted: true,
      call_count: 2,
      request: 'none',
      risk: 'low',
    });
    expect(by('packs:read')?.last_used_at).not.toBeNull();
    expect(by('readings:read')).toMatchObject({
      granted: false,
      requested_by_app: true,
      request: 'pending',
      call_count: 0,
      last_used_at: null,
    });
    expect(by('stats:read')).toMatchObject({
      granted: false,
      requested_by_app: false,
      request: 'none',
    });
    await deny((await pending()).find((p) => p.client.id === t.id)?.id ?? '');
    const after = await owner.ok<PermissionsOverview>(owner.get('/api/permissions/overview'));
    expect(
      after.apps.find((a) => a.id === t.id)?.permissions.find((p) => p.scope === 'readings:read')
        ?.request,
    ).toBe('denied');
  });

  it('knows no joke permissions: the jokes are the web screen only and never become scopes', async () => {
    const o = await owner.ok<PermissionsOverview>(owner.get('/api/permissions/overview'));
    expect(JSON.stringify(o).toLowerCase()).not.toMatch(/lunch|lawn|\bcook|\bmow/);
    expect(GRANTABLE_SCOPES.length).toBe(7);
    // A scope that is not in the catalogue cannot be granted anywhere.
    const t = await app(['packs:read']);
    expect(
      (await owner.patch(`/api/connected-apps/${t.id}`, { scopes: ['cook:lunch'] })).status,
    ).toBe(422);
  });
});
