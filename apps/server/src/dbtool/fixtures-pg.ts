// PostgreSQL scratch databases for the dbtool tests (ADR-0145, stage 4). Gated by the caller on SESHATLAS_TEST_DATABASE_URL.
// Every database is named `<prefix><pid>_<thread>_<n>` (the prefix is `m11l_` unless a file gives its own) (test infrastructure: the process id and a counter, never a random
// number), gets the builtin C.UTF-8 locale unless a test asks for another, is migrated with `migratePg` and opened with
// `openPgDb`, and is dropped WITH (FORCE) when the file is done. Nothing here reads SESHATLAS_DATABASE_URL: dbtool never
// uses the backend switch (ADR-0145 decision 1), and the PostgreSQL tests must not depend on it.
import { threadId } from 'node:worker_threads';
import { type SQL, type SQLChunk, sql } from 'drizzle-orm';
import pg from 'pg';
import type { Db } from '../db/exec.js';
import { migratePg } from '../db/migrate-pg.js';
import { openPgDb } from '../db/pg.js';
import { SERVER_LOCK_KEY } from '../db/pg-locks.js';
import type { TableSpec } from './columns.js';

export const pgUrl = process.env.SESHATLAS_TEST_DATABASE_URL;

/** The CREATE DATABASE locale clause of each kind of database a test needs. */
const LOCALES = {
  /** What `scripts/pg.mjs` and the app use: code point order. */
  builtin: "LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8'",
  'builtin-c': "LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C'",
  'builtin-fast': "LOCALE_PROVIDER builtin BUILTIN_LOCALE 'PG_UNICODE_FAST'",
  'libc-c': "LOCALE_PROVIDER libc LOCALE 'C'",
  /** Byte order, but not UTF8 (see `create`): the tool refuses it. */
  ascii: "LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C'",
  /** The image's own default: text sorts by the language's rules, not by bytes. */
  'libc-en': "LOCALE_PROVIDER libc LOCALE 'en_US.utf8'",
} as const;
export type PgLocale = keyof typeof LOCALES;

/** A login role the test created: a throwaway name and password, both fixed here on purpose (the server is a test one). */
export interface PgRole {
  user: string;
  password: string;
}

export interface ScratchPg {
  db: Db;
  name: string;
  /** Holds the password: never log it. */
  url: string;
  /** The URL of the same database for another role. */
  urlAs(role: PgRole): string;
}

/** One per test file: `start()` in beforeAll, `create()` in the tests, `stop()` in afterAll (and `drop()` in afterEach). */
export function pgScratch(adminUrl = pgUrl as string, prefix = 'm11l_') {
  let admin: pg.Client | undefined;
  let n = 0;
  const names: string[] = [];
  const roles: string[] = [];
  const opened: Db[] = [];
  const urlOf = (name: string, role?: PgRole) => {
    const u = new URL(adminUrl);
    u.pathname = `/${name}`;
    if (role) {
      u.username = role.user;
      u.password = role.password;
    }
    return u.toString();
  };

  const self = {
    async start(): Promise<void> {
      admin = new pg.Client({ connectionString: adminUrl }); // CREATE and DROP DATABASE need a plain connection
      admin.on('error', () => {});
      await admin.connect();
    },
    /** A new login role that is not a superuser; dropped by `drop()` after the databases. */
    async role(label: string): Promise<PgRole> {
      const role = {
        user: `${prefix}${label}_${process.pid}_${threadId}_${++n}`,
        password: 'm11l-test',
      };
      await (admin as pg.Client).query(
        `CREATE ROLE "${role.user}" LOGIN PASSWORD '${role.password}'`,
      );
      roles.push(role.user);
      return role;
    },
    /** Opens a database by URL; closed by `drop()`. */
    async open(url: string): Promise<Db> {
      const db = await openPgDb({ connectionString: url });
      opened.push(db);
      return db;
    },
    /**
     * A new database, migrated (unless `migrate` is false) and opened, as the superuser or, with `owner`, as that role (who
     * then owns the database). Resolves to undefined when the server cannot create the locale (`en_US.utf8` is not in
     * every image), so a test can skip what it needed it for.
     */
    async create(
      locale: PgLocale = 'builtin',
      migrate = true,
      owner?: PgRole,
    ): Promise<ScratchPg | undefined> {
      const name = `${prefix}${process.pid}_${threadId}_${++n}`;
      try {
        await (admin as pg.Client).query(
          `CREATE DATABASE "${name}" TEMPLATE template0 ENCODING '${locale === 'ascii' ? 'SQL_ASCII' : 'UTF8'}' ${LOCALES[locale]}${owner ? ` OWNER "${owner.user}"` : ''}`,
        );
      } catch (e) {
        // 42809 "invalid LC_COLLATE locale name": the image has no en_US.utf8 (every other failure is a real one)
        if (locale === 'libc-en' && (e as { code?: string }).code === '42809') return undefined;
        throw e;
      }
      names.push(name);
      const url = urlOf(name, owner);
      if (migrate) await migratePg({ connectionString: url });
      return { db: await self.open(url), name, url, urlAs: (role) => urlOf(name, role) };
    },
    /** Closes what was opened and drops what was created, in this file so far. */
    async drop(): Promise<void> {
      for (const db of opened.splice(0)) await db.close().catch(() => {});
      for (const name of names.splice(0))
        await (admin as pg.Client).query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      for (const user of roles.splice(0))
        await (admin as pg.Client).query(`DROP ROLE IF EXISTS "${user}"`);
    },
    async stop(): Promise<void> {
      await self.drop();
      await admin?.end();
    },
  };
  return self;
}

export const list = (parts: SQLChunk[]): SQL => sql.join(parts, sql`, `);

/**
 * `<key> = (the key of the row at position nth in key order)`: names one row of a table by its key, in SQL that both
 * backends run (no rowid, no ctid), so a test plants a change on SQLite or PostgreSQL the same way.
 */
export function rowAt(spec: TableSpec, nth = 0): SQL {
  const keys = spec.key.map((k) => sql.identifier(k));
  const key: SQLChunk = keys.length === 1 ? (keys[0] as SQLChunk) : sql`(${list(keys)})`;
  return sql`${key} = (SELECT ${list(keys)} FROM ${sql.identifier(spec.name)} ORDER BY ${list(keys)} LIMIT 1 OFFSET ${sql.raw(String(nth))})`;
}

/** Takes the one-server lock of the database at `url`, as a running server would; the function it returns lets it go. */
export async function holdServerLock(url: string): Promise<() => Promise<void>> {
  const client = new pg.Client({ connectionString: url });
  client.on('error', () => {});
  await client.connect();
  await client.query('SELECT pg_advisory_lock($1::bigint)', [String(SERVER_LOCK_KEY)]);
  return () => client.end();
}
