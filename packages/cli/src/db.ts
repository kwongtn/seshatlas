// `seshatctl db export|import|verify|migrate`: a diary between SQLite and PostgreSQL, and the plain dump of either (ADR-0151, on the
// library of ADR-0145; the matrix of what may run beside a server is docs/handoffs/m11-cli-matrix.md). The server library is loaded
// on demand. It decides its database once, when it loads, from the environment (db/backend.ts); the search index is rebuilt by the
// app's own code, so before loading it this file sets the environment to the database that is written (the target), and hands the
// engine the environment as the person set it.
//   stdout: the verify table, the checks, the plan and the cleaned cells; stderr: progress. Exit 0 ok, 1 the data differs (the
//   verify table says where), 2 refused or failed (`main.ts` prints `seshatctl: <message>`); a dry run exits 2 when a check fails.
import type { Command } from 'commander';

type Lib = typeof import('@seshatlas/server/lib');
type Result = Awaited<ReturnType<Lib['dbMigrate']>>;

interface Opts {
  dataDir?: string;
  from?: string;
  to?: string;
  via?: string;
  keepSessions?: boolean;
  dryRun?: boolean;
  resume?: boolean;
  restart?: boolean;
  clean?: boolean;
}

const DATA_DIR = ['--data-dir <dir>', 'data directory (default: $SESHATLAS_DATA_DIR)'] as const;
const KEEP = [
  '--keep-sessions',
  'copy the login sessions too (default: dropped, everyone logs in again)',
] as const;
const WHERE =
  'a data folder, a postgres:// URL (leave its password out, it shows in the process list: set SESHATLAS_DATABASE_PASSWORD or SESHATLAS_DATABASE_PASSWORD_FILE), or the word sqlite (--data-dir) or postgres (the environment)';

const out = (line: string) => process.stdout.write(`${line}\n`);
const progress = (line: string) => process.stderr.write(`${line}\n`);

const names = (where: string) => /^(?:postgres(?:ql)?:\/\/|postgres$)/i.test(where);
const configured = (env: NodeJS.ProcessEnv) =>
  Boolean(env.SESHATLAS_DATABASE_URL || env.SESHATLAS_DATABASE_URL_FILE);
/** Where the diary lives when nothing says: what the environment configures, the way the server reads it. */
const here = (env: NodeJS.ProcessEnv) => (configured(env) ? 'postgres' : 'sqlite');

/** Both ends of a copy: the SQLite folder to the configured PostgreSQL, or what is given with the other end swapped in. */
function ends(from: string | undefined, to: string | undefined): [string, string] {
  if (from !== undefined && to !== undefined) return [from, to];
  if (from !== undefined) return [from, names(from) ? 'sqlite' : 'postgres'];
  if (to !== undefined) return [names(to) ? 'sqlite' : 'postgres', to];
  return ['sqlite', 'postgres'];
}

/**
 * Loads the server library for the database that is written (`written`: PostgreSQL or SQLite), runs `fn` with the options of the
 * engine, and prints. The environment given to the engine is the one the person set: the process's own is changed for the loader.
 */
async function run(
  opts: Opts,
  written: 'postgres' | 'sqlite',
  fn: (lib: Lib, o: Parameters<Lib['dbMigrate']>[2]) => Promise<Result>,
  show: (r: Result, lib: Lib) => void,
): Promise<void> {
  if (opts.resume && opts.restart) throw new Error('use --resume or --restart, not both');
  const env = { ...process.env };
  if (written === 'sqlite') {
    delete process.env.SESHATLAS_DATABASE_URL;
    delete process.env.SESHATLAS_DATABASE_URL_FILE;
  } else if (!configured(process.env)) {
    // only so that the library loads the PostgreSQL tables: the engine reads the real URL from the options it is given
    process.env.SESHATLAS_DATABASE_URL = 'postgres://seshatctl@localhost/seshatlas';
  }
  process.umask(0o077); // a dump and a new journal are as private as the diary
  const lib = await import('@seshatlas/server/lib');
  const dataDir = opts.dataDir ?? env.SESHATLAS_DATA_DIR;
  const r = await fn(lib, {
    env,
    dataDir,
    say: progress,
    keepSessions: opts.keepSessions === true,
    dryRun: opts.dryRun === true,
    mode: opts.resume ? 'resume' : opts.restart ? 'restart' : undefined,
    clean: opts.clean === true,
    via: opts.via,
  });
  show(r, lib);
  if (opts.dryRun) process.exitCode = r.ok ? 0 : 2;
  else if (!r.ok) process.exitCode = 1;
}

