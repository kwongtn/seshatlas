// Programmatic API for seshatctl (packages/cli): open a data directory without the HTTP server, then
// export or import the plain-file mirror or write a backup. Stop the server before an import.
import { newId } from '@seshatlas/core';
import { bootAccounts } from './auth/accounts.js';
import { loadConfig } from './config.js';
import { type AppContext, createContext } from './context.js';
import { rewriteSettled } from './db/purge-rewrite.js';
import { createLogger } from './log.js';
import { installBuiltins } from './packs/builtin.js';

export { accountByUsername, resolveAccount } from './auth/accounts.js';
export { AgeError, decryptBackup } from './backup/age.js';
export { type BackupOptions, type BackupResult, backup } from './backup/backup.js';
export {
  type BackupVerdict,
  renderVerdict,
  type VerifyBackupOptions,
  verifyBackup,
} from './backup/verify.js';
export {
  type DbRunOptions,
  type DbRunResult,
  dbExport,
  dbImport,
  dbMigrate,
  dbVerify,
  formatChecks,
} from './dbtool/run.js';
export { formatReport } from './dbtool/verify.js';
export { createLocalMcpToken } from './mcp/cli.js';
export { exportAccountToDir } from './me/export.js';
export { exportMirror } from './mirror/export.js';
export { MirrorError } from './mirror/format.js';
export { importMirror, type MirrorImportResult } from './mirror/import.js';
export {
  type AccountLine,
  deleteAccount,
  disableAccount,
  enableAccount,
  listAccounts,
  resetAccount,
} from './people/cli.js';
export type { AppContext };

type Env = Readonly<Record<string, string | undefined>>;

/**
 * A context on `dataDir` (migrations applied, built-in packs installed), logging to stderr. Offline
 * use needs no production secrets: configuration is read in development mode (test stays test), and
 * without a configured session secret a throwaway one is used, since nothing offline signs a cookie
 * or a feed token; this also keeps the CLI from writing a session-secret file into the data dir.
 * The database is the one the environment names (SQLite in `dataDir`, or PostgreSQL when SESHATLAS_DATABASE_URL is set), opened
 * through the same guards as the server's start (ADR-0148: the storage marker, an empty PostgreSQL next to a SQLite journal)
 * but without the one-server lock: seshatctl may run beside a server.
 */
export async function openDataDir(dataDir: string, env: Env = process.env): Promise<AppContext> {
  const config = loadConfig({
    ...env,
    SESHATLAS_ENV: env.SESHATLAS_ENV === 'test' ? 'test' : 'development',
    SESHATLAS_DATA_DIR: dataDir,
    SESHATLAS_DEV_PASSPHRASE: '',
  });
  const app = await createContext(
    {
      ...config,
      sessionSecret: config.sessionSecret ?? Buffer.from(`offline:${newId()}:${newId()}`),
    },
    { log: createLogger(env.SESHATLAS_LOG_LEVEL ?? 'warn', process.stderr) },
  );
  try {
    await installBuiltins(app);
    await bootAccounts(app); // usernames and the instance row, as the server's start does
  } catch (e) {
    await closeDataDir(app);
    throw e;
  }
  return app;
}

export async function closeDataDir(app: AppContext): Promise<void> {
  await rewriteSettled(app.db); // PostgreSQL: a purge held back by an older session is tried again before the process ends (ADR-0157); SQLite: nothing
  await app.db.close();
}
