// M11 check-then-write races in the auth flows (c3 H-H1-07, -08, -09; review-claims R4, R8, R11, R12). Each one already existed before
// M11: an argon2 hash or verify sits between the check and the write, so another request gets in on SQLite as well. The tests hold
// that argon2 step at a gate, run the competing request to completion, then release it, and assert the end state.
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { auditEvents, invites, sessions, users } from '../db/schema.js';
import { PASSPHRASE, type TestClient, type TestServer, testServer } from '../test/harness.js';

const h = vi.hoisted(() => {
  type Hold = { fired: boolean; entered: () => void; release: Promise<void> };
  return { hash: null as Hold | null, verify: null as Hold | null };
});
// The gate sits outside the argon2 semaphore, so a held request does not keep a slot from the competing one.
vi.mock('./passphrase.js', async (original) => {
  const real = await original<typeof import('./passphrase.js')>();
  return {
    ...real,
    hashPassphrase: async (...a: Parameters<typeof real.hashPassphrase>) => {
      const g = h.hash;
      if (g) {
        h.hash = null;
        g.fired = true;
        g.entered();
        await g.release;
      }
      return await real.hashPassphrase(...a);
    },
    verifyPassphrase: async (...a: Parameters<typeof real.verifyPassphrase>) => {
      const ok = await real.verifyPassphrase(...a);
      const g = h.verify;
      if (g) {
        h.verify = null;
        g.fired = true;
        g.entered();
        await g.release;
      }
      return ok;
    },
  };
});

/** The next hash (or verify) waits until `release()`; `entered` resolves when it waits. One shot. */
function hold(which: 'hash' | 'verify') {
  let entered!: () => void;
  let release!: () => void;
  const g = {
    fired: false,
    entered: () => entered(),
    release: new Promise<void>((done) => {
      release = done;
    }),
  };
  const arrived = new Promise<void>((done) => {
    entered = done;
  });
  h[which] = g;
  return { g, arrived, release: () => release() };
}

const BEA = 'bea keeps a long passphrase';
const NEWER = 'a passphrase chosen later';
const OTHER = 'yet another long passphrase';

let s: TestServer;
beforeEach(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  await s.client.setup('Ada');
});
afterEach(async () => {
  h.hash = null;
  h.verify = null;
  await s.close();
});

const code = async (r: Response) => ((await r.json()) as { code: string }).code;
const state = async (c: TestClient) =>
  ((await (await c.get('/api/session')).json()) as { state: string }).state;
const actions = async (userId: string) =>
  (
    await s.ctx.db.rows(s.ctx.db.select().from(auditEvents).where(eq(auditEvents.user_id, userId)))
  ).map((a) => a.action);
const sessionsOf = async (userId: string) =>
  await s.ctx.db.rows(s.ctx.db.select().from(sessions).where(eq(sessions.user_id, userId)));
const fresh = async () => {
  const c = s.newClient();
  await c.get('/api/session');
  return c;
};

it('R12: a passphrase change still in flight when the account is reset is refused, and the reset holds', async () => {
  const intruder = await s.addUser({ name: 'Bea', passphrase: BEA }); // holds Bea's session and passphrase
  const held = hold('hash'); // the change's hash, after its verify passed
  const changing = intruder.post('/api/session/passphrase', { current: BEA, passphrase: OTHER });
  await held.arrived;
  const link = await s.client.ok<{ token: string }>(
    s.client.post(`/api/people/${intruder.userId}/reset-link`, { passphrase: PASSPHRASE }),
    201,
  );
  const owner = await fresh();
  await owner.ok(owner.post('/api/reset/accept', { token: link.token, passphrase: NEWER }));
  held.release();
  const res = await changing;
  expect(held.g.fired).toBe(true);
  // Serial order: the reset ended the intruder's session first, so the change is unauthenticated.
  expect(res.status).toBe(401);
  expect(await code(res)).toBe('UNAUTHENTICATED');
  expect(await sessionsOf(intruder.userId)).toHaveLength(1); // the owner's, from the reset
  expect(await state(owner)).toBe('logged_in');
  expect(await state(intruder)).toBe('logged_out');
  const done = await actions(intruder.userId);
  expect(done.filter((a) => a === 'account.reset')).toHaveLength(1);
  expect(done.filter((a) => a === 'session.passphrase_change')).toHaveLength(0);
  expect((await (await fresh()).login(NEWER, 'bea')).status).toBe(200);
  expect((await (await fresh()).login(OTHER, 'bea')).status).toBe(401);
});

