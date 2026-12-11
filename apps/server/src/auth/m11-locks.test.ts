// M11.4 (ADR-0155): the account flows that must not interleave with another PROCESS on PostgreSQL. In one process the gate
// orders them; across two (the server and `seshatctl`, both without a lock of their own) only a named transaction lock does
// (ADR-0149). Two contexts on one database stand for the two processes; `bothChecked` holds each flow before its first write
// until the window is proved open, and every test asserts that it was (`raced()`).
import { eq, inArray } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppContext } from '../context.js';
import { backend } from '../db/backend.js';
import { DbError, type Exec } from '../db/exec.js';
import { bothChecked, otherProcess } from '../db/fixtures-tx.js';
import { invites, users } from '../db/schema.js';
import { enableAccount } from '../people/cli.js';
import { type TestServer, testServer } from '../test/harness.js';
import { bootAccounts } from './accounts.js';

let s: TestServer | undefined;
let other: AppContext | undefined;
afterEach(async () => {
  await other?.db.close();
  other = undefined;
  await s?.close();
  s = undefined;
});

const activeCount = async (db: Exec) =>
  (await db.rows(db.select({ id: users.id }).from(users).where(eq(users.status, 'active')))).length;
const openInvites = async (db: Exec) =>
  (await db.rows(db.select({ id: invites.id }).from(invites))).length;

/** A rejected flow's code: an AppError thrown by a function, or the problem of a route. */
async function refusal(r: PromiseSettledResult<unknown>): Promise<string | undefined> {
  if (r.status === 'rejected') return (r.reason as { code?: string }).code;
  const res = r.value;
  if (res instanceof Response && res.status !== 200 && res.status !== 201)
    return ((await res.json()) as { code: string }).code;
  return undefined;
}

describe.skipIf(backend !== 'pg')('SESHATLAS_MAX_USERS across two processes (lock room)', () => {
  /** Ada (set up, admin), the disabled accounts named, a cap of 2, and the second process. */
  async function boot(disabled: string[]) {
    s = await testServer({ SESHATLAS_MAX_USERS: '2' });
    await s.client.setup('Ada');
    const ids: Record<string, string> = {};
    for (const name of disabled) ids[name] = (await s.addUser({ name, status: 'disabled' })).userId;
    other = await otherProcess(s.ctx);
    other.clock = s.ctx.clock; // the same instant in both processes, so an open invitation is open to both
    return { server: s, second: other, ids };
  }

  /** Runs the two flows under the hold; exactly one may take the last place. */
  async function oneTakesTheRoom(
    server: TestServer,
    second: AppContext,
    flows: () => Promise<unknown>[],
  ) {
    const hook = bothChecked([server.ctx.db, second.db], 'room');
    let settled: PromiseSettledResult<unknown>[];
    try {
      settled = await Promise.allSettled(flows());
    } finally {
      hook.release();
    }
    expect(hook.raced(), `the race was never set up: the hold ended by ${hook.heldUntil()}`).toBe(
      true,
    );
    const codes = await Promise.all(settled.map(refusal));
    expect(codes.filter((c) => c !== undefined)).toEqual(['MAX_USERS_REACHED']);
    expect((await activeCount(server.ctx.db)) + (await openInvites(server.ctx.db))).toBe(2);
  }

  it('the people route enables one account while the operator enables another: one is refused', async () => {
    const { server, second, ids } = await boot(['Bea', 'Cid']);
    await oneTakesTheRoom(server, second, () => [
      server.client.patch(`/api/people/${ids.Bea}`, { status: 'active' }),
      enableAccount(second, 'cid'),
    ]);
  });

  it('an administrator invites while the operator enables an account: one is refused', async () => {
    const { server, second } = await boot(['Bea']);
    await oneTakesTheRoom(server, second, () => [
      server.client.post('/api/people/invites', { role: 'member' }),
      enableAccount(second, 'bea'),
    ]);
  });
});

describe.skipIf(backend !== 'pg')(
  'legacy accounts named at boot by two processes (lock setup)',
  () => {
    it('the server and seshatctl start at once on accounts without a username: each gets the name of serial order', async () => {
      s = await testServer();
      await s.client.setup('Ada');
      const bob = (await s.addUser({ name: 'Bob' })).userId;
      const ada = (await s.addUser({ name: 'Ada' })).userId; // `ada-2`, after the first Ada
      // what a database from before usernames holds: accounts without one, named at the next start
      await s.ctx.db.exec(
        s.ctx.db
          .update(users)
          .set({ username: null, username_key: null })
          .where(inArray(users.id, [bob, ada])),
      );
      other = await otherProcess(s.ctx);
      const hook = bothChecked([s.ctx.db, other.db], 'setup');
      let settled: PromiseSettledResult<unknown>[];
      try {
        settled = await Promise.allSettled([bootAccounts(s.ctx), bootAccounts(other)]);
      } finally {
        hook.release();
      }
      expect(hook.raced(), `the race was never set up: the hold ended by ${hook.heldUntil()}`).toBe(
        true,
      );
      expect(settled.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
      const named = await s.ctx.db.rows(
        s.ctx.db
          .select({ id: users.id, username: users.username, key: users.username_key })
          .from(users)
          .where(inArray(users.id, [bob, ada])),
      );
      expect(Object.fromEntries(named.map((r) => [r.id, [r.username, r.key]]))).toEqual({
        [bob]: ['bob', 'bob'],
        [ada]: ['ada-2', 'ada-2'],
      });
    });
  },
);

describe('an invitation accept that meets a busy room lock (review R4 N1)', () => {
  it('is a 503 that does not count against the link throttle: the good link is never told to wait', async () => {
    s = await testServer();
    await s.client.setup('Ada');
    const server = s;
    const { token } = await server.client.ok<{ token: string }>(
      server.client.post('/api/people/invites', { role: 'member' }),
      201,
    );
    const body = {
      token,
      username: 'newcomer',
      display_name: 'Newcomer',
      passphrase: 'yet another long passphrase',
    };
    const accept = async () => {
      const c = server.newClient();
      await c.get('/api/session');
      return (await c.post('/api/invites/accept', body)).status;
    };
    // what PostgreSQL answers when `import mirror --as` holds the lock past the bounded wait
    const busy = new DbError({ kind: 'busy', code: '55P03', backend: 'pg', message: 'busy' });
    const answers: number[] = [];
    // three failures are free: a fourth that counted would be told to wait (429)
    for (let i = 0; i < 4; i++) {
      const spy = vi.spyOn(server.ctx.db, 'tx').mockRejectedValueOnce(busy);
      answers.push(await accept());
      spy.mockRestore();
    }
    expect(answers).toEqual([503, 503, 503, 503]);
    expect(await accept()).toBe(201);
  });
});
