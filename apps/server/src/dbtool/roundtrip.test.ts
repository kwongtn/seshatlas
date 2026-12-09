// sqlite-only: plants raw values and reads raw bytes with sqliteClient to prove what the dump keeps byte for byte.
// SQLite -> dump -> fresh SQLite (ADR-0145): every table, checksums equal, the dump's files and refusals.
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import type { Db } from '../db/exec.js';
import { openSqliteDb, sqliteClient } from '../db/sqlite.js';
import { seedReadings } from '../perf/seed.js';
import { testServer } from '../test/harness.js';
import { hasTable, PROGRESS_TABLE } from './backend.js';
import { TABLES } from './columns.js';
import { exportDump } from './export.js';
import { fillAllTables, firstPageOnly, readOnly } from './fixtures-dbtool.js';
import { checkDump, formatReport, importDump } from './index.js';

const MARKER = 'SECRET-MARKER';
const open: Db[] = [];
const dirs: string[] = [];
afterEach(async () => {
  for (const db of open.splice(0)) await db.close();
  for (const d of dirs.splice(0)) await rm(d, { recursive: true, force: true });
});

const fresh = async () => {
  const db = await openSqliteDb(':memory:');
  open.push(db);
  return db;
};
const scratch = async () => {
  const d = await mkdtemp(join(tmpdir(), 'seshatlas-dbtool-'));
  dirs.push(d);
  return d;
};

const checksums = (m: { tables: { name: string; checksum: string; rows: number }[] }) =>
  Object.fromEntries(m.tables.map((t) => [t.name, `${t.rows} ${t.checksum}`]));

