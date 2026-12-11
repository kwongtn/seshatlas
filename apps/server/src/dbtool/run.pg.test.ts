// The commands behind `seshatctl db` (ADR-0151) against PostgreSQL 19: a SQLite folder to a scratch database and back, the backup
// that comes first, the one-server lock held for the whole run, the search index rebuilt by the app's own code, and the refusals
// that need a PostgreSQL end. Needs SESHATLAS_TEST_DATABASE_URL and the `server-pg` project (vitest.pg.config.ts): that is a
// process whose backend (db/backend.ts) is PostgreSQL, which is what the real rebuild of a PostgreSQL target needs. In the
// SQLite project the file is skipped. Every test makes its own scratch database and drops it; the SQLite ends are in run.test.ts.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { backend } from '../db/backend.js';
import { openSqliteDb } from '../db/sqlite.js';
import { MARKER_FILE, writeMarker } from '../db/storage-guards.js';
import { Cluster } from '../test/pg-cluster.js';
import { prefixFromEnv } from '../test/pg-scratch.js';
import { hasTable, pgSchema } from './backend.js';
import { TABLES, type TableSpec } from './columns.js';
import { copy } from './copy.js';
import { dieAtProgress, fillAllTables, fillFolder, readOnly } from './fixtures-dbtool.js';
import { deleteHeld, holdServerLock, pgScratch, pgUrl, rowAt } from './fixtures-pg.js';
import { DbToolError, type Manifest } from './format.js';
import { importDump } from './import.js';
import { copyOrder } from './order.js';
import { appRebuild } from './reindex.js';
import { type DbRunOptions, dbExport, dbImport, dbMigrate, dbVerify } from './run.js';
import { formatReport, type VerifyReport } from './verify.js';

