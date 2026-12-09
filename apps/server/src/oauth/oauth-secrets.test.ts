// OAuth server, secrets: confidential client authentication, hash-only storage, and logs that carry
// no code, token, secret, verifier or client name.
import { Writable } from 'node:stream';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sha256Hex } from '../auth/crypto.js';
import { createLogger } from '../log.js';
import { type TestServer, testServer } from '../test/harness.js';
import { verifyBearer } from './store.js';
import {
  authorize,
  connect,
  dbAll,
  decide,
  exchange,
  expectOAuthError,
  grantCode,
  pkce,
  REDIRECT,
  RESOURCE,
  refresh,
  register,
  requestId,
  resetOAuth,
  tablesHolding,
  token,
} from './testing.js';

const lines: string[] = [];
let srv: TestServer;
beforeAll(async () => {
  const sink = new Writable({
    write(chunk, _enc, done) {
      lines.push(String(chunk));
      done();
    },
  });
  srv = await testServer({}, { log: createLogger('trace', sink) });
  await srv.client.setup();
}, 60_000);
afterAll(() => srv.close());
beforeEach(() => resetOAuth(srv));

const owner = () => srv.client;
type Registered = { client_id: string; client_secret?: string; token_endpoint_auth_method: string };
const registerWith = async (method: string): Promise<Registered> => {
  const res = await register(srv.app, { token_endpoint_auth_method: method });
  expect(res.status).toBe(201);
  expect(res.headers.get('cache-control')).toBe('no-store');
  return (await res.json()) as Registered;
};
const basic = (id: string, secret: string) => ({
  authorization: `Basic ${Buffer.from(`${encodeURIComponent(id)}:${encodeURIComponent(secret)}`).toString('base64')}`,
});
/** The code exchange for a confidential client; the form carries no client_id when Basic does. */
const redeem = (
  g: Awaited<ReturnType<typeof grantCode>>,
  over: Record<string, string | undefined>,
  headers: Record<string, string> = {},
) => exchange(srv.app, g, over, headers);

