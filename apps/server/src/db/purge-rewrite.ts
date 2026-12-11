// What a purge does after its delete has committed, on PostgreSQL (ADR-0157, M11.5; the owner's decision of 2026-12-09, status decision 2):
// rewrite the tables it touched with a plain REPACK, so the deleted text leaves the heap, the TOAST table and the indexes
// (docs/handoffs/m11-pg19-facts.md section 5). SQLite empties its write-ahead log in `Db.checkpoint()` instead; this does nothing there.
//
//  - REPACK, not VACUUM FULL (deprecated in 19) and not REPACK (CONCURRENTLY): that one is not MVCC-safe, spools changed rows in plaintext
//    files and needs a replication slot. The plain form holds ACCESS EXCLUSIVE on one table at a time, for as long as the rewrite takes.
//  - One table per transaction, with `lock_timeout` set local to it: a single-table REPACK may run in a transaction block (the PostgreSQL 19
//    documentation names the no-table form, ANALYZE and CONCURRENTLY as the ones that may not; checked on 19.0), and a transaction is the one
//    way the facade gives a statement a connection of its own to set it on. The old files are unlinked at that COMMIT.
//  - An older snapshot defeats a rewrite: a session whose snapshot predates the purge keeps the deleted rows, and the rewrite copies them into
//    the new file. So the rewrite looks first, in `pg_stat_activity`, `pg_prepared_xacts` and `pg_replication_slots`, for anything that holds
//    the horizon older than the moment of the call; while there is one it does not rewrite (that would stop the server for nothing) and says so.
//  - The purge has committed, so none of this is an error of the purge: a held-back or failed rewrite answers `done: false`, the caller logs
//    a warning that carries no value and no table (REWRITE_HELD), and the rewrite is tried again after 1 s, 3 s and 10 s (as SQLite's
//    checkpoint is) and by the next purge. Three failures are the exception, because waiting changes none of them and a retry would only repeat
//    the cost: a login without the MAINTAIN privilege (42501), a time limit of the database that stops the statement (57014) and a full disk
//    (53100). A rewrite that a time limit stops after minutes would stop the server for as long on every retry; a full disk would take a
//    retry's WAL from the volume that is already full, and a full WAL volume stops the whole database (ADR-0157, decision 6). Each has its own
//    warning, which says what to change, and only the next purge tries again. The table stays owed and the attempt goes on with the others,
//    once each (review R6, S1): what stops one table says nothing of the next, and a stuck table of an older purge must not keep this purge's
//    own tables from being rewritten. A time limit costs its wait once per table it stops, in every attempt that reaches it.
import { clearTimeout, setTimeout } from 'node:timers';
import { sql } from 'drizzle-orm';
import { type Db, type DbError, dbErrorOf } from './exec.js';
import { PURGE_TABLE_NAMES, PURGE_TABLES, type PurgeTable } from './purge-tables.js';

// The real timers, held from module load so that a test's fake timers do not reach the retries (as in db/facade.ts).
const later = setTimeout;
const cancel = clearTimeout;

/**
 * How long one rewrite waits for the lock of a table (ACCESS EXCLUSIVE) before it gives up. The wait holds the process's whole gate, so every
 * request of the server stands still behind it: SQLite's checkpoint waits 100 ms for the same reason. A statement of another session that
 * takes a lock on the table (an operator's query, `seshatctl`) is over within this; a reader that holds it for longer (an export) is
 * what the retries are for. An attempt stops at the first table it cannot lock, so it waits once, never once per table.
 */
export const LOCK_TIMEOUT_MS = 2000;
/** Milliseconds before each retry of a rewrite that was held back or failed: the schedule of SQLite's checkpoint. */
export const RETRY_MS: readonly number[] = [1000, 3000, 10_000];

export type RewriteReason =
  /** A session holds a snapshot older than the purge (or a prepared transaction, or a replication slot does): nothing was rewritten. */
  | 'snapshot'
  /** Another session holds a lock on a table and the wait ran out. */
  | 'lock'
  /** The login may not rewrite the tables (SQLSTATE 42501): REPACK needs the MAINTAIN privilege on a table or its ownership. */
  | 'privilege'
  /** A time limit of the database stopped the statement (57014: the operator's `statement_timeout`, or a cancel): the next try takes as long. */
  | 'timeout'
  /** The disk is full (53100): the new files need free space of about the largest table with its indexes, one table at a time. */
  | 'disk'
  /** The statement failed otherwise (the connection, an invalid index): see `code`. */
  | 'error';

/** The reason of a failed statement, by its SQLSTATE alone: a message could carry a value. */
export function reasonOf(code: string | undefined): RewriteReason {
  switch (code) {
    case '55P03':
      return 'lock';
    case '42501':
      return 'privilege';
    case '57014':
      return 'timeout';
    case '53100':
      return 'disk';
    default:
      return 'error';
  }
}

