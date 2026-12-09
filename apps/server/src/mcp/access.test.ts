// sqlite-only: raw SQLite handle (sqliteClient)
// Who may call /mcp, and what a call may do (SPEC §11.1, §11.2, ADR-0021, ADR-0022): the bearer token is
// checked on every call (audience, expiry, client status, scopes), refused calls never reach a tool body,
// Host and Origin are validated before anything else, there is no CORS, and an MCP token is worth nothing
// on the cookie-authenticated /api surface.
import { TOOLS } from '@seshatlas/mcp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { connect, RESOURCE } from '../oauth/testing.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import {
  ALL_GRANTABLE,
  AUTHOR,
  footprint,
  modern,
  newReading,
  pinClock,
  type Reply,
  result,
  sql,
  tick,
  tokenWith,
  without,
} from './fixtures-a.js';
import { hostAllowed, originAllowed } from './http.js';
import { callTool, HEADERS, localToken, rpc } from './testing.js';

const METADATA = 'http://localhost/.well-known/oauth-protected-resource/mcp';
const MISSING = '01a1915b-e080-7257-b9b2-4b8f561d0000';

let srv: TestServer;
let owner: TestClient;
let all: { token: string; id: string }; // every scope, a generous rate limit
let r1: string;
let entityId: string;

const proposal = () => ({ reading_id: r1, body_markdown: 'probe', author: AUTHOR });
const tools = (token: string | null, name: string, args: Record<string, unknown> = {}) =>
  rpc(srv.app, token, 'tools/call', { name, arguments: args });
const patchApp = (id: string, body: Record<string, unknown>) =>
  owner.ok(owner.patch(`/api/connected-apps/${id}`, body));

/** The 401 an MCP client reads to start OAuth: Bearer, invalid_token, and where the metadata lives. */
function expectChallenge(r: Reply, error = 'invalid_token') {
  expect(r.status).toBe(401);
  const h = r.headers.get('www-authenticate') ?? '';
  expect(h.startsWith('Bearer ')).toBe(true);
  expect(h).toContain(`error="${error}"`);
  expect(h).toContain(`resource_metadata="${METADATA}"`);
  expect(r.message?.result).toBeUndefined();
}
const corsHeaders = (r: { headers: Headers }) =>
  [...r.headers.keys()].filter((k) => k.startsWith('access-control-'));

beforeAll(async () => {
  pinClock();
  srv = await testServer();
  owner = srv.client;
  await owner.setup();
  all = await tokenWith(owner, ALL_GRANTABLE);
  await patchApp(all.id, { rate_limit_per_min: 6000 });
  r1 = await newReading(owner);
  entityId = (
    await owner.ok<{ id: string }>(
      owner.post('/api/entities', { type: 'person', name: 'Pat Person' }),
      201,
    )
  ).id;
}, 60_000);
afterAll(async () => {
  vi.useRealTimers();
  await srv.close();
});

