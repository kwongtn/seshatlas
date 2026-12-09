// sqlite-only: corrupts a copied SQLite target with raw statements and shifts sqlite_sequence; the PostgreSQL targets are
// corrupted the same ways in pg.verify.test.ts.
// Verify (ADR-0145 decision 14) must notice every kind of difference between the source and the target, by re-reading
// both: a changed value, a missing row, an extra row, a shifted sequence, a broken foreign key, a changed schema. Each
// planted corruption is made on a verified copy, and the report must name the table and never the value.
import { sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import type { Db } from '../db/exec.js';
import { openSqliteDb, sqliteClient } from '../db/sqlite.js';
import { copy } from './copy.js';
import { fillAllTables, firstPageOnly } from './fixtures-dbtool.js';
import { copyOrder } from './order.js';
import { dbSource } from './source.js';
import { formatReport, type VerifyReport, verify } from './verify.js';

const MARKER = 'SECRET-MARKER';
const open: Db[] = [];
afterEach(async () => {
  for (const db of open.splice(0)) await db.close();
});

/** A source and a target that verify as equal. */
async function copied() {
  const src = await openSqliteDb(':memory:');
  const dst = await openSqliteDb(':memory:');
  open.push(src, dst);
  await fillAllTables(src, 4);
  const r = await copy(src, dst);
  expect(r.report.ok, formatReport(r.report)).toBe(true);
  return { src, dst, raw: sqliteClient(dst) };
}
const check = (src: Db, dst: Db): Promise<VerifyReport> =>
  verify(dbSource(src), dst, { tables: copyOrder(), sourceDb: src });
const bad = (r: VerifyReport) => r.tables.filter((t) => !t.ok).map((t) => t.table);
const failed = (r: VerifyReport) => r.checks.filter((c) => !c.ok);

describe('verify', () => {
  it('passes an exact copy and prints the table of the plan', async () => {
    const { src, dst } = await copied();
    const r = await check(src, dst);
    expect(r.ok).toBe(true);
    const text = formatReport(r);
    expect(text.split('\n')[0]).toMatch(
      /^table\s+source rows\s+target rows\s+source sum\s+target sum$/,
    );
    expect(text).toMatch(/^readings\s+4\s+4\s+[0-9a-f]{12}\s+[0-9a-f]{12}\s+ok$/m);
    expect(text).toMatch(/ok {6}identity sequences/);
    expect(text.trimEnd().endsWith('verify: the target holds the same data')).toBe(true);
  });

  it('notices one changed value, and shows the table without the value', async () => {
    const { src, dst, raw } = await copied();
    raw
      .prepare('UPDATE tags SET color = ? WHERE rowid = (SELECT min(rowid) FROM tags)')
      .run(MARKER);
    const r = await check(src, dst);
    expect(r.ok).toBe(false);
    expect(bad(r)).toEqual(['tags']);
    const row = r.tables.find((t) => t.table === 'tags');
    expect(row?.sourceRows).toBe(4);
    expect(row?.targetRows).toBe(4);
    expect(row?.sourceChecksum).not.toBe(row?.targetChecksum);
    const text = formatReport(r);
    expect(text).toMatch(/^tags .*MISMATCH$/m);
    expect(text).toContain('verify: MISMATCH, the target is not ready');
    expect(text).not.toContain(MARKER);
  });

  it('notices one row dropped, and one row too many', async () => {
    const { src, dst, raw } = await copied();
    raw
      .prepare('DELETE FROM reading_tags WHERE rowid = (SELECT min(rowid) FROM reading_tags)')
      .run();
    const dropped = await check(src, dst);
    expect(bad(dropped)).toEqual(['reading_tags']);
    expect(dropped.tables.find((t) => t.table === 'reading_tags')).toMatchObject({
      sourceRows: 4,
      targetRows: 3,
      ok: false,
    });
    // put it back from the source, then add a row the source does not have
    const { src: s2, dst: d2 } = await copied();
    await fillAllTables(d2, 1, undefined, ['tombstones']);
    const extra = await check(s2, d2);
    expect(bad(extra)).toEqual(['tombstones']);
    expect(extra.tables.find((t) => t.table === 'tombstones')?.targetRows).toBe(5);
  });

  it('notices an identity sequence shifted below the largest id', async () => {
    const { src, dst, raw } = await copied();
    raw.prepare("UPDATE sqlite_sequence SET seq = 1 WHERE name = 'readings'").run();
    const r = await check(src, dst);
    expect(r.ok).toBe(false);
    expect(bad(r)).toEqual([]);
    expect(failed(r).map((c) => c.name)).toEqual(['identity sequences']);
    expect(failed(r)[0]?.problems[0]).toMatch(
      /^readings\.seq: the sequence stands at 1, below the largest value \d+$/,
    );
  });

  it('notices a broken foreign key and a schema that changed under the copy', async () => {
    const { src, dst, raw } = await copied();
    raw.pragma('foreign_keys = OFF');
    raw.prepare("UPDATE reading_tags SET reading_id = 'gone'").run();
    raw.pragma('foreign_keys = ON');
    raw.exec('ALTER TABLE tags ADD COLUMN weight integer');
    const r = await check(src, dst);
    expect(r.ok).toBe(false);
    expect(bad(r)).toEqual(['reading_tags']);
    expect(failed(r).map((c) => c.name)).toEqual([
      'target schema',
      'target integrity and foreign keys',
    ]);
    expect(failed(r)[0]?.problems).toEqual(['present but not expected: tags.weight ?integer null']);
    expect(failed(r)[1]?.problems).toEqual([
      'foreign key: a row of reading_tags points at no row of readings',
    ]);
  });

  it('reads the source again, so a source that changed after the copy shows as a mismatch', async () => {
    const { src, dst } = await copied();
    await src.rawExec(sql`UPDATE tags SET description = ${MARKER}`);
    const r = await check(src, dst);
    expect(bad(r)).toEqual(['tags']);
    expect(formatReport(r)).not.toContain(MARKER);
  });

  // Review R-dbtool S1: a reader defect that drops rows the same way on both sides must not pass as ok. The counts are asked
  // of each database by `SELECT count(*)`, a path the copy's reader is not on.
  it('notices a source reader that stops after the first page, with the report alone to go on', async () => {
    const src = await openSqliteDb(':memory:');
    const dst = await openSqliteDb(':memory:');
    open.push(src, dst);
    await fillAllTables(src, 5);
    const r = await copy(firstPageOnly(src), dst, { batch: 2 });
    expect(r.report.ok).toBe(false);
    const readings = r.report.tables.find((t) => t.table === 'readings');
    expect(readings).toMatchObject({ sourceRows: 2, targetRows: 2, ok: false });
    expect(readings?.problem).toMatch(/^source: .*holds 5 rows.* 2/);
    expect(r.report.tables.filter((t) => t.ok)).toEqual([]);
    expect(formatReport(r.report)).toContain('verify: MISMATCH, the target is not ready');
  });

  it('notices a target read that stops after the first page, also when the source is a dump with no database', async () => {
    const { src, dst } = await copied();
    const r = await verify(dbSource(firstPageOnly(src)), firstPageOnly(dst), {
      tables: copyOrder(),
      batch: 2,
    });
    expect(r.ok).toBe(false);
    const tags = r.tables.find((t) => t.table === 'tags');
    expect(tags).toMatchObject({ sourceRows: 2, targetRows: 2, ok: false });
    expect(tags?.problem).toMatch(/^target: .*holds 4 rows.* 2/);
  });

  // Review R-dbtool N12 and N7: an `every` over no tables is true, and a batch of 0 reads nothing
  it('refuses to verify no tables, and a batch that is not a positive integer, instead of returning ok', async () => {
    const { src, dst } = await copied();
    await expect(verify(dbSource(src), dst, { tables: [], sourceDb: src })).rejects.toThrow(
      RangeError,
    );
    for (const batch of [0, -1, 1.5])
      await expect(
        verify(dbSource(src), dst, { tables: copyOrder(), batch, sourceDb: src }),
      ).rejects.toThrow(RangeError);
  });

  it('says which side could not be read, without a value', async () => {
    const { src, dst, raw } = await copied();
    raw.prepare('UPDATE users SET username = ? WHERE rowid = 1').run(`x\0${MARKER}`);
    const r = await check(src, dst);
    const users = r.tables.find((t) => t.table === 'users');
    expect(users?.ok).toBe(false);
    expect(users?.problem).toMatch(/^target: users row 1 in key order .*: username holds a NUL/);
    expect(users?.targetChecksum).toBeNull();
    expect(formatReport(r)).not.toContain(MARKER);
  });
});
