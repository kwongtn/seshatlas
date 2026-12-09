// OAuth and connected apps bound to ONE account (MU.4, T8 and T9, docs/handoffs/mu-contracts.md 3.11): a consent request belongs to
// the first account that opens it, an app belongs to the account that first approves it, and no other account can read, decide,
// list, change or re-authorise either. Every test uses a second account (`addUser()`); each fails on the code before MU.4.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import {
  type Approve,
  authorize,
  dbAll,
  decide,
  pkce,
  register,
  requestId,
  resetOAuth,
} from './testing.js';

let srv: TestServer;
let a: TestClient;
let b: TestClient & { readonly userId: string };
let aId: string;
beforeAll(async () => {
  srv = await testServer();
  await srv.client.setup();
  a = srv.client;
  b = await srv.addUser({ name: 'Bea' });
  aId = (await dbAll<{ id: string }>(srv, "SELECT id FROM users WHERE role = 'admin'"))[0]
    ?.id as string;
}, 60_000);
afterAll(() => srv.close());
beforeEach(() => resetOAuth(srv));

const UNKNOWN = `req_${'Z'.repeat(43)}`;
const newClient = async (body: Record<string, unknown> = {}) =>
  ((await (await register(srv.app, body)).json()) as { client_id: string }).client_id;
/** A new authorization request for the app, as its program sends the browser (no cookie). */
const ask = async (clientId: string) =>
  requestId(
    await authorize(srv.app, { client_id: clientId, state: 'st', challenge: pkce().challenge }),
  );
const row = async (id: string) =>
  (await dbAll<Record<string, unknown>>(srv, 'SELECT * FROM oauth_clients WHERE id = ?', id))[0];
const request = async (id: string) =>
  (
    await dbAll<{ user_id: string | null; status: string }>(
      srv,
      'SELECT user_id, status FROM oauth_requests WHERE id = ?',
      id,
    )
  )[0];
const count = async (table: string) =>
  ((await dbAll<{ n: number }>(srv, `SELECT count(*) AS n FROM ${table}`))[0] as { n: number }).n;
const problem = async (res: Response) => {
  const j = (await res.json()) as { code: string; detail?: string };
  return { status: res.status, code: j.code, detail: j.detail };
};
const APPROVE: Approve = {
  decision: 'approve',
  scopes: ['packs:read'],
  redaction_profile: 'pseudonymize',
  can_see_clients: false,
};
const DENY = { decision: 'deny' } as const;