describe('authentication', () => {
  it('answers 401 with a Bearer challenge that points at the protected-resource metadata', async () => {
    const before = await footprint(srv);
    const r = await tools(null, 'get_policy');
    expectChallenge(r);
    expect(r.headers.get('www-authenticate')).toBe(
      `Bearer error="invalid_token", error_description="Missing Authorization header", resource_metadata="${METADATA}"`,
    );
    expect(await footprint(srv)).toEqual(before);
    // The URL in the challenge is live and names this endpoint as the resource.
    const meta = await srv.app.request('/.well-known/oauth-protected-resource/mcp', {
      headers: { host: 'localhost' },
    });
    expect(meta.status).toBe(200);
    expect(((await meta.json()) as { resource: string }).resource).toBe('http://localhost/mcp');
  });

  it('refuses garbage, wrong-scheme, truncated and oversized tokens with 401', async () => {
    const real = all.token;
    const attempts: [string, Record<string, string>][] = [
      ['garbage', { authorization: 'Bearer not-a-token' }],
      ['empty bearer', { authorization: 'Bearer ' }],
      ['basic scheme', { authorization: `Basic ${real}` }],
      ['no scheme', { authorization: real }],
      [
        'last character changed',
        { authorization: `Bearer ${real.slice(0, -1)}${real.endsWith('a') ? 'b' : 'a'}` },
      ],
      ['truncated', { authorization: `Bearer ${real.slice(0, -4)}` }],
      ['too long', { authorization: `Bearer ${real}${'A'.repeat(300)}` }],
    ];
    for (const [label, headers] of attempts) {
      const r = await rpc(srv.app, null, 'tools/list', {}, { headers });
      expect(r.status, label).toBe(401);
      expect(r.headers.get('www-authenticate'), label).toContain('Bearer');
      expect(r.message?.result, label).toBeUndefined();
    }
    // A flood of bad tokens does not spend the real client's budget.
    expect((await tools(real, 'get_policy')).status).toBe(200);
  });

  it('ignores a token in the query string or the body', async () => {
    for (const path of [
      `/mcp?access_token=${all.token}`,
      `/mcp?token=${all.token}`,
      `/mcp?authorization=Bearer%20${all.token}`,
    ]) {
      const res = await srv.app.request(path, {
        method: 'POST',
        headers: { ...HEADERS, 'mcp-protocol-version': '2025-06-18' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      });
      expect(res.status, path).toBe(401);
    }
    const inBody = await rpc(srv.app, null, 'tools/list', { access_token: all.token });
    expect(inBody.status).toBe(401);
  });

  it('does not take the owner session cookie for authentication, with or without a bad bearer', async () => {
    const body = { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} };
    const headers = {
      host: 'localhost',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-06-18',
    };
    const cookieOnly = await owner.post('/mcp', body, { headers });
    expect(cookieOnly.status).toBe(401);
    expect(cookieOnly.headers.get('www-authenticate')).toContain('Bearer');
    const cookiePlusGarbage = await owner.post('/mcp', body, {
      headers: { ...headers, authorization: 'Bearer nope' },
    });
    expect(cookiePlusGarbage.status).toBe(401);
    // The cookie client is still the owner on /api: the 401 was about /mcp only.
    expect((await owner.get('/api/connected-apps')).status).toBe(200);
  });

  it('accepts an OAuth access token, and refuses one issued for another resource, or a refresh token', async () => {
    const g = await connect(srv, owner, { name: 'Connector A' });
    const ok = await rpc(srv.app, g.access_token, 'tools/list');
    expect(ok.status).toBe(200);
    expect((await callTool(srv.app, g.access_token, 'get_policy')).isError).toBe(false);
    expectChallenge(await rpc(srv.app, g.refresh_token, 'tools/list')); // refresh tokens are not bearer tokens

    // RFC 8707: the audience is checked on every call. Re-point the stored row at another resource.
    const moved = sqliteClient(srv.ctx.db)
      .prepare(
        "UPDATE oauth_tokens SET resource = 'http://localhost/elsewhere' WHERE client_id = ? AND kind = 'access'",
      )
      .run(g.client_id);
    expect(moved.changes).toBe(1);
    expectChallenge(await rpc(srv.app, g.access_token, 'tools/list'));
    sqliteClient(srv.ctx.db)
      .prepare("UPDATE oauth_tokens SET resource = ? WHERE client_id = ? AND kind = 'access'")
      .run(RESOURCE, g.client_id);
    expect((await rpc(srv.app, g.access_token, 'tools/list')).status).toBe(200);
    // ...and a token with no stored audience at all is no access token.
    sqliteClient(srv.ctx.db)
      .prepare("UPDATE oauth_tokens SET resource = NULL WHERE client_id = ? AND kind = 'access'")
      .run(g.client_id);
    expectChallenge(await rpc(srv.app, g.access_token, 'tools/list'));
  });

  it('cuts a token off on the very next call after revoke or delete', async () => {
    const revoked = await localToken(owner);
    const deleted = await localToken(owner);
    const oauth = await connect(srv, owner, { name: 'Connector B' });
    for (const t of [revoked.token, deleted.token, oauth.access_token])
      expect((await tools(t, 'get_policy')).status).toBe(200);

    await owner.ok(owner.post(`/api/connected-apps/${revoked.id}/revoke`, {}));
    expectChallenge(await tools(revoked.token, 'get_policy'));
    await owner.ok(owner.post(`/api/connected-apps/${oauth.client_id}/revoke`, {}));
    expectChallenge(await tools(oauth.access_token, 'get_policy'));
    expect((await tools(deleted.token, 'get_policy')).status).toBe(200); // the others are untouched

    await owner.ok(owner.delete(`/api/connected-apps/${deleted.id}`));
    expectChallenge(await tools(deleted.token, 'get_policy'));
    expect(await sql(srv, 'SELECT 1 FROM oauth_tokens WHERE client_id = ?', deleted.id)).toEqual(
      [],
    );
    expect(await sql(srv, 'SELECT status FROM oauth_clients WHERE id = ?', revoked.id)).toEqual([
      { status: 'revoked' },
    ]);
  });
});

