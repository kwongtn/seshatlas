// M11 check-then-write races in the auth flows (c3 H-H1-07, -08, -09; review-claims R4, R8, R11, R12). Each one already existed before
// M11: an argon2 hash or verify sits between the check and the write, so another request gets in on SQLite as well. The tests hold
// that argon2 step at a gate, run the competing request to completion, then release it, and assert the end state.
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { auditEvents, sessions, users } from '../db/schema.js';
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
