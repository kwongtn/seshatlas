// The commands behind `seshatctl db export|import|verify|migrate` (ADR-0151). The library (ADR-0145) dumps, copies and verifies;
// this is what stands around it: the two ends (a SQLite journal that is read alone, a PostgreSQL database that no server can
// start on meanwhile), the checks the library does not run, the backup that comes first, the order of the steps, and what is
// left for the person to do. Nothing here prints: progress goes to `say`, results come back as data, and a refusal is a thrown
// `DbToolError` (exit 2 in the CLI). No message carries a value: rows are named by table, ordinal and opaque ids.
import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { sql } from 'drizzle-orm';
import { aboutInfo } from '../about.js';
import { attachmentPath, disk } from '../attachments/files.js';
import { backup } from '../backup/backup.js';
import type { DatabaseConfig } from '../config.js';
import { type AppContext, dataPaths } from '../context.js';
import type { Db } from '../db/exec.js';
import { openSqliteDb } from '../db/sqlite.js';
import { MARKER_FILE, readMarker } from '../db/storage-guards.js';
import { exists } from '../fs.js';
import { createLogger, type Logger } from '../log.js';
import { hasTable, localeProblem, PROGRESS_TABLE, type Reader } from './backend.js';
import { TABLES } from './columns.js';
import { copy, INTERRUPTED, type LoadOptions, type Progress, runState } from './copy.js';
import { configFor, type Endpoint, type Env, endpointOf, labelOf } from './endpoints.js';
import { exportDump } from './export.js';
import { type Check, check, filledTables, preflight, type SourceDb } from './fitness.js';
import { CleanReport, DbToolError, type Manifest, rowRef } from './format.js';
import { checkDump, importDump } from './import.js';
import { copyOrder } from './order.js';
import { appRebuild, type Rebuild } from './reindex.js';
import { catalogLines, schemaDiff, schemaLines } from './schema-hash.js';
import { countRows, dbSource, dumpSource } from './source.js';
import { buildMigration, openSqliteSource, type SqliteSource } from './sqlite-file.js';
import { differingTables, type VerifyReport, verify } from './verify.js';

export interface DbRunOptions {
  /** The environment as the person set it: the CLI changes its own `process.env` to the target's backend, this is the original. */
  env: Env;
  /** `--data-dir` or `$SESHATLAS_DATA_DIR`: where the word `sqlite` points. */
  dataDir?: string | undefined;
  /** Progress, one line at a time: counts and names, never a value. */
  say?: (line: string) => void;
  keepSessions?: boolean;
  batch?: number | undefined;
  /** Checks and a plan; writes nothing anywhere. */
  dryRun?: boolean;
  /** An earlier run into the target was interrupted: continue it, or empty what it loaded and start again. */
  mode?: 'resume' | 'restart' | undefined;
  /** `--clean`: mend in the copy what PostgreSQL would refuse (ADR-0151). */
  clean?: boolean;
  /** The folder of the dump a PostgreSQL source is first written to (its backup), and that the load then reads. */
  via?: string | undefined;
  /** Tests stand in for the app's search rebuild. */
  rebuild?: Rebuild | undefined;
  /** The clock of the backup's file name (one archive a second); tests advance their own. */
  clock?: (() => number) | undefined;
}

export interface DbRunResult {
  /** The checks passed and, where the data was compared, it is the same. A dry run is ok when every check is. */
  ok: boolean;
  checks: Check[];
  /** What a dry run would do, one line each. */
  plan: string[];
  /** Every cell `--clean` mended, by table, row and column. */
  cleaned: string[];
  /** What the rebuild of the search index covered, when there was one. */
  search?: { readings: number; entities: number };
  /** The backup archive, or the dump that is the backup. */
  backup?: string;
  report?: VerifyReport;
  manifest?: Manifest;
  /** What the person should know or do now. */
  notes: string[];
}

interface Ctx {
  o: DbRunOptions;
  say: (line: string) => void;
  log: Logger;
  dryRun: boolean;
  keepSessions: boolean;
  clean: CleanReport | undefined;
  /** Set by the rebuild after the load. */
  search?: { readings: number; entities: number };
}

const start = (o: DbRunOptions): Ctx => ({
  o,
  say: o.say ?? (() => {}),
  log: createLogger(o.env.SESHATLAS_LOG_LEVEL ?? 'warn', process.stderr),
  dryRun: !!o.dryRun,
  keepSessions: !!o.keepSessions,
  clean: o.clean ? new CleanReport() : undefined,
});

