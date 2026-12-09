// sqlite-only: raw SQLite handle (sqliteClient)
// OAuth server, /oauth/token and /oauth/revoke: authorization codes (PKCE, binding, single use, expiry),
// refresh token rotation and reuse detection, revocation, audience binding, token endpoint limits.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sha256Hex } from '../auth/crypto.js';
import { sqliteClient } from '../db/sqlite.js';
import { type TestServer, testServer } from '../test/harness.js';
import { verifyBearer } from './store.js';
import {
  authorize,
  connect,
  dbAll,
  exchange,
  expectErrorPage,
  expectOAuthError,
  grantCode,
  pkce,
  REDIRECT,
  RESOURCE,
  refresh,
  register,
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

const owner = () => srv.client;
type Tokens = { access_token: string; refresh_token: string; scope: string };
const tokens = async (res: Response) => {
  expect(res.status).toBe(200);
  return (await res.json()) as Tokens;
};
const valid = async (access: string) =>
  (await verifyBearer(srv.ctx, access, RESOURCE)) !== undefined;
const count = async (sql: string, ...args: unknown[]) =>
  ((await dbAll<{ n: number }>(srv, sql, ...args))[0] as { n: number }).n;
const actions = async () =>
  (await dbAll<{ action: string }>(srv, 'SELECT action FROM audit_events')).map((r) => r.action);

describe('authorization code: PKCE', () => {
  it('a wrong code_verifier fails with invalid_grant and burns the code', async () => {
    // Attack: a stolen code redeemed without the verifier (authorization code interception).
    const g = await grantCode(srv, owner());
    const other = pkce().verifier;
    await expectOAuthError(exchange(srv.app, g, { code_verifier: other }), 400, 'invalid_grant');
    await expectOAuthError(exchange(srv.app, g), 400, 'invalid_grant'); // the right one is too late now
    expect(await count('SELECT count(*) AS n FROM oauth_tokens')).toBe(0);
  });

  it('the code_challenge sent as the verifier does not work (no plain fallback)', async () => {
    // Attack: PKCE downgrade; whoever saw the authorize URL knows the challenge.
    const g = await grantCode(srv, owner());
    await expectOAuthError(
      exchange(srv.app, g, { code_verifier: g.challenge }),
      400,
      'invalid_grant',
    );
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['too short (42)', 'a'.repeat(42)],
    ['too long (129)', 'a'.repeat(129)],
    ['illegal characters', `${'a'.repeat(42)}!`],
    ['spaces', `${'a'.repeat(21)} ${'a'.repeat(21)}`],
  ])('code_verifier %s -> invalid_grant', async (_what, code_verifier) => {
    // Attack: skipping or weakening the verifier (RFC 7636 section 4.1 grammar).
    const g = await grantCode(srv, owner());
    await expectOAuthError(exchange(srv.app, g, { code_verifier }), 400, 'invalid_grant');
    expect(await count('SELECT count(*) AS n FROM oauth_tokens')).toBe(0);
  });
});

describe('authorization code: single use, lifetime, binding', () => {
  it('a reused code fails and revokes the tokens the first exchange issued', async () => {
    // Attack: authorization code replay; the legitimate client's tokens must die too (RFC 9700 section 4.5).
    const g = await grantCode(srv, owner());
    const first = await tokens(await exchange(srv.app, g));
    expect(await valid(first.access_token)).toBe(true);
    await expectOAuthError(exchange(srv.app, g), 400, 'invalid_grant');
    expect(await verifyBearer(srv.ctx, first.access_token, RESOURCE)).toBeUndefined();
    await expectOAuthError(
      refresh(srv.app, g.client_id, first.refresh_token),
      400,
      'invalid_grant',
    );
    expect(await actions()).toContain('oauth.code_reuse');
  });

  it('a code lives 60 seconds', async () => {
    // Attack: a code that leaked into a log or a history and is tried later.
    const late = await grantCode(srv, owner());
    const ok = await grantCode(srv, owner());
    srv.advance(59_000);
    await tokens(await exchange(srv.app, ok));
    srv.advance(2_000);
    await expectOAuthError(exchange(srv.app, late), 400, 'invalid_grant');
    expect(
      await count('SELECT count(*) AS n FROM oauth_tokens WHERE client_id = ?', late.client_id),
    ).toBe(0);
  });

  it('a code cannot be redeemed by another client', async () => {
    // Attack: a malicious approved app redeeming a code that belongs to another app.
    const a = await grantCode(srv, owner());
    const b = await connect(srv, owner(), { name: 'Other app' });
    await expectOAuthError(
      exchange(srv.app, { ...a, client_id: b.client_id }),
      400,
      'invalid_grant',
    );
    expect(
      await count('SELECT count(*) AS n FROM oauth_tokens WHERE client_id = ?', b.client_id),
    ).toBe(2); // only its own pair
  });

  it.each([
    ['another path', 'http://localhost:7777/other'],
    ['a trailing slash', 'http://localhost:7777/callback/'],
    ['another port', 'http://localhost:7778/callback'],
    ['another host', 'https://evil.example/cb'],
    ['an empty value', ''],
  ])('redirect_uri with %s at token time -> invalid_grant', async (_what, redirect_uri) => {
    // Attack: a code redeemed for a callback other than the one in the authorization request.
    const g = await grantCode(srv, owner());
    await expectOAuthError(exchange(srv.app, g, { redirect_uri }), 400, 'invalid_grant');
    await expectOAuthError(exchange(srv.app, g), 400, 'invalid_grant'); // burned
  });

  it('a client with several callbacks must send redirect_uri', async () => {
    // Attack: leaving redirect_uri out so the server cannot tell which callback the code was bound to.
    const g = await grantCode(srv, owner(), {
      reg: { redirect_uris: [REDIRECT, 'http://localhost:7778/callback'] },
    });
    await expectOAuthError(
      exchange(srv.app, g, { redirect_uri: undefined }),
      400,
      'invalid_request',
    );
  });

  it.each([
    'http://localhost/other',
    'http://evil.example/mcp',
    'http://localhost/mcp?x=1',
    'http://localhost:8080/mcp',
  ])('resource %s at token time -> invalid_target', async (resource) => {
    // Attack: asking for a token for another audience when redeeming the code.
    const g = await grantCode(srv, owner());
    await expectOAuthError(exchange(srv.app, g, { resource }), 400, 'invalid_target');
    expect(await count('SELECT count(*) AS n FROM oauth_tokens')).toBe(0);
  });

  it('accepts the canonical resource, with a trailing slash, or none', async () => {
    for (const resource of [`${RESOURCE}/`, undefined]) {
      const g = await grantCode(srv, owner());
      const t = await tokens(await exchange(srv.app, g, { resource }));
      expect(await valid(t.access_token)).toBe(true);
    }
  });

  it('a client that was never approved gets no tokens, whatever code it presents', async () => {
    // Attack: a registered but unapproved client with a forged code, or with a real code of another app.
    const pending = ((await (await register(srv.app)).json()) as { client_id: string }).client_id;
    const real = await grantCode(srv, owner());
    for (const code of ['slc_forged-forged-forged-forged-forged-forged-12', real.code])
      await expectOAuthError(
        exchange(srv.app, { ...real, client_id: pending, code }),
        401,
        'invalid_client',
      );
    await expectOAuthError(refresh(srv.app, pending, 'slr_forged'), 401, 'invalid_client');
    expect(await count('SELECT count(*) AS n FROM oauth_tokens WHERE client_id = ?', pending)).toBe(
      0,
    );
    // The real code still works for its own client.
    await tokens(await exchange(srv.app, real));
  });

  it('an unknown client is 401 invalid_client, with a Basic challenge when Basic was tried', async () => {
    const plain = await expectOAuthError(
      token(srv.app, { grant_type: 'authorization_code', client_id: 'mcp_nope', code: 'slc_x' }),
      401,
      'invalid_client',
    );
    expect(plain.error).toBe('invalid_client');
    const res = await token(
      srv.app,
      { grant_type: 'authorization_code', code: 'slc_x' },
      { authorization: `Basic ${Buffer.from('mcp_nope:secret').toString('base64')}` },
    );
    await expectOAuthError(res, 401, 'invalid_client');
    expect(res.headers.get('www-authenticate')).toMatch(/^Basic /);
  });
});

describe('refresh tokens', () => {
  it('rotates: each refresh returns a new pair', async () => {
    const g = await connect(srv, owner());
    const t1 = await tokens(await refresh(srv.app, g.client_id, g.refresh_token));
    const t2 = await tokens(await refresh(srv.app, g.client_id, t1.refresh_token));
    expect(new Set([g.refresh_token, t1.refresh_token, t2.refresh_token]).size).toBe(3);
    expect(await valid(t2.access_token)).toBe(true);
  });

  it('a replayed rotated token fails and revokes the whole grant', async () => {
    // Attack: a stolen refresh token used after the real client already rotated it (RFC 9700 section 4.14).
    const g = await connect(srv, owner());
    const t1 = await tokens(await refresh(srv.app, g.client_id, g.refresh_token));
    expect(await valid(t1.access_token)).toBe(true);
    await expectOAuthError(refresh(srv.app, g.client_id, g.refresh_token), 400, 'invalid_grant');
    // The newest pair is dead too, and so is the very first access token.
    expect(await verifyBearer(srv.ctx, t1.access_token, RESOURCE)).toBeUndefined();
    expect(await verifyBearer(srv.ctx, g.access_token, RESOURCE)).toBeUndefined();
    await expectOAuthError(refresh(srv.app, g.client_id, t1.refresh_token), 400, 'invalid_grant');
    expect(await actions()).toContain('oauth.refresh_reuse');
  });

  it('a refresh token of another client is refused', async () => {
    // Attack: an approved app presenting a refresh token it stole from another app.
    const a = await connect(srv, owner(), { name: 'A' });
    const b = await connect(srv, owner(), { name: 'B' });
    await expectOAuthError(refresh(srv.app, b.client_id, a.refresh_token), 400, 'invalid_grant');
    await tokens(await refresh(srv.app, a.client_id, a.refresh_token)); // A is unharmed
  });

  it('cannot widen the scope', async () => {
    // Attack: scope escalation through the scope parameter of a refresh request.
    const g = await connect(srv, owner(), {
      approve: {
        decision: 'approve',
        scopes: ['packs:read', 'readings:read'],
        redaction_profile: 'pseudonymize',
        can_see_clients: false,
      },
    });
    expect(g.scope).toBe('packs:read readings:read');
    for (const scope of [
      'packs:read readings:read stats:read',
      'interpretations:write',
      'entities:read_sensitive',
      'readings:write',
      'admin',
      'packs:read admin',
      '',
    ])
      await expectOAuthError(
        refresh(srv.app, g.client_id, g.refresh_token, { scope }),
        400,
        'invalid_scope',
      );
    // The failed attempts did not consume the token (and did not burn the grant).
    const narrow = await tokens(
      await refresh(srv.app, g.client_id, g.refresh_token, { scope: 'packs:read' }),
    );
    expect(narrow.scope).toBe('packs:read');
    expect((await verifyBearer(srv.ctx, narrow.access_token, RESOURCE))?.scopes).toEqual([
      'packs:read',
    ]);
    // Narrowing sticks: the new refresh token cannot get back the scope that was dropped.
    await expectOAuthError(
      refresh(srv.app, g.client_id, narrow.refresh_token, { scope: 'packs:read readings:read' }),
      400,
      'invalid_scope',
    );
    const again = await tokens(await refresh(srv.app, g.client_id, narrow.refresh_token));
    expect(again.scope).toBe('packs:read');
    expect((await verifyBearer(srv.ctx, again.access_token, RESOURCE))?.scopes).toEqual([
      'packs:read',
    ]);
  });

  it('a refresh with resource of another audience is invalid_target', async () => {
    // Attack: moving a grant to another audience when refreshing.
    const g = await connect(srv, owner());
    for (const resource of ['http://localhost/other', 'http://evil.example/mcp'])
      await expectOAuthError(
        refresh(srv.app, g.client_id, g.refresh_token, { resource }),
        400,
        'invalid_target',
      );
    await tokens(await refresh(srv.app, g.client_id, g.refresh_token, { resource: RESOURCE }));
  });

  it('token types are not interchangeable', async () => {
    // Attack: presenting an access token as a refresh token, or a refresh token as a bearer.
    const g = await connect(srv, owner());
    await expectOAuthError(refresh(srv.app, g.client_id, g.access_token), 400, 'invalid_grant');
    expect(await verifyBearer(srv.ctx, g.refresh_token, RESOURCE)).toBeUndefined();
    expect(await valid(g.access_token)).toBe(true); // the failed attempt revoked nothing
    await expectOAuthError(refresh(srv.app, g.client_id, 'slr_made-up'), 400, 'invalid_grant');
  });
});

describe('audience binding', () => {
  it('verifyBearer rejects tokens issued for another resource, or for none', async () => {
    // Attack: a token minted for another server (or without an audience) replayed against /mcp.
    const g = await connect(srv, owner());
    const base = (
      await dbAll<{ grant_id: string; user_id: string }>(
        srv,
        'SELECT grant_id, user_id FROM oauth_tokens WHERE client_id = ? AND kind = ?',
        g.client_id,
        'access',
      )
    )[0];
    expect(base).toBeDefined();
    const now = srv.ctx.clock();
    let n = 0;
    const insert = (
      resource: string | null,
      over: { kind?: string; expires?: number; revoked?: number | null } = {},
    ) => {
      const t = `sla_forged-${n++}`;
      sqliteClient(srv.ctx.db)
        .prepare(
          'INSERT INTO oauth_tokens (token_hash, kind, grant_id, client_id, user_id, scopes, resource, created_ms, expires_ms, used_ms, revoked_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)',
        )
        .run(
          sha256Hex(t),
          over.kind ?? 'access',
          base?.grant_id,
          g.client_id,
          base?.user_id,
          JSON.stringify(['packs:read']),
          resource,
          now,
          over.expires ?? now + 3_600_000,
          over.revoked ?? null,
        );
      return t;
    };
    // Control: the same row with the right resource is accepted (the helper builds valid rows).
    expect((await verifyBearer(srv.ctx, insert(RESOURCE), RESOURCE))?.scopes).toEqual([
      'packs:read',
    ]);
    expect(await verifyBearer(srv.ctx, insert(`${RESOURCE}/`), RESOURCE)).toBeDefined();
    for (const resource of [
      'http://localhost/other',
      'http://evil.example/mcp',
      'http://localhost:8080/mcp',
      'https://localhost/mcp',
      'http://localhost/mcp/extra',
      '',
      null,
    ])
      expect(
        await verifyBearer(srv.ctx, insert(resource), RESOURCE),
        String(resource),
      ).toBeUndefined();
    // The server also asks for its own audience: a good token is no good for another one, or for none.
    const good = insert(RESOURCE);
    expect(await verifyBearer(srv.ctx, good, 'http://evil.example/mcp')).toBeUndefined();
    expect(await verifyBearer(srv.ctx, good, 'http://localhost/other')).toBeUndefined();
    expect(await verifyBearer(srv.ctx, good, null)).toBeUndefined();
    // Other ways a row is not a live access token.
    expect(
      await verifyBearer(srv.ctx, insert(RESOURCE, { kind: 'refresh' }), RESOURCE),
    ).toBeUndefined();
    expect(
      await verifyBearer(srv.ctx, insert(RESOURCE, { expires: now }), RESOURCE),
    ).toBeUndefined();
    expect(
      await verifyBearer(srv.ctx, insert(RESOURCE, { revoked: now }), RESOURCE),
    ).toBeUndefined();
    expect(await verifyBearer(srv.ctx, `sla_${'a'.repeat(300)}`, RESOURCE)).toBeUndefined();
    expect(await verifyBearer(srv.ctx, '', RESOURCE)).toBeUndefined();
  });
});

describe('revoking a client, deleting a client', () => {
  it('the owner revoking an app kills its access, refresh and unredeemed codes at once', async () => {
    // Attack: a compromised app keeps working after the owner revoked it.
    const g = await connect(srv, owner());
    const waiting = await grantCode(srv, owner(), { client_id: g.client_id });
    expect(await valid(g.access_token)).toBe(true);
    const app = await owner().ok<{ status: string; active_tokens: number }>(
      owner().post(`/api/connected-apps/${g.client_id}/revoke`),
    );
    expect(app).toMatchObject({ status: 'revoked', active_tokens: 0 });
    expect(await verifyBearer(srv.ctx, g.access_token, RESOURCE)).toBeUndefined();
    await expectOAuthError(refresh(srv.app, g.client_id, g.refresh_token), 401, 'invalid_client');
    await expectOAuthError(exchange(srv.app, waiting), 401, 'invalid_client');
    await expectErrorPage(
      authorize(srv.app, {
        client_id: g.client_id,
        redirect_uri: REDIRECT,
        challenge: pkce().challenge,
      }),
      400,
    );
    expect(
      await owner().ok<{ status: string }[]>(owner().get('/api/connected-apps')),
    ).toMatchObject([{ status: 'revoked' }]);
  });

  it('revoking one client leaves another one alone', async () => {
    const a = await connect(srv, owner(), { name: 'A' });
    const b = await connect(srv, owner(), { name: 'B' });
    await owner().ok(owner().post(`/api/connected-apps/${a.client_id}/revoke`));
    expect(await valid(a.access_token)).toBe(false);
    expect(await valid(b.access_token)).toBe(true);
  });

  it('deleting an app makes its client_id unknown (401 invalid_client) and removes its tokens', async () => {
    // Attack: a deleted app's tokens or client id still accepted.
    const g = await connect(srv, owner());
    await owner().ok(owner().delete(`/api/connected-apps/${g.client_id}`));
    expect(await verifyBearer(srv.ctx, g.access_token, RESOURCE)).toBeUndefined();
    await expectOAuthError(refresh(srv.app, g.client_id, g.refresh_token), 401, 'invalid_client');
    await expectOAuthError(exchange(srv.app, g), 401, 'invalid_client');
    for (const t of ['oauth_tokens', 'oauth_grants', 'oauth_codes', 'oauth_requests'])
      expect(await count(`SELECT count(*) AS n FROM ${t}`), t).toBe(0);
  });

  it('a personal access token client cannot use the OAuth endpoints', async () => {
    // Attack: the client id of a local stdio token used to mint OAuth tokens or to revoke things.
    const local = await owner().ok<{ app: { id: string }; token: string }>(
      owner().post('/api/connected-apps/local-tokens', {}),
    );
    await expectOAuthError(refresh(srv.app, local.app.id, 'slr_x'), 401, 'invalid_client');
    await expectOAuthError(
      token(srv.app, { grant_type: 'authorization_code', client_id: local.app.id, code: 'slc_x' }),
      401,
      'invalid_client',
    );
    await expectOAuthError(
      token(srv.app, { client_id: local.app.id, token: local.token }),
      401,
      'invalid_client',
    );
    expect(
      await count('SELECT count(*) AS n FROM oauth_tokens WHERE client_id = ?', local.app.id),
    ).toBe(1);
  });
});

describe('/oauth/revoke (RFC 7009)', () => {
  const revoke = (form: Record<string, string>) =>
    srv.app.request('/oauth/revoke', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form).toString(),
    });

  it('revoking an access token kills only that token', async () => {
    const g = await connect(srv, owner());
    const res = await revoke({ client_id: g.client_id, token: g.access_token });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await verifyBearer(srv.ctx, g.access_token, RESOURCE)).toBeUndefined();
    await tokens(await refresh(srv.app, g.client_id, g.refresh_token));
  });

  it('revoking a refresh token kills the whole grant', async () => {
    const g = await connect(srv, owner());
    expect((await revoke({ client_id: g.client_id, token: g.refresh_token })).status).toBe(200);
    expect(await verifyBearer(srv.ctx, g.access_token, RESOURCE)).toBeUndefined();
    await expectOAuthError(refresh(srv.app, g.client_id, g.refresh_token), 400, 'invalid_grant');
  });

  it("another client cannot revoke a client's token, and unknown tokens are a quiet 200", async () => {
    // Attack: a malicious approved app disabling (or probing for) another app's tokens.
    const a = await connect(srv, owner(), { name: 'A' });
    const b = await connect(srv, owner(), { name: 'B' });
    expect((await revoke({ client_id: b.client_id, token: a.access_token })).status).toBe(200);
    expect((await revoke({ client_id: b.client_id, token: a.refresh_token })).status).toBe(200);
    expect(await valid(a.access_token)).toBe(true);
    await tokens(await refresh(srv.app, a.client_id, a.refresh_token));
    expect((await revoke({ client_id: b.client_id, token: 'slr_unknown' })).status).toBe(200);
  });

  it('needs client authentication and a token', async () => {
    const g = await connect(srv, owner());
    await expectOAuthError(
      revoke({ client_id: 'mcp_nope', token: g.access_token }),
      401,
      'invalid_client',
    );
    await expectOAuthError(revoke({ client_id: g.client_id }), 400, 'invalid_request');
    await expectOAuthError(
      revoke({ client_id: g.client_id, token: 'a'.repeat(257) }),
      400,
      'invalid_request',
    );
    expect(await valid(g.access_token)).toBe(true);
  });
});

