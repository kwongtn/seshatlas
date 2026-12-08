// sqlite-only: raw SQLite handle (sqliteClient)
// MCP is off until the owner turns it on (decision 11, ADR-0029). The switch is `PUT /api/mcp/enabled` (a column
// of the settings row, not a key of the settings document); the operator's `SESHATLAS_MCP_ENABLED` overrides it
// in either direction and locks it. It is read per request,
// never at boot; off means a plain 404 on /mcp, /oauth/* and the OAuth metadata, nothing in the log beyond
// the request line, and clients and tokens that are kept but cannot be used.
import { Writable } from 'node:stream';
import type { McpStatus } from '@seshatlas/core';
import { afterAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { createLogger } from '../log.js';
import { authorize, expectMcpOff, pkce, REDIRECT, register, requestId } from '../oauth/testing.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { callTool, localToken } from './testing.js';

const servers: TestServer[] = [];
const lines: string[] = [];
/** A server with the operator's variable unset (the default deployment): the owner decides. */
async function owned(env: Record<string, string> = {}): Promise<TestServer> {
  const sink = new Writable({
    write(chunk, _enc, done) {
      lines.push(String(chunk));
      done();
    },
  });
  const s = await testServer(
    { SESHATLAS_MCP_ENABLED: '', ...env },
    { log: createLogger('trace', sink) },
  );
  servers.push(s);
  await s.client.setup();
  return s;
}
afterAll(() => Promise.all(servers.map((s) => s.close())));

type Doc = Record<string, unknown> & { redaction_options: Record<string, unknown> };
/** The owner's switch. */
const flip = (c: TestClient, enabled: boolean) => c.put('/api/mcp/enabled', { enabled });
async function putSettings(c: TestClient, patch: Record<string, unknown>) {
  const {
    ics_feed_url: _i,
    updated_at: _u,
    providers: _p,
    ...doc
  } = await c.ok<Doc>(c.get('/api/settings'));
  return c.put('/api/settings', { ...doc, ...patch });
}
const status = (c: TestClient) => c.ok<McpStatus>(c.get('/api/mcp/status'));
const mcpCall = (s: TestServer, token: string) =>
  s.app.request('/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      host: 'localhost',
      authorization: `Bearer ${token}`,
      'mcp-protocol-version': '2025-06-18',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });
const post = (s: TestServer, path: string, type: string, body: string) =>
  s.app.request(path, { method: 'POST', headers: { 'content-type': type }, body });

/** Everything an unauthenticated stranger or a connector can reach. */
async function expectEverythingOff(s: TestServer, token: string) {
  await expectMcpOff(mcpCall(s, token));
  await expectMcpOff(mcpCall(s, 'not-a-token')); // no 401 challenge that would point at OAuth either
  for (const path of [
    '/.well-known/oauth-protected-resource',
    '/.well-known/oauth-protected-resource/mcp',
    '/.well-known/oauth-authorization-server',
    '/oauth/authorize?client_id=x&response_type=code',
  ])
    await expectMcpOff(s.app.request(path, { headers: { host: 'localhost' } }));
  await expectMcpOff(
    post(s, '/oauth/register', 'application/json', JSON.stringify({ redirect_uris: [REDIRECT] })),
  );
  await expectMcpOff(
    post(s, '/oauth/token', 'application/x-www-form-urlencoded', 'grant_type=refresh_token'),
  );
  await expectMcpOff(post(s, '/oauth/revoke', 'application/x-www-form-urlencoded', 'token=x'));
}

