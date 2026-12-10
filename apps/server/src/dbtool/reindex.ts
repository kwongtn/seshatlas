// The one place a migration rebuilds the derived search data (ADR-0151): by the app's own code, from the rows that were copied,
// never by copying the search tables (ADR-0145 decision 4, `DERIVED`). The rebuild is the app's `rebuildSearch` (search/index.ts):
// it reads readings, interpretations, entities and the packs through the app's data layer, so it needs an `AppContext` over the
// target and a process whose backend (db/backend.ts, decided once from the environment) is the target's.
import { type AppContext, createContext } from '../context.js';
import type { Db } from '../db/exec.js';
import { createLogger } from '../log.js';
import { configFor, type Env } from './endpoints.js';
import { DbToolError } from './format.js';

/** What a rebuild reports: how many readings and entities it indexed. */
export type Rebuild = (target: Db) => Promise<{ readings: number; entities: number }>;

/** search/index.ts `rebuildSearch`: the wiring point (track S1). */
type RebuildSearch = (app: AppContext) => Promise<{ readings: number; entities: number }>;
const rebuildSearch: RebuildSearch = () => {
  throw new DbToolError('REINDEX', 'this build has no search rebuild step yet');
};

/** The rebuild for a target in `dataDir`: an app context over the target database, logging to stderr, then the app's own code. */
export function appRebuild(env: Env, dataDir: string): Rebuild {
  return async (target) => {
    const { backend } = await import('../db/backend.js');
    if (backend !== target.kind)
      throw new DbToolError(
        'REINDEX',
        `the search index is rebuilt by the app's own code, which this process loaded for ${backend === 'pg' ? 'PostgreSQL' : 'SQLite'}, and the target is ${target.kind === 'pg' ? 'PostgreSQL' : 'SQLite'}: the database is chosen once, at startup, by SESHATLAS_DATABASE_URL`,
      );
    const config = configFor(env, dataDir);
    // nothing offline signs a cookie or a feed token: a throwaway secret keeps a secret file out of the data folder
    const secret = config.sessionSecret ?? Buffer.from('seshatctl-db');
    const log = createLogger(env.SESHATLAS_LOG_LEVEL ?? 'warn', process.stderr);
    return rebuildSearch(
      await createContext({ ...config, sessionSecret: secret }, { db: target, log }),
    );
  };
}