describe('expiry', () => {
  it('stops a local token after its 90 days and an access token after one hour', async () => {
    const s = await testServer();
    const wall = Date.now(); // the faked Date is global: put it back for the other tests
    try {
      await s.client.setup();
      const local = await localToken(s.client);
      const g = await connect(s, s.client, { name: 'Expiring' });
      const call = (t: string) => rpc(s.app, t, 'tools/list');
      expect((await call(local.token)).status).toBe(200);
      expect((await call(g.access_token)).status).toBe(200);

      tick(s, 3_600_000 + 1);
      expectChallenge(await call(g.access_token));
      expect((await call(local.token)).status).toBe(200);

      tick(s, 88 * 86_400_000); // day 88 and a bit
      expect((await call(local.token)).status).toBe(200);
      tick(s, 3 * 86_400_000); // day 91
      expectChallenge(await call(local.token));
      expect(
        await sql(s, 'SELECT revoked_ms FROM oauth_tokens WHERE client_id = ?', local.id),
      ).toEqual([{ revoked_ms: null }]); // expiry, not revocation
    } finally {
      vi.setSystemTime(wall);
      await s.close();
    }
  });
});

describe('scopes, per tool', () => {
  const REQUIRED: Record<string, string[]> = {
    get_policy: [],
    list_decks: ['packs:read'],
    get_deck: ['packs:read'],
    get_card: ['packs:read'],
    list_spreads: ['packs:read'],
    get_spread: ['packs:read'],
    search_readings: ['readings:read'],
    get_reading: ['readings:read'],
    get_context_bundle: ['readings:read'],
    list_open_predictions: ['readings:read'],
    list_entities: ['entities:read'],
    get_entity: ['entities:read'],
    get_astro_context: ['context:read'],
    get_entity_chart: ['entities:read_sensitive', 'context:read'],
    get_statistics: ['stats:read'],
    add_interpretation: ['interpretations:write'],
  };
  const args = (name: string): Record<string, unknown> =>
    ({
      get_deck: { deck_id: 'rws-1909' },
      get_card: { canonical: 'tarot:cups:03' },
      get_spread: { spread_id: 'three-card' },
      get_reading: { reading_id: r1 },
      get_context_bundle: { reading_id: r1 },
      get_entity: { entity_id: entityId },
      get_entity_chart: { entity_id: entityId },
      get_astro_context: { datetime: '2026-10-31T17:48:00+08:00', tz: 'Asia/Kuala_Lumpur' },
      add_interpretation: proposal(),
    })[name] ?? {};

  it('matches the required scopes written down here (a change must be deliberate)', () => {
    expect(Object.fromEntries(TOOLS.map((t) => [t.name, [...t.scopes]]))).toEqual(REQUIRED);
  });

  for (const spec of TOOLS) {
    const need = REQUIRED[spec.name] ?? [];
    // get_entity_chart needs both: drop each alone, then both.
    const drops = need.length === 2 ? [[need[0]], [need[1]], need] : need.length ? [need] : [];

    it(`${spec.name}: ${need.length ? `refused without ${need.join(' + ')}` : 'needs no scope'}, runs with exactly its scopes`, async () => {
      for (const drop of drops) {
        const t = await tokenWith(owner, without(...(drop as string[])));
        const before = await footprint(srv);
        const r = await tools(t.token, spec.name, args(spec.name));
        // The SDK's scope challenge answers before the tool body exists: HTTP 403, RFC 6750 insufficient_scope.
        expect(r.status, `${spec.name} without ${drop}`).toBe(403);
        const h = r.headers.get('www-authenticate') ?? '';
        expect(h).toContain('error="insufficient_scope"');
        expect(h).toContain(`scope="${need.join(' ')}"`);
        expect(h).toContain(`resource_metadata="${METADATA}"`);
        expect(JSON.parse(r.raw).error).toBe('insufficient_scope');
        // Nothing ran: no export record, no interpretation. The refusal itself is audited, once.
        const after = await footprint(srv);
        expect({ ...after, audits: 0 }, `${spec.name} without ${drop}`).toEqual({
          ...before,
          audits: 0,
        });
        expect(after.audits, `${spec.name} audit`).toBe(before.audits + 1);
      }
      // Control: a token holding only what the tool needs gets through (so the 403 above was the scope).
      const c = await tokenWith(owner, need.length ? need : ['packs:read'], {
        redaction_profile: 'none',
      });
      const before = await footprint(srv);
      const ok = await callTool(srv.app, c.token, spec.name, args(spec.name));
      expect(ok.status).toBe(200);
      expect(ok.isError, ok.text.slice(0, 200)).toBe(false);
      expect((await footprint(srv)).audits).toBe(before.audits + 1);
      if (spec.writes)
        expect((await footprint(srv)).interpretations).toBe(before.interpretations + 1);
    });
  }

  it('applies the same gate to a batch, so a forbidden call cannot ride along an allowed one', async () => {
    const t = await tokenWith(owner, ['packs:read']);
    const before = await footprint(srv);
    const call = (id: number, name: string, a: Record<string, unknown>) => ({
      jsonrpc: '2.0',
      id,
      method: 'tools/call',
      params: { name, arguments: a },
    });
    const res = await srv.app.request('/mcp', {
      method: 'POST',
      headers: {
        ...HEADERS,
        'mcp-protocol-version': '2025-06-18',
        authorization: `Bearer ${t.token}`,
      },
      body: JSON.stringify([
        call(1, 'list_decks', {}),
        call(2, 'add_interpretation', args('add_interpretation')),
      ]),
    });
    expect(res.status).toBe(403);
    expect(res.headers.get('www-authenticate')).toContain('scope="interpretations:write"');
    // Nothing of the batch ran (the allowed call did not ride along); the refusal is audited once.
    expect(await footprint(srv)).toEqual({ ...before, audits: before.audits + 1 });
    // The 2026-07-28 era does not take batches at all.
    const m = await srv.app.request('/mcp', {
      method: 'POST',
      headers: {
        ...HEADERS,
        'mcp-protocol-version': '2026-07-28',
        'mcp-method': 'tools/call',
        'mcp-name': 'list_decks',
        authorization: `Bearer ${t.token}`,
      },
      body: JSON.stringify([
        call(1, 'list_decks', {}),
        call(2, 'add_interpretation', args('add_interpretation')),
      ]),
    });
    expect(m.status).toBe(400);
    expect(await footprint(srv)).toEqual({ ...before, audits: before.audits + 1 }); // only the 403 above
  });

  it('cannot be dodged with the 2026-07-28 headers: a tool name that disagrees with the body is refused', async () => {
    const t = await tokenWith(owner, ['packs:read']);
    const before = await footprint(srv);
    // Mcp-Name claims the allowed tool; the body asks for the forbidden one.
    const r = await modern(
      srv,
      t.token,
      'tools/call',
      { name: 'get_reading', arguments: { reading_id: r1 } },
      { name: 'list_decks' },
    );
    expect(r.status).toBe(400);
    expect(r.message?.error?.code).toBe(-32020);
    // Agreeing headers get the scope refusal.
    const honest = await modern(
      srv,
      t.token,
      'tools/call',
      { name: 'get_reading', arguments: { reading_id: r1 } },
      { name: 'get_reading' },
    );
    expect(honest.status).toBe(403);
    // Only the honest refusal is audited; the mismatch never reached the scope gate.
    expect(await footprint(srv)).toEqual({ ...before, audits: before.audits + 1 });
    // A tool name that is not a string, or that is spelled differently, matches no tool.
    for (const name of [['get_reading'], 'Get_Reading', 'get_reading ']) {
      const x = await rpc(srv.app, t.token, 'tools/call', { name, arguments: { reading_id: r1 } });
      expect(x.status).toBe(200);
      expect(x.message?.error?.code, JSON.stringify(name)).toBe(-32602);
    }
    expect(await footprint(srv)).toEqual({ ...before, audits: before.audits + 1 }); // nothing more than the 403
  });

  it('applies to resources and prompts too', async () => {
    const t = await tokenWith(owner, ['context:read']); // none of packs, readings, entities
    const before = await footprint(srv);
    const cases: [string, string][] = [
      ['seshatlas://decks/rws-1909', 'packs:read'],
      ['seshatlas://spreads/three-card', 'packs:read'],
      [`seshatlas://readings/${r1}`, 'readings:read'],
      [`seshatlas://entities/${entityId}`, 'entities:read'],
    ];
    for (const [uri, scope] of cases) {
      const r = await rpc(srv.app, t.token, 'resources/read', { uri });
      expect(r.status, uri).toBe(403);
      expect(r.headers.get('www-authenticate'), uri).toContain(`scope="${scope}"`);
    }
    // Prompts only exist for a client that may read readings.
    const list = await rpc(srv.app, t.token, 'prompts/list');
    expect(result<{ prompts: unknown[] }>(list).prompts).toEqual([]);
    const got = await rpc(srv.app, t.token, 'prompts/get', {
      name: 'tpl.standard-tarot',
      arguments: { reading_id: r1 },
    });
    expect(got.message?.result).toBeUndefined();
    expect(got.message?.error).toBeDefined();
    // Four refused resource reads, each audited; the prompt does not exist for this client at all.
    expect(await footprint(srv)).toEqual({ ...before, audits: before.audits + cases.length });
    // Listing templates reveals no content and needs no scope.
    expect((await rpc(srv.app, t.token, 'resources/templates/list')).status).toBe(200);
  });

  it('refuses before it looks anything up, so a missing scope does not reveal what exists', async () => {
    const t = await tokenWith(owner, ['packs:read']);
    const real = await tools(t.token, 'get_reading', { reading_id: r1 });
    const missing = await tools(t.token, 'get_reading', { reading_id: MISSING });
    expect([real.status, missing.status]).toEqual([403, 403]);
    expect(real.raw).toBe(missing.raw);
    const uri = (id: string) =>
      rpc(srv.app, t.token, 'resources/read', { uri: `seshatlas://readings/${id}` });
    const [a, b] = [await uri(r1), await uri(MISSING)];
    expect([a.status, b.status]).toEqual([403, 403]);
    expect(a.raw).toBe(b.raw);
  });

  it('takes effect on the next call with the same token when the owner narrows the client', async () => {
    const t = await tokenWith(owner, ALL_GRANTABLE);
    await patchApp(t.id, { rate_limit_per_min: 6000 });
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(200);
    await patchApp(t.id, { scopes: without('readings:read') });
    const refused = await tools(t.token, 'get_reading', { reading_id: r1 });
    expect(refused.status).toBe(403);
    expect(refused.headers.get('www-authenticate')).toContain('scope="readings:read"');
    expect((await tools(t.token, 'list_decks')).status).toBe(200); // the rest keeps working
    // Narrowing to one scope: everything else is refused at once.
    await patchApp(t.id, { scopes: ['stats:read'] });
    expect((await tools(t.token, 'list_decks')).status).toBe(403);
    expect((await tools(t.token, 'get_statistics')).status).toBe(200);
    expect((await tools(t.token, 'get_policy')).status).toBe(200);
    // Granting the scope back restores it: the token itself was never changed.
    await patchApp(t.id, { scopes: ALL_GRANTABLE });
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(200);
  });

  it('takes effect on the next call with the same token when the owner widens the client', async () => {
    // The grant is the single source of truth (decision 12, ADR-0030): widening it reaches the token the app holds.
    const t = await tokenWith(owner, ['packs:read']);
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(403);
    expect((await tools(t.token, 'add_interpretation', args('add_interpretation'))).status).toBe(
      403,
    );
    await patchApp(t.id, { scopes: ALL_GRANTABLE });
    expect((await tools(t.token, 'list_decks')).status).toBe(200);
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(200);
    // ... and narrowing it again takes the scope back at once.
    await patchApp(t.id, { scopes: ['packs:read'] });
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(403);
  });

  it('is not tricked by the redaction or visibility settings: they change content, never scope', async () => {
    const t = await tokenWith(owner, ['readings:read'], {
      redaction_profile: 'none',
      can_see_clients: true,
    });
    expect((await tools(t.token, 'list_entities')).status).toBe(403);
    expect((await tools(t.token, 'get_entity', { entity_id: entityId })).status).toBe(403);
  });
});

