// Opens the SQLite database (docs/IMPLEMENTATION.md §6 "Data dir"): private file modes, WAL,
// foreign keys on, migrations applied before the server takes requests.
import { chmodSync, closeSync, existsSync, mkdirSync, openSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { type BetterSQLite3Database, drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import * as schema from './schema.js';

export type Db = BetterSQLite3Database<typeof schema> & { $client: Database.Database };
/** The database or a transaction on it: what query helpers take. */
export type Exec = BaseSQLiteDatabase<'sync', Database.RunResult, typeof schema>;

const here = dirname(fileURLToPath(import.meta.url));

/** `drizzle/` next to the source tree (tsx) or next to the bundle (dist). */
export function migrationsDir(): string {
  const candidates = [
    process.env.SESHATLAS_MIGRATIONS_DIR,
    join(here, '../../drizzle'),
    join(here, 'drizzle'),
  ].filter((p): p is string => !!p);
  const found = candidates.find((p) => existsSync(join(p, 'meta/_journal.json')));
  if (!found) throw new Error(`Migrations not found (looked in ${candidates.join(', ')})`);
  return found;
}

/** Creates a directory (and parents) readable only by the owner. */
export function privateDir(path: string): void {
  mkdirSync(path, { recursive: true, mode: 0o700 });
  chmodSync(path, 0o700);
}

/** `:memory:` for tests; otherwise a file created 0600 (SQLite gives -wal/-shm the same mode). */
export function openDb(file: string): Db {
  if (file !== ':memory:') {
    privateDir(dirname(file));
    closeSync(openSync(file, 'a', 0o600));
    chmodSync(file, 0o600);
  }
  const client = new Database(file);
  client.pragma('journal_mode = WAL');
  client.pragma('foreign_keys = ON');
  client.pragma('synchronous = NORMAL');
  client.pragma('busy_timeout = 5000');
  // Purge is a hard delete: freed pages are zeroed, and FTS5 removes a deleted row's tokens from its
  // index segments instead of only marking them deleted (both would keep the text recoverable).
  client.pragma('secure_delete = ON');
  const db = drizzle({ client, schema });
  migrate(db, { migrationsFolder: migrationsDir() });
  for (const fts of ['readings_fts', 'entities_fts'])
    client.exec(`INSERT INTO ${fts}(${fts}, rank) VALUES('secure-delete', 1)`);
  return db;
}
