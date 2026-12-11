// Data-directory commands (SPEC §14.2, §14.3): mirror export/import and backup. The server library
// is loaded on demand, so `pack validate` never needs the native modules.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Command } from 'commander';
import { EXIT } from './validate.js';

type Lib = typeof import('@seshatlas/server/lib');
type App = Awaited<ReturnType<Lib['openDataDir']>>;

interface DataOpts {
  dataDir?: string;
}

/**
 * The file a server leaves in its data folder once it has started on PostgreSQL (`MARKER_FILE` in the server's
 * db/storage-guards.ts; the server library is loaded only after the check below, so this package cannot import it). A
 * PostgreSQL deployment has no `db.sqlite`: the marker is what tells such a folder from a mistyped one.
 */
const POSTGRES_MARKER = '.storage-backend';

/**
 * Opens the data directory the command names, runs `fn`, closes it. With `mustExist` the folder must belong to a deployment
 * (`db.sqlite`, or the PostgreSQL marker): a mistyped --data-dir must not make an empty database or open the wrong folder.
 * Which storage it then opens is the environment's (SESHATLAS_DATABASE_URL), through the server's own guards.
 */
export async function withDataDir<T>(
  opts: DataOpts,
  mustExist: boolean,
  fn: (lib: Lib, app: App) => Promise<T>,
): Promise<T> {
  const given = opts.dataDir ?? process.env.SESHATLAS_DATA_DIR;
  if (!given) throw new Error('pass --data-dir <dir> or set SESHATLAS_DATA_DIR');
  const dir = resolve(given);
  if (mustExist && !existsSync(join(dir, 'db.sqlite')) && !existsSync(join(dir, POSTGRES_MARKER)))
    throw new Error(
      `no database in ${dir}: it has no db.sqlite, and no ${POSTGRES_MARKER} (the file a server leaves there once it has run on PostgreSQL)`,
    );
  process.umask(0o077); // the journal is private: everything created here is owner-only
  const lib = await import('@seshatlas/server/lib');
  const app = await lib.openDataDir(dir);
  try {
    return await fn(lib, app);
  } finally {
    await lib.closeDataDir(app);
  }
}

async function accountId(lib: Lib, app: App, username: string): Promise<string> {
  const account = await lib.accountByUsername(app, username);
  if (!account) throw new Error(`--user: no account named ${username.toLowerCase()}`);
  return account.id;
}

const DATA_DIR = ['--data-dir <dir>', 'data directory (default: $SESHATLAS_DATA_DIR)'] as const;
const say = (line: string) => process.stdout.write(`${line}\n`);

