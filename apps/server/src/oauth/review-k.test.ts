// M4.2 independent review (docs/security-review.md, "M4.2 independent review"): attacks on the loopback any-port rule
// (ADR-0035), on what a consent or permission answer can grant, on the provenance label, and on the permission mute.
// Everything here goes through the real HTTP surface (Hono's `app.request`), the way a browser or a hostile app would.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { coarsenIp } from '../auth/device.js';
import { newReading, pinClock, tick, tokenWith } from '../mcp/fixtures-a.js';
import { rpc } from '../mcp/testing.js';
import { type TestServer, testServer } from '../test/harness.js';
import {
  authorize,
  dbAll,
  decide,
  exchange,
  expectErrorPage,
  grantCode,
  pkce,
  REDIRECT,
  refresh,
  register,
  requestId,
  resetOAuth,
  tablesHolding,
} from './testing.js';

const servers: TestServer[] = [];
async function server(env: Record<string, string> = {}): Promise<TestServer> {
  const s = await testServer(env);
  servers.push(s);
  return s;
}
afterAll(async () => {
  vi.useRealTimers();
  await Promise.all(servers.map((s) => s.close()));
});

const regAt = async (s: TestServer, uri: string, headers: Record<string, string> = {}) =>
  (
    (await (await register(s.app, { redirect_uris: [uri] }, headers)).json()) as {
      client_id: string;
    }
  ).client_id;
const ask = (s: TestServer, client_id: string, redirect_uri: string) =>
  authorize(s.app, { client_id, redirect_uri, challenge: pkce().challenge, state: 's' });