describe.skipIf(!pgUrl || backend !== 'pg')(
  'seshatctl db on PostgreSQL 19: the engine (SESHATLAS_TEST_DATABASE_URL)',
  () => {
    const scratch = pgScratch(undefined, prefixFromEnv());
    const cluster = new Cluster(pgUrl as string);
    const dirs: string[] = [];
    const said: string[] = [];
    const rebuilt: string[] = [];
    beforeAll(() => scratch.start());
    afterAll(async () => {
      await scratch.stop();
      for (const d of dirs.splice(0)) await rm(d, { recursive: true, force: true });
    });
    afterEach(async () => {
      await scratch.drop();
      said.length = 0;
      rebuilt.length = 0;
    });

    const folder = async () => {
      const d = await mkdtemp(join(tmpdir(), 'seshatlas-runpg-'));
      dirs.push(d);
      return d;
    };
    const diary = async (rows = 2, plant?: Parameters<typeof fillFolder>[2]) => {
      const d = await folder();
      await fillFolder(d, rows, plant);
      return d;
    };
    /** A scratch database: not migrated unless asked (the tool makes the schema of a target that is new). */
    const fresh = async (migrate = false) => {
      const s = await scratch.create('builtin', migrate);
      if (!s) throw new Error('the server cannot create this database');
      return s;
    };
    // the backup names its archive by the second: a clock that moves a minute at each look keeps two runs on one folder apart
    let now = Date.parse('2026-12-10T00:00:00Z');
    const tick = () => (now += 60_000);
    const options = (dataDir?: string, o: Partial<DbRunOptions> = {}): DbRunOptions => ({
      env: { SESHATLAS_ENV: 'test' },
      dataDir,
      say: (line) => said.push(line),
      clock: tick,
      // the search rebuild is the app's own; most tests stand in for it, the first one runs it
      rebuild: async (target) => {
        rebuilt.push(target.kind);
        return { readings: 0, entities: 0 };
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
    const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
    const sums = (m: Manifest | undefined) =>
      Object.fromEntries((m?.tables ?? []).map((t) => [t.name, `${t.rows} ${t.checksum}`]));

    it('moves a SQLite folder to PostgreSQL: the backup first, the copy in batches under the lock, the search index rebuilt by the app; db.sqlite is not changed', async () => {
      const a = await diary(5);
      const before = sha(join(a, 'db.sqlite'));
      const s = await fresh(); // no tables: the tool makes them
      const held: number[][] = [];
      const r = await dbMigrate(
        a,
        s.url,
        options(a, {
          batch: 2,
          rebuild: async (target) => {
            held.push(await cluster.holders(s.name));
            return appRebuild({ SESHATLAS_ENV: 'test' }, a)(target);
          },
        }),
      );
      expect(r.ok, asserted(r)).toBe(true);
      expect(held.map((h) => h.length)).toEqual([1]); // the tool held the one-server lock while it wrote
      expect(await cluster.holders(s.name)).toEqual([]); // and let it go
      expect(r.search).toEqual({ readings: 5, entities: 5 });
      expect(r.report?.tables).toHaveLength(40);
      expect(r.backup).toContain(join(a, 'backups'));
      expect(existsSync(r.backup as string)).toBe(true);
      const at = (text: string) => said.findIndex((l) => l.startsWith(text));
      expect(at('backup:')).toBeGreaterThan(-1);
      expect(at('backup:')).toBeLessThan(at('copying '));
      expect(sha(join(a, 'db.sqlite'))).toBe(before); // the way back is as it was
      expect(existsSync(join(a, MARKER_FILE))).toBe(false); // only a server writes the marker
      expect(r.notes.join('\n')).toContain('SESHATLAS_DATABASE_URL');
      const count = async (t: string) =>
        Number(
          (
            await s.db.rawRow<{ n: number | string }>(
              sql`SELECT count(*) AS n FROM ${sql.identifier(t)}`,
            )
          )?.n,
        );
      expect(await count('users')).toBe(5);
      expect(await count('sessions')).toBe(0); // dropped unless --keep-sessions
      // the derived tables were not copied: the app's rebuild made them from the copied rows
      expect(await count('readings_search')).toBe(5);
      expect(await count('entities_search')).toBe(5);
      expect(said.join('\n')).not.toContain('灯塔');

      // a second run only verifies again: no second load, no second rebuild
      const again = await dbMigrate(a, s.url, options(a));
      expect(again.ok, asserted(again)).toBe(true);
      expect(again.notes[0]).toMatch(/already held a finished copy/);
      expect(rebuilt).toEqual([]);

      // a dump of the PostgreSQL database holds what a dump of the folder holds
      const fromFolder = await dbExport(a, join(await folder(), 'a'), options(a));
      const fromPg = await dbExport(s.url, join(await folder(), 'pg'), options(a));
      expect(Object.keys(sums(fromPg.manifest))).toHaveLength(40);
      expect(sums(fromPg.manifest)).toEqual(sums(fromFolder.manifest));
    });

    it('moves PostgreSQL back to a SQLite folder: the dump is the backup, the marker goes, the data is the same', async () => {
      const a = await diary(3);
      const s = await fresh();
      expect((await dbMigrate(a, s.url, options(a))).ok).toBe(true);

      rebuilt.length = 0;
      const b = await folder();
      await cp(join(a, 'attachments'), join(b, 'attachments'), { recursive: true });
      writeMarker(b); // what the server wrote while it ran on PostgreSQL
      const via = join(await folder(), 'via');
      const r = await dbMigrate(s.url, b, options(b, { via }));
      expect(r.ok, asserted(r)).toBe(true);
      expect(r.backup).toBe(via);
      expect(existsSync(join(via, 'manifest.json'))).toBe(true);
      expect(existsSync(join(b, MARKER_FILE))).toBe(false);
      expect(r.notes.join('\n')).toContain('unset SESHATLAS_DATABASE_URL');
      // the dump that stays is plain text, whatever the backup recipient says: on the progress line as it is written, and in the notes
      expect(
        said.some((l) => l.startsWith(`writing the dump in ${via} (plain text, everything`)),
      ).toBe(true);
      expect(r.notes.join('\n')).toMatch(
        /the dump in \S+ was kept: the dump is plain text .*SESHATLAS_BACKUP_AGE_RECIPIENT.*keep it as private as the diary/,
      );
      expect(rebuilt).toEqual(['sqlite']);
      for (const from of [s.url, via, a]) {
        const same = await dbVerify(from, b, options());
        expect(same.ok, asserted(same)).toBe(true);
      }
      // the lock was let go
      expect(await cluster.holders(s.name)).toEqual([]);
    });

    it("the search rebuild is the app's own code and refuses a target of the other backend", async () => {
      const lite = await openSqliteDb(':memory:');
      try {
        const err = await refused(appRebuild({ SESHATLAS_ENV: 'test' }, await folder())(lite));
        expect(err.code).toBe('REINDEX');
        expect(err.message).toContain('SESHATLAS_DATABASE_URL');
      } finally {
        await lite.close();
      }
    });

    it('refuses before anything is written: a file gone, a target that holds rows, a running server, a dump folder in use', async () => {
      const untouched = async (a: string, s: Awaited<ReturnType<typeof fresh>>) => {
        expect(existsSync(join(a, 'backups'))).toBe(false); // no backup was taken
        expect(await hasTable(s.db, 'users')).toBe(false); // no table was made
        expect(await cluster.holders(s.name)).toEqual([]); // no lock is left
      };

      const gone = await diary(2);
      await rm(join(gone, 'attachments'), { recursive: true });
      const s1 = await fresh();
      const e1 = await refused(dbMigrate(gone, s1.url, options(gone)));
      expect(e1.code).toBe('PREFLIGHT');
      expect(e1.message).toMatch(
        /FAILED\s+attachment files: attachments row 1\b.*attachments row 2\b/,
      );
      await untouched(gone, s1);

      const a = await diary(2);
      const full = await fresh(true);
      await fillAllTables(full.db, 1, pgSchema);
      const e2 = await refused(dbMigrate(a, full.url, options(a)));
      expect(e2.code).toBe('PREFLIGHT');
      expect(e2.message).toMatch(
        /FAILED\s+target empty: the target already holds rows in \d+ tables/,
      );
      expect(existsSync(join(a, 'backups'))).toBe(false);

      const s3 = await fresh();
      const release = await holdServerLock(s3.url);
      try {
        const e3 = await refused(dbMigrate(a, s3.url, options(a)));
        expect(e3.code).toBe('SERVER_RUNNING');
        expect(e3.message).toContain('is running');
      } finally {
        await release();
      }
      expect(existsSync(join(a, 'backups'))).toBe(false);
      expect(await hasTable(s3.db, 'users')).toBe(false);

      // a journal in a folder that a server last ran on PostgreSQL is an older copy: not moved into a new database
      const marked = await diary(1);
      writeMarker(marked);
      const s7 = await fresh();
      const e7 = await refused(dbMigrate(marked, s7.url, options(marked)));
      expect(e7.code).toBe('PREFLIGHT');
      expect(e7.message).toMatch(
        /FAILED\s+data folder is SQLite's: .*\.storage-backend says a server last ran/,
      );
      await untouched(marked, s7);

      // a database that is in use and was migrated by an older version is not migrated by this tool
      const old = await fresh(true);
      await old.db.rawExec(
        sql`DELETE FROM drizzle.__drizzle_migrations WHERE created_at = (SELECT max(created_at) FROM drizzle.__drizzle_migrations)`,
      );
      const e5 = await refused(dbMigrate(a, old.url, options(a)));
      expect(e5.code).toBe('SCHEMA');
      expect(e5.message).toContain('older version of Seshatlas');
      const journal = await old.db.rawRows(
        sql`SELECT created_at FROM drizzle.__drizzle_migrations`,
      );
      expect(journal).toHaveLength(1); // not migrated

      // a database that sorts text by language: refused by its locale before the backup and before a table is made
      const odd = await scratch.create('libc-en', false);
      if (odd) {
        const e6 = await refused(dbMigrate(a, odd.url, options(a)));
        expect(e6.code).toBe('PREFLIGHT');
        expect(e6.message).toMatch(/FAILED\s+target text order: .*byte order/);
        await untouched(a, odd);
      }

      const s4 = await fresh();
      const via = await folder();
      await writeFile(join(via, 'mine.txt'), 'keep');
      const e4 = await refused(dbMigrate(a, s4.url, options(a, { via })));
      expect(e4.code).toBe('PREFLIGHT');
      expect(e4.message).toMatch(/FAILED\s+dump folder is new or empty/);
      await untouched(a, s4);
    });

    it('an interrupted copy is refused until --resume continues it or --restart starts again', async () => {
      for (const mode of ['resume', 'restart'] as const) {
        const a = await diary(3);
        const s = await fresh(true);
        const lite = await openSqliteDb(join(a, 'db.sqlite'));
        await expect(copy(readOnly(lite), dieAtProgress(s.db, 6))).rejects.toThrow(
          'killed by the test',
        );
        await lite.close();

        const err = await refused(dbMigrate(a, s.url, options(a)));
        expect(err.code).toBe('PREFLIGHT');
        expect(err.message).toMatch(/FAILED\s+no unfinished copy: .*--resume.*--restart/);
        expect(existsSync(join(a, 'backups'))).toBe(false); // refused before the backup, not after it
        const done = await dbMigrate(a, s.url, options(a, { mode }));
        expect(done.ok, `${mode}: ${asserted(done)}`).toBe(true);
        expect((await dbVerify(a, s.url, options())).ok).toBe(true);
      }
      expect(rebuilt).toEqual(['pg', 'pg']); // once for each finished load, never for a refused one
    });

    describe('a dump that --resume reuses (review R3, B1)', () => {
      const snapshots = TABLES.find((t) => t.name === 'context_snapshots') as TableSpec;
      /** The source moves on after a dump of it was written: a cell changed everywhere and one row gone. */
      const moveOn = async (a: string) => {
        const lite = await openSqliteDb(join(a, 'db.sqlite'));
        try {
          await lite.rawExec(sql`UPDATE readings SET question = 'asked again'`);
          await lite.rawExec(sql`DELETE FROM context_snapshots WHERE ${rowAt(snapshots)}`);
        } finally {
          await lite.close();
        }
      };
      const stale = (advice: RegExp) =>
        new RegExp(
          `FAILED\\s+the dump to resume is the source as it is now: the dump in \\S+ differs from the source in: (?=[^;]*\\breadings\\b)[^;]*\\bcontext_snapshots\\b[^;]*; the source changed after it was written\\. ${advice.source}`,
        );
      const via = async () => join(await folder(), 'via');

      it('is refused when the source has moved on, by what the target holds, before the backup and any write', async () => {
        // a target that has nothing yet
        const a = await diary(3);
        const dump = await via();
        await dbExport(a, dump, options(a));
        await moveOn(a);
        const s = await fresh();
        const e = await refused(dbMigrate(a, s.url, options(a, { via: dump, mode: 'resume' })));
        expect(e.code).toBe('PREFLIGHT');
        expect(e.message).toMatch(stale(/give a new --via folder/));
        expect(e.message).not.toMatch(/readings.*[^\w]asked again/);
        expect(existsSync(join(a, 'backups'))).toBe(false); // refused before the backup
        expect(await hasTable(s.db, 'users')).toBe(false);
        expect(await cluster.holders(s.name)).toEqual([]);
        // the dry run says it too
        const dry = await dbMigrate(
          a,
          s.url,
          options(a, { via: dump, mode: 'resume', dryRun: true }),
        );
        expect(dry.ok).toBe(false);
        expect(dry.checks.filter((k) => !k.ok).map((k) => k.name)).toEqual([
          'the dump to resume is the source as it is now',
        ]);

        // a target that holds a copy of the old dump that was cut short: --restart with a new folder is the way
        const a2 = await diary(3);
        const old = await via();
        await dbExport(a2, old, options(a2));
        const s2 = await fresh(true);
        await expect(importDump(old, dieAtProgress(s2.db, 6))).rejects.toThrow(
          'killed by the test',
        );
        await moveOn(a2);
        const e2 = await refused(dbMigrate(a2, s2.url, options(a2, { via: old, mode: 'resume' })));
        expect(e2.message).toMatch(
          stale(
            /the target holds a copy that was loaded from that dump: run again with --restart and a new --via folder/,
          ),
        );
        const again = await dbMigrate(
          a2,
          s2.url,
          options(a2, { via: await via(), mode: 'restart' }),
        );
        expect(again.ok, asserted(again)).toBe(true);

        // a target that holds a finished copy of it: never emptied, so the advice is to empty it by hand
        const a3 = await diary(3);
        const done = await via();
        const s3 = await fresh();
        expect((await dbMigrate(a3, s3.url, options(a3, { via: done }))).ok).toBe(true);
        await moveOn(a3);
        const e3 = await refused(dbMigrate(a3, s3.url, options(a3, { via: done, mode: 'resume' })));
        expect(e3.message).toMatch(
          stale(
            /the target holds a finished copy of that dump, which this tool never empties: empty the database by hand/,
          ),
        );
      });

      it('is reused when the source is what it was, and the move is verified against the source and against the dump', async () => {
        const a = await diary(2);
        const dump = await via();
        const first = await dbExport(a, dump, options(a));
        const s = await fresh();
        const r = await dbMigrate(a, s.url, options(a, { via: dump, mode: 'resume' }));
        expect(r.ok, asserted(r)).toBe(true);
        expect(said.some((l) => /is reused \(--resume\)/.test(l))).toBe(true);
        expect(said.some((l) => /reading the source again/.test(l))).toBe(true);
        expect(r.report?.checks.map((k) => k.name)).toContain(
          `the target holds the dump in ${dump}`,
        );
        expect(r.report?.tables).toHaveLength(40);
        // the dump in the folder is the one that was there, and it is the source's
        expect(sums((await dbExport(a, join(await folder(), 'x'), options(a))).manifest)).toEqual(
          sums(first.manifest),
        );
      });

      it('on the way back too: a PostgreSQL source that has moved on is refused, and one that moves on during the run is not called verified', async () => {
        const a = await diary(3);
        const s = await fresh();
        expect((await dbMigrate(a, s.url, options(a))).ok).toBe(true);
        const target = async () => {
          const b = await folder();
          await cp(join(a, 'attachments'), join(b, 'attachments'), { recursive: true });
          return b;
        };
        const purge = () =>
          s.db.rawExec(sql`DELETE FROM context_snapshots WHERE ${rowAt(snapshots)}`);

        // the dump of an earlier run, and then a row is purged on PostgreSQL: resuming from that dump would bring the row back
        const old = await via();
        await dbExport(s.url, old, options(a));
        await purge();
        const b = await target();
        const e = await refused(dbMigrate(s.url, b, options(b, { via: old, mode: 'resume' })));
        expect(e.code).toBe('PREFLIGHT');
        expect(e.message).toMatch(
          /FAILED\s+the dump to resume is the source as it is now: .*differs from the source in: [^;]*\bcontext_snapshots\b/,
        );
        expect(existsSync(join(b, 'db.sqlite'))).toBe(false);
        expect(await cluster.holders(s.name)).toEqual([]);

        // a row is purged after the dump was written and loaded, before the end: the end reads the source again and says so
        const b2 = await target();
        const r = await dbMigrate(
          s.url,
          b2,
          options(b2, {
            via: await via(),
            rebuild: async () => {
              await purge();
              return { readings: 0, entities: 0 };
            },
          }),
        );
        expect(r.ok, asserted(r)).toBe(false);
        expect(
          r.report?.tables.filter((t) => !t.ok).map((t) => [t.table, t.sourceRows, t.targetRows]),
        ).toEqual([['context_snapshots', 1, 2]]);
        expect(
          r.report?.checks.find((k) => k.name.startsWith('the target holds the dump'))?.ok,
        ).toBe(true);
        expect(r.notes.join('\n')).not.toContain('next:');
      });
    });

    describe('a PostgreSQL source is read as one snapshot (review R3 B2)', () => {
      // 20 rows in every table, on PostgreSQL, and the dump of it as it is before anything changes
      const ready = async () => {
        const a = await diary(20);
        const s = await fresh();
        expect((await dbMigrate(a, s.url, options(a, { batch: 5 }))).ok).toBe(true);
        const order = copyOrder({}).map((t) => t.name);
        const reference = await dbExport(s.url, join(await folder(), 'ref'), options(a));
        return { a, s, first: order[0] as string, last: order.at(-1) as string, reference };
      };
      const only = (r: { report?: VerifyReport | undefined }) =>
        (r.report?.tables ?? [])
          .filter((t) => !t.ok)
          .map((t) => [t.table, t.sourceRows, t.targetRows]);

      it('the dump holds every table as it was when the read began, whatever another session commits meanwhile', async () => {
        const { a, s, first, last, reference } = await ready();
        // as soon as the first table is reported, another process deletes a row of the table that is read last
        let deleted = false;
        const script = `const pg = require('pg'); const c = new pg.Client({ connectionString: process.env.PGURL });
          c.connect().then(() => c.query('DELETE FROM "' + process.env.T + '" WHERE ctid IN (SELECT ctid FROM "' + process.env.T + '" LIMIT 1)')).then(() => c.end())
          .catch((e) => { console.error(e.message); process.exit(1); });`;
        const say = (line: string) => {
          if (deleted || !line.startsWith(`${first}: `)) return;
          deleted = true;
          // synchronous: the delete is committed before the export reads another statement
          execFileSync(process.execPath, ['-e', script], {
            cwd: import.meta.dirname,
            env: { ...process.env, PGURL: s.url, T: last },
          });
        };
        const dump = join(await folder(), 'dump');
        const r = await dbExport(s.url, dump, options(a, { batch: 5, say }));
        expect(deleted).toBe(true);
        expect(r.ok).toBe(true);
        expect(sums(r.manifest)).toEqual(sums(reference.manifest)); // every table, rows and checksum
        // the database is now one row behind the dump, in that table only: the dump is the moment the read began
        const live = await dbVerify(dump, s.url, options(a));
        expect(live.ok).toBe(false);
        expect(only(live)).toEqual([[last, 20, 19]]);
      });

      it('db verify reads a PostgreSQL end as one snapshot too: a commit while it reads is not a difference', async () => {
        const { a, s, last, reference } = await ready();
        const dump = join(await folder(), 'dump');
        await dbExport(s.url, dump, options(a));
        expect(
          sums((await dbExport(s.url, join(await folder(), 'again'), options(a))).manifest),
        ).toEqual(sums(reference.manifest));
        // a reader that has begun waits for the lock of the table read last; the delete commits while it waits
        const held = await deleteHeld(s.url, last);
        try {
          const reading = dbVerify(dump, s.url, options(a));
          await held.blocked();
          await held.commit();
          const r = await reading;
          expect(r.ok, asserted(r)).toBe(true);
        } finally {
          await held.commit().catch(() => {});
        }
        // and once the delete is committed it is a difference, as it must be
        const after = await dbVerify(dump, s.url, options(a));
        expect(only(after)).toEqual([[last, 20, 19]]);
      });
    });

    describe('the nits of review R3', () => {
      it('N1: --clean that makes two unique cells equal fails at the load, naming the mended cells by row and never a value; nothing else changes', async () => {
        const secret = 'SECRET-MARKER';
        const a = await diary(3, (raw) => {
          raw.prepare('UPDATE users SET username_key = ? WHERE rowid = 1').run(`x\0${secret}`);
          raw.prepare('UPDATE users SET username_key = ? WHERE rowid = 2').run(`x${secret}`);
        });
        const s = await fresh();
        const e = await refused(dbMigrate(a, s.url, options(a, { clean: true })));
        expect(e.code).toBe('LOAD');
        expect(e.message).toMatch(/loading users failed after 0 rows: unique \S+ on users/);
        expect(e.message).toMatch(
          /--clean mended 1 cell\(s\) of users \(users row 1 in key order \(id [^)]*\): username_key\), which may have made two rows equal: change one of them in the source, and run again with --restart/,
        );
        expect(e.message).not.toContain(secret);
        expect(await cluster.holders(s.name)).toEqual([]); // the lock was let go
        // the same through a dump (the dump holds the mended cells, the load names them)
        const t = await fresh();
        const e2 = await refused(
          dbMigrate(a, t.url, options(a, { clean: true, via: join(await folder(), 'via') })),
        );
        expect(e2.code).toBe('LOAD');
        expect(e2.message).toMatch(/--clean mended 1 cell\(s\) of users/);
        expect(e2.message).not.toContain(secret);
      });

      it('N3: a dry run of an import into PostgreSQL with no data folder is refused as the real run is, before the database is opened', async () => {
        const a = await diary(1);
        const dump = join(await folder(), 'dump');
        await dbExport(a, dump, options(a));
        const s = await fresh(false);
        for (const dryRun of [true, false]) {
          const e = await refused(dbImport(dump, s.url, options(undefined, { dryRun })));
          expect(e.code).toBe('ENDPOINT');
          expect(e.message).toContain('pass --data-dir <dir>');
        }
        expect(await hasTable(s.db, 'users')).toBe(false);
        expect(await cluster.holders(s.name)).toEqual([]);
        // and with the folder given, the dry run goes through
        const dry = await dbImport(dump, s.url, options(a, { dryRun: true }));
        expect(dry.ok).toBe(true);
      });
    });

    it('a wrong password is refused and named nowhere', async () => {
      const a = await diary(1);
      const s = await fresh();
      const wrong = new URL(s.url);
      wrong.password = 'not-the-password-xyz';
      const err = await dbMigrate(a, wrong.toString(), options(a)).then(
        () => undefined,
        (e: unknown) => e as Error,
      );
      expect(err).toBeInstanceOf(Error);
      expect(err?.message).not.toContain('not-the-password-xyz');
      expect(err?.message).not.toContain(decodeURIComponent(new URL(s.url).password));
      expect(existsSync(join(a, 'backups'))).toBe(false);
    });

    it('a dry run writes nothing, and a failed check is its result', async () => {
      const a = await diary(2);
      const s = await fresh();
      const r = await dbMigrate(a, s.url, options(a, { dryRun: true }));
      expect(r.ok).toBe(true);
      expect(r.plan[0]).toMatch(/^plan: copy the SQLite journal in .* to PostgreSQL /);
      expect(r.plan.join('\n')).toMatch(/dropped: sessions \(2 rows;/);
      expect(r.plan.filter((l) => /^ {2}\w+ +2$/.test(l))).toHaveLength(40);
      expect(existsSync(join(a, 'backups'))).toBe(false);
      expect(await hasTable(s.db, 'users')).toBe(false);
      expect(await cluster.holders(s.name)).toEqual([]);
      expect(said).toEqual([]);

      const full = await fresh(true);
      await fillAllTables(full.db, 1, pgSchema);
      const bad = await dbMigrate(a, full.url, options(a, { dryRun: true }));
      expect(bad.ok).toBe(false);
      expect(bad.checks.filter((k) => !k.ok).map((k) => k.name)).toEqual(['target empty']);
    });
  },
);
