// Scratch PostgreSQL databases for the `server-pg` test project (M11.1; vitest.pg.config.ts, `corepack pnpm test:pg`).
// The global setup (pg-global-setup.ts) creates ONE migrated template database per run; every `testServer()` then
// copies it (`CREATE DATABASE ... TEMPLATE`, about 10 ms) and drops the copy in `close()`. Test infrastructure, not
// domain code: names carry the process id and the clock, never a random number.
//
// Names: `<prefix><pid>_<time36>_...` where pid and time36 identify the RUN (the process that started the global
// setup). A run that died (kill, crash, ^C) leaves its databases behind; the next run drops those whose pid is gone
// and touches nothing else, so two runs on one server never meet. Never put a connection URL in a message here.
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg'; // db-access-ok: test infrastructure that creates and drops its own scratch databases
import type { Db } from '../db/exec.js';
import { migratePg } from '../db/migrate-pg.js';
import { openPgDb } from '../db/pg.js'; // db-access-ok: opens the scratch database the harness hands to createContext

/** What the global setup hands to the workers (`inject('pgRun')`); all strings, so Vitest can send it. */
export interface PgRun {
  /** SESHATLAS_TEST_DATABASE_URL: the superuser, database `postgres`. It holds a password: never log it. */
  url: string;
  prefix: string;
  /** `<pid>_<time36>` of the process that started the run. */
  runId: string;
  template: string;
}

declare module 'vitest' {
  export interface ProvidedContext {
    pgRun?: PgRun;
  }
}

/** The start of every scratch database name; SESHATLAS_TEST_DB_PREFIX gives one agent its own (`m11n3_`). */
export const DEFAULT_PREFIX = 'seshatlas_test_';
const PREFIX = /^[a-z][a-z0-9_]{0,15}$/;

export function prefixFromEnv(env: Record<string, string | undefined> = process.env): string {
  const prefix = env.SESHATLAS_TEST_DB_PREFIX || DEFAULT_PREFIX;
  if (!PREFIX.test(prefix))
    throw new Error(
      'SESHATLAS_TEST_DB_PREFIX must be lower case letters, digits and _ (at most 16)',
    );
  return prefix;
}

/**
 * Until M11.2 builds the PostgreSQL search tables, the template gets two plain tables with the names and columns of the
 * FTS5 ones. Then the WRITE side of the reading and entity code (`DELETE FROM ..._fts WHERE rowid = ?`, `INSERT INTO
 * ..._fts(...)`) runs and a reading can be created at all; without them every test that makes a reading fails on
 * `relation "readings_fts" does not exist` and hides every other failure. Everything that SEARCHES (MATCH, bm25) still
 * fails: that is M11.2's work, counted in docs/handoffs/m11-pg-triage.md. IF NOT EXISTS: a migration that creates the
 * real tables makes this a no-op, then delete it. SESHATLAS_TEST_PG_NO_STAND_IN=1 leaves it out (to see the product as is).
 * SESHATLAS_TEST_PG_TEMPLATE_SQL=<file> runs one more SQL file in the template (the triage's probe ran SQLite's json_extract, json_each
 * and instr as PostgreSQL functions this way, until M11.2 ported them).
 */
const SEARCH_STAND_IN = [
  'CREATE TABLE IF NOT EXISTS readings_fts (rowid bigint PRIMARY KEY, question text, context_notes text, tags text, cards text, interpretations text, entities text)',
  'CREATE TABLE IF NOT EXISTS entities_fts (rowid bigint PRIMARY KEY, name text, aliases text, summary text, stories text)',
];

/** Identifiers here are built from a validated prefix, digits and base 36: quoting is for form, not for safety. */
const quote = (name: string) => `"${name}"`;

/** The same server and login, another database. */
export function urlFor(adminUrl: string, database: string): string {
  const u = new URL(adminUrl);
  u.pathname = `/${encodeURIComponent(database)}`;
  return u.toString();
}

/** The pid of the run that owns a scratch database of `prefix`, or undefined for any other name. */
export function ownerPid(prefix: string, name: string): number | undefined {
  const pid = new RegExp(`^${prefix}(\\d+)_[0-9a-z]+_`).exec(name)?.[1];
  return pid === undefined ? undefined : Number(pid);
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM'; // it exists, it is only not ours
  }
}

