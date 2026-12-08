// OAuth 2.1 server, HTTP layer: the happy path, discovery metadata, response headers and the shape of
// every endpoint (methods, content types, body sizes). Each test names the attack it covers.
import { DEFAULT_OAUTH_SCOPES, GRANTABLE_SCOPES } from '@seshatlas/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';
import { verifyBearer } from './store.js';
import {
  ALL,
  authorize,
  connect,
  decide,
  expectOAuthError,
  ORIGIN,
  pkce,
  REDIRECT,
  RESOURCE,
  refresh,
  register,
  requestId,
  resetOAuth,
  token,
} from './testing.js';

let srv: TestServer;
beforeAll(async () => {
  srv = await testServer();
  await srv.client.setup();
}, 60_000);
afterAll(() => srv.close());
beforeEach(() => resetOAuth(srv));

const get = (path: string, headers: Record<string, string> = {}) =>
  srv.app.request(path, { headers });

describe('happy path', () => {
  it('registers, authorizes, is approved by the owner, exchanges the code and refreshes', async () => {
    const owner = srv.client;
    const state = 's t&a=t/e+?é😀%20#x'; // state must come back byte for byte
    const reg = await register(srv.app, { client_name: 'Happy Connector' });
    expect(reg.status).toBe(201);
    expect(reg.headers.get('cache-control')).toBe('no-store');
    expect(reg.headers.get('pragma')).toBe('no-cache');
    const client = (await reg.json()) as Record<string, unknown>;
    expect(client.client_id).toMatch(/^mcp_[A-Za-z0-9_-]{22}$/);
    expect(client).toMatchObject({
      client_name: 'Happy Connector',
      redirect_uris: [REDIRECT],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
    });
    expect(client.client_secret).toBeUndefined();

    const { verifier, challenge } = pkce();
    const auth = await authorize(srv.app, {
      client_id: client.client_id as string,
      redirect_uri: REDIRECT,
      state,
      challenge,
    });
    expect(auth.status).toBe(302);
    expect(auth.headers.get('location')).toMatch(/^\/oauth\/consent\?request=req_[A-Za-z0-9_-]+$/);
    expect(auth.headers.get('cache-control')).toBe('no-store');
    const id = requestId(auth);

    const decision = await owner.ok<{ redirect_to: string }>(decide(owner, id));
    const back = new URL(decision.redirect_to);
    expect(`${back.origin}${back.pathname}`).toBe(REDIRECT);
    expect(back.searchParams.get('state')).toBe(state);
    expect(back.searchParams.get('iss')).toBe(ORIGIN);
    const code = back.searchParams.get('code') as string;
    expect(code).toMatch(/^slc_/);

    const res = await token(srv.app, {
      grant_type: 'authorization_code',
      client_id: client.client_id as string,
      code,
      redirect_uri: REDIRECT,
      code_verifier: verifier,
      resource: RESOURCE,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('pragma')).toBe('no-cache');
    expect(res.headers.get('content-type')).toMatch(/^application\/json/);
    const t = (await res.json()) as Record<string, string | number>;
    expect(t).toMatchObject({ token_type: 'Bearer', expires_in: 3600, scope: ALL.join(' ') });
    expect(t.access_token).toMatch(/^sla_/);
    expect(t.refresh_token).toMatch(/^slr_/);
    const p = await verifyBearer(srv.ctx, t.access_token as string, RESOURCE);
    expect(p?.clientId).toBe(client.client_id);
    expect(p?.scopes).toEqual(expect.arrayContaining([...GRANTABLE_SCOPES]));

    const again = await refresh(srv.app, client.client_id as string, t.refresh_token as string);
    expect(again.status).toBe(200);
    expect(again.headers.get('cache-control')).toBe('no-store');
    const t2 = (await again.json()) as Record<string, string>;
    expect(t2.access_token).not.toBe(t.access_token);
    expect(t2.refresh_token).not.toBe(t.refresh_token);
    expect((await verifyBearer(srv.ctx, t2.access_token as string, RESOURCE))?.clientId).toBe(
      client.client_id,
    );
  });

  it('an access token lives one hour; the refresh token still works after that', async () => {
    // Attack: a stolen access token is useful for an hour at most.
    const g = await connect(srv, srv.client);
    srv.advance(3_599_000);
    expect(await verifyBearer(srv.ctx, g.access_token, RESOURCE)).toBeDefined();
    srv.advance(2_000);
    expect(await verifyBearer(srv.ctx, g.access_token, RESOURCE)).toBeUndefined();
    const res = await refresh(srv.app, g.client_id, g.refresh_token);
    expect(res.status).toBe(200);
    const t = (await res.json()) as { access_token: string };
    expect(await verifyBearer(srv.ctx, t.access_token, RESOURCE)).toBeDefined();
  });

  it('a refresh token stops working after 30 days', async () => {
    // Attack: an old leaked refresh token.
    const g = await connect(srv, srv.client);
    srv.advance(30 * 86_400_000 + 1000);
    await expectOAuthError(refresh(srv.app, g.client_id, g.refresh_token), 400, 'invalid_grant');
    // The owner's own session expired too (30 days absolute); later tests on this server need a new one.
    expect((await srv.client.login()).status).toBe(200);
  });
});

describe('discovery metadata', () => {
  it('protected resource metadata is served at both well-known paths', async () => {
    // Attack: a client that is pointed at another authorization server through the metadata.
    for (const path of [
      '/.well-known/oauth-protected-resource',
      '/.well-known/oauth-protected-resource/mcp',
    ]) {
      const res = await get(path);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('content-type')).toMatch(/^application\/json/);
      const m = (await res.json()) as Record<string, unknown>;
      expect(m).toMatchObject({
        resource: RESOURCE,
        authorization_servers: [ORIGIN],
        bearer_methods_supported: ['header'],
      });
      // The minimal set (MCP authorization: scopes_supported is what basic use needs); the rest is step-up.
      expect(m.scopes_supported).toEqual([...DEFAULT_OAUTH_SCOPES]);
    }
  });

  it('authorization server metadata allows only S256 and the code flow', async () => {
    // Attack: PKCE downgrade (plain), implicit and password grants advertised.
    const res = await get('/.well-known/oauth-authorization-server');
    expect(res.status).toBe(200);
    const m = (await res.json()) as Record<string, unknown>;
    expect(m.issuer).toBe(ORIGIN);
    expect(m.code_challenge_methods_supported).toEqual(['S256']);
    expect(m.authorization_response_iss_parameter_supported).toBe(true);
    expect(m.registration_endpoint).toBe(`${ORIGIN}/oauth/register`);
    expect(m.authorization_endpoint).toBe(`${ORIGIN}/oauth/authorize`);
    expect(m.token_endpoint).toBe(`${ORIGIN}/oauth/token`);
    expect(m.revocation_endpoint).toBe(`${ORIGIN}/oauth/revoke`);
    expect(m.response_types_supported).toEqual(['code']);
    expect(m.grant_types_supported).toEqual(['authorization_code', 'refresh_token']);
    expect(m.scopes_supported).toEqual([...GRANTABLE_SCOPES]);
    expect(m.token_endpoint_auth_methods_supported).toEqual([
      'none',
      'client_secret_basic',
      'client_secret_post',
    ]);
  });
});

