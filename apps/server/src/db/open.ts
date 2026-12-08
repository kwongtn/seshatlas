// Opens the database (docs/IMPLEMENTATION.md §6 "Data dir"): private file modes, WAL, foreign keys on, migrations
// applied before the server takes requests. The async `Db` facade (ADR-0138) does the work; `db/sqlite.ts` is the backend.
import { chmodSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from './exec.js';
import { openSqliteDb } from './sqlite.js';

export type { Db, Exec } from './exec.js';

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
export /*@m11*/async function openDb(file: string): Promise<Db> {
  return openSqliteDb(file);
}