/** One end of a run: a SQLite journal or a PostgreSQL database, opened the way its role needs. */
interface End {
  endpoint: Exclude<Endpoint, { kind: 'dump' }>;
  /** What can be read now; undefined while a target does not exist yet (no tables, a journal not made). */
  db: (SourceDb & Pick<Db, 'ping'>) | undefined;
  /** The same handle when it is a SQLite journal read alone: the backup's snapshot is taken through it. */
  sqlite?: SqliteSource | undefined;
  /** A PostgreSQL target that has no tables yet, connected: nothing but its locale can be read from it. */
  fresh?: Reader | undefined;
  /** A target made ready to be written: its tables, its journal. Not for a dry run. */
  create(): Promise<Db>;
  /** What the database holds, in bytes, for the disk check; 0 when it is not there. */
  bytes(): Promise<number>;
  /** Set when the one-server lock was lost during the run. */
  lost(): string | undefined;
  close(): Promise<void>;
}

const older = (what: string) =>
  `${what} was last migrated by an older version of Seshatlas: start this version once (the server, or any seshatctl command that opens it) so that it migrates the database, then run this again`;

/** A SQLite journal. Read alone and not migrated; a target is made by the normal opener once the checks have passed. */
async function sqliteEnd(e: Extract<Endpoint, { kind: 'sqlite' }>, intent: 'read' | 'write') {
  const file = join(e.folder, 'db.sqlite');
  const held = existsSync(file) && statSync(file).size > 0;
  if (!held && intent === 'read')
    throw new DbToolError(
      'ENDPOINT',
      `${labelOf(e)} has no db.sqlite (or an empty one): there is nothing to read`,
    );
  let src = held ? openSqliteSource(file) : undefined;
  let made: Db | undefined;
  const close = async () => {
    await src?.close();
    await made?.close();
    src = undefined;
    made = undefined;
  };
  if (src && intent === 'read') {
    const newest = await src.newestMigration().catch(async (err) => {
      await close();
      throw err;
    });
    if (newest === undefined || newest < buildMigration()) {
      await close();
      throw new DbToolError('SCHEMA', older(labelOf(e)));
    }
  }
  const end: End = {
    endpoint: e,
    db: src,
    sqlite: src,
    create: async () => {
      await src?.close();
      src = undefined;
      end.db = undefined;
      end.sqlite = undefined;
      mkdirSync(e.folder, { recursive: true, mode: 0o700 }); // a folder that is not there yet is made, as private as the diary
      made ??= await openSqliteDb(file);
      return made;
    },
    bytes: async () => (held ? statSync(file).size : 0),
    lost: () => undefined,
    close,
  };
  return end;
}

/** A PostgreSQL database: waited for, checked for a running server, and (unless dry) locked against one for the whole run. */
async function postgresEnd(
  e: Extract<Endpoint, { kind: 'postgres' }>,
  intent: 'read' | 'write',
  c: Ctx,
): Promise<End> {
  // on demand: a run that only touches SQLite never loads the driver
  const [boot, pgDb, migrations, pgModule] = await Promise.all([
    import('../db/boot-pg.js'),
    import('../db/pg.js'),
    import('../db/migrate-pg.js'),
    import('pg'),
  ]);
  const cfg: DatabaseConfig = e.config;
  const where = labelOf(e);
  // a target is written by the login that may create tables; a source is read by the login the app runs with
  const login = boot.clientConfig(cfg, intent === 'write' ? 'migrate' : 'runtime', 'seshatctl-db');
  const seen = await boot.waitForPg(() => boot.inspect(login), where, c.log);
  if (seen.serverRunning)
    throw new DbToolError(
      'SERVER_RUNNING',
      `a Seshatlas server is running on ${where} (it holds the one-server lock): stop it first, and run this again`,
    );
  if (intent === 'read' && seen.noUsersTable)
    throw new DbToolError('ENDPOINT', `${where} has no tables: there is nothing to read`);
  if (intent === 'read' && seen.pending) throw new DbToolError('SCHEMA', older(where));
  if (intent === 'write' && !seen.noUsersTable && seen.pending)
    throw new DbToolError(
      'SCHEMA',
      `${where} already holds the tables of an older version of Seshatlas, and this tool does not migrate a database that is in use: give it a new, empty database (it makes the tables itself)`,
    );
  let lost: string | undefined;
  const lock = c.dryRun
    ? undefined
    : new boot.ServerLock({
        make: () => new pgModule.default.Client(boot.lockClientConfig(cfg)),
        log: c.log,
        onLost: (why) => {
          lost = why;
        },
      });
  if (lock && !(await boot.waitForPg(() => lock.acquire(), where, c.log).catch(() => false)))
    throw new DbToolError(
      'SERVER_RUNNING',
      `another Seshatlas server holds the one-server lock of ${where}, or the lock could not be taken: stop it first, and run this again`,
    );
  const connect = () => pgDb.openPgDb({ ...login, max: cfg.poolMax });
  let db: Db | undefined;
  let blank: Db | undefined;
  try {
    // a database without tables is connected too: its locale is checked before the tables are made in it
    if (intent === 'read' || !seen.noUsersTable) db = await connect();
    else blank = await connect();
  } catch (err) {
    await lock?.release();
    throw err;
  }
  const end: End = {
    endpoint: e,
    db,
    fresh: blank,
    create: async () => {
      if (!db) {
        await migrations.migratePg(login);
        db = blank ?? (await connect());
        blank = undefined;
        end.fresh = undefined;
      }
      return db;
    },
    bytes: async () =>
      Number(
        (
          await db?.rawRow<{ n: string | number }>(
            sql`SELECT pg_database_size(current_database()) AS n`,
          )
        )?.n ?? 0,
      ),
    lost: () => lost,
    close: async () => {
      await db?.close();
      await blank?.close();
      await lock?.release();
    },
  };
  return end;
}

