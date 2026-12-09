// MU.6b review (W1): what MU.4's tests do not say. The losing side of a race leaves NOTHING behind; a request held by one account
// cannot be released or decided by another; a token that outlives the account's own MCP switch never works, however it was minted;
// the consent view carries no account line an app could fake. Two real accounts through the real routes.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { pinClock } from '../mcp/fixtures-a.js';
import { callTool, HEADERS, rowsOf } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import {
  type Approve,
  authorize,
  connect,
  decide,
  exchange,
  expectMcpOff,
  grantCode,
  pkce,
  refresh,
  register,
  requestId,
  resetOAuth,
} from './testing.js';

let srv: TestServer;
let a: TestClient;
let b: TestClient & { readonly userId: string };
beforeAll(async () => {
  // the operator's variable is unset: the instance and each account decide for themselves
  srv = await testServer({ SESHATLAS_MCP_ENABLED: '' });
  await srv.client.setup();
  a = srv.client;
  b = await srv.addUser({ name: 'Bea' });
  for (const c of [a, b]) await c.ok(c.put('/api/me/mcp', { enabled: true }));
  await a.ok(a.put('/api/mcp/enabled', { enabled: true }));
}, 60_000);
afterAll(() => srv.close());
beforeEach(() => resetOAuth(srv));
// the bearer gate reads the wall clock while the app runs on the harness clock: pin the Date to it
beforeAll(() => pinClock());
afterAll(() => vi.useRealTimers());

const count = async (sql: string, ...args: unknown[]) =>
  ((await rowsOf<{ n: number }>(srv, sql, ...args))[0] as { n: number }).n;
const APPROVE: Approve = { decision: 'approve', scopes: ['packs:read'] };
const newClient = async (name = 'Test Connector') =>
  ((await (await register(srv.app, { client_name: name })).json()) as { client_id: string })
    .client_id;
const ask = async (clientId: string) =>
  requestId(
    await authorize(srv.app, { client_id: clientId, state: 's', challenge: pkce().challenge }),
  );