describe('Host, Origin, method and size', () => {
  it('refuses a Host that is not this server, before it looks at the token', async () => {
    for (const host of [
      'evil.example',
      'localhost.evil.example',
      'evil.example:8731',
      '999.999.999.999',
      'localhost:99999',
      'localhost evil.example',
    ]) {
      const r = await rpc(srv.app, all.token, 'tools/list', {}, { headers: { host } });
      expect(r.status, host).toBe(403);
      expect(r.message?.error?.message, host).toBe('Invalid Host header.');
    }
    // Even with no token at all the answer is 403, not 401: a rebound page learns nothing.
    expect(
      (await rpc(srv.app, null, 'tools/list', {}, { headers: { host: 'evil.example' } })).status,
    ).toBe(403);
    const noHost = await srv.app.request('/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${all.token}`,
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    expect(noHost.status).toBe(403);
  });

  it('accepts localhost, IP literals and the configured public host', async () => {
    for (const host of [
      'localhost',
      'LOCALHOST:8731',
      '127.0.0.1',
      '127.0.0.1:8731',
      '[::1]',
      '[::1]:8731',
      '192.168.1.5:80',
      '10.0.0.5',
    ]) {
      expect(
        (await rpc(srv.app, all.token, 'tools/list', {}, { headers: { host } })).status,
        host,
      ).toBe(200);
    }
    // A public URL needs a setup code to create the owner, so check the same predicate the route uses.
    const pub = await testServer({
      SESHATLAS_PUBLIC_URL: 'https://journal.example.org',
      SESHATLAS_MCP_ALLOWED_HOSTS: 'Alias.Example.Org',
    });
    try {
      const ok = (h: string) => hostAllowed(pub.ctx, h);
      expect([
        ok('journal.example.org'),
        ok('Journal.Example.Org:443'),
        ok('alias.example.org'),
      ]).toEqual([true, true, true]);
      expect([
        ok('other.example.org'),
        ok('example.org'),
        ok('journal.example.org.evil.example'),
        ok(''),
      ]).toEqual([false, false, false, false]);
      expect([ok('localhost'), ok('127.0.0.1'), ok('[::1]:80')]).toEqual([true, true, true]);
      // With a public URL the own origin is that URL, whatever Host says.
      expect(
        originAllowed(pub.ctx, 'https://journal.example.org', 'https://journal.example.org'),
      ).toBe(true);
      expect(
        originAllowed(pub.ctx, 'https://alias.example.org', 'https://journal.example.org'),
      ).toBe(false);
      expect(originAllowed(pub.ctx, undefined, 'https://journal.example.org')).toBe(true);
    } finally {
      await pub.close();
    }
  });

  // Not reachable from a browser (it never puts userinfo, a path or a fragment into Host), but a Host that is
  // not `host[:port]` is malformed and should not pass the rebinding check by being re-parsed as a URL.
  it('refuses a Host header that is not host[:port]', async () => {
    for (const host of ['evil.example@localhost', 'localhost/evil', 'localhost?x', 'localhost#x']) {
      const r = await rpc(srv.app, all.token, 'tools/list', {}, { headers: { host } });
      expect(r.status, host).toBe(403);
    }
  });

  it('refuses a foreign or null Origin and accepts only its own', async () => {
    const before = await footprint(srv);
    for (const origin of [
      'https://evil.example',
      'null',
      'http://localhost:3000',
      'https://localhost',
      'http://localhost.evil.example',
      '',
    ]) {
      // A write, so a call that got through would leave a row behind.
      const bad = await rpc(
        srv.app,
        all.token,
        'tools/call',
        { name: 'add_interpretation', arguments: proposal() },
        { headers: { origin } },
      );
      expect(bad.status, JSON.stringify(origin)).toBe(403);
      expect(bad.message?.error?.message).toBe('Invalid Origin header.');
    }
    expect(await footprint(srv)).toEqual(before);
    // Before the token is looked at, like Host.
    expect(
      (await rpc(srv.app, null, 'tools/list', {}, { headers: { origin: 'https://evil.example' } }))
        .status,
    ).toBe(403);
    expect(
      (await rpc(srv.app, all.token, 'tools/list', {}, { headers: { origin: 'http://localhost' } }))
        .status,
    ).toBe(200);
    expect((await rpc(srv.app, all.token, 'tools/list')).status).toBe(200); // no Origin at all: a non-browser client
  });

  it('lets an operator-listed Origin through and nothing else', async () => {
    const s = await testServer({ SESHATLAS_ALLOWED_ORIGINS: 'https://app.example.org' });
    try {
      await s.client.setup();
      const t = await localToken(s.client);
      expect(
        (
          await rpc(
            s.app,
            t.token,
            'tools/list',
            {},
            { headers: { origin: 'https://app.example.org' } },
          )
        ).status,
      ).toBe(200);
      expect(
        (
          await rpc(
            s.app,
            t.token,
            'tools/list',
            {},
            { headers: { origin: 'https://evil.example' } },
          )
        ).status,
      ).toBe(403);
    } finally {
      await s.close();
    }
  });

  it('sends no access-control-* header, on a success, a refusal or a preflight', async () => {
    const seen: [string, { headers: Headers }][] = [];
    const evil = { origin: 'https://evil.example', 'access-control-request-method': 'POST' };
    seen.push(['ok', await rpc(srv.app, all.token, 'tools/list')]);
    seen.push(['no token', await rpc(srv.app, null, 'tools/list')]);
    seen.push(['bad token', await rpc(srv.app, 'nope', 'tools/list')]);
    seen.push(['evil origin', await rpc(srv.app, all.token, 'tools/list', {}, { headers: evil })]);
    seen.push([
      'evil host',
      await rpc(srv.app, all.token, 'tools/list', {}, { headers: { host: 'evil.example' } }),
    ]);
    const lim = await tokenWith(owner, ['packs:read']);
    seen.push(['scope', await tools(lim.token, 'get_reading', { reading_id: r1 })]);
    for (const method of ['GET', 'DELETE', 'OPTIONS', 'PUT']) {
      seen.push([
        method,
        await srv.app.request('/mcp', {
          method,
          headers: {
            host: 'localhost',
            origin: 'http://localhost',
            'access-control-request-method': 'POST',
            authorization: `Bearer ${all.token}`,
          },
        }),
      ]);
    }
    for (const [label, res] of seen) expect(corsHeaders(res), label).toEqual([]);
  });

  it('answers a preflight and any other verb with 405 and Allow: POST', async () => {
    for (const method of ['OPTIONS', 'PUT', 'PATCH', 'GET', 'DELETE', 'HEAD']) {
      const res = await srv.app.request('/mcp', {
        method,
        headers: {
          host: 'localhost',
          origin: 'http://localhost',
          authorization: `Bearer ${all.token}`,
          'access-control-request-method': 'POST',
        },
      });
      expect(res.status, method).toBe(405);
      expect(res.headers.get('allow'), method).toBe('POST');
    }
    // A preflight from a foreign page is stopped one step earlier, by the Origin check.
    const evil = await srv.app.request('/mcp', {
      method: 'OPTIONS',
      headers: {
        host: 'localhost',
        origin: 'https://evil.example',
        'access-control-request-method': 'POST',
      },
    });
    expect(evil.status).toBe(403);
  });

  it('answers 413 for a body over 1 MiB, declared or not, and accepts one just under', async () => {
    const before = await footprint(srv);
    const post = (pad: number, extra: Record<string, string> = {}) =>
      srv.app.request('/mcp', {
        method: 'POST',
        headers: {
          ...HEADERS,
          'mcp-protocol-version': '2025-06-18',
          authorization: `Bearer ${all.token}`,
          ...extra,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: {
            name: 'add_interpretation',
            arguments: { ...proposal(), body_markdown: 'x'.repeat(pad) },
          },
        }),
      });
    const big = await post(1024 * 1024 + 10);
    expect(big.status).toBe(413);
    expect(((await big.json()) as { error: { code: number } }).error.code).toBe(-32000);
    const declared = await post(10, { 'content-length': String(2 * 1024 * 1024) });
    expect(declared.status).toBe(413);
    expect(((await declared.json()) as { error: { message: string } }).error.message).toBe(
      'The request is too large.',
    );
    expect(await footprint(srv)).toEqual(before); // neither body was read as a tool call
    // The tool's own limit is 100 000 characters: just under 1 MiB is read, then refused by validation.
    const under = await post(1024 * 1024 - 4000);
    expect(under.status).toBe(200);
    expect(await under.text()).toContain('Input validation error');
    expect(await footprint(srv)).toEqual(before);
  });

  it('answers a modern subscriptions/listen with an error instead of holding a stream open', async () => {
    const done = <T>(p: Promise<T>) =>
      Promise.race([
        p,
        new Promise<never>((_, no) =>
          setTimeout(() => no(new Error('request did not finish')), 4000),
        ),
      ]);
    const r = await done(
      modern(srv, all.token, 'subscriptions/listen', { notifications: { toolsListChanged: true } }),
    );
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('application/json'); // not text/event-stream
    expect(r.message?.error).toMatchObject({ code: -32603, message: 'Subscription limit reached' });
    // The 2025 era has no such method.
    const legacy = await done(
      rpc(srv.app, all.token, 'subscriptions/listen', {
        notifications: { toolsListChanged: true },
      }),
    );
    expect(legacy.message?.error?.code).toBe(-32601);
  });
});