const openEnd = (e: Endpoint, intent: 'read' | 'write', c: Ctx): Promise<End> => {
  if (e.kind === 'dump')
    throw new DbToolError(
      'ENDPOINT',
      `${labelOf(e)} is a dump, not a database: it is a source of db verify and of db import only`,
    );
  return e.kind === 'sqlite' ? sqliteEnd(e, intent) : postgresEnd(e, intent, c);
};

const MB = 1024 * 1024;
const megabytes = (n: number) => `${Math.ceil(n / MB)} MB`;

/** Folders that do not exist yet are judged by the nearest one that does. */
const nearest = (p: string): string => (existsSync(p) ? p : nearest(dirname(p)));

/** Each folder written to must have this much free; `need` is approximate and the folders are checked one at a time. */
async function diskProblems(need: [dir: string, bytes: number, what: string][]): Promise<string[]> {
  const out: string[] = [];
  for (const [dir, bytes, what] of need) {
    // shortcut: a filesystem that cannot say how much is free is let through, as assertDiskRoom does
    const free = await disk.freeBytes(nearest(dir)).catch(() => Number.POSITIVE_INFINITY);
    if (free < bytes)
      out.push(
        `${what}: ${dir} has ${megabytes(free)} free and this needs about ${megabytes(bytes)}`,
      );
  }
  return out;
}

/** Every attachment row names a file that is in the data folder: the copy carries rows, the files stay where they are. */
async function missingFiles(source: Reader, folder: string): Promise<string[]> {
  const spec = TABLES.find((t) => t.name === 'attachments');
  // scope: the files of every account, on purpose: the whole diary moves
  const rows = await source.rawRows<{ id: string; sha256: string; ext: string }>(
    sql`SELECT id, sha256, ext FROM attachments ORDER BY id`,
  );
  const app = { paths: dataPaths(folder) } as AppContext; // attachmentPath reads only the paths
  const missing: string[] = [];
  for (const [i, r] of rows.entries()) {
    let found = false;
    try {
      found = await exists(attachmentPath(app, r.sha256, r.ext));
    } catch {
      // an address that is not a file name: no file can be there
    }
    if (!found && spec)
      missing.push(
        `${rowRef(
          spec,
          spec.columns.map((col) => (col.name === 'id' ? r.id : undefined)),
          i + 1,
        )}: its file is not in the attachments folder of ${folder}`,
      );
  }
  return missing.length > 20
    ? [...missing.slice(0, 20), `... and ${missing.length - 20} more`]
    : missing;
}

/** The folder a dump is written to: new or empty. The library refuses anything else, but only after the backup was taken. */
async function dumpFolderProblems(dir: string, c: Ctx): Promise<string[]> {
  if (!existsSync(dir)) return [];
  if (c.o.mode === 'resume' && existsSync(join(dir, 'manifest.json'))) return []; // the dump of the run that is resumed
  if (!statSync(dir).isDirectory()) return [`${dir} is not a folder`];
  return (await readdir(dir)).length
    ? [`${dir} is not empty: give a new folder, or an empty one`]
    : [];
}

/**
 * `--resume` reuses the dump that an earlier run left in the `--via` folder, and an interrupted run may be resumed days later: the
 * dump is compared with the source as it is now, table by table, before the backup and the copy. Undefined when no dump is reused.
 * The advice depends on what the target holds: only an unfinished copy can be emptied (`--restart`), a finished one never is.
 */