/**
 * Whether a retry can end differently from the attempt that gave `reason`. A privilege that is missing, a time limit and a full disk fail the
 * same way again, at the same cost (a rewrite that runs for a minute and is stopped has stopped the whole server for that minute): no retry
 * is started for them, and the table stays owed to the next purge.
 */
export function retryHelps(reason: RewriteReason): boolean {
  return reason !== 'privilege' && reason !== 'timeout' && reason !== 'disk';
}

/**
 * `done`: every table the call owed is rewritten, and nothing older than the purge could have kept a copy: the current files of those tables
 * and their indexes hold none of the purged text. SQLite: always done (nothing here; `Db.checkpoint()` is its rewrite). Not done: `reason`
 * says why and `code` is the SQLSTATE of a failed statement, never a value and never a name.
 */
export type RewriteResult = { done: true } | { done: false; reason: RewriteReason; code?: string };
type Failed = Extract<RewriteResult, { done: false }>;

/**
 * What the caller logs when `done` is false, one fixed sentence per reason: nothing of what was purged, no table, no value. It says what is
 * true: the purge has committed, purged text is still in the files of a table (every line but `snapshot` says: of this purge or of an earlier
 * one, in at least one table), and what will happen next. scripts/docker-pg-smoke.mjs matches the words "is still in the files of".
 */
export const REWRITE_HELD: Record<RewriteReason, string> = {
  snapshot:
    'the purged text is still in the files of the touched tables: another database session holds an older snapshot (an export, a report, an open transaction). The tables are rewritten again shortly, and by the next purge, once it has ended',
  lock: 'purged text (of this purge or of an earlier one) is still in the files of at least one table: another database session holds a lock on it. The tables are rewritten again shortly, and by the next purge',
  privilege:
    'purged text (of this purge or of an earlier one) is still in the files of at least one table: the database login this server uses lacks the MAINTAIN privilege on it, so it may not rewrite it (see docs/POSTGRES.md). Grant it, and the next purge rewrites the tables',
  timeout:
    'purged text (of this purge or of an earlier one) is still in the files of at least one table: a time limit of the database (statement_timeout) stopped its rewrite before it finished. Raise or lift the limit for the database login this server uses (see docs/POSTGRES.md); the next purge rewrites the tables',
  disk: 'purged text (of this purge or of an earlier one) is still in the files of at least one table: the database ran out of disk space while it rewrote it. Free space on the volume of the data directory, and on the volume of the write-ahead log if it has one of its own: when that one is full the whole database stops (see docs/POSTGRES.md). The next purge rewrites the tables',
  error:
    'purged text (of this purge or of an earlier one) is still in the files of at least one table: its rewrite failed (the code is in the log line). The tables are rewritten again shortly, and by the next purge',
};
export const RETRY_DONE =
  'the tables of an earlier purge are rewritten now: nothing older holds the purged text any more';
export const RETRY_GAVE_UP =
  'the tables of an earlier purge are still not rewritten and keep the purged text; the next purge tries again, and a restart forgets them (the owner of the database can rewrite them with REPACK: the tables of each purge are listed in db/purge-tables.ts, ADR-0157)';

export interface RewriteOptions {
  /** The lock wait of one table, in milliseconds. Default `LOCK_TIMEOUT_MS`. */
  lockTimeoutMs?: number | undefined;
  /** Tests: the waits before each retry. Default `RETRY_MS`. `[]` turns the retries off. */
  retryMs?: readonly number[] | undefined;
  /** Where the retries report what became of them (the first attempt is the caller's to report from `done`). */
  log?: { info(message: string): void; warn(message: string): void } | undefined;
}

/** What one database owes: the tables still to rewrite and the horizon they are to be checked against. */
interface Owed {
  /** The tables not yet rewritten, each with the number of the call that last owed it. */
  tables: Map<PurgeTable, number>;
  /** Counts the calls: an attempt clears a table only if no later call owed it after the attempt began. */
  epoch: number;
  /** The xid that the horizon of every session is compared with: the next xid at the latest call, as text. */
  bound: string;
  /** One attempt at a time per database: a call and a retry never rewrite the same table at once. */
  tail: Promise<unknown>;
  /** The retries under way, the next wait of their schedule (a purge that fails starts it again), and whether someone waits for them. */
  chain: Promise<void> | undefined;
  step: number;
  timer: ReturnType<typeof later> | undefined;
  settling: boolean;
}
const owing = new WeakMap<Db, Owed>();

function owedBy(db: Db): Owed {
  let o = owing.get(db);
  if (!o) {
    o = {
      tables: new Map(),
      epoch: 0,
      bound: '',
      tail: Promise.resolve(),
      chain: undefined,
      step: 0,
      timer: undefined,
      settling: false,
    };
    owing.set(db, o);
  }
  return o;
}

