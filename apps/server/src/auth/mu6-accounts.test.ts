// MU.6b: accounts under attack, with real concurrency (T2, T3, T5, T6, T7 of docs/ideas/multi-user.md 5.2). Everything here goes
// through the real routes. The earlier suites (people.test.ts, login-accounts.test.ts) prove each rule one request at a time; this
// file fires the requests at once, plants cookies, and compares what a stranger can see.
import {
  INVITE_TTL_MS,
  type InviteCreated,
  RESET_TTL_MS,
  type ResetLink,
  type SessionInfo,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { auditEvents, invites, sessions, users } from '../db/schema.js';
import { PASSPHRASE, type TestClient, type TestServer, testServer } from '../test/harness.js';
import { sha256Hex } from './crypto.js';
import { cookieNames } from './session.js';

const BEA = 'bea keeps a long passphrase';
const NEW_PASS = 'a brand new long passphrase';
const SESSION_COOKIE = cookieNames(false).session;

let s: TestServer;
beforeEach(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  await s.client.setup('Ada');
});
afterEach(() => s.close());

const tokenOf = (link: string) => link.slice(link.indexOf('=') + 1);
const adminId = async () => {
  const info = await s.client.ok<SessionInfo>(s.client.get('/api/session'));
  if (info.state !== 'logged_in' || !info.user.id) throw new Error('not logged in');
  return info.user.id;
};
const invite = (role: 'member' | 'admin' = 'member') =>
  s.client.ok<InviteCreated>(
    s.client.post(
      '/api/people/invites',
      role === 'admin' ? { role, passphrase: PASSPHRASE } : { role },
    ),
    201,
  );
const resetFor = (id: string) =>
  s.client.ok<ResetLink>(
    s.client.post(`/api/people/${id}/reset-link`, { passphrase: PASSPHRASE }),
    201,
  );

/** A browser that has loaded the page (so it holds a CSRF token) and has done nothing else. */
async function browser(): Promise<TestClient> {
  const c = s.newClient();
  await c.get('/api/session');
  return c;
}
const acceptBody = (token: string, username: string, over: Record<string, unknown> = {}) => ({
  token,
  username,
  display_name: username,
  passphrase: BEA,
  ...over,
});
const problem = async (res: Response) => ({
  status: res.status,
  code: ((await res.json()) as { code: string }).code,
});
const accounts = async () => await s.ctx.db.rows(s.ctx.db.select().from(users));

describe('single use holds under a race (T2)', () => {
  it('five browsers present one invitation at the same instant: one account, one winner, one audit line', async () => {
    const inv = await invite();
    const token = tokenOf(inv.link);
    const names = ['bea', 'cyrus', 'dee-dee', 'eli-eli', 'fay-fay'];
    const clients = await Promise.all(names.map(() => browser()));
    const answers = await Promise.all(
      clients.map((c, i) => c.post('/api/invites/accept', acceptBody(token, names[i] as string))),
    );
    // One winner. The others are told the invitation is invalid, or (the per-token throttle lets three attempts through at
    // once) to wait; none of them gets an account.
    expect(answers.filter((r) => r.status === 201)).toHaveLength(1);
    for (const r of answers.filter((a) => a.status !== 201)) expect([404, 429]).toContain(r.status);
    expect(answers.filter((r) => r.status === 404).length).toBeGreaterThanOrEqual(1);

    expect(await accounts()).toHaveLength(2); // Ada and one winner
    const winner = answers.findIndex((a) => a.status === 201);
    const row = await s.ctx.db.row(s.ctx.db.select().from(invites).where(eq(invites.id, inv.id)));
    expect(row?.used_by).toBe((await accounts()).find((a) => a.username === names[winner])?.id);
    expect(
      await s.ctx.db.rows(
        s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'account.created')),
      ),
    ).toHaveLength(1);
    // only the winner's browser holds a session; the losers' are logged out
    for (const [i, c] of clients.entries()) {
      const info = await c.ok<SessionInfo>(c.get('/api/session'));
      expect(info.state).toBe(i === winner ? 'logged_in' : 'logged_out');
    }
    expect(await s.ctx.db.rows(s.ctx.db.select().from(sessions))).toHaveLength(2); // Ada's and the winner's
  });

  it('two invitations for the same username at once: one account, and the loser keeps an invitation that still works', async () => {
    const a = await invite();
    const b = await invite();
    const [ca, cb] = await Promise.all([browser(), browser()]);
    const [ra, rb] = await Promise.all([
      (ca as TestClient).post('/api/invites/accept', acceptBody(tokenOf(a.link), 'bea')),
      (cb as TestClient).post('/api/invites/accept', acceptBody(tokenOf(b.link), 'bea')),
    ]);
    expect([ra.status, rb.status].sort()).toEqual([201, 409]);
    const lost = ra.status === 409 ? a : b;
    const loser = ra.status === 409 ? ca : cb;
    expect((await accounts()).filter((u) => u.username === 'bea')).toHaveLength(1);
    // The claim and the account are one transaction: the refused username did not burn the invitation.
    expect(
      (await s.ctx.db.row(s.ctx.db.select().from(invites).where(eq(invites.id, lost.id))))?.used_at,
    ).toBeNull();
    const retry = await (loser as TestClient).post(
      '/api/invites/accept',
      acceptBody(tokenOf(lost.link), 'bea-two'),
    );
    expect(retry.status).toBe(201);
  });

  it('three presentations of one reset link at once: one new passphrase, one winner', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const link = await resetFor(bea.userId);
    const clients = await Promise.all([browser(), browser(), browser()]);
    const passes = ['first winner long pass', 'second winner long pass', 'third winner long pass'];
    const answers = await Promise.all(
      clients.map((c, i) =>
        c.post('/api/reset/accept', { token: link.token, passphrase: passes[i] }),
      ),
    );
    expect(answers.map((r) => r.status).sort()).toEqual([200, 404, 404]);
    const win = passes[answers.findIndex((r) => r.status === 200)] as string;
    expect((await s.newClient().login(win, 'bea')).status).toBe(200);
    for (const p of passes.filter((x) => x !== win))
      expect((await s.newClient().login(p, 'bea')).status).toBe(401);
  });
});

