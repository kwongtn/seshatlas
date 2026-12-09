// M11.0 check-then-write races on removing an account (c3 H-H1-01, -02, -03, -04, -10). Before M11 the last-admin check, the
// purge's reads and its transaction ran in one synchronous stretch; now every statement is an await, so two requests that resume
// in the same tick interleave statement by statement (on SQLite; on PostgreSQL any await suffices). The step-up is held at a
// barrier so the held requests resume together, as two requests whose argon2 ends at once would.
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { ReadingDetail } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppContext } from '../context.js';
import { backend } from '../db/backend.js';
import { bothChecked, otherProcess } from '../db/fixtures-tx.js';
import { auditEvents, invites, users } from '../db/schema.js';
import {
  PASSPHRASE,
  type TestClient,
  type TestServer,
  testServer,
  threeCard,
} from '../test/harness.js';
import { deleteAccount, disableAccount, enableAccount, resetAccount } from './cli.js';
import { purgeAccount } from './purge.js';

const hold = vi.hoisted(() => ({
  n: 0,
  waiting: 0,
  gate: Promise.resolve(),
  open: () => {},
  arrived: Promise.resolve(),
  reached: () => {},
}));
vi.mock('./step-up.js', async (original) => {
  const real = await original<typeof import('./step-up.js')>();
  return {
    ...real,
    stepUp: async (...a: Parameters<typeof real.stepUp>) => {
      await real.stepUp(...a);
      if (hold.n === 0) return;
      if (++hold.waiting === hold.n) {
        hold.n = 0;
        hold.reached();
      }
      await hold.gate;
    },
  };
});
/** The next `n` step-ups wait after the passphrase check until `hold.open()`; `hold.arrived` resolves when all `n` wait. */
function arm(n: number) {
  hold.n = n;
  hold.waiting = 0;
  hold.gate = new Promise((done) => {
    hold.open = done;
  });
  hold.arrived = new Promise((done) => {
    hold.reached = done;
  });
}

let s: TestServer;
afterEach(async () => {
  hold.n = 0;
  hold.open();
  await s?.close();
});
const boot = async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '5' });
  await s.client.setup('Ada');
};
const activeAdmins = async () =>
  (await s.ctx.db.rows(s.ctx.db.select().from(users))).filter(
    (u) => u.role === 'admin' && u.status === 'active',
  );
const code = async (r: Response) => ((await r.json()) as { code: string }).code;

it('H-H1-01: the last two administrators delete themselves at once: one goes, one is refused', async () => {
  await boot();
  const bea = await s.addUser({ name: 'Bea', role: 'admin' });
  arm(2);
  const both = Promise.all([
    s.client.request('DELETE', '/api/me', { json: { passphrase: PASSPHRASE, confirm: 'ada' } }),
    bea.request('DELETE', '/api/me', { json: { passphrase: PASSPHRASE, confirm: 'bea' } }),
  ]);
  await hold.arrived;
  hold.open();
  const [ra, rb] = await both;
  expect([ra.status, rb.status].sort()).toEqual([200, 409]);
  expect(await code(ra.status === 409 ? ra : rb)).toBe('LAST_ADMIN');
  expect(await activeAdmins()).toHaveLength(1);
});

it('H-H1-10/-02: an account re-enabled while its removal waits on the step-up is not removed', async () => {
  await boot();
  const tia = await s.addUser({ name: 'Tia', role: 'admin', status: 'disabled' });
  arm(1);
  const removing = s.client.request('DELETE', `/api/people/${tia.userId}`, {
    json: { passphrase: PASSPHRASE, confirm: 'tia' },
  });
  await hold.arrived; // past the 'disabled' precondition and the passphrase
  await s.client.ok(s.client.patch(`/api/people/${tia.userId}`, { status: 'active' }));
  hold.open();
  const res = await removing;
  expect(res.status).toBe(422);
  expect(await code(res)).toBe('VALIDATION_FAILED');
  const left = await s.ctx.db.rows(s.ctx.db.select().from(users));
  expect(left.find((u) => u.id === tia.userId)?.status).toBe('active');
});

