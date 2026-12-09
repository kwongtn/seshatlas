// OAuth server, /oauth/authorize and the consent API: redirect URI checks come before any redirect,
// protocol errors go back to the registered callback, the owner (cookie session + CSRF) decides, once.
import { DEFAULT_OAUTH_SCOPES, GRANTABLE_SCOPES } from '@seshatlas/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';
import { verifyBearer } from './store.js';
import {
  ALL,
  dbAll,
  decide,
  exchange,
  expectErrorPage,
  grantCode,
  ORIGIN,
  pkce,
  REDIRECT,
  RESOURCE,
  redirectParams,
  register,
  requestId,
  resetOAuth,
} from './testing.js';

let srv: TestServer;
beforeAll(async () => {
  srv = await testServer();
  await srv.client.setup();
}, 60_000);
afterAll(() => srv.close());
beforeEach(() => resetOAuth(srv));

const owner = () => srv.client;
const clientIdOf = async (body: Record<string, unknown> = {}) =>
  ((await (await register(srv.app, body)).json()) as { client_id: string }).client_id;
const count = async (table: string) =>
  ((await dbAll<{ n: number }>(srv, `SELECT count(*) AS n FROM ${table}`))[0] as { n: number }).n;

/** An authorize request; `over` replaces parameters (`undefined` removes one), `extra` appends repeated ones. */
function ask(
  client_id: string,
  over: Record<string, string | undefined> = {},
  extra: [string, string][] = [],
): Promise<Response> {
  const q = new URLSearchParams({
    client_id,
    response_type: 'code',
    redirect_uri: REDIRECT,
    code_challenge: pkce().challenge,
    code_challenge_method: 'S256',
    resource: RESOURCE,
    state: 'st-1',
  });
  for (const [k, v] of Object.entries(over)) {
    if (v === undefined) q.delete(k);
    else q.set(k, v);
  }
  for (const [k, v] of extra) q.append(k, v);
  return Promise.resolve(srv.app.request(`/oauth/authorize?${q}`));
}

/** The browser was sent back to the callback with an error, a state and the issuer, and no code. */
function expectBack(res: Response, error: string, state: string | null = 'st-1') {
  const u = redirectParams(res);
  expect(`${u.origin}${u.pathname}`).toBe(REDIRECT);
  expect(u.searchParams.get('error')).toBe(error);
  expect(u.searchParams.get('state')).toBe(state);
  expect(u.searchParams.get('iss')).toBe(ORIGIN);
  expect(u.searchParams.has('code')).toBe(false);
  expect(res.headers.get('cache-control')).toBe('no-store');
}