describe('confidential clients', () => {
  it('registration returns the secret once, for client_secret_basic and client_secret_post', async () => {
    for (const method of ['client_secret_basic', 'client_secret_post']) {
      const c = await registerWith(method);
      expect(c.token_endpoint_auth_method).toBe(method);
      expect(c.client_secret).toMatch(/^sls_[A-Za-z0-9_-]{43}$/);
      expect(
        (
          (await (
            await register(srv.app, { token_endpoint_auth_method: method })
          ).json()) as Registered
        ).client_secret,
      ).not.toBe(c.client_secret);
      // No other endpoint shows it again.
      // The consent page of the app is the only place an unapproved one is shown (MU.4); approve it so the list shows it too.
      const rid = requestId(
        await authorize(srv.app, { client_id: c.client_id, challenge: pkce().challenge }),
      );
      const asked = await owner().ok(owner().get(`/api/oauth/requests/${rid}`));
      await owner().ok(decide(owner(), rid));
      const seen = JSON.stringify([
        asked,
        await owner().ok(owner().get('/api/connected-apps')),
        await owner().ok(owner().get(`/api/connected-apps/${c.client_id}`)),
      ]);
      expect(seen).not.toContain(c.client_secret);
      expect(seen).toContain('"confidential":true');
    }
    const open = await registerWith('none');
    expect(open.client_secret).toBeUndefined();
  });

  it('client_secret_basic: the right secret works, a wrong one is 401 with a Basic challenge and burns nothing', async () => {
    // Attack: guessing or stealing a client secret to use a stolen code.
    const c = await registerWith('client_secret_basic');
    const secret = c.client_secret as string;
    const g = await grantCode(srv, owner(), { client_id: c.client_id });
    const bad = await redeem(g, { client_id: undefined }, basic(c.client_id, `${secret}x`));
    await expectOAuthError(bad, 401, 'invalid_client');
    expect(bad.headers.get('www-authenticate')).toMatch(/^Basic /);
    for (const wrong of ['', 'sls_nope', secret.toUpperCase()])
      await expectOAuthError(
        redeem(g, { client_id: undefined }, basic(c.client_id, wrong)),
        401,
        'invalid_client',
      );
    // The failed attempts did not use up the code.
    const ok = await redeem(g, { client_id: undefined }, basic(c.client_id, secret));
    expect(ok.status).toBe(200);
    expect(
      (
        await verifyBearer(
          srv.ctx,
          ((await ok.json()) as { access_token: string }).access_token,
          RESOURCE,
        )
      )?.clientId,
    ).toBe(c.client_id);
  });

  it('client_secret_post: the right secret works, a wrong or missing one is 401', async () => {
    const c = await registerWith('client_secret_post');
    const secret = c.client_secret as string;
    const g = await grantCode(srv, owner(), { client_id: c.client_id });
    await expectOAuthError(redeem(g, { client_secret: 'sls_wrong' }), 401, 'invalid_client');
    await expectOAuthError(redeem(g, { client_secret: '' }), 401, 'invalid_client');
    await expectOAuthError(redeem(g, {}), 401, 'invalid_client');
    expect((await redeem(g, { client_secret: secret })).status).toBe(200);
  });

  it("another client's secret does not work", async () => {
    const a = await registerWith('client_secret_basic');
    const b = await registerWith('client_secret_basic');
    const g = await grantCode(srv, owner(), { client_id: a.client_id });
    await expectOAuthError(
      redeem(g, { client_id: undefined }, basic(a.client_id, b.client_secret as string)),
      401,
      'invalid_client',
    );
  });

  it('a client must use the method it registered', async () => {
    // Attack: authentication method confusion (a post-style secret sent as Basic, and the reverse).
    const viaBasic = await registerWith('client_secret_basic');
    const viaPost = await registerWith('client_secret_post');
    const g1 = await grantCode(srv, owner(), { client_id: viaBasic.client_id });
    const g2 = await grantCode(srv, owner(), { client_id: viaPost.client_id });
    await expectOAuthError(
      redeem(g1, { client_secret: viaBasic.client_secret }),
      401,
      'invalid_client',
    );
    await expectOAuthError(
      redeem(
        g2,
        { client_id: undefined },
        basic(viaPost.client_id, viaPost.client_secret as string),
      ),
      401,
      'invalid_client',
    );
  });

  it('refuses two authentication methods at once, and a client_id that disagrees with Basic', async () => {
    const c = await registerWith('client_secret_basic');
    const g = await grantCode(srv, owner(), { client_id: c.client_id });
    const h = basic(c.client_id, c.client_secret as string);
    await expectOAuthError(
      redeem(g, { client_secret: c.client_secret }, h),
      400,
      'invalid_request',
    );
    await expectOAuthError(redeem(g, { client_id: 'mcp_other' }, h), 400, 'invalid_request');
  });

  it.each([
    ['not Basic', 'Bearer abc'],
    ['no payload', 'Basic'],
    ['not base64', 'Basic !!!'],
    ['no colon', `Basic ${Buffer.from('mcp_x').toString('base64')}`],
    ['several colons', `Basic ${Buffer.from('mcp_x:a:b').toString('base64')}`],
    ['bad percent-encoding', `Basic ${Buffer.from('mcp_x:%E0%A4%A').toString('base64')}`],
  ])('malformed Authorization (%s) -> 401 invalid_client', async (_what, authorization) => {
    const res = await token(
      srv.app,
      { grant_type: 'refresh_token', refresh_token: 'slr_x' },
      { authorization },
    );
    await expectOAuthError(res, 401, 'invalid_client');
    expect(res.headers.get('www-authenticate')).toMatch(/^Basic /);
  });

  it('a public client that sends a secret is refused', async () => {
    // Attack: a "none" client pretending to be confidential.
    const g = await connect(srv, owner());
    await expectOAuthError(
      refresh(srv.app, g.client_id, g.refresh_token, { client_secret: 'sls_x' }),
      401,
      'invalid_client',
    );
    await expectOAuthError(
      refresh(
        srv.app,
        g.client_id,
        g.refresh_token,
        { client_id: undefined },
        basic(g.client_id, 'sls_x'),
      ),
      401,
      'invalid_client',
    );
    expect((await refresh(srv.app, g.client_id, g.refresh_token)).status).toBe(200);
  });

  it('refresh and revoke need the secret too, and a failed attempt rotates nothing', async () => {
    const c = await registerWith('client_secret_basic');
    const secret = c.client_secret as string;
    const g = await grantCode(srv, owner(), { client_id: c.client_id });
    const first = (await (
      await redeem(g, { client_id: undefined }, basic(c.client_id, secret))
    ).json()) as { access_token: string; refresh_token: string };
    await expectOAuthError(
      refresh(
        srv.app,
        c.client_id,
        first.refresh_token,
        { client_id: undefined },
        basic(c.client_id, 'sls_wrong'),
      ),
      401,
      'invalid_client',
    );
    await expectOAuthError(
      refresh(srv.app, c.client_id, first.refresh_token),
      401,
      'invalid_client',
    );
    const bad = await srv.app.request('/oauth/revoke', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        ...basic(c.client_id, 'sls_wrong'),
      },
      body: `token=${first.refresh_token}`,
    });
    await expectOAuthError(bad, 401, 'invalid_client');
    expect(await verifyBearer(srv.ctx, first.access_token, RESOURCE)).toBeDefined();
    expect(
      (
        await refresh(
          srv.app,
          c.client_id,
          first.refresh_token,
          { client_id: undefined },
          basic(c.client_id, secret),
        )
      ).status,
    ).toBe(200);
  });
});