describe('a consent request belongs to the account that opened it', () => {
  it('is claimed by the first account to open it; every other account gets the answer of an unknown id', async () => {
    const rid = await ask(await newClient());
    expect(await request(rid)).toMatchObject({ user_id: null, status: 'open' });
    expect((await a.get(`/api/oauth/requests/${rid}`)).status).toBe(200);
    expect((await request(rid))?.user_id).toBe(aId);
    // B: the same 404 as for an id nobody holds, for the page and for the decision
    expect(await problem(await b.get(`/api/oauth/requests/${rid}`))).toEqual(
      await problem(await b.get(`/api/oauth/requests/${UNKNOWN}`)),
    );
    for (const body of [APPROVE, DENY]) {
      const foreign = await problem(await decide(b, rid, body));
      expect(foreign).toEqual(await problem(await decide(b, UNKNOWN, body)));
      expect(foreign.code).toBe('OAUTH_REQUEST_CLOSED');
    }
    // nothing was consumed: the holder still decides
    expect(await request(rid)).toMatchObject({ user_id: aId, status: 'open' });
    expect((await decide(a, rid, APPROVE)).status).toBe(200);
  });

  it('two sessions opening one request: exactly one account holds it', async () => {
    const rid = await ask(await newClient());
    const [x, y] = await Promise.all([
      a.get(`/api/oauth/requests/${rid}`),
      b.get(`/api/oauth/requests/${rid}`),
    ]);
    expect([x.status, y.status].sort()).toEqual([200, 404]);
    const winner = x.status === 200 ? aId : b.userId;
    expect((await request(rid))?.user_id).toBe(winner);
    // the loser cannot read it again and cannot decide it; the winner still can
    const [win, lose] = x.status === 200 ? [a, b] : [b, a];
    expect((await lose.get(`/api/oauth/requests/${rid}`)).status).toBe(404);
    expect((await decide(lose, rid, { decision: 'deny' })).status).toBe(409);
    expect((await win.get(`/api/oauth/requests/${rid}`)).status).toBe(200);
  });

  it('can be handed over: the holder releases it ("Not you? Switch account") and the next account opens it', async () => {
    const rid = await ask(await newClient());
    await a.ok(a.get(`/api/oauth/requests/${rid}`));
    // not the holder, nobody's, unknown: all the same 404 and nothing moves
    expect(await problem(await b.post(`/api/oauth/requests/${rid}/release`))).toEqual(
      await problem(await b.post(`/api/oauth/requests/${UNKNOWN}/release`)),
    );
    expect((await request(rid))?.user_id).toBe(aId);
    await a.ok(a.post(`/api/oauth/requests/${rid}/release`));
    expect((await request(rid))?.user_id).toBeNull();
    expect((await b.get(`/api/oauth/requests/${rid}`)).status).toBe(200);
    expect((await a.get(`/api/oauth/requests/${rid}`)).status).toBe(404);
    expect((await decide(b, rid, APPROVE)).status).toBe(200);
    // a decided request cannot be released: it is over
    expect((await b.post(`/api/oauth/requests/${rid}/release`)).status).toBe(404);
  });
});

