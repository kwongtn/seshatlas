// The rewrite after a purge on PostgreSQL 19 (ADR-0157, db/purge-rewrite.ts). Every scenario runs on a scratch database of its own.
// What is proved here: a rewrite gives every file of a touched table (heap, TOAST, indexes) a new name, and none of an untouched one; an
// older snapshot holds the rewrite back (nothing is rewritten, `done` is false, the retry succeeds when the snapshot ends); a lock held by
// another session ends the wait and leaves what was not reached owed; no line it logs carries a table or a value. The last part reads the
// bytes of the data directory and needs a container (SESHATLAS_TEST_PURGE_CONTAINER): see its comment.
import { execFile } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { sql } from 'drizzle-orm';
import pg from 'pg'; // the sessions that hold snapshots and locks: they must be outside the facade, and outside its gate
import { afterEach, beforeEach, describe, expect, inject, it, vi } from 'vitest';
import { openScratch, type PgRun, type Scratch } from '../test/pg-scratch.js';
import { backend } from './backend.js';
import type { Db } from './exec.js';
import { openPgDb } from './pg.js';
import {
  forgetRewrites,
  LOCK_TIMEOUT_MS,
  RETRY_DONE,
  RETRY_GAVE_UP,
  RETRY_MS,
  REWRITE_HELD,
  reasonOf,
  retryHelps,
  rewriteAfterPurge,
  rewriteSettled,
} from './purge-rewrite.js';
import { NOT_REWRITTEN, PURGE_TABLE_NAMES, PURGE_TABLES, type PurgeTable } from './purge-tables.js';
import { openSqliteDb } from './sqlite.js';

const run = backend === 'pg' ? inject('pgRun') : undefined;
const container = process.env.SESHATLAS_TEST_PURGE_CONTAINER;

describe('what the rewrite says and refuses', () => {
  it('logs fixed lines: no table, no value', () => {
    const lines = [...Object.values(REWRITE_HELD), RETRY_DONE, RETRY_GAVE_UP];
    for (const name of [...PURGE_TABLE_NAMES, ...Object.keys(NOT_REWRITTEN)])
      for (const line of lines)
        expect(line, `a line names the table ${name}`).not.toMatch(
          new RegExp(`(^|[^a-z_])${name}([^a-z_]|$)`),
        );
  });

  it('keeps the words that scripts/docker-pg-smoke.mjs finds the lines by, and does not claim more than is true for a purge whose own tables were rewritten', () => {
    for (const [reason, line] of Object.entries(REWRITE_HELD)) {
      expect(line, reason).toContain('is still in the files of');
      if (reason !== 'snapshot')
        expect(line, `${reason}: an older debt may be the one`).toContain('at least one table');
    }
  });

  it('names the reason by the SQLSTATE alone, and starts retries only where waiting can end differently', () => {
    expect(
      ['55P03', '42501', '57014', '53100', '42P01', '08006', '', undefined].map(reasonOf),
    ).toEqual(['lock', 'privilege', 'timeout', 'disk', 'error', 'error', 'error', 'error']);
    expect(
      (['snapshot', 'lock', 'privilege', 'timeout', 'disk', 'error'] as const).filter(retryHelps),
    ).toEqual(['snapshot', 'lock', 'error']);
  });

  it('says what to change for a time limit and a full disk: the setting, the space, and what a full log volume does', () => {
    expect(REWRITE_HELD.timeout).toContain('statement_timeout');
    expect(REWRITE_HELD.disk).toMatch(/disk space/);
    expect(REWRITE_HELD.disk).toMatch(/write-ahead log/);
    for (const reason of ['privilege', 'timeout', 'disk'] as const)
      expect(REWRITE_HELD[reason], 'it points to the docs').toContain('docs/POSTGRES.md');
  });

  it('keeps the schedule of SQLite checkpoint and a lock wait that does not stop a whole server for long', () => {
    expect(RETRY_MS).toEqual([1000, 3000, 10_000]);
    expect(LOCK_TIMEOUT_MS).toBeLessThanOrEqual(5000);
  });

  it('refuses a table that no purge list has, and a lock wait that is no number of milliseconds', async () => {
    const nobody = undefined as unknown as Db;
    await expect(rewriteAfterPurge(nobody, ['no_such' as PurgeTable])).rejects.toThrow(TypeError);
    await expect(rewriteAfterPurge(nobody, ['tags'], { lockTimeoutMs: 0 })).rejects.toThrow(
      TypeError,
    );
    await expect(rewriteAfterPurge(nobody, ['tags'], { lockTimeoutMs: 1.5 })).rejects.toThrow(
      TypeError,
    );
  });
});

describe.skipIf(backend === 'pg')('on SQLite', () => {
  it('has nothing to rewrite: the checkpoint is its rewrite', async () => {
    const db = await openSqliteDb(':memory:');
    try {
      expect(await rewriteAfterPurge(db, ['tags', 'readings'])).toEqual({ done: true });
    } finally {
      await db.close();
    }
  });
});

const at = '2026-12-10T00:00:00Z';
/** The same database with libpq `options` (`-c name=value`) that every connection of a pool starts with. */
const withOptions = (url: string, options: string) => {
  const u = new URL(url);
  u.searchParams.set('options', options);
  return u.toString();
};
const spy = () => ({ info: vi.fn<(m: string) => void>(), warn: vi.fn<(m: string) => void>() });