describe('K: redirect URIs that try to pass for a registered loopback address', () => {
  // Every one of these must end in a plain error page: no Location header, nothing echoed, no consent request.
  const REGISTERED = 'http://127.0.0.1:7000/cb';
  const HOSTILE = [
    // look-alike hosts and user info
    'http://127.0.0.1.evil.test:7000/cb',
    'http://localhost.evil.test:7000/cb',
    'http://127.0.0.1@evil.test:80/cb',
    'http://127.0.0.1:80@evil.test/cb',
    'http://evil.test@127.0.0.1:7000/cb',
    'http://127.0.0.1:7000@evil.test/cb',
    // other spellings of the same address (the URL parser rewrites them, so the client's spelling is refused)
    'http://2130706433/cb',
    'http://2130706433:7000/cb',
    'http://0x7f.1:7000/cb',
    'http://0x7f000001:7000/cb',
    'http://0177.0.0.1:7000/cb',
    'http://127.1:7000/cb',
    'http://127.0.1:7000/cb',
    'http://127.0.0.1.:7000/cb',
    'http://[::ffff:127.0.0.1]:7000/cb',
    'http://[::ffff:7f00:1]:7000/cb',
    'http://[0:0:0:0:0:0:0:1]:7000/cb',
    'http://[::1]:7000/cb',
    'http://localhost:7000/cb',
    'http://LOCALHOST:7000/cb',
    'http://0.0.0.0:7000/cb',
    // ports
    'http://127.0.0.1:65536/cb',
    'http://127.0.0.1:99999999999/cb',
    'http://127.0.0.1:-1/cb',
    'http://127.0.0.1:abc/cb',
    'http://127.0.0.1:/cb', // the parser drops an empty port: not the client's spelling
    'http://127.0.0.1:07000/cb',
    'http://127.0.0.1: 7000/cb',
    'http://127.0.0.1:80%2f../cb',
    'http://127.0.0.1:7000%2f@evil.test/cb',
    // path
    'http://127.0.0.1:7000/cb/',
    'http://127.0.0.1:7000/CB',
    'http://127.0.0.1:7000/Cb',
    'http://127.0.0.1:7000//cb',
    'http://127.0.0.1:7000/./cb',
    'http://127.0.0.1:7000/x/../cb',
    'http://127.0.0.1:7000/%2e%2e/cb',
    'http://127.0.0.1:7000/%2E%2E/cb',
    'http://127.0.0.1:7000/cb/%2e%2e/cb',
    'http://127.0.0.1:7000/cb%2f..%2fadmin',
    'http://127.0.0.1:7000/cb%0d%0aSet-Cookie:x=1',
    'http://127.0.0.1:7000/cb%00',
    'http://127.0.0.1:7000/cb;x=1',
    'http://127.0.0.1:7000/cb\\..\\x',
    'http://127.0.0.1:7000/cb\t',
    `http://127.0.0.1:7000/cb${String.fromCharCode(0x202e)}`,
    'http://127.0.0.1:7000/cb ',
    ' http://127.0.0.1:7000/cb',
    // query, fragment, scheme
    'http://127.0.0.1:7000/cb?x=1',
    'http://127.0.0.1:7000/cb?',
    'http://127.0.0.1:7000/cb#f',
    'http://127.0.0.1:7000/cb#',
    'http://127.0.0.1:7000/cb?redirect=http://evil.test/',
    'https://127.0.0.1:7000/cb',
    'HTTP://127.0.0.1:7000/cb',
    'ftp://127.0.0.1:7000/cb',
    'javascript:alert(1)',
    'data:text/html,hi',
    '//127.0.0.1:7000/cb',
    '/cb',
    'cb',
    '',
  ];

  it.each(HOSTILE)('%j is refused with a fixed page, never a redirect', async (uri) => {
    const s = await server();
    const client_id = await regAt(s, REGISTERED);
    const res = await ask(s, client_id, uri);
    await expectErrorPage(res, 400, ['evil', '7000', '127.0.0.1']);
    expect(await dbAll(s, 'SELECT id FROM oauth_requests')).toEqual([]);
  });

  it('only the port moves, and the port is any valid one', async () => {
    const s = await server();
    const client_id = await regAt(s, REGISTERED);
    for (const port of ['1', '1024', '8080', '54321', '65535', '7000']) {
      const res = await ask(s, client_id, `http://127.0.0.1:${port}/cb`);
      expect(res.status, port).toBe(302);
      expect(res.headers.get('location')).toMatch(/^\/oauth\/consent\?request=/);
    }
  });

  it('port 0 is accepted as an address (a browser cannot connect to it) and nothing else about it is special', async () => {
    const s = await server();
    const client_id = await regAt(s, REGISTERED);
    expect((await ask(s, client_id, 'http://127.0.0.1:0/cb')).status).toBe(302);
  });

  it('refuses the same list at registration, except the spellings that are simply another valid loopback address', async () => {
    const s = await server();
    const valid = new Set([
      'http://[::1]:7000/cb',
      'http://localhost:7000/cb',
      'http://127.0.0.1:7000/cb/',
      'http://127.0.0.1:7000/CB',
      'http://127.0.0.1:7000/Cb',
      'http://127.0.0.1:7000//cb',
      'http://127.0.0.1:7000/cb%2f..%2fadmin',
      'http://127.0.0.1:7000/cb%0d%0aSet-Cookie:x=1',
      'http://127.0.0.1:7000/cb%00',
      'http://127.0.0.1:7000/cb;x=1',
    ]);
    for (const uri of HOSTILE) {
      await resetOAuth(s); // ten registrations an hour is the limiter's business, not this test's
      const res = await register(s.app, { redirect_uris: [uri] });
      if (valid.has(uri)) expect(res.status, uri).toBe(201);
      else expect(res.status, uri).toBe(400);
    }
  });

  it('a host that is not loopback never gets a free port, whatever the allow-list says about it', async () => {
    // The operator allowed any port on a hosted callback; the client still gets exactly the one it registered.
    const s = await server({ SESHATLAS_OAUTH_REDIRECT_ALLOW: 'https://example.com:*/cb' });
    const client_id = await regAt(s, 'https://example.com:8443/cb');
    expect((await ask(s, client_id, 'https://example.com:8443/cb')).status).toBe(302);
    await expectErrorPage(ask(s, client_id, 'https://example.com:9443/cb'), 400, ['9443']);
    await expectErrorPage(ask(s, client_id, 'https://example.com/cb'), 400);
    await expectErrorPage(ask(s, client_id, 'https://example.com:443/cb'), 400);
    const hosted = await regAt(s, 'https://claude.ai/api/mcp/auth_callback');
    await expectErrorPage(ask(s, hosted, 'https://claude.ai:8443/api/mcp/auth_callback'), 400);
    await expectErrorPage(ask(s, hosted, 'http://127.0.0.1:7000/api/mcp/auth_callback'), 400);
    await expectErrorPage(ask(s, hosted, 'http://localhost:7000/cb'), 400);
  });

  it('a hosted client cannot be sent to a loopback address, nor a loopback client to a hosted one', async () => {
    const s = await server();
    const loop = await regAt(s, REGISTERED);
    await expectErrorPage(ask(s, loop, 'https://claude.ai/api/mcp/auth_callback'), 400, ['claude']);
    await expectErrorPage(ask(s, loop, 'https://evil.test/cb'), 400, ['evil']);
  });

  it('the allow-list still limits what a loopback client may use at authorize time', async () => {
    const s = await server({
      SESHATLAS_OAUTH_REDIRECT_DEFAULTS: 'false',
      SESHATLAS_OAUTH_REDIRECT_ALLOW: 'http://127.0.0.1:8123/cb',
    });
    const client_id = await regAt(s, 'http://127.0.0.1:8123/cb');
    expect((await ask(s, client_id, 'http://127.0.0.1:8123/cb')).status).toBe(302);
    await expectErrorPage(ask(s, client_id, 'http://127.0.0.1:8124/cb'), 400, ['8124']);
    expect((await register(s.app, { redirect_uris: ['http://127.0.0.1:9/cb'] })).status).toBe(400);
  });

  it('errors before the redirect is validated never redirect (open redirect on the error paths)', async () => {
    const s = await server();
    const client_id = await regAt(s, REGISTERED);
    const evil = encodeURIComponent('https://evil.test/cb');
    const good = encodeURIComponent('http://127.0.0.1:7001/cb');
    const q = (extra: string) => s.app.request(`/oauth/authorize?${extra}`);
    // unknown client, no client, a client id twice, an unregistered redirect with every other parameter broken
    await expectErrorPage(q(`client_id=nope&redirect_uri=${good}`), 400, ['evil', 'nope']);
    await expectErrorPage(q(`redirect_uri=${good}`), 400);
    await expectErrorPage(q(`client_id=${client_id}&client_id=nope&redirect_uri=${good}`), 400);
    await expectErrorPage(
      q(`client_id=${client_id}&redirect_uri=${evil}&response_type=token`),
      400,
      ['evil'],
    );
    await expectErrorPage(
      q(`client_id=${client_id}&redirect_uri=${evil}&state=x&code_challenge=zz&scope=admin`),
      400,
    );
    // the redirect twice: the first one is fine, the second is not; the request is refused as a whole
    await expectErrorPage(
      q(`client_id=${client_id}&redirect_uri=${good}&redirect_uri=${evil}`),
      400,
      ['evil'],
    );
    // another app's registered redirect is not this app's
    const other = await regAt(s, 'https://claude.ai/api/mcp/auth_callback');
    await expectErrorPage(
      q(
        `client_id=${other}&redirect_uri=${encodeURIComponent('https://claude.ai/api/mcp/auth_callback')}&redirect_uri=${evil}`,
      ),
      400,
    );
    // a revoked or unknown client is the same page, and a valid redirect is the only thing an error may go back to
    const valid = await ask(s, client_id, 'http://127.0.0.1:7001/cb');
    expect(valid.status).toBe(302);
    const bad = await s.app.request(
      `/oauth/authorize?client_id=${client_id}&redirect_uri=${good}&response_type=token`,
    );
    expect(bad.status).toBe(302);
    expect(new URL(bad.headers.get('location') ?? '').origin).toBe('http://127.0.0.1:7001');
  });

  it('omitting redirect_uri only works for a client with one address, and then it is that address', async () => {
    const s = await server();
    const one = await regAt(s, REGISTERED);
    const res = await authorize(s.app, { client_id: one, challenge: pkce().challenge });
    expect(res.status).toBe(302);
    const row = (
      await dbAll<{ redirect_uri: string }>(s, 'SELECT redirect_uri FROM oauth_requests')
    )[0];
    expect(row?.redirect_uri).toBe(REGISTERED);
    const two = (
      (await (
        await register(s.app, { redirect_uris: [REGISTERED, 'http://127.0.0.1:7000/other'] })
      ).json()) as { client_id: string }
    ).client_id;
    await expectErrorPage(authorize(s.app, { client_id: two, challenge: pkce().challenge }), 400);
  });
});

