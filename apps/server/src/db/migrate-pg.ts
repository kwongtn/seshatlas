// Brings a PostgreSQL 19 database up to the code's schema from `drizzle-pg/` (ADR-0143): the PostgreSQL counterpart of
// the `migrate()` call in open.ts. The journal table, its DDL, the file reading and the skip rule are drizzle-orm's
// node-postgres migrator's, so `drizzle-kit migrate` and this runner agree on what is applied. Two things differ on
// purpose: each migration commits with its journal row in a transaction of its own, and a failure is reported as a
// `MigrationError` that names the migration and the SQLSTATE and nothing else (drizzle's error carries the SQL).
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import pg from 'pg';
import { MIGRATE_LOCK_KEY } from './pg-locks.js';

const here = dirname(fileURLToPath(import.meta.url));

/** `drizzle-pg/` next to the source tree (tsx) or next to the bundle (dist), as `migrationsDir()` finds `drizzle/`. */
export function pgMigrationsDir(): string {
  const candidates = [
    process.env.SESHATLAS_PG_MIGRATIONS_DIR,
    join(here, '../../drizzle-pg'),
    join(here, 'drizzle-pg'),
  ].filter((p): p is string => !!p);
  const found = candidates.find((p) => existsSync(join(p, 'meta/_journal.json')));
  if (!found)
    throw new Error(`PostgreSQL migrations not found (looked in ${candidates.join(', ')})`);
  return found;
}

const PRIVILEGE_HINT = 'set SESHATLAS_DATABASE_MIGRATE_URL to a role that may create tables';
const CONNECT_HINT = 'could not connect to the PostgreSQL database';
const STAYS_HINT = 'the database stays at the last migration that completed';

/**
 * A failed migration run. It carries the migration tag (absent before the first migration starts), the SQLSTATE or
 * socket error code, and a fixed hint: never the SQL, the parameters, the server's message or `detail`, the
 * connection string or the password, and no `cause`. Safe to log.
 */
export class MigrationError extends Error {
  override readonly name = 'MigrationError';
  constructor(
    readonly tag: string | undefined,
    readonly code: string | undefined,
    readonly hint: string,
  ) {
    super(`PostgreSQL migration${tag ? ` ${tag}` : ''} failed${code ? ` (${code})` : ''}: ${hint}`);
  }
}

// A code is a token such as `42501` or `ECONNREFUSED`; anything else is dropped rather than trusted.
const codeOf = (e: unknown): string | undefined => {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === 'string' && /^[A-Z0-9_]{1,40}$/.test(code) ? code : undefined;
};

const JOURNAL = '"drizzle"."__drizzle_migrations"';

/**
 * Applies the migrations of `opts.dir` (default `pgMigrationsDir()`) that the database has not seen, on one dedicated
 * client holding the session advisory lock `MIGRATE_LOCK_KEY`: a second starter waits, then finds nothing to do.
 * A database newer than the code (journal rows the folder does not know) is accepted, as on SQLite.
 */
export async function migratePg(
  conn: pg.ClientConfig,
  opts: { dir?: string } = {},
): Promise<{ applied: string[] }> {
  const dir = opts.dir ?? pgMigrationsDir();
  const journal = JSON.parse(readFileSync(join(dir, 'meta/_journal.json'), 'utf8')) as {
    entries: { tag: string }[];
  };
  const migrations = readMigrationFiles({ migrationsFolder: dir });
  const applied: string[] = [];
  let client: pg.Client | undefined;
  let connected = false;
  let locked = false;
  let tag: string | undefined;
  try {
    client = new pg.Client(conn); // inside the try: a connection string that does not parse is reported like any failure
    // A backend that dies between statements fails the next query; left unhandled, this event would end the process.
    client.on('error', () => {});
    await client.connect();
    connected = true;
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATE_LOCK_KEY]);
    locked = true;
    // Only under the lock: two concurrent CREATE SCHEMA IF NOT EXISTS can collide on pg_namespace (23505).
    await client.query('CREATE SCHEMA IF NOT EXISTS "drizzle"');
    await client.query(`
			CREATE TABLE IF NOT EXISTS ${JOURNAL} (
				id SERIAL PRIMARY KEY,
				hash text NOT NULL,
				created_at bigint
			)
		`);
    const last = await client.query<{ created_at: string }>(
      `select created_at from ${JOURNAL} order by created_at desc limit 1`,
    );
    const lastMillis = last.rows[0] ? Number(last.rows[0].created_at) : undefined;
    for (const [i, m] of migrations.entries()) {
      if (lastMillis !== undefined && lastMillis >= m.folderMillis) continue;
      tag = journal.entries[i]?.tag ?? String(m.folderMillis); // both are read in journal order
      await client.query('BEGIN');
      try {
        for (const stmt of m.sql) await client.query(stmt);
        await client.query(`insert into ${JOURNAL} ("hash", "created_at") values ($1, $2)`, [
          m.hash,
          m.folderMillis,
        ]);
        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw e;
      }
      applied.push(tag);
      tag = undefined;
    }
    return { applied };
  } catch (e) {
    const code = codeOf(e);
    throw new MigrationError(
      tag,
      code,
      code === '42501' ? PRIVILEGE_HINT : connected ? STAYS_HINT : CONNECT_HINT,
    );
  } finally {
    // Ending the session releases the lock anyway; unlocking first keeps it from outliving us behind a session pooler.
    if (locked)
      await client?.query('SELECT pg_advisory_unlock($1)', [MIGRATE_LOCK_KEY]).catch(() => {});
    await client?.end().catch(() => {});
  }
}
