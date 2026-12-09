// sqlite-only: plants raw values in a target and reads sqlite_sequence with sqliteClient; the PostgreSQL ends of the same
// engine are proved in pg.copy.test.ts and pg.roundtrip.test.ts.
// The copy engine (ADR-0145 decision 12): batches, the progress table written in the same transaction as each batch,
// resume, restart, a finished copy, the refusals, and the hooks. SQLite on both ends.
import { sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import type { Db } from '../db/exec.js';
import { openSqliteDb, sqliteClient } from '../db/sqlite.js';
import { hasTable, PROGRESS_TABLE } from './backend.js';
import { copy, type Progress } from './copy.js';
import { preflight } from './fitness.js';
import { dieAtProgress, fillAllTables, readOnly } from './fixtures-dbtool.js';
import { copyOrder } from './order.js';
import { DEFAULT_BATCH } from './source.js';
import { formatReport } from './verify.js';

const MARKER = 'SECRET-MARKER';
const open: Db[] = [];
afterEach(async () => {
  for (const db of open.splice(0)) await db.close();
});

const fresh = async () => {
  const db = await openSqliteDb(':memory:');
  open.push(db);
  return db;
};
const filled = async (rows: number) => {
  const db = await fresh();
  await fillAllTables(db, rows);
  return db;
};
const count = async (db: Db, table: string) =>
  Number(
    (await db.rawRow<{ n: number }>(sql`SELECT count(*) AS n FROM ${sql.identifier(table)}`))?.n,
  );
const steps = (db: Db) =>
  db.rawRows<{ table_name: string; rows_done: number; state: string }>(
    sql`SELECT table_name, rows_done, state FROM _seshatlas_migrate ORDER BY table_name`,
  );
const order = copyOrder().map((t) => t.name);

describe('copy', () => {
  it('copies every table but the sessions, reads the source only, and verifies by re-reading the target', async () => {
    const src = await filled(3);
    const dst = await fresh();
    const r = await copy(readOnly(src), dst);
    expect(r.loaded).toBe(true);
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(r.report.tables).toHaveLength(40);
    expect(r.report.tables.every((t) => t.sourceRows === 3 && t.targetRows === 3)).toBe(true);
    expect(r.report.tables.every((t) => t.sourceChecksum === t.targetChecksum)).toBe(true);
    expect(await count(src, 'sessions')).toBe(3);
    expect(await count(dst, 'sessions')).toBe(0);
    expect(formatReport(r.report)).toMatch(/verify: the target holds the same data$/);
    // the progress table records the run: one row per table and one for the run itself
    const rows = await steps(dst);
    expect(rows.find((x) => x.table_name === '')?.state).toBe('done');
    const perTable = rows.filter((x) => x.table_name !== '');
    expect(perTable).toHaveLength(40);
    expect(perTable.every((x) => x.state === 'done' && Number(x.rows_done) === 3)).toBe(true);
  });

  it('keeps the sessions when asked', async () => {
    const src = await filled(2);
    const dst = await fresh();
    const r = await copy(src, dst, { keepSessions: true });
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(r.report.tables).toHaveLength(41);
    expect(await count(dst, 'sessions')).toBe(2);
  });

  it('works in batches of the size asked for, 500 by default, and says so with counts only', async () => {
    expect(DEFAULT_BATCH).toBe(500);
    const src = await filled(5);
    const dst = await fresh();
    const events: Progress[] = [];
    const r = await copy(src, dst, { batch: 2, onProgress: (p) => events.push({ ...p }) });
    expect(r.report.ok).toBe(true);
    const readings = events.filter((e) => e.table === 'readings');
    expect(readings).toEqual([
      { table: 'readings', rows: 2, done: false },
      { table: 'readings', rows: 4, done: false },
      { table: 'readings', rows: 5, done: false },
      { table: 'readings', rows: 5, done: true },
    ]);
    expect(JSON.stringify(events)).not.toContain('灯塔');
  });

  it('resumes an interrupted copy after its last committed batch, without a gap or a duplicate', async () => {
    const src = await filled(5);
    const dst = await fresh();
    const killed = new Error('killed by the test');
    await expect(
      copy(src, dst, {
        batch: 2,
        onProgress: (p) => {
          if (p.table === 'readings' && p.rows === 4 && !p.done) throw killed;
        },
      }),
    ).rejects.toBe(killed);
    // what is committed stays, and the progress row says exactly what is there
    expect(await count(dst, 'readings')).toBe(4);
    expect((await steps(dst)).find((x) => x.table_name === 'readings')).toMatchObject({
      rows_done: 4,
      state: 'copying',
    });
    expect(await count(dst, 'users')).toBe(5);
    // refused without a decision
    await expect(copy(src, dst, { batch: 2 })).rejects.toMatchObject({ code: 'INTERRUPTED' });
    const r = await copy(src, dst, { batch: 2, mode: 'resume' });
    expect(r.loaded).toBe(true);
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(await count(dst, 'readings')).toBe(5);
    expect((await steps(dst)).find((x) => x.table_name === '')?.state).toBe('done');
  });

  it('writes a batch and its progress row in one transaction: a death between them leaves neither', async () => {
    const src = await filled(5);
    const dst = await fresh();
    const first = order[0] as string;
    // batches of 2 rows: the 3rd progress row belongs to the last batch (rows 5) of the first table
    await expect(copy(src, dieAtProgress(dst, 3), { batch: 2 })).rejects.toThrow(
      'killed by the test',
    );
    expect(await count(dst, first)).toBe(4);
    expect((await steps(dst)).find((x) => x.table_name === first)?.rows_done).toBe(4);
    const r = await copy(src, dst, { batch: 2, mode: 'resume' });
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(await count(dst, first)).toBe(5);
  });

  it('only verifies again when the copy is finished, and writes nothing', async () => {
    const src = await filled(3);
    const dst = await fresh();
    await copy(src, dst);
    const before = await steps(dst);
    const again = await copy(src, readOnly(dst));
    expect(again.loaded).toBe(false);
    expect(again.report.ok, formatReport(again.report)).toBe(true);
    expect(await steps(dst)).toEqual(before);
  });

  it('restart empties only what an earlier run loaded, and starts over', async () => {
    const src = await filled(4);
    const dst = await fresh();
    const killed = new Error('killed by the test');
    const killAt = order[5] as string;
    await expect(
      copy(src, dst, {
        batch: 2,
        onProgress: (p) => {
          if (p.table === killAt && p.rows === 2 && !p.done) throw killed;
        },
      }),
    ).rejects.toBe(killed);
    const r = await copy(src, dst, { batch: 2, mode: 'restart' });
    expect(r.loaded).toBe(true);
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(await count(dst, 'users')).toBe(4);
  });

  it('restart works when the options changed (the sessions are kept this time)', async () => {
    const src = await filled(3);
    const dst = await fresh();
    const killed = new Error('killed by the test');
    await expect(
      copy(src, dst, {
        batch: 2,
        onProgress: (p) => {
          if (p.table === 'readings' && !p.done) throw killed;
        },
      }),
    ).rejects.toBe(killed);
    // resume with other options is refused, restart is not
    await expect(copy(src, dst, { keepSessions: true, mode: 'resume' })).rejects.toMatchObject({
      code: 'INTERRUPTED',
      message: expect.stringContaining('other options'),
    });
    const r = await copy(src, dst, { keepSessions: true, mode: 'restart' });
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(await count(dst, 'sessions')).toBe(3);
  });

  it('restart refuses, and deletes nothing, when the target holds rows the tool did not load', async () => {
    const src = await filled(3);
    const dst = await fresh();
    const killed = new Error('killed by the test');
    await expect(
      copy(src, dst, {
        batch: 2,
        onProgress: (p) => {
          if (p.table === order[2] && !p.done) throw killed;
        },
      }),
    ).rejects.toBe(killed);
    // a table the run never reached holds a row someone else wrote
    const lone = copyOrder().filter(
      (t) => t.parents.length === 0 && !order.slice(0, 3).includes(t.name),
    );
    const stranger = (lone.at(-1) as { name: string }).name;
    await fillAllTables(dst, 1, undefined, [stranger]);
    const loadedBefore = await count(dst, order[0] as string);
    await expect(copy(src, dst, { mode: 'restart' })).rejects.toMatchObject({ code: 'NOT_EMPTY' });
    expect(await count(dst, order[0] as string)).toBe(loadedBefore);
    expect(await count(dst, stranger)).toBe(1);
  });

  // Review R-dbtool B1: the progress table stays in the migrated database for good, and the app writes into the target
  // from the day it is finished. A restart must never empty that.
  it('refuses a restart of a finished copy, and keeps what the app wrote into it since', async () => {
    const src = await filled(3);
    const dst = await fresh();
    expect((await copy(src, dst)).report.ok).toBe(true);
    // the app at work: a new row, and every row edited
    await dst.rawExec(
      sql`INSERT INTO tags (user_id, name) SELECT user_id, CAST(${'tag the app wrote'} AS text) FROM tags LIMIT 1`,
    );
    await dst.rawExec(sql`UPDATE tags SET description = ${'description the app wrote'}`);
    const before = await steps(dst);
    const err = await copy(src, dst, { mode: 'restart' }).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'NOT_EMPTY', message: expect.stringContaining('finished') });
    expect((err as Error).message).not.toMatch(/restart/i);
    expect((err as Error).message).not.toContain('the app wrote');
    expect(await count(dst, 'tags')).toBe(4);
    expect(await count(dst, 'users')).toBe(3);
    const edited = await dst.rawRow<{ n: number }>(
      sql`SELECT count(*) AS n FROM tags WHERE description = ${'description the app wrote'}`,
    );
    expect(Number(edited?.n)).toBe(4);
    expect(await steps(dst)).toEqual(before);
  });

  it('does not tell a finished copy to restart, run again with other options or with a restart', async () => {
    const src = await filled(2);
    const dst = await fresh();
    await copy(src, dst);
    const before = await steps(dst);
    for (const opts of [{ keepSessions: true }, { keepSessions: true, mode: 'restart' as const }]) {
      const err = await copy(src, dst, opts).catch((e: unknown) => e);
      expect(err).toMatchObject({
        code: 'NOT_EMPTY',
        message: expect.stringContaining('finished'),
      });
      expect((err as Error).message).not.toMatch(/restart/i);
    }
    expect(await count(dst, 'sessions')).toBe(0);
    expect(await steps(dst)).toEqual(before);
  });

  it('restart refuses, and deletes nothing, when a table the run loaded holds other rows than it counted', async () => {
    expect(order.indexOf('tags')).toBeLessThan(order.length - 1);
    for (const change of [
      sql`INSERT INTO tags (user_id, name) SELECT user_id, CAST(${'tag somebody wrote'} AS text) FROM tags LIMIT 1`,
      sql`DELETE FROM tags WHERE name = (SELECT min(name) FROM tags)`,
    ]) {
      const src = await filled(3);
      const dst = await fresh();
      const killed = new Error('killed by the test');
      // every table before the last is finished when the run dies in the last one
      await expect(
        copy(src, dst, {
          onProgress: (p) => {
            if (p.table === order.at(-1) && !p.done) throw killed;
          },
        }),
      ).rejects.toBe(killed);
      await dst.rawExec(change);
      const before = await steps(dst);
      const users = await count(dst, 'users');
      const err = await copy(src, dst, { mode: 'restart' }).catch((e: unknown) => e);
      expect(err).toMatchObject({ code: 'NOT_EMPTY', message: expect.stringContaining('tags') });
      expect((err as Error).message).not.toContain('somebody wrote');
      expect(await count(dst, 'users')).toBe(users);
      expect(await steps(dst)).toEqual(before);
    }
  });

  // Review R-dbtool N7: batch 0 read LIMIT 0 and died on a TypeError after the progress table existed
  it('refuses a batch that is not a positive integer before it creates anything in the target', async () => {
    const src = await filled(2);
    for (const batch of [0, -1, 1.5, Number.NaN]) {
      const dst = await fresh();
      await expect(copy(src, dst, { batch })).rejects.toThrow(RangeError);
      expect(await hasTable(dst, PROGRESS_TABLE)).toBe(false);
    }
  });

  it('refuses a target that holds rows, and creates nothing in it (not even the progress table)', async () => {
    const src = await filled(2);
    const dst = await filled(1);
    for (const mode of [undefined, 'restart', 'resume'] as const)
      await expect(copy(src, dst, mode ? { mode } : {})).rejects.toMatchObject({
        code: 'NOT_EMPTY',
      });
    expect(await hasTable(dst, PROGRESS_TABLE)).toBe(false);
    expect(await count(dst, 'users')).toBe(1);
  });

  it('refuses a target at another schema, and a source at another schema', async () => {
    const src = await filled(1);
    const dst = await fresh();
    sqliteClient(dst).exec('ALTER TABLE tags ADD COLUMN weight integer');
    await expect(copy(src, dst)).rejects.toMatchObject({
      code: 'SCHEMA',
      message: expect.stringContaining('tags.weight'),
    });
    expect(await hasTable(dst, PROGRESS_TABLE)).toBe(false);
    await expect(copy(dst, await fresh())).rejects.toMatchObject({ code: 'SCHEMA' });
  });

  it('calls reindex once after the rows are in and before the run is marked done; sampleCheck decides the report', async () => {
    const src = await filled(2);
    const dst = await fresh();
    const seen: { readings: number; state: string | undefined }[] = [];
    const r = await copy(src, dst, {
      reindex: async (target) => {
        seen.push({
          readings: await count(target, 'readings'),
          state: (await steps(target)).find((x) => x.table_name === '')?.state,
        });
      },
      sampleCheck: async (s, t) => {
        expect(s).toBe(src);
        expect(await count(t, 'readings')).toBe(2);
        return [];
      },
    });
    expect(seen).toEqual([{ readings: 2, state: 'copying' }]);
    expect(r.report.ok).toBe(true);
    expect(r.report.checks.map((c) => c.name)).toContain('sampled round trips');

    const dst2 = await fresh();
    const bad = await copy(src, dst2, {
      sampleCheck: async () => ['reading 1 differs through the API'],
    });
    expect(bad.report.ok).toBe(false);
    expect(formatReport(bad.report)).toContain('FAILED  sampled round trips: reading 1 differs');
  });

  it('follows the explicit ids: sqlite_sequence stands at the largest seq, so the next id is above it', async () => {
    const src = await filled(3);
    const dst = await fresh();
    await copy(src, dst);
    const max = await dst.rawRow<{ m: number }>(sql`SELECT max(seq) AS m FROM readings`);
    const seq = await dst.rawRow<{ seq: number }>(
      sql`SELECT seq FROM sqlite_sequence WHERE name = 'readings'`,
    );
    expect(seq?.seq).toBeGreaterThanOrEqual(max?.m as number);
  });

  it('stops at the first unfit value naming table and row, never the value; fixing the source lets it resume', async () => {
    const src = await filled(3);
    const dst = await fresh();
    sqliteClient(src).prepare('UPDATE users SET username = ? WHERE rowid = 2').run(`x\0${MARKER}`);
    const err = await copy(src, dst).catch((e: Error) => e);
    expect(err).toMatchObject({ code: 'UNFIT' });
    expect((err as Error).message).toMatch(/^users row 2 in key order .*: username holds a NUL/);
    expect((err as Error).message).not.toContain(MARKER);
    sqliteClient(src).prepare('UPDATE users SET username = ? WHERE rowid = 2').run('fixed');
    const r = await copy(src, dst, { mode: 'resume' });
    expect(r.report.ok, formatReport(r.report)).toBe(true);
  });

  it('preflight lists every check without writing anything', async () => {
    const src = await filled(2);
    const dst = await filled(1);
    const checks = await preflight(readOnly(src), readOnly(dst));
    expect(checks.map((c) => [c.name, c.ok])).toEqual([
      ['source schema', true],
      ['source text order', true],
      ['target reachable', true],
      ['target schema', true],
      ['target text order', true],
      ['target empty', false],
      ['source data fitness', true],
    ]);
    expect(checks.find((c) => c.name === 'target empty')?.problems[0]).toMatch(
      /already holds rows in 41 tables/,
    );
    expect(await hasTable(dst, PROGRESS_TABLE)).toBe(false);
  });
});