describe('K: the code and the token stay bound to the address that was used', () => {
  const USED = 'http://localhost:54321/callback';

  it('a code from another port is useless at the registered address, a stranger port, or with none, and is burned', async () => {
    const s = await server();
    await s.client.setup();
    const g = await grantCode(s, s.client, { redirect: USED, reg: { redirect_uris: [REDIRECT] } });
    const bad = [REDIRECT, 'http://localhost:54322/callback', `${USED}/`, USED.toUpperCase()];
    for (const redirect of bad) {
      const r = await exchange(s.app, g, { redirect_uri: redirect });
      expect(r.status, redirect).toBe(400);
    }
    // burned by the first failure: the right address no longer works either, and it revoked the grant
    const late = await exchange(s.app, g, { redirect_uri: USED });
    expect(late.status).toBe(400);
  });

  it('leaving redirect_uri out cannot hide a port difference', async () => {
    const s = await server();
    await s.client.setup();
    const g = await grantCode(s, s.client, { redirect: USED, reg: { redirect_uris: [REDIRECT] } });
    const r = await exchange(s.app, g, { redirect_uri: undefined });
    expect(r.status).toBe(400);
  });

  it('a refresh ignores a redirect_uri, and a changed port changes nothing', async () => {
    const s = await server();
    await s.client.setup();
    const g = await grantCode(s, s.client, {
      redirect: USED,
      reg: { redirect_uris: [REDIRECT] },
      approve: { decision: 'approve', scopes: ['context:read'] },
    });
    const t = (await (await exchange(s.app, g, { redirect_uri: USED })).json()) as {
      refresh_token: string;
      scope: string;
    };
    expect(t.scope).toBe('context:read');
    const r = await refresh(s.app, g.client_id, t.refresh_token, {
      redirect_uri: 'http://localhost:1/other',
    });
    expect(r.status).toBe(200);
  });

  it('another client cannot redeem the code, with the right address or any other', async () => {
    const s = await server();
    await s.client.setup();
    const g = await grantCode(s, s.client, { redirect: USED, reg: { redirect_uris: [REDIRECT] } });
    const other = await regAt(s, REDIRECT);
    const r = await exchange(s.app, { ...g, client_id: other }, { redirect_uri: USED });
    expect([400, 401]).toContain(r.status); // the other client is not even approved
    expect(r.status).not.toBe(200);
  });
});

