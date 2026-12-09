// Test helpers for the transaction options (ADR-0149), shared by the `m11-claims` tests of the call sites. Not production code.
import { type AppContext, createContext } from '../context.js';
import { createLogger } from '../log.js';
import type { Db, Exec, TxOptions } from './exec.js';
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
 * Lets two flows, one in each process, both check before either writes. For the next outermost transaction that writes, on
 * each of `dbs`, the first write waits until every one of them has reached its first write, or until `ms` have passed. A flow
 * that cannot start its transaction (it waits for a lock) never arrives, so the other one waits out `ms` and goes on alone.
 * `arrivals()` is how many reached their first write: a test asserts it, so a hook that never ran fails the test.
 */
export function bothChecked(
  dbs: readonly Db[],
  ms = 1000,
): { arrivals(): number; release(): void } {
  let arrived = 0;
  let go!: () => void;
  const gate = new Promise<void>((resolve) => {
    go = resolve;
  });
  const wait = async () => {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, ms);
    });
    await Promise.race([gate, late]);
    clearTimeout(timer);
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
                if (++arrived >= dbs.length) go();
                await wait();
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
  return { arrivals: () => arrived, release: () => undo.forEach((f) => void f()) };
}
