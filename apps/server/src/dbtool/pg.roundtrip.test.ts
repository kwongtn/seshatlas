// The PostgreSQL ends of the dump and the copy (ADR-0145, stage 4): SQLite -> PostgreSQL -> SQLite and back, with every table
// checksum read again from each end. Needs a PostgreSQL 19 server: skipped unless SESHATLAS_TEST_DATABASE_URL is set; every
// test makes its own scratch database there (`m11l_...`, builtin C.UTF-8) and drops it. The three PostgreSQL files of dbtool
// (this one, pg.copy.test.ts, pg.verify.test.ts) never read SESHATLAS_DATABASE_URL and never use the backend switch.
// Every equality below is about a stated number of tables that all hold rows, so it cannot pass on nothing; the planted
// corruptions that prove a comparison can fail are in pg.verify.test.ts.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type SQL, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../db/exec.js';
import { openSqliteDb } from '../db/sqlite.js';
import { pgSchema } from './backend.js';
import { tableSpec } from './columns.js';
import { copy } from './copy.js';
import { exportDump } from './export.js';
import { fillAllTables, readOnly } from './fixtures-dbtool.js';
import { list, type PgLocale, pgScratch, pgUrl, rowAt } from './fixtures-pg.js';
import type { Manifest } from './format.js';
import { importDump } from './import.js';
import { copyOrder } from './order.js';
import { formatReport } from './verify.js';

const scratch = pgScratch();
const lites: Db[] = [];
const dirs: string[] = [];

/** A new SQLite database in memory. */
const lite = async () => {
  const db = await openSqliteDb(':memory:');
  lites.push(db);
  return db;
};
/** A new migrated PostgreSQL scratch database. */
const pgdb = async (locale?: PgLocale) => {
  const s = await scratch.create(locale);
  if (!s) throw new Error('the server cannot create this database');
  return s.db;
};
/** A path inside a new temporary folder (removed after the test) for a dump that does not exist yet. */
const folder = async () => {
  const d = await mkdtemp(join(tmpdir(), 'seshatlas-dbtool-'));
  dirs.push(d); // the temporary folder itself: that is what afterEach removes
  return join(d, 'dump');
};
const dump = async (db: Db, opts: Parameters<typeof exportDump>[2] = { keepSessions: true }) =>
  exportDump(db, await folder(), opts);
/** table -> "rows checksum" of a manifest. */
const sums = (m: Manifest) =>
  Object.fromEntries(m.tables.map((t) => [t.name, `${t.rows} ${t.checksum}`]));
/** The comparison must be able to fail: it is about this many tables, none of them empty. */
const holds = (m: Manifest, tables: number, rows: number) => {
  expect(m.tables).toHaveLength(tables);
  expect(m.tables.filter((t) => t.rows !== rows).map((t) => t.name)).toEqual([]);
};
const one = async <T>(db: Db, q: SQL) => (await db.rawRows<T>(q))[0] as T;