describe('K: what a consent answer can grant', () => {
  let s: TestServer;
  beforeAll(async () => {
    s = await server();
    await s.client.setup();
  }, 60_000);
  beforeEach(() => resetOAuth(s));

  const owner = () => s.client;
  const open = async (scope?: string, client_id?: string) => {
    const id = client_id ?? (await regAt(s, REDIRECT));
    const rid = requestId(
      await authorize(s.app, {
        client_id: id,
        redirect_uri: REDIRECT,
        challenge: pkce().challenge,
        state: 'st',
        ...(scope ? { scope } : {}),
      }),
    );
    return { id, rid };
  };
  const send = (rid: string, body: Record<string, unknown>) =>
    owner().post(`/api/oauth/requests/${rid}/decision`, {
      decision: 'approve',
      redaction_profile: 'pseudonymize',
      can_see_clients: false,
      ...body,
    });
  const codes = () => dbAll<{ scopes: string }>(s, 'SELECT scopes FROM oauth_codes');

  it('refuses every scope that is not in the catalogue, however it is written, and keeps the request open', async () => {
    const { rid } = await open('readings:read');
    const odd = [
      'readings:write',
      'followups:write',
      'admin',
      '*',
      'Readings:Read',
      'READINGS:READ',
      ' readings:read',
      'readings:read ',
      'readings:read\n',
      `readings:read${String.fromCharCode(0x200b)}`,
      'readings:read entities:read_sensitive',
      'readings:read,entities:read_sensitive',
      'readings：read', // full-width colon
      'ｒｅａｄｉｎｇｓ:ｒｅａｄ',
      '',
      '__proto__',
      'constructor',
    ];
    for (const scope of odd) {
      const res = await send(rid, { scopes: [scope] });
      expect(res.status, JSON.stringify(scope)).toBe(422);
      const mixed = await send(rid, { scopes: ['readings:read', scope] });
      expect(mixed.status, JSON.stringify(scope)).toBe(422);
    }
    for (const scopes of [
      null,
      'readings:read',
      { 0: 'readings:read' },
      [null],
      [1],
      [['readings:read']],
    ])
      expect((await send(rid, { scopes })).status, JSON.stringify(scopes)).toBe(422);
    expect((await send(rid, { scopes: Array(8).fill('readings:read') })).status).toBe(422);
    expect((await send(rid, { scopes: ['readings:read'], extra: true })).status).toBe(422);
    expect(
      (
        await owner().request('POST', `/api/oauth/requests/${rid}/decision`, {
          body: '{"decision":"approve","scopes":["readings:read"],"redaction_profile":"pseudonymize","can_see_clients":false,"__proto__":{"scopes":["entities:read_sensitive"]}}',
          headers: { 'content-type': 'application/json' },
        })
      ).status,
    ).toBe(422);
    // nothing was consumed by any of that: the request is still open and a clean answer works once
    expect(await codes()).toEqual([]);
    expect((await send(rid, { scopes: ['readings:read'] })).status).toBe(200);
    expect((await codes()).map((c) => c.scopes)).toEqual(['["readings:read"]']);
    expect((await send(rid, { scopes: ['readings:read'] })).status).toBe(409);
  });

  it('a duplicated scope is granted once; the answer names exactly what it lists, in the app records too', async () => {
    const { id, rid } = await open('context:read');
    const res = await send(rid, { scopes: ['context:read', 'context:read', 'context:read'] });
    expect(res.status).toBe(200);
    expect((await codes()).map((c) => c.scopes)).toEqual(['["context:read"]']);
    expect(
      (await dbAll<{ scopes: string }>(s, 'SELECT scopes FROM oauth_clients WHERE id = ?', id))[0]
        ?.scopes,
    ).toBe('["context:read"]');
  });

  it("a powerful scope the app never asked for is the owner's act, audited as added_by_owner, and nothing else rides along", async () => {
    const { rid } = await open('context:read');
    const res = await send(rid, { scopes: ['context:read', 'interpretations:write'] });
    expect(res.status).toBe(200);
    const ev = (
      await dbAll<{ details: string }>(
        s,
        "SELECT details FROM audit_events WHERE action = 'oauth.client_approved' ORDER BY id DESC",
      )
    )[0];
    const d = JSON.parse(ev?.details ?? '{}');
    expect(d.added_by_owner).toEqual(['interpretations:write']);
    expect(d.left_out_by_owner).toEqual([]);
    expect(Object.keys(d).sort()).toEqual([
      'added_by_owner',
      'can_see_clients',
      'left_out_by_owner',
      'redaction_profile',
      'scopes',
    ]);
  });

  it('left_out_by_owner names scopes and nothing a stranger chose or a secret', async () => {
    const SECRET_STATE = 'state-secret-9f3a1c-do-not-log';
    const id = await regAt(s, REDIRECT);
    const { verifier, challenge } = pkce();
    const rid = requestId(
      await authorize(s.app, {
        client_id: id,
        redirect_uri: REDIRECT,
        challenge,
        state: SECRET_STATE,
        scope: 'readings:read entities:read_sensitive interpretations:write',
      }),
    );
    const out = (await (await send(rid, { scopes: ['readings:read'] })).json()) as {
      redirect_to: string;
    };
    const code = new URL(out.redirect_to).searchParams.get('code') as string;
    const tok = await exchange(s.app, { client_id: id, code, verifier });
    expect(((await tok.json()) as { scope: string }).scope).toBe('readings:read');
    const events = await dbAll<{ details: string | null }>(s, 'SELECT details FROM audit_events');
    const left = events
      .map((e) => (e.details ? JSON.parse(e.details) : {}))
      .findLast((d) => d.left_out_by_owner);
    expect(left.left_out_by_owner).toEqual(['entities:read_sensitive', 'interpretations:write']);
    const everything = JSON.stringify(await dbAll(s, 'SELECT * FROM audit_events'));
    for (const secret of [SECRET_STATE, code, verifier, challenge, REDIRECT])
      expect(everything, secret).not.toContain(secret);
    // the plain code is in no table at all (only its hash)
    expect(await tablesHolding(s, code)).toEqual([]);
  });

  it('a request that the owner revoked the app under, or that expired, cannot be approved', async () => {
    const { id, rid } = await open('context:read');
    await owner().ok(decide(owner(), (await open('context:read', id)).rid)); // approves the app
    await owner().ok(owner().post(`/api/connected-apps/${id}/revoke`));
    expect((await send(rid, { scopes: ['context:read'] })).status).toBe(409);
    const fresh = await open('context:read');
    s.advance(11 * 60_000);
    expect((await send(fresh.rid, { scopes: ['context:read'] })).status).toBe(409);
    expect(await codes()).toHaveLength(1); // only the one approval above
  });

  it('refuses the decision without the CSRF token or from a foreign origin', async () => {
    const { rid } = await open('context:read');
    const body = {
      decision: 'approve',
      scopes: ['context:read'],
      redaction_profile: 'pseudonymize',
      can_see_clients: false,
    };
    expect(
      (await owner().post(`/api/oauth/requests/${rid}/decision`, body, { noCsrf: true })).status,
    ).toBe(403);
    expect(
      (
        await owner().post(`/api/oauth/requests/${rid}/decision`, body, {
          headers: { origin: 'https://evil.test' },
        })
      ).status,
    ).toBe(403);
    expect(await codes()).toEqual([]);
  });
});

