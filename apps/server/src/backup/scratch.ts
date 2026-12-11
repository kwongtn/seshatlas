// The scratch database of `seshatctl backup verify --restore-to` (ADR-0152): a NEW SQLite file, or an EMPTY PostgreSQL database
// that the operator names. The backup is loaded there through dbtool (the engine of `db import`) and verified; nothing of the
// running instance is touched. Opening a database is the data layer's job (`db/open.ts`, `dbtool/`), which opens a data folder or
// takes two databases it was handed; this is the one place that opens a throwaway one, so the two openers carry an escape of
// the db-access guard. Swap them for the dbtool opener if dbtool ever exposes one.
import { constants } from 'node:fs';
import { copyFile, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { sql } from 'drizzle-orm';
import type { DatabaseConfig } from '../config.js';
import { clientConfig, inspect, waitForPg } from '../db/boot-pg.js';
import type { Db } from '../db/exec.js';
import { migratePg } from '../db/migrate-pg.js';
import { openPgDb } from '../db/pg.js'; // db-access-ok: opens the scratch database a restore check loads into
import { openSqliteDb } from '../db/sqlite.js'; // db-access-ok: opens the scratch file a restore check loads into
import { type Env, endpointOf, labelOf } from '../dbtool/endpoints.js';
import { copy, DbToolError, formatReport, importDump, type VerifyReport } from '../dbtool/index.js';
import { exists } from '../fs.js';
import { createLogger } from '../log.js';

/** A PostgreSQL scratch is the login `loadConfig` makes of its URL and the environment: TLS, CA file and password as for the server. */
export type Scratch = { kind: 'sqlite'; file: string } | { kind: 'pg'; config: DatabaseConfig };

export interface Restored {
  /** The dbtool verify table, as `seshatctl db verify` prints it. */
  report: string;
  ok: boolean;
  /** The SQLite scratch file kept for the operator (only when the restore verified), else null. */
  kept: string | null;
}

/**
 * The environment a scratch login is read from: the person's TLS settings (`SESHATLAS_DATABASE_SSL`, `_CA_FILE`), without the live
 * deployment's logins: its migration URL names the live database, and its password is the live role's, which a scratch is not and
 * which must not be sent to whatever server the operator names. The scratch's password is the URL's, or `PGPASSWORD`'s.
 */
const scratchEnv = (env: Env): Env =>
  Object.fromEntries(
    Object.entries(env).filter(
      ([k]) =>
        !k.startsWith('SESHATLAS_DATABASE_MIGRATE_') &&
        !k.startsWith('SESHATLAS_DATABASE_PASSWORD'),
    ),
  );

/**
 * A `postgres://` URL names a PostgreSQL database, anything else is a new SQLite file; both are refused early, before the archive
 * is read. The URL is read as `db import --to` reads one (`endpointOf`): TLS is `SESHATLAS_DATABASE_SSL` (a host that is not this
 * machine is verified unless it says `off`; no `sslmode` in the URL) and the CA file from the same setting; the password is the URL's, or
 * `PGPASSWORD`'s when the URL leaves it out (review R4 S3, ADR-0153 decision 2).
 */
export async function parseScratch(spec: string, env: Env = process.env): Promise<Scratch> {
  if (/^postgres(?:ql)?:\/\//i.test(spec)) {
    try {
      new URL(spec);
    } catch {
      // never echo it: the URL may hold the password
      throw new Error('--restore-to: that is not a valid PostgreSQL URL');
    }
    const end = endpointOf(spec, '--restore-to', { env: scratchEnv(env), dataDir: undefined });
    if (end.kind !== 'postgres') throw new Error('--restore-to: that is not a PostgreSQL URL');
    return { kind: 'pg', config: end.config };
  }
  const file = resolve(spec);
  if (await exists(file))
    throw new Error(`--restore-to: ${file} already exists; a scratch database is a new file`);
  if (
    !(await stat(dirname(file)).then(
      (s) => s.isDirectory(),
      () => false,
    ))
  )
    throw new Error(`--restore-to: the folder ${dirname(file)} does not exist`);
  return { kind: 'sqlite', file };
}

/**
 * The database behind a PostgreSQL login, migrated only when it has no table at all: a database that holds anything is never
 * changed by this check (the import then refuses it: not at the schema, or not empty). Reached the way every other connection is:
 * the server's TLS rules, and a refusal that names the code and the setting, never a password.
 */
async function openPg(config: DatabaseConfig): Promise<Db> {
  const login = clientConfig(config, 'runtime', 'seshatctl-backup-verify');
  const log = createLogger(process.env.SESHATLAS_LOG_LEVEL ?? 'warn', process.stderr);
  await waitForPg(() => inspect(login), labelOf({ kind: 'postgres', config }), log);
  const probe = await openPgDb({ ...login, max: 1 });
  let bare: boolean;
  try {
    const found = await probe.rawRow<{ n: number }>(
      sql`SELECT count(*) AS n FROM information_schema.tables WHERE table_schema = current_schema()`,
    );
    bare = Number(found?.n) === 0;
  } finally {
    await probe.close();
  }
  if (bare) await migratePg(login);
  return openPgDb({ ...login, max: 2 });
}

/**
 * Loads the database part of an extracted backup (`<work>/db.sqlite` or `<work>/dump/`) into `target` and verifies it against
 * the archive's own copy: the dbtool tables (`importDump`, or `copy` from the snapshot) and its checks. Sessions are loaded too:
 * the archive holds them. A SQLite scratch is built in `work` and moved to its name only when it verified.
 */
export async function restoreInto(
  target: Scratch,
  work: string,
  backend: 'sqlite' | 'pg',
): Promise<Restored> {
  const built = join(work, 'scratch.sqlite');
  const db = target.kind === 'sqlite' ? await openSqliteDb(built) : await openPg(target.config);
  let report: VerifyReport;
  try {
    if (backend === 'pg')
      ({ report } = await importDump(join(work, 'dump'), db, { keepSessions: true }));
    else {
      const snapshot = await openSqliteDb(join(work, 'db.sqlite'));
      try {
        ({ report } = await copy(snapshot, db, { keepSessions: true }));
      } finally {
        await snapshot.close();
      }
    }
  } catch (e) {
    // the library's NOT_EMPTY advises emptying the database by hand; here that database is the one guard between a typo and a diary
    if (e instanceof DbToolError && e.code === 'NOT_EMPTY')
      throw new DbToolError(
        'NOT_EMPTY',
        '--restore-to needs an empty scratch database; this one holds data (is it the live one?)',
      );
    throw e;
  } finally {
    await db.close();
  }
  const keep = report.ok && target.kind === 'sqlite';
  if (keep) await copyFile(built, target.file, constants.COPYFILE_EXCL);
  return { report: formatReport(report), ok: report.ok, kept: keep ? target.file : null };
}