/**
 * Sessions, prepared transactions and replication slots that hold the horizon at or before `bound` (an xid): a snapshot older than the
 * purge. `backend_xmin` and `backend_xid` of every session are visible to every role (a session of another role shows nothing else), so
 * no privilege is needed. Another database does not hold this one's rows back (checked); a walsender with `hot_standby_feedback` has no
 * database, and does. A session is never skipped for its name: a background process has no user name, and an autovacuum worker that is
 * running an ANALYZE holds a snapshot all that time, so a `REPACK` that starts meanwhile copies the deleted rows into the new file (review
 * R5, B1, checked). A process with no horizon has no `backend_xmin` and no `backend_xid`, and drops out by itself. The price: a lazy
 * autovacuum VACUUM (which `REPACK` ignores) is counted too, a `snapshot` that the retries absorb unless it outlasts them (ADR-0157, 5).
 */
async function holders(db: Db, bound: string): Promise<number> {
  const row = await db.rawRow<{ n: number }>(sql`
    SELECT (SELECT count(*) FROM pg_stat_activity a
             WHERE a.pid <> pg_backend_pid()
               AND (a.datname = current_database() OR a.datname IS NULL)
               AND (age(a.backend_xmin) > age(${bound}::xid) OR age(a.backend_xid) > age(${bound}::xid)))
         + (SELECT count(*) FROM pg_prepared_xacts p
             WHERE p.database = current_database() AND age(p.transaction) > age(${bound}::xid))
         + (SELECT count(*) FROM pg_replication_slots s
             WHERE age(s.xmin) > age(${bound}::xid)) AS n`);
  return row?.n ?? 0;
}

/** The next xid to be assigned, as text: every session whose snapshot was taken before the purge committed holds an xid before it. */
async function horizon(db: Db): Promise<string> {
  const row = await db.rawRow<{ bound: string }>(
    sql`SELECT pg_snapshot_xmax(pg_current_snapshot())::xid::text AS bound`,
  );
  if (!row) throw new Error('purge rewrite: the server gave no horizon');
  return row.bound;
}

/**
 * One table, one transaction: `lock_timeout` is set local to it (the smaller of ours and the operator's own; 0 is none) and the rewrite
 * is the next statement. The identifier comes from `PURGE_TABLE_NAMES`, nothing else.
 */
async function repack(db: Db, table: PurgeTable, lockMs: number): Promise<void> {
  await db.tx(async (tx) => {
    await tx.rawExec(
      sql`SELECT set_config('lock_timeout',
            (CASE WHEN setting::bigint > 0 AND setting::bigint < ${lockMs}::bigint THEN setting::bigint ELSE ${lockMs}::bigint END)::text || 'ms',
            true)
          FROM pg_settings WHERE name = 'lock_timeout'`,
    );
    await tx.rawExec(sql`REPACK ${sql.identifier(table)}`);
  });
}

/** The database's own failure in `e`: the purge has committed, so it is a result of the rewrite. Undefined for a closed database or a bug. */
function failure(e: unknown): DbError | undefined {
  const err = dbErrorOf(e);
  return err && err.kind !== 'misuse' ? err : undefined;
}

/**
 * One attempt over everything owed. Resolves; it throws only for what is not the database's failure (a closed database, a bug).
 *
 * The tables of the newest call come first, the older debt after them, each group in `PURGE_TABLES.person` order: what a person has just
 * asked to be gone is rewritten before a debt that may be stuck. A table that fails in a way waiting does not change (`retryHelps` false:
 * no privilege, a time limit, a full disk) stays owed and the attempt goes on with the others, once: the same table is not tried again in
 * it. A failure that waiting can end (a snapshot, a lock, anything else) stops the attempt at once, as before: the next try is soon. The
 * answer is the first failure of the first kind, if there was one, even when a failure of the second ended the attempt: no retry chain
 * starts then, because each retry would meet the stuck table and pay its limit again (review R6, S1).
 */