describe('response headers', () => {
  // Attack: a web page in another origin reading OAuth responses (CORS), or sniffing a JSON body as HTML.
  const get404 = '/oauth/does-not-exist';
  const calls: [string, () => Response | Promise<Response>][] = [
    ['metadata resource', () => get('/.well-known/oauth-protected-resource')],
    ['metadata resource/mcp', () => get('/.well-known/oauth-protected-resource/mcp')],
    ['metadata server', () => get('/.well-known/oauth-authorization-server')],
    [
      'metadata POST',
      () => srv.app.request('/.well-known/oauth-authorization-server', { method: 'POST' }),
    ],
    ['register ok', () => register(srv.app)],
    ['register bad', () => register(srv.app, { redirect_uris: ['https://evil.example/cb'] })],
    ['register GET', () => get('/oauth/register')],
    [
      'authorize ok',
      async () => {
        const { client_id } = (await (await register(srv.app)).json()) as { client_id: string };
        return authorize(srv.app, {
          client_id,
          redirect_uri: REDIRECT,
          challenge: pkce().challenge,
        });
      },
    ],
    [
      'authorize unknown client',
      () => authorize(srv.app, { client_id: 'nope', challenge: pkce().challenge }),
    ],
    ['authorize POST', () => srv.app.request('/oauth/authorize', { method: 'POST' })],
    ['token GET', () => get('/oauth/token')],
    [
      'token bad client',
      () => token(srv.app, { grant_type: 'authorization_code', client_id: 'nope' }),
    ],
    ['revoke bad client', () => srv.app.request('/oauth/revoke', { method: 'POST' })],
    ['revoke GET', () => get('/oauth/revoke')],
    ['preflight', () => srv.app.request('/oauth/token', { method: 'OPTIONS', headers: preflight })],
    ['unknown oauth path', () => get(get404)],
  ];
  const preflight = {
    origin: 'https://evil.example',
    'access-control-request-method': 'POST',
    'access-control-request-headers': 'authorization, content-type',
  };

  it.each(calls)('%s: nosniff and no CORS', async (_name, call) => {
    const res = await call();
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    for (const [k] of res.headers) expect(k.startsWith('access-control-'), k).toBe(false);
  });

  it('answers a request that carries an Origin header without CORS headers', async () => {
    // Attack: evil.example asks for permission to read the metadata or the token endpoint.
    for (const path of [
      '/.well-known/oauth-authorization-server',
      '/.well-known/oauth-protected-resource',
    ]) {
      const res = await get(path, { origin: 'https://evil.example' });
      expect(res.headers.get('access-control-allow-origin')).toBeNull();
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    }
    const t = await srv.app.request('/oauth/token', {
      method: 'POST',
      headers: {
        origin: 'https://evil.example',
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=authorization_code',
    });
    expect(t.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('methods, content types and sizes', () => {
  it('refuses the wrong HTTP method on every endpoint', async () => {
    // Attack: token or registration through GET (parameters in URLs and logs), state changes through GET.
    const cases: [string, string, number, string][] = [
      ['GET', '/oauth/token', 405, 'POST'],
      ['PUT', '/oauth/token', 405, 'POST'],
      ['DELETE', '/oauth/token', 405, 'POST'],
      ['PATCH', '/oauth/token', 405, 'POST'],
      ['GET', '/oauth/register', 405, 'POST'],
      ['GET', '/oauth/revoke', 405, 'POST'],
      ['POST', '/oauth/authorize', 405, 'GET, HEAD'],
      ['POST', '/.well-known/oauth-authorization-server', 405, 'GET, HEAD'],
      ['POST', '/.well-known/oauth-protected-resource', 405, 'GET, HEAD'],
      ['POST', '/.well-known/oauth-protected-resource/mcp', 405, 'GET, HEAD'],
    ];
    for (const [method, path, status, allow] of cases) {
      const res = await srv.app.request(path, { method });
      await expectOAuthError(res, status, 'invalid_request');
      expect(res.headers.get('allow'), `${method} ${path}`).toBe(allow);
    }
  });

  it('a GET to /oauth/token with the form in the query string is refused', async () => {
    // Attack: credentials or a code in the query string (they would land in logs and Referer).
    const res = await get('/oauth/token?grant_type=authorization_code&client_id=x&code=y');
    await expectOAuthError(res, 405, 'invalid_request');
  });

  it('the token endpoint takes only application/x-www-form-urlencoded', async () => {
    // Attack: smuggling parameters through JSON, multipart or no content type past the form parser.
    const send = (type: string | undefined, body: string) =>
      srv.app.request('/oauth/token', {
        method: 'POST',
        headers: type ? { 'content-type': type } : {},
        body,
      });
    const f = 'grant_type=authorization_code&client_id=nope';
    await expectOAuthError(
      send(
        'application/json',
        JSON.stringify({ grant_type: 'authorization_code', client_id: 'nope' }),
      ),
      400,
      'invalid_request',
    );
    await expectOAuthError(send('text/plain', f), 400, 'invalid_request');
    await expectOAuthError(send('multipart/form-data; boundary=x', f), 400, 'invalid_request');
    await expectOAuthError(send(undefined, f), 400, 'invalid_request');
    // The right type (with a charset) gets as far as client authentication.
    await expectOAuthError(
      send('application/x-www-form-urlencoded; charset=UTF-8', f),
      401,
      'invalid_client',
    );
    await expectOAuthError(send('Application/X-WWW-Form-Urlencoded', f), 401, 'invalid_client');
  });

  it('registration takes only application/json', async () => {
    // Attack: a cross-site HTML form posting to the registration endpoint (form encoding, text/plain).
    const body = JSON.stringify({ redirect_uris: [REDIRECT] });
    for (const type of [
      'application/x-www-form-urlencoded',
      'text/plain',
      'multipart/form-data; boundary=x',
      undefined,
    ]) {
      const res = await srv.app.request('/oauth/register', {
        method: 'POST',
        headers: type ? { 'content-type': type } : {},
        body,
      });
      await expectOAuthError(res, 400, 'invalid_client_metadata');
    }
    const ok = await srv.app.request('/oauth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body,
    });
    expect(ok.status).toBe(201);
  });

  it('registration bodies over 8 KiB are refused with 413', async () => {
    // Attack: memory exhaustion through one huge registration.
    const big = JSON.stringify({ redirect_uris: [REDIRECT], pad: 'a'.repeat(9000) });
    expect(big.length).toBeGreaterThan(8 * 1024);
    const res = await srv.app.request('/oauth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: big,
    });
    await expectOAuthError(res, 413, 'invalid_client_metadata');
    // The same payload just under the limit is read and judged on its content.
    const small = JSON.stringify({ redirect_uris: [REDIRECT], pad: 'a'.repeat(7000) });
    const ok = await srv.app.request('/oauth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: small,
    });
    expect(ok.status).toBe(201);
  });

  it('token and revoke bodies over 16 KiB are refused', async () => {
    // Attack: memory exhaustion or parser abuse through a huge form.
    const form = `grant_type=authorization_code&client_id=x&pad=${'a'.repeat(17_000)}`;
    for (const path of ['/oauth/token', '/oauth/revoke']) {
      const res = await srv.app.request(path, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: form,
      });
      await expectOAuthError(res, 400, 'invalid_request');
    }
  });

  it('refuses a repeated form parameter', async () => {
    // Attack: parameter pollution (two codes, two client ids) that two layers read differently.
    const g = await connect(srv, srv.client);
    const send = (body: string) =>
      srv.app.request('/oauth/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
      });
    const err = await expectOAuthError(
      send(
        `grant_type=refresh_token&client_id=${g.client_id}&refresh_token=${g.refresh_token}&refresh_token=slr_other`,
      ),
      400,
      'invalid_request',
    );
    expect(err.error_description).toContain('refresh_token');
    await expectOAuthError(
      send(
        `grant_type=refresh_token&client_id=${g.client_id}&client_id=mcp_other&refresh_token=${g.refresh_token}`,
      ),
      400,
      'invalid_request',
    );
  });

  it('refuses unknown or missing grant types', async () => {
    // Attack: password or client_credentials grants, or an implicit one, on an approved client.
    const g = await connect(srv, srv.client);
    for (const grant_type of [
      'password',
      'client_credentials',
      'implicit',
      'urn:ietf:params:oauth:grant-type:jwt-bearer',
      '',
    ]) {
      await expectOAuthError(
        token(srv.app, { grant_type, client_id: g.client_id, username: 'a', password: 'b' }),
        400,
        'unsupported_grant_type',
      );
    }
    await expectOAuthError(
      token(srv.app, { client_id: g.client_id }),
      400,
      'unsupported_grant_type',
    );
  });

  it('refuses a missing or oversized code and refresh_token', async () => {
    // Attack: giant values aimed at the hash and lookup.
    const g = await connect(srv, srv.client);
    await expectOAuthError(
      token(srv.app, { grant_type: 'authorization_code', client_id: g.client_id }),
      400,
      'invalid_request',
    );
    await expectOAuthError(
      token(srv.app, {
        grant_type: 'authorization_code',
        client_id: g.client_id,
        code: 'a'.repeat(257),
      }),
      400,
      'invalid_request',
    );
    await expectOAuthError(
      token(srv.app, { grant_type: 'refresh_token', client_id: g.client_id }),
      400,
      'invalid_request',
    );
    await expectOAuthError(
      token(srv.app, {
        grant_type: 'refresh_token',
        client_id: g.client_id,
        refresh_token: 'a'.repeat(257),
      }),
      400,
      'invalid_request',
    );
  });
});
