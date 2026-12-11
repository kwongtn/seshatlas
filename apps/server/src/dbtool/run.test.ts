// sqlite-only: plants cells and migrations in SQLite files with sqliteClient and holds a journal open with a raw handle. The
// PostgreSQL ends of the same commands are proved in run.pg.test.ts and, through the CLI, in packages/cli/src/db.test.ts.
// The commands behind `seshatctl db` (ADR-0151) on SQLite data folders and dump folders: export, import and verify as the CLI
// calls them, the checks that come before anything is written, and that no message carries a value. The search rebuild is a
// stand-in here (it is the app's own code, `rebuildSearch`, proved on both backends in the CLI test); what is proved is that it
// is called once, with the target, after the load.
import { existsSync, statSync } from 'node:fs';
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { disk } from '../attachments/files.js';
import { openSqliteDb } from '../db/sqlite.js';
import { MARKER_FILE, writeMarker } from '../db/storage-guards.js';
import { dieAtProgress, fillFolder } from './fixtures-dbtool.js';
import { DbToolError } from './format.js';
import { importDump } from './import.js';
import { type DbRunOptions, dbExport, dbImport, dbMigrate, dbVerify } from './run.js';
import { formatReport, type VerifyReport } from './verify.js';

const MARKER = 'SECRET-MARKER';
const dirs: string[] = [];
const holders: Database.Database[] = [];
const said: string[] = [];
const rebuilt: string[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const h of holders.splice(0)) h.close();
  for (const d of dirs.splice(0)) await rm(d, { recursive: true, force: true });
  said.length = 0;
  rebuilt.length = 0;
});

const scratch = async () => {
  const d = await mkdtemp(join(tmpdir(), 'seshatlas-run-'));
  dirs.push(d);
  return d;
};

/** A new data folder, filled. */
async function diary(rows = 2, plant?: (raw: Database.Database) => void) {
  const folder = await scratch();
  await fillFolder(folder, rows, plant);
  return folder;
}

const options = (dataDir?: string, o: Partial<DbRunOptions> = {}): DbRunOptions => ({
  env: { SESHATLAS_ENV: 'test' },
  dataDir,
  say: (line) => said.push(line),
  rebuild: async (target) => {
    rebuilt.push(target.kind);
    return { readings: 7, entities: 5 };
  },
  ...o,
});

const refused = async (run: Promise<unknown>): Promise<DbToolError> => {
  const e = await run.then(
    () => undefined,
    (x: unknown) => x,
  );
  expect(e).toBeInstanceOf(DbToolError);
  return e as DbToolError;
};
const asserted = (r: { report?: VerifyReport | undefined }) =>
  r.report ? formatReport(r.report) : 'no report';
const cell = (folder: string, query: string) => {
  const raw = new Database(join(folder, 'db.sqlite'));
  try {
    return Object.values(raw.prepare(query).get() as Record<string, unknown>)[0];
  } finally {
    raw.close();
  }
};