async function attempt(db: Db, o: Owed, lockMs: number): Promise<RewriteResult> {
  const epoch = o.epoch;
  // `person` is every table a purge can list, and so the order of a merged rewrite: purge-tables.test.ts fails when a kind names a table it lacks
  // (such a table would stay owed for good, and this attempt would still answer done)
  const todo = PURGE_TABLES.person
    .filter((t) => o.tables.has(t))
    .sort((a, b) => (o.tables.get(b) ?? 0) - (o.tables.get(a) ?? 0)); // a stable sort: the tables of one call keep their order
  if (!todo.length) return { done: true };
  let stuck: Failed | undefined;
  try {
    if (!o.bound) o.bound = await horizon(db); // '' when the server did not answer at the purge: any moment after it will do
    if ((await holders(db, o.bound)) > 0) return { done: false, reason: 'snapshot' };
  } catch (e) {
    const err = failure(e);
    if (!err) throw e;
    return { done: false, reason: reasonOf(err.code), code: err.code };
  }
  for (const table of todo) {
    try {
      await repack(db, table, lockMs);
    } catch (e) {
      const err = failure(e);
      if (!err) throw e;
      const failed: Failed = { done: false, reason: reasonOf(err.code), code: err.code };
      if (retryHelps(failed.reason)) return stuck ?? failed;
      stuck ??= failed; // the table stays owed; the next purge tries it again
      continue;
    }
    if ((o.tables.get(table) ?? 0) <= epoch) o.tables.delete(table);
  }
  return stuck ?? { done: true }; // a table that a later call owed meanwhile stays owed: that call's attempt is queued behind this one
}

function enqueue(db: Db, o: Owed, lockMs: number): Promise<RewriteResult> {
  const run = o.tail.then(() => attempt(db, o, lockMs));
  o.tail = run.catch(() => undefined);
  return run;
}

/** The retries: one chain per database, ended by a rewrite that is done, by the schedule, or by a closed database. */
function mend(db: Db, o: Owed, opts: RewriteOptions, lockMs: number): void {
  const waits = opts.retryMs ?? RETRY_MS;
  o.step = 0; // a purge that was just held back starts the schedule again, whether a chain is under way or not
  if (o.chain || !waits.length) return;
  o.chain = (async () => {
    while (o.step < waits.length) {
      const wait = waits[o.step++] ?? 0;
      await new Promise<void>((resolve) => {
        const timer = later(resolve, wait);
        o.timer = timer;
        if (!o.settling) timer.unref(); // a server must not stay up for a retry
      });
      let result: RewriteResult;
      try {
        result = await enqueue(db, o, lockMs);
      } catch {
        return; // the database was closed meanwhile: the chain ends with it
      }
      if (result.done) {
        opts.log?.info(RETRY_DONE);
        return;
      }
      if (!retryHelps(result.reason)) {
        opts.log?.warn(REWRITE_HELD[result.reason]); // the chain ends here, and says what to change
        return;
      }
    }
    opts.log?.warn(RETRY_GAVE_UP);
  })().finally(() => {
    o.chain = undefined;
    o.timer = undefined;
  });
}

/**
 * Rewrites `tables` (a list of `PURGE_TABLES`) after a purge has committed. PostgreSQL only: SQLite answers `done` at once. Never inside a
 * transaction (as `Db.checkpoint()`): a purge that has not committed has nothing to rewrite, and a rewrite that claims it has would lie.
 * It does not throw for the database's own failures: they come back as `done: false` with a `reason`, because the purge is already done.
 */
export async function rewriteAfterPurge(
  db: Db,
  tables: readonly PurgeTable[],
  opts: RewriteOptions = {},
): Promise<RewriteResult> {
  for (const t of tables)
    if (!PURGE_TABLE_NAMES.has(t))
      throw new TypeError(
        'rewriteAfterPurge: a table that is in no purge list (db/purge-tables.ts)',
      );
  const lockMs = opts.lockTimeoutMs ?? LOCK_TIMEOUT_MS;
  if (!Number.isInteger(lockMs) || lockMs < 1)
    throw new TypeError('rewriteAfterPurge: lockTimeoutMs must be a whole number of milliseconds');
  if (db.kind !== 'pg') return { done: true };
  await db.checkpoint(); // refused inside a transaction (IN_TX), as on SQLite; a no-op on PostgreSQL, so it costs nothing else
  const o = owedBy(db);
  o.epoch += 1;
  for (const t of tables) o.tables.set(t, o.epoch);
  o.bound = await horizon(db).catch((e: unknown) => {
    if (!failure(e)) throw e;
    return ''; // the attempt below asks again, and says why it cannot
  });
  const result = await enqueue(db, o, lockMs);
  if (!result.done && retryHelps(result.reason)) mend(db, o, opts, lockMs);
  return result;
}

/**
 * Resolves when the retries of `db` are over (the rewrite is done, the schedule ran out, or the database closed), and keeps the process
 * alive until then: for `seshatctl`, which would otherwise exit before the first retry. A server never calls it.
 */
export async function rewriteSettled(db: Db): Promise<void> {
  const o = owing.get(db);
  if (!o?.chain) return;
  o.settling = true;
  o.timer?.ref();
  await o.chain;
}

/** Tests: forget the retries of a database (the timer too), so that nothing of one test runs into the next. */
export function forgetRewrites(db: Db): void {
  const o = owing.get(db);
  if (o?.timer) cancel(o.timer);
  owing.delete(db);
}