async function reusedDumpProblems(
  source: SourceDb,
  dst: End | undefined,
  dir: string,
  c: Ctx,
): Promise<string[] | undefined> {
  if (c.o.mode !== 'resume' || !existsSync(join(dir, 'manifest.json'))) return undefined;
  let manifest: Manifest;
  try {
    manifest = (await checkDump(dir, { keepSessions: c.keepSessions })).manifest;
  } catch (e) {
    if (e instanceof DbToolError) return [e.message];
    throw e;
  }
  const differ = await inSnapshot(source, (s) =>
    differingTables(
      dumpSource(dir, manifest),
      dbSource(s, c.clean),
      copyOrder({ keepSessions: c.keepSessions }),
      c.o.batch,
    ),
  );
  if (!differ.length) return [];
  const names =
    differ.length > 8
      ? `${differ.slice(0, 8).join(', ')} and ${differ.length - 8} more`
      : differ.join(', ');
  const state = dst?.db ? await runState(dst.db) : undefined;
  const advice =
    state === 'done'
      ? 'the target holds a finished copy of that dump, which this tool never empties: empty the database by hand, then run again with a new --via folder'
      : state
        ? 'the target holds a copy that was loaded from that dump: run again with --restart and a new --via folder'
        : 'give a new --via folder (this one holds the dump of an earlier run)';
  return [
    `the dump in ${dir} differs from the source in: ${names}; the source changed after it was written. ${advice}`,
  ];
}

/**
 * `fn` over `db` read as ONE snapshot (review R3 B2). PostgreSQL: a REPEATABLE READ READ ONLY transaction, as `backup()` takes
 * (ADR-0152), so every table and every count of the read comes from the same moment, whatever commits meanwhile: the commands that
 * are safe beside a server (`users disable`, `mcp token`) take no lock, and a change in a table that was already read would otherwise
 * be missed by a dump that no moment of the database ever looked like. A SQLite source is read alone under an exclusive lock and
 * nothing can change under it. `integrityCheck` is asked outside (the facade refuses it inside a transaction).
 */
async function inSnapshot<T>(db: SourceDb, fn: (db: SourceDb) => Promise<T>): Promise<T> {
  if (db.kind !== 'pg' || !('tx' in db)) return fn(db);
  const pg = db as SourceDb & Pick<Db, 'tx'>;
  const problems = await pg.integrityCheck();
  return pg.tx(
    (tx) =>
      fn({
        kind: tx.kind,
        rawRows: tx.rawRows.bind(tx),
        rawRow: tx.rawRow.bind(tx),
        integrityCheck: async () => problems,
      }),
    { readOnly: true },
  );
}

/** A target with no tables: its schema is made by this version; its locale can be judged now, and must be before anything is made. */
async function newTarget(dst: End): Promise<Check[]> {
  return [
    check('target is new: its schema is made by this version', []),
    ...(dst.fresh ? [check('target text order', [await localeProblem(dst.fresh)])] : []),
  ];
}

/** The marker file of a SQLite data folder that a server last ran on PostgreSQL, or undefined. */
const postgresMarker = (e: Endpoint): string | undefined =>
  e.kind === 'sqlite' && readMarker(e.folder) === 'postgres'
    ? join(e.folder, MARKER_FILE)
    : undefined;

/** The checks before anything is written. The first two cannot fail here: the ends refused to open otherwise. */
async function preflightChecks(
  src: End,
  dst: End | undefined,
  where: { folder?: string | undefined; dumpDir?: string | undefined },
  c: Ctx,
): Promise<Check[]> {
  const source = src.db as SourceDb;
  const mine = dst?.db ? await hasTable(dst.db, PROGRESS_TABLE) : false;
  // a target that holds this tool's own interrupted run is not "empty": the library's load decides what may continue
  const library = (
    await preflight(source, dst?.db, { keepSessions: c.keepSessions, clean: c.clean })
  ).filter((k) => !(mine && k.name === 'target empty'));
  const checks = [
    check('server not running', []),
    check('source at the current migration', []),
    ...library,
  ];
  if (dst && !dst.db) checks.push(...(await newTarget(dst)));
  // judged here and not by the load, which would refuse it only after the backup: that is minutes of copying for a typo
  const state = dst?.db ? await runState(dst.db) : undefined;
  if (state && state !== 'done' && !c.o.mode)
    checks.push(check('no unfinished copy', [INTERRUPTED]));
  if (where.folder)
    checks.push(check('attachment files', await missingFiles(source, where.folder)));
  // a journal in a folder that a server last ran on PostgreSQL is an older copy of a diary that lives there now (export too: R3 N4)
  const marked = postgresMarker(src.endpoint);
  if (marked)
    checks.push(
      check("data folder is SQLite's", [
        dst
          ? `${marked} says a server last ran this folder on PostgreSQL, so its db.sqlite is an older copy that would put old data into a new database: delete the marker if you mean to migrate it`
          : `${marked} says a server last ran this folder on PostgreSQL, so its db.sqlite is an older copy of a diary that lives there now, and a dump of it would hold old data: dump the PostgreSQL database (--from postgres), or copy db.sqlite into a folder of its own and dump that; the marker is the server's guard, so do not delete it for this`,
      ]),
    );
  const size = await src.bytes();
  const need: [string, number, string][] = [];
  if (where.folder) {
    // scope: the files of every account, on purpose: the backup holds them all
    const sum = sql`SELECT coalesce(sum(bytes), 0) AS n FROM attachments`;
    const attached = Number((await source.rawRow<{ n: number | string }>(sum))?.n ?? 0);
    need.push([where.folder, 2 * size + attached, 'the backup']);
    if (dst?.endpoint.kind === 'sqlite') need.push([where.folder, 2 * size, 'the new journal']);
  }
  if (where.dumpDir) {
    need.push([where.dumpDir, 2 * size, 'the dump']);
    checks.push(check('dump folder is new or empty', await dumpFolderProblems(where.dumpDir, c)));
    const stale = await reusedDumpProblems(source, dst, where.dumpDir, c);
    if (stale) checks.push(check('the dump to resume is the source as it is now', stale));
  }
  checks.push(check('free disk', await diskProblems(need)));
  return checks;
}

