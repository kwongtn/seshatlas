// Verify and the data fitness scan with a PostgreSQL end (ADR-0145 decisions 6, 8, 14, 15): the planted corruptions of
// verify.test.ts made on a PostgreSQL target, a sequence shifted with `setval`, and a bigint beyond 2^53 that only a server
// can hold (the driver refuses the whole result: the tool names table and row without the value). Skipped unless
// SESHATLAS_TEST_DATABASE_URL is set. Rows are planted by key on leaf tables, never by rowid or ctid.
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspect } from 'node:util';
import { type SQL, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../db/exec.js';
import { openSqliteDb } from '../db/sqlite.js';
import { pgSchema, sequenceProblems } from './backend.js';
import { tableSpec } from './columns.js';
import { copy } from './copy.js';
import { exportDump } from './export.js';
import { fitness, preflight } from './fitness.js';
import { fillAllTables, firstPageOnly } from './fixtures-dbtool.js';
import { pgScratch, pgUrl, rowAt, type ScratchPg } from './fixtures-pg.js';
import { copyOrder } from './order.js';
import { dbSource } from './source.js';
import { formatReport, type VerifyReport, verify } from './verify.js';

const MARKER = 'SECRET-MARKER';
const scratch = pgScratch();
const lites: Db[] = [];
const dirs: string[] = [];

const lite = async () => {
  const db = await openSqliteDb(':memory:');
  lites.push(db);
  return db;
};
const pgdb = async () => (await scratch.create())?.db as Db;
const folder = async () => {
  const d = await mkdtemp(join(tmpdir(), 'seshatlas-dbtool-'));
  dirs.push(d); // the temporary folder itself: that is what afterEach removes
  return join(d, 'dump');
};
const one = async <T>(db: Db, q: SQL) => (await db.rawRows<T>(q))[0] as T;
/** Everything a log line could print of an error. */
const shown = (e: unknown) =>
  [
    inspect(e, { depth: Number.POSITIVE_INFINITY }),
    JSON.stringify(e, Object.getOwnPropertyNames(e)),
    (e as Error).stack ?? '',
  ].join('\n');

const check = (src: Db, dst: Db): Promise<VerifyReport> =>
  verify(dbSource(src), dst, { tables: copyOrder(), sourceDb: src });
const bad = (r: VerifyReport) => r.tables.filter((t) => !t.ok).map((t) => t.table);
const failed = (r: VerifyReport) => r.checks.filter((c) => !c.ok);

/** 2^53 + 1 does not exist in JavaScript (the literal is 2^53): it is planted as SQL text and read back as text. */
const BEYOND = '9007199254740993';
const plantBeyond = async (db: Db, nth: number) => {
  const users = tableSpec('users');
  await db.rawExec(
    sql`UPDATE users SET quota_bytes = CAST(${sql.raw(`'${BEYOND}'`)} AS bigint) WHERE ${rowAt(users, nth)}`,
  );
  const held = await db.rawRows<{ v: string }>(
    sql`SELECT CAST(quota_bytes AS text) AS v FROM users WHERE ${rowAt(users, nth)}`,
  );
  expect(held).toEqual([{ v: BEYOND }]); // the server holds the very value the JavaScript literal cannot
};

describe.skipIf(!pgUrl)(
  'verify and the fitness scan with PostgreSQL (SESHATLAS_TEST_DATABASE_URL)',
  () => {
    beforeAll(() => scratch.start(), 120_000);
    afterEach(async () => {
      for (const db of lites.splice(0)) await db.close();
      await scratch.drop();
      for (const d of dirs.splice(0)) await rm(d, { recursive: true, force: true });
    }, 120_000);
    afterAll(() => scratch.stop(), 120_000);

    /** A SQLite source and a PostgreSQL target that verify as equal. */
    async function copied() {
      const src = await lite();
      await fillAllTables(src, 4);
      const dst = await pgdb();
      const r = await copy(src, dst, { batch: 3 });
      expect(r.report.ok, formatReport(r.report)).toBe(true);
      expect(r.report.tables).toHaveLength(40);
      expect(r.report.tables.every((t) => t.targetRows === 4)).toBe(true);
      return { src, dst };
    }

    it('passes an exact copy, so that the failures below come from what is planted', async () => {
      const { src, dst } = await copied();
      const r = await check(src, dst);
      expect(r.ok, formatReport(r)).toBe(true);
      expect(r.checks.map((c) => [c.name, c.ok])).toEqual([
        ['target schema', true],
        ['target integrity and foreign keys', true],
        ['identity sequences', true],
      ]);
      expect(
        r.tables.every((t) => t.sourceChecksum === t.targetChecksum && t.sourceRows === 4),
      ).toBe(true);
      expect(formatReport(r)).toMatch(/^readings\s+4\s+4\s+[0-9a-f]{12}\s+[0-9a-f]{12}\s+ok$/m);
    }, 120_000);

    // Review R-dbtool S1 (also on SQLite in verify.test.ts): each side is also counted by `SELECT count(*)`, a path the
    // readers are not on, so a reader that stops after its first page cannot pass as equal
    it('notices a reader that stops after the first page, on the source and on the target, from the report alone', async () => {
      const src = await lite();
      await fillAllTables(src, 5);
      const dst = await pgdb();
      const r = await copy(firstPageOnly(src), dst, { batch: 2 });
      expect(r.report.ok).toBe(false);
      expect(r.report.tables.find((t) => t.table === 'readings')).toMatchObject({
        sourceRows: 2,
        targetRows: 2,
        ok: false,
        problem: expect.stringMatching(/^source: the table holds 5 rows but the read returned 2$/),
      });
      // a whole copy, read back by a PostgreSQL reader that stops, with no source database to count (an import)
      const whole = await pgdb();
      expect((await copy(src, whole)).report.ok).toBe(true);
      const t = await verify(dbSource(firstPageOnly(src)), firstPageOnly(whole), {
        tables: copyOrder(),
        batch: 2,
      });
      expect(t.ok).toBe(false);
      expect(t.tables.find((x) => x.table === 'tags')?.problem).toMatch(
        /^target: the table holds 5 rows but the read returned 2$/,
      );
    }, 120_000);

    // Review R-dbtool S1, the export side (also on SQLite in roundtrip.test.ts): the dump's manifest takes its rows from the
    // reader that wrote the files, so only the database's own count can refuse a dump the reader cut short
    it('refuses to export a table the reader cut short, from a PostgreSQL source, and writes no manifest', async () => {
      const lt = await lite();
      await fillAllTables(lt, 5);
      const src = await pgdb();
      expect((await copy(lt, src)).report.ok).toBe(true);
      const dir = await folder();
      await expect(exportDump(firstPageOnly(src), dir, { batch: 2 })).rejects.toMatchObject({
        code: 'DUMP',
        message: expect.stringMatching(/^\w+ holds 5 rows but the export wrote 2:/),
      });
      expect(await readdir(dir)).not.toContain('manifest.json');
      const whole = await exportDump(src, await folder(), { batch: 2 });
      expect(whole.tables.every((t) => t.rows === 5)).toBe(true);
    }, 120_000);

    it('notices one changed value in the target, and shows the table without the value', async () => {
      const { src, dst } = await copied();
      const before = await exportDump(dst, await folder(), { batch: 3 });
      await dst.rawExec(
        sql`UPDATE tags SET color = ${MARKER} WHERE ${rowAt(tableSpec('tags'), 0)}`,
      );
      const r = await check(src, dst);
      expect(r.ok).toBe(false);
      expect(bad(r)).toEqual(['tags']);
      const row = r.tables.find((t) => t.table === 'tags');
      expect([row?.sourceRows, row?.targetRows]).toEqual([4, 4]);
      expect(row?.sourceChecksum).not.toBe(row?.targetChecksum);
      const text = formatReport(r);
      expect(text).toMatch(/^tags .*MISMATCH$/m);
      expect(text).toContain('verify: MISMATCH, the target is not ready');
      expect(text).not.toContain(MARKER);
      // the dump of the damaged target differs in that table and in no other: the comparison can fail, and says where
      const after = await exportDump(dst, await folder(), { batch: 3 });
      const differs = after.tables.filter((t, i) => t.checksum !== before.tables[i]?.checksum);
      expect(differs.map((t) => t.name)).toEqual(['tags']);
    }, 120_000);

    it('notices a row dropped from the target, a row too many, and a changed source', async () => {
      const { src, dst } = await copied();
      const rt = tableSpec('reading_tags');
      await dst.rawExec(sql`DELETE FROM reading_tags WHERE ${rowAt(rt, 0)}`);
      const dropped = await check(src, dst);
      expect(bad(dropped)).toEqual(['reading_tags']);
      expect(dropped.tables.find((t) => t.table === 'reading_tags')).toMatchObject({
        sourceRows: 4,
        targetRows: 3,
        ok: false,
      });
      // a row the source does not have, in a table nothing refers to
      const { src: s2, dst: d2 } = await copied();
      await fillAllTables(d2, 1, pgSchema, ['tombstones']);
      const extra = await check(s2, d2);
      expect(bad(extra)).toEqual(['tombstones']);
      expect(extra.tables.find((t) => t.table === 'tombstones')?.targetRows).toBe(5);
      // the source is read again too: a change made there after the copy shows as a mismatch
      const { src: s3, dst: d3 } = await copied();
      await s3.rawExec(sql`UPDATE tags SET description = ${MARKER}`);
      const moved = await check(s3, d3);
      expect(bad(moved)).toEqual(['tags']);
      expect(formatReport(moved)).not.toContain(MARKER);
    }, 120_000);

    it('notices an identity sequence shifted below the largest id, and not one that stands above it', async () => {
      const { src, dst } = await copied();
      // above the largest id is fine: the next id is merely larger than it needs to be
      const max = (await one<{ m: number }>(dst, sql`SELECT max(seq) AS m FROM readings`)).m;
      await dst.rawRow(
        sql`SELECT setval(pg_get_serial_sequence('readings', 'seq'), ${max + 1000})`,
      );
      expect((await check(src, dst)).ok).toBe(true);
      await dst.rawRow(sql`SELECT setval(pg_get_serial_sequence('readings', 'seq'), 1)`);
      await dst.rawRow(sql`SELECT setval(pg_get_serial_sequence('entities', 'seq'), 1)`);
      const r = await check(src, dst);
      expect(r.ok).toBe(false);
      expect(bad(r)).toEqual([]);
      expect(failed(r).map((c) => c.name)).toEqual(['identity sequences']);
      expect(failed(r)[0]?.problems).toEqual([
        expect.stringMatching(
          /^entities\.seq: the sequence stands at 1, below the largest value \d+$/,
        ),
        expect.stringMatching(
          /^readings\.seq: the sequence stands at 1, below the largest value \d+$/,
        ),
      ]);
      expect(formatReport(r)).toMatch(/^FAILED {2}identity sequences: entities\.seq: /m);
    }, 120_000);

    // Review R-dbtool N3: a sequence is read as itself (`last_value` and `is_called`): a setval to the next free id is no
    // problem, and a role that cannot read it fails as itself, not as "stands at 0"
    it('accepts a sequence set to the next free id, and names the sequence a role cannot read', async () => {
      const s = (await scratch.create()) as ScratchPg;
      await fillAllTables(s.db, 3, pgSchema);
      const specs = copyOrder();
      for (const t of ['readings', 'entities']) {
        const max = (
          await one<{ m: number }>(s.db, sql`SELECT max(seq) AS m FROM ${sql.identifier(t)}`)
        ).m;
        await s.db.rawRow(
          sql`SELECT setval(pg_get_serial_sequence(${t}, 'seq'), ${max + 1}, false)`,
        );
      }
      expect(await sequenceProblems(s.db, specs)).toEqual([]);
      await s.db.rawRow(sql`SELECT setval(pg_get_serial_sequence('readings', 'seq'), 1, false)`);
      expect(await sequenceProblems(s.db, specs)).toEqual([
        expect.stringMatching(
          /^readings\.seq: the sequence stands at 0, below the largest value \d+$/,
        ),
      ]);
      // a role that may only SELECT from the tables has no privilege on the sequences
      const ro = await scratch.role('ro');
      await s.db.rawExec(
        sql`GRANT SELECT ON ALL TABLES IN SCHEMA public TO ${sql.identifier(ro.user)}`,
      );
      const reader = await scratch.open(s.urlAs(ro));
      expect(await sequenceProblems(reader, specs)).toEqual([
        'entities.seq: cannot read the sequence (SQLSTATE 42501)',
        'readings.seq: cannot read the sequence (SQLSTATE 42501)',
      ]);
    }, 120_000);

    it('notices a schema that changed under the copy: an added column, a column of another type', async () => {
      const { src, dst } = await copied();
      await dst.rawExec(sql`ALTER TABLE tags ADD COLUMN weight bigint`);
      await dst.rawExec(sql`ALTER TABLE tags ALTER COLUMN color TYPE varchar(100)`);
      const r = await check(src, dst);
      expect(r.ok).toBe(false);
      expect(bad(r)).toEqual([]); // the rows themselves still read equal
      expect(failed(r).map((c) => c.name)).toEqual(['target schema']);
      expect(failed(r)[0]?.problems.sort()).toEqual(
        [
          'expected but missing: tags.color text null',
          'present but not expected: tags.color ?character varying null',
          'present but not expected: tags.weight ?bigint null',
        ].sort(),
      );
      // and the tool refuses to copy into or out of such a database
      await expect(copy(src, dst)).rejects.toMatchObject({ code: 'SCHEMA' });
      await expect(copy(dst, await lite())).rejects.toMatchObject({ code: 'SCHEMA' });
    }, 120_000);

    it('names table and row of a bigint beyond 2^53 in the source, in the scan, the export and the copy, and never the value', async () => {
      const p = await pgdb();
      await fillAllTables(p, 3, pgSchema);
      await plantBeyond(p, 1);

      const problems = await fitness(p);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatch(
        /^users row 2 in key order \(.*\): quota_bytes is not an integer/,
      );
      expect(JSON.stringify(problems)).not.toMatch(/9007199254740/);

      const asked = await exportDump(p, await folder()).catch((e: unknown) => e);
      expect(asked).toMatchObject({ code: 'UNFIT' });
      expect((asked as Error).message).toMatch(
        /^users row 2 in key order \(.*\): quota_bytes is not an integer/,
      );
      expect(shown(asked)).not.toMatch(/9007199254740/);

      const a = await lite();
      const refused = await copy(p, a).catch((e: unknown) => e);
      expect(refused).toMatchObject({ code: 'UNFIT' });
      expect((refused as Error).message).toMatch(/^users row 2 /);
      expect(shown(refused)).not.toMatch(/9007199254740/);

      const checks = await preflight(p, await lite());
      expect(checks.filter((c) => !c.ok).map((c) => c.name)).toEqual(['source data fitness']);

      // fixing the value lets the interrupted copy resume, and every table then reads equal
      await p.rawExec(sql`UPDATE users SET quota_bytes = 5 WHERE ${rowAt(tableSpec('users'), 1)}`);
      const done = await copy(p, a, { mode: 'resume' });
      expect(done.report.ok, formatReport(done.report)).toBe(true);
    }, 120_000);

    // ADR-0145 decision 8, JSON text: the document parses and a text column keeps it, but the server itself refuses to cast it to jsonb
    it("names table and row of a JSON document that PostgreSQL's jsonb refuses, in the scan and the copy, and never the value", async () => {
      const p = await pgdb();
      await fillAllTables(p, 3, pgSchema);
      const spec = tableSpec('interpretations');
      const author = (name: string) =>
        JSON.stringify({ type: 'llm', name, provider: 'anthropic', model: 'm', client_id: 'c' });
      const plant = (nth: number, doc: string) =>
        p.rawExec(sql`UPDATE interpretations SET author = ${doc} WHERE ${rowAt(spec, nth)}`);
      await plant(0, author(`a\ud800${MARKER}`)); // JSON.stringify writes a lone surrogate as the escape \ud800
      await plant(1, author(`ok ${MARKER} \u{1F600}`)); // a valid pair, written as itself
      const cast = (nth: number) =>
        p.rawRows<{ v: string }>(
          sql`SELECT author::jsonb #>> '{type}' AS v FROM interpretations WHERE ${rowAt(spec, nth)}`,
        );
      await expect(cast(0)).rejects.toThrow(); // what the finding is about: every jsonAt over this row fails
      expect(await cast(1)).toEqual([{ v: 'llm' }]);

      const problems = await fitness(p);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatch(
        /^interpretations row 1 in key order \(.*\): author holds a NUL or a lone surrogate in a JSON string or key, which PostgreSQL's jsonb refuses$/,
      );
      expect(JSON.stringify(problems)).not.toContain(MARKER);
      const refused = await copy(p, await lite()).catch((e: unknown) => e);
      expect(refused).toMatchObject({ code: 'UNFIT' });
      expect((refused as Error).message).toMatch(/^interpretations row 1 /);
      expect(shown(refused)).not.toContain(MARKER);
    }, 120_000);

    it('says which side could not be read when the target holds a bigint beyond 2^53, without the value', async () => {
      const { src, dst } = await copied();
      await plantBeyond(dst, 2);
      const r = await check(src, dst);
      expect(r.ok).toBe(false);
      const users = r.tables.find((t) => t.table === 'users');
      expect(users?.ok).toBe(false);
      expect(users?.problem).toMatch(
        /^target: users row 3 in key order .*: quota_bytes is not an integer/,
      );
      expect(users?.targetChecksum).toBeNull();
      expect(bad(r)).toEqual(['users']);
      expect(formatReport(r)).not.toMatch(/9007199254740/);
    }, 120_000);
  },
);