export function addDataCommands(cli: Command): void {
  cli
    .command('export')
    .description('export data')
    .command('mirror')
    .description(
      'write the plain-file mirror (SPEC §14.3) of one account to <dir>, replacing a previous mirror there',
    )
    .argument('<dir>', 'mirror directory')
    .option(...DATA_DIR)
    .option('--user <username>', 'whose mirror (required when there is more than one account)')
    .action((dir: string, opts: DataOpts & { user?: string }) =>
      withDataDir(opts, true, async (lib, app) => {
        const userId = opts.user === undefined ? undefined : await accountId(lib, app, opts.user);
        const r = await lib.exportMirror(app, resolve(dir), userId === undefined ? {} : { userId });
        const c = r.counts;
        say(
          `mirror written to ${resolve(dir)}: ${c.readings} readings, ${c.packs} packs, ${c.attachments} attachments, ${c.tombstones} tombstones`,
        );
      }),
    );

  cli
    .command('import')
    .description('import data')
    .command('mirror')
    .description(
      'rebuild an empty data directory from a mirror (then set a passphrase in the app), or with --as add the mirror to a data directory that has accounts, as a new account',
    )
    .argument('<dir>', 'mirror directory')
    .option(...DATA_DIR)
    .option(
      '--as <username>',
      'import as a NEW account with this username into a data directory that already has accounts; nothing of the others changes',
    )
    .action((dir: string, opts: DataOpts & { as?: string }) => {
      if (!existsSync(join(resolve(dir), 'index.yaml')))
        throw new Error(`${resolve(dir)} is not a Seshatlas mirror (no index.yaml)`);
      return withDataDir(opts, false, async (lib, app) => {
        const r = await lib.importMirror(
          app,
          resolve(dir),
          opts.as === undefined ? {} : { as: opts.as },
        );
        say(
          `imported ${r.readings} readings, ${r.attachments} attachments; packs: ${r.packs.installed.length} installed, ${r.packs.unchanged.length} already present`,
        );
        if (r.packs.not_installed.length)
          say(
            `not installed, because the mirror leaves them out (not shared): ${r.packs.not_installed.join(', ')}. Restore them from a backup.`,
          );
        if (opts.as !== undefined)
          say(
            `the new account ${opts.as.toLowerCase()} is a member with no passphrase yet: an administrator gives it one with a reset link (Settings, People), or run seshatctl users reset ${opts.as.toLowerCase()}`,
          );
      });
    });

  // `seshatctl users` belongs to the accounts commands (users.ts); `export` is the data half of it. Whichever registers
  // first creates the command, the other adds to it.
  const users =
    cli.commands.find((c) => c.name() === 'users') ??
    cli.command('users').description('accounts of this instance');
  users
    .command('export')
    .description(
      'write everything one account holds (its mirror files, photos and thumbnails) to a new <dir>: what "Download my data" gives, with no size limit, for any account',
    )
    .argument('<username>', 'whose data')
    .argument('<dir>', 'a directory that does not exist yet')
    .option(...DATA_DIR)
    .action((username: string, dir: string, opts: DataOpts) =>
      withDataDir(opts, true, async (lib, app) => {
        const c = await lib.exportAccountToDir(app, username, resolve(dir));
        say(
          `${c.readings} readings, ${c.entities} entities, ${c.attachments} photos written to ${resolve(dir)}`,
        );
      }),
    );

  const backup = cli
    .command('backup')
    .description(
      'write a backup, the database (a SQLite snapshot, or on PostgreSQL the portable dump of one read-only snapshot) with attachments, thumbs and packs, as a tarball (encrypted with age when SESHATLAS_BACKUP_AGE_RECIPIENT is set)',
    )
    .argument('[dest]', 'directory for the archive (default: <data-dir>/backups)')
    .option(...DATA_DIR)
    .option('--no-gzip', 'write a plain .tar')
    .action((dest: string | undefined, opts: DataOpts & { gzip: boolean }) =>
      withDataDir(opts, true, async (lib, app) => {
        const r = await lib.backup(app, dest === undefined ? undefined : resolve(dest), {
          gzip: opts.gzip,
        });
        say(
          `backup written to ${r.path} (${r.files} files, ${r.bytes} bytes${r.encrypted ? ', encrypted with age' : ''})`,
        );
      }),
    );

  backup
    .command('decrypt')
    .description(
      'decrypt a .age backup with your private key file (SQLite backup: extract the result into an empty data directory; PostgreSQL backup: the result holds dump/, restore it with seshatctl db import)',
    )
    .argument('<file>', 'the encrypted backup, e.g. seshatlas-backup-<stamp>.tar.gz.age')
    .requiredOption('--identity <file>', 'age identity (private key) file, as age-keygen writes it')
    .option('--out <file>', 'where to write the archive (default: <file> without .age)')
    .action(async (file: string, opts: { identity: string; out?: string }) => {
      const lib = await import('@seshatlas/server/lib');
      const from = resolve(file);
      const out = resolve(
        opts.out ?? (from.endsWith('.age') ? from.slice(0, -4) : `${from}.decrypted`),
      );
      process.umask(0o077); // the decrypted archive is as private as the journal
      await lib.decryptBackup(from, resolve(opts.identity), out); // its errors are written for people and never hold the key
      say(
        `decrypted to ${out}; a SQLite backup: extract it into an empty data directory; a PostgreSQL backup: extract it and restore its dump/ folder with seshatctl db import, see docs/handoffs/m11-backup.md`,
      );
    });

  backup
    .command('verify')
    .description(
      'check that a backup is whole: read every member against its manifest and, with --restore-to, load it into a scratch database and verify that; exit 0 ok, 1 warnings only, 2 a problem',
    )
    .argument('<file>', 'the backup, e.g. seshatlas-backup-<stamp>.tar.gz or .tar.gz.age')
    .option('--identity <file>', 'age identity (private key) file, for a .age backup')
    .option(
      '--restore-to <scratch>',
      'a NEW SQLite file, or the postgres:// URL of an EMPTY PostgreSQL database that is not the live one (TLS follows SESHATLAS_DATABASE_SSL as for the server: a host that is not this machine is verified unless it says off, and the URL carries no sslmode; a password in the URL shows in the process list: prefer PGPASSWORD or SESHATLAS_DATABASE_PASSWORD)',
    )
    .action(async (file: string, opts: { identity?: string; restoreTo?: string }) => {
      process.umask(0o077); // a scratch SQLite file is as private as the journal
      const lib = await import('@seshatlas/server/lib');
      const verdict = await lib.verifyBackup(resolve(file), {
        identity: opts.identity === undefined ? undefined : resolve(opts.identity),
        restoreTo: opts.restoreTo,
      });
      say(lib.renderVerdict(verdict));
      process.exitCode =
        verdict.status === 'failed'
          ? EXIT.errors
          : verdict.status === 'warn'
            ? EXIT.warnings
            : EXIT.ok;
    });

  cli
    .command('mcp')
    .description('MCP clients (docs/MCP-CLIENTS.md)')
    .command('token')
    .description('create a local token for the stdio bridge; printed once, stored hashed')
    .option(...DATA_DIR)
    .option('--name <name>', 'name shown in Connected apps', 'Local stdio')
    .option('--days <n>', 'days until it expires (1 to 365)', '90')
    .option(
      '--scopes <list>',
      'scopes to grant, space- or comma-separated (default: the minimal set, context:read)',
    )
    .option(
      '--user <username>',
      'whose token it is (required when more than one account can log in)',
    )
    .action(
      async (opts: DataOpts & { name: string; days: string; scopes?: string; user?: string }) => {
        const out = await withDataDir(
          opts,
          true,
          async (lib, app) =>
            await lib.createLocalMcpToken(app, {
              name: opts.name,
              days: Number(opts.days),
              scopes: opts.scopes,
              user: opts.user,
            }),
        );
        say(out.token);
        process.stderr.write(
          'Token shown once. Set SESHATLAS_TOKEN to it for seshatlas-mcp; revoke it in Connected apps. MCP is off until you switch it on in Settings (Connected apps).\n',
        );
      },
    );
}