const failedChecks = (checks: readonly Check[]): string =>
  checks
    .filter((k) => !k.ok)
    .map((k) => `FAILED  ${k.name}: ${k.problems.join('; ')}`)
    .join('\n');

/** The checks as lines for a terminal. */
export const formatChecks = (checks: readonly Check[]): string =>
  checks
    .map((k) => (k.ok ? `ok      ${k.name}` : `FAILED  ${k.name}: ${k.problems.join('; ')}`))
    .join('\n');

function refuseIf(checks: readonly Check[]): void {
  if (checks.every((k) => k.ok)) return;
  throw new DbToolError('PREFLIGHT', `refused, nothing was written:\n${failedChecks(checks)}`);
}

/** Progress for the person: a line when a table is done, and one for every 20 000 rows of a long one. */
function progress(c: Ctx): (p: Progress) => void {
  const last = new Map<string, number>();
  return (p) => {
    if (!p.done && p.rows - (last.get(p.table) ?? 0) < 20_000) return;
    last.set(p.table, p.rows);
    c.say(`${p.table}: ${p.rows} rows${p.done ? '' : ' ...'}`);
  };
}

/** What a person must know about a dump folder (ADR-0151, decision 7): said by `db export` and by `db migrate --via`, as the folder is written. */
const PLAIN_DUMP =
  'the dump is plain text (one NDJSON file per table, readable without Seshatlas) and holds everything the diary holds, whatever SESHATLAS_BACKUP_AGE_RECIPIENT says: keep it as private as the diary';

const version = (o: DbRunOptions) =>
  aboutInfo({ config: configFor(o.env, o.dataDir ?? '.') } as AppContext).version;

/** The dump of `db` in `dir`, written and read back against its checksums; with `--resume` one that is already there is reused. */
async function dumpTo(db: SourceDb, dir: string, c: Ctx): Promise<Manifest> {
  const { o } = c;
  if (o.mode === 'resume' && existsSync(join(dir, 'manifest.json'))) {
    c.say(
      `the dump in ${dir} is reused (--resume): it holds the source as it is now, and its files are read again against their checksums`,
    );
    return (await checkDump(dir, { keepSessions: c.keepSessions })).manifest;
  }
  c.say(
    `writing the dump in ${dir} (plain text, everything the diary holds, whatever SESHATLAS_BACKUP_AGE_RECIPIENT says: a failed run leaves it there)`,
  );
  const manifest = await inSnapshot(db, (s) =>
    exportDump(s, dir, {
      keepSessions: c.keepSessions,
      batch: o.batch,
      toolVersion: version(o),
      onProgress: progress(c),
      clean: c.clean,
    }),
  );
  await checkDump(dir, { keepSessions: c.keepSessions });
  return manifest;
}

/** The backup of a SQLite journal: the app's own `backup` (snapshot, attachments, thumbnails, packs), through this read-only handle. */
async function backupOf(src: SqliteSource, folder: string, c: Ctx): Promise<string> {
  c.say('writing the backup first (no flag skips it)');
  const config = configFor(c.o.env, folder);
  // backup() reads the configuration, the clock, the paths, the log and the database's `kind` and `backupTo`: nothing else is made
  const app = {
    config,
    db: src,
    log: c.log,
    clock: c.o.clock ?? Date.now,
    paths: dataPaths(folder),
  } as unknown as AppContext;
  return (await backup(app, undefined, {})).path;
}

/** What the rebuild of the search data does after the load, and tells the person. */
const reindexOf =
  (rebuild: Rebuild, c: Ctx): NonNullable<LoadOptions['reindex']> =>
  async (target) => {
    c.say('rebuilding the search index from the copied rows');
    const r = await rebuild(target);
    c.search = r;
    c.say(`search index rebuilt: ${r.readings} readings, ${r.entities} entities`);
  };