describe('first-run setup under a race (S1)', () => {
  it('two setups at once make one administrator, and the loser is told setup is done', async () => {
    const fresh = await testServer();
    try {
      const [a, b] = [fresh.newClient(), fresh.newClient()];
      await Promise.all([a.get('/api/session'), b.get('/api/session')]);
      const send = (c: TestClient, name: string) =>
        c.post('/api/setup', { name, passphrase: 'a long passphrase here', tz: 'UTC' });
      const [ra, rb] = await Promise.all([send(a, 'Eve'), send(b, 'Mallory')]);
      expect([ra.status, rb.status].sort()).toEqual([201, 409]);
      expect(await fresh.ctx.db.rows(fresh.ctx.db.select().from(users))).toHaveLength(1);
      expect(await fresh.ctx.db.rows(fresh.ctx.db.select().from(sessions))).toHaveLength(1);
    } finally {
      await fresh.close();
    }
  });
});

describe('the last administrator cannot be removed by two requests at once (T5)', () => {
  it('two administrators demote each other with the passphrase: exactly one stays', async () => {
    const ada = await adminId();
    const bea = await s.addUser({ name: 'Bea', role: 'admin', passphrase: BEA });
    const [r1, r2] = await Promise.all([
      s.client.patch(`/api/people/${bea.userId}`, { role: 'member', passphrase: PASSPHRASE }),
      bea.patch(`/api/people/${ada}`, { role: 'member', passphrase: BEA }),
    ]);
    // Serial order: the loser is no longer an administrator when its transaction runs, so it gets dispatch's answer (R1 S1).
    expect([r1.status, r2.status].sort()).toEqual([200, 403]);
    expect((await problem(r1.status === 403 ? r1 : r2)).code).toBe('ADMIN_ONLY');
    expect(
      (await accounts()).filter((u) => u.role === 'admin' && u.status === 'active'),
    ).toHaveLength(1);
  });

  it('two administrators disable each other, and one of each pair is refused', async () => {
    const ada = await adminId();
    const bea = await s.addUser({ name: 'Bea', role: 'admin', passphrase: BEA });
    const [r1, r2] = await Promise.all([
      s.client.patch(`/api/people/${bea.userId}`, { status: 'disabled' }),
      bea.patch(`/api/people/${ada}`, { status: 'disabled' }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([200, 401]); // the loser was disabled first: dispatch's answer (R1 S1)
    expect(
      (await accounts()).filter((u) => u.role === 'admin' && u.status === 'active'),
    ).toHaveLength(1);
  });

  it('three administrators race to leave: one is always left', async () => {
    const ada = await adminId();
    const bea = await s.addUser({ name: 'Bea', role: 'admin', passphrase: BEA });
    const cy = await s.addUser({
      name: 'Cy',
      role: 'admin',
      passphrase: 'cy has a long passphrase',
    });
    const answers = await Promise.all([
      s.client.patch(`/api/people/${bea.userId}`, { role: 'member', passphrase: PASSPHRASE }),
      bea.patch(`/api/people/${cy.userId}`, { role: 'member', passphrase: BEA }),
      cy.patch(`/api/people/${ada}`, { role: 'member', passphrase: 'cy has a long passphrase' }),
    ]);
    expect(
      (await accounts()).filter((u) => u.role === 'admin' && u.status === 'active').length,
    ).toBeGreaterThanOrEqual(1);
    expect(answers.map((r) => r.status).filter((st) => st === 200).length).toBeLessThanOrEqual(2);
  });
});

describe('an invitation or a reset link is dead at its time and not a millisecond before (T2, T7)', () => {
  it('an invitation works 1 ms before 72 hours and never at 72 hours', async () => {
    const early = await invite();
    const late = await invite();
    s.advance(INVITE_TTL_MS - 1);
    expect(
      (await (await browser()).post('/api/invites/accept', acceptBody(tokenOf(early.link), 'bea')))
        .status,
    ).toBe(201);
    s.advance(1);
    const refused = await (await browser()).post(
      '/api/invites/accept',
      acceptBody(tokenOf(late.link), 'cy'),
    );
    expect(await problem(refused)).toEqual({ status: 404, code: 'INVITE_INVALID' });
  });

  it('a reset link works 1 ms before 24 hours and never at 24 hours', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const cy = await s.addUser({ name: 'Cy', passphrase: BEA });
    const a = await resetFor(bea.userId);
    const b = await resetFor(cy.userId);
    s.advance(RESET_TTL_MS - 1);
    expect(
      (await (await browser()).post('/api/reset/accept', { token: a.token, passphrase: NEW_PASS }))
        .status,
    ).toBe(200);
    s.advance(1);
    expect(
      (
        await problem(
          await (await browser()).post('/api/reset/accept', {
            token: b.token,
            passphrase: NEW_PASS,
          }),
        )
      ).code,
    ).toBe('INVITE_INVALID');
  });

  it('the token is 256 random bits, and nothing about it is stored but its SHA-256', async () => {
    const seen = new Set<string>();
    for (let i = 0; i < 8; i++) {
      const inv = await invite();
      const token = tokenOf(inv.link);
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/); // 32 bytes in base64url
      expect(seen.has(token)).toBe(false);
      seen.add(token);
      expect(
        (await s.ctx.db.row(s.ctx.db.select().from(invites).where(eq(invites.id, inv.id))))
          ?.token_hash,
      ).toBe(sha256Hex(token));
      await s.client.delete(`/api/people/invites/${inv.id}`); // keep under the open-invitation cap
    }
  });
});

describe('a cookie planted before a sign-in is never adopted (T6)', () => {
  const PLANTED = 'planted-by-someone-else-0123456789abcdefghijklmnop';
  const plant = (c: TestClient) => c.cookies.set(SESSION_COOKIE, PLANTED);
  const planted = async () =>
    await s.ctx.db.rows(
      s.ctx.db
        .select()
        .from(sessions)
        .where(eq(sessions.token_hash, sha256Hex(PLANTED))),
    );
  const fresh = async (c: TestClient) => {
    const now = c.cookies.get(SESSION_COOKIE);
    expect(now, 'a session cookie was issued').toBeTruthy();
    expect(now).not.toBe(PLANTED);
    expect(await planted()).toHaveLength(0);
    return now as string;
  };

  it('login', async () => {
    await s.addUser({ name: 'Bea', passphrase: BEA });
    const c = await browser();
    plant(c);
    expect((await c.post('/api/login', { username: 'bea', passphrase: BEA })).status).toBe(200);
    await fresh(c);
  });

  it('login as someone else ends the session the browser held', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const c = await browser();
    c.cookies.set(SESSION_COOKIE, bea.cookies.get(SESSION_COOKIE) as string); // this browser is signed in as Bea
    expect((await c.ok<SessionInfo>(c.get('/api/session'))).state).toBe('logged_in');
    expect((await c.post('/api/login', { username: 'ada', passphrase: PASSPHRASE })).status).toBe(
      200,
    );
    expect((await bea.get('/api/settings')).status).toBe(401); // Bea's old cookie died
  });

  it('setup', async () => {
    const fresh0 = await testServer();
    try {
      const c = fresh0.newClient();
      await c.get('/api/session');
      plant(c);
      await c.setup('Eve');
      expect(c.cookies.get(SESSION_COOKIE)).not.toBe(PLANTED);
      expect(
        await fresh0.ctx.db.rows(
          fresh0.ctx.db
            .select()
            .from(sessions)
            .where(eq(sessions.token_hash, sha256Hex(PLANTED))),
        ),
      ).toHaveLength(0);
    } finally {
      await fresh0.close();
    }
  });

  it('accepting an invitation', async () => {
    const inv = await invite();
    const c = await browser();
    plant(c);
    expect((await c.post('/api/invites/accept', acceptBody(tokenOf(inv.link), 'bea'))).status).toBe(
      201,
    );
    await fresh(c);
  });

  it('accepting a reset link', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const link = await resetFor(bea.userId);
    const c = await browser();
    plant(c);
    expect(
      (await c.post('/api/reset/accept', { token: link.token, passphrase: NEW_PASS })).status,
    ).toBe(200);
    await fresh(c);
  });

  it('changing the passphrase: the old cookie and every other session die, the new cookie differs', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const other = s.newClient();
    other.cookies.set(SESSION_COOKIE, await s.addSession(bea.userId));
    expect((await other.get('/api/settings')).status).toBe(200);
    const before = bea.cookies.get(SESSION_COOKIE);
    expect(
      (await bea.post('/api/session/passphrase', { current: BEA, passphrase: NEW_PASS })).status,
    ).toBe(200);
    expect(bea.cookies.get(SESSION_COOKIE)).not.toBe(before);
    expect((await other.get('/api/settings')).status).toBe(401);
    expect((await bea.get('/api/settings')).status).toBe(200);
  });
});

