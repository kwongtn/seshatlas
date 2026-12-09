// OAuth server, dynamic client registration (RFC 7591): redirect URI allow-list, metadata validation,
// name cleaning, and the abuse limits (rate, pending cap, 24 h expiry).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';
import {
  authorize,
  dbAll,
  expectErrorPage,
  expectOAuthError,
  grantCode,
  pkce,
  REDIRECT,
  register,
  requestId,
  resetOAuth,
  token,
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
beforeEach(async () => {
  await resetOAuth(srv);
  await resetOAuth(proxied);
});

const count = async (s: TestServer = srv) =>
  ((await dbAll<{ n: number }>(s, 'SELECT count(*) AS n FROM oauth_clients'))[0] as { n: number })
    .n;
const post = (body: string, type = 'application/json') =>
  srv.app.request('/oauth/register', { method: 'POST', headers: { 'content-type': type }, body });

describe('redirect URIs at registration', () => {
  const bad = [
    'https://evil.example/cb', // not on the allow-list
    'http://evil.example/cb', // plain http away from loopback
    'http://claude.ai/api/mcp/auth_callback', // right host, wrong scheme
    'javascript:alert(1)',
    'data:text/html,<script>1</script>',
    'file:///etc/passwd',
    'ftp://claude.ai/api/mcp/auth_callback',
    'custom-scheme://callback',
    'https://claude.ai/api/mcp/auth_callback?x=1', // query
    'https://claude.ai/api/mcp/auth_callback?',
    'https://claude.ai/api/mcp/auth_callback#f', // fragment
    'https://claude.ai/api/mcp/auth_callback#',
    'HTTPS://CLAUDE.AI/api/mcp/auth_callback', // not the normalised spelling
    'https://Claude.ai/api/mcp/auth_callback',
    'https://claude.ai/api/mcp/auth%5Fcallback', // percent-encoded path
    'https://claude.ai/api/mcp/%61uth_callback',
    'https://claude.ai/api/mcp/auth_callback/', // trailing slash
    'https://claude.ai/api/mcp/auth_callback/..%2f..%2fevil',
    'https://claude.ai/api/mcp/../mcp/auth_callback', // dot segments
    'https://claude.ai\\@evil.example/', // backslash
    'https://evil.example\\.claude.ai/api/mcp/auth_callback',
    'https://claude.ai@evil.example/', // userinfo
    'https://claude.ai:pw@claude.ai/api/mcp/auth_callback',
    'https://claude.ai.evil.example/api/mcp/auth_callback', // suffix host
    'https://evil.example/https://claude.ai/api/mcp/auth_callback',
    'https://evilclaude.ai/api/mcp/auth_callback',
    'https://claude.ai:443/api/mcp/auth_callback', // explicit default port
    'https://claude.ai:8443/api/mcp/auth_callback',
    'https://claude.ai./api/mcp/auth_callback', // trailing dot
    'https://chatgpt.com/connector/oauthx', // prefix without the slash
    'https://chatgpt.com/connector/oauth',
    'https://chatgpt.com/connector/oauth/../evil',
    'https://localhost/cb', // https is not on the loopback list
    'http://localhost.evil.example/cb',
    'http://localhost@evil.example/',
    'http://127.0.0.1.evil.example/cb',
    'http://0.0.0.0:7777/cb',
    'http://127.1:7777/cb',
    'http://[::ffff:127.0.0.1]:7777/cb',
    'http://localhost:7777', // no path
    '//evil.example/cb',
    '/cb',
    'evil.example/cb',
    '',
    ' https://claude.ai/api/mcp/auth_callback',
    'https://claude.ai/api/mcp/auth_callback ',
    'https://claude.ai/api/mcp/auth_callback\n',
    'https://claude.ai/api/mcp/auth_callback\u0000',
    'https://claude.ai/api/mcp/auth_callbaçk',
    `https://claude.ai/api/mcp/auth_callback/${'a'.repeat(600)}`,
  ];
  it.each(bad)('refuses %j with invalid_redirect_uri', async (uri) => {
    // Attack: a registered callback that sends the authorization code to the attacker.
    await expectOAuthError(
      register(srv.app, { redirect_uris: [uri] }),
      400,
      'invalid_redirect_uri',
    );
    expect(await count()).toBe(0);
  });

  it('one bad URI among good ones refuses the whole registration', async () => {
    // Attack: slipping an attacker callback in next to a legitimate one.
    await expectOAuthError(
      register(srv.app, { redirect_uris: [REDIRECT, 'https://evil.example/cb'] }),
      400,
      'invalid_redirect_uri',
    );
    expect(await count()).toBe(0);
  });

  it.each([
    'https://claude.ai/api/mcp/auth_callback',
    'https://claude.com/api/mcp/auth_callback',
    'https://chatgpt.com/connector_platform_oauth_redirect',
    'https://chatgpt.com/connector/oauth/abc123',
    'http://127.0.0.1:5000/cb',
    'http://localhost:1/x',
    'http://localhost:7777/',
    'http://[::1]:7777/cb',
  ])('accepts the allow-listed %s', async (uri) => {
    const res = await register(srv.app, { redirect_uris: [uri] });
    expect(res.status).toBe(201);
    expect(((await res.json()) as { redirect_uris: string[] }).redirect_uris).toEqual([uri]);
  });

  it('accepts five redirect URIs, de-duplicated', async () => {
    const uris = [1, 2, 3, 4, 5].map((i) => `http://localhost:700${i}/cb`);
    const res = await register(srv.app, { redirect_uris: uris });
    expect(res.status).toBe(201);
    const dup = await register(srv.app, { redirect_uris: [REDIRECT, REDIRECT] });
    expect(((await dup.json()) as { redirect_uris: string[] }).redirect_uris).toEqual([REDIRECT]);
  });
});

describe('registration metadata', () => {
  it('refuses more than five redirect URIs, none, or the wrong shape', async () => {
    // Attack: registering a haystack of callbacks, or a type confusion that skips the URI checks.
    const six = [1, 2, 3, 4, 5, 6].map((i) => `http://localhost:700${i}/cb`);
    const cases: unknown[] = [six, [], REDIRECT, [1], [null], [{ href: REDIRECT }], undefined];
    for (const redirect_uris of cases)
      await expectOAuthError(
        post(JSON.stringify({ client_name: 'x', redirect_uris })),
        400,
        'invalid_client_metadata',
      );
    expect(await count()).toBe(0);
  });

  it('refuses invalid JSON and bodies that are not an object', async () => {
    // Attack: malformed input that would crash the parser or reach the code as the wrong type.
    for (const body of ['{', '', 'null', '[]', '"x"', '42', 'true', '{"redirect_uris":']) {
      await expectOAuthError(post(body), 400, 'invalid_client_metadata');
    }
    await expectOAuthError(post('{}'), 400, 'invalid_client_metadata');
  });

  it('refuses grant types other than authorization_code and refresh_token', async () => {
    // Attack: a client that registers for the password, client_credentials or implicit grant.
    for (const grant_types of [
      ['password'],
      ['client_credentials'],
      ['implicit'],
      ['authorization_code', 'password'],
      ['authorization_code', 'client_credentials'],
      ['authorization_code', 'implicit'],
      ['authorization_code', 'urn:ietf:params:oauth:grant-type:jwt-bearer'],
      ['refresh_token'],
      [],
    ])
      await expectOAuthError(register(srv.app, { grant_types }), 400, 'invalid_client_metadata');
    srv.advance(3_600_001); // refused registrations count against the hourly limit too
    for (const grant_types of [['authorization_code'], ['authorization_code', 'refresh_token']])
      expect((await register(srv.app, { grant_types })).status).toBe(201);
  });

  it('refuses response types other than code', async () => {
    // Attack: the implicit flow (tokens in the redirect URL).
    for (const response_types of [['token'], ['code', 'token'], ['id_token'], ['code id_token']])
      await expectOAuthError(register(srv.app, { response_types }), 400, 'invalid_client_metadata');
  });

  it('refuses token endpoint authentication methods it does not implement', async () => {
    // Attack: a method nobody checks (private_key_jwt) that would authenticate anyone.
    for (const token_endpoint_auth_method of [
      'private_key_jwt',
      'client_secret_jwt',
      'tls_client_auth',
      'bearer',
      '',
      5,
    ])
      await expectOAuthError(
        register(srv.app, { token_endpoint_auth_method }),
        400,
        'invalid_client_metadata',
      );
  });

  it('refuses names, scopes and URIs of the wrong type', async () => {
    for (const extra of [
      { client_name: 5 },
      { client_name: ['a'] },
      { scope: 5 },
      { client_uri: {} },
      { client_name: 'a'.repeat(401) },
    ])
      await expectOAuthError(register(srv.app, extra), 400, 'invalid_client_metadata');
  });

  it('ignores unknown members and gives a new client no scopes (the owner decides)', async () => {
    // Attack: asking for scopes, a JWKS or a logo at registration; none may take effect or be stored or fetched.
    const res = await register(srv.app, {
      scope: 'interpretations:write entities:read_sensitive',
      jwks_uri: 'https://evil.example/jwks',
      logo_uri: 'https://evil.example/logo.png',
      software_statement: 'eyJhbGciOiJub25lIn0.e30.',
      client_uri: 'javascript:alert(1)',
      contacts: ['x@evil.example'],
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(
      [
        'client_id',
        'client_id_issued_at',
        'client_name',
        'grant_types',
        'redirect_uris',
        'response_types',
        'token_endpoint_auth_method',
      ].sort(),
    );
    // An unapproved registration has no owner: it is not in the owner's apps (MU.4), only its row says what it holds.
    expect(
      await dbAll(
        srv,
        'SELECT status, scopes, client_uri, kind FROM oauth_clients WHERE id = ?',
        body.client_id,
      ),
    ).toEqual([{ status: 'pending', scopes: '[]', client_uri: null, kind: 'oauth' }]);
    const row = JSON.stringify(await dbAll(srv, 'SELECT * FROM oauth_clients'));
    expect(row).not.toContain('evil.example');
    expect(row).not.toContain('eyJhbGci');
  });

  it('keeps an https client_uri and drops others', async () => {
    const ok = (await (
      await register(srv.app, { client_uri: 'https://app.example/about' })
    ).json()) as { client_id: string };
    const uri = async (id: string) =>
      (
        await dbAll<{ client_uri: string | null }>(
          srv,
          'SELECT client_uri FROM oauth_clients WHERE id = ?',
          id,
        )
      )[0]?.client_uri;
    expect(await uri(ok.client_id)).toBe('https://app.example/about');
    const http = (await (
      await register(srv.app, { client_uri: 'http://app.example/' })
    ).json()) as { client_id: string };
    expect(await uri(http.client_id)).toBeNull();
  });

  it.each([
    ['control characters', 'Evil\u0007App\u0000\n\tName', 'Evil App Name'],
    ['right-to-left override', 'Allow‮evil', 'Allowevil'],
    ['bidi isolates', 'Admin‮⁦x⁩‎‏', 'Adminx'],
    ['zero-width characters', 'Cl​aude‍﻿⁠⁤', 'Claude'],
    ['C1 controls and DEL', 'a\u0085b\u007fc\u009fd', 'a b c d'],
    ['markup stays plain text', '<script>alert(1)</script>', '<script>alert(1)</script>'],
    ['decomposed characters (NFC)', 'Café', 'Café'],
    ['400 characters (capped to 80)', 'a'.repeat(400), 'a'.repeat(80)],
    [
      'astral characters (80 code points, no split pair)',
      '\u{1D518}'.repeat(100),
      '\u{1D518}'.repeat(80),
    ],
    ['only whitespace', '   \t ', 'Unnamed app'],
    ['only invisible characters', '​‮﻿', 'Unnamed app'],
  ])('cleans the client name: %s', async (_what, raw, clean) => {
    // Attack: a client name that fakes the consent screen (spoofed text, hidden characters, markup).
    const res = await register(srv.app, { client_name: raw });
    expect(res.status).toBe(201);
    const { client_name, client_id } = (await res.json()) as {
      client_name: string;
      client_id: string;
    };
    expect(client_name).toBe(clean);
    expect([...client_name].length).toBeLessThanOrEqual(80);
    expect(
      (
        await dbAll<{ name: string }>(srv, 'SELECT name FROM oauth_clients WHERE id = ?', client_id)
      )[0]?.name,
    ).toBe(clean);
  });

  it('a registration without a name is called "Unnamed app"', async () => {
    const res = await srv.app.request('/oauth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ redirect_uris: [REDIRECT] }),
    });
    expect(((await res.json()) as { client_name: string }).client_name).toBe('Unnamed app');
  });
});

describe('registration abuse limits', () => {
  it('allows 10 registrations per hour from one address and then answers 429 with Retry-After', async () => {
    // Attack: filling the database with anonymous clients from one address.
    for (let i = 0; i < 10; i++) expect((await register(srv.app)).status).toBe(201);
    const res = await register(srv.app);
    await expectOAuthError(res, 429, 'temporarily_unavailable');
    const wait = Number(res.headers.get('retry-after'));
    expect(wait).toBeGreaterThanOrEqual(1);
    expect(wait).toBeLessThanOrEqual(3600);
    expect(await count()).toBe(10);
    // Bad requests count too: the limiter runs before the body is read.
    await expectOAuthError(post('{'), 429, 'temporarily_unavailable');
    srv.advance(3_600_001);
    expect((await register(srv.app)).status).toBe(201);
  });

  it('ignores a forged X-Forwarded-For when no proxy is trusted', async () => {
    // Attack: a new made-up address in every request to dodge the per-address limit.
    for (let i = 0; i < 10; i++)
      expect((await register(srv.app, {}, { 'x-forwarded-for': `203.0.113.${i}` })).status).toBe(
        201,
      );
    await expectOAuthError(
      register(srv.app, {}, { 'x-forwarded-for': '198.51.100.7' }),
      429,
      'temporarily_unavailable',
    );
  });

  it('with a trusted proxy counts the address the proxy appended, not the ones the client prepended', async () => {
    // Attack: prepending fake addresses to X-Forwarded-For while sitting behind the real proxy.
    const hdr = (v: string) => ({ 'x-forwarded-for': v });
    for (let i = 0; i < 10; i++)
      expect((await register(proxied.app, {}, hdr(`1.1.1.${i}, 203.0.113.1`))).status).toBe(201);
    await expectOAuthError(
      register(proxied.app, {}, hdr('9.9.9.9, 203.0.113.1')),
      429,
      'temporarily_unavailable',
    );
    // Another visitor behind the proxy has a bucket of their own.
    expect((await register(proxied.app, {}, hdr('203.0.113.2'))).status).toBe(201);
  });

  it('caps unapproved registrations at 20 and frees a slot when the owner approves one', async () => {
    // Attack: exhausting the database (and the owner's attention) with never-approved clients, slowly.
    const ids: string[] = [];
    for (let batch = 0; batch < 2; batch++) {
      for (let i = 0; i < 10; i++) {
        const res = await register(srv.app);
        expect(res.status).toBe(201);
        ids.push(((await res.json()) as { client_id: string }).client_id);
      }
      srv.advance(3_600_001); // the per-hour limit is not what we test here
    }
    expect(await count()).toBe(20);
    const full = await expectOAuthError(register(srv.app), 429, 'temporarily_unavailable');
    expect(full.error_description).toMatch(/waiting for approval/);
    expect(await count()).toBe(20);
    const res = await register(srv.app);
    expect(res.headers.get('retry-after')).toBe('3600');
    // Approving one app takes it out of the pending count.
    await grantCode(srv, srv.client, { client_id: ids[0] as string });
    expect((await register(srv.app)).status).toBe(201);
    expect(await count()).toBe(21);
  });

  it('deletes registrations nobody approved after 24 h, with their authorization requests', async () => {
    // Attack: abandoned registrations (and their consent requests) piling up for ever.
    const owner = srv.client;
    const pending = (await (await register(srv.app, { client_name: 'Abandoned' })).json()) as {
      client_id: string;
    };
    const kept = await grantCode(srv, owner, { reg: { client_name: 'Approved' } });
    const open = requestId(
      await authorize(srv.app, {
        client_id: pending.client_id,
        redirect_uri: REDIRECT,
        challenge: pkce().challenge,
      }),
    );
    srv.advance(24 * 3_600_000 - 1000);
    expect(
      (
        await authorize(srv.app, {
          client_id: pending.client_id,
          redirect_uri: REDIRECT,
          challenge: pkce().challenge,
        })
      ).status,
    ).toBe(302);
    srv.advance(2000);
    // Dead even before the sweep runs: no authorize, no token.
    await expectErrorPage(
      authorize(srv.app, {
        client_id: pending.client_id,
        redirect_uri: REDIRECT,
        challenge: pkce().challenge,
      }),
      400,
    );
    await expectOAuthError(
      token(srv.app, {
        grant_type: 'authorization_code',
        client_id: pending.client_id,
        code: kept.code,
      }),
      401,
      'invalid_client',
    );
    // The connected apps screen sweeps; the approved app stays, the abandoned one and its requests are gone.
    const list = await owner.ok<{ id: string; status: string; name: string }[]>(
      owner.get('/api/connected-apps'),
    );
    expect(list.map((a) => [a.name, a.status])).toEqual([['Approved', 'approved']]);
    expect(await count()).toBe(1);
    expect(
      await dbAll(srv, 'SELECT id FROM oauth_requests WHERE client_id = ?', pending.client_id),
    ).toEqual([]);
    expect((await owner.get(`/api/oauth/requests/${open}`)).status).toBe(404);
    // An approved app never expires.
    srv.advance(3 * 24 * 3_600_000);
    expect((await owner.ok<unknown[]>(owner.get('/api/connected-apps'))).length).toBe(1);
  });
});