describe('rate limit', () => {
  it('answers 429 with Retry-After on the call over the limit, runs no body, and recovers after a minute', async () => {
    const t = await tokenWith(owner, ALL_GRANTABLE);
    const other = await tokenWith(owner, ALL_GRANTABLE);
    await patchApp(t.id, { rate_limit_per_min: 3 });
    for (let i = 0; i < 3; i++)
      expect((await tools(t.token, 'get_policy')).status, `call ${i + 1}`).toBe(200);
    const before = await footprint(srv);
    const limited = await tools(t.token, 'add_interpretation', proposal());
    expect(limited.status).toBe(429);
    expect(limited.message?.error?.code).toBe(-32000);
    const retry = Number(limited.headers.get('retry-after'));
    expect(Number.isInteger(retry) && retry >= 1 && retry <= 60).toBe(true);
    expect(corsHeaders(limited)).toEqual([]);
    expect(await footprint(srv)).toEqual(before); // the proposal was never written
    // Other connections have their own budget.
    expect((await tools(other.token, 'get_policy')).status).toBe(200);
    tick(srv, 61_000);
    expect((await tools(t.token, 'get_policy')).status).toBe(200);
    expect((await tools(t.token, 'get_policy')).status).toBe(200);
    expect((await tools(t.token, 'get_policy')).status).toBe(200);
    expect((await tools(t.token, 'get_policy')).status).toBe(429);
  });
});