describe('what a stranger can tell apart (T3)', () => {
  /** Everything a client could read off a refusal, except what is per request by nature. */
  async function shape(res: Response) {
    const headers = [...res.headers]
      .filter(([k]) => !['date', 'x-request-id', 'set-cookie'].includes(k))
      .sort(([a], [b]) => a.localeCompare(b));
    const { instance: _i, ...body } = (await res.json()) as Record<string, unknown>;
    return { status: res.status, headers, body, cookies: res.headers.getSetCookie().length };
  }

  it('a login for an unknown name, for a known one, and for one that is disabled look identical, headers included', async () => {
    await s.addUser({ name: 'Bea', passphrase: BEA });
    await s.addUser({ name: 'Cy', passphrase: BEA, status: 'disabled' });
    const seen = [];
    for (const [name, pass] of [
      ['nobody', 'a passphrase that is wrong'],
      ['bea', 'a passphrase that is wrong'],
      ['cy', BEA], // right passphrase, disabled
      ['ada', BEA], // someone else's passphrase
    ] as const) {
      s.advance(3_600_001);
      const c = await browser();
      seen.push(await shape(await c.post('/api/login', { username: name, passphrase: pass })));
    }
    for (const x of seen) expect(x).toEqual(seen[0]);
    expect(seen[0]?.status).toBe(401);
  });

  it('a refused invitation does not look at the username until the token is good', async () => {
    const good = await invite();
    const c1 = await browser();
    const c2 = await browser();
    const c3 = await browser();
    // taken name (ada), free name, malformed name: all with a token nobody holds
    const a = await shape(await c1.post('/api/invites/accept', acceptBody('x'.repeat(43), 'ada')));
    const b = await shape(
      await c2.post('/api/invites/accept', acceptBody('x'.repeat(43), 'zed-free')),
    );
    expect(a).toEqual(b);
    expect(a.status).toBe(404);
    // the same taken name with a good token is the one place a name can be learned, and it keeps the invitation
    const taken = await c3.post('/api/invites/accept', acceptBody(tokenOf(good.link), 'ada'));
    expect(await problem(taken)).toEqual({ status: 409, code: 'USERNAME_TAKEN' });
    expect(
      (await s.ctx.db.row(s.ctx.db.select().from(invites).where(eq(invites.id, good.id))))?.used_at,
    ).toBeNull();
  });

  it('a member cannot list accounts, and cannot tell a real account from an unknown id on the admin routes', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const ghost = '019e0000-0000-7000-8000-000000000000';
    const answers = [
      await bea.get('/api/people'),
      await bea.post(`/api/people/${ghost}/reset-link`, { passphrase: BEA }),
      await bea.post(`/api/people/${bea.userId}/reset-link`, { passphrase: BEA }),
      await bea.patch(`/api/people/${ghost}`, { status: 'disabled' }),
      await bea.request('DELETE', `/api/people/${ghost}`, {
        json: { passphrase: BEA, confirm: 'x' },
      }),
    ];
    for (const r of answers) expect(await problem(r)).toEqual({ status: 403, code: 'ADMIN_ONLY' });
  });

  it('the logged-out session says only whether a username is needed', async () => {
    const c = await browser();
    expect(await c.ok<Record<string, unknown>>(c.get('/api/session'))).toEqual({
      state: 'logged_out',
      csrf_token: expect.any(String),
      username_required: false,
    });
    await s.addUser({ name: 'Bea', passphrase: BEA });
    expect(await c.ok<Record<string, unknown>>(c.get('/api/session'))).toMatchObject({
      username_required: true,
    });
  });
});

