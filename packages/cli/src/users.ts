// `seshatctl users` (MU.5b): the operator's accounts commands on a data directory, and the way back in when no administrator can
// log in. Stop the server first, or restart it afterwards: charts and the login throttle live in its memory. Nothing here reads
// a reading or a name: a list shows usernames, roles, status and last login; a new passphrase comes from a prompt or a file, never
// from the command line.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import type { Command } from 'commander';

type Lib = typeof import('@seshatlas/server/lib');
type App = Awaited<ReturnType<Lib['openDataDir']>>;

interface DataOpts {
  dataDir?: string;
}

// The same opening as data.ts: its helper is not exported, and that file belongs to another slice.
async function withDataDir<T>(opts: DataOpts, fn: (lib: Lib, app: App) => Promise<T>): Promise<T> {
  const given = opts.dataDir ?? process.env.SESHATLAS_DATA_DIR;
  if (!given) throw new Error('pass --data-dir <dir> or set SESHATLAS_DATA_DIR');
  const dir = resolve(given);
  if (!existsSync(join(dir, 'db.sqlite'))) throw new Error(`no database in ${dir}`);
  process.umask(0o077); // the journal is private: everything created here is owner-only
  const lib = await import('@seshatlas/server/lib');
  const app = await lib.openDataDir(dir);
  try {
    return await fn(lib, app);
  } finally {
    await lib.closeDataDir(app);
  }
}

const DATA_DIR = ['--data-dir <dir>', 'data directory (default: $SESHATLAS_DATA_DIR)'] as const;
const say = (line: string) => process.stdout.write(`${line}\n`);

/** One line from a terminal with the typing hidden; Ctrl-C cancels. */
function hidden(question: string): Promise<string> {
  return new Promise((done, fail) => {
    const stdin = process.stdin;
    process.stderr.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let typed = '';
    const end = (settle: () => void) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off('data', onData);
      process.stderr.write('\n');
      settle();
    };
    const onData = (chunk: string) => {
      for (const c of chunk) {
        if (c === '\r' || c === '\n' || c === '\u0004') return end(() => done(typed));
        if (c === '\u0003') return end(() => fail(new Error('cancelled')));
        typed = c === '\u007f' || c === '\b' ? typed.slice(0, -1) : typed + c;
      }
    };
    stdin.on('data', onData);
  });
}

/** The new passphrase: from a file, else asked twice on a terminal, else the first line of a pipe. Never from an argument. */
async function newPassphrase(file: string | undefined): Promise<string> {
  if (file) return (await readFile(resolve(file), 'utf8')).split(/\r?\n/)[0] ?? ''; // the first line, as the help says
  if (process.stdin.isTTY) {
    const first = await hidden('New passphrase (at least 12 characters): ');
    if (first !== (await hidden('Again: '))) throw new Error('the two entries differ');
    return first;
  }
  const rl = createInterface({ input: process.stdin });
  for await (const line of rl) return line.replace(/\r$/, '');
  throw new Error('no passphrase: use --passphrase-file <file>, or type it at a terminal');
}

/** The username typed again: `--confirm`, else asked on a terminal, else refused. */
async function typed(username: string, given: string | undefined): Promise<string> {
  if (given !== undefined) return given;
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error(`type the username to confirm: add --confirm ${username.toLowerCase()}`);
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    return await rl.question(
      `This erases ${username.toLowerCase()} and everything it holds, for good. Type the username to confirm: `,
    );
  } finally {
    rl.close();
  }
}

export function addUsersCommands(cli: Command): void {
  // `seshatctl users export` is the data half (data.ts): whichever registers first creates the command, the other adds to it.
  const users =
    cli.commands.find((c) => c.name() === 'users') ??
    cli.command('users').description('accounts of this instance');

  users
    .command('list')
    .description('usernames, roles, status and last login (metadata only)')
    .option(...DATA_DIR)
    .action((opts: DataOpts) =>
      withDataDir(opts, async (lib, app) => {
        const rows = await lib.listAccounts(app);
        const when = (ms: number | null) => (ms === null ? 'never' : new Date(ms).toISOString());
        const width = Math.max(8, ...rows.map((r) => r.username.length));
        say(`${'USERNAME'.padEnd(width)}  ROLE    STATUS    LAST LOGIN`);
        for (const r of rows)
          say(
            `${r.username.padEnd(width)}  ${r.role.padEnd(6)}  ${r.status.padEnd(8)}  ${when(r.last_login_ms)}`,
          );
      }),
    );

  users
    .command('disable')
    .description('sign the account out everywhere and stop its apps; its data stays')
    .argument('<username>')
    .option(...DATA_DIR)
    .action((username: string, opts: DataOpts) =>
      withDataDir(opts, async (lib, app) => {
        const gone = await lib.disableAccount(app, username);
        say(
          `disabled ${username.toLowerCase()}: ${gone.sessions} sessions and ${gone.tokens} app tokens ended`,
        );
      }),
    );

  users
    .command('enable')
    .description('let a disabled account log in again')
    .argument('<username>')
    .option(...DATA_DIR)
    .action((username: string, opts: DataOpts) =>
      withDataDir(opts, async (lib, app) => {
        await lib.enableAccount(app, username);
        say(`enabled ${username.toLowerCase()}`);
      }),
    );

  users
    .command('reset')
    .description(
      'set a new passphrase and end every session and app of the account (the way back in when no administrator can log in)',
    )
    .argument('<username>')
    .option(...DATA_DIR)
    .option(
      '--passphrase-file <file>',
      'read the new passphrase from the first line of this file (default: ask)',
    )
    .option('--make-admin', 'also make the account an administrator')
    .action((username: string, opts: DataOpts & { passphraseFile?: string; makeAdmin?: boolean }) =>
      withDataDir(opts, async (lib, app) => {
        const passphrase = await newPassphrase(opts.passphraseFile);
        const r = await lib.resetAccount(app, username, passphrase, {
          makeAdmin: opts.makeAdmin === true,
        });
        say(
          `new passphrase set for ${username.toLowerCase()}; its sessions and apps ended${r.promoted ? '; now an administrator' : ''}`,
        );
      }),
    );

  users
    .command('delete')
    .description(
      'erase the account and everything it holds, for good (backups keep a copy until they rotate)',
    )
    .argument('<username>')
    .option(...DATA_DIR)
    .option('--confirm <username>', 'the username again, instead of being asked')
    .action((username: string, opts: DataOpts & { confirm?: string }) =>
      withDataDir(opts, async (lib, app) => {
        await lib.deleteAccount(app, username, await typed(username, opts.confirm));
        say(`deleted ${username.toLowerCase()}`);
      }),
    );
}
