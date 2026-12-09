// The `server-pg` test project (M11.1): every PORTABLE server test against PostgreSQL 19, one scratch database per
// `testServer()`, copied from a template that the global setup migrates once per run. Run it with
//   export SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url)   (after corepack pnpm pg:up)
//   corepack pnpm test:pg [--maxWorkers=2] [paths or name filters]
// A test is portable unless its leading comment lines say `// sqlite-only: <why>` (src/test/sqlite-only.ts).
//
// A config file of its own, not a nested project of vitest.config.ts: Vitest 5 names nested projects `server (pg)`
// and `--project server` matches that prefix, so every focused run of the SQLite project would start this one too.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';
import { sqliteOnlyTests } from './src/test/sqlite-only.js';

const root = dirname(fileURLToPath(import.meta.url));
const url = process.env.SESHATLAS_TEST_DATABASE_URL;
if (!url)
  console.warn(
    'server-pg: skipped, SESHATLAS_TEST_DATABASE_URL is not set (corepack pnpm pg:up, then export SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url))',
  );

export default defineConfig({
  root,
  test: {
    name: 'server-pg',
    include: url ? ['src/**/*.test.ts'] : [],
    exclude: [...configDefaults.exclude, ...sqliteOnlyTests(root)],
    passWithNoTests: true,
    globalSetup: [join(root, 'src/test/pg-global-setup.ts')],
    // db/backend.ts reads SESHATLAS_DATABASE_URL once, when it loads: with it set the schema is the PostgreSQL one.
    // SESHATLAS_TX_STRICT stays unset (a SQLite check); a transaction held for 30 s still fails instead of hanging.
    env: {
      SESHATLAS_DATABASE_URL: url ?? '',
      SESHATLAS_DATABASE_URL_FILE: '',
      SESHATLAS_TX_FAIL_MS: '30000',
    },
    testTimeout: 60_000,
    hookTimeout: 60_000,
    maxWorkers: '40%', // the server is a 2-CPU VM and the Mac is shared; the command line overrides it
  },
});