describe('off by default', () => {
  it('answers 404 problem+json everywhere and cannot register a client', async () => {
    const s = await owned();
    const t = await localToken(s.client); // the owner can still create a token; it is just not usable
    await expectEverythingOff(s, t.token);
    expect(
      (
        sqliteClient(s.ctx.db).prepare('SELECT count(*) AS n FROM oauth_clients').get() as {
          n: number;
        }
      ).n,
    ).toBe(1); // the local token's own record; the registration attempts created nothing
    expect(await status(s.client)).toMatchObject({
      enabled: false,
      source: 'setting',
      locked_by_operator: false,
      endpoint_url: null,
      oauth_enabled: false,
      oauth_disabled_reason: 'mcp_disabled',
    });
  });

  it('logs nothing about a refused request beyond the usual request line', async () => {
    const s = await owned();
    const t = await localToken(s.client);
    lines.length = 0;
    await expectMcpOff(mcpCall(s, t.token));
    await expectMcpOff(post(s, '/oauth/register', 'application/json', '{}'));
    const logged = lines.map((l) => JSON.parse(l) as { msg?: string; path?: string });
    expect(logged.every((l) => l.msg === 'request')).toBe(true);
    expect(JSON.stringify(logged)).not.toContain(t.token);
  });

  it('cannot be flipped by a whole-document settings save, from a stale tab or on purpose', async () => {
    // Attack / accident: PUT /api/settings replaces the whole document; a security switch must not live in it.
    const s = await owned();
    const c = s.client;
    const stale = await c.ok<Doc>(c.get('/api/settings')); // a tab that loaded settings while MCP was off
    await c.ok(flip(c, true));
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = stale;
    await c.ok(c.put('/api/settings', { ...doc, show_streaks: true })); // that tab saves its profile
    expect((await status(c)).enabled).toBe(true); // still on
    // ... and the document does not accept the field at all.
    const sneaky = await c.put('/api/settings', { ...doc, mcp_enabled: false });
    expect(sneaky.status).toBe(422);
    expect((await status(c)).enabled).toBe(true);
    expect(await c.ok<Doc>(c.get('/api/settings'))).not.toHaveProperty('mcp_enabled');
  });
});

describe('the owner switch', () => {
  it('turns MCP on and off at request time, audited, and keeps clients and tokens in between', async () => {
    const s = await owned();
    const c = s.client;
    const t = await localToken(c, { scopes: ['packs:read'] });
    await expectMcpOff(mcpCall(s, t.token));

    await c.ok(flip(c, true));
    expect(await status(c)).toMatchObject({
      enabled: true,
      source: 'setting',
      locked_by_operator: false,
    });
    expect((await mcpCall(s, t.token)).status).toBe(200); // the token made while it was off works now
    expect((await callTool(s.app, t.token, 'list_decks')).status).toBe(200);
    // DCR works again, and the registered client waits for the owner as always.
    expect((await register(s.app)).status).toBe(201);

    await c.ok(flip(c, false));
    await expectEverythingOff(s, t.token);
    // Kept, not deleted: the owner still sees the app and its token.
    const apps = await c.ok<{ id: string; active_tokens: number }[]>(c.get('/api/connected-apps'));
    expect(apps.find((a) => a.id === t.id)?.active_tokens).toBe(1);

    await c.ok(flip(c, true));
    expect((await callTool(s.app, t.token, 'list_decks')).status).toBe(200);

    // Each change, and only a change, is an AuditEvent.
    await c.ok(flip(c, true));
    const events = sqliteClient(s.ctx.db)
      .prepare(
        "SELECT action, actor, details FROM audit_events WHERE action IN ('mcp.enabled','mcp.disabled') ORDER BY rowid",
      )
      .all() as { action: string; actor: string; details: string }[];
    expect(events.map((e) => e.action)).toEqual(['mcp.enabled', 'mcp.disabled', 'mcp.enabled']);
    expect(events.every((e) => e.actor === 'user')).toBe(true);
    expect(JSON.parse(events[0]?.details ?? '{}')).toEqual({ enabled: true });
  });

  it('closes a consent request that was open when MCP was switched off', async () => {
    const s = await owned();
    const c = s.client;
    await c.ok(flip(c, true));
    const reg = (await (await register(s.app)).json()) as { client_id: string };
    const { challenge } = pkce();
    const rid = requestId(await authorize(s.app, { client_id: reg.client_id, challenge }));
    await c.ok(flip(c, false));
    for (const res of [
      await c.get(`/api/oauth/requests/${rid}`),
      await c.post(`/api/oauth/requests/${rid}/decision`, { decision: 'deny' }),
    ]) {
      expect(res.status).toBe(409);
      expect(((await res.json()) as { code: string }).code).toBe('OAUTH_REQUEST_CLOSED');
    }
    // Nothing was decided: switching it back on, the owner can still answer.
    await c.ok(flip(c, true));
    expect((await c.get(`/api/oauth/requests/${rid}`)).status).toBe(200);
  });

  it('keeps the owner-side screens working while MCP is off', async () => {
    const s = await owned();
    const c = s.client;
    const t = await localToken(c);
    for (const path of [
      '/api/connected-apps',
      '/api/pending',
      '/api/audit-events',
      '/api/mcp/status',
    ])
      expect((await c.get(path)).status, path).toBe(200);
    await c.ok(c.post(`/api/connected-apps/${t.id}/revoke`));
  });
});