describe('authorize: the redirect URI is checked before anything can redirect', () => {
  const wrong = [
    'http://127.0.0.1:7777/callback', // another loopback name
    'http://evil.example:7777/callback', // host
    'http://localhost.evil.example:7777/callback',
    'http://localhost:7778/callback/', // another port does not excuse a trailing slash
    'http://localhost:7777/callback2', // path
    'http://localhost:7777/callback/x',
    'http://localhost:7777/other',
    'http://localhost:7777/callback/', // trailing slash
    'http://localhost:7777/',
    'https://localhost:7777/callback', // scheme
    'HTTP://LOCALHOST:7777/callback', // case
    'http://localhost:7777/call%62ack', // percent-encoding
    'http://localhost:7777/callback?x=1', // query
    'http://localhost:7777/callback#f', // fragment
    'http://localhost:7777\\@evil.example/callback', // backslash
    'http://localhost:7777@evil.example/callback', // userinfo
    'http://u:p@localhost:7777/callback',
    'https://claude.ai/api/mcp/auth_callback', // allow-listed, but not registered by this client
    'https://evil.example/cb', // not allow-listed
    'http://evil.example/cb',
    'javascript:alert(1)',
    'data:text/html,<script>1</script>',
    '//evil.example/cb',
    '',
  ];
  it.each(wrong)('answers %j with a 400 page, no Location header', async (uri) => {
    // Attack: open redirect / code theft through a callback the client never registered.
    const id = await clientIdOf();
    await expectErrorPage(ask(id, { redirect_uri: uri }), 400, [
      'evil.example',
      'javascript',
      'localhost',
    ]);
    expect(await count('oauth_requests')).toBe(0);
  });

  it('does not redirect for a bad callback even when other parameters are wrong too', async () => {
    // Attack: using a protocol error (bad resource, plain PKCE, response_type=token) to trigger an error redirect.
    const id = await clientIdOf();
    const bad = { redirect_uri: 'https://evil.example/cb' };
    for (const over of [
      { ...bad, resource: undefined },
      { ...bad, resource: 'http://evil.example/mcp' },
      { ...bad, code_challenge_method: 'plain' },
      { ...bad, code_challenge: undefined },
      { ...bad, response_type: 'token' },
      { ...bad, scope: 'admin' },
    ])
      await expectErrorPage(ask(id, over), 400, ['evil.example']);
  });

  it('refuses a missing redirect_uri when the client registered several, uses the only one otherwise', async () => {
    const two = await clientIdOf({ redirect_uris: [REDIRECT, 'http://localhost:7778/callback'] });
    await expectErrorPage(ask(two, { redirect_uri: undefined }), 400);
    await expectErrorPage(ask(two, { redirect_uri: '' }), 400);
    const one = await clientIdOf();
    const res = await ask(one, { redirect_uri: undefined });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toMatch(/^\/oauth\/consent\?request=/);
  });

  it('answers 400 pages for unknown, malformed, revoked and local clients', async () => {
    // Attack: probing with made-up ids; a revoked app coming back; a personal access token's client used as an OAuth app.
    for (const id of ['', 'nope', 'mcp_AAAAAAAAAAAAAAAAAAAAAA', 'a'.repeat(201), "' OR 1=1 --"])
      await expectErrorPage(ask(id), 400);
    const q = new URLSearchParams({
      response_type: 'code',
      redirect_uri: REDIRECT,
      code_challenge: pkce().challenge,
      code_challenge_method: 'S256',
      resource: RESOURCE,
    });
    await expectErrorPage(srv.app.request(`/oauth/authorize?${q}`), 400);

    const revoked = await clientIdOf();
    await owner().ok(decide(owner(), requestId(await ask(revoked)))); // approved once: a pending app has no owner to revoke it
    await owner().ok(owner().post(`/api/connected-apps/${revoked}/revoke`));
    await expectErrorPage(ask(revoked), 400);

    const local = await owner().ok<{ app: { id: string } }>(
      owner().post('/api/connected-apps/local-tokens', {}),
    );
    await expectErrorPage(ask(local.app.id, { redirect_uri: REDIRECT }), 400);
    expect(await count('oauth_requests')).toBe(1); // only the one that approved the app before it was revoked
  });

  it('refuses a repeated parameter with a 400 page', async () => {
    // Attack: parameter pollution, e.g. a second redirect_uri or client_id that another layer would read.
    const id = await clientIdOf();
    const other = await clientIdOf();
    const repeats: [string, string][] = [
      ['redirect_uri', 'https://evil.example/cb'],
      ['redirect_uri', REDIRECT],
      ['client_id', other],
      ['state', 'x'],
      ['resource', 'http://evil.example/mcp'],
      ['code_challenge', pkce().challenge],
      ['code_challenge_method', 'plain'],
      ['response_type', 'token'],
      ['scope', 'packs:read'],
    ];
    for (const r of repeats)
      await expectErrorPage(ask(id, { scope: 'packs:read' }, [r]), 400, ['evil.example']);
    expect(await count('oauth_requests')).toBe(0);
  });
});