it('H-H1-03: two operator deletes of the last two administrators at once: one is refused', async () => {
  await boot();
  await s.addUser({ name: 'Bea', role: 'admin' });
  const settled = await Promise.allSettled([
    deleteAccount(s.ctx, 'ada', 'ada'),
    deleteAccount(s.ctx, 'bea', 'bea'),
  ]);
  expect(settled.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  const refused = settled.find((r) => r.status === 'rejected');
  expect(refused?.reason).toMatchObject({ code: 'LAST_ADMIN' });
  expect(await activeAdmins()).toHaveLength(1);
});

it('H-H1-04: a photo uploaded just before the purge transaction is removed with the account', async () => {
  await boot();
  const bea = await s.addUser({ name: 'Bea' });
  const reading = await bea.ok<ReadingDetail>(bea.post('/api/readings', threeCard()), 201);
  const png = await sharp({
    create: { width: 40, height: 30, channels: 3, background: { r: 10, g: 200, b: 90 } },
  })
    .png()
    .toBuffer();
  const form = new FormData();
  form.set('file', new File([png as Uint8Array<ArrayBuffer>], 'photo.png', { type: 'image/png' }));
  let sha = '';
  const realTx = s.ctx.db.tx.bind(s.ctx.db);
  vi.spyOn(s.ctx.db, 'tx').mockImplementationOnce(async (fn, opts) => {
    // the upload commits between whatever the purge read before its transaction and the transaction itself
    sha = (
      await bea.ok<{ sha256: string }>(
        bea.request('POST', `/api/readings/${reading.reading.id}/attachments`, { form }),
        201,
      )
    ).sha256;
    return realTx(fn, opts);
  });
  const purged = await purgeAccount(s.ctx, bea.userId);
  expect(sha).not.toBe('');
  expect(purged.attachments).toBe(1);
  const files = await readdir(join(s.dir, 'attachments'), { recursive: true });
  expect(files.filter((f) => f.includes(sha))).toEqual([]);
});

const auditOf = async (userId: string) =>
  (
    await s.ctx.db.rows(s.ctx.db.select().from(auditEvents).where(eq(auditEvents.user_id, userId)))
  ).map((a) => a.action);
const account = async (id: string) =>
  (await s.ctx.db.rows(s.ctx.db.select().from(users).where(eq(users.id, id))))[0];

it('H-H1-15: a role change that becomes one only after the first read still asks for the step-up', async () => {
  await boot();
  const bea = await s.addUser({ name: 'Bea', role: 'admin' });
  const tia = await s.addUser({ name: 'Tia' });
  let fired = false;
  const realTx = s.ctx.db.tx.bind(s.ctx.db);
  vi.spyOn(s.ctx.db, 'tx').mockImplementationOnce(async (fn, opts) => {
    fired = true;
    // Bea promotes Tia after Ada's PATCH read Tia as a member (no step-up asked) and before its transaction
    await bea.ok(bea.patch(`/api/people/${tia.userId}`, { role: 'admin', passphrase: PASSPHRASE }));
    return realTx(fn, opts);
  });
  const res = await s.client.patch(`/api/people/${tia.userId}`, {
    role: 'member',
    status: 'disabled',
  });
  expect(fired).toBe(true);
  // Serial order: Bea's promotion first, then Ada's demotion without a passphrase is refused.
  expect(res.status).toBe(403);
  expect(await code(res)).toBe('STEP_UP_REQUIRED');
  expect(await account(tia.userId)).toMatchObject({ role: 'admin', status: 'active' });
  expect((await auditOf(tia.userId)).filter((a) => a === 'account.role_changed')).toHaveLength(1);
  expect(await auditOf(tia.userId)).not.toContain('account.disabled');
});

it('H-H1-11: no reset link is issued for an account disabled while the admin steps up', async () => {
  await boot();
  const tia = await s.addUser({ name: 'Tia' });
  arm(1);
  const asking = s.client.post(`/api/people/${tia.userId}/reset-link`, { passphrase: PASSPHRASE });
  await hold.arrived; // past the 'active' precondition and the passphrase
  expect(hold.n).toBe(0); // the hold fired
  await s.client.ok(s.client.patch(`/api/people/${tia.userId}`, { status: 'disabled' }));
  hold.open();
  const res = await asking;
  // Serial order: the disable first, then the request is refused before anything is written.
  expect(res.status).toBe(422);
  expect(await code(res)).toBe('VALIDATION_FAILED');
  const links = await s.ctx.db.rows(s.ctx.db.select().from(invites));
  expect(links.filter((l) => l.id.includes(tia.userId))).toEqual([]);
  expect(await auditOf(tia.userId)).not.toContain('account.reset_issued');
});

/** Runs `meanwhile` once, just before the next transaction starts: after the operator command read the account. */
function beforeNextTx(meanwhile: () => Promise<unknown>) {
  const fired = { yes: false };
  const realTx = s.ctx.db.tx.bind(s.ctx.db);
  vi.spyOn(s.ctx.db, 'tx').mockImplementationOnce(async (fn, opts) => {
    fired.yes = true;
    await meanwhile();
    return realTx(fn, opts);
  });
  return fired;
}

it('H-H1-12: an operator reset with --make-admin promotes an account demoted after it was read', async () => {
  await boot();
  const tia = await s.addUser({ name: 'Tia', role: 'admin' });
  const fired = beforeNextTx(() =>
    s.client.ok(
      s.client.patch(`/api/people/${tia.userId}`, { role: 'member', passphrase: PASSPHRASE }),
    ),
  );
  const done = await resetAccount(s.ctx, 'tia', 'a new long passphrase', { makeAdmin: true });
  expect(fired.yes).toBe(true);
  // Serial order: the demotion first, so the reset promotes.
  expect(done).toEqual({ promoted: true });
  expect(await account(tia.userId)).toMatchObject({ role: 'admin' });
  expect((await auditOf(tia.userId)).filter((a) => a === 'account.role_changed')).toHaveLength(2);
});

it('H-H1-16: an operator enable of an account the web enabled after it was read writes nothing more', async () => {
  await boot();
  const tia = await s.addUser({ name: 'Tia', status: 'disabled' });
  const fired = beforeNextTx(() =>
    s.client.ok(s.client.patch(`/api/people/${tia.userId}`, { status: 'active' })),
  );
  await enableAccount(s.ctx, 'tia');
  expect(fired.yes).toBe(true);
  // Serial order: the web enable first, then the operator's is a no-op.
  expect(await account(tia.userId)).toMatchObject({ status: 'active' });
  expect((await auditOf(tia.userId)).filter((a) => a === 'account.enabled')).toHaveLength(1);
});

// R1 S1: dispatch read the caller's role and status before the argon2 step-up; a caller who lost them meanwhile gets dispatch's answer.
const takeAway = {
  demoted: async (id: string) =>
    await s.client.ok(
      s.client.patch(`/api/people/${id}`, { role: 'member', passphrase: PASSPHRASE }),
    ),
  disabled: async (id: string) =>
    await s.client.ok(s.client.patch(`/api/people/${id}`, { status: 'disabled' })),
  reset: async (id: string) => {
    const link = await s.client.ok<{ token: string }>(
      s.client.post(`/api/people/${id}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    const owner = s.newClient();
    await owner.get('/api/session');
    await owner.ok(
      owner.post('/api/reset/accept', { token: link.token, passphrase: 'the owner is back in' }),
    );
  },
};
const serial = {
  demoted: [403, 'ADMIN_ONLY'],
  disabled: [401, 'UNAUTHENTICATED'],
  reset: [401, 'UNAUTHENTICATED'],
};
/** Bea, an administrator, sends `send` while her step-up is held; `what` happens to her; then her request goes on. */
async function whileSteppingUp(
  what: keyof typeof takeAway,
  send: (bea: TestClient) => Promise<Response>,
) {
  const bea = await s.addUser({ name: 'Bea', role: 'admin' });
  arm(1);
  const sending = send(bea);
  await hold.arrived; // past dispatch (an active administrator then) and the passphrase
  expect(hold.n).toBe(0); // the hold fired
  await takeAway[what](bea.userId);
  hold.open();
  const res = await sending;
  expect([res.status, await code(res)]).toEqual(serial[what]);
  return bea;
}

for (const what of ['demoted', 'disabled', 'reset'] as const)
  it(`R1 S1: an administrator ${what} during their own step-up does not change a role`, async () => {
    await boot();
    const tia = await s.addUser({ name: 'Tia' });
    await whileSteppingUp(what, (bea) =>
      bea.patch(`/api/people/${tia.userId}`, { role: 'admin', passphrase: PASSPHRASE }),
    );
    expect(await account(tia.userId)).toMatchObject({ role: 'member' });
    expect(await auditOf(tia.userId)).not.toContain('account.role_changed');
  });

it('R1 S1: an administrator demoted during their step-up issues no reset link and leaves the open one alone', async () => {
  await boot();
  const tia = await s.addUser({ name: 'Tia' });
  await s.client.ok(
    s.client.post(`/api/people/${tia.userId}/reset-link`, { passphrase: PASSPHRASE }),
    201,
  );
  await whileSteppingUp('demoted', (bea) =>
    bea.post(`/api/people/${tia.userId}/reset-link`, { passphrase: PASSPHRASE }),
  );
  const links = (await s.ctx.db.rows(s.ctx.db.select().from(invites))).filter((l) =>
    l.id.includes(tia.userId),
  );
  expect(links).toHaveLength(1); // Ada's, still open
  expect(links[0]?.revoked_at).toBeNull();
  expect((await auditOf(tia.userId)).filter((a) => a === 'account.reset_issued')).toHaveLength(1);
});

it('R1 S1: an administrator disabled during their step-up creates no invitation', async () => {
  await boot();
  const bea = await whileSteppingUp('disabled', (b) =>
    b.post('/api/people/invites', { role: 'admin', passphrase: PASSPHRASE }),
  );
  const made = await s.ctx.db.rows(
    s.ctx.db.select().from(invites).where(eq(invites.created_by, bea.userId)),
  );
  expect(made).toEqual([]); // no dead link counted among the open invitations
  expect(await auditOf(bea.userId)).not.toContain('invite.created');
});

it('R1 S1: an administrator demoted during their step-up removes no account', async () => {
  await boot();
  const tia = await s.addUser({ name: 'Tia', status: 'disabled' });
  await whileSteppingUp('demoted', (bea) =>
    bea.request('DELETE', `/api/people/${tia.userId}`, {
      json: { passphrase: PASSPHRASE, confirm: 'tia' },
    }),
  );
  expect(await account(tia.userId)).toMatchObject({ status: 'disabled' });
});

// ADR-0149, lock 'admins': on PostgreSQL (READ COMMITTED) the gate of one process does not order two processes, so the server and
// `seshatctl` could both see another administrator, and both take theirs away. Two contexts on one database stand for the two
// processes. `bothChecked` holds each flow before its first write until the window is proved open: the other flow has checked too
// (the old window, with no lock), or, with the lock, a transaction is seen waiting for it in `pg_locks` (the second flow cannot even
// start). A second flow that comes too late for either ends the hold by the cap and fails `raced()`, with or without the lock.
describe.skipIf(backend !== 'pg')(
  'the last administrator across two processes (lock admins)',
  () => {
    let other: AppContext | undefined;
    afterEach(async () => {
      await other?.db.close();
      other = undefined;
    });

    /** Ada (set up) and Bea, two active administrators, and the second process. */
    async function twoAdmins() {
      await boot();
      const bea = await s.addUser({ name: 'Bea', role: 'admin' });
      other = await otherProcess(s.ctx);
      const ada = await s.ctx.db.row(
        s.ctx.db.select({ id: users.id }).from(users).where(eq(users.username_key, 'ada')),
      );
      if (!ada) throw new Error('no ada');
      return { adaId: ada.id, beaId: bea.userId };
    }

    /** The second operator starts `lateMs` after the first: a flow that comes late must still meet the first one's lock. */
    async function disableBoth(lateMs: number) {
      await twoAdmins();
      const second = other as AppContext;
      const hook = bothChecked([s.ctx.db, second.db], 'admins');
      let settled: PromiseSettledResult<unknown>[];
      try {
        const start = () => disableAccount(second, 'bea');
        settled = await Promise.allSettled([
          disableAccount(s.ctx, 'ada'),
          lateMs ? new Promise((resolve) => setTimeout(resolve, lateMs)).then(start) : start(),
        ]);
      } finally {
        hook.release();
      }
      expect(hook.raced(), `the race was never set up: the hold ended by ${hook.heldUntil()}`).toBe(
        true,
      );
      expect(settled.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
      expect(settled.find((r) => r.status === 'rejected')).toMatchObject({
        reason: { code: 'LAST_ADMIN' },
      });
      expect(await activeAdmins()).toHaveLength(1);
    }

    it('two operators disable the two administrators at once, one in each process: one is refused', () =>
      disableBoth(0));

    it('the second operator starts 1.2 s after the first, while it holds the lock: still one is refused', () =>
      disableBoth(1200));

    it('an administrator disables the other through the people route while the operator disables them: only one goes through', async () => {
      const { beaId } = await twoAdmins();
      const second = other as AppContext;
      const hook = bothChecked([s.ctx.db, second.db], 'admins');
      let settled: PromiseSettledResult<unknown>[];
      try {
        settled = await Promise.allSettled([
          s.client.patch(`/api/people/${beaId}`, { status: 'disabled' }), // Ada disables Bea
          disableAccount(second, 'ada'), // the operator disables Ada
        ]);
      } finally {
        hook.release();
      }
      expect(hook.raced(), `the race was never set up: the hold ended by ${hook.heldUntil()}`).toBe(
        true,
      );
      const [route, operator] = settled;
      const routed = route?.status === 'fulfilled' && (route.value as Response).status === 200;
      expect([routed, operator?.status === 'fulfilled'].filter(Boolean)).toHaveLength(1);
      expect(await activeAdmins()).toHaveLength(1);
    });

    it('two processes remove the two administrators at once: one is refused', async () => {
      const { adaId, beaId } = await twoAdmins();
      const second = other as AppContext;
      const hook = bothChecked([s.ctx.db, second.db], 'admins');
      let settled: PromiseSettledResult<unknown>[];
      try {
        settled = await Promise.allSettled([
          purgeAccount(s.ctx, adaId),
          purgeAccount(second, beaId),
        ]);
      } finally {
        hook.release();
      }
      expect(hook.raced(), `the race was never set up: the hold ended by ${hook.heldUntil()}`).toBe(
        true,
      );
      expect(settled.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
      expect(settled.find((r) => r.status === 'rejected')).toMatchObject({
        reason: { code: 'LAST_ADMIN' },
      });
      expect(await activeAdmins()).toHaveLength(1);
    });
  },
);
