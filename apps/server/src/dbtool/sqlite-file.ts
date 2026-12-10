// The SQLite journal of a data folder as a source that is only read (ADR-0151). `openSqliteDb` would migrate the file and
// write the FTS5 secure-delete setting into it; a copy must start from the file exactly as the server left it, and must be
// refused while anything else has it open. So this is a bare better-sqlite3 handle: no migration, `query_only` on (a statement
// that writes fails), and `locking_mode = EXCLUSIVE`, which takes the file's lock at the first read and keeps it until `close()`:
// a server that has the file open makes the open fail (SQLITE_BUSY), and a server that starts meanwhile cannot open it.
// `readonly: true` cannot be used: SQLite refuses the exclusive lock to a read-only connection.
import Database from 'better-sqlite3';
import type { SQL } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import type { Db } from '../db/exec.js';
import { migrationsDir } from '../db/open.js';
import { mapSqliteError } from '../db/sqlite.js';
import type { SourceDb } from './fitness.js';
import { DbToolError } from './format.js';

export interface SqliteSource extends SourceDb, Pick<Db, 'ping'> {
  readonly kind: 'sqlite';
  /** `VACUUM INTO` a new file (the backup's snapshot); the one thing that needs `query_only` off, and it writes nothing to this file. */
  backupTo(file: string): Promise<void>;
  /** `created_at` of the newest migration the journal holds; undefined when it was never migrated. */
  newestMigration(): Promise<number | undefined>;
  /** Releases the lock. SQLite folds a leftover write-ahead log into the file when the last connection closes: same content. */
  close(): Promise<void>;
}

/** The `created_at` of the newest migration of this build: a journal at least this new has nothing left to apply. */
export const buildMigration = (): number =>
  Math.max(...readMigrationFiles({ migrationsFolder: migrationsDir() }).map((m) => m.folderMillis));

/** Opens `file` (which must exist) for reading, alone. Throws a `DbToolError` when something else has it open. */
export function openSqliteSource(file: string): SqliteSource {
  const client = new Database(file, { fileMustExist: true, timeout: 300 });
  try {
    client.pragma('query_only = ON');
    client.pragma('locking_mode = EXCLUSIVE');
    client.pragma('schema_version'); // a read of the file's header: the first read takes the lock
  } catch (e) {
    client.close();
    const code = (e as { code?: string }).code ?? '';
    if (code.startsWith('SQLITE_BUSY') || code.startsWith('SQLITE_LOCKED'))
      throw new DbToolError(
        'SERVER_RUNNING',
        'the SQLite journal (db.sqlite) is open in another process, most likely a Seshatlas server: stop it first, and run this again',
      );
    throw mapSqliteError(e);
  }
  const orm = drizzle({ client });
  const guard = async <T>(read: () => T): Promise<T> => {
    try {
      return read();
    } catch (e) {
      throw mapSqliteError(e);
    }
  };
  return {
    kind: 'sqlite',
    // db-access-ok: the handle of a SQLite source that is only read is raw on purpose (ADR-0151)
    rawRows: <T>(q: SQL) => guard(() => orm.all(q) as T[]),
    // db-access-ok: the handle of a SQLite source that is only read is raw on purpose (ADR-0151)
    rawRow: <T>(q: SQL) => guard(() => (orm.get(q) ?? undefined) as T | undefined),
    ping: () => guard(() => void client.prepare('SELECT 1').get()),
    // the same two checks as the facade's `integrityCheck`
    integrityCheck: () =>
      guard(() => {
        const broken = (client.pragma('integrity_check') as { integrity_check: string }[])
          .map((r) => r.integrity_check)
          .filter((line) => line !== 'ok');
        const orphans = (
          client.pragma('foreign_key_check') as { table: string; parent: string }[]
        ).map((r) => `foreign key: a row of ${r.table} points at no row of ${r.parent}`);
        return [...broken, ...new Set(orphans)];
      }),
    backupTo: (to) =>
      guard(() => {
        client.pragma('query_only = OFF');
        try {
          client.prepare('VACUUM INTO ?').run(to);
        } finally {
          client.pragma('query_only = ON');
        }
      }),
    newestMigration: () =>
      guard(() => {
        try {
          const row = client
            .prepare('SELECT max(created_at) AS m FROM __drizzle_migrations')
            .get() as { m: number | string | null } | undefined;
          return row?.m == null ? undefined : Number(row.m);
        } catch (e) {
          if (e instanceof Error && /no such table/.test(e.message)) return undefined;
          throw e;
        }
      }),
    close: async () => {
      client.close();
    },
  };
}