describe('MCP switched off', () => {
  it('answers 404 on /mcp and on every OAuth endpoint', async () => {
    const off = await testServer({ SESHATLAS_MCP_ENABLED: 'false' });
    try {
      await off.client.setup();
      const hit = async (path: string, init: RequestInit = {}) =>
        (
          await off.app.request(path, {
            ...init,
            headers: { host: 'localhost', ...(init.headers as object) },
          })
        ).status;
      const json = { 'content-type': 'application/json' };
      const form = { 'content-type': 'application/x-www-form-urlencoded' };
      expect(
        await hit('/mcp', {
          method: 'POST',
          headers: {
            ...json,
            accept: 'application/json, text/event-stream',
            authorization: 'Bearer x',
          },
          body: '{}',
        }),
      ).toBe(404);
      expect(await hit('/mcp')).toBe(404);
      expect(
        await hit('/oauth/register', {
          method: 'POST',
          headers: json,
          body: JSON.stringify({ client_name: 'x', redirect_uris: ['http://localhost:7777/cb'] }),
        }),
      ).toBe(404);
      expect(await hit('/oauth/authorize?client_id=x&response_type=code')).toBe(404);
      expect(
        await hit('/oauth/token', {
          method: 'POST',
          headers: form,
          body: 'grant_type=refresh_token&refresh_token=x&client_id=x',
        }),
      ).toBe(404);
      expect(await hit('/oauth/revoke', { method: 'POST', headers: form, body: 'token=x' })).toBe(
        404,
      );
      expect(await hit('/.well-known/oauth-authorization-server')).toBe(404);
      expect(await hit('/.well-known/oauth-protected-resource/mcp')).toBe(404);
      const status = await off.client.ok<{
        enabled: boolean;
        endpoint_url: string | null;
        oauth_enabled: boolean;
      }>(off.client.get('/api/mcp/status'));
      expect(status).toMatchObject({ enabled: false, endpoint_url: null, oauth_enabled: false });
    } finally {
      await off.close();
    }
  });
});

