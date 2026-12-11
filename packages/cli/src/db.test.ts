// seshatctl db as a real process (tsx) in a scrubbed environment (ADR-0151, docs/handoffs/m11-cli-matrix.md): export, import, verify
// and migrate between SQLite data folders, dump folders and PostgreSQL; one test for each refusal (exit 2), and exit 1 where the
// data differs. The part with PostgreSQL is skipped without SESHATLAS_TEST_DATABASE_URL (`corepack pnpm pg:up`; its scratch
// databases carry SESHATLAS_TEST_DB_PREFIX and are dropped). The standing test there is the round trip SQLite folder -> dump ->
// PostgreSQL -> dump -> SQLite folder, by export and import and again by migrate and back, with every table checksum equal.
// The test process never loads the server library for its backend: it only writes fixtures, and asks PostgreSQL with `Cluster`.
// Not here, because a process cannot be made to stop at the right moment: an interrupted copy (apps/server/src/dbtool/run.pg.test.ts),
// and too little free disk (run.test.ts); both are refusals of the same engine.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { MARKER_FILE, writeMarker } from '../../../apps/server/src/db/storage-guards.js';
import { pgSchema } from '../../../apps/server/src/dbtool/backend.js';
import {
  fillAllTables,
  fillFolder,
  rawHandle,
} from '../../../apps/server/src/dbtool/fixtures-dbtool.js';
import { holdServerLock, pgScratch } from '../../../apps/server/src/dbtool/fixtures-pg.js';
import { Cluster } from '../../../apps/server/src/test/pg-cluster.js';
import { prefixFromEnv } from '../../../apps/server/src/test/pg-scratch.js';

const url = process.env.SESHATLAS_TEST_DATABASE_URL;
const run = promisify(execFile);
const main = join(import.meta.dirname, 'main.ts');
const tsx = join(import.meta.dirname, '../../../node_modules/.bin/tsx');
const MARKER = 'SECRET-MARKER';
const SLOW = 300_000;

interface Out {
  code: number;
  stdout: string;
  stderr: string;
}
/** Everything the commands printed: the tests at the end check that no password and no value of the diary is among it. */
const printed: string[] = [];

/** One `seshatctl db ...` process in a scrubbed environment: the way an operator runs it, with the server's variables. */
async function ctl(env: Record<string, string>, ...args: string[]): Promise<Out> {
  const full = { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', ...env };
  try {
    const r = await run(tsx, [main, 'db', ...args], { env: full, maxBuffer: 64 * 1024 * 1024 });
    printed.push(r.stdout, r.stderr);
    return { code: 0, ...r };
  } catch (e) {
    const err = e as Out;
    printed.push(err.stdout, err.stderr);
    return { code: err.code, stdout: err.stdout, stderr: err.stderr };
  }
}
/** No database in the environment: SQLite folders only. */
const lite = (...args: string[]) => ctl({}, ...args);

let tmp = '';
const at = (name: string) => join(tmp, name); // a path that does not exist yet
const diary = async (name: string, rows = 3, plant?: Parameters<typeof fillFolder>[2]) => {
  await fillFolder(at(name), rows, plant);
  return at(name);
};
const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const sums = async (dir: string) =>
  Object.fromEntries(
    (
      JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')) as {
        tables: { name: string; rows: number; checksum: string }[];
      }
    ).tables.map((t) => [t.name, `${t.rows} ${t.checksum}`]),
  );
const mode = (p: string) => statSync(p).mode & 0o777;
/** A refusal: exit 2, one `seshatctl: ...` line on stderr that matches, and nothing on stdout. */
const refused = (out: Out, message: RegExp) => {
  expect(out.code, `${out.stdout}\n${out.stderr}`).toBe(2);
  expect(out.stderr).toMatch(/^seshatctl: /m); // progress lines may come first: it goes to stderr too
  expect(out.stderr).toMatch(message);
  expect(out.stderr).not.toContain(MARKER);
};

beforeAll(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'seshatctl-db-'));
}, 60_000);
afterAll(async () => {
  await rm(tmp, { recursive: true, force: true });
  // P7: no value of the diary reaches an output of any command (the fixture's text is Chinese; a planted cell is MARKER)
  for (const text of printed) {
    expect(text).not.toContain('灯塔');
    expect(text).not.toContain(MARKER);
  }
}, 60_000);

