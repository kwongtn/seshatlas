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
} from './exec.js';
import { createDb, type Driver } from './facade.js';
import type { TxWatch } from './mutex.js';
import { migrationsDir, privateDir } from './open.js';
import * as schema from './schema.js';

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

function driver(client: Database.Database, orm: Orm): Driver<Orm> {
  const begin = client.prepare('BEGIN IMMEDIATE');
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
    // IMMEDIATE takes the write lock at once: a deferred transaction fails with SQLITE_BUSY when it upgrades later
    begin: () => {
      begin.run();
      return orm;
    },
    commit: () => {
      commit.run();
    },
    // SQLite ends the transaction itself on some errors (disk full, I/O): then there is nothing left to roll back
    rollback: () => {
      if (client.inTransaction) rollback.run();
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
    mapError: mapSqliteError,
    close: () => {
      client.close();
    },
    checkpoint: () => {
      client.pragma('wal_checkpoint(TRUNCATE)');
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

export type SqliteOptions = TxWatch;

/** Test hooks (docs/handoffs/m11-contracts.md section 4.5): an explicit option wins over the environment. */
function watchFromEnv(opts: SqliteOptions): TxWatch {
  const failMs = Number(process.env.SESHATLAS_TX_FAIL_MS);
  return {
    ...opts,
    txFailMs: opts.txFailMs ?? (failMs > 0 ? failMs : undefined),
    txStrict: opts.txStrict ?? process.env.SESHATLAS_TX_STRICT === '1',
  };
}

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
    const db = createDb(driver(client, orm), watchFromEnv(opts));
    clients.set(db, client);
    return db;
  } catch (e) {
    client.close();
    throw e;
  }
}