/** `resumable`: a run that wrote to a target (migrate, import) can go on with --resume; a read (export, verify) just runs again. */
const lostLock = (resumable: boolean, ...ends: End[]): void => {
  const why = ends.map((e) => e.lost()).find(Boolean);
  if (why)
    throw new DbToolError(
      'SERVER_RUNNING',
      `the one-server lock was lost during the run (${why}): a server may have started on the database; stop it, check, and run this again${resumable ? ' with --resume' : ''}`,
    );
};

/** What a dry run reports of the copy: the order, the counts, what is dropped. */
async function planOf(src: End, dst: End, c: Ctx, backupWhere: string): Promise<string[]> {
  const source = src.db as SourceDb;
  const lines = [
    `plan: copy ${labelOf(src.endpoint)} to ${labelOf(dst.endpoint)}`,
    `plan: backup first: ${backupWhere}`,
    'plan: rows to copy, in this order:',
  ];
  const width = Math.max(...copyOrder({ keepSessions: true }).map((t) => t.name.length));
  for (const spec of copyOrder({ keepSessions: c.keepSessions }))
    lines.push(`  ${spec.name.padEnd(width)}  ${await countRows(source, spec)}`);
  const sessions = TABLES.find((t) => t.name === 'sessions');
  if (sessions && !c.keepSessions)
    lines.push(
      `plan: dropped: sessions (${await countRows(source, sessions)} rows; everyone logs in again; --keep-sessions copies them)`,
    );
  lines.push(
    'plan: derived, rebuilt after the load and never copied: the search index of readings and entities',
  );
  return lines;
}

/** The ends of a copy: which way it goes, and the data folder (the SQLite end's folder: attachments, backups, the marker). */
function sides(from: Endpoint, to: Endpoint): { forward: boolean; folder: string } {
  if (from.kind === 'sqlite' && to.kind === 'postgres')
    return { forward: true, folder: from.folder };
  if (from.kind === 'postgres' && to.kind === 'sqlite')
    return { forward: false, folder: to.folder };
  throw new DbToolError(
    'ENDPOINT',
    from.kind === 'dump' || to.kind === 'dump'
      ? 'a dump folder is not a database: use db import to load one'
      : `both ends are ${from.kind === 'sqlite' ? 'SQLite folders' : 'PostgreSQL databases'}: this tool moves a diary between SQLite and PostgreSQL`,
  );
}

/** Moving a diary into a SQLite folder that the server marked as PostgreSQL's: the marker would now be wrong (m11-boot.md). */
function dropMarker(folder: string, notes: string[]): void {
  if (readMarker(folder) !== 'postgres') return;
  rmSync(join(folder, MARKER_FILE));
  notes.push(`removed ${join(folder, MARKER_FILE)}: this folder is SQLite's again`);
}

/**
 * The target against the source database read again, after a load that went through the dump in `dir`: the target must hold what
 * the source holds now, not only what the dump held. The report is that comparison, plus a check that the target holds the dump.
 */
async function verifyAgainstSource(
  source: SourceDb,
  target: Db,
  dump: VerifyReport,
  dir: string,
  c: Ctx,
): Promise<VerifyReport> {
  c.say('reading the source again and comparing it with the target');
  const live = await inSnapshot(source, (s) =>
    verify(dbSource(s, c.clean), target, {
      tables: copyOrder({ keepSessions: c.keepSessions }),
      batch: c.o.batch,
      sourceDb: s,
    }),
  );
  const differ = [
    ...dump.tables.filter((t) => !t.ok).map((t) => t.table),
    ...dump.checks.filter((k) => !k.ok).map((k) => k.name),
  ];
  live.checks.push(
    check(
      `the target holds the dump in ${dir}`,
      differ.length ? [`differs in: ${differ.join(', ')}`] : [],
    ),
  );
  live.ok = live.ok && !differ.length;
  return live;
}

/**
 * `seshatctl db migrate`: SQLite to PostgreSQL, or PostgreSQL to SQLite (the reverse path, the same tool with the ends swapped).
 * `from` and `to` are endpoints (endpoints.ts), both given.
 */