describe('the operator override', () => {
  it('on: MCP works, the toggle is locked, the stored value stays whatever it was', async () => {
    const s = await owned({ SESHATLAS_MCP_ENABLED: 'true' });
    const c = s.client;
    expect(await status(c)).toMatchObject({
      enabled: true,
      source: 'operator',
      locked_by_operator: true,
    });
    const t = await localToken(c, { scopes: ['packs:read'] });
    expect((await mcpCall(s, t.token)).status).toBe(200); // the setting is still false

    for (const enabled of [true, false]) {
      const refused = await flip(c, enabled); // any change attempt, either way
      expect(refused.status).toBe(409);
      expect(await refused.json()).toMatchObject({
        code: 'MCP_LOCKED_BY_OPERATOR',
        errors: [{ pointer: '/body/enabled' }],
      });
    }
    // Settings still save, the owner's stored switch is untouched, and nothing was audited.
    await c.ok(await putSettings(c, { show_streaks: true }));
    expect(
      (
        sqliteClient(s.ctx.db).prepare('SELECT mcp_enabled AS on_ FROM settings').get() as {
          on_: number;
        }
      ).on_,
    ).toBe(0);
    expect(
      (
        sqliteClient(s.ctx.db)
          .prepare("SELECT count(*) AS n FROM audit_events WHERE action LIKE 'mcp.%abled'")
          .get() as { n: number }
      ).n,
    ).toBe(0);
  });

  it('off: MCP is unreachable even though the owner switched it on earlier', async () => {
    const s = await owned();
    const c = s.client;
    const t = await localToken(c, { scopes: ['packs:read'] });
    await c.ok(flip(c, true));
    expect((await mcpCall(s, t.token)).status).toBe(200);
    // The operator restarts the server with the variable set to false.
    (s.ctx.config.mcp as { enabledOverride: boolean | undefined }).enabledOverride = false;
    await expectEverythingOff(s, t.token);
    expect(await status(c)).toMatchObject({
      enabled: false,
      source: 'operator',
      locked_by_operator: true,
    });
    expect((await flip(c, false)).status).toBe(409);
    // Taking the override away gives the decision back to the owner, whose switch is still on.
    (s.ctx.config.mcp as { enabledOverride: boolean | undefined }).enabledOverride = undefined;
    expect((await mcpCall(s, t.token)).status).toBe(200);
  });

  it('refuses a value that is not true or false at boot', async () => {
    await expect(testServer({ SESHATLAS_MCP_ENABLED: 'maybe' })).rejects.toThrow(
      /SESHATLAS_MCP_ENABLED/,
    );
  });
});

describe('only the owner flips it', () => {
  it('refuses a bearer token, no session, a missing CSRF token and a foreign origin', async () => {
    const s = await owned();
    await s.client.ok(flip(s.client, true));
    const t = await localToken(s.client);
    const anon = s.newClient();
    const turnOff = { enabled: false };
    expect(
      (
        await anon.put('/api/mcp/enabled', turnOff, {
          headers: { authorization: `Bearer ${t.token}` },
        })
      ).status,
    ).toBe(401);
    expect((await anon.put('/api/mcp/enabled', turnOff)).status).toBe(401);
    expect((await s.client.put('/api/mcp/enabled', turnOff, { noCsrf: true })).status).toBe(403);
    expect(
      (
        await s.client.put('/api/mcp/enabled', turnOff, {
          headers: { origin: 'https://evil.example' },
        })
      ).status,
    ).toBe(403);
    // Only { enabled: boolean } is accepted.
    for (const body of [{}, { enabled: 'yes' }, { enabled: true, extra: 1 }])
      expect((await s.client.put('/api/mcp/enabled', body)).status).toBe(422);
    expect((await status(s.client)).enabled).toBe(true);
  });
});