describe('the step-up passphrase cannot be skipped (T5)', () => {
  it('every way of changing a role without proving the passphrase is refused', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const url = `/api/people/${bea.userId}`;
    const role = async () => (await accounts()).find((u) => u.id === bea.userId)?.role;
    expect(await problem(await s.client.patch(url, { role: 'admin' }))).toEqual({
      status: 403,
      code: 'STEP_UP_REQUIRED',
    });
    expect((await s.client.patch(url, { role: 'admin', passphrase: '' })).status).toBe(422);
    expect(
      await problem(await s.client.patch(url, { role: 'admin', passphrase: 'not mine' })),
    ).toEqual({
      status: 401,
      code: 'AUTH_FAILED',
    });
    // another account's passphrase is not the caller's
    s.advance(3_600_001);
    expect(
      (await problem(await s.client.patch(url, { role: 'admin', passphrase: BEA }))).code,
    ).toBe('AUTH_FAILED');
    expect(await role()).toBe('member');
    // a stale passphrase: the admin changed it in another session, the old one proves nothing
    s.advance(3_600_001);
    expect(
      (
        await s.client.post('/api/session/passphrase', {
          current: PASSPHRASE,
          passphrase: NEW_PASS,
        })
      ).status,
    ).toBe(200);
    expect(
      (await problem(await s.client.patch(url, { role: 'admin', passphrase: PASSPHRASE }))).code,
    ).toBe('AUTH_FAILED');
    expect(await role()).toBe('member');
    expect((await s.client.patch(url, { role: 'admin', passphrase: NEW_PASS })).status).toBe(200);
    expect(await role()).toBe('admin');
  });

  it('what needs no passphrase changes no role: a status, a quota, or the role the account already has', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const url = `/api/people/${bea.userId}`;
    expect((await s.client.patch(url, { status: 'disabled' })).status).toBe(200);
    expect((await s.client.patch(url, { status: 'active', quota_bytes: 1_000_000 })).status).toBe(
      200,
    );
    expect((await s.client.patch(url, { role: 'member' })).status).toBe(200); // the same role: no change, no step-up
    expect((await accounts()).find((u) => u.id === bea.userId)).toMatchObject({
      role: 'member',
      status: 'active',
    });
    // a role slipped in beside a status is still a role change
    expect(await problem(await s.client.patch(url, { role: 'admin', status: 'active' }))).toEqual({
      status: 403,
      code: 'STEP_UP_REQUIRED',
    });
  });

  it('a wrong step-up counts against the account: after three the fourth is a 429, even with the right passphrase', async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const url = `/api/people/${bea.userId}`;
    for (let i = 0; i < 3; i++)
      expect((await s.client.patch(url, { role: 'admin', passphrase: `wrong ${i}` })).status).toBe(
        401,
      );
    expect((await s.client.patch(url, { role: 'admin', passphrase: PASSPHRASE })).status).toBe(429);
  });

  it('a demoted administrator is a member on the very next request, with the same cookie', async () => {
    const bea = await s.addUser({ name: 'Bea', role: 'admin', passphrase: BEA });
    expect((await bea.get('/api/people')).status).toBe(200);
    expect(
      (
        await s.client.patch(`/api/people/${bea.userId}`, {
          role: 'member',
          passphrase: PASSPHRASE,
        })
      ).status,
    ).toBe(200);
    expect(await problem(await bea.get('/api/people'))).toEqual({
      status: 403,
      code: 'ADMIN_ONLY',
    });
    expect(await problem(await bea.post('/api/people/invites', { role: 'member' }))).toEqual({
      status: 403,
      code: 'ADMIN_ONLY',
    });
  });
});