describe('an app belongs to the account that first approves it', () => {
  it('binds the pending app to its first approver, with the scopes and redaction that account chose', async () => {
    const cid = await newClient();
    expect(await row(cid)).toMatchObject({ status: 'pending', user_id: null });
    expect(
      (await decide(a, await ask(cid), { ...APPROVE, redaction_profile: 'strip' })).status,
    ).toBe(200);
    expect(await row(cid)).toMatchObject({
      status: 'approved',
      user_id: aId,
      redaction_profile: 'strip',
      scopes: '["packs:read"]',
    });
  });

  it('refuses another account that authorises it: APP_FOREIGN_USER, and nothing of the app changes', async () => {
    const cid = await newClient();
    await a.ok(decide(a, await ask(cid), { ...APPROVE, redaction_profile: 'strip' }));
    const before = JSON.stringify(await row(cid));
    const [grants, codes] = [await count('oauth_grants'), await count('oauth_codes')];
    const seen = await a.ok<unknown>(a.get(`/api/connected-apps/${cid}`));

    const rid = await ask(cid);
    const page = await b.get(`/api/oauth/requests/${rid}`);
    expect(page.status).toBe(409);
    expect(((await page.json()) as { code: string }).code).toBe('APP_FOREIGN_USER');
    const wider: Approve = {
      ...APPROVE,
      scopes: ['packs:read', 'entities:read_sensitive'],
      redaction_profile: 'none',
    };
    for (const body of [wider, DENY]) {
      const res = await decide(b, rid, body);
      expect(res.status).toBe(409);
      expect(((await res.json()) as { code: string }).code).toBe('APP_FOREIGN_USER');
    }
    expect(JSON.stringify(await row(cid))).toBe(before);
    expect([await count('oauth_grants'), await count('oauth_codes')]).toEqual([grants, codes]);
    expect((await request(rid))?.status).toBe('open'); // refused, not consumed
    expect(await a.ok(a.get(`/api/connected-apps/${cid}`))).toEqual(seen);
  });

  it('two accounts racing for one pending app: the first approval wins, the second is refused', async () => {
    const cid = await newClient();
    const [ra, rb] = [await ask(cid), await ask(cid)];
    await a.ok(a.get(`/api/oauth/requests/${ra}`));
    await b.ok(b.get(`/api/oauth/requests/${rb}`));
    const [x, y] = await Promise.all([
      decide(a, ra, { ...APPROVE, scopes: ['packs:read'] }),
      decide(b, rb, { ...APPROVE, scopes: ['entities:read_sensitive'], redaction_profile: 'none' }),
    ]);
    expect([x.status, y.status].sort()).toEqual([200, 409]);
    const winner = x.status === 200 ? aId : b.userId;
    expect(await row(cid)).toMatchObject({ user_id: winner, status: 'approved' });
    expect((await row(cid))?.scopes).toBe(
      x.status === 200 ? '["packs:read"]' : '["entities:read_sensitive"]',
    );
    expect(await count('oauth_grants')).toBe(1);
  });

  it("the same account authorising again keeps today's behaviour: new scopes and settings, the same owner", async () => {
    const cid = await newClient();
    await a.ok(decide(a, await ask(cid), APPROVE));
    await a.ok(
      decide(a, await ask(cid), {
        ...APPROVE,
        scopes: ['packs:read', 'stats:read'],
        redaction_profile: 'none',
        can_see_clients: true,
      }),
    );
    expect(await row(cid)).toMatchObject({
      user_id: aId,
      redaction_profile: 'none',
      can_see_clients: 1,
      scopes: '["packs:read","stats:read"]',
    });
    expect(await count('oauth_grants')).toBe(2);
  });

  it("an app that is not approved yet is nobody's on the list, change, revoke and delete routes, even the holder of its request", async () => {
    const cid = await newClient();
    const rid = await ask(cid);
    await a.ok(a.get(`/api/oauth/requests/${rid}`));
    const unknown = 'mcp_AAAAAAAAAAAAAAAAAAAAAA';
    for (const who of [a, b]) {
      expect(await who.ok<{ id: string }[]>(who.get('/api/connected-apps'))).toEqual([]);
      const routes: [string, string, unknown?][] = [
        ['GET', `/api/connected-apps/${cid}`],
        ['PATCH', `/api/connected-apps/${cid}`, { name: 'mine now' }],
        ['POST', `/api/connected-apps/${cid}/revoke`],
        ['DELETE', `/api/connected-apps/${cid}`],
      ];
      for (const [method, path, json] of routes) {
        const real = await who.request(method, path, json ? { json } : {});
        const missing = await who.request(method, path.replace(cid, unknown), json ? { json } : {});
        expect(await problem(real), `${method} ${path}`).toEqual(await problem(missing));
        expect(real.status).toBe(404);
      }
    }
    expect(await row(cid)).toMatchObject({
      status: 'pending',
      user_id: null,
      name: 'Test Connector',
    });
  });
});

describe('what each account sees', () => {
  it('lists only its own apps and counts only the registrations waiting on its own consent page', async () => {
    const [ca, cb] = [
      await newClient({ client_name: 'App of A' }),
      await newClient({ client_name: 'App of B' }),
    ];
    await a.ok(decide(a, await ask(ca), APPROVE));
    await b.ok(decide(b, await ask(cb), APPROVE));
    const names = async (c: TestClient) =>
      (await c.ok<{ name: string }[]>(c.get('/api/connected-apps'))).map((x) => x.name);
    expect(await names(a)).toEqual(['App of A']);
    expect(await names(b)).toEqual(['App of B']);

    // a registration nobody has opened is on no account's count; once opened it is on the opener's alone
    const waiting = await newClient({ client_name: 'Waiting' });
    const rid = await ask(waiting);
    const pending = async (c: TestClient) =>
      (await c.ok<{ pending_clients: number }>(c.get('/api/mcp/status'))).pending_clients;
    expect([await pending(a), await pending(b)]).toEqual([0, 0]);
    await b.ok(b.get(`/api/oauth/requests/${rid}`));
    expect([await pending(a), await pending(b)]).toEqual([0, 1]);
    await b.ok(decide(b, rid, { decision: 'deny' }));
    expect(await pending(b)).toBe(0);
  });
});
