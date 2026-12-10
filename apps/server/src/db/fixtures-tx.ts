// Test helpers for the transaction options (ADR-0149), shared by the `m11-claims` tests of the call sites. Not production code.
import { sql } from 'drizzle-orm';
import { type AppContext, createContext } from '../context.js';
import { createLogger } from '../log.js';
import type { Db, Exec, TxLock, TxOptions } from './exec.js';
import { TX_LOCK_KEYS } from './pg-locks.js';
import { tombstones } from './schema.js';
import { sqliteClient } from './sqlite.js';

/**
 * A second process on the database of a test server: a context of its own that the opener builds from the same
 * configuration, as `seshatctl` does (no server lock on PostgreSQL). On SQLite its busy wait is short, so a lock that the
 * first handle holds fails the second at once instead of after five seconds. Close it with `await other.db.close()`.
 */
export async function otherProcess(ctx: AppContext): Promise<AppContext> {
  const other = await createContext(ctx.config, { log: createLogger('silent') });
  if (other.db.kind === 'sqlite') sqliteClient(other.db).pragma('busy_timeout = 100');
  return other;
}

/** What `probeTx` saw of one outermost transaction. */
export interface Probed {
  readonly opts: TxOptions | undefined;
  /** What the write on the transaction ended with: the `DbError` of a read-only one; the undo marker when the write was allowed. */
  readonly refused: unknown;
}

const UNDO = new Error('probe write allowed: undone');

/** A write on the transaction, inside a savepoint that is never kept: refused, or allowed and undone. */
async function attemptWrite(tx: Exec): Promise<unknown> {
  try {
    await tx.tx(async (inner) => {
      await inner.exec(
        inner.insert(tombstones).values({
          id: 'tx-probe',
          record_type: 'probe',
          record_id: 'tx-probe',
          purged_at: '2026-12-10T00:00:00Z',
          user_id: null,
        }),
      );
      throw UNDO;
    });
  } catch (e) {
    return e;
  }
  return undefined;
}

/**
 * Wraps `db.tx`: after the body of every outermost transaction has returned, and before it ends, tries a write on that same
 * transaction. A read-only one refuses it with `TX_READ_ONLY`, and any other lets it in and takes it back. `seen` is what the
 * calls under test opened, in order: a test asserts its length, so a probe that never ran fails it.
 */
export function probeTx(db: Db): { readonly seen: Probed[]; release(): void } {
  const root = db as unknown as { tx: Db['tx'] };
  const own = Object.hasOwn(root, 'tx');
  const real = root.tx;
  const seen: Probed[] = [];
  let open = false;
  root.tx = (async (fn: (tx: Exec) => Promise<unknown>, opts?: TxOptions) => {
    if (open) return await real.call(root, fn, opts); // a savepoint of the transaction under probe
    open = true;
    try {
      return await real.call(
        root,
        async (tx: Exec) => {
          const out = await fn(tx);
          seen.push({ opts, refused: await attemptWrite(tx) });
          return out;
        },
        opts,
      );
    } finally {
      open = false;
    }
  }) as Db['tx'];
  return {
    seen,
    release: () => {
      if (own) root.tx = real;
      else delete (root as { tx?: Db['tx'] }).tx; // the method of the prototype is the real one again
    },
  };
}

/**
 * Who holds, and who waits for, the advisory lock `key` in the current database, as `pg_locks` shows it (a key is split into
 * `classid` and `objid`, `db/pg-locks.ts`). Run it on a handle that is not behind the transaction under watch.
 */
export async function lockState(
  x: Exec,
  key: bigint,
): Promise<{ granted: number; waiting: number }> {
  const k = BigInt.asUintN(64, key);
  const rows = await x.rawRows<{ granted: boolean }>(
    sql`SELECT granted FROM pg_locks
      WHERE locktype = 'advisory' AND database = (SELECT oid FROM pg_database WHERE datname = current_database())
        AND classid = ${Number(k >> 32n)}::oid AND objid = ${Number(k & 0xffffffffn)}::oid AND objsubid = 1`,
  );
  return {
    granted: rows.filter((r) => r.granted).length,
    waiting: rows.filter((r) => !r.granted).length,
  };
}

/** What ended the hold of `bothChecked`: every flow reached its first write, a transaction was seen waiting for the lock, or the cap. */
export type HeldUntil = 'arrived' | 'waiter' | 'cap';

const nap = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Lets two flows, one in each process, both check before either writes. For the next outermost transaction that writes, on each
 * of `dbs`, the first write waits until the window is proved open: every flow has reached its first write (the old race, with no
 * lock), or, on PostgreSQL, another transaction is seen waiting for the lock `lock` in `pg_locks` (the second flow could not even
 * start, which is what the lock is for). A flow that is too late for either, within `capMs`, ends the hold by the cap: nothing was
 * raced, and `raced()` says so, with or without the lock. A test asserts `raced()`, so a late second flow, a hook that never ran
 * and a lock that was never contended all fail it loudly instead of passing for want of a race.
 *
 * For PostgreSQL tests only. On SQLite the second flow's transaction fails `busy` at `BEGIN IMMEDIATE` and never arrives, so the
 * hold would end by the cap (after `capMs` of timers, which strict mode reports as `TX_YIELDED`) and `raced()` would be false: the
 * SQLite lock is tested with two handles in `tx-options.test.ts` ("lock on SQLite").
 */
export function bothChecked(
  dbs: readonly Db[],
  lock: TxLock,
  capMs = 8000,
): { arrivals(): number; heldUntil(): HeldUntil | undefined; raced(): boolean; release(): void } {
  let arrived = 0;
  let ended: HeldUntil | undefined;
  let over!: () => void;
  const gate = new Promise<void>((resolve) => {
    over = resolve;
  });
  const end = (how: HeldUntil) => {
    ended ??= how;
    over();
  };
  /** Inside the held transaction: its own statements join its frame, so the poll does not queue behind that process's root gate. */
  const hold = async (tx: Exec) => {
    const cap = setTimeout(() => end('cap'), capMs);
    try {
      while (ended === undefined)
        if (tx.kind === 'pg' && (await lockState(tx, TX_LOCK_KEYS[lock])).waiting > 0)
          end('waiter');
        else await Promise.race([gate, nap(25)]);
    } finally {
      clearTimeout(cap);
    }
  };
  const undo: (() => void)[] = [];
  for (const db of dbs) {
    const root = db as unknown as { tx: Db['tx'] };
    const own = Object.hasOwn(root, 'tx');
    const real = root.tx;
    let armed = true;
    let inside = false;
    root.tx = (async (fn: (tx: Exec) => Promise<unknown>, opts?: TxOptions) => {
      if (!armed || inside) return await real.call(root, fn, opts);
      inside = true;
      try {
        return await real.call(
          root,
          async (tx: Exec) => {
            const exec = tx.exec.bind(tx);
            (tx as unknown as { exec: Exec['exec'] }).exec = async (q) => {
              if (armed) {
                armed = false;
                if (++arrived >= dbs.length) end('arrived');
                await hold(tx);
              }
              return await exec(q);
            };
            return await fn(tx);
          },
          opts,
        );
      } finally {
        inside = false;
      }
    }) as Db['tx'];
    undo.push(() => {
      if (own) root.tx = real;
      else delete (root as { tx?: Db['tx'] }).tx;
    });
  }
  return {
    arrivals: () => arrived,
    heldUntil: () => ended,
    raced: () => ended === 'arrived' || ended === 'waiter',
    release: () => undo.forEach((f) => void f()),
  };
}