describe('K: the scope parameter of an authorization request', () => {
  it('unusual whitespace and spellings are an unknown scope, never a wider or a different one', async () => {
    const s = await server();
    const client_id = await regAt(s, REDIRECT);
    const bad = [
      'readings:read\tentities:read_sensitive',
      'readings:read\nentities:read_sensitive',
      'readings:read\u00a0entities:read_sensitive',
      'readings:read\u3000entities:read_sensitive',
      'readings:read,entities:read_sensitive',
      'READINGS:READ',
      'readings:read\u200b',
      'readings:read admin',
      'readings:write',
      '*',
      'readings:read'.repeat(40),
    ];
    for (const scope of bad) {
      const res = await authorize(s.app, {
        client_id,
        redirect_uri: REDIRECT,
        challenge: pkce().challenge,
        state: 'x',
        scope,
      });
      expect(res.status, JSON.stringify(scope)).toBe(302);
      const to = new URL(res.headers.get('location') ?? '');
      expect(to.origin + to.pathname).toBe(REDIRECT);
      expect(to.searchParams.get('error'), JSON.stringify(scope)).toBe('invalid_scope');
    }
    expect(await dbAll(s, 'SELECT id FROM oauth_requests')).toEqual([]);
    // spaces, repeated or padded, are the separator and nothing more
    const ok = await authorize(s.app, {
      client_id,
      redirect_uri: REDIRECT,
      challenge: pkce().challenge,
      scope: '  readings:read   readings:read context:read ',
    });
    expect(ok.status).toBe(302);
    expect(
      (await dbAll<{ scopes: string }>(s, 'SELECT scopes FROM oauth_requests'))[0]?.scopes,
    ).toBe('["readings:read","context:read"]');
  });
});

