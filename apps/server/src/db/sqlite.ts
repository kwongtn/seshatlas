// The SQLite side of the `Db` facade (ADR-0138): opens the file the way `db/open.ts` does (private modes, WAL,
// foreign keys, secure delete, migrations) and hands back the async facade over the one better-sqlite3 connection.
// Statements still run synchronously inside; the facade decides when, so that nothing runs inside another caller's
// open transaction.
import { chmodSync, closeSync, openSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';
import type { SQL } from 'drizzle-orm';
import { type BetterSQLite3Database, drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import {
  type Builders,
  type Changes,
  type Db,
  DbError,
  type DbErrorKind,
  type Exec,
  readOnlyWrite,
} from './exec.js';
import { createDb, type Driver } from './facade.js';
import { type TxWatch, watchFromEnv } from './mutex.js';
import { migrationsDir, privateDir } from './open.js';
import * as schema from './schema.sqlite.js';

type Orm = BetterSQLite3Database<typeof schema>;
/** A Drizzle builder in its synchronous SQLite form. */
interface Built {
  all(): unknown[];
  get(): unknown;
  run(): Database.RunResult;
}

const KINDS: [prefix: string, kind: DbErrorKind][] = [
  ['SQLITE_CONSTRAINT_UNIQUE', 'unique'],
  ['SQLITE_CONSTRAINT_PRIMARYKEY', 'unique'],
  ['SQLITE_CONSTRAINT_ROWID', 'unique'],
  ['SQLITE_CONSTRAINT_FOREIGNKEY', 'foreign_key'],
  ['SQLITE_CONSTRAINT_NOTNULL', 'not_null'],
  ['SQLITE_CONSTRAINT_CHECK', 'check'],
  ['SQLITE_BUSY', 'busy'],
  ['SQLITE_LOCKED', 'busy'],
];

/**
 * A better-sqlite3 error becomes a `DbError` with the driver's own message and code. SQLite names the table and
 * columns in the message and never a value, so the message is safe as it stands; the statement text is dropped.
 * Anything that is not a driver error (an `AppError`, a TypeError) comes back unchanged.
 */
export function mapSqliteError(thrown: unknown): unknown {
  // Drizzle wraps the error of a raw `run(sql)` ("Failed to run the query '...'", the driver's as `cause`)
  const e =
    thrown instanceof Error && !(thrown instanceof DbError) ? (thrown.cause ?? thrown) : thrown;
  if (!(e instanceof Database.SqliteError)) return thrown;
  const kind = KINDS.find(([prefix]) => e.code.startsWith(prefix))?.[1] ?? 'other';
  // "UNIQUE constraint failed: t.a, t.b", "NOT NULL constraint failed: t.a", "CHECK constraint failed: name",
  // "UNIQUE constraint failed: index 'name'"
  const what = /constraint failed: (.+)$/.exec(e.message)?.[1];
  const pairs = what?.split(', ').map((p) => /^(\w+)\.(\w+)$/.exec(p));
  const named = pairs?.every((p) => p) ? (pairs as RegExpExecArray[]) : undefined;
  return new DbError({
    kind,
    code: e.code,
    backend: 'sqlite',
    message: e.message,
    table: named?.[0]?.[1],
    columns: named?.map((p) => p[2] as string),
    constraint: named ? undefined : what?.replace(/^index '(.+)'$/, '$1'),
  });
}

const clients = new WeakMap<object, Database.Database>();

/**
 * The raw better-sqlite3 handle, for SQLite-only tests and adapters; throws on a PostgreSQL `Db`. It bypasses the
 * gate: never use it while a transaction may be open, and never in code that must run on both backends.
 */
export function sqliteClient(db: Db | Exec): Database.Database {
  const client = clients.get(db);
  if (!client)
    throw new Error(
      'sqliteClient() needs the SQLite database itself (not PostgreSQL, not a transaction)',
    );
  return client;
}

/** How long a checkpoint waits for a reader (the handle's busy_timeout is 5000): the retries of the facade do the waiting. */
const CHECKPOINT_BUSY_MS = 100;
/** Retries of a checkpoint that a reader held back: 1 s, 3 s, 10 s after it, and then it is left to the next purge's. */
const CHECKPOINT_RETRY_MS = [1000, 3000, 10_000];

function driver(
  client: Database.Database,
  orm: Orm,
  checkpointRetryMs: readonly number[],
): Driver<Orm> {
  const begin = client.prepare('BEGIN IMMEDIATE');
  const beginRead = client.prepare('BEGIN');
  const commit = client.prepare('COMMIT');
  const rollback = client.prepare('ROLLBACK');
  const savepoints: {
    open: Database.Statement;
    release: Database.Statement;
    undo: Database.Statement;
  }[] = [];
  const savepoint = (depth: number) => {
    savepoints[depth] ??= {
      open: client.prepare(`SAVEPOINT s${depth}`),
      release: client.prepare(`RELEASE s${depth}`),
      undo: client.prepare(`ROLLBACK TO s${depth}`),
    };
    return savepoints[depth];
  };
  const changes = (r: Database.RunResult): Changes => ({ changes: r.changes });
  // `readOnly` runs with `PRAGMA query_only = ON` for the length of the transaction. The one connection runs one top-level
  // transaction at a time (the gate), so one flag says whether the pragma is on; every way a transaction ends turns it off.
  let readOnlyTx = false;
  const endReadOnly = () => {
    if (!readOnlyTx) return;
    readOnlyTx = false;
    client.pragma('query_only = OFF');
  };
  return {
    kind: 'sqlite',
    root: orm,
    builders: (s) => s as unknown as Builders,
    all: (_s, q) => (q as Built).all(),
    get: (_s, q) => (q as Built).get(),
    run: (_s, q) => changes((q as Built).run()),
    rawAll: (s, q: SQL) => s.all(q),
    rawGet: (s, q: SQL) => s.get(q),
    rawRun: (s, q: SQL) => changes(s.run(q)),
    // IMMEDIATE takes the write lock at once: a deferred transaction fails with SQLITE_BUSY when it upgrades later.
    // A read-only one is deferred on purpose and takes no write lock: in WAL mode it reads one snapshot while another
    // process writes, which is the point of the option (a long mirror render no longer makes `seshatctl` wait).
    begin: (readOnly) => {
      if (!readOnly) {
        begin.run();
        return orm;
      }
      client.pragma('query_only = ON');
      readOnlyTx = true;
      try {
        beginRead.run();
      } catch (e) {
        endReadOnly();
        throw e;
      }
      return orm;
    },
    // Nothing to take: BEGIN IMMEDIATE holds the write lock of the file from the first statement, so a transaction of
    // another process cannot begin until this one ends. That is what a named lock gives PostgreSQL (ADR-0149).
    lock: () => {},
    commit: () => {
      try {
        commit.run();
      } finally {
        endReadOnly();
      }
    },
    // SQLite ends the transaction itself on some errors (disk full, I/O): then there is nothing left to roll back
    rollback: () => {
      try {
        if (client.inTransaction) rollback.run();
      } finally {
        endReadOnly();
      }
    },
    savepoint: (_s, depth) => {
      savepoint(depth).open.run();
    },
    release: (_s, depth) => {
      savepoint(depth).release.run();
    },
    rollbackTo: (_s, depth) => {
      if (!client.inTransaction) return;
      savepoint(depth).undo.run();
      savepoint(depth).release.run();
    },
    mapError: (e) => {
      const err = mapSqliteError(e);
      // `query_only` says "attempt to write a readonly database": inside a read-only transaction that is our own refusal
      return readOnlyTx && err instanceof DbError && err.code === 'SQLITE_READONLY'
        ? readOnlyWrite('sqlite')
        : err;
    },
    close: () => {
      client.close();
    },
    checkpointRetryMs,
    // A purge runs this right after its commit. Another process that is reading (a mirror render, since the render holds no write
    // lock) makes TRUNCATE wait out the whole busy_timeout, freezing the event loop for 5 s, and then answer busy = 1 without an
    // exception: the purged text stays in the -wal file. So wait only briefly, and say so; the facade retries later. Its last
    // attempt, at close() (the CLI is about to exit), is `patient` and waits the handle's whole busy_timeout.
    checkpoint: (patient = false) => {
      const wait = client.pragma('busy_timeout', { simple: true }) as number;
      client.pragma(`busy_timeout = ${patient ? wait : Math.min(wait, CHECKPOINT_BUSY_MS)}`);
      try {
        const [row] = client.pragma('wal_checkpoint(TRUNCATE)') as { busy: number }[];
        return row?.busy === 0;
      } finally {
        client.pragma(`busy_timeout = ${wait}`);
      }
    },
    backupTo: (file) => {
      client.prepare('VACUUM INTO ?').run(file);
    },
    integrityCheck: () => {
      const broken = (client.pragma('integrity_check') as { integrity_check: string }[])
        .map((r) => r.integrity_check)
        .filter((line) => line !== 'ok');
      const orphans = (
        client.pragma('foreign_key_check') as { table: string; parent: string }[]
      ).map((r) => `foreign key: a row of ${r.table} points at no row of ${r.parent}`);
      return [...broken, ...new Set(orphans)];
    },
  };
}

export type SqliteOptions = TxWatch & {
  /** Tests: the waits before each retry of a checkpoint that a reader held back, in milliseconds. Default 1 s, 3 s, 10 s. */
  checkpointRetryMs?: readonly number[] | undefined;
};

/** `:memory:` or a file created 0600 (SQLite gives -wal/-shm the same mode). Migrations run before it resolves. */
export async function openSqliteDb(file: string, opts: SqliteOptions = {}): Promise<Db> {
  if (file !== ':memory:') {
    privateDir(dirname(file));
    closeSync(openSync(file, 'a', 0o600));
    chmodSync(file, 0o600);
  }
  const client = new Database(file);
  try {
    client.pragma('journal_mode = WAL');
    client.pragma('foreign_keys = ON');
    client.pragma('synchronous = NORMAL');
    client.pragma('busy_timeout = 5000');
    // Purge is a hard delete: freed pages are zeroed, and FTS5 removes a deleted row's tokens from its
    // index segments instead of only marking them deleted (both would keep the text recoverable).
    client.pragma('secure_delete = ON');
    const orm = drizzle({ client, schema });
    migrate(orm, { migrationsFolder: migrationsDir() });
    for (const fts of ['readings_fts', 'entities_fts'])
      client.exec(`INSERT INTO ${fts}(${fts}, rank) VALUES('secure-delete', 1)`);
    const db = createDb(
      driver(client, orm, opts.checkpointRetryMs ?? CHECKPOINT_RETRY_MS),
      watchFromEnv(opts),
    );
    clients.set(db, client);
    return db;
  } catch (e) {
    client.close();
    throw e;
  }
}