/** Everything a run has to say, in the order a person reads it. */
function show(r: Result, lib: Lib): void {
  if (r.plan.length) for (const line of r.plan) out(line);
  if (r.checks.length) out(lib.formatChecks(r.checks));
  if (r.cleaned.length) {
    out(
      `--clean mended ${r.cleaned.length} cells (the source was not changed); by table, row and column:`,
    );
    for (const line of r.cleaned) out(`  ${line}`);
  }
  if (r.backup) out(`backup: ${r.backup}`);
  if (r.manifest) {
    const m = r.manifest;
    out(`dump: ${m.tables.length} tables, ${m.tables.reduce((n, t) => n + t.rows, 0)} rows`);
  }
  if (r.search)
    out(`search index rebuilt: ${r.search.readings} readings, ${r.search.entities} entities`);
  if (r.report) out(lib.formatReport(r.report));
  for (const line of r.notes) out(line);
}

export function addDbCommands(cli: Command): void {
  const db = cli
    .command('db')
    .description(
      'move a diary between SQLite and PostgreSQL (migrate, and back), or write and read its plain dump; stop the server first',
    );

  db.command('export')
    .description(
      'write the dump of a database to a new folder: one NDJSON file per table and a manifest with the checksums',
    )
    .argument('<dir>', 'a folder that does not exist yet, or is empty')
    .option(
      '--from <where>',
      `the database to dump: ${WHERE} (default: what the environment configures)`,
    )
    .option(...DATA_DIR)
    .option(...KEEP)
    .option(
      '--clean',
      'write the cells PostgreSQL would refuse (a NUL, a lone surrogate) mended; the database is not changed',
    )
    .option('--dry-run', 'run the checks and say what would be written; write nothing')
    .action((dir: string, opts: Opts) => {
      const from = opts.from ?? here(process.env);
      return run(
        opts,
        names(from) ? 'postgres' : 'sqlite',
        (lib, o) => lib.dbExport(from, dir, o),
        show,
      );
    });

  db.command('import')
    .description('load a dump into an empty database (the target is made if it is not there yet)')
    .argument('<dir>', 'a dump folder (db export writes one)')
    .option(
      '--to <where>',
      `the database to fill: ${WHERE} (default: what the environment configures)`,
    )
    .option(...DATA_DIR)
    .option(...KEEP)
    .option('--resume', 'continue a load that was interrupted, after its last committed batch')
    .option('--restart', 'empty what an interrupted load wrote, and load again')
    .option('--dry-run', 'run the checks; write nothing')
    .action((dir: string, opts: Opts) => {
      const to = opts.to ?? here(process.env);
      return run(
        opts,
        names(to) ? 'postgres' : 'sqlite',
        (lib, o) => lib.dbImport(dir, to, o),
        show,
      );
    });

  db.command('verify')
    .description(
      'read both ends in full and compare every table (rows and checksums); the source may be a dump folder. Exit 1 when they differ',
    )
    .option('--from <where>', `the source: ${WHERE}, or a dump folder (default: sqlite)`)
    .option('--to <where>', `the target: ${WHERE} (default: postgres)`)
    .option(...DATA_DIR)
    .option(...KEEP)
    .option('--clean', 'compare with the source as --clean copies it')
    .action((opts: Opts) => {
      const [from, to] = ends(opts.from, opts.to);
      return run(
        opts,
        names(to) ? 'postgres' : 'sqlite',
        (lib, o) => lib.dbVerify(from, to, o),
        show,
      );
    });

  db.command('migrate')
    .description(
      'copy the diary from SQLite to PostgreSQL (default), or back with --from postgres --to sqlite; a backup is written first, and the target is then compared with the source read again (with --via also with the dump; --resume with --via first checks that dump against the source)',
    )
    .option('--from <where>', `the source: ${WHERE} (default: sqlite)`)
    .option('--to <where>', `the target: ${WHERE} (default: postgres)`)
    .option(...DATA_DIR)
    .option(
      '--via <dir>',
      'also keep the dump of the source in this new folder and load from it (a PostgreSQL source needs it: the dump is its backup); the dump is plain text and holds the whole diary, so keep the folder as private as the diary',
    )
    .option(...KEEP)
    .option(
      '--clean',
      'mend in the copy the cells PostgreSQL would refuse (a NUL, a lone surrogate); the source is not changed, every mended cell is listed',
    )
    .option('--dry-run', 'run every check and say what would be copied and dropped; write nothing')
    .option('--resume', 'continue a copy that was interrupted, after its last committed batch')
    .option('--restart', 'empty what an interrupted copy wrote, and copy again')
    .action((opts: Opts) => {
      const [from, to] = ends(opts.from, opts.to);
      return run(
        opts,
        names(to) ? 'postgres' : 'sqlite',
        (lib, o) => lib.dbMigrate(from, to, o),
        show,
      );
    });
}