describe('SQLite -> dump -> SQLite', () => {
  it('carries all 41 tables with every checksum equal, and the dump is private and canonical', async () => {
    const src = await fresh();
    await fillAllTables(src, 3);
    const dir = join(await scratch(), 'dump');
    const a = await exportDump(readOnly(src), dir, { keepSessions: true, toolVersion: 'test' });
    expect(a.tables).toHaveLength(41);
    expect(a.tables.every((t) => t.rows === 3 && t.sha256 === t.checksum)).toBe(true);
    expect(a.excluded).toEqual({});
    expect(a.sequences).toEqual({
      'entities.seq': expect.any(Number),
      'readings.seq': expect.any(Number),
    });
    expect((await stat(dir)).mode & 0o777).toBe(0o700);
    for (const f of await readdir(dir)) expect((await stat(join(dir, f))).mode & 0o777).toBe(0o600);
    // users is a parent of most tables: it comes before them
    const order = a.tables.map((t) => t.name);
    expect(order.indexOf('users')).toBeLessThan(order.indexOf('readings'));
    expect(order.indexOf('readings')).toBeLessThan(order.indexOf('placements'));

    const dst = await fresh();
    const r = await importDump(dir, dst, { keepSessions: true });
    expect(r.loaded).toBe(true);
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(r.report.tables).toHaveLength(41);

    const b = await exportDump(dst, join(await scratch(), 'again'), { keepSessions: true });
    expect(checksums(b)).toEqual(checksums(a));
  });

  it('drops the sessions by default and says so in the manifest', async () => {
    const src = await fresh();
    await fillAllTables(src, 2);
    const dir = join(await scratch(), 'dump');
    const m = await exportDump(src, dir);
    expect(m.tables.map((t) => t.name)).not.toContain('sessions');
    expect(m.excluded).toEqual({ sessions: 'login sessions are dropped unless kept on purpose' });
    const dst = await fresh();
    expect((await importDump(dir, dst)).report.ok).toBe(true);
    expect(await dst.rawRows(sql`SELECT token_hash FROM sessions`)).toEqual([]);
    await expect(importDump(dir, await fresh(), { keepSessions: true })).rejects.toMatchObject({
      code: 'DUMP',
      message: 'the dump has no sessions table (it was made without the sessions)',
    });
  });

  it('keeps JSON text byte for byte and orders composite keys by bytes across small batches', async () => {
    const src = await fresh();
    await fillAllTables(src, 1);
    const raw = sqliteClient(src);
    const odd = '{ "b" : 1.0 ,"a":[ ],"\\u00e9":"é" }';
    raw.prepare('UPDATE settings SET data = ?').run(odd);
    const user = (raw.prepare('SELECT id FROM users').get() as { id: string }).id;
    const names = ['b', '', '\u{1F600}', 'a', 'B', 'á', 'é', 'Z'];
    const fixtureTag = (raw.prepare('SELECT name FROM tags').get() as { name: string }).name;
    for (const n of names)
      raw.prepare('INSERT INTO tags (user_id, name) VALUES (?, ?)').run(user, n);
    const dir = join(await scratch(), 'dump');
    const m = await exportDump(src, dir, { batch: 2 });
    const settings = await readFile(join(dir, 'settings.ndjson'), 'utf8');
    expect(settings).toContain(JSON.stringify(odd));
    const tagLines = (await readFile(join(dir, 'tags.ndjson'), 'utf8')).trim().split('\n');
    const mine = tagLines.map((l) => JSON.parse(l) as string[]).filter((r) => r[0] === user);
    const byBytes = [...names, fixtureTag].sort((x, y) =>
      Buffer.compare(Buffer.from(x), Buffer.from(y)),
    );
    expect(mine.map((r) => r[1])).toEqual(byBytes);
    expect(byBytes.indexOf('')).toBeLessThan(byBytes.indexOf('\u{1F600}'));

    const dst = await fresh();
    const r = await importDump(dir, dst, { batch: 2 });
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(
      (sqliteClient(dst).prepare('SELECT data FROM settings').get() as { data: string }).data,
    ).toBe(odd);
    expect(r.report.tables.find((t) => t.table === 'tags')?.targetRows).toBe(names.length + 1);
    expect(m.tables.find((t) => t.name === 'tags')?.rows).toBe(names.length + 1);
  });

  // The one heavy test: `testServer()` builds the whole app context (migrations, built-in packs) and takes about 4.4 of
  // the 5.8 s measured at a load average of 27 (2026-12-09; setup 0.1, seeding 0.3, export 0.35, import and verify 0.5):
  // dbtool's own work is about 1.2 s. Under heavier load (34 and more) the 20 s default was exceeded, so this test has
  // an explicit timeout; every other test in this file takes under 1 s.
  it('round-trips a database the app itself wrote (setup, 30 seeded readings, interpretations, packs)', async () => {
    const s = await testServer();
    try {
      await s.client.setup();
      const peek = await openSqliteDb(s.ctx.paths.db);
      const user = await peek.rawRow<{ id: string }>(sql`SELECT id FROM users`);
      await peek.close();
      await seedReadings(s.ctx, user?.id as string, 30, 3);
      // Opened after the writes: a connection that was open while another one wrote FTS5 rows reports a stale
      // "fts5: checksum mismatch" from integrity_check (a fresh connection reports ok). The CLI runs on a stopped server.
      const live = await openSqliteDb(s.ctx.paths.db);
      open.push(live);
      const dir = join(await scratch(), 'dump');
      const m = await exportDump(readOnly(live), dir);
      const rows = Object.fromEntries(m.tables.map((t) => [t.name, t.rows]));
      expect(rows).toMatchObject({ users: 1, readings: 30, placements: 90, interpretations: 6 });
      expect(rows.packs).toBeGreaterThan(0);
      const dst = await fresh();
      const r = await importDump(dir, dst);
      expect(r.report.ok, formatReport(r.report)).toBe(true);
      // the target's own search index is derived data: empty until the caller's reindex runs
      expect(
        (sqliteClient(dst).prepare('SELECT count(*) AS n FROM readings').get() as { n: number }).n,
      ).toBe(30);
    } finally {
      await s.close();
    }
  }, 120_000);

  it('keeps text that line readers and JSON have trouble with: U+2028, U+2029, NEL, CR, LF, emoji, BOM', async () => {
    const src = await fresh();
    await fillAllTables(src, 2);
    const odd = 'a\u2028b\u2029c\u0085d\r\ne\rf\ng\u007fh\ufeffi\u{1F600}j e\u0301k\u200fl\\m"n\tq';
    sqliteClient(src).prepare('UPDATE tags SET description = ?').run(odd);
    const dir = join(await scratch(), 'dump');
    const m = await exportDump(src, dir);
    // one canonical line per row, whatever the text holds
    const lines = (await readFile(join(dir, 'tags.ndjson'), 'utf8')).split('\n');
    expect(lines).toHaveLength(2 + 1);
    expect(m.tables.find((t) => t.name === 'tags')?.rows).toBe(2);
    const dst = await fresh();
    const r = await importDump(dir, dst, { batch: 1 });
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    const got = (await dst.rawRows<{ description: string }>(sql`SELECT description FROM tags`)).map(
      (x) => x.description,
    );
    expect(got).toEqual([odd, odd]);
  });

  it('refuses an unfit source, a filled target, a changed file and an unfinished dump, without values', async () => {
    const src = await fresh();
    await fillAllTables(src, 1);
    const dir = join(await scratch(), 'dump');
    await exportDump(src, dir);

    const filled = await fresh();
    await fillAllTables(filled, 1);
    await expect(importDump(dir, filled)).rejects.toMatchObject({ code: 'NOT_EMPTY' });

    const tags = join(dir, 'tags.ndjson');
    const text = await readFile(tags, 'utf8');
    await writeFile(tags, text.replace('灯塔', 'X'));
    await expect(importDump(dir, await fresh())).rejects.toMatchObject({
      code: 'DUMP',
      message: 'tags.ndjson does not match its sha256 in the manifest',
    });
    await writeFile(tags, text);
    await rm(join(dir, 'manifest.json'));
    await expect(importDump(dir, await fresh())).rejects.toMatchObject({ code: 'DUMP' });

    await expect(exportDump(src, dir)).rejects.toMatchObject({ code: 'EXISTS' });
    sqliteClient(src).prepare('UPDATE users SET username = ?').run(`x\0${MARKER}`);
    const err = await exportDump(src, join(await scratch(), 'unfit')).catch((e: Error) => e);
    expect(err).toMatchObject({ code: 'UNFIT' });
    expect((err as Error).message).toMatch(/^users row 1 in key order .*: username holds a NUL/);
    expect((err as Error).message).not.toContain(MARKER);
  });

  // Review R-dbtool B1: an import is the same engine, so a restart of a finished one is refused the same way.
  it('refuses a restart of a finished import, and keeps what the app wrote into it since', async () => {
    const src = await fresh();
    await fillAllTables(src, 2);
    const dir = join(await scratch(), 'dump');
    await exportDump(src, dir);
    const dst = await fresh();
    expect((await importDump(dir, dst)).report.ok).toBe(true);
    await dst.rawExec(
      sql`INSERT INTO tags (user_id, name) SELECT user_id, CAST(${'tag the app wrote'} AS text) FROM tags LIMIT 1`,
    );
    await expect(importDump(dir, dst, { mode: 'restart' })).rejects.toMatchObject({
      code: 'NOT_EMPTY',
      message: expect.stringContaining('finished'),
    });
    const n = await dst.rawRow<{ n: number }>(sql`SELECT count(*) AS n FROM tags`);
    expect(Number(n?.n)).toBe(3);
  });

  // Review R-dbtool N4: two tables with the same column kinds could trade files in an edited manifest, and verify compares
  // against the same files, so it would pass
  it("refuses a manifest whose file is not the table's own, also when the sha256 was swapped along with it", async () => {
    const src = await fresh();
    await fillAllTables(src, 2);
    const dir = join(await scratch(), 'dump');
    await exportDump(src, dir);
    const file = join(dir, 'manifest.json');
    const m = JSON.parse(await readFile(file, 'utf8')) as {
      tables: { name: string; file: string; sha256: string }[];
    };
    const [a, b] = ['reading_tags', 'reading_mentions'].map((n) =>
      m.tables.find((x) => x.name === n),
    ) as [(typeof m.tables)[number], (typeof m.tables)[number]];
    [a.file, b.file] = [b.file, a.file];
    [a.sha256, b.sha256] = [b.sha256, a.sha256];
    await writeFile(file, JSON.stringify(m));
    await expect(checkDump(dir)).rejects.toMatchObject({
      code: 'DUMP',
      message: expect.stringMatching(
        /^the manifest gives reading_(tags|mentions) a file that is not its own$/,
      ),
    });
    await expect(importDump(dir, await fresh())).rejects.toMatchObject({ code: 'DUMP' });
  });

  // Review R-dbtool N7: a batch that is not a positive integer is refused before anything is written or read
  it('refuses a batch that is not a positive integer, at export and at import, before anything exists', async () => {
    const src = await fresh();
    await fillAllTables(src, 2);
    const base = await scratch();
    const dir = join(base, 'dump');
    await exportDump(src, dir);
    for (const batch of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      await expect(exportDump(src, join(base, 'other'), { batch })).rejects.toThrow(RangeError);
      expect(await readdir(base)).toEqual(['dump']);
      const dst = await fresh();
      await expect(importDump(dir, dst, { batch })).rejects.toThrow(RangeError);
      expect(await hasTable(dst, PROGRESS_TABLE)).toBe(false);
    }
  });

  // Review R-dbtool S1, the export side: a manifest's rows and checksum come from the reader that wrote the files, so a reader
  // that stops after its first page gave a short dump that agrees with its own manifest and imports green. The database's own
  // `SELECT count(*)` refuses it before the manifest exists (also on PostgreSQL, in pg.verify.test.ts).
  it('refuses to export a table its reader cut short, naming it and no value, and writes no manifest', async () => {
    const src = await fresh();
    await fillAllTables(src, 5);
    const dir = join(await scratch(), 'dump');
    await expect(exportDump(firstPageOnly(src), dir, { batch: 2 })).rejects.toMatchObject({
      code: 'DUMP',
      message: expect.stringMatching(/^\w+ holds 5 rows but the export wrote 2:/),
    });
    expect(await readdir(dir)).not.toContain('manifest.json');
    // the same database read whole is dumped in full
    const whole = await exportDump(src, join(await scratch(), 'whole'), { batch: 2 });
    expect(whole.tables.every((t) => t.rows === 5)).toBe(true);
  });

  it('names every schema table in the manifest, copied or excluded', async () => {
    const m = await exportDump(await fresh(), join(await scratch(), 'empty'));
    const named = [...m.tables.map((t) => t.name), ...Object.keys(m.excluded)].sort();
    expect(named).toEqual(TABLES.map((t) => t.name));
    expect(m.tables.every((t) => t.rows === 0)).toBe(true);
  });
});