describe('seshatctl db on SQLite folders and dumps', () => {
  test(
    'export writes a private dump and says what it did; --dry-run writes nothing; --keep-sessions keeps the sessions',
    async () => {
      const a = await diary('a1');
      const dry = await lite('export', at('dump-dry'), '--from', a, '--dry-run');
      expect(dry.code, dry.stderr).toBe(0);
      expect(dry.stdout).toMatch(/^plan: write the dump of the SQLite journal in .* in .*$/m);
      expect(dry.stdout).toMatch(/^ok {6}free disk$/m);
      expect(existsSync(at('dump-dry'))).toBe(false);

      const out = await lite('export', at('dump-1'), '--from', a);
      expect(out.code, out.stderr).toBe(0);
      expect(out.stdout).toContain('dump: 40 tables, 120 rows');
      expect(out.stderr).toMatch(/^readings: 3 rows$/m); // progress goes to stderr, one line a table
      expect(out.stdout).not.toMatch(/^readings: /m);
      expect(mode(at('dump-1'))).toBe(0o700);
      expect(mode(join(at('dump-1'), 'manifest.json'))).toBe(0o600);
      expect(mode(join(at('dump-1'), 'users.ndjson'))).toBe(0o600);

      const kept = await lite('export', at('dump-kept'), '--from', a, '--keep-sessions');
      expect(kept.stdout).toContain('dump: 41 tables, 123 rows');
    },
    SLOW,
  );

  test(
    'import loads a dump into a new folder and rebuilds the search index by the app; verify says the same, and exits 1 where it differs',
    async () => {
      const a = await diary('a2');
      expect((await lite('export', at('dump-2'), '--from', a)).code).toBe(0);
      const dry = await lite('import', at('dump-2'), '--to', at('b2'), '--dry-run');
      expect(dry.code, dry.stderr).toBe(0);
      expect(existsSync(at('b2'))).toBe(false);

      const imp = await lite('import', at('dump-2'), '--to', at('b2'));
      expect(imp.code, imp.stderr).toBe(0);
      expect(imp.stdout).toContain('search index rebuilt: 3 readings, 3 entities');
      expect(imp.stdout).toMatch(/verify: the target holds the same data$/m);
      expect(imp.stdout).toMatch(/attachment files are missing from .*copy the attachments folder/);
      expect(mode(at('b2'))).toBe(0o700);

      for (const from of [a, at('dump-2')]) {
        const same = await lite('verify', '--from', from, '--to', at('b2'));
        expect(same.code, same.stderr).toBe(0);
        expect(same.stdout).toMatch(/verify: the target holds the same data$/m);
      }
      const raw = rawHandle(join(at('b2'), 'db.sqlite'));
      raw.prepare('UPDATE users SET username = ? WHERE rowid = 2').run('changed');
      raw.close();
      for (const from of [a, at('dump-2')]) {
        const diff = await lite('verify', '--from', from, '--to', at('b2'));
        expect(diff.code, diff.stderr).toBe(1);
        expect(diff.stdout).toMatch(/^users .*MISMATCH/m);
        expect(diff.stdout).toMatch(/verify: MISMATCH, the target is not ready$/m);
      }
    },
    SLOW,
  );

  test(
    'cells PostgreSQL would refuse: refused by table, row and column; --clean writes them mended, lists them and leaves the source alone',
    async () => {
      const doc = '{"a":"x\\u0000y"}';
      const a = await diary('a3', 3, (raw) => {
        raw.prepare('UPDATE users SET username = ? WHERE rowid = 2').run(`x\0${MARKER}`);
        raw.prepare('UPDATE settings SET data = ? WHERE rowid = 2').run(doc);
      });
      const no = await lite('export', at('dump-3'), '--from', a);
      refused(no, /users row \d+ in key order \(id not shown\): username/);
      expect(no.stderr).toMatch(/settings row \d+ in key order \(user_id not shown\): data/);
      expect(existsSync(at('dump-3'))).toBe(false);

      const dry = await lite('export', at('dump-3'), '--from', a, '--dry-run');
      expect(dry.code).toBe(2); // a dry run whose check fails is a refusal too
      expect(dry.stdout).toMatch(/^FAILED {2}source data fitness: /m);
      expect(existsSync(at('dump-3'))).toBe(false);

      const yes = await lite('export', at('dump-3'), '--from', a, '--clean');
      expect(yes.code, yes.stderr).toBe(0);
      expect(yes.stdout).toContain('--clean mended 2 cells (the source was not changed)');
      expect(yes.stdout).toMatch(/^ {2}users row \d+ in key order \(id not shown\): username$/m);
      expect(await readFile(join(at('dump-3'), 'users.ndjson'), 'utf8')).toContain(`x${MARKER}`);
      const raw = rawHandle(join(a, 'db.sqlite'));
      expect(raw.prepare('SELECT username FROM users WHERE rowid = 2').pluck().get()).toBe(
        `x\0${MARKER}`,
      );
      raw.close();
    },
    SLOW,
  );

  test(
    'refuses a folder with no journal',
    async () => {
      refused(
        await lite('export', at('d-none'), '--from', at('nothing-here')),
        /has no db\.sqlite \(or an empty one\)/,
      );
    },
    SLOW,
  );

  test(
    'a folder that a server last ran on PostgreSQL: export refuses it without advising to delete the marker, a dry run too; verify only notes it',
    async () => {
      const a = await diary('marked-export', 1);
      writeMarker(a);
      const out = await lite('export', at('d-marked'), '--from', a);
      refused(out, /FAILED {2}data folder is SQLite's: .*\.storage-backend says a server last ran/);
      // a failed dry run is a result on stdout, exit 2
      const dry = await lite('export', at('d-marked'), '--from', a, '--dry-run');
      expect(dry.code, dry.stderr).toBe(2);
      for (const text of [out.stderr, dry.stdout]) {
        expect(text).toContain('dump the PostgreSQL database (--from postgres)');
        expect(text).not.toMatch(/delete the marker/);
      }
      expect(existsSync(at('d-marked'))).toBe(false);
      expect(existsSync(join(a, MARKER_FILE))).toBe(true);

      const plain = await diary('marked-plain', 1);
      const same = await lite('verify', '--from', a, '--to', plain);
      expect(same.code, same.stderr).toBe(0);
      expect(same.stdout).toMatch(
        /\.storage-backend says a server last ran this folder on PostgreSQL, so its db\.sqlite is an older copy.*differences are to be expected/,
      );
    },
    SLOW,
  );

  test(
    'refuses a journal that an older version migrated',
    async () => {
      const a = await diary('older', 1, (raw) => {
        raw
          .prepare(
            'DELETE FROM __drizzle_migrations WHERE created_at = (SELECT max(created_at) FROM __drizzle_migrations)',
          )
          .run();
      });
      refused(await lite('export', at('d-older'), '--from', a), /older version of Seshatlas/);
      expect(existsSync(at('d-older'))).toBe(false);
    },
    SLOW,
  );

  test(
    'refuses a journal that another process has open (a server may be running)',
    async () => {
      const a = await diary('busy', 1);
      const other = rawHandle(join(a, 'db.sqlite'));
      try {
        other.pragma('locking_mode = EXCLUSIVE');
        other.prepare('SELECT count(*) FROM users').get();
        refused(await lite('export', at('d-busy'), '--from', a), /open in another process/);
      } finally {
        other.close();
      }
      expect(existsSync(at('d-busy'))).toBe(false);
    },
    SLOW,
  );

  test(
    'refuses a dump folder that is not empty',
    async () => {
      const a = await diary('full', 1);
      await cp(a, at('not-empty'), { recursive: true }); // any folder with something in it
      refused(
        await lite('export', at('not-empty'), '--from', a),
        /dump folder is new or empty: .* is not empty/,
      );
    },
    SLOW,
  );

  test(
    'refuses --resume together with --restart',
    async () => {
      refused(
        await lite('migrate', '--from', at('x'), '--to', 'postgres', '--resume', '--restart'),
        /use --resume or --restart, not both/,
      );
    },
    SLOW,
  );

  test(
    'refuses a PostgreSQL source with no --via, before it connects, and prints no password',
    async () => {
      const out = await lite(
        'migrate',
        '--from',
        'postgres://ada:hunter2@127.0.0.1:1/seshatlas', // nothing listens on port 1
        '--to',
        await diary('no-via', 1),
      );
      refused(out, /a PostgreSQL source needs --via <dir>/);
      expect(out.stderr + out.stdout).not.toContain('hunter2');
    },
    SLOW,
  );

  test(
    'refuses a migration between two SQLite folders, and a dump as a source',
    async () => {
      const a = await diary('two-a', 1);
      const b = await diary('two-b', 1);
      refused(await lite('migrate', '--from', a, '--to', b), /both ends are SQLite folders/);
      await lite('export', at('dump-two'), '--from', a);
      refused(
        await lite('migrate', '--from', at('dump-two'), '--to', 'postgres://u:p@127.0.0.1:1/x'),
        /has no db\.sqlite/,
      );
    },
    SLOW,
  );

  test(
    'refuses a dump that is not whole, and a journal that already holds rows',
    async () => {
      const a = await diary('whole', 1);
      await lite('export', at('dump-whole'), '--from', a);
      const filled = await diary('filled', 1);
      const rows = await lite('import', at('dump-whole'), '--to', filled);
      refused(rows, /FAILED {2}target empty: the target already holds rows in \d+ tables/);
      expect(rows.stdout).toBe('');

      await writeFile(join(at('dump-whole'), 'users.ndjson'), 'x');
      refused(await lite('import', at('dump-whole'), '--to', at('never')), /users\.ndjson/);
      expect(existsSync(at('never'))).toBe(false);
    },
    SLOW,
  );

  test(
    'refuses a word that needs a setting: sqlite with no --data-dir, postgres with no URL',
    async () => {
      refused(
        await lite('export', at('d-word'), '--from', 'sqlite'),
        /--data-dir <dir> or set SESHATLAS_DATA_DIR/,
      );
      const a = await diary('word', 1);
      await lite('export', at('dump-word'), '--from', a);
      refused(
        await lite('import', at('dump-word'), '--to', 'postgres'),
        /no PostgreSQL is configured: set SESHATLAS_DATABASE_URL/,
      );
      // the same folder named by the word and by the environment
      const viaEnv = await ctl(
        { SESHATLAS_DATA_DIR: a },
        'export',
        at('dump-env'),
        '--from',
        'sqlite',
      );
      expect(viaEnv.code, viaEnv.stderr).toBe(0);
    },
    SLOW,
  );
});

describe.skipIf(!url)('seshatctl db with PostgreSQL', () => {
  const scratch = pgScratch(undefined, prefixFromEnv());
  const cluster = new Cluster(url ?? 'postgres://x@localhost/postgres');
  const password = decodeURIComponent(new URL(url ?? 'postgres://x@localhost/').password);
  const env = (database: string) => ({ SESHATLAS_DATABASE_URL: database });
  beforeAll(() => scratch.start(), 120_000);
  afterAll(async () => {
    await scratch.stop();
    // P7: the connection password reaches no output of any command
    if (password) for (const text of printed) expect(text).not.toContain(password);
  }, 120_000);

  /** A scratch database: not migrated unless asked (the tool makes the schema of a database that has none). */
  const database = async (migrate = false) => {
    const s = await scratch.create('builtin', migrate);
    if (!s) throw new Error('the server cannot create this database');
    return s;
  };
  const count = async (name: string, table: string) =>
    Number(((await cluster.ask(name, `SELECT count(*) AS n FROM ${table}`))[0] as { n: number }).n);
  const tables = async (name: string) =>
    Number(
      (
        (
          await cluster.ask(
            name,
            `SELECT count(*) AS n FROM information_schema.tables WHERE table_schema = 'public'`,
          )
        )[0] as { n: number }
      ).n,
    );

  test(
    'the standing round trip: SQLite -> dump -> PostgreSQL -> dump -> SQLite, by export and import, and again by migrate and back, every table checksum equal',
    async () => {
      const a = await diary('rt-a', 3);
      const first = await lite('export', at('rt-d1'), '--from', a);
      expect(first.code, first.stderr).toBe(0);
      const want = await sums(at('rt-d1'));
      expect(Object.keys(want)).toHaveLength(40);
      expect(Object.values(want).every((s) => s.startsWith('3 '))).toBe(true); // none of them is empty

      // route 1: a dump into PostgreSQL, a dump of PostgreSQL, a dump into a new folder
      const p1 = await database();
      const into = await lite(
        'import',
        at('rt-d1'),
        '--to',
        p1.url,
        '--data-dir',
        at('rt-pg-data'),
      );
      expect(into.code, into.stderr).toBe(0);
      expect(into.stdout).toContain('search index rebuilt: 3 readings, 3 entities');
      expect(await count(p1.name, 'readings_search')).toBe(3); // made by the app's rebuild, never copied
      expect(await count(p1.name, 'entities_search')).toBe(3);
      expect((await lite('export', at('rt-d2'), '--from', p1.url)).code).toBe(0);
      expect(await sums(at('rt-d2'))).toEqual(want);
      const back = await lite('import', at('rt-d2'), '--to', at('rt-b'));
      expect(back.code, back.stderr).toBe(0);
      expect(back.stdout).toContain('search index rebuilt: 3 readings, 3 entities');
      expect((await lite('export', at('rt-d3'), '--from', at('rt-b'))).code).toBe(0);
      expect(await sums(at('rt-d3'))).toEqual(want);

      // route 2: migrate and back, the way an operator does it (the database from the environment, the folder from --data-dir)
      const p2 = await database();
      const fwd = await ctl(env(p2.url), 'migrate', '--data-dir', a);
      expect(fwd.code, fwd.stderr).toBe(0);
      expect(fwd.stdout).toMatch(/verify: the target holds the same data$/m);
      await cp(join(a, 'attachments'), join(at('rt-c'), 'attachments'), { recursive: true }); // the files stay with the folder
      writeMarker(at('rt-c')); // what the server wrote while it ran on PostgreSQL
      const rev = await ctl(
        env(p2.url),
        'migrate',
        '--from',
        'postgres',
        '--data-dir',
        at('rt-c'),
        '--via',
        at('rt-v'),
      );
      expect(rev.code, rev.stderr).toBe(0);
      expect(rev.stdout).toMatch(/verify: the target holds the same data$/m);
      expect(rev.stdout).toContain(`removed ${join(at('rt-c'), MARKER_FILE)}`);
      // the dump the run keeps is plain text: said as it is written (stderr) and in the notes (stdout)
      expect(rev.stderr).toMatch(
        /writing the dump in \S+ \(plain text, everything the diary holds, whatever SESHATLAS_BACKUP_AGE_RECIPIENT says/,
      );
      expect(rev.stdout).toMatch(
        /the dump in \S+ was kept: the dump is plain text .*keep it as private as the diary/,
      );
      expect(existsSync(join(at('rt-c'), MARKER_FILE))).toBe(false);
      expect(await sums(at('rt-v'))).toEqual(want); // the dump that is the backup
      expect((await lite('export', at('rt-d4'), '--from', at('rt-c'))).code).toBe(0);
      expect(await sums(at('rt-d4'))).toEqual(want);
      for (const [from, to] of [
        [a, p2.url],
        [at('rt-v'), at('rt-c')],
        [at('rt-d1'), p1.url],
      ] as const) {
        const same = await lite('verify', '--from', from, '--to', to);
        expect(same.code, same.stderr).toBe(0);
      }
    },
    SLOW,
  );

  test(
    'migrate to PostgreSQL: the checks, the plan of a dry run, the backup, the copy, the search index; the folder is as it was; a second run only verifies',
    async () => {
      const a = await diary('mg-a', 3);
      const p = await database();
      const before = sha(join(a, 'db.sqlite'));

      const dry = await ctl(env(p.url), 'migrate', '--data-dir', a, '--dry-run');
      expect(dry.code, dry.stderr).toBe(0);
      expect(dry.stdout).toMatch(/^plan: copy the SQLite journal in .* to PostgreSQL /m);
      expect(dry.stdout).toMatch(/^plan: dropped: sessions \(3 rows; everyone logs in again/m);
      expect(dry.stdout).toMatch(/^ok {6}attachment files$/m);
      expect(existsSync(join(a, 'backups'))).toBe(false);
      expect(await tables(p.name)).toBe(0);

      const r = await ctl(env(p.url), 'migrate', '--data-dir', a);
      expect(r.code, r.stderr).toBe(0);
      const saved = /^backup: (.*)$/m.exec(r.stdout)?.[1] ?? '';
      expect(saved).toContain(join(a, 'backups'));
      expect(existsSync(saved)).toBe(true);
      expect(r.stdout).toContain('search index rebuilt: 3 readings, 3 entities');
      expect(r.stdout).toMatch(/verify: the target holds the same data$/m);
      expect(r.stdout).toContain('next: set SESHATLAS_DATABASE_URL');
      expect(r.stderr).toMatch(/^backup: /m);
      expect(sha(join(a, 'db.sqlite'))).toBe(before);
      expect(existsSync(join(a, MARKER_FILE))).toBe(false); // only a server writes the marker
      expect(await count(p.name, 'users')).toBe(3);
      expect(await count(p.name, 'sessions')).toBe(0);

      const again = await ctl(env(p.url), 'migrate', '--data-dir', a);
      expect(again.code, again.stderr).toBe(0);
      expect(again.stdout).toContain('already held a finished copy');
      const restart = await ctl(env(p.url), 'migrate', '--data-dir', a, '--restart');
      refused(restart, /the target holds a finished copy/);

      // verify reads both ends in full: a changed cell in PostgreSQL is exit 1
      await cluster.ask(
        p.name,
        `UPDATE users SET username = 'changed' WHERE id = (SELECT min(id) FROM users)`,
      );
      const diff = await ctl(env(p.url), 'verify', '--data-dir', a);
      expect(diff.code, diff.stderr).toBe(1);
      expect(diff.stdout).toMatch(/^users .*MISMATCH/m);
    },
    SLOW,
  );

  test(
    'refuses a target that holds rows, and a dry run says so with exit 2',
    async () => {
      const a = await diary('full-a', 2);
      const p = await database(true);
      await fillAllTables(p.db, 1, pgSchema);
      const out = await ctl(env(p.url), 'migrate', '--data-dir', a);
      refused(out, /FAILED {2}target empty: the target already holds rows in \d+ tables/);
      expect(existsSync(join(a, 'backups'))).toBe(false);
      const dry = await ctl(env(p.url), 'migrate', '--data-dir', a, '--dry-run');
      expect(dry.code).toBe(2);
      expect(dry.stdout).toMatch(/^FAILED {2}target empty: /m);
      expect(await count(p.name, 'users')).toBe(1);
    },
    SLOW,
  );

  test(
    'refuses while a server holds the one-server lock',
    async () => {
      const a = await diary('lock-a', 2);
      const p = await database();
      const release = await holdServerLock(p.url);
      try {
        refused(await ctl(env(p.url), 'migrate', '--data-dir', a), /a Seshatlas server is running/);
      } finally {
        await release();
      }
      expect(existsSync(join(a, 'backups'))).toBe(false);
      expect(await tables(p.name)).toBe(0);
    },
    SLOW,
  );

  test(
    'refuses when an attachment file is gone, by table and row, before the backup',
    async () => {
      const a = await diary('gone-a', 2);
      await rm(join(a, 'attachments'), { recursive: true });
      const p = await database();
      const out = await ctl(env(p.url), 'migrate', '--data-dir', a);
      refused(out, /FAILED {2}attachment files: attachments row 1 in key order \(id not shown\)/);
      expect(existsSync(join(a, 'backups'))).toBe(false);
      expect(await tables(p.name)).toBe(0);
    },
    SLOW,
  );

  test(
    'refuses a folder that a server last ran on PostgreSQL: its journal is an older copy',
    async () => {
      const a = await diary('marked-a', 1);
      writeMarker(a);
      const p = await database();
      refused(
        await ctl(env(p.url), 'migrate', '--data-dir', a),
        /FAILED {2}data folder is SQLite's: /,
      );
      expect(existsSync(join(a, 'backups'))).toBe(false);
      expect(await tables(p.name)).toBe(0);
    },
    SLOW,
  );

  test(
    '--resume with --via refuses a dump that the source has moved on from, by table, before the backup; a new folder goes through',
    async () => {
      const a = await diary('stale-a', 2);
      const dump = at('stale-via');
      expect((await lite('export', dump, '--from', a)).code).toBe(0);
      const raw = rawHandle(join(a, 'db.sqlite')); // the source moves on after the dump was written
      try {
        raw.prepare("UPDATE readings SET question = 'asked again'").run();
      } finally {
        raw.close();
      }
      const p = await database();
      const out = await ctl(env(p.url), 'migrate', '--data-dir', a, '--via', dump, '--resume');
      refused(
        out,
        /FAILED {2}the dump to resume is the source as it is now: the dump in \S+ differs from the source in: [^;]*\breadings\b[^;]*; the source changed after it was written\. give a new --via folder/,
      );
      expect(existsSync(join(a, 'backups'))).toBe(false);
      expect(await tables(p.name)).toBe(0);

      const fresh = await ctl(env(p.url), 'migrate', '--data-dir', a, '--via', at('stale-via-2'));
      expect(fresh.code, fresh.stderr).toBe(0);
      expect(fresh.stdout).toMatch(/^ok {6}the target holds the dump in /m);
      expect(fresh.stdout).toMatch(/verify: the target holds the same data$/m);
    },
    SLOW,
  );

  test(
    'refuses an older database as a target, and an older or an empty one as a source, and writes nothing',
    async () => {
      const a = await diary('old-a', 1);
      const older = await database(true);
      // what a database that an older version migrated looks like: its newest migration is not in the journal
      await cluster.ask(
        older.name,
        'DELETE FROM drizzle.__drizzle_migrations WHERE created_at = (SELECT max(created_at) FROM drizzle.__drizzle_migrations)',
      );
      const asTarget = await ctl(env(older.url), 'migrate', '--data-dir', a);
      refused(
        asTarget,
        /older version of Seshatlas, and this tool does not migrate a database that is in use/,
      );
      expect(await count(older.name, 'drizzle.__drizzle_migrations')).toBe(1); // not migrated
      expect(existsSync(join(a, 'backups'))).toBe(false);

      const back = [
        'migrate',
        '--from',
        'postgres',
        '--data-dir',
        at('old-into'),
        '--via',
        at('old-via'),
      ];
      refused(
        await ctl(env(older.url), ...back),
        /was last migrated by an older version of Seshatlas/,
      );
      const empty = await database();
      refused(await ctl(env(empty.url), ...back), /has no tables: there is nothing to read/);
      expect(existsSync(at('old-into'))).toBe(false); // neither the folder nor the dump was made
      expect(existsSync(at('old-via'))).toBe(false);
      expect(await tables(empty.name)).toBe(0);
    },
    SLOW,
  );

  test(
    'refuses a database whose text sorts by language and not by bytes',
    async () => {
      const a = await diary('order-a', 1);
      const odd = await scratch.create('libc-en', false);
      if (!odd) return; // the image has no en_US.utf8
      refused(
        await ctl(env(odd.url), 'migrate', '--data-dir', a),
        /FAILED {2}target text order: the PostgreSQL database does not sort text in byte order/,
      );
      expect(existsSync(join(a, 'backups'))).toBe(false); // refused before the backup, and before a table was made
      expect(await tables(odd.name)).toBe(0);
    },
    SLOW,
  );

  test(
    'refuses a wrong password without printing it, and an import into PostgreSQL with no --data-dir',
    async () => {
      const a = await diary('pw-a', 1);
      const p = await database();
      const wrong = new URL(p.url);
      wrong.password = 'not-the-password-xyz';
      const out = await lite('migrate', '--data-dir', a, '--to', wrong.toString());
      expect(out.code, out.stderr).toBe(2);
      expect(out.stderr + out.stdout).not.toContain('not-the-password-xyz');
      expect(await tables(p.name)).toBe(0);

      await lite('export', at('dump-pw'), '--from', a);
      refused(await lite('import', at('dump-pw'), '--to', p.url), /pass --data-dir <dir>/);
      // a dry run is refused the same (it used to open the database first, and an unreachable one was a wait of 60 s)
      refused(
        await lite('import', at('dump-pw'), '--to', p.url, '--dry-run'),
        /pass --data-dir <dir>/,
      );
      expect(await tables(p.name)).toBe(0);
    },
    SLOW,
  );
});
