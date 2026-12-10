// The four purge paths and what they do once the delete has committed (ADR-0157; `checkpointWal` in readings/purge.ts, the one place every
// purge ends in). SQLite: the checkpoint it always was, with the line it always logged. PostgreSQL: every table of the kind's list
// (db/purge-tables.ts) is rewritten into new files and no other table is; a purge that cannot rewrite still answers success, and the one line
// it logs carries no table and no value.
import { Writable } from 'node:stream';
import { type CaseView, type EntityView, type ReadingDetail, shortId } from '@seshatlas/core';
import { sql } from 'drizzle-orm';
import pg from 'pg'; // sessions that hold a snapshot or a lock: outside the facade and its gate
import { afterAll, afterEach, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import type { AppContext } from '../context.js';
import { createLogger } from '../log.js';
import { checkpointWal } from '../readings/purge.js';
import {
  PASSPHRASE,
  type TestClient,
  type TestServer,
  testServer,
  threeCard,
} from '../test/harness.js';
import { type PgRun, urlFor } from '../test/pg-scratch.js';
import { backend } from './backend.js';
import { forgetRewrites, RETRY_DONE, REWRITE_HELD, rewriteSettled } from './purge-rewrite.js';
import {
  NOT_REWRITTEN,
  PURGE_KINDS,
  PURGE_TABLE_NAMES,
  PURGE_TABLES,
  type PurgeKind,
} from './purge-tables.js';

describe('checkpointWal on SQLite', () => {
  const HELD =
    'the write-ahead log still holds purged text: a reader in another process holds it back; the first checkpoint after that read ends empties it';
  /** An app with nothing but the checkpoint: a call to anything else of the database would throw. */
  const app = (checkpointed: boolean) => {
    const warn = vi.fn();
    const checkpoint = vi.fn(async () => checkpointed);
    return {
      app: { db: { kind: 'sqlite', checkpoint }, log: { warn } } as unknown as AppContext,
      warn,
      checkpoint,
    };
  };

  it.each(PURGE_KINDS)('the %s purge empties the log and says nothing', async (kind) => {
    const { app: a, warn, checkpoint } = app(true);
    await checkpointWal(a, kind);
    expect(checkpoint).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each(PURGE_KINDS)(
    'the %s purge warns with the same line when a reader holds the log back',
    async (kind) => {
      const { app: a, warn } = app(false);
      await checkpointWal(a, kind);
      expect(warn.mock.calls).toEqual([[HELD]]);
    },
  );
});

describe.skipIf(backend !== 'pg')('the four purges on PostgreSQL', () => {
  const lines: string[] = [];
  let s: TestServer;
  let ada: TestClient;
  const sessions: pg.Client[] = [];

  beforeAll(async () => {
    const sink = new Writable({
      write(chunk, _enc, done) {
        lines.push(String(chunk));
        done();
      },
    });
    s = await testServer({ SESHATLAS_MAX_USERS: '10' }, { log: createLogger('info', sink) });
    ada = s.client;
    await ada.setup('Ada');
  }, 60_000);
  afterEach(async () => {
    forgetRewrites(s.ctx.db);
    for (const c of sessions.splice(0)) await c.end().catch(() => undefined);
  });
  afterAll(() => s.close());

  const db = () => s.ctx.db;
  /** A session of its own on this server's scratch database, outside the facade and its gate. */
  async function session(): Promise<pg.Client> {
    const name = (await db().rawRow<{ n: string }>(sql`SELECT current_database() AS n`))?.n ?? '';
    const c = new pg.Client({ connectionString: urlFor((inject('pgRun') as PgRun).url, name) });
    c.on('error', () => undefined);
    await c.connect();
    sessions.push(c);
    return c;
  }
  /** The files of each table (heap, TOAST table, indexes), as file numbers: a rewrite gives all of them new numbers. */
  async function files(names: readonly string[]): Promise<Record<string, string[]>> {
    const rows = await db().rawRows<{ name: string; files: string[] }>(sql`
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
  const ALL = [...PURGE_TABLE_NAMES, ...Object.keys(NOT_REWRITTEN)];
  /** Runs `purge`, then checks that every table of the kind's list has new files and no other table has. */
  async function rewrites(kind: PurgeKind, purge: () => Promise<unknown>): Promise<void> {
    const listed: readonly string[] = PURGE_TABLES[kind];
    const before = await files(ALL);
    await purge();
    const after = await files(ALL);
    const stale = listed.filter((t) => before[t]?.some((f, i) => f === after[t]?.[i]));
    expect(stale, `tables of the ${kind} list that were not rewritten`).toEqual([]);
    const moved = ALL.filter(
      (t) => !listed.includes(t) && before[t]?.some((f, i) => f !== after[t]?.[i]),
    );
    expect(moved, `tables outside the ${kind} list that were rewritten`).toEqual([]);
  }
  /** The warnings the server logged about a rewrite, as the text only. */
  const warnings = () =>
    lines
      .map((l) => JSON.parse(l) as { level: number; msg: string; code?: string })
      .filter((l) => l.level === 40 && Object.values(REWRITE_HELD).includes(l.msg));
  const noName = (text: string) => {
    for (const name of ALL)
      expect(text, `names the table ${name}`).not.toMatch(
        new RegExp(`(^|[^a-z_])${name}([^a-z_]|$)`),
      );
  };

  async function trashedReading(marker: string): Promise<string> {
    const r = await ada.ok<ReadingDetail>(
      ada.post('/api/readings', threeCard({ question: `q ${marker}`, tags: [`t${marker}`] })),
      201,
    );
    await ada.ok(ada.delete(`/api/readings/${r.reading.id}`));
    return r.reading.id;
  }
  const purgeReading = (id: string) =>
    ada.ok(ada.post(`/api/readings/${id}/purge`, { confirm: shortId(id) }));

  it('a reading purge rewrites the reading tables and no others', async () => {
    const id = await trashedReading('Zqreading');
    await rewrites('reading', () => purgeReading(id));
  });

  it('an entity purge rewrites the entity tables and no others', async () => {
    const e = await ada.ok<EntityView>(
      ada.post('/api/entities', { type: 'person', name: 'Zqentity Person' }),
      201,
    );
    await ada.ok(ada.delete(`/api/entities/${e.id}`));
    await rewrites('entity', () =>
      ada.ok(
        ada.post(`/api/entities/${e.id}/purge`, {
          confirm: shortId(e.id),
          replace_with: 'anonymous',
          scrub: { mentions: false, plain_names: false },
        }),
      ),
    );
  });

  it('a case purge rewrites the two case tables and no others', async () => {
    const c = await ada.ok<CaseView>(ada.post('/api/rectify/cases', { title: 'Zqcase' }), 201);
    await ada.ok(ada.delete(`/api/rectify/cases/${c.id}`));
    await rewrites('case', () =>
      ada.ok(ada.post(`/api/rectify/cases/${c.id}/purge`, { confirm: shortId(c.id) })),
    );
  });

  it('deleting an account rewrites every table but the two of the whole instance', async () => {
    const bea = await s.addUser({ name: 'Bea' });
    await bea.ok(bea.post('/api/readings', threeCard({ question: 'Zqperson' })), 201);
    await rewrites('person', () =>
      bea.ok(
        bea.request('DELETE', '/api/me', { json: { passphrase: PASSPHRASE, confirm: 'bea' } }),
      ),
    );
  });

  it('answers success when another session holds a lock, logs one fixed line, and finishes the rewrite when the lock is gone', async () => {
    const id = await trashedReading('Zqlock');
    const before = await files(['tags']);
    const other = await session();
    await other.query('BEGIN');
    await other.query('LOCK TABLE tags IN ACCESS SHARE MODE');
    lines.length = 0;

    const done = await purgeReading(id); // the request answers 200 although the rewrite of `tags` gave up after its wait
    expect(done).toMatchObject({ id });
    expect(warnings().map((w) => [w.msg, w.code])).toEqual([[REWRITE_HELD.lock, '55P03']]);
    for (const w of warnings()) noName(w.msg);
    expect((await files(['tags'])).tags, 'tags was not rewritten while it was locked').toEqual(
      before.tags,
    );

    await other.query('ROLLBACK');
    await rewriteSettled(db());
    expect(lines.some((l) => l.includes(RETRY_DONE))).toBe(true);
    expect((await files(['tags'])).tags?.[0]).not.toBe(before.tags?.[0]);
  }, 30_000);

  it('answers success while an older snapshot is open, rewrites nothing, and rewrites when it ends', async () => {
    const id = await trashedReading('Zqsnapshot');
    const before = await files(ALL);
    const other = await session();
    await other.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    await other.query('SELECT 1'); // a snapshot that reads no table: nothing blocks the rewrite but the horizon
    lines.length = 0;

    await purgeReading(id);
    expect(warnings().map((w) => w.msg)).toEqual([REWRITE_HELD.snapshot]);
    for (const w of warnings()) noName(w.msg);
    expect(await files(ALL), 'a held back rewrite touches no file').toEqual(before);

    await other.query('COMMIT');
    await rewriteSettled(db());
    expect(lines.some((l) => l.includes(RETRY_DONE))).toBe(true);
    const after = await files(ALL);
    for (const t of PURGE_TABLES.reading)
      expect(after[t]?.[0], `${t} was rewritten once the snapshot ended`).not.toBe(before[t]?.[0]);
  }, 30_000);
});