describe('export, import and verify', () => {
  it('a dump of a data folder loads into a new folder, and the folders and the dump compare equal', async () => {
    const a = await diary(3);
    const dump = join(await scratch(), 'dump');
    const out = await dbExport(a, dump, options(a));
    expect(out.ok).toBe(true);
    expect(out.checks.every((k) => k.ok)).toBe(true);
    expect(out.checks.map((k) => k.name)).toEqual(
      expect.arrayContaining([
        'server not running',
        'source schema',
        'dump folder is new or empty',
        'free disk',
      ]),
    );
    expect(out.manifest?.tables).toHaveLength(40); // the sessions are dropped
    expect(out.manifest?.tables.every((t) => t.rows === 3)).toBe(true);
    // the dump folder is plain text, whatever the backup recipient says (ADR-0151 decision 7)
    expect(out.notes.join('\n')).toMatch(
      /the dump is plain text .*SESHATLAS_BACKUP_AGE_RECIPIENT.*keep it as private as the diary/,
    );

    const b = await scratch(); // the files of the attachments are already in the folder that is imported into
    await cp(join(a, 'attachments'), join(b, 'attachments'), { recursive: true });
    const back = await dbImport(dump, b, options(b));
    expect(back.ok, asserted(back)).toBe(true);
    expect(back.notes).toEqual([]);
    expect(back.search).toEqual({ readings: 7, entities: 5 });
    expect(rebuilt).toEqual(['sqlite']);

    for (const from of [a, dump]) {
      const same = await dbVerify(from, b, options());
      expect(same.ok, asserted(same)).toBe(true);
      expect(same.report?.tables).toHaveLength(40);
    }
    expect(said.length).toBeGreaterThan(0);
    expect(said.join('\n')).not.toContain('灯塔'); // progress is counts and names
  });

  it('a new folder is made for an import, and it is private', async () => {
    const dump = join(await scratch(), 'dump');
    await dbExport(await diary(1), dump, options());
    const b = join(await scratch(), 'deeper', 'new-diary');
    const back = await dbImport(dump, b, options(b));
    expect(back.ok, asserted(back)).toBe(true);
    expect(statSync(b).mode & 0o077).toBe(0);
  });

  it('verify names the table whose data differs', async () => {
    const a = await diary(3);
    const b = await diary(3, (raw) => {
      raw.prepare('UPDATE users SET username = ? WHERE rowid = 2').run(`x${MARKER}`);
    });
    const r = await dbVerify(a, b, options());
    expect(r.ok).toBe(false);
    expect(r.report?.tables.filter((t) => !t.ok).map((t) => t.table)).toEqual(['users']);
    expect(asserted(r)).toContain('MISMATCH');
    expect(asserted(r)).not.toContain(MARKER);
  });

  it('an import that was interrupted is refused until it is resumed, and resumes to the same data', async () => {
    const a = await diary(3);
    const dump = join(await scratch(), 'dump');
    await dbExport(a, dump, options(a));
    const b = await scratch();
    await cp(join(a, 'attachments'), join(b, 'attachments'), { recursive: true });
    const lite = await openSqliteDb(join(b, 'db.sqlite'));
    await expect(importDump(dump, dieAtProgress(lite, 6))).rejects.toThrow('killed by the test');
    await lite.close();

    const err = await refused(dbImport(dump, b, options(b)));
    expect(err.code).toBe('INTERRUPTED');
    expect(err.message).toMatch(/--resume.*--restart/);
    expect(rebuilt).toEqual([]);
    const done = await dbImport(dump, b, options(b, { mode: 'resume' }));
    expect(done.ok, asserted(done)).toBe(true);
    expect(rebuilt).toEqual(['sqlite']);
    expect((await dbVerify(a, b, options())).ok).toBe(true);

    // a finished import is only verified again
    const again = await dbImport(dump, b, options(b));
    expect(again.ok).toBe(true);
    expect(again.notes[0]).toMatch(/already held a finished copy/);
    expect(rebuilt).toEqual(['sqlite']);
  });

  it('refuses a journal that already holds rows, naming a table and no value', async () => {
    const dump = join(await scratch(), 'dump');
    await dbExport(await diary(2), dump, options());
    const b = await diary(1, (raw) => {
      raw.prepare('UPDATE users SET username = ? WHERE rowid = 1').run(MARKER);
    });
    const err = await refused(dbImport(dump, b, options(b)));
    expect(err.code).toBe('PREFLIGHT');
    expect(err.message).toMatch(
      /FAILED\s+target empty: the target already holds rows in \d+ tables/,
    );
    expect(err.message).not.toContain(MARKER);
    expect(rebuilt).toEqual([]);
  });

  it('removes the marker of a folder that the server had made PostgreSQL its own, and says so; a dry run leaves it', async () => {
    const dump = join(await scratch(), 'dump');
    await dbExport(await diary(1), dump, options());
    const b = await scratch();
    writeMarker(b);
    const dry = await dbImport(dump, b, options(b, { dryRun: true }));
    expect(dry.ok).toBe(true);
    expect(existsSync(join(b, MARKER_FILE))).toBe(true);
    expect(existsSync(join(b, 'db.sqlite'))).toBe(false);
    const done = await dbImport(dump, b, options(b));
    expect(done.ok, asserted(done)).toBe(true);
    expect(existsSync(join(b, MARKER_FILE))).toBe(false);
    expect(done.notes.join('\n')).toContain(`removed ${join(b, MARKER_FILE)}`);
  });

  it('a SQLite folder that a server last ran on PostgreSQL is an older copy: export refuses it and does not advise deleting the marker; verify notes it (review R3 N4)', async () => {
    const a = await diary(2);
    writeMarker(a);
    const dump = join(await scratch(), 'dump');
    const dry = await dbExport(a, dump, options(a, { dryRun: true })); // a dry run is a result: the failed check
    expect(dry.ok).toBe(false);
    const failed = dry.checks.find((k) => !k.ok);
    expect(failed?.name).toBe("data folder is SQLite's");
    const err = await refused(dbExport(a, dump, options(a)));
    expect(err.code).toBe('PREFLIGHT');
    for (const text of [failed?.problems.join(' ') ?? '', err.message]) {
      expect(text).toMatch(/\.storage-backend says a server last ran this folder on PostgreSQL/);
      expect(text).toContain('dump the PostgreSQL database (--from postgres)');
      expect(text).not.toMatch(/delete the marker/); // the marker is the server's guard (b); migrate may say so, export may not
    }
    expect(existsSync(dump)).toBe(false);
    expect(existsSync(join(a, MARKER_FILE))).toBe(true);

    // without the marker the same folder dumps; verify of the marked folder is a note and not a refusal
    const clean = await diary(2);
    const good = join(await scratch(), 'good');
    expect((await dbExport(clean, good, options(clean))).ok).toBe(true);
    const marked = await dbVerify(a, clean, options());
    expect(marked.ok, asserted(marked)).toBe(true);
    expect(marked.notes.join('\n')).toMatch(
      /\.storage-backend says a server last ran this folder on PostgreSQL, so its db\.sqlite is an older copy.*differences are to be expected/,
    );
    expect((await dbVerify(good, clean, options())).notes).toEqual([]); // a dump and an unmarked folder
  });

  it('says which attachment files are not in the folder that was imported into', async () => {
    const dump = join(await scratch(), 'dump');
    await dbExport(await diary(2), dump, options());
    const b = join(await scratch(), 'diary');
    const done = await dbImport(dump, b, options(b));
    expect(done.ok).toBe(true);
    expect(done.notes[0]).toMatch(
      /attachment files are missing from .*copy the attachments folder/,
    );
    expect(done.notes.filter((n) => n.startsWith('attachments row'))).toHaveLength(2);
  });

  it('says when the dump holds sessions that were not loaded, and loads them when asked', async () => {
    const dump = join(await scratch(), 'dump');
    await dbExport(await diary(2), dump, options(undefined, { keepSessions: true }));
    const b = join(await scratch(), 'b');
    const without = await dbImport(dump, b, options(b));
    expect(without.ok, asserted(without)).toBe(true);
    expect(without.notes.join('\n')).toMatch(/holds 2 login sessions, which were not loaded/);
    expect(cell(b, 'SELECT count(*) FROM sessions')).toBe(0);
    const c = join(await scratch(), 'c');
    const kept = await dbImport(dump, c, options(c, { keepSessions: true }));
    expect(kept.ok, asserted(kept)).toBe(true);
    expect(kept.notes.join('\n')).not.toContain('login sessions');
    expect(cell(c, 'SELECT count(*) FROM sessions')).toBe(2);
  });

  it('refuses a dump that is not whole before anything is opened', async () => {
    const dump = join(await scratch(), 'dump');
    await dbExport(await diary(1), dump, options());
    await writeFile(join(dump, 'users.ndjson'), 'x');
    const b = join(await scratch(), 'diary');
    const err = await refused(dbImport(dump, b, options(b)));
    expect(err.code).toBe('DUMP');
    expect(err.message).toContain('users.ndjson');
    expect(existsSync(b)).toBe(false);
    expect((await refused(dbVerify(dump, b, options()))).code).toBe('DUMP');
  });
});