describe.skipIf(!pgUrl)(
  'dbtool on PostgreSQL 19: the round trip (SESHATLAS_TEST_DATABASE_URL)',
  () => {
    beforeAll(() => scratch.start(), 120_000);
    afterEach(async () => {
      for (const db of lites.splice(0)) await db.close();
      await scratch.drop();
      for (const d of dirs.splice(0)) await rm(d, { recursive: true, force: true });
    }, 120_000);
    afterAll(() => scratch.stop(), 120_000);

    it('SQLite -> PostgreSQL -> SQLite: 41 tables, every checksum equal across the three exports', async () => {
      const a = await lite();
      await fillAllTables(a, 5);
      const p = await pgdb();
      // batches of 2: the second and third page of every table are the keyset `WHERE key > last` (composite keys included)
      const up = await copy(readOnly(a), p, { keepSessions: true, batch: 2 });
      expect(up.loaded).toBe(true);
      expect(up.report.ok, formatReport(up.report)).toBe(true);
      expect(up.report.tables).toHaveLength(41);
      expect(up.report.tables.every((t) => t.sourceRows === 5 && t.targetRows === 5)).toBe(true);

      const b = await lite();
      const down = await copy(readOnly(p), b, { keepSessions: true, batch: 2 });
      expect(down.report.ok, formatReport(down.report)).toBe(true);
      expect(down.report.tables).toHaveLength(41);

      const ma = await dump(a, { keepSessions: true, batch: 2 });
      const mp = await dump(p, { keepSessions: true, batch: 2 });
      const mb = await dump(b, { keepSessions: true, batch: 2 });
      for (const m of [ma, mp, mb]) holds(m, 41, 5);
      expect([ma.source_backend, mp.source_backend, mb.source_backend]).toEqual([
        'sqlite',
        'pg',
        'sqlite',
      ]);
      expect(sums(mp)).toEqual(sums(ma));
      expect(sums(mb)).toEqual(sums(ma));
      expect(mp.schema_hash).toBe(ma.schema_hash);
    }, 120_000);

    it('PostgreSQL filled by its own builders -> SQLite -> a second PostgreSQL, and straight to a third, in batches that end exactly full', async () => {
      const p1 = await pgdb();
      // the fixture writes explicit ids: this database's identity sequences were never advanced
      await fillAllTables(p1, 4, pgSchema);
      const a = await lite();
      // 4 rows in batches of 2: two full pages and then a third query that finds nothing
      const toLite = await copy(p1, a, { keepSessions: true, batch: 2 });
      expect(toLite.report.ok, formatReport(toLite.report)).toBe(true);
      const p2 = await pgdb();
      const back = await copy(readOnly(a), p2, { keepSessions: true, batch: 3 });
      expect(back.report.ok, formatReport(back.report)).toBe(true);
      expect(back.report.tables).toHaveLength(41);

      // and directly, one PostgreSQL to another
      const p3 = await pgdb();
      const direct = await copy(readOnly(p1), p3, { keepSessions: true, batch: 3 });
      expect(direct.report.ok, formatReport(direct.report)).toBe(true);

      const m1 = await dump(p1);
      const ma = await dump(a);
      const m2 = await dump(p2);
      const m3 = await dump(p3);
      for (const m of [m1, ma, m2, m3]) holds(m, 41, 4);
      expect(sums(ma)).toEqual(sums(m1));
      expect(sums(m2)).toEqual(sums(m1));
      expect(sums(m3)).toEqual(sums(m1));
      expect(m1.source_backend).toBe('pg');
      expect(m3.source_backend).toBe('pg');
    }, 120_000);

    it('a dump goes into PostgreSQL, and a dump made from PostgreSQL goes into SQLite', async () => {
      const a = await lite();
      await fillAllTables(a, 3);
      const dirA = await folder();
      const ma = await exportDump(a, dirA, { keepSessions: true, batch: 2 });
      holds(ma, 41, 3);
      const p = await pgdb();
      const into = await importDump(dirA, p, { keepSessions: true, batch: 2 });
      expect(into.loaded).toBe(true);
      expect(into.report.ok, formatReport(into.report)).toBe(true);
      expect(into.report.tables).toHaveLength(41);

      const dirP = await folder();
      const mp = await exportDump(p, dirP, { keepSessions: true, batch: 2 });
      expect(mp.source_backend).toBe('pg');
      expect(sums(mp)).toEqual(sums(ma));
      const b = await lite();
      const out = await importDump(dirP, b, { keepSessions: true });
      expect(out.report.ok, formatReport(out.report)).toBe(true);
      expect(sums(await dump(b))).toEqual(sums(ma));
    }, 120_000);

    it('keeps NULLs, empty text, the integer bounds, odd text and JSON bytes, extreme reals and a large text', async () => {
      const a = await lite();
      await fillAllTables(a, 3);
      // row 0 of every table: every nullable column that is not part of a key becomes NULL
      let nulled = 0;
      for (const spec of copyOrder({ keepSessions: true })) {
        const nullable = spec.columns.filter((c) => !c.notNull && c.pk === 0);
        if (!nullable.length) continue;
        await a.rawExec(
          sql`UPDATE ${sql.identifier(spec.name)} SET ${list(nullable.map((c) => sql`${sql.identifier(c.name)} = NULL`))} WHERE ${rowAt(spec, 0)}`,
        );
        nulled += nullable.length;
      }
      expect(nulled).toBeGreaterThan(100); // 106 columns today, of every kind: text, int, bool, real, JSON
      const tags = tableSpec('tags');
      const users = tableSpec('users');
      // row 1: an empty string is not NULL
      await a.rawExec(sql`UPDATE tags SET description = '' WHERE ${rowAt(tags, 1)}`);
      // row 2: text that line readers, JSON and C strings have trouble with
      const odd = `a\u{2028}b\u{2029}c\u{85}d\r\ne\rf\ng\u{7f}h\u{feff}i\u{1F600}j e\u{301}k\u{200f}l\\m"n\tq\u{1}\u{1f}\\n\\0 '; DROP TABLE users; -- $1 $$ %_ \u{e9}\u{e9}`;
      await a.rawExec(sql`UPDATE tags SET description = ${odd} WHERE ${rowAt(tags, 2)}`);
      // a large text value, and JSON kept exactly as written
      const big = `${'灯塔'.repeat(100_000)}x`;
      await a.rawExec(sql`UPDATE tags SET color = ${big} WHERE ${rowAt(tags, 2)}`);
      const json = '{ "b" : 1.0 ,"a":[ ],"\\u00e9":"é" , "n": 1e2 }';
      await a.rawExec(
        sql`UPDATE settings SET data = ${json} WHERE ${rowAt(tableSpec('settings'), 1)}`,
      );
      // integers at the edge of what the tool accepts, both signs, and 2^31 and 2^32 + 1 on the way (row 0 stays NULL)
      await a.rawExec(
        sql`UPDATE users SET quota_bytes = 9007199254740991, last_login_ms = ${2 ** 31} WHERE ${rowAt(users, 1)}`,
      );
      await a.rawExec(
        sql`UPDATE users SET quota_bytes = -9007199254740991, last_login_ms = ${2 ** 32 + 1} WHERE ${rowAt(users, 2)}`,
      );
      // doubles: the smallest, the largest, a negative fraction (the fixture's own 0.1 + 0.2 needs 17 digits)
      const placements = tableSpec('placements');
      const reals = [5e-324, 1.7976931348623157e308, -1.234e-7];
      for (const [i, v] of reals.entries())
        await a.rawExec(
          sql`UPDATE placements SET rotation_deg = ${v} WHERE ${rowAt(placements, i)}`,
        );

      const p = await pgdb();
      const up = await copy(readOnly(a), p, { keepSessions: true, batch: 2 });
      expect(up.report.ok, formatReport(up.report)).toBe(true);
      // what the server holds, read with plain SQL and not through the tool's own reader: NULL stays NULL
      expect(
        await one<{ n: number }>(
          p,
          sql`SELECT count(*) AS n FROM readings WHERE location IS NULL AND "cast" IS NULL AND deleted_at IS NULL`,
        ),
      ).toEqual({ n: 1 });
      const held = await p.rawRows<{ description: string | null; color: string | null }>(
        sql`SELECT description, color FROM tags ORDER BY user_id, name`,
      );
      expect(held.map((r) => r.description)).toContain('');
      expect(held.find((r) => r.description === odd)?.color).toBe(big);
      expect(
        (
          await one<{ data: string }>(
            p,
            sql`SELECT data FROM settings WHERE ${rowAt(tableSpec('settings'), 1)}`,
          )
        ).data,
      ).toBe(json);
      expect(
        (
          await p.rawRows<{ q: number | null }>(sql`SELECT quota_bytes AS q FROM users ORDER BY id`)
        ).map((r) => r.q),
      ).toEqual([null, 9007199254740991, -9007199254740991]);
      expect(
        (
          await p.rawRows<{ r: number }>(sql`SELECT rotation_deg AS r FROM placements ORDER BY id`)
        ).map((r) => r.r),
      ).toEqual([5e-324, 1.7976931348623157e308, -1.234e-7]);

      const b = await lite();
      const down = await copy(readOnly(p), b, { keepSessions: true, batch: 3 });
      expect(down.report.ok, formatReport(down.report)).toBe(true);
      const ma = await dump(a);
      const mb = await dump(b);
      holds(ma, 41, 3);
      expect(sums(mb)).toEqual(sums(ma));
      expect(sums(await dump(p))).toEqual(sums(ma));
    }, 120_000);

    it('keeps tag names in byte order: emoji, private use, B, _, a, precomposed and combining é, and orders pages by it', async () => {
      const p1 = await pgdb();
      await fillAllTables(p1, 2, pgSchema);
      const names = [
        'b',
        '',
        '\u{1F600}',
        'a',
        'B',
        '\u{e9}',
        'e\u{301}',
        '\u{E000}',
        '_',
        'Z',
        '\u{10000}',
        '\u{FFFF}',
      ];
      const byBytes = [...names].sort((x, y) => Buffer.compare(Buffer.from(x), Buffer.from(y)));
      // the test is only worth something if the byte order is not the order JavaScript's `<` gives
      expect(byBytes).not.toEqual([...names].sort());
      expect(byBytes.indexOf('\u{E000}')).toBeLessThan(byBytes.indexOf('\u{1F600}'));
      expect(byBytes.indexOf('B')).toBeLessThan(byBytes.indexOf('a'));
      const [u1, u2] = (
        await p1.rawRows<{ id: string }>(sql`SELECT id FROM users ORDER BY id`)
      ).map((r) => r.id);
      for (const n of names)
        await p1.rawExec(sql`INSERT INTO tags (user_id, name) VALUES (${u1}, ${n})`);
      for (const n of ['b', 'B', 'a']) // the second user's names sort among the first's as text, but after as a key
        await p1.rawExec(sql`INSERT INTO tags (user_id, name) VALUES (${u2}, ${n})`);
      const namesOf = async (db: Db, user: string | undefined) =>
        (
          await db.rawRows<{ name: string }>(
            sql`SELECT name FROM tags WHERE user_id = ${user} AND name NOT LIKE 'tags.name%' ORDER BY name`,
          )
        ).map((r) => r.name);
      expect(await namesOf(p1, u1)).toEqual(byBytes); // the server itself sorts by bytes

      const a = await lite();
      const down = await copy(readOnly(p1), a, { batch: 3 });
      expect(down.report.ok, formatReport(down.report)).toBe(true);
      expect(await namesOf(a, u1)).toEqual(byBytes);
      const p2 = await pgdb();
      const up = await copy(readOnly(a), p2, { batch: 5 });
      expect(up.report.ok, formatReport(up.report)).toBe(true);
      expect(await namesOf(p2, u1)).toEqual(byBytes);
      const m1 = await dump(p1, { batch: 4 });
      expect(m1.tables.find((t) => t.name === 'tags')?.rows).toBe(2 + names.length + 3);
      expect(sums(await dump(a, { batch: 4 }))).toEqual(sums(m1));
      expect(sums(await dump(p2, { batch: 4 }))).toEqual(sums(m1));
    }, 120_000);

    it('hands out an id above the largest after the load, on both ends, for both identity columns', async () => {
      const a = await lite();
      await fillAllTables(a, 3);
      const p = await pgdb();
      expect((await copy(readOnly(a), p, { keepSessions: true })).report.ok).toBe(true);
      const b = await lite();
      expect((await copy(readOnly(p), b, { keepSessions: true })).report.ok).toBe(true);

      /** A new row without an id, made from the newest one: its identity column is generated by the database. */
      const next = async (db: Db, table: 'readings' | 'entities') => {
        const spec = tableSpec(table);
        const t = sql.identifier(table);
        const max = (await one<{ m: number }>(db, sql`SELECT max(seq) AS m FROM ${t}`)).m;
        const cols = spec.columns.filter((c) => !c.identity);
        const fresh: Record<string, string> = {
          id: `${table}-after-the-load`,
          pseudonym_key: 'after-the-load',
        };
        const values = cols.map((c) =>
          fresh[c.name] ? sql`${fresh[c.name]}` : sql.identifier(c.name),
        );
        const made = await db.rawRows<{ seq: number }>(
          sql`INSERT INTO ${t} (${list(cols.map((c) => sql.identifier(c.name)))}) SELECT ${list(values)} FROM ${t} WHERE seq = ${max} RETURNING seq`,
        );
        return { max, got: made[0]?.seq };
      };
      for (const db of [p, b])
        for (const table of ['readings', 'entities'] as const) {
          const { max, got } = await next(db, table);
          expect(max, `${db.kind} ${table}`).toBeGreaterThan(2 ** 41); // the fixture's ids are far above 1
          expect(got, `${db.kind} ${table}`).toBe(max + 1);
        }
    }, 120_000);

    it('an empty database copies: nothing is lost, and the sequences start at 1', async () => {
      const a = await lite();
      const p = await pgdb();
      const r = await copy(a, p);
      expect(r.report.ok, formatReport(r.report)).toBe(true);
      expect(r.report.tables).toHaveLength(40);
      expect(r.report.tables.every((t) => t.sourceRows === 0 && t.targetRows === 0)).toBe(true);
      expect(
        (
          await one<{ v: number }>(
            p,
            sql`SELECT nextval(pg_get_serial_sequence('readings', 'seq')) AS v`,
          )
        ).v,
      ).toBe(1);
      expect(
        (
          await one<{ v: number }>(
            p,
            sql`SELECT nextval(pg_get_serial_sequence('entities', 'seq')) AS v`,
          )
        ).v,
      ).toBe(1);
      const b = await lite();
      expect((await copy(readOnly(p), b)).report.ok).toBe(true);
    }, 120_000);

    it('copies 40 tables of 600 rows at the default batch size, the sessions dropped, and reports the times', async () => {
      const a = await lite();
      const t0 = performance.now();
      const written = await fillAllTables(a, 600);
      const t1 = performance.now();
      const p = await pgdb();
      const up = await copy(readOnly(a), p);
      const t2 = performance.now();
      expect(up.report.ok, formatReport(up.report)).toBe(true);
      expect(up.report.tables).toHaveLength(40);
      expect(up.report.tables.every((t) => t.sourceRows === 600 && t.targetRows === 600)).toBe(
        true,
      );
      expect(await p.rawRow<{ n: number }>(sql`SELECT count(*) AS n FROM sessions`)).toEqual({
        n: 0,
      });
      const b = await lite();
      const down = await copy(readOnly(p), b);
      const t3 = performance.now();
      expect(down.report.ok, formatReport(down.report)).toBe(true);
      const ma = await dump(a, {});
      const mb = await dump(b, {});
      const mp = await dump(p, {});
      const t4 = performance.now();
      for (const m of [ma, mb, mp]) holds(m, 40, 600);
      expect(sums(mb)).toEqual(sums(ma));
      expect(sums(mp)).toEqual(sums(ma));
      const s = (x: number, y: number) => ((y - x) / 1000).toFixed(1);
      console.info(
        `dbtool PostgreSQL: ${written} rows in 41 tables of 600 (40 copied), fill ${s(t0, t1)} s, SQLite -> PostgreSQL copy and verify ${s(t1, t2)} s, PostgreSQL -> SQLite ${s(t2, t3)} s, three exports ${s(t3, t4)} s`,
      );
    }, 120_000);
  },
);