const reach = (token: string) =>
  srv.app.request('/mcp', {
    method: 'POST',
    headers: { ...HEADERS, 'mcp-protocol-version': '2025-06-18', authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });

describe('two accounts decide on one pending app at the same moment (T8)', () => {
  it('the loser leaves no grant, no code, no audit line and its request stays open; the winner owns the app, three rounds', async () => {
    for (let round = 0; round < 3; round++) {
      const cid = await newClient(`Race ${round}`);
      const [ra, rb] = [await ask(cid), await ask(cid)];
      await a.ok(a.get(`/api/oauth/requests/${ra}`));
      await b.ok(b.get(`/api/oauth/requests/${rb}`));
      const grants = await count('SELECT count(*) AS n FROM oauth_grants');
      const codes = await count('SELECT count(*) AS n FROM oauth_codes');
      // each side asks for something different, so a mixed-up winner would show in the row
      const [x, y] = await Promise.all([
        decide(a, ra, { ...APPROVE, scopes: ['packs:read'] }),
        decide(b, rb, { ...APPROVE, scopes: ['readings:read'], redaction_profile: 'none' }),
      ]);
      expect([x.status, y.status].sort()).toEqual([200, 409]);
      const [winnerId, loserId, loserReq] =
        x.status === 200 ? [await userOf(a), b.userId, rb] : [b.userId, await userOf(a), ra];
      expect(
        (
          await rowsOf<{ user_id: string; scopes: string }>(
            srv,
            'SELECT user_id, scopes FROM oauth_clients WHERE id = ?',
            cid,
          )
        )[0],
      ).toMatchObject({
        user_id: winnerId,
      });
      expect(await count('SELECT count(*) AS n FROM oauth_grants')).toBe(grants + 1);
      expect(await count('SELECT count(*) AS n FROM oauth_codes')).toBe(codes + 1);
      expect(
        await count(
          'SELECT count(*) AS n FROM oauth_grants WHERE client_id = ? AND user_id = ?',
          cid,
          loserId,
        ),
      ).toBe(0);
      expect(
        await count(
          "SELECT count(*) AS n FROM audit_events WHERE user_id = ? AND target_id = ? AND action LIKE 'oauth.%'",
          loserId,
          cid,
        ),
      ).toBe(0);
      // the loser's request was not consumed by the refused approval: it is still open (and still only that account's)
      expect(
        (
          await rowsOf<{ status: string; user_id: string }>(
            srv,
            'SELECT status, user_id FROM oauth_requests WHERE id = ?',
            loserReq,
          )
        )[0],
      ).toEqual({ status: 'open', user_id: loserId });
    }
  });

  it("a denial by one account does not touch the other account's request or the pending app", async () => {
    const cid = await newClient('Deny race');
    const [ra, rb] = [await ask(cid), await ask(cid)];
    await a.ok(a.get(`/api/oauth/requests/${ra}`));
    await b.ok(b.get(`/api/oauth/requests/${rb}`));
    await b.ok(decide(b, rb, { decision: 'deny' }));
    expect(await rowsOf(srv, 'SELECT status FROM oauth_clients WHERE id = ?', cid)).toEqual([
      { status: 'pending' },
    ]);
    await a.ok(decide(a, ra, APPROVE));
    expect(
      (await rowsOf(srv, 'SELECT status, user_id FROM oauth_clients WHERE id = ?', cid))[0],
    ).toMatchObject({ status: 'approved' });
  });
});

const userOf = async (c: TestClient) =>
  (await c.ok<{ user: { id: string } }>(c.get('/api/session'))).user.id;

describe('a request held by one account', () => {
  it('cannot be released, read or decided by another; the holder still can', async () => {
    const rid = await ask(await newClient());
    await a.ok(a.get(`/api/oauth/requests/${rid}`));
    const foreign = await b.post(`/api/oauth/requests/${rid}/release`);
    expect(foreign.status).toBe(404);
    expect((await b.get(`/api/oauth/requests/${rid}`)).status).toBe(404);
    expect((await decide(b, rid, APPROVE)).status).not.toBe(200);
    // the refused release did not let go of it
    expect(
      (
        await rowsOf<{ user_id: string }>(
          srv,
          'SELECT user_id FROM oauth_requests WHERE id = ?',
          rid,
        )
      )[0]?.user_id,
    ).toBe(await userOf(a));
    expect((await decide(a, rid, APPROVE)).status).toBe(200);
  });

  it('after the holder released it and another account took it, the first holder is turned away like any stranger', async () => {
    const rid = await ask(await newClient());
    await a.ok(a.get(`/api/oauth/requests/${rid}`));
    await a.ok(a.post(`/api/oauth/requests/${rid}/release`));
    await b.ok(b.get(`/api/oauth/requests/${rid}`));
    expect((await a.get(`/api/oauth/requests/${rid}`)).status).toBe(404);
    expect((await decide(a, rid, APPROVE)).status).not.toBe(200);
    expect((await a.post(`/api/oauth/requests/${rid}/release`)).status).toBe(404);
  });
});

describe("a token and the account's own MCP switch", () => {
  it('a token issued before the switch went off is refused, a refresh after it mints a token that is refused too, and both work again when it is back on', async () => {
    const g = await connect(srv, a);
    expect((await reach(g.access_token)).status).toBe(200);
    await a.ok(a.put('/api/me/mcp', { enabled: false }));
    await expectMcpOff(reach(g.access_token));
    // the token endpoint answers on the instance level alone, so a refresh succeeds: what it mints is worth nothing
    const fresh = await refresh(srv.app, g.client_id, g.refresh_token);
    expect(fresh.status).toBe(200);
    const next = ((await fresh.json()) as { access_token: string }).access_token;
    await expectMcpOff(reach(next));
    // B's switch is its own: its apps are unaffected by A's decision
    const gb = await connect(srv, b);
    expect((await reach(gb.access_token)).status).toBe(200);
    await a.ok(a.put('/api/me/mcp', { enabled: true }));
    expect((await reach(next)).status).toBe(200);
    await callTool(srv.app, next, 'list_decks');
  });
});

describe('the consent view is built from the request, never from an account line an app could write (T9)', () => {
  it("holds no key about the signed-in account; an app's name stays one line of plain text", async () => {
    const hostile = 'Signed in as Ada (ada)\n‮Only you can see this‬';
    const rid = await ask(await newClient(hostile));
    const view = await a.ok<Record<string, unknown>>(a.get(`/api/oauth/requests/${rid}`));
    const text = JSON.stringify(view);
    // nothing of the account that is looking: no id, no username, no display name, no role
    for (const k of ['user', 'username', 'account', 'role', 'signed_in_as', 'display_name'])
      expect(view).not.toHaveProperty(k);
    const me = (
      await a.ok<{ user: { id: string; username: string; name: string } }>(a.get('/api/session'))
    ).user;
    expect(text).not.toContain(me.id);
    expect(text).not.toContain(`"${me.username}"`);
    // the app's own text is what an app wrote, cleaned: one line, no bidi control
    expect(view.client_name).toBe('Signed in as Ada (ada) Only you can see this');
    expect(String(view.client_name)).not.toMatch(/[\n\r‪-‮⁦-⁩]/);
    // the account line comes from the session: it names whoever the cookie belongs to
    expect(me.username).toBeTruthy();
  });
});

describe('a replayed authorization code is a security event of the account whose grant it was', () => {
  it("shows on that account's audit page and on nobody else's", async () => {
    const g = await grantCode(srv, b);
    expect((await exchange(srv.app, g)).status).toBe(200);
    expect((await exchange(srv.app, g)).status).toBe(400);
    const seen = async (c: TestClient) =>
      (
        await c.ok<{ items: { action: string }[] }>(
          c.get('/api/audit-events?action=oauth.code_reuse'),
        )
      ).items;
    expect(await seen(b)).toHaveLength(1);
    expect(await seen(a)).toHaveLength(0);
  });
});
