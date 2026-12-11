// The async data-access contract of M11 (ADR-0138, docs/handoffs/m11-contracts.md): what a query helper takes (`Exec`),
// what the application holds (`Db`), and the one error type both backends raise (`DbError`). Types only, plus the error
// class and its predicates: this module imports no driver, so every file of the server may import it.
import type Database from 'better-sqlite3';
import type { SQL } from 'drizzle-orm';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import type * as schema from './schema.js';

type SyncSqlite = BaseSQLiteDatabase<'sync', Database.RunResult, typeof schema>;

/**
 * The Drizzle builder entry points, typed as SQLite for both backends (m11-status decision 4): the table objects are
 * swapped at module load, the static types are not. `db.query`, `$count`, `with` and `batch` are not offered.
 */
export type Builders = Pick<
  SyncSqlite,
  'select' | 'selectDistinct' | 'insert' | 'update' | 'delete'
>;

/** A built statement that yields rows: a select, or an insert, update or delete with `.returning()`. */
export interface RowsQuery<T> {
  all(): T[];
}
/** A built statement read for its first row. */
export interface RowQuery<T> {
  get(): T | undefined;
}
/** Any built statement, run for its effect. */
export interface ExecQuery {
  run(): unknown;
}
/** `changes` is the number of rows the statement inserted, updated or deleted, on both backends. */
export interface Changes {
  changes: number;
}

/**
 * The named transaction locks (ADR-0149), a closed list: a name is added only with its row in the ADR and its key in
 * `db/pg-locks.ts`. The ORDER of this list is the one global order in which a transaction takes several of them (so two
 * processes that take two names can never deadlock); append, never reorder.
 */
export const TX_LOCKS = ['setup', 'admins', 'room'] as const;
export type TxLock = (typeof TX_LOCKS)[number];

/** The options of `tx` (ADR-0149). A savepoint (`tx` inside a transaction) takes them as described on each field. */
export interface TxOptions {
  /**
   * A transaction that only reads, as one snapshot. SQLite: a deferred BEGIN with `query_only`, so a second process can
   * write meanwhile (WAL). PostgreSQL: REPEATABLE READ READ ONLY. A write fails with `TX_READ_ONLY` and dooms it. A nested
   * transaction inherits it; `readOnly: false` inside one is refused; `true` inside a write transaction is ignored (a
   * savepoint cannot be downgraded). In-process writers still queue behind it (one gate, one connection).
   */
  readOnly?: boolean | undefined;
  /**
   * Named locks taken right after BEGIN and before `fn`, in the one global order of `TX_LOCKS`, and released by the end
   * of the transaction. PostgreSQL: `pg_advisory_xact_lock` (the wait is bounded: `55P03`, `busy`), so a check inside the
   * transaction sees every commit that finished before the lock was granted. SQLite: nothing (the write lock of the file is held from BEGIN IMMEDIATE).
   * Refused with `TX_LOCK_READONLY` on a read-only transaction, and with `IN_TX` on a nested one: only the outermost
   * transaction takes locks (a lock taken later, under locks or row locks already held, would escape the global order,
   * and one taken in a savepoint goes back with it).
   */
  lock?: TxLock | readonly TxLock[] | undefined;
}

/** The database or a transaction on it: what every query helper takes. Every execution is a Promise. */
export interface Exec extends Builders {
  readonly kind: 'sqlite' | 'pg';
  /** Replaces `.all()`. */
  rows<T>(q: RowsQuery<T>): Promise<T[]>;
  /** Replaces `.get()`: the first row, or undefined. */
  row<T>(q: RowQuery<T>): Promise<T | undefined>;
  /** Replaces `.run()`. */
  exec(q: ExecQuery): Promise<Changes>;
  /** Replaces `db.all(sql...)`. Raw SQL is for the portable fragments and the named adapters only. */
  rawRows<T = unknown>(q: SQL): Promise<T[]>;
  /** Replaces `db.get(sql...)`. */
  rawRow<T = unknown>(q: SQL): Promise<T | undefined>;
  /** Replaces `db.run(sql...)`. */
  rawExec(q: SQL): Promise<Changes>;
  /**
   * Replaces `.transaction(...)`. Commits when `fn` resolves, rolls back and rethrows the same error when it rejects.
   * Called on a transaction, or anywhere inside a transaction body, it is a SAVEPOINT.
   */
  tx<T>(fn: (tx: Exec) => Promise<T>, opts?: TxOptions): Promise<T>;
}

/** The open database. The operations that used to go through `$client` or a PRAGMA are named methods. */
export interface Db extends Exec {
  /** Waits for everything already queued, then closes. Later calls fail with `DB_CLOSED`. */
  close(): Promise<void>;
  /** `SELECT 1`: rejects with a `DbError` when the database cannot answer. */
  ping(): Promise<void>;
  /**
   * SQLite: `wal_checkpoint(TRUNCATE)`, so purged text does not stay in the write-ahead log; true when the log was emptied. A reader in
   * another process that began earlier (a mirror export, `seshatctl`) holds it back: that is not an error (a purge has committed
   * when this runs), so it answers false, after a short wait, and the facade tries again by itself in the background (the driver's
   * `checkpointRetryMs`: 1 s, 3 s, 10 s, from a timer that does not keep the process alive and ends with `close()`). The caller logs a
   * warning without any value of what was purged. PostgreSQL: nothing to empty, true.
   */
  checkpoint(): Promise<boolean>;
  /** SQLite: a consistent copy of the database into a new file (`VACUUM INTO`). PostgreSQL: refuses (the dump is the backup). */
  backupTo(file: string): Promise<void>;
  /** Problems found by the storage's own checks, as text without values; empty when sound. */
  integrityCheck(): Promise<string[]>;
}

