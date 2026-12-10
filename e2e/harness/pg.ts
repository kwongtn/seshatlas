// The PostgreSQL side of the harness (E2E_PG=1, e2e/README.md "On PostgreSQL"): every server gets a database of its own on the
// cluster that E2E_DATABASE_URL names (a superuser, database `postgres`; `corepack pnpm pg:up` makes one). The name comes from the
// data directory, so a restart on the same directory opens the same database and `removeDir` knows which one to drop.
// The URL holds a password: it never goes into an error, an attachment or a title here.
import { createRequire } from 'node:module';
import { basename, join } from 'node:path';
import { REPO } from './paths.js';

/** The part of node-postgres this file uses. */
interface PgClient {
  on(event: 'error', listener: () => void): unknown;
  connect(): Promise<void>;
  query(sql: string): Promise<unknown>;
  end(): Promise<void>;
}

// `pg` is a dependency of apps/server, not of e2e: it is resolved from there.
const requireFromServer = createRequire(join(REPO, 'apps/server/package.json'));

/** The data directories `newDataDir()` makes: `seshatlas-e2e-` and the letters and digits that `mkdtemp` adds. */
const TEST_DIR = /^seshatlas-e2e-([A-Za-z0-9]+)$/;

/**
 * The cluster's superuser URL, or null when the run is on SQLite. With E2E_PG=1 a missing or broken URL is an error: it must not
 * turn into a quiet run on SQLite. `URL.parse`, because `new URL()` throws with the whole input (password included) attached.
 */
export function adminUrl(env: Record<string, string | undefined> = process.env): string | null {
  if (env.E2E_PG !== '1') return null;
  const url = env.E2E_DATABASE_URL;
  if (!url)
    throw new Error(
      'E2E_PG=1 needs E2E_DATABASE_URL, the superuser URL of database postgres (corepack pnpm --silent pg:url)',
    );
  if (!URL.parse(url)) throw new Error('E2E_DATABASE_URL is not a URL');
  return url;
}

/** `/tmp/seshatlas-e2e-Ab3dE9` becomes `e2e_Ab3dE9`. Any other directory has no database: it is a harness mistake, not a name to guess. */
export function databaseName(dataDir: string): string {
  const suffix = TEST_DIR.exec(basename(dataDir))?.[1];
  if (!suffix) throw new Error(`no database name for the data directory ${basename(dataDir)}`);
  return `e2e_${suffix}`;
}

/** SESHATLAS_DATABASE_URL of the server of this data directory: the login and cluster of E2E_DATABASE_URL, the database of the directory. */
export function databaseUrl(dataDir: string): string {
  const url = new URL(adminUrl() ?? '');
  url.pathname = `/${databaseName(dataDir)}`;
  return url.toString();
}

async function withAdmin<T>(body: (admin: PgClient) => Promise<T>): Promise<T> {
  const { Client } = requireFromServer('pg') as {
    Client: new (config: { connectionString: string }) => PgClient;
  };
  const admin = new Client({ connectionString: adminUrl() ?? '' });
  admin.on('error', () => {}); // a backend that goes away between statements must not end the worker
  await admin.connect();
  try {
    return await body(admin);
  } finally {
    await admin.end().catch(() => {});
  }
}

/** Fails at once, with a plain message, when E2E_PG=1 and the cluster does not answer (instead of one failure per test). */
export async function assertCluster(): Promise<void> {
  if (adminUrl() === null) return;
  await withAdmin((admin) => admin.query('SELECT 1')).catch((e: Error) => {
    throw new Error(`E2E_PG=1 but the PostgreSQL cluster does not answer: ${e.message}`);
  });
}

/**
 * Creates the database of this data directory, with the clause the server-pg tests use (builtin C.UTF-8, what the server expects).
 * One that exists is reused: a restart on the same directory is the same diary. Race-free: the duplicate is the answer, not a check.
 */
export async function ensureDatabase(dataDir: string): Promise<void> {
  const name = databaseName(dataDir); // letters, digits and `e2e_` only: quoting is for form
  await withAdmin(async (admin) => {
    try {
      await admin.query(
        `CREATE DATABASE "${name}" TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8'`,
      );
    } catch (e) {
      if ((e as { code?: string }).code !== '42P04') throw e; // duplicate_database
    }
  });
}

/** Drops the database of a data directory made by `newDataDir()`; nothing on SQLite and for any other directory. */
export async function dropDatabase(dataDir: string): Promise<void> {
  if (adminUrl() === null || !TEST_DIR.test(basename(dataDir))) return;
  const name = databaseName(dataDir);
  await withAdmin((admin) => admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`));
}