describe('token endpoint throttle', () => {
  it('answers 429 with Retry-After after 120 requests a minute from one address', async () => {
    // Attack: guessing codes or refresh tokens (or client secrets) at full speed.
    for (let i = 0; i < 120; i++)
      await expectOAuthError(
        token(srv.app, {
          grant_type: 'authorization_code',
          client_id: 'mcp_nope',
          code: `slc_${i}`,
        }),
        401,
        'invalid_client',
      );
    const res = await token(srv.app, {
      grant_type: 'authorization_code',
      client_id: 'mcp_nope',
      code: 'slc_x',
    });
    await expectOAuthError(res, 429, 'temporarily_unavailable');
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
    // The authorize endpoint shares the bucket.
    await expectErrorPage(
      authorize(srv.app, { client_id: 'mcp_nope', challenge: pkce().challenge }),
      429,
    );
    srv.advance(60_001);
    await expectOAuthError(
      token(srv.app, { grant_type: 'authorization_code', client_id: 'mcp_nope', code: 'slc_x' }),
      401,
      'invalid_client',
    );
  });
});

it('the audit trail records registration, approval and issue without secrets', async () => {
  // Attack: tokens, codes or verifiers copied into the audit log (readable in the UI and exports).
  const g = await connect(srv, owner());
  const rows = await dbAll<{ action: string; actor: string; details: string }>(
    srv,
    'SELECT action, actor, details FROM audit_events',
  );
  const acts = rows.map((r) => r.action);
  expect(acts).toEqual(
    expect.arrayContaining([
      'oauth.client_registered',
      'oauth.client_approved',
      'oauth.token_issued',
    ]),
  );
  const blob = JSON.stringify(rows);
  for (const secret of [g.access_token, g.refresh_token, g.code, g.verifier])
    expect(blob).not.toContain(secret);
});