describe.skipIf(!run)('on PostgreSQL 19', () => {
  let scratch: Scratch;
  let db: Db;
  const sessions: pg.Client[] = [];

  beforeEach(async () => {
    scratch = await openScratch(run as PgRun);
    db = scratch.db;
    await db.rawExec(
      sql`INSERT INTO users (id, created_at, updated_at) VALUES ('u1', ${at}, ${at})`,
    );
  });
  afterEach(async () => {
    forgetRewrites(db);
    for (const s of sessions.splice(0)) await s.end().catch(() => undefined);
    await db.close();
    await scratch.drop();
  });

  /** A session outside the facade, on a scratch database (default: this test's). The server may end it (a dropped database): that is no failure. */
  async function session(url = scratch.url): Promise<pg.Client> {
    const c = new pg.Client({ connectionString: url });
    c.on('error', () => undefined);
    await c.connect();
    sessions.push(c);
    return c;
  }
  /**
   * An export that began before the purge: a snapshot taken now and kept. Reading a table also holds a lock on it until the end, which
   * blocks its rewrite for as long (`from` is what it reads; `1` reads no table).
   */
  async function reader(from = 'tags', url = scratch.url): Promise<pg.Client> {
    const c = await session(url);
    await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    await c.query(from === '1' ? 'SELECT 1' : `SELECT count(*) FROM ${from}`);
    return c;
  }
  const tag = (name: string, description = 'a description') =>
    db.rawExec(
      sql`INSERT INTO tags (user_id, name, description) VALUES ('u1', ${name}, ${description})`,
    );
  /** The files of each table: its heap, its TOAST table and its indexes, as file numbers. A rewrite gives every one of them a new number. */
  async function files(...names: string[]): Promise<Record<string, string[]>> {
    const rows = await db.rawRows<{ name: string; files: string[] }>(sql`
      SELECT c.relname AS name,
             array_remove(ARRAY[pg_relation_filenode(c.oid)::text, pg_relation_filenode(c.reltoastrelid)::text]
               || ARRAY(SELECT pg_relation_filenode(i.indexrelid)::text FROM pg_index i WHERE i.indrelid = c.oid ORDER BY i.indexrelid), NULL) AS files
        FROM pg_class c
       WHERE c.relnamespace = 'public'::regnamespace
         AND c.relname IN (${sql.join(
           names.map((n) => sql`${n}`),
           sql`, `,
         )})`);
    return Object.fromEntries(rows.map((r) => [r.name, r.files]));
  }
  function allNew(before: string[] | undefined, after: string[] | undefined): void {
    expect(before?.length, 'the table has files').toBeGreaterThanOrEqual(2);
    expect(after).toHaveLength(before?.length ?? -1);
    for (const [i, file] of (before ?? []).entries())
      expect(after?.[i], `file ${i} (heap, TOAST, indexes) was not rewritten`).not.toBe(file);
  }
  /** The line pointers in use on the pages of a table's heap: the live rows and the dead ones that no one has removed yet. */
  async function items(table: string): Promise<number> {
    const row = await db.rawRow<{ n: number }>(sql`
      SELECT count(*)::int AS n
        FROM generate_series(0, pg_relation_size(${table}::regclass) / 8192 - 1) AS p,
             LATERAL heap_page_items(get_raw_page(${table}, p::int)) AS i
       WHERE i.lp_flags = 1`);
    return row?.n ?? -1;
  }

  it('rewrites the tables it is given, every file of them, and nothing else', async () => {
    await db.rawExec(sql`CREATE EXTENSION IF NOT EXISTS pageinspect`);
    for (const name of ['a', 'b', 'c']) await tag(name);
    await db.rawExec(sql`DELETE FROM tags WHERE name <> 'c'`); // the purge, committed
    const before = await files('tags', 'users', 'readings');
    expect(await items('tags'), 'the deleted rows are still in the file').toBe(3);

    expect(await rewriteAfterPurge(db, ['tags'])).toEqual({ done: true });

    const after = await files('tags', 'users', 'readings');
    allNew(before.tags, after.tags);
    expect(after.users).toEqual(before.users);
    expect(after.readings).toEqual(before.readings);
    expect(await items('tags'), 'only the live row is in the new file').toBe(1);
    expect(await db.rawRow(sql`SELECT name FROM tags`)).toEqual({ name: 'c' });
  });

  it('does not rewrite while a snapshot older than the purge is open, and does when it has ended', async () => {
    await tag('a');
    await tag('b');
    const old = await reader('1'); // a snapshot that reads no table: only the horizon can tell
    await db.rawExec(sql`DELETE FROM tags WHERE name = 'a'`);
    const before = await files('tags');

    const held = await rewriteAfterPurge(db, ['tags'], { retryMs: [] });
    expect(held).toEqual({ done: false, reason: 'snapshot' });
    expect(
      await files('tags'),
      'nothing was rewritten: it would only have copied the dead row',
    ).toEqual(before);

    await old.query('COMMIT');
    expect(await rewriteAfterPurge(db, [])).toEqual({ done: true });
    allNew(before.tags, (await files('tags')).tags);
  });

  it('is not held back by a snapshot that began after the purge, or by one in another database', async () => {
    await tag('a');
    await db.rawExec(sql`DELETE FROM tags`);
    const elsewhere = await openScratch(run as PgRun);
    try {
      await reader('tags', elsewhere.url); // older than the purge, but another database: its rows are not these
      await reader('1'); // newer than the purge, and it reads nothing of this table
      expect(await rewriteAfterPurge(db, ['tags'], { retryMs: [] })).toEqual({ done: true });
    } finally {
      for (const s of sessions.splice(0)) await s.end().catch(() => undefined);
      await elsewhere.db.close();
      await elsewhere.drop();
    }
  });

  // A prepared transaction that is left behind stops a scratch database from being dropped: the test is for a container of its own, and
  // rolls the transaction back in `finally`. It needs `max_prepared_transactions` above 0 (the default is 0 and the shared container has the default).
  it.skipIf(!container)(
    'is held back by a prepared transaction, which holds the horizon with no session at all, and rewrites once it is committed (review R6, N1)',
    async (ctx) => {
      const max = await db.rawRow<{ n: number }>(
        sql`SELECT current_setting('max_prepared_transactions')::int AS n`,
      );
      if (!max || max.n < 1) return ctx.skip('max_prepared_transactions is 0 on this server');
      const gid = 'm11h5c_prepared';
      await tag('a');
      await tag('b');
      const c = await session();
      await c.query('BEGIN');
      await c.query(
        `INSERT INTO users (id, created_at, updated_at) VALUES ('u2', '${at}', '${at}')`,
      ); // a write: it has an xid, older than the purge
      await c.query(`PREPARE TRANSACTION '${gid}'`); // no session holds it now: only `pg_prepared_xacts` can tell
      try {
        await db.rawExec(sql`DELETE FROM tags WHERE name = 'a'`);
        const before = await files('tags');

        expect(await rewriteAfterPurge(db, ['tags'], { retryMs: [] })).toEqual({
          done: false,
          reason: 'snapshot',
        });
        expect(await files('tags'), 'nothing was rewritten').toEqual(before);

        await c.query(`COMMIT PREPARED '${gid}'`);
        expect(await rewriteAfterPurge(db, [], { retryMs: [] })).toEqual({ done: true });
        allNew(before.tags, (await files('tags')).tags);
      } finally {
        await c.query(`ROLLBACK PREPARED '${gid}'`).catch(() => undefined); // already committed: the error is the answer
      }
    },
  );

  it('is held back by a process with no user name that holds an older snapshot: an autovacuum worker that runs an ANALYZE is one (review R5, B1)', async () => {
    // `pg_stat_activity` as it shows such a worker (no user name, a horizon from before the purge), put in front of the catalog's by the
    // search path of a pool of its own: the module's query is the one that runs, only the rows it reads differ. The real worker is the next test.
    await db.rawExec(sql`CREATE SCHEMA shadow`);
    await db.rawExec(sql`CREATE VIEW shadow.pg_stat_activity AS
      SELECT pid, datname, usename, backend_xmin, backend_xid FROM pg_catalog.pg_stat_activity
      UNION ALL SELECT -1, current_database()::name, NULL::name, '3'::xid, NULL::xid`);
    const shadowed = await openPgDb({
      connectionString: withOptions(scratch.url, '-c search_path=shadow,pg_catalog,public'),
      max: 1,
    });
    try {
      await tag('a');
      await tag('b');
      await db.rawExec(sql`DELETE FROM tags WHERE name = 'a'`);
      const before = await files('tags');

      expect(await rewriteAfterPurge(shadowed, ['tags'], { retryMs: [] })).toEqual({
        done: false,
        reason: 'snapshot',
      });
      expect(await files('tags'), 'nothing was rewritten').toEqual(before);

      await db.rawExec(sql`DROP SCHEMA shadow CASCADE`); // the process is gone
      expect(await rewriteAfterPurge(shadowed, [], { retryMs: [] })).toEqual({ done: true });
      allNew(before.tags, (await files('tags')).tags);
    } finally {
      forgetRewrites(shadowed);
      await shadowed.close();
    }
  });

  // The real thing needs a server whose autovacuum wakes every second or two (`-c autovacuum_naptime=1`; the default is a minute), and nothing
  // else running in it: a container of its own (docs/handoffs/m11-notes/t4-H5.md, "after review R5"). Anywhere else it skips.
  it('is held back by a running autovacuum ANALYZE, whose snapshot would make a rewrite copy the deleted rows (review R5, B1)', async (ctx) => {
    const naptime = (
      await db.rawRow<{ s: number }>(
        sql`SELECT setting::int AS s FROM pg_settings WHERE name = 'autovacuum_naptime'`,
      )
    )?.s;
    if (naptime === undefined || naptime > 2)
      return ctx.skip(`autovacuum_naptime is ${naptime} s here, a test needs 2 s or less`);
    await db.rawExec(sql`CREATE EXTENSION IF NOT EXISTS pageinspect`);
    // `big` keeps a worker analysing for about a minute (a page costs 100 ms) and is never vacuumed, so the only worker is an ANALYZE
    await db.rawExec(sql`CREATE TABLE big (id int, pad text) WITH (
      autovacuum_analyze_threshold = 1, autovacuum_analyze_scale_factor = 0,
      autovacuum_vacuum_cost_delay = 100, autovacuum_vacuum_cost_limit = 1,
      autovacuum_vacuum_threshold = 2147483647, autovacuum_vacuum_scale_factor = 0, autovacuum_vacuum_insert_threshold = -1)`);
    await db.rawExec(
      sql`INSERT INTO big SELECT g, repeat('x', 100) FROM generate_series(1, 50000) g`,
    );
    const workers = () =>
      db.rawRows<{ pid: number }>(sql`
        SELECT pid FROM pg_stat_activity
         WHERE datname = current_database() AND query LIKE 'autovacuum: ANALYZE%' AND backend_xmin IS NOT NULL`);
    try {
      for (let i = 0; !(await workers()).length; i++) {
        if (i > 300) throw new Error('no autovacuum worker analysed the table in 30 s');
        await sleep(100);
      }
      await tag('a');
      await tag('b');
      await db.rawExec(sql`DELETE FROM tags WHERE name = 'a'`); // the purge, committed after the worker took its snapshot
      const before = await files('tags');

      expect(await rewriteAfterPurge(db, ['tags'], { retryMs: [] })).toEqual({
        done: false,
        reason: 'snapshot',
      });
      expect(await files('tags'), 'nothing was rewritten').toEqual(before);
      // the premise: a rewrite now does copy the deleted row (2 line pointers: it and the live one), and the check would have said `done`
      await db.tx((tx) => tx.rawExec(sql`REPACK tags`));
      expect(await items('tags')).toBe(2);
    } finally {
      await db.rawExec(sql`ALTER TABLE big SET (autovacuum_enabled = false)`);
      for (let i = 0; i < 300; i++) {
        const gone = await db.rawRows<{ pid: number }>(sql`
          SELECT pid, pg_cancel_backend(pid) FROM pg_stat_activity
           WHERE datname = current_database() AND backend_type = 'autovacuum worker'`);
        if (!gone.length) break;
        await sleep(100);
      }
    }
    expect(await rewriteAfterPurge(db, [], { retryMs: [] }), 'the worker is gone').toEqual({
      done: true,
    });
    expect(await items('tags'), 'only the live row is in the new file').toBe(1);
  });

  it('tries again by itself when the snapshot ends, and says so once', async () => {
    await tag('a');
    const old = await reader('1'); // a snapshot that reads no table: only the horizon can tell
    await db.rawExec(sql`DELETE FROM tags`);
    const before = await files('tags');
    const log = spy();

    expect(await rewriteAfterPurge(db, ['tags'], { retryMs: [40, 80, 160], log })).toMatchObject({
      done: false,
      reason: 'snapshot',
    });
    await old.query('COMMIT');
    await rewriteSettled(db);

    expect(log.info.mock.calls).toEqual([[RETRY_DONE]]);
    expect(log.warn).not.toHaveBeenCalled();
    allNew(before.tags, (await files('tags')).tags);
  });

  it('gives up after its schedule, remembers what it owes, and finishes with the next call', async () => {
    await tag('a');
    const old = await reader('1'); // a snapshot that reads no table: only the horizon can tell
    await db.rawExec(sql`DELETE FROM tags`);
    const before = await files('tags');
    const log = spy();

    expect((await rewriteAfterPurge(db, ['tags'], { retryMs: [20, 20], log })).done).toBe(false);
    await rewriteSettled(db);
    expect(log.warn.mock.calls).toEqual([[RETRY_GAVE_UP]]);
    expect(log.info).not.toHaveBeenCalled();
    expect(await files('tags')).toEqual(before);

    await old.query('COMMIT');
    expect(await rewriteAfterPurge(db, [])).toEqual({ done: true });
    allNew(before.tags, (await files('tags')).tags);
  });

  it('ends its retries with the database: a timer that finds it closed throws nothing and logs nothing', async () => {
    await tag('a');
    const old = await reader('1');
    await db.rawExec(sql`DELETE FROM tags`);
    const log = spy();
    expect((await rewriteAfterPurge(db, ['tags'], { retryMs: [30, 30], log })).done).toBe(false);
    await db.close();
    await rewriteSettled(db); // resolves at the chain's next wake-up
    expect(log.info).not.toHaveBeenCalled();
    expect(log.warn).not.toHaveBeenCalled();
    await old.query('COMMIT');
  });

  it('gives up the wait for a lock, stops at that table, and rewrites the rest later', async () => {
    await tag('a');
    const before = await files('tags', 'users');
    const holder = await session();
    await holder.query('BEGIN');
    await holder.query('LOCK TABLE users IN ACCESS SHARE MODE'); // a query of another process: no snapshot, only a lock

    const started = Date.now();
    const result = await rewriteAfterPurge(db, ['users', 'tags'], {
      lockTimeoutMs: 150,
      retryMs: [],
    });
    expect(result).toEqual({ done: false, reason: 'lock', code: '55P03' });
    expect(Date.now() - started, 'it waited for the lock, once').toBeGreaterThanOrEqual(120);
    expect(Date.now() - started).toBeLessThan(LOCK_TIMEOUT_MS);
    const during = await files('tags', 'users');
    allNew(before.tags, during.tags); // tags comes before users in the lists: it was rewritten
    expect(during.users, 'users was not').toEqual(before.users);

    await holder.query('ROLLBACK');
    expect(await rewriteAfterPurge(db, [])).toEqual({ done: true });
    const after = await files('tags', 'users');
    allNew(before.users, after.users);
    expect(after.tags, 'what was rewritten is not rewritten again').toEqual(during.tags);
  });

  it('reports a failed statement by its code only, and keeps what it owes', async () => {
    await db.rawExec(sql`ALTER TABLE tags RENAME TO tags_moved`);
    const log = spy();
    const result = await rewriteAfterPurge(db, ['tags'], { retryMs: [10], log });
    expect(result).toEqual({ done: false, reason: 'error', code: '42P01' });
    await rewriteSettled(db);
    expect(log.warn.mock.calls).toEqual([[RETRY_GAVE_UP]]);
    await db.rawExec(sql`ALTER TABLE tags_moved RENAME TO tags`);
    expect(await rewriteAfterPurge(db, [])).toEqual({ done: true });
  });

  it('a time limit of the database (57014) ends the rewrite with a reason of its own: no retries, nothing rewritten, the table stays owed', async () => {
    await tag('a');
    await db.rawExec(sql`DELETE FROM tags`);
    const before = await files('tags');
    // the operator's `statement_timeout`, set the way a role-level setting reaches every connection of a pool (a role would be one more thing
    // to drop): the rewrite waits for a lock that is held, and the limit ends the wait long before the lock timeout would
    const limited = await openPgDb({
      connectionString: withOptions(scratch.url, '-c statement_timeout=300'),
      max: 1,
    });
    const holder = await session();
    await holder.query('BEGIN');
    await holder.query('LOCK TABLE tags IN ACCESS SHARE MODE'); // no snapshot: only the statement of the rewrite waits for it
    const log = spy();
    try {
      const started = Date.now();
      expect(await rewriteAfterPurge(limited, ['tags'], { retryMs: [20, 20, 20], log })).toEqual({
        done: false,
        reason: 'timeout',
        code: '57014',
      });
      expect(Date.now() - started, 'the time limit ended it, not the lock timeout').toBeLessThan(
        LOCK_TIMEOUT_MS,
      );
      await rewriteSettled(limited); // no retries were started: it resolves at once
      expect(log.warn).not.toHaveBeenCalled(); // the first result is the caller's to log
      expect(log.info).not.toHaveBeenCalled();
      expect(await files('tags')).toEqual(before);

      await holder.query('ROLLBACK');
      expect(await rewriteAfterPurge(limited, [], { retryMs: [] }), 'still owed').toEqual({
        done: true,
      });
      allNew(before.tags, (await files('tags')).tags);
    } finally {
      forgetRewrites(limited);
      await limited.close();
    }
  });

  it('a retry that meets a time limit ends the chain with the warning of that reason, not with "gave up"', async () => {
    await tag('a');
    const old = await reader('1'); // the first attempt is held back by it, so a chain starts
    await db.rawExec(sql`DELETE FROM tags`);
    const before = await files('tags');
    const limited = await openPgDb({
      connectionString: withOptions(scratch.url, '-c statement_timeout=300'),
      max: 1,
    });
    const holder = await session();
    await holder.query('BEGIN');
    await holder.query('LOCK TABLE tags IN ACCESS SHARE MODE');
    const log = spy();
    try {
      expect(
        await rewriteAfterPurge(limited, ['tags'], { retryMs: [300, 300, 300], log }),
      ).toMatchObject({ done: false, reason: 'snapshot' });
      await old.query('COMMIT'); // the snapshot ends; the lock is still held, so the next attempt waits for it and the limit stops it
      await rewriteSettled(limited);
      expect(log.warn.mock.calls, 'one line, the reason of the failure').toEqual([
        [REWRITE_HELD.timeout],
      ]);
      expect(log.info).not.toHaveBeenCalled();
      expect(await files('tags')).toEqual(before);

      await holder.query('ROLLBACK');
      expect(await rewriteAfterPurge(limited, [], { retryMs: [] })).toEqual({ done: true });
    } finally {
      forgetRewrites(limited);
      await limited.close();
    }
  });

  /** A pool whose connections all start with `statement_timeout=300`: the operator's time limit, shorter than the rewrite of the table that is locked. */
  async function limitedDb(): Promise<Db> {
    return openPgDb({
      connectionString: withOptions(scratch.url, '-c statement_timeout=300'),
      max: 1,
    });
  }

  it('a table that a time limit stops stays owed and the attempt goes on: this purge rewrites its own tables, the next one of another kind too (review R6, S1)', async () => {
    const limited = await limitedDb();
    const holder = await session();
    await holder.query('BEGIN');
    await holder.query('LOCK TABLE readings_search IN ACCESS SHARE MODE'); // the rewrite of it waits, and the limit ends the wait
    const others = PURGE_TABLES.reading.filter((t) => t !== 'readings_search');
    const names = [...PURGE_TABLES.reading, ...PURGE_TABLES.case];
    const before = await files(...names);
    try {
      // a reading purge: the first table of every list is the one that is stuck, and the others were behind it
      expect(await rewriteAfterPurge(limited, PURGE_TABLES.reading, { retryMs: [] })).toEqual({
        done: false,
        reason: 'timeout',
        code: '57014',
      });
      const mid = await files(...names);
      for (const t of others) allNew(before[t], mid[t]);
      expect(mid.readings_search, 'the stuck table was not rewritten').toEqual(
        before.readings_search,
      );

      // a case purge, while readings_search is still owed: its own two tables are rewritten, the debt is not, and the wait is one limit
      const started = Date.now();
      expect(await rewriteAfterPurge(limited, PURGE_TABLES.case, { retryMs: [] })).toEqual({
        done: false,
        reason: 'timeout',
        code: '57014',
      });
      const waited = Date.now() - started;
      expect(waited, 'the debt was tried, once, and the limit ended it').toBeGreaterThanOrEqual(
        250,
      );
      expect(waited, 'it did not wait once per owed table').toBeLessThan(LOCK_TIMEOUT_MS);
      const after = await files(...names);
      for (const t of PURGE_TABLES.case) allNew(mid[t], after[t]);
      expect(after.readings_search, 'still owed').toEqual(before.readings_search);
      for (const t of others) expect(after[t], 'rewritten once').toEqual(mid[t]);

      await holder.query('ROLLBACK');
      expect(await rewriteAfterPurge(limited, [], { retryMs: [] })).toEqual({ done: true });
      allNew(before.readings_search, (await files('readings_search')).readings_search);
    } finally {
      forgetRewrites(limited);
      await limited.close();
    }
  });

  it('the tables of the newest call come before an older debt: a lock held on the debt does not keep them from being rewritten (review R6, S1)', async () => {
    const holder = await session();
    await holder.query('BEGIN');
    await holder.query('LOCK TABLE readings_search IN ACCESS SHARE MODE');
    const names = ['readings_search', ...PURGE_TABLES.case];
    const before = await files(...names);
    const options = { lockTimeoutMs: 100, retryMs: [] } as const;
    expect(await rewriteAfterPurge(db, ['readings_search'], options)).toEqual({
      done: false,
      reason: 'lock',
      code: '55P03',
    });
    expect(await rewriteAfterPurge(db, PURGE_TABLES.case, options)).toEqual({
      done: false,
      reason: 'lock',
      code: '55P03',
    });
    const during = await files(...names);
    for (const t of PURGE_TABLES.case) allNew(before[t], during[t]);
    expect(during.readings_search).toEqual(before.readings_search);

    await holder.query('ROLLBACK');
    expect(await rewriteAfterPurge(db, [], options)).toEqual({ done: true });
    allNew(before.readings_search, (await files('readings_search')).readings_search);
  });

  it('a failure that waiting can end, after a table that a time limit stopped, answers with the limit and starts no retries: each would pay the limit again (review R6, S1)', async () => {
    await db.rawExec(sql`ALTER TABLE tags RENAME TO tags_moved`); // tags comes after readings_search in the lists, and fails with 42P01
    const limited = await limitedDb();
    const holder = await session();
    await holder.query('BEGIN');
    await holder.query('LOCK TABLE readings_search IN ACCESS SHARE MODE');
    const log = spy();
    try {
      expect(
        await rewriteAfterPurge(limited, ['readings_search', 'tags'], {
          retryMs: [20, 20, 20],
          log,
        }),
      ).toEqual({ done: false, reason: 'timeout', code: '57014' });
      await rewriteSettled(limited); // a chain would still be running here: it would meet the limit again and warn
      expect(log.warn).not.toHaveBeenCalled();
      expect(log.info).not.toHaveBeenCalled();

      await db.rawExec(sql`ALTER TABLE tags_moved RENAME TO tags`);
      await holder.query('ROLLBACK');
      expect(await rewriteAfterPurge(limited, [], { retryMs: [] }), 'both stayed owed').toEqual({
        done: true,
      });
    } finally {
      forgetRewrites(limited);
      await limited.close();
    }
  });

  it('serialises two calls at once', async () => {
    await tag('a');
    const [one, two] = await Promise.all([
      rewriteAfterPurge(db, ['tags']),
      rewriteAfterPurge(db, ['users', 'tags']),
    ]);
    expect([one.done, two.done]).toEqual([true, true]);
  });

  it('refuses inside a transaction: a purge that has not committed has nothing to rewrite', async () => {
    const before = await files('tags');
    await db.tx(async () => {
      await expect(rewriteAfterPurge(db, ['tags'])).rejects.toMatchObject({ code: 'IN_TX' });
    });
    expect(await files('tags')).toEqual(before);
  });
});

