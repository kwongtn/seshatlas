// What `--from` and `--to` of `seshatctl db` name (ADR-0151): a PostgreSQL database (a URL, or the word `postgres` for the one the
// environment configures, so that no password has to be typed on a command line), a data folder with its SQLite journal (a path,
// or the word `sqlite` for `--data-dir`), or, as a source of `db verify`, a dump folder. The configuration is read by the server's
// own `loadConfig`, so every rule about URLs, passwords, TLS and the migration role is the server's, and its refusals name the
// setting and never the value. Nothing here connects or touches a file.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { type DatabaseConfig, loadConfig } from '../config.js';
import { DbToolError } from './format.js';

export type Env = Readonly<Record<string, string | undefined>>;

export type Endpoint =
  | { kind: 'sqlite'; folder: string }
  | { kind: 'postgres'; config: DatabaseConfig }
  | { kind: 'dump'; dir: string };

/** `postgres`, `postgresql://...` and `postgres://...`: the arguments that name PostgreSQL. */
export const namesPostgres = (arg: string): boolean =>
  /^(?:postgres(?:ql)?:\/\/|postgres$)/i.test(arg);

/** The configuration `loadConfig` makes of `env` with the database `url` (null: none, i.e. SQLite), as seshatctl reads it offline. */
export function configFor(env: Env, dataDir: string, url?: string | null) {
  const set: Record<string, string | undefined> = {
    ...env,
    SESHATLAS_ENV: env.SESHATLAS_ENV === 'test' ? 'test' : 'development',
    SESHATLAS_DATA_DIR: dataDir,
    SESHATLAS_DEV_PASSPHRASE: '',
  };
  if (url === null)
    for (const name of Object.keys(set))
      if (name.startsWith('SESHATLAS_DATABASE_')) set[name] = undefined;
  if (typeof url === 'string') {
    set.SESHATLAS_DATABASE_URL = url;
    set.SESHATLAS_DATABASE_URL_FILE = undefined;
  }
  return loadConfig(set);
}

/** The PostgreSQL login the argument names; the URL form wins over the environment's, the word `postgres` is the environment's. */
function postgresOf(arg: string, role: string, env: Env, dataDir: string): DatabaseConfig {
  // `dataDir` is only what loadConfig wants to be given: nothing is read from it
  const url = arg === 'postgres' ? undefined : arg;
  try {
    const { database } = configFor(env, dataDir, url);
    if (database) return database;
  } catch (e) {
    // loadConfig's problems name a setting and never a value; for a URL given here the setting is this option
    const message = (e as Error).message.replaceAll(
      'SESHATLAS_DATABASE_URL',
      url ? `the URL of ${role}` : 'SESHATLAS_DATABASE_URL',
    );
    throw new DbToolError('ENDPOINT', `${role}: ${message}`);
  }
  throw new DbToolError(
    'ENDPOINT',
    `${role}: no PostgreSQL is configured: set SESHATLAS_DATABASE_URL (with SESHATLAS_DATABASE_PASSWORD or SESHATLAS_DATABASE_PASSWORD_FILE if the URL has no password), or give a postgres:// URL`,
  );
}

/**
 * `arg` as an endpoint. `role` is the option's name (`--from`), for messages. A folder is a dump when it holds `manifest.json`
 * and only where `dump` is allowed (a source of `db verify`); otherwise it is a data folder. `dataDir` is `--data-dir` or
 * `$SESHATLAS_DATA_DIR`: where the word `sqlite` points.
 */
export function endpointOf(
  arg: string,
  role: string,
  w: { env: Env; dataDir: string | undefined; dump?: boolean },
): Endpoint {
  const needDir = () => {
    if (!w.dataDir)
      throw new DbToolError('ENDPOINT', `${role}: pass --data-dir <dir> or set SESHATLAS_DATA_DIR`);
    return w.dataDir;
  };
  if (namesPostgres(arg))
    return { kind: 'postgres', config: postgresOf(arg, role, w.env, w.dataDir ?? '.') };
  const folder = arg === 'sqlite' ? resolve(needDir()) : resolve(arg);
  if (w.dump && existsSync(join(folder, 'manifest.json'))) return { kind: 'dump', dir: folder };
  return { kind: 'sqlite', folder };
}

/** What an endpoint is called in a message: never a user, never a password. */
export function labelOf(e: Endpoint): string {
  switch (e.kind) {
    case 'sqlite':
      return `the SQLite journal in ${e.folder}`;
    case 'dump':
      return `the dump in ${e.dir}`;
    case 'postgres': {
      const d = e.config;
      return `PostgreSQL ${d.host.startsWith('/') ? `(socket ${d.host})` : `${d.host}:${d.port}`}, database ${d.database}`;
    }
  }
}