async function withAdmin<T>(url: string, body: (admin: pg.Client) => Promise<T>): Promise<T> {
  const admin = new pg.Client({ connectionString: url }); // db-access-ok: administrative connection for CREATE/DROP DATABASE
  admin.on('error', () => {}); // a backend that dies between statements must not end the process
  await admin.connect();
  try {
    return await body(admin);
  } finally {
    await admin.end().catch(() => {});
  }
}

const dropDatabase = (admin: pg.Client, name: string) =>
  admin.query(`DROP DATABASE IF EXISTS ${quote(name)} WITH (FORCE)`);

async function names(admin: pg.Client): Promise<string[]> {
  const { rows } = await admin.query<{ datname: string }>('SELECT datname FROM pg_database');
  return rows.map((r) => r.datname);
}

/**
 * Starts a run: drops the databases of runs that are gone, then creates and migrates the template. Nothing is
 * connected to the template when this resolves (a `CREATE DATABASE ... TEMPLATE` fails while a session is in it).
 */
export async function startRun(url: string, prefix: string): Promise<PgRun> {
  const runId = `${process.pid}_${Date.now().toString(36)}`;
  const run: PgRun = { url, prefix, runId, template: `${prefix}${runId}_tpl` };
  await withAdmin(url, async (admin) => {
    for (const name of await names(admin)) {
      const pid = ownerPid(prefix, name);
      if (pid !== undefined && !alive(pid)) await dropDatabase(admin, name);
    }
    await admin.query(
      `CREATE DATABASE ${quote(run.template)} TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8'`,
    );
    await migratePg({ connectionString: urlFor(url, run.template) });
    const templateSql = process.env.SESHATLAS_TEST_PG_TEMPLATE_SQL;
    if (!process.env.SESHATLAS_TEST_PG_NO_STAND_IN || templateSql) {
      const inTemplate = new pg.Client({ connectionString: urlFor(url, run.template) }); // db-access-ok: DDL in the template
      inTemplate.on('error', () => {});
      await inTemplate.connect();
      try {
        if (!process.env.SESHATLAS_TEST_PG_NO_STAND_IN)
          for (const ddl of SEARCH_STAND_IN) await inTemplate.query(ddl);
        if (templateSql) await inTemplate.query(readFileSync(templateSql, 'utf8'));
      } finally {
        await inTemplate.end().catch(() => {});
      }
    }
    // the migrator's client has ended, but its backend may still be leaving
    for (let i = 0; i < 100; i++) {
      const { rows } = await admin.query<{ n: number }>(
        'SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = $1',
        [run.template],
      );
      if (rows[0]?.n === 0) return;
      await sleep(50);
    }
    throw new Error('a session stays connected to the scratch template database');
  });
  return run;
}

/** Ends a run: drops every database of it, the template and whatever the tests did not close. */
export async function stopRun(run: PgRun): Promise<void> {
  await withAdmin(run.url, async (admin) => {
    for (const name of await names(admin))
      if (name.startsWith(`${run.prefix}${run.runId}_`)) await dropDatabase(admin, name);
  });
}

export interface Scratch {
  /** The facade over a pool of two connections to the copy; the migrations are already in it. */
  db: Db;
  /** The URL of the copy (a password in it: never log it). */
  url: string;
  /** Drops the copy, whoever is still connected. Close `db` first. */
  drop(): Promise<void>;
}

let seq = 0;

/** A fresh database with the schema, copied from the run's template. */
export async function openScratch(run: PgRun): Promise<Scratch> {
  const name = `${run.prefix}${run.runId}_${process.pid.toString(36)}_${Date.now().toString(36)}_${seq++}`;
  await withAdmin(run.url, (admin) =>
    admin.query(`CREATE DATABASE ${quote(name)} TEMPLATE ${quote(run.template)}`),
  );
  const url = urlFor(run.url, name);
  const drop = () => withAdmin(run.url, (admin) => dropDatabase(admin, name)).then(() => {});
  try {
    // A request waits for a free connection under the same timer as a new connection (pg-pool), and
    // `mapPgError` reads that timeout as an outage: a busy test machine must not turn into "cannot be reached".
    return {
      db: await openPgDb({ connectionString: url, max: 2, connectionTimeoutMillis: 60_000 }),
      url,
      drop,
    };
  } catch (e) {
    await drop().catch(() => {});
    throw e;
  }
}
