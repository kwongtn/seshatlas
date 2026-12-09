// The copy engine with a PostgreSQL end (ADR-0145 decisions 7, 12, 15): the progress table `_seshatlas_migrate` written
// with each batch in one transaction, resume, restart and the refusals, the text-order and encoding refusals on real databases, a
// unique violation that names no value, and the checks before a copy. Skipped unless SESHATLAS_TEST_DATABASE_URL is set.
// The same engine on SQLite at both ends is proved in copy.test.ts.
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspect } from 'node:util';
import { type SQL, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../db/exec.js';
import { openSqliteDb } from '../db/sqlite.js';
import { hasTable, localeProblem, PROGRESS_TABLE, pgSchema } from './backend.js';
import { tableSpec } from './columns.js';
import { copy, type Progress } from './copy.js';
import { exportDump } from './export.js';
import { preflight } from './fitness.js';
import { dieAtProgress, fillAllTables, readOnly } from './fixtures-dbtool.js';
import { type PgLocale, pgScratch, pgUrl, type ScratchPg } from './fixtures-pg.js';
import { DbToolError } from './format.js';
import { importDump } from './import.js';
import { copyOrder } from './order.js';
import { dbBatches } from './source.js';
import { formatReport } from './verify.js';

const scratch = pgScratch();
const lites: Db[] = [];
const dirs: string[] = [];

const lite = async () => {
  const db = await openSqliteDb(':memory:');
  lites.push(db);
  return db;
};
const filled = async (rows: number) => {
  const db = await lite();
  await fillAllTables(db, rows);
  return db;
};
const pgdb = async (locale?: PgLocale) => (await scratch.create(locale))?.db as Db;
const count = async (db: Db, table: string) =>
  Number(
    (await db.rawRow<{ n: number }>(sql`SELECT count(*) AS n FROM ${sql.identifier(table)}`))?.n,
  );
const steps = (db: Db) =>
  db.rawRows<{ table_name: string; rows_done: number; state: string }>(
    sql`SELECT table_name, rows_done, state FROM _seshatlas_migrate ORDER BY table_name`,
  );
const one = async <T>(db: Db, q: SQL) => (await db.rawRows<T>(q))[0] as T;
/** Everything a log line could print of an error. */
const shown = (e: unknown) =>
  [
    inspect(e, { depth: Number.POSITIVE_INFINITY }),
    JSON.stringify(e, Object.getOwnPropertyNames(e)),
    (e as Error).stack ?? '',
  ].join('\n');
const order = copyOrder().map((t) => t.name);
const killed = new Error('killed by the test');
const killWhen = (when: (p: Progress) => boolean) => (p: Progress) => {
  if (when(p)) throw killed;
};

describe.skipIf(!pgUrl)('the copy engine with PostgreSQL (SESHATLAS_TEST_DATABASE_URL)', () => {
  beforeAll(() => scratch.start(), 120_000);
  afterEach(async () => {
    for (const db of lites.splice(0)) await db.close();
    await scratch.drop();
    for (const d of dirs.splice(0)) await rm(d, { recursive: true, force: true });
  }, 120_000);
  afterAll(() => scratch.stop(), 120_000);

  it('writes a batch and its progress row in one transaction: a death between them leaves neither, and resume finishes', async () => {
    const src = await filled(5);
    const killedDb = (await scratch.create()) as ScratchPg;
    const first = order[0] as string;
    // batches of 2 rows: the 3rd progress row belongs to the last batch (row 5) of the first table
    await expect(copy(src, dieAtProgress(killedDb.db, 3), { batch: 2 })).rejects.toThrow(
      'killed by the test',
    );
    expect(await count(killedDb.db, first)).toBe(4);
    expect((await steps(killedDb.db)).find((x) => x.table_name === first)?.rows_done).toBe(4);
    // what follows is a new process: a connection that remembers nothing of the run that died
    await killedDb.db.close();
    const dst = await scratch.open(killedDb.url);
    expect(await hasTable(dst, PROGRESS_TABLE)).toBe(true);
    await expect(copy(src, dst, { batch: 2 })).rejects.toMatchObject({ code: 'INTERRUPTED' });
    const r = await copy(src, dst, { batch: 2, mode: 'resume' });
    expect(r.loaded).toBe(true);
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(await count(dst, first)).toBe(5);
    const rows = await steps(dst);
    expect(rows.find((x) => x.table_name === '')?.state).toBe('done');
    const perTable = rows.filter((x) => x.table_name !== '');
    expect(perTable).toHaveLength(40);
    expect(perTable.every((x) => x.state === 'done' && Number(x.rows_done) === 5)).toBe(true);
  }, 120_000);

  it('resumes after a stop between batches, in the middle of a table, without a gap or a duplicate', async () => {
    const src = await filled(5);
    const dst = await pgdb();
    await expect(
      copy(src, dst, {
        batch: 2,
        onProgress: killWhen((p) => p.table === 'readings' && p.rows === 4 && !p.done),
      }),
    ).rejects.toBe(killed);
    expect(await count(dst, 'readings')).toBe(4);
    expect((await steps(dst)).find((x) => x.table_name === 'readings')).toMatchObject({
      rows_done: 4,
      state: 'copying',
    });
    expect(await count(dst, 'users')).toBe(5);
    const r = await copy(src, dst, { batch: 2, mode: 'resume' });
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(await count(dst, 'readings')).toBe(5);
    // a finished run only verifies again, and writes nothing
    const before = await steps(dst);
    const again = await copy(src, readOnly(dst));
    expect(again.loaded).toBe(false);
    expect(again.report.ok, formatReport(again.report)).toBe(true);
    expect(await steps(dst)).toEqual(before);
  }, 120_000);

  it('restart empties only what an earlier run loaded and starts over, also with other options', async () => {
    const src = await filled(4);
    const dst = await pgdb();
    await expect(
      copy(src, dst, {
        batch: 2,
        onProgress: killWhen((p) => p.table === order[5] && p.rows === 2 && !p.done),
      }),
    ).rejects.toBe(killed);
    const r = await copy(src, dst, { batch: 2, mode: 'restart' });
    expect(r.loaded).toBe(true);
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(await count(dst, 'users')).toBe(4);
    expect(await count(dst, order[5] as string)).toBe(4);

    const dst2 = await pgdb();
    await expect(
      copy(src, dst2, {
        batch: 2,
        onProgress: killWhen((p) => p.table === 'readings' && !p.done),
      }),
    ).rejects.toBe(killed);
    // resume with other options is refused, restart is not
    await expect(copy(src, dst2, { keepSessions: true, mode: 'resume' })).rejects.toMatchObject({
      code: 'INTERRUPTED',
      message: expect.stringContaining('other options'),
    });
    const k = await copy(src, dst2, { keepSessions: true, mode: 'restart' });
    expect(k.report.ok, formatReport(k.report)).toBe(true);
    expect(await count(dst2, 'sessions')).toBe(4);
  }, 120_000);

  it('restart refuses, and deletes nothing, when the target holds rows the tool did not load', async () => {
    const src = await filled(3);
    const dst = await pgdb();
    await expect(
      copy(src, dst, {
        batch: 2,
        onProgress: killWhen((p) => p.table === order[2] && !p.done),
      }),
    ).rejects.toBe(killed);
    // a table the run never reached holds a row someone else wrote
    const lone = copyOrder().filter(
      (t) => t.parents.length === 0 && !order.slice(0, 3).includes(t.name),
    );
    const stranger = (lone.at(-1) as { name: string }).name;
    await fillAllTables(dst, 1, pgSchema, [stranger]);
    const loadedBefore = await count(dst, order[0] as string);
    expect(loadedBefore).toBeGreaterThan(0);
    await expect(copy(src, dst, { mode: 'restart' })).rejects.toMatchObject({ code: 'NOT_EMPTY' });
    expect(await count(dst, order[0] as string)).toBe(loadedBefore);
    expect(await count(dst, stranger)).toBe(1);
  }, 120_000);

  // Review R-dbtool B1 (also proved on SQLite in copy.test.ts): the app writes into a finished target from then on
  it('refuses a restart of a finished copy, and a run with other options, and keeps what the app wrote', async () => {
    const src = await filled(3);
    const dst = await pgdb();
    expect((await copy(src, dst)).report.ok).toBe(true);
    await dst.rawExec(
      sql`INSERT INTO tags (user_id, name) SELECT user_id, CAST(${'tag the app wrote'} AS text) FROM tags LIMIT 1`,
    );
    await dst.rawExec(sql`UPDATE tags SET description = ${'description the app wrote'}`);
    const before = await steps(dst);
    for (const opts of [
      { mode: 'restart' as const },
      { keepSessions: true },
      { keepSessions: true, mode: 'restart' as const },
    ]) {
      const err = await copy(src, dst, opts).catch((e: unknown) => e);
      expect(err).toMatchObject({
        code: 'NOT_EMPTY',
        message: expect.stringContaining('finished'),
      });
      expect(shown(err)).not.toMatch(/restart|the app wrote/i);
    }
    expect(await count(dst, 'tags')).toBe(4);
    const edited = await one<{ n: number }>(
      dst,
      sql`SELECT count(*) AS n FROM tags WHERE description = ${'description the app wrote'}`,
    );
    expect(Number(edited.n)).toBe(4);
    expect(await steps(dst)).toEqual(before);
    // an import is the same engine
    const d = await mkdtemp(join(tmpdir(), 'seshatlas-dbtool-'));
    dirs.push(d);
    await exportDump(src, join(d, 'dump'));
    await expect(importDump(join(d, 'dump'), dst, { mode: 'restart' })).rejects.toMatchObject({
      code: 'NOT_EMPTY',
    });
    expect(await count(dst, 'tags')).toBe(4);
  }, 120_000);

  it('restart refuses, and deletes nothing, when a table the run loaded holds other rows than it counted', async () => {
    for (const change of [
      sql`INSERT INTO tags (user_id, name) SELECT user_id, CAST(${'tag somebody wrote'} AS text) FROM tags LIMIT 1`,
      sql`DELETE FROM tags WHERE name = (SELECT min(name) FROM tags)`,
    ]) {
      const src = await filled(3);
      const dst = await pgdb();
      await expect(
        copy(src, dst, { onProgress: killWhen((p) => p.table === order.at(-1) && !p.done) }),
      ).rejects.toBe(killed);
      await dst.rawExec(change);
      const before = await steps(dst);
      const users = await count(dst, 'users');
      const err = await copy(src, dst, { mode: 'restart' }).catch((e: unknown) => e);
      expect(err).toMatchObject({ code: 'NOT_EMPTY', message: expect.stringContaining('tags') });
      expect(shown(err)).not.toContain('somebody wrote');
      expect(await count(dst, 'users')).toBe(users);
      expect(await steps(dst)).toEqual(before);
    }
  }, 120_000);

  it('refuses a target that holds rows and creates nothing in it, not even the progress table', async () => {
    const src = await filled(2);
    const dst = await pgdb();
    await fillAllTables(dst, 1, pgSchema);
    for (const mode of [undefined, 'restart', 'resume'] as const)
      await expect(copy(src, dst, mode ? { mode } : {})).rejects.toMatchObject({
        code: 'NOT_EMPTY',
      });
    expect(await hasTable(dst, PROGRESS_TABLE)).toBe(false);
    expect(await count(dst, 'users')).toBe(1);
  }, 120_000);

  it('refuses a source and a target at another schema, naming the column', async () => {
    const src = await filled(1);
    const dst = await pgdb();
    await dst.rawExec(sql`ALTER TABLE tags ADD COLUMN weight bigint`);
    await expect(copy(src, dst)).rejects.toMatchObject({
      code: 'SCHEMA',
      message: expect.stringContaining('tags.weight'),
    });
    expect(await hasTable(dst, PROGRESS_TABLE)).toBe(false);
    await expect(copy(dst, await lite())).rejects.toMatchObject({ code: 'SCHEMA' });
  }, 120_000);

  it('calls reindex once, after the rows are in and before the run is marked done, on a PostgreSQL target', async () => {
    const src = await filled(2);
    const dst = await pgdb();
    const seen: { readings: number; state: string | undefined; kind: string }[] = [];
    const r = await copy(src, dst, {
      reindex: async (target) => {
        seen.push({
          readings: await count(target, 'readings'),
          state: (await steps(target)).find((x) => x.table_name === '')?.state,
          kind: target.kind,
        });
      },
      sampleCheck: async (s, t) => (s === src && (await count(t, 'readings')) === 2 ? [] : ['no']),
    });
    expect(seen).toEqual([{ readings: 2, state: 'copying', kind: 'pg' }]);
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(r.report.checks.map((c) => c.name)).toContain('sampled round trips');
  }, 120_000);

  it('names the table and the columns of a unique violation on resume, and no value', async () => {
    const src = await filled(5);
    const dst = await pgdb();
    await expect(
      copy(src, dst, {
        batch: 2,
        onProgress: killWhen((p) => p.table === 'tags' && p.rows === 2 && !p.done),
      }),
    ).rejects.toBe(killed);
    // the progress row of tags is put back by one row, as a target restored from an older state could be
    const kept = await one<{ last_key: string }>(
      dst,
      sql`SELECT last_key FROM _seshatlas_migrate WHERE table_name = 'tags'`,
    );
    const first = await one<{ user_id: string; name: string }>(
      src,
      sql`SELECT user_id, name FROM tags ORDER BY user_id, name LIMIT 1`,
    );
    await dst.rawExec(
      sql`UPDATE _seshatlas_migrate SET last_key = ${JSON.stringify([first.user_id, first.name])}, rows_done = 1 WHERE table_name = 'tags'`,
    );
    const err = await copy(src, dst, { batch: 2, mode: 'resume' }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DbToolError);
    expect(err).toMatchObject({
      code: 'LOAD',
      message: 'loading tags failed after 1 rows: unique 23505 on tags (user_id, name)',
    });
    // not the key of the row that collided, not the key of any other row, not a word of any text
    const all = shown(err);
    for (const text of [first.user_id, first.name, '灯塔', 'tags.name', 'users.id'])
      expect(all, text).not.toContain(text);
    // the batch that failed left nothing behind, and putting the progress row right lets the copy finish
    expect(await count(dst, 'tags')).toBe(2);
    await dst.rawExec(
      sql`UPDATE _seshatlas_migrate SET last_key = ${kept.last_key}, rows_done = 2 WHERE table_name = 'tags'`,
    );
    const r = await copy(src, dst, { batch: 2, mode: 'resume' });
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(await count(dst, 'tags')).toBe(5);
  }, 120_000);

  it('stops on a text PostgreSQL cannot index, naming the table and no value, and a restart finishes once it is shorter', async () => {
    const src = await filled(3);
    // SQLite indexes a text of any size. A PostgreSQL btree entry holds about 2.7 KB after compression, and a chain of
    // hashes does not compress.
    let h = createHash('sha256').update('seed').digest();
    let big = '';
    while (big.length < 8000) {
      h = createHash('sha256').update(h).digest();
      big += h.toString('base64');
    }
    const user = (await one<{ id: string }>(src, sql`SELECT id FROM users ORDER BY id LIMIT 1`)).id;
    await src.rawExec(sql`INSERT INTO tags (user_id, name) VALUES (${user}, ${big})`);
    const dst = await pgdb();
    const err = await copy(src, dst, { batch: 2 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DbToolError);
    expect(err).toMatchObject({
      code: 'LOAD',
      message: expect.stringMatching(/^loading tags failed after \d+ rows: other 54000 on tags$/),
    });
    const all = shown(err);
    for (const text of [user, big.slice(0, 40)]) expect(all).not.toContain(text);
    // the batch that failed left nothing behind: the rows in tags are the rows its progress row counts
    const kept = await dst.rawRow<{ rows_done: number }>(
      sql`SELECT rows_done FROM _seshatlas_migrate WHERE table_name = 'tags'`,
    );
    expect(await count(dst, 'tags')).toBe(Number(kept?.rows_done ?? 0));
    await src.rawExec(sql`UPDATE tags SET name = ${'short'} WHERE name = ${big}`);
    const r = await copy(src, dst, { batch: 2, mode: 'restart' });
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(await count(dst, 'tags')).toBe(4);
  }, 120_000);

  it('a role that may only SELECT is a good source of a copy and of an export, and cannot write', async () => {
    const s = (await scratch.create()) as ScratchPg;
    await fillAllTables(s.db, 3, pgSchema);
    const ro = await scratch.role('ro');
    await s.db.rawExec(
      sql`GRANT SELECT ON ALL TABLES IN SCHEMA public TO ${sql.identifier(ro.user)}`,
    );
    const reader = await scratch.open(s.urlAs(ro));
    // the premise: the role is read-only, so the catalog views that hide constraints from it do hide them
    await expect(reader.rawExec(sql`DELETE FROM tombstones`)).rejects.toMatchObject({
      code: '42501',
    });
    const dst = await lite();
    const r = await copy(reader, dst, { keepSessions: true, batch: 2 });
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(r.report.tables).toHaveLength(41);
    expect(r.report.tables.every((t) => t.sourceRows === 3 && t.targetRows === 3)).toBe(true);
    const d = await mkdtemp(join(tmpdir(), 'seshatlas-dbtool-'));
    dirs.push(d);
    const m = await exportDump(reader, join(d, 'dump'), { keepSessions: true });
    expect(m.tables).toHaveLength(41);
    expect(m.tables.every((t) => t.rows === 3)).toBe(true);
    const checks = await preflight(reader, await lite());
    expect(
      checks.every((c) => c.ok),
      JSON.stringify(checks),
    ).toBe(true);
  }, 120_000);

  it('a database owned by a role that is not a superuser is a good target, and its sequences are read as that role', async () => {
    const app = await scratch.role('app');
    const s = (await scratch.create('builtin', true, app)) as ScratchPg;
    const me = await one<{ super: boolean }>(
      s.db,
      sql`SELECT rolsuper AS super FROM pg_roles WHERE rolname = current_user`,
    );
    expect(me.super).toBe(false);
    const src = await filled(4);
    const r = await copy(src, s.db, { keepSessions: true, batch: 3 });
    expect(r.report.ok, formatReport(r.report)).toBe(true);
    expect(r.report.checks.map((c) => [c.name, c.ok])).toContainEqual(['identity sequences', true]);
    const max = (await one<{ m: number }>(s.db, sql`SELECT max(seq) AS m FROM readings`)).m;
    const last = await one<{ v: number | null }>(
      s.db,
      sql`SELECT pg_sequence_last_value(pg_get_serial_sequence('readings', 'seq')::regclass) AS v`,
    );
    expect(last.v).toBe(max); // not NULL: the role may read its own sequence
  }, 120_000);

  it('lists every check without writing, with PostgreSQL as the target and as the source', async () => {
    const src = await filled(2);
    const empty = await pgdb();
    const checks = await preflight(readOnly(src), readOnly(empty));
    expect(checks.map((c) => [c.name, c.ok])).toEqual([
      ['source schema', true],
      ['source text order', true],
      ['target reachable', true],
      ['target schema', true],
      ['target text order', true],
      ['target empty', true],
      ['source data fitness', true],
    ]);
    expect(await hasTable(empty, PROGRESS_TABLE)).toBe(false);

    const full = await pgdb();
    await fillAllTables(full, 1, pgSchema);
    const used = await preflight(readOnly(src), readOnly(full));
    expect(used.filter((c) => !c.ok).map((c) => c.name)).toEqual(['target empty']);
    expect(used.find((c) => c.name === 'target empty')?.problems[0]).toMatch(
      /already holds rows in 41 tables/,
    );
    // PostgreSQL as the source
    const back = await preflight(readOnly(full), readOnly(await lite()));
    expect(
      back.every((c) => c.ok),
      JSON.stringify(back),
    ).toBe(true);
    expect(back).toHaveLength(7);
  }, 120_000);

  // text order of a PostgreSQL end (ADR-0145 decision 7)
  it('accepts the builtin locales and the libc C locale, which all sort by code point', async () => {
    for (const locale of ['builtin', 'builtin-c', 'builtin-fast', 'libc-c'] as const) {
      const s = await scratch.create(locale, false);
      expect(await localeProblem((s as { db: Db }).db), locale).toBeUndefined();
    }
  }, 120_000);

  it('refuses a database that sorts by the language, as the source, the target and an import, and writes nothing', async ({
    skip,
  }) => {
    const libc = await scratch.create('libc-en');
    if (!libc) return skip(); // the image has no en_US.utf8: nothing to refuse
    expect(await localeProblem(libc.db)).toMatch(/does not sort text in byte order/);
    const src = await filled(2);
    const d = await mkdtemp(join(tmpdir(), 'seshatlas-dbtool-'));
    dirs.push(d);
    const dir = join(d, 'dump');
    await exportDump(src, dir);

    await expect(copy(src, libc.db)).rejects.toMatchObject({
      code: 'LOCALE',
      message: expect.stringMatching(
        /^target: the PostgreSQL database does not sort text in byte order/,
      ),
    });
    await expect(copy(libc.db, await lite())).rejects.toMatchObject({
      code: 'LOCALE',
      message: expect.stringMatching(/^source: /),
    });
    await expect(exportDump(libc.db, join(d, 'other'))).rejects.toMatchObject({ code: 'LOCALE' });
    await expect(importDump(dir, libc.db)).rejects.toMatchObject({ code: 'LOCALE' });
    expect(await hasTable(libc.db, PROGRESS_TABLE)).toBe(false);
    expect(await count(libc.db, 'users')).toBe(0);
    const checks = await preflight(readOnly(src), readOnly(libc.db));
    expect(checks.filter((c) => !c.ok).map((c) => c.name)).toEqual(['target text order']);
  }, 120_000);

  it('refuses a database that is not UTF8, as the source and the target, and writes nothing', async () => {
    const ascii = (await scratch.create('ascii')) as ScratchPg;
    expect(await localeProblem(ascii.db)).toMatch(/is not UTF8 encoded/);
    const src = await filled(2);
    await expect(copy(src, ascii.db)).rejects.toMatchObject({
      code: 'LOCALE',
      message: expect.stringMatching(/^target: the PostgreSQL database is not UTF8 encoded/),
    });
    await expect(copy(ascii.db, await lite())).rejects.toMatchObject({
      code: 'LOCALE',
      message: expect.stringMatching(/^source: /),
    });
    const d = await mkdtemp(join(tmpdir(), 'seshatlas-dbtool-'));
    dirs.push(d);
    await exportDump(src, join(d, 'dump'));
    await expect(exportDump(ascii.db, join(d, 'other'))).rejects.toMatchObject({ code: 'LOCALE' });
    await expect(importDump(join(d, 'dump'), ascii.db)).rejects.toMatchObject({ code: 'LOCALE' });
    expect(await hasTable(ascii.db, PROGRESS_TABLE)).toBe(false);
    expect(await count(ascii.db, 'users')).toBe(0);
    const checks = await preflight(readOnly(src), readOnly(ascii.db));
    expect(checks.filter((c) => !c.ok).map((c) => c.name)).toEqual(['target text order']);
    // negative control: the same database with UTF8 passes
    expect(
      await localeProblem((await scratch.create('builtin-c', false))?.db as Db),
    ).toBeUndefined();
  }, 120_000);

  it('would catch the wrong order anyway: every read checks that keys rise in byte order', async ({
    skip,
  }) => {
    const libc = await scratch.create('libc-en');
    if (!libc) return skip();
    const good = await pgdb();
    const names = ['b', 'B', 'a', '_', 'Z'];
    const byBytes = [...names].sort((x, y) => Buffer.compare(Buffer.from(x), Buffer.from(y)));
    for (const db of [libc.db, good]) {
      await fillAllTables(db, 1, pgSchema, ['users']);
      const user = (await one<{ id: string }>(db, sql`SELECT id FROM users`)).id;
      for (const n of names)
        await db.rawExec(sql`INSERT INTO tags (user_id, name) VALUES (${user}, ${n})`);
    }
    const inOrder = async (db: Db) =>
      (await db.rawRows<{ name: string }>(sql`SELECT name FROM tags ORDER BY name`)).map(
        (r) => r.name,
      );
    expect(await inOrder(good)).toEqual(byBytes); // control: the builtin locale gives the bytes
    expect(await inOrder(libc.db)).not.toEqual(byBytes); // the premise: the language's order differs
    const drain = async (db: Db) => {
      for await (const _ of dbBatches(db, tableSpec('tags'), { size: 10 })) void _;
    };
    await expect(drain(good)).resolves.toBeUndefined();
    await expect(drain(libc.db)).rejects.toMatchObject({
      code: 'KEY_ORDER',
      message: expect.stringMatching(/^tags: row \d does not come after the row before it/),
    });
  }, 120_000);
});