describe('the checks that come before anything is written', () => {
  it('a folder with no journal', async () => {
    const err = await refused(dbExport(await scratch(), join(await scratch(), 'd'), options()));
    expect(err.code).toBe('ENDPOINT');
    expect(err.message).toContain('no db.sqlite');
  });

  it('a journal that an older version migrated: start this version once', async () => {
    const a = await diary(1, (raw) => {
      raw
        .prepare(
          'DELETE FROM __drizzle_migrations WHERE created_at = (SELECT max(created_at) FROM __drizzle_migrations)',
        )
        .run();
    });
    const err = await refused(dbExport(a, join(await scratch(), 'd'), options(a)));
    expect(err.code).toBe('SCHEMA');
    expect(err.message).toContain('older version');
  });

  it('a journal that another process has open: a server may be running', async () => {
    const a = await diary(1);
    const other = new Database(join(a, 'db.sqlite'));
    holders.push(other);
    other.pragma('locking_mode = EXCLUSIVE');
    other.prepare('SELECT count(*) FROM users').get(); // the first read takes the lock and keeps it
    const dump = join(await scratch(), 'd');
    const err = await refused(dbExport(a, dump, options(a)));
    expect(err.code).toBe('SERVER_RUNNING');
    expect(existsSync(dump)).toBe(false);
  });

  it('cells that PostgreSQL would refuse: refused by table, row and column; --clean writes them mended and lists them', async () => {
    const doc = '{"a":"x\\u0000y","b\\ud800":"ok"}';
    const a = await diary(3, (raw) => {
      raw.prepare('UPDATE users SET username = ? WHERE rowid = 2').run(`x\0${MARKER}`);
      raw.prepare('UPDATE settings SET data = ? WHERE rowid = 2').run(doc);
    });
    const err = await refused(dbExport(a, join(await scratch(), 'no'), options(a)));
    expect(err.code).toBe('PREFLIGHT');
    expect(err.message).toMatch(/users row \d+ in key order \(id not shown\): username/);
    expect(err.message).toMatch(/settings row \d+ in key order \(user_id not shown\): data/);
    expect(err.message).not.toContain(MARKER);

    const dump = join(await scratch(), 'dump');
    const r = await dbExport(a, dump, options(a, { clean: true }));
    expect(r.ok).toBe(true);
    expect(r.cleaned).toHaveLength(2);
    expect(r.cleaned.join('\n')).not.toContain(MARKER);
    expect(await readFile(join(dump, 'users.ndjson'), 'utf8')).toContain(`x${MARKER}`);
    // the source is as it was
    expect(cell(a, 'SELECT username FROM users WHERE rowid = 2')).toBe(`x\0${MARKER}`);
    expect(cell(a, 'SELECT data FROM settings WHERE rowid = 2')).toBe(doc);
    // and verify holds it against the same source when it is told to mend the same way
    const b = await scratch();
    await cp(join(a, 'attachments'), join(b, 'attachments'), { recursive: true });
    expect((await dbImport(dump, b, options(b))).ok).toBe(true);
    expect((await dbVerify(a, b, options(undefined, { clean: true }))).ok).toBe(true);
    expect((await dbVerify(a, b, options())).ok).toBe(false);
  });

  it('too little free disk', async () => {
    const a = await diary(1);
    vi.spyOn(disk, 'freeBytes').mockResolvedValue(0);
    const dump = join(await scratch(), 'd');
    const err = await refused(dbExport(a, dump, options(a)));
    expect(err.code).toBe('PREFLIGHT');
    expect(err.message).toMatch(
      /FAILED\s+free disk: the dump: .* has 0 MB free and this needs about/,
    );
    expect(existsSync(dump)).toBe(false);
  });

  it('a dump folder that is not empty is refused before a backup could be taken', async () => {
    const a = await diary(1);
    const dump = await scratch();
    await writeFile(join(dump, 'mine.txt'), 'keep');
    const err = await refused(dbExport(a, dump, options(a)));
    expect(err.code).toBe('PREFLIGHT');
    expect(err.message).toMatch(/FAILED\s+dump folder is new or empty: .* is not empty/);
    expect(await readdir(dump)).toEqual(['mine.txt']);
  });

  it('a dry run writes nothing and says what it would do; a failed check is its result', async () => {
    const a = await diary(2);
    const dump = join(await scratch(), 'dump');
    const r = await dbExport(a, dump, options(a, { dryRun: true }));
    expect(r.ok).toBe(true);
    expect(r.plan).toEqual([`plan: write the dump of the SQLite journal in ${a} in ${dump}`]);
    expect(existsSync(dump)).toBe(false);
    const unfit = await diary(1, (raw) => {
      raw.prepare('UPDATE users SET username = ? WHERE rowid = 1').run(`x\0${MARKER}`);
    });
    const bad = await dbExport(unfit, dump, options(unfit, { dryRun: true }));
    expect(bad.ok).toBe(false);
    expect(bad.checks.filter((k) => !k.ok).map((k) => k.name)).toEqual(['source data fitness']);
    expect(existsSync(dump)).toBe(false);
    expect(said).toEqual([]);
  });

  it('refuses before any connection: two SQLite folders, a PostgreSQL source with no --via, a missing URL', async () => {
    const a = await diary(1);
    const b = await scratch();
    const same = await refused(dbMigrate(a, b, options(a)));
    expect(same.code).toBe('ENDPOINT');
    expect(same.message).toContain('both ends are SQLite folders');

    const url = 'postgres://ada:hunter2@127.0.0.1:1/seshatlas'; // nothing listens there: no connection may be tried
    const noVia = await refused(dbMigrate(url, b, options(b)));
    expect(noVia.code).toBe('BACKUP');
    expect(noVia.message).toContain('--via');
    expect(noVia.message).not.toContain('hunter2');

    const dump = join(await scratch(), 'dump');
    await dbExport(a, dump, options(a));
    const none = await refused(dbImport(dump, 'postgres', options(b)));
    expect(none.code).toBe('ENDPOINT');
    expect(none.message).toContain('SESHATLAS_DATABASE_URL');
    const asDb = await refused(dbMigrate(dump, url, options(b))); // a dump folder holds no db.sqlite
    expect(asDb.code).toBe('ENDPOINT');
    expect(asDb.message).toContain('no db.sqlite');
  });
});
