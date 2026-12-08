// sqlite-only: raw SQLite handle (sqliteClient)
// OAuth server, configuration gates: MCP switched off, remote OAuth refusing to run without an https
// public URL, the issuer never taken from the Host header, loopback port flexibility (any port by default).
import { afterAll, describe, expect, it } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';
import { parseMcpConfig } from './config.js';
import {
  authorize,
  expectErrorPage,
  expectMcpOff,
  expectOAuthError,
  pkce,
  REDIRECT,
  redirectParams,
  register,
} from './testing.js';
import { sqliteClient } from '../db/sqlite.js';

const servers: TestServer[] = [];
async function server(env: Record<string, string> = {}): Promise<TestServer> {
  const s = await testServer(env);
  servers.push(s);
  return s;
}
afterAll(() => Promise.all(servers.map((s) => s.close())));

const PROD = { SESHATLAS_ENV: 'production', SESHATLAS_SESSION_SECRET: 'k'.repeat(40) };
const META = [
  '/.well-known/oauth-protected-resource',
  '/.well-known/oauth-protected-resource/mcp',
  '/.well-known/oauth-authorization-server',
];

/** Every OAuth endpoint answers 404 and creates nothing. */
async function expectOff(
  s: TestServer,
  headers: Record<string, string> = {},
  /** MCP switched off (a plain 404 problem) rather than no https URL (an OAuth JSON error). */
  mcpOff = false,
) {
  const gone = (r: Response | Promise<Response>) =>
    mcpOff ? expectMcpOff(r) : expectOAuthError(r, 404, 'not_found');
  for (const path of META) await gone(s.app.request(path, { headers }));
  const post = (path: string, type: string, body: string) =>
    s.app.request(path, { method: 'POST', headers: { 'content-type': type, ...headers }, body });
  await gone(
    post('/oauth/register', 'application/json', JSON.stringify({ redirect_uris: [REDIRECT] })),
  );
  await gone(
    post(
      '/oauth/token',
      'application/x-www-form-urlencoded',
      'grant_type=refresh_token&client_id=x&refresh_token=y',
    ),
  );
  await gone(post('/oauth/revoke', 'application/x-www-form-urlencoded', 'token=x&client_id=x'));
  const a = await s.app.request(
    `/oauth/authorize?client_id=x&response_type=code&redirect_uri=${encodeURIComponent(REDIRECT)}`,
    { headers },
  );
  if (mcpOff) await expectMcpOff(a);
  else await expectErrorPage(a, 404);
  expect(sqliteClient(s.ctx.db).prepare('SELECT count(*) AS n FROM oauth_clients').get()).toEqual({
    n: 0,
  });
}

describe('OAuth is off', () => {
  it('answers 404 on every endpoint when MCP is disabled', async () => {
    // Attack: a surface that should not exist (registration) left open on a server with MCP turned off.
    await expectOff(await server({ SESHATLAS_MCP_ENABLED: 'false' }), {}, true);
  });

  it('refuses to run in production without a public URL', async () => {
    // Attack: tokens issued for an address an attacker picks through the Host header.
    const s = await server(PROD);
    await expectOff(s);
    await expectOff(s, { host: 'evil.example' });
  });

  it('refuses to run in production with a plain http public URL', async () => {
    // Attack: tokens and codes travelling over cleartext http.
    await expectOff(await server({ ...PROD, SESHATLAS_PUBLIC_URL: 'http://example.com' }));
  });

  it('outside production a non-loopback Host header does not switch OAuth on', async () => {
    // Attack: a development server reachable from the network, with a forged Host naming another origin.
    const s = await server();
    const res = await s.app.request('http://evil.example/.well-known/oauth-authorization-server');
    await expectOAuthError(res, 404, 'not_found');
    const viaHeader = await s.app.request('/.well-known/oauth-authorization-server', {
      headers: { host: 'evil.example' },
    });
    await expectOAuthError(viaHeader, 404, 'not_found');
    // Loopback is the one thing a development server accepts.
    const ok = await s.app.request('/.well-known/oauth-authorization-server', {
      headers: { host: '127.0.0.1:8787' },
    });
    expect(((await ok.json()) as { issuer: string }).issuer).toBe('http://127.0.0.1:8787');
  });
});