describe('K: provenance is a coarse hint, taken only from an address the server believes', () => {
  it('ignores X-Forwarded-For unless the operator trusts the proxy', async () => {
    const s = await server();
    await regAt(s, REDIRECT, {
      'x-forwarded-for': '203.0.113.77',
      'x-real-ip': '203.0.113.78',
      forwarded: 'for=203.0.113.79',
    });
    expect(await dbAll(s, 'SELECT registered_from FROM oauth_clients')).toEqual([
      { registered_from: null },
    ]);
    expect(await tablesHolding(s, '203.0.113')).toEqual([]);
  });

  it("behind one trusted proxy only the last entry counts; earlier ones are the client's own", async () => {
    const s = await server({ SESHATLAS_TRUST_PROXY: 'true' });
    const ids = [
      await regAt(s, REDIRECT, { 'x-forwarded-for': '10.0.0.1, 198.51.100.200, 203.0.113.77' }),
      await regAt(s, REDIRECT, { 'x-forwarded-for': '203.0.113.77, <script>alert(1)</script>' }),
      await regAt(s, REDIRECT, { 'x-forwarded-for': `203.0.113.77,${' '.repeat(20)}` }),
    ];
    const from = new Map(
      (
        await dbAll<{ id: string; registered_from: string | null }>(
          s,
          'SELECT id, registered_from FROM oauth_clients',
        )
      ).map((r) => [r.id, r.registered_from]),
    );
    expect(ids.map((id) => from.get(id))).toEqual(['203.0.113.0/24', null, null]); // an empty last entry is no address: the peer's, which a test has not
    expect(await tablesHolding(s, '203.0.113.77')).toEqual([]);
    expect(await tablesHolding(s, '<script>')).toEqual([]);
  });

  it('is never a full address, whatever shape the address has', () => {
    const cases: [string, string | null][] = [
      ['203.0.113.77', '203.0.113.0/24'],
      ['::ffff:203.0.113.77', '203.0.113.0/24'],
      ['::FFFF:203.0.113.77', '203.0.113.0/24'],
      ['2001:db8:1:2:3:4:5:6', '2001:db8:1::/48'],
      ['2001:0db8:0001::1', '2001:db8:1::/48'],
      ['2001:db8::1%eth0', '2001:db8:0::/48'],
      ['64:ff9b::203.0.113.77', '64:ff9b:0::/48'],
      ['fe80::1', 'fe80:0:0::/48'],
      ['::1', '0:0:0::/48'],
      ['127.0.0.1', '127.0.0.0/24'],
      ['', null],
      ['unknown', null],
      ['203.0.113.77.5', null],
      ['203.0.113', null],
      ['0x7f.1', null],
      ['2001:db8::1::2', null],
      ['<img src=x onerror=alert(1)>', null],
      ['203.0.113.77 ', null],
    ];
    for (const [raw, want] of cases) expect(coarsenIp(raw), raw).toBe(want);
  });

  it('does not label an address "this computer" because of how it was written (hex-mapped IPv4)', () => {
    // ::ffff:c000:201 is 192.0.2.1 written in hex; the loopback label (0:0:0::/48) must not swallow it.
    expect(coarsenIp('::ffff:c000:201')).toBe('192.0.2.0/24');
    expect(coarsenIp('::ffff:cb00:714d')).toBe('203.0.113.0/24');
    expect(coarsenIp('::FFFF:7F00:1')).toBe('127.0.0.0/24');
    expect(coarsenIp('0:0:0:0:0:ffff:cb00:714d')).toBe('203.0.113.0/24');
  });
});