export async function dbMigrate(from: string, to: string, o: DbRunOptions): Promise<DbRunResult> {
  const c = start(o);
  const w = { env: o.env, dataDir: o.dataDir };
  const a = endpointOf(from, '--from', w);
  const b = endpointOf(to, '--to', w);
  const { forward, folder } = sides(a, b);
  const via = o.via ? resolve(o.via) : undefined;
  if (!forward && !via)
    throw new DbToolError(
      'BACKUP',
      'a PostgreSQL source needs --via <dir>: the dump of it, written and read back against its checksums before anything else, is the backup this tool takes (no flag skips it)',
    );
  const src = await openEnd(a, 'read', c);
  let dst: End | undefined;
  try {
    dst = await openEnd(b, 'write', c);
    const checks = await preflightChecks(src, dst, { folder, dumpDir: via }, c);
    if (c.dryRun) {
      const backupWhere = forward
        ? `an archive in ${join(folder, 'backups')} (the database, attachments, thumbnails and packs)`
        : `the dump of the source in ${via}, written and read back first`;
      return {
        ok: checks.every((k) => k.ok),
        checks,
        plan: await planOf(src, dst, c, backupWhere),
        cleaned: c.clean?.lines() ?? [],
        notes: [],
      };
    }
    refuseIf(checks);
    c.say(`preflight passed: ${checks.length} checks`);
    const source = src.db as SourceDb;
    // the backup first: an archive of a SQLite journal, or the dump of a PostgreSQL database
    let saved: string;
    if (forward) {
      saved = await backupOf(src.sqlite as SqliteSource, folder, c);
      if (via) await dumpTo(source, via, c);
    } else {
      saved = via as string;
      await dumpTo(source, saved, c);
    }
    c.say(`backup: ${saved}`);
    const target = await dst.create();
    const rebuild = o.rebuild ?? appRebuild(o.env, folder);
    const load: LoadOptions = {
      keepSessions: c.keepSessions,
      batch: o.batch,
      mode: o.mode,
      onProgress: progress(c),
      reindex: reindexOf(rebuild, c),
      clean: c.clean, // a load from a dump does not mend again; it names the cells the dump holds mended, if two rows turn out equal
    };
    c.say(`copying ${via ? `from the dump in ${via}` : `from ${labelOf(a)}`} to ${labelOf(b)}`);
    const result = via ? await importDump(via, target, load) : await copy(source, target, load);
    // a load that went through a dump is also compared with the source as it is now: the dump can be older than the source
    const report = via
      ? await verifyAgainstSource(source, target, result.report, via, c)
      : result.report;
    lostLock(true, src, dst);
    const notes: string[] = [];
    if (via) notes.push(`the dump in ${via} was kept: ${PLAIN_DUMP}`);
    if (!result.loaded)
      notes.push(
        'the target already held a finished copy: it was verified again, nothing was loaded',
      );
    if (report.ok) {
      if (dst.endpoint.kind === 'sqlite') dropMarker(folder, notes);
      notes.push(
        forward
          ? `next: set SESHATLAS_DATABASE_URL (and the other SESHATLAS_DATABASE_* settings) for the server and start it; db.sqlite was not changed, and stays the way back until the server has written to PostgreSQL`
          : 'next: unset SESHATLAS_DATABASE_URL and start the server on this folder; the PostgreSQL database was not changed',
      );
    }
    return {
      ok: report.ok,
      checks,
      plan: [],
      cleaned: c.clean?.lines() ?? [],
      backup: saved,
      report,
      ...(c.search ? { search: c.search } : {}),
      notes,
    };
  } finally {
    await dst?.close();
    await src.close();
  }
}

/** The checks of a target alone (an import has no source database): the library's own, minus the source's. */
async function targetChecks(dst: End): Promise<Check[]> {
  const db = dst.db;
  if (!db) return newTarget(dst);
  const mine = await hasTable(db, PROGRESS_TABLE);
  return [
    check('target schema', schemaDiff(schemaLines(), await catalogLines(db))),
    check('target text order', [await localeProblem(db)]),
    ...(mine ? [] : [check('target empty', await filledTables(db))]),
  ];
}

/** `seshatctl db export <dir>`: a dump of the database `from` names, after the same checks as a migration. */
export async function dbExport(from: string, dir: string, o: DbRunOptions): Promise<DbRunResult> {
  const c = start(o);
  const a = endpointOf(from, '--from', { env: o.env, dataDir: o.dataDir });
  const out = resolve(dir);
  const src = await openEnd(a, 'read', c);
  try {
    const checks = await preflightChecks(src, undefined, { dumpDir: out }, c);
    const notes: string[] = [];
    if (c.dryRun)
      return {
        ok: checks.every((k) => k.ok),
        checks,
        plan: [`plan: write the dump of ${labelOf(a)} in ${out}`],
        cleaned: c.clean?.lines() ?? [],
        notes,
      };
    refuseIf(checks);
    const manifest = await dumpTo(src.db as SourceDb, out, c);
    lostLock(false, src);
    notes.push(PLAIN_DUMP);
    return {
      ok: true,
      checks,
      plan: [],
      cleaned: c.clean?.lines() ?? [],
      backup: out,
      manifest,
      notes,
    };
  } finally {
    await src.close();
  }
}

/** The data folder of a PostgreSQL deployment (packs, attachments): the rebuild of the search data makes an app context in it. */
function dataFolder(o: DbRunOptions): string {
  if (!o.dataDir)
    throw new DbToolError(
      'ENDPOINT',
      'pass --data-dir <dir> or set SESHATLAS_DATA_DIR: the folder of this diary (packs, attachments, thumbnails)',
    );
  return resolve(o.dataDir);
}