export type DbErrorKind =
  /** A unique index or primary key refused the row. */
  | 'unique'
  | 'foreign_key'
  | 'not_null'
  | 'check'
  /** Contention: the statement may be tried again (SQLITE_BUSY/LOCKED; PostgreSQL serialization failure, deadlock). */
  | 'busy'
  /** The database cannot be reached (PostgreSQL outage). SQLite never yields it. */
  | 'unavailable'
  /**
   * PostgreSQL: the connection was lost after a COMMIT, or a write outside a transaction, was sent, so it may or may not have
   * committed (ADR-0155). Not retryable: a retry may write twice. SQLite never yields it.
   */
  | 'outcome_unknown'
  /** The facade was used against its rules (`TX_*`, `DB_CLOSED`): a bug in the caller, never the data. */
  | 'misuse'
  | 'other';

export interface DbErrorInit {
  kind: DbErrorKind;
  /** The driver's code (`SQLITE_CONSTRAINT_UNIQUE`, SQLSTATE `23505`) or one of the facade's own (`TX_FINISHED`...). */
  code: string;
  backend: 'sqlite' | 'pg';
  message: string;
  table?: string | undefined;
  columns?: readonly string[] | undefined;
  constraint?: string | undefined;
}

/**
 * The only error the data layer raises for a database failure. It names what failed (kind, code, table, columns,
 * constraint) and never carries a bound value: no `cause`, no query text, no parameters, no PostgreSQL `detail`.
 * That is what makes it safe to log (security review S11).
 */
export class DbError extends Error {
  override readonly name = 'DbError';
  readonly kind: DbErrorKind;
  readonly code: string;
  readonly backend: 'sqlite' | 'pg';
  readonly table: string | undefined;
  readonly columns: readonly string[] | undefined;
  /** PostgreSQL: the constraint or index name. SQLite names one only for an expression index or a named CHECK. */
  readonly constraint: string | undefined;

  constructor(init: DbErrorInit) {
    super(init.message);
    this.kind = init.kind;
    this.code = init.code;
    this.backend = init.backend;
    this.table = init.table;
    this.columns = init.columns;
    this.constraint = init.constraint;
  }
}

/** The `DbError` in an error or in its `cause` chain (an `AppError` may wrap one). */
export function dbErrorOf(e: unknown): DbError | undefined {
  for (let err = e, hops = 0; err instanceof Error && hops < 8; err = err.cause, hops++)
    if (err instanceof DbError) return err;
  return undefined;
}

export const isDbError = (e: unknown): e is DbError => e instanceof DbError;
/** Replaces `/UNIQUE constraint failed/.test(e.message)` and `e.code === 'SQLITE_CONSTRAINT_UNIQUE'`. */
export const isUniqueViolation = (e: unknown): boolean => dbErrorOf(e)?.kind === 'unique';
export const isForeignKeyViolation = (e: unknown): boolean => dbErrorOf(e)?.kind === 'foreign_key';
export const isNotNullViolation = (e: unknown): boolean => dbErrorOf(e)?.kind === 'not_null';
export const isCheckViolation = (e: unknown): boolean => dbErrorOf(e)?.kind === 'check';
/** A COMMIT, or a write outside a transaction, that lost its connection: the change may or may not be there; look before a retry. */
export const isOutcomeUnknown = (e: unknown): boolean => dbErrorOf(e)?.kind === 'outcome_unknown';
/** Contention or an outage: the request may be answered `503` and tried again. Never an unknown outcome. */
export const isRetryable = (e: unknown): boolean => {
  const kind = dbErrorOf(e)?.kind;
  return kind === 'busy' || kind === 'unavailable';
};

/**
 * The table whose unique index on exactly `columns` refused a row, or undefined. Replaces parsing
 * `UNIQUE constraint failed: <table>.id` out of the message.
 */
export function uniqueViolationOn(e: unknown, ...columns: string[]): string | undefined {
  const err = dbErrorOf(e);
  if (err?.kind !== 'unique' || !err.table || !err.columns) return undefined;
  const same =
    err.columns.length === columns.length && columns.every((c) => err.columns?.includes(c));
  return same ? err.table : undefined;
}

/** A write inside a read-only transaction (`TX_READ_ONLY`): the one text both backends give for it. */
export const readOnlyWrite = (backend: 'sqlite' | 'pg'): DbError =>
  misuse(backend, 'TX_READ_ONLY', 'A write was attempted inside a read-only transaction.');

/** A use of the facade against its rules. `code` is what a test asserts on. */
export function misuse(
  backend: 'sqlite' | 'pg',
  code:
    | 'TX_FINISHED'
    | 'TX_ABORTED'
    | 'TX_UNFINISHED'
    | 'TX_YIELDED'
    | 'TX_HELD_TOO_LONG'
    | 'IN_TX'
    | 'DB_CLOSED'
    | 'TX_READ_ONLY'
    | 'TX_LOCK_READONLY',
  message: string,
): DbError {
  return new DbError({ kind: 'misuse', code, backend, message });
}