describe('authorize: protocol errors go back to the registered callback', () => {
  const resources: [string, string | undefined][] = [
    ['missing', undefined],
    ['empty', ''],
    ['another path', 'http://localhost/other'],
    ['another host', 'http://evil.example/mcp'],
    ['a look-alike host', 'http://localhost.evil.example/mcp'],
    ['another port', 'http://localhost:8080/mcp'],
    ['another scheme', 'https://localhost/mcp'],
    ['a sub-path', 'http://localhost/mcp/extra'],
    ['a dot segment', 'http://localhost/mcp/../other'],
    ['a query', 'http://localhost/mcp?x=1'],
    ['a fragment', 'http://localhost/mcp#f'],
    ['user info', 'http://user@localhost/mcp'],
    ['not a URL', 'mcp'],
  ];
  it.each(resources)('resource %s -> invalid_target', async (_what, resource) => {
    // Attack: a token for another audience (confused deputy), or no audience at all.
    const id = await clientIdOf();
    expectBack(await ask(id, { resource }), 'invalid_target');
    expect(await count('oauth_requests')).toBe(0);
  });

  it('accepts the resource with a trailing slash or another case in scheme and host', async () => {
    const id = await clientIdOf();
    for (const resource of [`${RESOURCE}/`, 'HTTP://LOCALHOST/mcp'])
      expect((await ask(id, { resource })).status, resource).toBe(302);
  });

  it.each<[string, Record<string, string | undefined>]>([
    ['plain', { code_challenge_method: 'plain' }],
    ['missing method', { code_challenge_method: undefined }],
    ['empty method', { code_challenge_method: '' }],
    ['lower case s256', { code_challenge_method: 's256' }],
    ['S512', { code_challenge_method: 'S512' }],
    ['missing challenge', { code_challenge: undefined }],
    ['empty challenge', { code_challenge: '' }],
    ['short challenge', { code_challenge: 'abc' }],
    ['44 character challenge', { code_challenge: 'a'.repeat(44) }],
    ['challenge with + and /', { code_challenge: `${'a'.repeat(41)}+/` }],
    ['state over 512 characters', { state: 's'.repeat(513) }],
  ])('PKCE / request shape %s -> invalid_request', async (_what, over) => {
    // Attack: PKCE downgrade (plain, none, a weak challenge) so a stolen code can be redeemed.
    const id = await clientIdOf();
    expectBack(await ask(id, over), 'invalid_request', over.state ?? 'st-1');
    expect(await count('oauth_requests')).toBe(0);
  });

  it.each(['token', 'code token', 'CODE', 'id_token', ''])(
    'response_type %j -> unsupported_response_type',
    async (rt) => {
      // Attack: the implicit flow (access token in the redirect URL).
      const id = await clientIdOf();
      expectBack(await ask(id, { response_type: rt }), 'unsupported_response_type');
      expectBack(await ask(id, { response_type: undefined }), 'unsupported_response_type');
    },
  );

  it.each([
    'admin',
    'packs:read admin',
    'readings:write',
    'followups:write',
    'packs:read,stats:read',
    '*',
    'READINGS:READ',
  ])('scope %j -> invalid_scope', async (scope) => {
    // Attack: asking for a scope this server cannot grant or that does not exist (a future write scope).
    const id = await clientIdOf();
    expectBack(await ask(id, { scope }), 'invalid_scope');
    expect(await count('oauth_requests')).toBe(0);
  });

  it('returns the state byte for byte, also without one', async () => {
    const id = await clientIdOf();
    const state = 's t&a=t/e+?é😀%20#x\n';
    const u = redirectParams(await ask(id, { state, resource: undefined }));
    expect(u.searchParams.get('state')).toBe(state);
    expectBack(await ask(id, { state: undefined, resource: undefined }), 'invalid_target', null);
  });

  it('a valid request creates one open consent request that expires in 10 minutes', async () => {
    const id = await clientIdOf();
    const res = await ask(id, { scope: 'readings:read packs:read' });
    expect(res.status).toBe(302);
    const [row] = await dbAll<Record<string, unknown>>(srv, 'SELECT * FROM oauth_requests');
    expect(row).toMatchObject({
      client_id: id,
      redirect_uri: REDIRECT,
      state: 'st-1',
      resource: RESOURCE,
      status: 'open',
    });
    expect(JSON.parse(row?.scopes as string)).toEqual(['readings:read', 'packs:read']);
    expect((row?.expires_ms as number) - (row?.created_ms as number)).toBe(600_000);
  });
});