describe("K: the 24-hour mute is the app's, not one request's", () => {
  let s: TestServer;
  let r1: string;
  beforeAll(async () => {
    pinClock();
    s = await server();
    await s.client.setup();
    r1 = await newReading(s.client);
  }, 60_000);

  const tools = (token: string, name: string, args: Record<string, unknown> = {}) =>
    rpc(s.app, token, 'tools/call', { name, arguments: args });
  const pending = async (client: string) =>
    (
      await s.client.ok<{
        items: { id: string; client: { id: string }; scopes: string[]; status: string }[];
      }>(s.client.get('/api/permission-requests'))
    ).items.filter((p) => p.client.id === client);

  it('an app muted for one set of missing scopes is not queued again for another, until the day is over', async () => {
    const t = await tokenWith(s.client, ['packs:read']);
    await s.client.ok(s.client.patch(`/api/connected-apps/${t.id}`, { rate_limit_per_min: 6000 }));
    await tools(t.token, 'get_reading', { reading_id: r1 }); // needs readings:read
    const [first] = await pending(t.id);
    expect(first?.scopes).toEqual(['readings:read']);
    await s.client.ok(
      s.client.post(`/api/permission-requests/${first?.id}/deny`, { mute_24h: true }),
    );
    // another tool, another set of missing scopes: still the same app, still muted
    expect(
      (
        await tools(t.token, 'get_entity_chart', {
          entity_id: '01a1915b-e080-7257-b9b2-4b8f561d0000',
        })
      ).status,
    ).toBe(403);
    expect(await pending(t.id)).toEqual([]);
    // refused all the same
    expect((await tools(t.token, 'get_reading', { reading_id: r1 })).status).toBe(403);
    tick(s, 24 * 3_600_000 + 1000);
    await tools(t.token, 'get_entity_chart', { entity_id: '01a1915b-e080-7257-b9b2-4b8f561d0000' });
    expect((await pending(t.id)).map((p) => p.scopes.join())).toEqual([
      'context:read,entities:read_sensitive',
    ]);
  });

  it('a mute on one app does not silence another', async () => {
    const a = await tokenWith(s.client, ['packs:read']);
    const b = await tokenWith(s.client, ['packs:read']);
    for (const t of [a, b]) {
      await s.client.ok(
        s.client.patch(`/api/connected-apps/${t.id}`, { rate_limit_per_min: 6000 }),
      );
      await tools(t.token, 'get_reading', { reading_id: r1 });
    }
    const [ra] = await pending(a.id);
    await s.client.ok(s.client.post(`/api/permission-requests/${ra?.id}/deny`, { mute_24h: true }));
    await tools(b.token, 'search_readings', {});
    expect((await pending(b.id)).length).toBe(1);
  });
});