/** `seshatctl db import <dir>`: a dump into an empty database (or a journal that holds this tool's interrupted run). */
export async function dbImport(dir: string, to: string, o: DbRunOptions): Promise<DbRunResult> {
  const c = start(o);
  const from = resolve(dir);
  const b = endpointOf(to, '--to', { env: o.env, dataDir: o.dataDir });
  // a dump that is not whole is refused before anything is opened
  const { manifest } = await checkDump(from, { keepSessions: c.keepSessions });
  // before the target is opened, and in a dry run too: a PostgreSQL target with no data folder is refused as the real run is (R3 N3)
  const folder = b.kind === 'sqlite' ? b.folder : dataFolder(o);
  const dst = await openEnd(b, 'write', c);
  try {
    const checks = [
      check('server not running', []),
      check('dump files', []),
      ...(await targetChecks(dst)),
    ];
    if (c.dryRun)
      return {
        ok: checks.every((k) => k.ok),
        checks,
        plan: [`plan: load the dump in ${from} into ${labelOf(b)}, then rebuild the search index`],
        cleaned: [],
        notes: [],
      };
    refuseIf(checks);
    const target = await dst.create();
    const load: LoadOptions = {
      keepSessions: c.keepSessions,
      batch: o.batch,
      mode: o.mode,
      onProgress: progress(c),
      reindex: reindexOf(o.rebuild ?? appRebuild(o.env, folder), c),
    };
    c.say(`loading the dump in ${from} into ${labelOf(b)}`);
    const result = await importDump(from, target, load);
    lostLock(true, dst);
    const notes: string[] = [];
    if (!result.loaded)
      notes.push(
        'the target already held a finished copy: it was verified again, nothing was loaded',
      );
    if (result.report.ok && b.kind === 'sqlite') dropMarker(b.folder, notes);
    const sessions = manifest.tables.find((t) => t.name === 'sessions')?.rows ?? 0;
    if (result.report.ok && sessions && !c.keepSessions)
      notes.push(
        `the dump holds ${sessions} login sessions, which were not loaded: everyone logs in again (--keep-sessions loads them)`,
      );
    if (result.report.ok) {
      // a dump carries rows; the files of the attachments come with the data folder, so say which are not in this one
      const gone = await missingFiles(target, folder);
      if (gone.length)
        notes.push(
          `attachment files are missing from ${folder}: copy the attachments folder of the diary there (a backup holds it)`,
          ...gone,
        );
    }
    return {
      ok: result.report.ok,
      checks,
      plan: [],
      cleaned: [],
      report: result.report,
      ...(c.search ? { search: c.search } : {}),
      notes,
    };
  } finally {
    await dst.close();
  }
}

/** `seshatctl db verify`: both ends read in full and compared, as the end of a migration does. `from` may be a dump folder. */
export async function dbVerify(from: string, to: string, o: DbRunOptions): Promise<DbRunResult> {
  const c = start(o);
  const w = { env: o.env, dataDir: o.dataDir };
  const a = endpointOf(from, '--from', { ...w, dump: true });
  const b = endpointOf(to, '--to', w);
  const dump =
    a.kind === 'dump' ? await checkDump(a.dir, { keepSessions: c.keepSessions }) : undefined;
  const src = a.kind === 'dump' ? undefined : await openEnd(a, 'read', c);
  let dst: End | undefined;
  try {
    dst = await openEnd(b, 'read', c);
    const tables = copyOrder({ keepSessions: c.keepSessions });
    const compare = (from: SourceDb | undefined, target: SourceDb) =>
      verify(
        from
          ? dbSource(from, c.clean)
          : dumpSource((a as { dir: string }).dir, (dump as NonNullable<typeof dump>).manifest),
        target,
        { tables, batch: o.batch, sourceDb: from },
      );
    c.say(`reading both ends in full: ${labelOf(a)} and ${labelOf(b)}`);
    // each database end is read as one snapshot (a change meanwhile is a difference reported, not a table read at another moment)
    const report = await inSnapshot(dst.db as SourceDb, (target) =>
      src
        ? inSnapshot(src.db as SourceDb, (from) => compare(from, target))
        : compare(undefined, target),
    );
    lostLock(false, ...(src ? [src, dst] : [dst]));
    // not a refusal: a verify only reads, and comparing an old copy with the database that replaced it is what some want to see
    const notes = [a, b].flatMap((e) => {
      const marked = postgresMarker(e);
      return marked
        ? [
            `${marked} says a server last ran this folder on PostgreSQL, so its db.sqlite is an older copy of a diary that lives there now: differences are to be expected`,
          ]
        : [];
    });
    return {
      ok: report.ok,
      checks: [],
      plan: [],
      cleaned: c.clean?.lines() ?? [],
      report,
      notes,
    };
  } finally {
    await dst?.close();
    await src?.close();
  }
}