// The bytes. `SESHATLAS_TEST_PURGE_CONTAINER=<container>` names the container that runs the PostgreSQL server of SESHATLAS_TEST_DATABASE_URL
// (a container of your own: the test reads its data directory with `docker exec`, and takes a CHECKPOINT of the server). It seeds rows
// with a marker, forces them to disk, deletes them with an older snapshot open, rewrites, ends the snapshot, rewrites again, and after each
// step looks for the marker in every file of the database directory (the files of `base/<oid>`: heap, TOAST, indexes and the catalogs).
// The WAL (`pg_wal`) is looked at and reported, not asserted: it keeps a copy, as ADR-0157 says.
const sh = promisify(execFile);
describe.skipIf(!run || !container)('the bytes of the data directory', () => {
  let scratch: Scratch;
  let db: Db;
  let dir: string;
  let oid: string;
  const sessions: pg.Client[] = [];

  const inContainer = async (script: string, ...args: string[]) =>
    (
      await sh('docker', ['exec', container as string, 'sh', '-c', script, '_', ...args], {
        maxBuffer: 64 * 1024 * 1024,
      })
    ).stdout;

  beforeEach(async () => {
    scratch = await openScratch(run as PgRun);
    db = scratch.db;
    dir =
      (await db.rawRow<{ data_directory: string }>(sql`SHOW data_directory`))?.data_directory ?? '';
    oid = String(
      (
        await db.rawRow<{ oid: number }>(
          sql`SELECT oid::int AS oid FROM pg_database WHERE datname = current_database()`,
        )
      )?.oid,
    );
    // the container must be the server: the database directory is there
    await inContainer('test -d "$1/base/$2"', dir, oid);
    await db.rawExec(
      sql`INSERT INTO users (id, created_at, updated_at) VALUES ('u1', ${at}, ${at})`,
    );
  });
  afterEach(async () => {
    forgetRewrites(db);
    for (const s of sessions.splice(0)) await s.end().catch(() => undefined);
    await db.close();
    await scratch.drop();
  });

  /** The marker of the scenario that ran last, for the steps a test takes after it. */
  let lastMarker = '';
  const holdingNow = () => holding(lastMarker);
  /** The relations whose files in the database directory hold `marker`. */
  async function holding(marker: string): Promise<string[]> {
    lastMarker = marker;
    const out = await inContainer(
      'cd "$1/base/$2" && grep -rlaF -- "$3" . ; true',
      dir,
      oid,
      marker,
    );
    const nodes = [
      ...new Set(
        out
          .split('\n')
          .map((f) => /^\.\/(\d+)/.exec(f)?.[1])
          .filter((n): n is string => !!n),
      ),
    ];
    if (!nodes.length) return [];
    const rows = await db.rawRows<{ name: string; node: string }>(sql`
      SELECT relname AS name, pg_relation_filenode(oid)::text AS node FROM pg_class
       WHERE pg_relation_filenode(oid)::text IN (${sql.join(
         nodes.map((n) => sql`${n}`),
         sql`, `,
       )})`);
    const named = new Map(rows.map((r) => [r.node, r.name]));
    return nodes.map((n) => named.get(n) ?? `(file ${n}, no relation of this database)`).sort();
  }
  const note = (step: string, found: string[], wal: string) =>
    console.info(
      `[purge-bytes] ${step}: ${found.length ? found.join(', ') : '(no file)'}; pg_wal segments holding it: ${wal.trim()}`,
    );

  type Statistics = 'never analysed' | 'analysed' | 'switched off';
  /**
   * A purge of three rows (one with a value out of line in the TOAST table) with an older snapshot open: the bytes after the delete, after
   * a rewrite that is held back, and after the rewrite that is not. `statistics` is what the planner statistics of the table were: never
   * made, made by an ANALYZE (what autovacuum does after about 50 changes), or switched off for the two text columns (STATISTICS 0).
   * Returns the relations that still hold the marker at the end.
   */
  async function purgeWithAnOlderSnapshot(statistics: Statistics): Promise<string[]> {
    const marker = `m11h5-${Date.now().toString(36)}${statistics.charAt(0)}`;
    const label = statistics;
    const walCount = (m: string) => inContainer('grep -rlaF -- "$2" "$1/pg_wal" | wc -l', dir, m);
    await db.rawExec(sql`ALTER TABLE tags ALTER COLUMN description SET STORAGE EXTERNAL`); // never compressed: the marker stays whole
    if (statistics === 'switched off') {
      await db.rawExec(sql`ALTER TABLE tags ALTER COLUMN name SET STATISTICS 0`);
      await db.rawExec(sql`ALTER TABLE tags ALTER COLUMN description SET STATISTICS 0`);
    }
    await db.rawExec(
      sql`INSERT INTO tags (user_id, name, description) VALUES ('u1', ${`${marker}-name`}, ${`${marker}-inline`}),
            ('u1', ${`${marker}-toast`}, ${`${marker}-toast ${'x'.repeat(9000)}`}), ('u1', 'keep', 'keep')`,
    );
    if (statistics !== 'never analysed') await db.rawExec(sql`ANALYZE tags`);
    await db.rawExec(sql`CHECKPOINT`);
    const seeded = await holding(marker);
    note(`${label}: seeded and flushed`, seeded, await walCount(marker));
    expect(seeded, 'the probe sees the heap, the TOAST table and the index').toEqual(
      expect.arrayContaining([
        'tags',
        'tags_user_id_name_pk',
        expect.stringMatching(/^pg_toast_\d+$/),
      ]),
    );
    expect(seeded.includes('pg_statistic'), 'the statistics hold a sample of the values').toBe(
      statistics === 'analysed',
    );

    const old = new pg.Client({ connectionString: scratch.url });
    old.on('error', () => undefined);
    await old.connect();
    sessions.push(old);
    await old.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    await old.query('SELECT count(*) FROM tags');
    await db.rawExec(sql`DELETE FROM tags WHERE name LIKE ${`${marker}%`}`);
    await db.rawExec(sql`CHECKPOINT`);
    const deleted = await holding(marker);
    note(`${label}: after the delete alone`, deleted, await walCount(marker));
    expect(deleted, 'a delete leaves the bytes where they were').toEqual(seeded);

    expect(await rewriteAfterPurge(db, ['tags'], { retryMs: [] })).toMatchObject({
      done: false,
      reason: 'snapshot',
    });
    const held = await holding(marker);
    note(`${label}: rewrite held back by the older snapshot`, held, await walCount(marker));
    expect(held, 'a held back rewrite changes no file').toEqual(seeded);

    await old.query('COMMIT');
    expect(await rewriteAfterPurge(db, [])).toEqual({ done: true });
    await db.rawExec(sql`CHECKPOINT`);
    const rewritten = await holding(marker);
    note(`${label}: rewritten`, rewritten, await walCount(marker));
    return rewritten;
  }

  it('the text leaves the touched table (heap, TOAST, index) once the older snapshot has ended', async () => {
    expect(
      await purgeWithAnOlderSnapshot('never analysed'),
      'no file of the database holds it',
    ).toEqual([]);
  });

  it('after an ANALYZE the planner statistics still hold a sample of short values, and neither the rewrite nor a second ANALYZE removes it (ADR-0157)', async () => {
    expect(await purgeWithAnOlderSnapshot('analysed')).toEqual(['pg_statistic']);
    // what the planner and `pg_stats` hold: the sample, still, right after the rewrite
    const sample = async () =>
      (
        await db.rawRows<{ t: string | null }>(
          sql`SELECT histogram_bounds::text AS t FROM pg_stats WHERE tablename = 'tags' AND attname = 'name'`,
        )
      )
        .map((r) => r.t ?? '')
        .join();
    expect(await sample(), 'the live statistics still show the purged value').toContain(lastMarker);
    // an ANALYZE replaces that row, but the replaced row stays in the catalog's file as a dead row version until the catalog is vacuumed
    await db.rawExec(sql`ANALYZE tags`);
    await db.rawExec(sql`CHECKPOINT`);
    expect(await sample(), 'an ANALYZE replaces the live statistics').not.toContain(lastMarker);
    expect(await holdingNow(), 'the replaced row is still in the file').toEqual(['pg_statistic']);
    // what removes it needs a right on the catalog itself (a superuser; this login is one) and has to rewrite it: a plain `VACUUM pg_statistic`
    // cleared three short values here, and left every copy of a sample of 60 values in a probe (docs/handoffs/m11-notes/t4-H5.md)
    await db.rawExec(sql`REPACK pg_statistic`);
    await db.rawExec(sql`CHECKPOINT`);
    expect(await holdingNow()).toEqual([]);
  });

  it('with the statistics of the text columns switched off (STATISTICS 0) no copy is made at all', async () => {
    expect(await purgeWithAnOlderSnapshot('switched off')).toEqual([]);
  });

  it('the login the server runs as needs MAINTAIN on the tables: without it the rewrite fails with 42501 and says what to grant, with it the rewrite is done', async () => {
    const role = `m11h5_app_${Date.now().toString(36)}`;
    const login = new URL(scratch.url);
    login.username = role;
    login.password = 'x';
    await db.rawExec(sql.raw(`CREATE ROLE ${role} LOGIN PASSWORD 'x'`));
    await db.rawExec(
      sql.raw(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${role}`),
    );
    const app = await openPgDb({ connectionString: login.toString(), max: 2 });
    // the boot check ADR-0157 asks for: the tables of the purge lists that this login may not rewrite
    const lacking = () =>
      app.rawRows<{ name: string }>(sql`
        SELECT c.relname AS name FROM pg_class c
         WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
           AND c.relname IN (${sql.join(
             [...PURGE_TABLE_NAMES].map((n) => sql`${n}`),
             sql`, `,
           )})
           AND NOT has_table_privilege(c.oid, 'MAINTAIN')
         ORDER BY c.relname`);
    try {
      expect((await lacking()).map((r) => r.name)).toEqual([...PURGE_TABLE_NAMES].sort());
      await app.rawExec(sql`INSERT INTO tags (user_id, name) VALUES ('u1', 'a')`);
      await app.rawExec(sql`DELETE FROM tags`);
      const log = spy();
      expect(await rewriteAfterPurge(app, ['tags'], { retryMs: [10], log })).toEqual({
        done: false,
        reason: 'privilege',
        code: '42501',
      });
      await rewriteSettled(app); // no retries were started: waiting does not grant a privilege
      expect(log.warn).not.toHaveBeenCalled();
      expect(REWRITE_HELD.privilege).toContain('MAINTAIN');
      expect(REWRITE_HELD.privilege).toContain('docs/POSTGRES.md');
      await db.rawExec(sql.raw(`GRANT MAINTAIN ON ALL TABLES IN SCHEMA public TO ${role}`));
      expect(await lacking()).toEqual([]);
      // the horizon is read across roles, with no right of its own: a snapshot of the superuser's login, older than a purge by this login, holds
      // the rewrite back; when it ends, the tables that the refusal above left owed are rewritten with it
      const old = new pg.Client({ connectionString: scratch.url });
      old.on('error', () => undefined);
      await old.connect();
      sessions.push(old);
      await old.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
      await old.query('SELECT 1');
      await app.rawExec(sql`INSERT INTO tags (user_id, name) VALUES ('u1', 'b')`);
      await app.rawExec(sql`DELETE FROM tags`);
      expect(await rewriteAfterPurge(app, ['tags'], { retryMs: [] })).toEqual({
        done: false,
        reason: 'snapshot',
      });
      await old.query('COMMIT');
      expect(await rewriteAfterPurge(app, [], { retryMs: [] })).toEqual({ done: true });
    } finally {
      forgetRewrites(app);
      await app.close();
      await db.rawExec(sql.raw(`DROP OWNED BY ${role}`));
      await db.rawExec(sql.raw(`DROP ROLE ${role}`));
    }
  });
});
