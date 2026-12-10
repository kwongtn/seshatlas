// The input rule (ADR-0156) at the OAuth boundary: a NUL in a query or form field is dropped before anything reads it,
// and the four credentials (client_secret, code, code_verifier, refresh_token / token) are the exception: they are
// compared as sent, so a NUL can never turn a wrong secret into a right one. A form or a query string cannot carry an
// unpaired surrogate (the URL decoder already answers it with U+FFFD), so NUL is the whole case here. Portable: it runs
// on SQLite and on PostgreSQL, where a NUL in a text column is an error.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';
import {
  authorize,
  dbAll,
  decide,
  exchange,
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
beforeAll(async () => {
  srv = await testServer();
  await srv.client.setup();
}, 60_000);
afterAll(() => srv.close());
beforeEach(() => resetOAuth(srv));

const owner = () => srv.client;
const NUL = '\u0000';
type Registered = { client_id: string; client_secret: string };
const confidential = async (method: 'client_secret_post' | 'client_secret_basic') =>
  (await (await register(srv.app, { token_endpoint_auth_method: method })).json()) as Registered;
const basic = (user: string, pass: string) => ({
  authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`,
});

describe('a NUL in a query or form field is dropped', () => {
  it('state is stored without it, and comes back to the app without it', async () => {
    const reg = (await (await register(srv.app)).json()) as Registered;
    const { challenge } = pkce();
    const res = await authorize(srv.app, {
      client_id: reg.client_id,
      redirect_uri: REDIRECT,
      state: `s${NUL}t`,
      challenge,
    });
    const id = requestId(res);
    const rows = await dbAll<{ state: string }>(
      srv,
      'SELECT state FROM oauth_requests WHERE id = ?',
      id,
    );
    expect(rows.map((r) => r.state)).toEqual(['st']);
    const decision = await owner().ok<{ redirect_to: string }>(decide(owner(), id));
    expect(new URL(decision.redirect_to).searchParams.get('state')).toBe('st');
  });

  it('a client_id with a NUL is the client without it, not an error', async () => {
    const g = await grantCode(srv, owner());
    const res = await exchange(srv.app, g, { client_id: `${g.client_id}${NUL}` });
    expect(res.status, await res.clone().text()).toBe(200);
  });

  it('the user of a Basic header is an id: a NUL in it is dropped', async () => {
    const reg = await confidential('client_secret_basic');
    const g = await grantCode(srv, owner(), { client_id: reg.client_id });
    const res = await exchange(
      srv.app,
      g,
      { client_id: undefined },
      basic(`${reg.client_id}%00`, reg.client_secret),
    );
    expect(res.status, await res.clone().text()).toBe(200);
  });
});

describe('a credential is compared as sent: a NUL never makes a wrong one right', () => {
  it('client_secret with a NUL on the end does not authenticate, the secret itself does', async () => {
    const reg = await confidential('client_secret_post');
    const g = await grantCode(srv, owner(), { client_id: reg.client_id });
    await expectOAuthError(
      exchange(srv.app, g, { client_secret: `${reg.client_secret}${NUL}` }),
      401,
      'invalid_client',
    );
    const res = await exchange(srv.app, g, { client_secret: reg.client_secret });
    expect(res.status, await res.clone().text()).toBe(200);
  });

  it('the password of a Basic header is a secret too', async () => {
    const reg = await confidential('client_secret_basic');
    const g = await grantCode(srv, owner(), { client_id: reg.client_id });
    const bad = exchange(
      srv.app,
      g,
      { client_id: undefined },
      basic(reg.client_id, `${reg.client_secret}%00`),
    );
    await expectOAuthError(bad, 401, 'invalid_client');
  });

  it('a code with a NUL on the end is not the code, and the code still works afterwards', async () => {
    const g = await grantCode(srv, owner());
    await expectOAuthError(exchange(srv.app, g, { code: `${g.code}${NUL}` }), 400, 'invalid_grant');
    const res = await exchange(srv.app, g);
    expect(res.status, await res.clone().text()).toBe(200);
  });

  it('a code_verifier with a NUL on the end is not the verifier', async () => {
    const g = await grantCode(srv, owner());
    await expectOAuthError(
      exchange(srv.app, g, { code_verifier: `${g.verifier}${NUL}` }),
      400,
      'invalid_grant',
    );
  });

  it('a refresh_token with a NUL on the end is not the token', async () => {
    const g = await grantCode(srv, owner());
    const granted = (await (await exchange(srv.app, g)).json()) as { refresh_token: string };
    const res = await token(srv.app, {
      grant_type: 'refresh_token',
      client_id: g.client_id,
      refresh_token: `${granted.refresh_token}${NUL}`,
    });
    await expectOAuthError(res, 400, 'invalid_grant');
  });
});