describe('the issuer comes from SESHATLAS_PUBLIC_URL, never from the request', () => {
  const PUBLIC = 'https://journal.example';
  it('keeps the configured issuer whatever Host and forwarding headers say', async () => {
    // Attack: Host header injection to make the metadata (and the tokens' audience) point at evil.example.
    const s = await server({ ...PROD, SESHATLAS_PUBLIC_URL: PUBLIC });
    const probes: Record<string, string>[] = [
      {},
      { host: 'evil.example' },
      { 'x-forwarded-host': 'evil.example', 'x-forwarded-proto': 'http' },
      { host: 'evil.example:8443', forwarded: 'host=evil.example;proto=http' },
    ];
    for (const headers of probes) {
      const meta = await s.app.request('/.well-known/oauth-authorization-server', { headers });
      expect(meta.status).toBe(200);
      expect(meta.headers.get('strict-transport-security')).toBeTruthy();
      const m = (await meta.json()) as Record<string, unknown>;
      expect(m.issuer).toBe(PUBLIC);
      for (const k of [
        'authorization_endpoint',
        'token_endpoint',
        'registration_endpoint',
        'revocation_endpoint',
      ])
        expect(String(m[k]).startsWith(`${PUBLIC}/`), k).toBe(true);
      const pr = (await (
        await s.app.request('/.well-known/oauth-protected-resource/mcp', { headers })
      ).json()) as Record<string, unknown>;
      expect(pr).toMatchObject({ resource: `${PUBLIC}/mcp`, authorization_servers: [PUBLIC] });
    }
    // Also through the URL's own host.
    const viaUrl = await s.app.request(
      'http://evil.example/.well-known/oauth-authorization-server',
    );
    expect(((await viaUrl.json()) as { issuer: string }).issuer).toBe(PUBLIC);
  });

  it('binds the authorization request to the configured resource, not to the Host header', async () => {
    // Attack: a resource indicator built from Host, so a token is minted for evil.example/mcp.
    const s = await server({ ...PROD, SESHATLAS_PUBLIC_URL: PUBLIC });
    const redirect = 'https://claude.ai/api/mcp/auth_callback';
    const reg = await register(s.app, { redirect_uris: [redirect] }, { host: 'evil.example' });
    expect(reg.status).toBe(201);
    const { client_id } = (await reg.json()) as { client_id: string };
    const { challenge } = pkce();
    const ask = (resource: string) =>
      s.app.request(
        `/oauth/authorize?${new URLSearchParams({ client_id, response_type: 'code', redirect_uri: redirect, code_challenge: challenge, code_challenge_method: 'S256', resource, state: 'z' })}`,
        { headers: { host: 'evil.example' } },
      );
    const bad = redirectParams(await ask('https://evil.example/mcp'));
    expect(bad.origin + bad.pathname).toBe(redirect);
    expect(bad.searchParams.get('error')).toBe('invalid_target');
    expect(bad.searchParams.get('iss')).toBe(PUBLIC);
    const good = await ask(`${PUBLIC}/mcp`);
    expect(good.status).toBe(302);
    expect(good.headers.get('location')).toMatch(/^\/oauth\/consent\?request=/);
  });
});