describe('consent view', () => {
  it('shows server-built text for a first-time app', async () => {
    const id = await clientIdOf({ client_name: 'Plain App' });
    const rid = requestId(await ask(id));
    const v = await owner().ok<Record<string, unknown>>(owner().get(`/api/oauth/requests/${rid}`));
    expect(v).toMatchObject({
      id: rid,
      client_name: 'Plain App',
      client_id: id,
      redirect_uri: REDIRECT,
      redirect_host: 'localhost:7777',
      redirect_is_loopback: true,
      first_time: true,
      client_status: 'pending',
      current: null,
      // No `scope` parameter: the minimal defaults, marked as the server's choice (decision 12).
      scope_source: 'default',
      scopes_default: [...DEFAULT_OAUTH_SCOPES],
      scopes_new: [...DEFAULT_OAUTH_SCOPES],
      redaction_profile_default: 'pseudonymize',
      can_see_clients_default: false,
      rate_limit_per_min: 60,
      resource: RESOURCE,
    });
    type Info = { scope: string; label: string; sensitive: boolean; write: boolean; risk: string };
    const asked = v.scopes_requested as Info[];
    expect(asked.map((s) => s.scope)).toEqual([...DEFAULT_OAUTH_SCOPES]);
    // "Grant more": the whole catalogue is on offer, high-risk scopes marked as such.
    const all = v.scopes_grantable as (Info & { description_key: string })[];
    expect(all.map((s) => s.scope)).toEqual([...GRANTABLE_SCOPES]);
    expect(all.find((s) => s.scope === 'interpretations:write')).toMatchObject({
      write: true,
      risk: 'high',
    });
    expect(all.find((s) => s.scope === 'entities:read_sensitive')).toMatchObject({
      sensitive: true,
      risk: 'high',
    });
    expect(all.find((s) => s.scope === 'packs:read')).toMatchObject({
      risk: 'low',
      description_key: 'permission.packs.read',
    });
    expect(all.every((s) => s.label.length > 0)).toBe(true);
  });

  it('shows exactly what an app asked for when it sends a scope', async () => {
    const id = await clientIdOf();
    const rid = requestId(await ask(id, { scope: 'readings:read stats:read' }));
    const v = await owner().ok<{
      scope_source: string;
      scopes_requested: { scope: string }[];
      scopes_default: string[];
    }>(owner().get(`/api/oauth/requests/${rid}`));
    expect(v.scope_source).toBe('requested');
    expect(v.scopes_requested.map((s) => s.scope)).toEqual(['readings:read', 'stats:read']);
    expect(v.scopes_default).toEqual(['readings:read', 'stats:read']);
  });

  it('an authorize request without scope asks for the minimal set, never a personal one', async () => {
    // Attack (I12): an app that sends no scope receiving every scope, sensitive and write ones included.
    const id = await clientIdOf();
    const rid = requestId(await ask(id));
    const row = (
      await dbAll<{ scopes: string; scope_defaulted: number }>(
        srv,
        'SELECT scopes, scope_defaulted FROM oauth_requests WHERE id = ?',
        rid,
      )
    )[0];
    // Pinned literally: the owner's decision (ADR-0030). packs:read is out because its meanings carry overlay notes.
    expect(JSON.parse(row?.scopes ?? '[]')).toEqual(['context:read']);
    expect(row?.scope_defaulted).toBe(1);
    // An empty `scope=` is the same as none.
    const rid2 = requestId(await ask(id, { scope: '' }));
    expect(
      JSON.parse(
        (
          await dbAll<{ scopes: string }>(
            srv,
            'SELECT scopes FROM oauth_requests WHERE id = ?',
            rid2,
          )
        )[0]?.scopes ?? '[]',
      ),
    ).toEqual([...DEFAULT_OAUTH_SCOPES]);
  });

  it('cleans a hostile client name and shows the real redirect host', async () => {
    // Attack: a name with hidden characters, an RTL override, markup and 300 characters that fakes the screen.
    const hostile = `‮evil\u0007​ <script>alert(1)</script>${'x'.repeat(300)}`;
    const id = await clientIdOf({ client_name: hostile });
    const rid = requestId(await ask(id));
    const v = await owner().ok<{ client_name: string; redirect_host: string }>(
      owner().get(`/api/oauth/requests/${rid}`),
    );
    expect(v.client_name).toBe(`evil <script>alert(1)</script>${'x'.repeat(300)}`.slice(0, 80));
    expect([...v.client_name].length).toBeLessThanOrEqual(80);
    // biome-ignore lint/suspicious/noControlCharactersInRegex: the point of the test
    expect(v.client_name).not.toMatch(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩﻿]/);
    expect(v.client_name).toContain('<script>');
  });

  it('shows the parsed host of the redirect URI, not what the client name claims', async () => {
    // Attack: a client calling itself "claude.ai" while its callback is somewhere else.
    for (const [uri, host, loopback] of [
      ['https://claude.ai/api/mcp/auth_callback', 'claude.ai', false],
      ['https://chatgpt.com/connector/oauth/abc', 'chatgpt.com', false],
      ['http://127.0.0.1:5000/cb', '127.0.0.1:5000', true],
      ['http://[::1]:7777/cb', '[::1]:7777', true],
      [REDIRECT, 'localhost:7777', true],
    ] as const) {
      const id = await clientIdOf({
        client_name: 'Claude (claude.ai, verified)',
        redirect_uris: [uri],
      });
      const rid = requestId(await ask(id, { redirect_uri: uri }));
      const v = await owner().ok<{
        redirect_host: string;
        redirect_is_loopback: boolean;
        client_name: string;
      }>(owner().get(`/api/oauth/requests/${rid}`));
      expect(v).toMatchObject({
        redirect_host: host,
        redirect_is_loopback: loopback,
        client_name: 'Claude (claude.ai, verified)',
      });
    }
  });

  it('a returning app shows its current settings', async () => {
    const g = await grantCode(srv, owner(), {
      approve: {
        decision: 'approve',
        scopes: ['packs:read', 'readings:read'],
        redaction_profile: 'strip',
        can_see_clients: true,
      },
    });
    const rid = requestId(await ask(g.client_id));
    const v = await owner().ok<Record<string, unknown>>(owner().get(`/api/oauth/requests/${rid}`));
    expect(v).toMatchObject({
      first_time: false,
      client_status: 'approved',
      current: {
        scopes: ['packs:read', 'readings:read'],
        redaction_profile: 'strip',
        can_see_clients: true,
      },
      redaction_profile_default: 'strip',
      can_see_clients_default: true,
      // Pre-ticked: what the app asked now (the defaults) plus what it already holds, so approving drops nothing.
      scopes_default: ['context:read', 'packs:read', 'readings:read'],
      // "This app already has packs:read and is asking for context:read."
      scopes_new: ['context:read'],
    });
  });

  it('is only for the owner: no session, no bearer token', async () => {
    // Attack: an app (or anyone) reading or answering its own consent request.
    const id = await clientIdOf();
    const rid = requestId(await ask(id));
    const anon = srv.newClient();
    expect((await anon.get(`/api/oauth/requests/${rid}`)).status).toBe(401);
    expect(
      (await anon.post(`/api/oauth/requests/${rid}/decision`, { decision: 'deny' })).status,
    ).toBe(401);
    const g = await grantCode(srv, owner());
    const bearer = {
      headers: {
        authorization: `Bearer ${((await (await exchange(srv.app, g)).json()) as { access_token: string }).access_token}`,
      },
    };
    expect((await anon.get(`/api/oauth/requests/${rid}`, bearer)).status).toBe(401);
    expect(
      (await anon.post(`/api/oauth/requests/${rid}/decision`, { decision: 'deny' }, bearer)).status,
    ).toBe(401);
    expect(
      (
        await dbAll<{ status: string }>(srv, 'SELECT status FROM oauth_requests WHERE id = ?', rid)
      )[0]?.status,
    ).toBe('open');
  });

  it('unknown request ids are 404', async () => {
    expect((await owner().get('/api/oauth/requests/req_doesnotexist0123456789')).status).toBe(404);
  });
});

