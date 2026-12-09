// Opens the database (docs/IMPLEMENTATION.md §6 "Data dir"): private file modes, WAL, foreign keys on, migrations
// applied before the server takes requests. The async `Db` facade (ADR-0138) does the work; `db/sqlite.ts` is the backend.
// `openDb(config, paths, log)` is the one opener of the server and of seshatctl: it opens what the configuration names
// and applies the boot guards of ADR-0148 first; `openDb(file)` is the bare SQLite open of tests and scripts.
import { chmodSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Config } from '../config.js';
import type { Paths } from '../context.js';
import type { Logger } from '../log.js';
import { assertBackend } from './backend.js';
import type { Db } from './exec.js';
import { openSqliteDb } from './sqlite.js';
import { assertNotLeftOnPostgres, type StorageOptions } from './storage-guards.js';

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

type OpenArgs =
  | [file: string]
  | [config: Config, paths: Paths, log: Logger, options?: StorageOptions | undefined];

/**
 * `openDb(file)`: SQLite at `file` (`:memory:` for tests, otherwise created 0600; SQLite gives -wal/-shm the same mode),
 * no boot guards. `openDb(config, paths, log, options)`: the database `config` names, after the boot guards of ADR-0148
 * (db/storage-guards.ts for SQLite, db/boot-pg.ts for PostgreSQL); on SQLite the `db.sqlite` of `paths`.
 */
export async function openDb(...args: OpenArgs): Promise<Db> {
  if (args.length === 1) return openSqliteDb(args[0]);
  const [config, paths, log, options] = args;
  assertBackend(config);
  if (config.database) {
    const { openPostgres } = await import('./boot-pg.js'); // on demand: a SQLite deployment never loads `pg`
    return openPostgres(config.database, paths, log, options);
  }
  assertNotLeftOnPostgres(paths.data);
  return openSqliteDb(paths.db);
}