it('R12 guard: a change whose verified passphrase was replaced meanwhile fails like a wrong passphrase', async () => {
  const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
  const held = hold('hash');
  const changing = bea.post('/api/session/passphrase', { current: BEA, passphrase: OTHER });
  await held.arrived;
  // A writer that leaves the sessions alone (none does in this process; another process could): the stored hash moves on.
  const [prior] = await s.ctx.db.rows(
    s.ctx.db.select().from(users).where(eq(users.id, bea.userId)),
  );
  const moved = `${prior?.passphrase_hash}x`;
  await s.ctx.db.exec(
    s.ctx.db.update(users).set({ passphrase_hash: moved }).where(eq(users.id, bea.userId)),
  );
  held.release();
  const res = await changing;
  expect(held.g.fired).toBe(true);
  expect(res.status).toBe(401);
  expect(await code(res)).toBe('AUTH_FAILED');
  const [after] = await s.ctx.db.rows(
    s.ctx.db.select().from(users).where(eq(users.id, bea.userId)),
  );
  expect(after?.passphrase_hash).toBe(moved);
  expect(await actions(bea.userId)).not.toContain('session.passphrase_change');
  expect(await state(bea)).toBe('logged_in'); // nothing of the refused change was written
});

/** An administrator, Bea, and an administrator invitation she made. */
async function beaInvites() {
  const bea = await s.addUser({ name: 'Bea', role: 'admin', passphrase: BEA });
  const inv = await bea.ok<{ id: string; token: string }>(
    bea.post('/api/people/invites', { role: 'admin', passphrase: BEA }),
    201,
  );
  return { bea, inv };
}
const linkRow = async (id: string) =>
  (await s.ctx.db.rows(s.ctx.db.select().from(invites).where(eq(invites.id, id))))[0];

for (const [what, change] of [
  ['disabled', { status: 'disabled' }],
  ['demoted', { role: 'member', passphrase: PASSPHRASE }],
] as const)
  it(`R4: an invitation whose maker is ${what} while the invitee's passphrase hashes is refused`, async () => {
    const { bea, inv } = await beaInvites();
    const invitee = await fresh();
    const held = hold('hash');
    const accepting = invitee.post('/api/invites/accept', {
      token: inv.token,
      username: 'newcomer',
      display_name: 'Newcomer',
      passphrase: OTHER,
    });
    await held.arrived; // past openLink: the maker was an active administrator then
    await s.client.ok(s.client.patch(`/api/people/${bea.userId}`, change));
    held.release();
    const res = await accepting;
    expect(held.g.fired).toBe(true);
    // Serial order: the link died with the maker's authority (MU.6b), the answer for any dead link.
    expect(res.status).toBe(404);
    expect(await code(res)).toBe('INVITE_INVALID');
    const all = await s.ctx.db.rows(s.ctx.db.select().from(users));
    expect(all.filter((u) => u.username_key === 'newcomer')).toEqual([]);
    expect((await linkRow(inv.id))?.used_at).toBeNull();
    expect(await actions(bea.userId)).not.toContain('invite.accepted');
    expect(await state(invitee)).toBe('logged_out');
  });

it('R8: a reset link whose maker is disabled while the new passphrase hashes is refused', async () => {
  const bea = await s.addUser({ name: 'Bea', role: 'admin', passphrase: BEA });
  const cy = await s.addUser({ name: 'Cyra', passphrase: BEA });
  const link = await bea.ok<{ token: string }>(
    bea.post(`/api/people/${cy.userId}/reset-link`, { passphrase: BEA }),
    201,
  );
  const holder = await fresh();
  const held = hold('hash');
  const accepting = holder.post('/api/reset/accept', { token: link.token, passphrase: NEWER });
  await held.arrived; // past openLink and the target check
  await s.client.ok(s.client.patch(`/api/people/${bea.userId}`, { status: 'disabled' }));
  held.release();
  const res = await accepting;
  expect(held.g.fired).toBe(true);
  expect(res.status).toBe(404);
  expect(await code(res)).toBe('INVITE_INVALID');
  expect(await actions(cy.userId)).not.toContain('account.reset');
  expect(await state(cy)).toBe('logged_in'); // the account's sessions were not ended
  expect(await state(holder)).toBe('logged_out');
  expect((await (await fresh()).login(NEWER, 'cyra')).status).toBe(401);
  expect((await (await fresh()).login(BEA, 'cyra')).status).toBe(200);
});