describe('stored values', () => {
  it('keeps only SHA-256 hashes of secrets, codes and tokens, in every table', async () => {
    // Attack: a database copy (backup, stolen file) that hands out working tokens, codes or secrets.
    const c = await registerWith('client_secret_post');
    const secret = c.client_secret as string;
    const g = await grantCode(srv, owner(), { client_id: c.client_id });
    const ok = await redeem(g, { client_secret: secret });
    const t = (await ok.json()) as { access_token: string; refresh_token: string };

    const row = (
      await dbAll<{ secret_hash: string }>(
        srv,
        'SELECT secret_hash FROM oauth_clients WHERE id = ?',
        c.client_id,
      )
    )[0];
    expect(row?.secret_hash).toBe(sha256Hex(secret));
    expect(
      (await dbAll<{ code_hash: string }>(srv, 'SELECT code_hash FROM oauth_codes'))[0]?.code_hash,
    ).toBe(sha256Hex(g.code));
    expect(
      (
        await dbAll<{ token_hash: string; kind: string }>(
          srv,
          'SELECT token_hash, kind FROM oauth_tokens ORDER BY kind',
        )
      )
        .map((r) => r.token_hash)
        .sort(),
    ).toEqual([sha256Hex(t.access_token), sha256Hex(t.refresh_token)].sort());
    for (const [what, plain] of [
      ['client secret', secret],
      ['code', g.code],
      ['access token', t.access_token],
      ['refresh token', t.refresh_token],
      ['code verifier', g.verifier],
    ] as const)
      expect(await tablesHolding(srv, plain), what).toEqual([]);
    // The prefixes carry no secret part either.
    for (const plain of [secret, g.code, t.access_token, t.refresh_token])
      expect(await tablesHolding(srv, plain.slice(4, 24)), plain.slice(0, 4)).toEqual([]);
  });
});

describe('logs', () => {
  it('carry no code, token, secret, verifier or client name after a whole flow with failures', async () => {
    // Attack: credentials or personal text leaking into the log (rotated, shipped, read by more people).
    const marker = 'Zq9LogProbeApp';
    const first = lines.length;
    const reg = (await (
      await register(srv.app, {
        client_name: marker,
        token_endpoint_auth_method: 'client_secret_post',
      })
    ).json()) as { client_id: string; client_secret: string };
    const secret = reg.client_secret;
    const secrets: string[] = [secret, marker];

    // Failures: a bad callback, a bad resource, a wrong verifier, a replayed code, unknown clients.
    await authorize(srv.app, {
      client_id: reg.client_id,
      redirect_uri: 'https://evil.example/cb',
      challenge: pkce().challenge,
    });
    await authorize(srv.app, {
      client_id: reg.client_id,
      redirect_uri: REDIRECT,
      challenge: pkce().challenge,
      resource: 'http://evil.example/mcp',
    });
    await register(srv.app, {
      client_name: `${marker}-bad`,
      redirect_uris: ['https://evil.example/cb'],
    });
    const forged = 'slc_forged-code-for-the-log-test-0123456789ab';
    secrets.push(forged);
    await token(srv.app, {
      grant_type: 'authorization_code',
      client_id: 'mcp_nope',
      code: forged,
      code_verifier: 'v'.repeat(50),
    });

    const g = await grantCode(srv, owner(), { client_id: reg.client_id });
    const wrong = pkce().verifier;
    secrets.push(g.code, g.verifier, wrong);
    await redeem(g, { client_secret: secret, code_verifier: wrong });
    const good = await grantCode(srv, owner(), { client_id: reg.client_id });
    secrets.push(good.code, good.verifier);
    const t = (await (await redeem(good, { client_secret: secret })).json()) as {
      access_token: string;
      refresh_token: string;
    };
    secrets.push(t.access_token, t.refresh_token);
    await redeem(good, { client_secret: secret }); // replay: revokes the grant
    const r = await refresh(srv.app, reg.client_id, t.refresh_token, { client_secret: secret });
    expect(r.status).toBe(400);
    await requestId(
      await authorize(srv.app, {
        client_id: reg.client_id,
        redirect_uri: REDIRECT,
        challenge: pkce().challenge,
      }),
    );
    const basicAuth = basic(reg.client_id, 'sls_wrong-secret-for-the-log-test');
    secrets.push(basicAuth.authorization.slice(6), 'sls_wrong-secret-for-the-log-test');
    await token(
      srv.app,
      { grant_type: 'refresh_token', refresh_token: t.refresh_token },
      basicAuth,
    );
    await srv.app.request('/oauth/revoke', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `client_id=${reg.client_id}&client_secret=${secret}&token=${t.refresh_token}`,
    });
    await owner().get('/api/connected-apps');
    await owner().post(`/api/connected-apps/${reg.client_id}/revoke`);

    const log = lines.slice(first).join('\n');
    expect(lines.length - first).toBeGreaterThan(10); // the logger saw the requests
    expect(log).toContain('/oauth/token');
    for (const s of secrets) expect(log, s.slice(0, 12)).not.toContain(s);
    expect(log).not.toContain('evil.example');
  });
});