describe('K: answering a permission request', () => {
  let s: TestServer;
  let r1: string;
  const MISSING = '01a1915b-e080-7257-b9b2-4b8f561d0000';
  beforeAll(async () => {
    pinClock();
    s = await server();
    await s.client.setup();
    r1 = await newReading(s.client);
  }, 60_000);

  const tools = (token: string, name: string, args: Record<string, unknown> = {}) =>
    rpc(s.app, token, 'tools/call', { name, arguments: args });
  async function refused(scopes: string[] = ['packs:read'], tool = 'get_reading') {
    const t = await tokenWith(s.client, scopes);
    await s.client.ok(s.client.patch(`/api/connected-apps/${t.id}`, { rate_limit_per_min: 6000 }));
    await tools(
      t.token,
      tool,
      tool === 'get_reading' ? { reading_id: r1 } : { entity_id: MISSING },
    );
    const list = await s.client.ok<{
      items: { id: string; client: { id: string }; scopes: string[] }[];
    }>(s.client.get('/api/permission-requests?status=all'));
    const mine = list.items.find((p) => p.client.id === t.id);
    return { t, id: mine?.id ?? '', scopes: mine?.scopes ?? [] };
  }
  const grant = (id: string, body?: unknown, sent: { noCsrf?: boolean } = {}) =>
    s.client.post(`/api/permission-requests/${id}/grant`, body, sent);
  const held = async (id: string) =>
    JSON.parse(
      (await dbAll<{ scopes: string }>(s, 'SELECT scopes FROM oauth_clients WHERE id = ?', id))[0]
        ?.scopes ?? '[]',
    );

  it('gives exactly what is named, only adds, and never the powerful ones by default', async () => {
    const a = await refused(['packs:read'], 'get_entity_chart'); // needs context:read + entities:read_sensitive
    expect(a.scopes).toEqual(['context:read', 'entities:read_sensitive']);
    for (const bad of [
      { scopes: [] },
      { scopes: null },
      { scopes: ['admin'] },
      { scopes: ['Context:Read'] },
      { scopes: 'context:read' },
      { scopes: ['context:read'], extra: 1 },
      { extra: 1 },
    ])
      expect((await grant(a.id, bad)).status, JSON.stringify(bad)).toBe(422);
    expect(await held(a.t.id)).toEqual(['packs:read']);
    // no list: the ordinary part of what it needed
    expect((await grant(a.id, {})).status).toBe(200);
    expect((await held(a.t.id)).sort()).toEqual(['context:read', 'packs:read']);
    // a request that is only powerful, with no list: nothing is given, and it says why
    const b = await refused(['packs:read', 'context:read'], 'get_entity_chart');
    expect(b.scopes).toEqual(['entities:read_sensitive']);
    const none = await grant(b.id, {});
    expect(none.status).toBe(422);
    expect(JSON.stringify(await none.json())).toContain('HIGH_RISK_MUST_BE_NAMED');
    expect((await held(b.t.id)).sort()).toEqual(['context:read', 'packs:read']);
    // named, it is given and the others stay
    expect((await grant(b.id, { scopes: ['entities:read_sensitive'] })).status).toBe(200);
    expect((await held(b.t.id)).sort()).toEqual([
      'context:read',
      'entities:read_sensitive',
      'packs:read',
    ]);
  });

  it('one request answers for its own app only, once, and not after it ended', async () => {
    const a = await refused();
    const b = await refused();
    // another app's request id never changes this app
    expect((await grant(a.id, { scopes: ['readings:read'] })).status).toBe(200);
    expect((await held(a.t.id)).sort()).toEqual(['packs:read', 'readings:read']);
    expect(await held(b.t.id)).toEqual(['packs:read']);
    // a replay of the same answer, a double click
    expect((await grant(a.id, { scopes: ['readings:read'] })).status).toBe(409);
    expect((await grant(a.id, { scopes: ['interpretations:write'] })).status).toBe(409);
    expect((await held(a.t.id)).sort()).toEqual(['packs:read', 'readings:read']);
    // an unknown id, and an id of a request that expired after 7 days
    expect(
      (await grant('01a1915b-e080-7257-b9b2-4b8f561d0001', { scopes: ['readings:read'] })).status,
    ).toBe(404);
    tick(s, 7 * 86_400_000 + 1000);
    expect((await grant(b.id, { scopes: ['readings:read'] })).status).toBe(404);
    expect(await held(b.t.id)).toEqual(['packs:read']);
  });

  it('a request of an app the owner revoked or deleted cannot be answered, denied requests can be changed', async () => {
    const a = await refused();
    await s.client.ok(s.client.post(`/api/permission-requests/${a.id}/deny`, { mute_24h: false }));
    expect((await grant(a.id, { scopes: ['readings:read'] })).status).toBe(200); // the owner changed their mind
    const b = await refused();
    await s.client.ok(s.client.post(`/api/connected-apps/${b.t.id}/revoke`));
    expect((await grant(b.id, { scopes: ['readings:read'] })).status).toBe(404);
    const c = await refused();
    await s.client.ok(s.client.delete(`/api/connected-apps/${c.t.id}`));
    expect((await grant(c.id, { scopes: ['readings:read'] })).status).toBe(404);
  });

  it('needs the session, the CSRF token and a same-site origin; an app token is nobody', async () => {
    const a = await refused();
    expect((await grant(a.id, { scopes: ['readings:read'] }, { noCsrf: true })).status).toBe(403);
    expect(
      (
        await s.client.post(
          `/api/permission-requests/${a.id}/grant`,
          { scopes: ['readings:read'] },
          { headers: { origin: 'https://evil.test' } },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await s.client.post(
          `/api/permission-requests/${a.id}/deny`,
          { mute_24h: true },
          { noCsrf: true },
        )
      ).status,
    ).toBe(403);
    const bearer = await s.app.request(`/api/permission-requests/${a.id}/grant`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${a.t.token}`,
        'content-type': 'application/json',
        origin: 'http://localhost',
      },
      body: JSON.stringify({ scopes: ['readings:read'] }),
    });
    expect(bearer.status).toBe(401);
    expect(await held(a.t.id)).toEqual(['packs:read']);
  });

  it('the audit event has scope names and the request id, nothing a client chose', async () => {
    const a = await refused();
    await s.client.ok(grant(a.id, { scopes: ['readings:read', 'stats:read'] }));
    const ev = (
      await dbAll<{ details: string }>(
        s,
        "SELECT details FROM audit_events WHERE action = 'permission.granted' ORDER BY id DESC",
      )
    )[0];
    expect(JSON.parse(ev?.details ?? '{}')).toEqual({
      request_id: a.id,
      scopes_asked: ['readings:read'],
      scopes_added: ['readings:read', 'stats:read'],
      scopes_beyond_request: ['stats:read'],
    });
  });
});

describe('K9: an app that keeps asking does not grow the table without end', () => {
  it('a new authorization request removes the ones that ended more than an hour ago', async () => {
    const s = await server();
    const client_id = await regAt(s, REDIRECT);
    for (let i = 0; i < 40; i++) await ask(s, client_id, REDIRECT);
    expect(await dbAll(s, 'SELECT id FROM oauth_requests')).toHaveLength(40);
    s.advance(10 * 60_000 + 60 * 60_000 + 1000); // ended, and an hour past
    const rid = requestId(await ask(s, client_id, REDIRECT));
    expect(
      (await dbAll<{ id: string }>(s, 'SELECT id FROM oauth_requests')).map((r) => r.id),
    ).toEqual([rid]);
  });
});