describe('loopback ports (RFC 8252 section 7.3, ADR-0035)', () => {
  const reg = (s: TestServer, uri: string) =>
    register(s.app, { redirect_uris: [uri] }).then(
      (r) => r.json() as Promise<{ client_id: string }>,
    );
  const ask = (s: TestServer, client_id: string, redirect_uri: string) =>
    authorize(s.app, { client_id, redirect_uri, challenge: pkce().challenge, state: 'p' });
  const accepted = (res: Response) => {
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toMatch(/^\/oauth\/consent\?request=/);
  };

  it('is on by default, and off only when the operator says so', () => {
    const parse = (env: Record<string, string>) => {
      const problems: string[] = [];
      const cfg = parseMcpConfig(env, problems);
      return { any: cfg.loopbackAnyPort, problems };
    };
    expect(parse({})).toEqual({ any: true, problems: [] });
    expect(parse({ SESHATLAS_OAUTH_LOOPBACK_ANY_PORT: '' }).any).toBe(true);
    expect(parse({ SESHATLAS_OAUTH_LOOPBACK_ANY_PORT: 'true' }).any).toBe(true);
    expect(parse({ SESHATLAS_OAUTH_LOOPBACK_ANY_PORT: 'false' }).any).toBe(false);
    expect(parse({ SESHATLAS_OAUTH_LOOPBACK_ANY_PORT: '0' }).any).toBe(false);
    // A typo must not silently pick a side.
    expect(parse({ SESHATLAS_OAUTH_LOOPBACK_ANY_PORT: 'nope' }).problems).toHaveLength(1);
  });

  it('by default another port on the same loopback host and path is accepted', async () => {
    // A native client picks a free port on every run; it registered once.
    const s = await server();
    const { client_id } = await reg(s, 'http://localhost:7777/callback');
    accepted(await ask(s, client_id, 'http://localhost:7777/callback'));
    accepted(await ask(s, client_id, 'http://localhost:54321/callback'));
    accepted(await ask(s, client_id, 'http://localhost/callback')); // no port at all is a port too
  });

  it('a registration without a port, and an IPv6 or 127.0.0.1 registration, are flexible in the same way', async () => {
    const s = await server();
    const bare = await reg(s, 'http://127.0.0.1/cb');
    accepted(await ask(s, bare.client_id, 'http://127.0.0.1:40123/cb'));
    const v6 = await reg(s, 'http://[::1]:8000/cb');
    accepted(await ask(s, v6.client_id, 'http://[::1]:9000/cb'));
    // ... and the three loopback spellings stay three different hosts.
    await expectErrorPage(ask(s, bare.client_id, 'http://localhost:40123/cb'), 400);
    await expectErrorPage(ask(s, bare.client_id, 'http://[::1]:40123/cb'), 400);
    await expectErrorPage(ask(s, v6.client_id, 'http://127.0.0.1:9000/cb'), 400);
    await expectErrorPage(ask(s, v6.client_id, 'http://localhost:9000/cb'), 400);
    await expectErrorPage(ask(s, v6.client_id, 'http://[::ffff:127.0.0.1]:9000/cb'), 400);
    await expectErrorPage(ask(s, v6.client_id, 'http://[0:0:0:0:0:0:0:1]:9000/cb'), 400);
  });

  it('SESHATLAS_OAUTH_LOOPBACK_ANY_PORT=false turns it off: the registered port, exactly', async () => {
    // Attack (what the switch is for): another program on this computer listening on a neighbouring port.
    const s = await server({ SESHATLAS_OAUTH_LOOPBACK_ANY_PORT: 'false' });
    const { client_id } = await reg(s, 'http://localhost:7777/callback');
    accepted(await ask(s, client_id, 'http://localhost:7777/callback'));
    await expectErrorPage(ask(s, client_id, 'http://localhost:7778/callback'), 400, [
      '7778',
      'localhost',
    ]);
    await expectErrorPage(ask(s, client_id, 'http://localhost/callback'), 400);
  });

  it.each([
    ['default', {}],
    ['switched on explicitly', { SESHATLAS_OAUTH_LOOPBACK_ANY_PORT: 'true' }],
  ])(
    '%s: only the port is free; path, host, scheme, query and user info are not',
    async (_name, env) => {
      // Attack: someone who knows the client id (it is public) widening the port rule into another path or host.
      const s = await server(env);
      const { client_id } = await reg(s, 'http://localhost:7777/callback');
      for (const uri of [
        'http://localhost:7777/other',
        'http://localhost:54321/other',
        'http://localhost:54321/callback/',
        'http://localhost:54321/callback/x',
        'http://localhost:54321/Callback',
        'http://localhost:54321/',
        'http://127.0.0.1:7777/callback',
        'http://127.0.0.1:54321/callback',
        'http://[::1]:7777/callback',
        'http://localhost.evil.example:54321/callback',
        'http://127.0.0.1.evil.example:54321/callback',
        'https://localhost:54321/callback',
        'https://claude.ai/api/mcp/auth_callback',
        'http://localhost:54321/callback?x=1',
        'http://localhost:54321/callback#f',
        'http://localhost:54321@evil.example/callback',
        'http://u:p@localhost:54321/callback',
        'http://localhost:54321\\@evil.example/callback',
        'http://evil.example:54321/callback',
        'http://localhost:99999/callback',
        'http://localhost:abc/callback',
      ])
        await expectErrorPage(ask(s, client_id, uri), 400, ['evil.example']);
      // A hosted client's callback does not become flexible: not on another port, not at all.
      const hosted = await reg(s, 'https://claude.ai/api/mcp/auth_callback');
      await expectErrorPage(
        ask(s, hosted.client_id, 'https://claude.ai:8443/api/mcp/auth_callback'),
        400,
      );
      await expectErrorPage(
        ask(s, hosted.client_id, 'http://localhost:54321/api/mcp/auth_callback'),
        400,
      );
      await expectErrorPage(
        ask(s, hosted.client_id, 'https://claude.ai/api/mcp/auth_callback/'),
        400,
      );
    },
  );

  it('an operator who pins a loopback port in the allow-list keeps it pinned', async () => {
    // The allow-list is applied to the address that was sent, so any-port cannot undo a deliberate restriction.
    const s = await server({
      SESHATLAS_OAUTH_REDIRECT_DEFAULTS: 'false',
      SESHATLAS_OAUTH_REDIRECT_ALLOW: 'http://127.0.0.1:8123/cb',
    });
    const { client_id } = await reg(s, 'http://127.0.0.1:8123/cb');
    accepted(await ask(s, client_id, 'http://127.0.0.1:8123/cb'));
    await expectErrorPage(ask(s, client_id, 'http://127.0.0.1:8124/cb'), 400);
    // And a loopback URI outside that list cannot register at all.
    expect((await register(s.app, { redirect_uris: ['http://127.0.0.1:9000/cb'] })).status).toBe(
      400,
    );
  });
});