describe('an MCP token on the cookie-authenticated API', () => {
  /** A valid bearer token and no session cookie: 401 UNAUTHENTICATED, never 403 and never a result. */
  async function api(method: string, path: string, token: string, body?: unknown) {
    const res = await srv.app.request(path, {
      method,
      headers: {
        host: 'localhost',
        origin: 'http://localhost',
        authorization: `Bearer ${token}`,
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, body: (await res.json()) as { code?: string } };
  }

  it('is refused on the queue, the connected-apps screen, readings and token minting', async () => {
    const oauth = await connect(srv, owner, { name: 'Connector C' });
    const pending = (await tools(all.token, 'add_interpretation', proposal())).message?.result as {
      content: { text: string }[];
    };
    const pendingId = (JSON.parse(pending.content[0]?.text ?? '{}') as { id: string }).id;
    expect(pendingId).toBeTruthy();
    const before = await footprint(srv);
    const tokensBefore = await sql(srv, 'SELECT count(*) AS n FROM oauth_clients');
    for (const token of [all.token, oauth.access_token]) {
      for (const [method, path, body] of [
        ['GET', '/api/pending', undefined],
        ['GET', '/api/pending/count', undefined],
        ['POST', `/api/interpretations/${pendingId}/accept`, {}],
        ['POST', `/api/interpretations/${pendingId}/reject`, {}],
        ['GET', '/api/connected-apps', undefined],
        ['GET', '/api/readings', undefined],
        ['POST', '/api/connected-apps/local-tokens', { scopes: ['packs:read'] }],
        ['PATCH', `/api/connected-apps/${all.id}`, { scopes: ['packs:read'] }],
        ['POST', `/api/connected-apps/${all.id}/revoke`, {}],
      ] as const) {
        const r = await api(method, path, token, body);
        expect(r.status, `${method} ${path}`).toBe(401);
        expect(r.body.code, `${method} ${path}`).toBe('UNAUTHENTICATED');
      }
    }
    // Nothing changed: the proposal is still pending and no client appeared or lost a scope.
    expect(await sql(srv, 'SELECT status FROM interpretations WHERE id = ?', pendingId)).toEqual([
      { status: 'pending' },
    ]);
    expect(await sql(srv, 'SELECT count(*) AS n FROM oauth_clients')).toEqual(tokensBefore);
    expect(await footprint(srv)).toEqual(before);
    expect((await tools(all.token, 'list_decks')).status).toBe(200); // not revoked by the attempt above
  });
});
