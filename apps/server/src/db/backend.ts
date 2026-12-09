// Which database this process runs on (ADR-0146). Decided ONCE, when this module loads, from the environment: PostgreSQL
// when SESHATLAS_DATABASE_URL or SESHATLAS_DATABASE_URL_FILE is set and not empty, SQLite otherwise. The generated
// schema.ts reads it to hand out the SQLite tables or their PostgreSQL twins; nothing else decides the backend and
// nothing changes it later. schema.ts imports this file, so it imports nothing.
//
// config.ts applies the same rule to the `env` it is given and then reads the URL (it throws on an invalid one, so a bad
// value never starts a server on the wrong backend). backend.test.ts pins the two rules together, and assertBackend() is
// the check at the opener for a configuration that a test or script built against the tables this process loaded.

type Backend = 'sqlite' | 'pg';

/** The rule, applied to an environment. `backend` is this applied to `process.env`, once; use it for nothing else. */
export function backendFor(env: Readonly<Record<string, string | undefined>>): Backend {
  const set = (name: string) => (env[name] ?? '') !== '';
  return set('SESHATLAS_DATABASE_URL') || set('SESHATLAS_DATABASE_URL_FILE') ? 'pg' : 'sqlite';
}

export const backend: Backend = backendFor(process.env);

/** The SQLite table, or its PostgreSQL twin typed as the SQLite one (the static types stay SQLite, ADR-0138). */
export function forBackend<T>(sqlite: T, pg: unknown): T {
  return backend === 'pg' ? (pg as T) : sqlite;
}

const NAME: Record<Backend, string> = { sqlite: 'SQLite', pg: 'PostgreSQL' };

/** Throws when a configuration names the other database than the tables this process loaded (a test or script mistake). */
export function assertBackend(config: { readonly database: object | null }): void {
  const wanted: Backend = config.database ? 'pg' : 'sqlite';
  if (wanted !== backend)
    throw new Error(
      `the configuration selects ${NAME[wanted]} but this process loaded the ${NAME[backend]} tables. The database is decided once, at startup, by db/backend.ts from SESHATLAS_DATABASE_URL and SESHATLAS_DATABASE_URL_FILE: a test or script that builds its own configuration must set them before the first import of db/schema.ts`,
    );
}
