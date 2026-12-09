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