for (const [what, meanwhile] of [
  [
    'changes the passphrase',
    async (bea: TestClient) =>
      await bea.ok(bea.post('/api/session/passphrase', { current: BEA, passphrase: NEWER })),
  ],
  [
    'is disabled',
    async (bea: TestClient) =>
      await s.client.ok(s.client.patch(`/api/people/${bea.userId}`, { status: 'disabled' })),
  ],
] as const)
  it(`R11: a login verified against the old passphrase while the account ${what} opens no session`, async () => {
    const bea = await s.addUser({ name: 'Bea', passphrase: BEA });
    const intruder = await fresh();
    const held = hold('verify'); // the login's verify passed against the hash it read
    const loggingIn = intruder.post('/api/login', { username: 'bea', passphrase: BEA });
    await held.arrived;
    await meanwhile(bea);
    held.release();
    const res = await loggingIn;
    expect(held.g.fired).toBe(true);
    // Serial order: the change (or the disable) came first, so the old passphrase is refused like any wrong one.
    expect(res.status).toBe(401);
    expect(await code(res)).toBe('AUTH_FAILED');
    await s.client.ok(s.client.patch(`/api/people/${bea.userId}`, { status: 'active' }));
    expect(await state(intruder)).toBe('logged_out');
    const left = await sessionsOf(bea.userId);
    expect(left).toHaveLength(what === 'is disabled' ? 0 : 1); // only Bea's own, rotated by her change
  });

/** Runs `meanwhile` once, right after the next transaction commits and before its caller goes on. */
function afterNextTx(meanwhile: () => Promise<unknown>) {
  const fired = { yes: false };
  const realTx = s.ctx.db.tx.bind(s.ctx.db);
  vi.spyOn(s.ctx.db, 'tx').mockImplementationOnce(async (fn, opts) => {
    const out = await realTx(fn, opts);
    fired.yes = true;
    await meanwhile();
    return out;
  });
  return fired;
}
const idOf = async (key: string) =>
  (await s.ctx.db.rows(s.ctx.db.select().from(users))).find((u) => u.username_key === key)?.id;

it('invite accept: an account disabled as soon as it exists keeps no session from the accept', async () => {
  const inv = await s.client.ok<{ token: string }>(
    s.client.post('/api/people/invites', { role: 'member' }),
    201,
  );
  const invitee = await fresh();
  const fired = afterNextTx(async () =>
    s.client.ok(s.client.patch(`/api/people/${await idOf('newcomer')}`, { status: 'disabled' })),
  );
  const res = await invitee.post('/api/invites/accept', {
    token: inv.token,
    username: 'newcomer',
    display_name: 'Newcomer',
    passphrase: OTHER,
  });
  expect(fired.yes).toBe(true);
  expect(res.status).toBe(201); // serial order: the accept, then the disable that ends its session
  const id = (await idOf('newcomer')) as string;
  await s.client.ok(s.client.patch(`/api/people/${id}`, { status: 'active' }));
  expect(await sessionsOf(id)).toHaveLength(0);
  expect(await state(invitee)).toBe('logged_out');
});

it('reset accept: an account disabled right after the reset commits keeps no session from it', async () => {
  const cyra = await s.addUser({ name: 'Cyra', passphrase: BEA });
  const link = await s.client.ok<{ token: string }>(
    s.client.post(`/api/people/${cyra.userId}/reset-link`, { passphrase: PASSPHRASE }),
    201,
  );
  const holder = await fresh();
  const fired = afterNextTx(async () =>
    s.client.ok(s.client.patch(`/api/people/${cyra.userId}`, { status: 'disabled' })),
  );
  const res = await holder.post('/api/reset/accept', { token: link.token, passphrase: NEWER });
  expect(fired.yes).toBe(true);
  expect(res.status).toBe(200);
  await s.client.ok(s.client.patch(`/api/people/${cyra.userId}`, { status: 'active' }));
  expect(await sessionsOf(cyra.userId)).toHaveLength(0);
  expect(await state(holder)).toBe('logged_out');
});