describe('decision', () => {
  const problem = async (res: Response) =>
    (await res.json()) as { code: string; errors?: { code: string }[] };

  it('needs the CSRF token and a same-site origin', async () => {
    // Attack: a web page that makes the owner's browser approve an app (cross-site request forgery).
    const id = await clientIdOf();
    const rid = requestId(await ask(id));
    const body = {
      decision: 'approve',
      scopes: ALL,
      redaction_profile: 'none',
      can_see_clients: true,
    };
    const noCsrf = await owner().post(`/api/oauth/requests/${rid}/decision`, body, {
      noCsrf: true,
    });
    expect(noCsrf.status).toBe(403);
    expect((await problem(noCsrf)).code).toBe('CSRF_FAILED');
    const cross = await owner().post(`/api/oauth/requests/${rid}/decision`, body, {
      headers: { origin: 'https://evil.example' },
    });
    expect(cross.status).toBe(403);
    const site = await owner().post(`/api/oauth/requests/${rid}/decision`, body, {
      headers: { 'sec-fetch-site': 'cross-site' },
    });
    expect(site.status).toBe(403);
    expect(await count('oauth_codes')).toBe(0);
    expect(
      (await dbAll<{ status: string }>(srv, 'SELECT status FROM oauth_clients'))[0]?.status,
    ).toBe('pending');
  });

  it('approves, makes the client approved, and returns code, state and issuer', async () => {
    const id = await clientIdOf();
    const rid = requestId(await ask(id, { state: 'abc' }));
    const out = await owner().ok<{ redirect_to: string }>(decide(owner(), rid));
    const u = new URL(out.redirect_to);
    expect([u.origin + u.pathname, u.searchParams.get('state'), u.searchParams.get('iss')]).toEqual(
      [REDIRECT, 'abc', ORIGIN],
    );
    expect(u.searchParams.get('code')).toMatch(/^slc_[A-Za-z0-9_-]{43}$/);
    const app = await owner().ok<{ status: string; scopes: string[]; user_id?: string }>(
      owner().get(`/api/connected-apps/${id}`),
    );
    expect(app).toMatchObject({ status: 'approved', scopes: ALL });
    const noState = requestId(await ask(id, { state: undefined }));
    const second = await owner().ok<{ redirect_to: string }>(decide(owner(), noState));
    expect(new URL(second.redirect_to).searchParams.has('state')).toBe(false);
  });

  it('lets the owner grant more than the app asked for, but only what the catalogue holds', async () => {
    // Attack: a tampered request granting something outside the catalogue; "grant more" must stay bounded.
    const id = await clientIdOf();
    const rid = requestId(await ask(id, { scope: 'packs:read readings:read' }));
    const send = (scopes: string[]) =>
      owner().post(`/api/oauth/requests/${rid}/decision`, {
        decision: 'approve',
        scopes,
        redaction_profile: 'pseudonymize',
        can_see_clients: false,
      });
    for (const scopes of [
      ['admin'],
      ['readings:write'],
      ['followups:write'],
      ['*'],
      ['packs:read', 'admin'],
      [],
    ]) {
      const res = await send(scopes);
      expect(res.status, JSON.stringify(scopes)).toBe(422);
    }
    expect(await count('oauth_codes')).toBe(0);
    // Still open: a scope the app did not ask for is accepted when the owner ticks it.
    const ok = await owner().ok<{ redirect_to: string }>(send(['packs:read', 'stats:read']));
    expect(new URL(ok.redirect_to).searchParams.get('code')).toMatch(/^slc_/);
    expect(
      JSON.parse(
        (await dbAll<{ scopes: string }>(srv, 'SELECT scopes FROM oauth_codes'))[0]?.scopes ?? '[]',
      ),
    ).toEqual(['packs:read', 'stats:read']);
    const app = await owner().ok<{ scopes: string[] }>(owner().get(`/api/connected-apps/${id}`));
    expect(app.scopes).toEqual(['packs:read', 'stats:read']);
    // The audit event says what the owner added on top of the request.
    const audit = await dbAll<{ details: string }>(
      srv,
      "SELECT details FROM audit_events WHERE action = 'oauth.client_approved'",
    );
    expect(JSON.parse(audit.at(-1)?.details ?? '{}')).toMatchObject({
      added_by_owner: ['stats:read'],
    });
  });

  it('a decision with fewer scopes than asked still narrows', async () => {
    const id = await clientIdOf();
    const rid = requestId(await ask(id, { scope: 'packs:read readings:read' }));
    const ok = await owner().ok<{ redirect_to: string }>(
      owner().post(`/api/oauth/requests/${rid}/decision`, {
        decision: 'approve',
        scopes: ['readings:read'],
        redaction_profile: 'pseudonymize',
        can_see_clients: false,
      }),
    );
    expect(new URL(ok.redirect_to).searchParams.get('code')).toMatch(/^slc_/);
    const app = await owner().ok<{ scopes: string[] }>(owner().get(`/api/connected-apps/${id}`));
    expect(app.scopes).toEqual(['readings:read']);
  });

  it('a subset the owner picks is what the token carries', async () => {
    const g = await grantCode(srv, owner(), {
      approve: {
        decision: 'approve',
        scopes: ['packs:read'],
        redaction_profile: 'pseudonymize',
        can_see_clients: false,
      },
    });
    const res = await exchange(srv.app, g);
    const t = (await res.json()) as { scope: string; access_token: string };
    expect(t.scope).toBe('packs:read');
    expect((await verifyBearer(srv.ctx, t.access_token, RESOURCE))?.scopes).toEqual(['packs:read']);
  });

  it('is single use: the second decision is 409 OAUTH_REQUEST_CLOSED', async () => {
    // Attack: replaying an approval (double click, retry, a second tab) to mint a second code.
    const id = await clientIdOf();
    const rid = requestId(await ask(id));
    await owner().ok(decide(owner(), rid));
    for (const body of [undefined, { decision: 'deny' as const }]) {
      const again = await decide(owner(), rid, body);
      expect(again.status).toBe(409);
      expect((await problem(again)).code).toBe('OAUTH_REQUEST_CLOSED');
    }
    expect((await owner().get(`/api/oauth/requests/${rid}`)).status).toBe(409);
    expect(await count('oauth_codes')).toBe(1);
  });

  it('two simultaneous decisions produce one code', async () => {
    // Attack: a race between two clicks.
    const id = await clientIdOf();
    const rid = requestId(await ask(id));
    const results = await Promise.all([
      decide(owner(), rid),
      decide(owner(), rid),
      decide(owner(), rid),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect(await count('oauth_codes')).toBe(1);
  });

  it('expires after 10 minutes', async () => {
    // Attack: an abandoned consent page approved much later (or by someone else).
    const id = await clientIdOf();
    const late = requestId(await ask(id));
    const justInTime = requestId(await ask(id));
    srv.advance(599_000);
    expect((await decide(owner(), justInTime)).status).toBe(200);
    srv.advance(2_000);
    const res = await decide(owner(), late);
    expect(res.status).toBe(409);
    expect((await problem(res)).code).toBe('OAUTH_REQUEST_CLOSED');
    expect((await owner().get(`/api/oauth/requests/${late}`)).status).toBe(409);
    expect(await count('oauth_codes')).toBe(1);
  });

  it('deny redirects with access_denied, the state and the issuer, and issues nothing', async () => {
    const id = await clientIdOf();
    const rid = requestId(await ask(id, { state: 'deny-state' }));
    const out = await owner().ok<{ redirect_to: string }>(
      decide(owner(), rid, { decision: 'deny' }),
    );
    const u = new URL(out.redirect_to);
    expect(u.origin + u.pathname).toBe(REDIRECT);
    expect(u.searchParams.get('error')).toBe('access_denied');
    expect(u.searchParams.get('state')).toBe('deny-state');
    expect(u.searchParams.get('iss')).toBe(ORIGIN);
    expect(u.searchParams.has('code')).toBe(false);
    expect(await count('oauth_codes')).toBe(0);
    expect(await count('oauth_grants')).toBe(0);
    expect(
      (await dbAll<{ status: string }>(srv, 'SELECT status FROM oauth_clients'))[0]?.status,
    ).toBe('pending');
    expect((await decide(owner(), rid)).status).toBe(409);
  });

  it('a revoked app cannot be approved through an old request', async () => {
    // Attack: reviving an app the owner revoked, using a consent page that was still open.
    // (An app nobody has approved yet cannot be revoked from the list: it has no owner. This one was approved once.)
    const id = await clientIdOf();
    await owner().ok(decide(owner(), requestId(await ask(id))));
    const rid = requestId(await ask(id));
    await owner().ok(owner().post(`/api/connected-apps/${id}/revoke`));
    expect((await owner().get(`/api/oauth/requests/${rid}`)).status).toBe(409);
    const res = await decide(owner(), rid);
    expect(res.status).toBe(409);
    expect(await count('oauth_codes')).toBe(1); // the one of the first approval
    expect(
      (await dbAll<{ status: string }>(srv, 'SELECT status FROM oauth_clients'))[0]?.status,
    ).toBe('revoked');
  });

  it('refuses unexpected fields and unknown decisions', async () => {
    const id = await clientIdOf();
    const rid = requestId(await ask(id));
    for (const body of [
      { decision: 'maybe' },
      { decision: 'deny', scopes: ALL },
      {
        decision: 'approve',
        scopes: ALL,
        redaction_profile: 'none',
        can_see_clients: false,
        extra: 1,
      },
      { decision: 'approve', scopes: ALL, redaction_profile: 'all', can_see_clients: false },
      {},
    ])
      expect(
        (await owner().post(`/api/oauth/requests/${rid}/decision`, body)).status,
        JSON.stringify(body),
      ).toBe(422);
    expect(await count('oauth_codes')).toBe(0);
  });
});
