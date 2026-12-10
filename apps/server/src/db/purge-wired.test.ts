// The four purge paths and what they do once the delete has committed (ADR-0157; `checkpointWal` in readings/purge.ts, the one place every
// purge ends in). SQLite: the checkpoint it always was, with the line it always logged. PostgreSQL: every table of the kind's list
// (db/purge-tables.ts) is rewritten into new files and no other table is; a purge that cannot rewrite still answers success, and the one line
// it logs carries no table and no value.
import { execFile } from 'node:child_process';
import { Writable } from 'node:stream';
import { promisify } from 'node:util';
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

  // The bytes. `SESHATLAS_TEST_PURGE_CONTAINER=<container>` names the container that runs the server of SESHATLAS_TEST_DATABASE_URL (a container of
  // your own: the tests read its data directory with `docker exec`). The PostgreSQL twin of readings/purge.test.ts: a record with a marker in
  // every kind of text it has is purged through the route, and every file of the database directory is searched for the marker before and
  // after. The WAL (`pg_wal`) is reported, not asserted: it keeps a copy (ADR-0157).
  const container = process.env.SESHATLAS_TEST_PURGE_CONTAINER;
  async function bytes(marker: string) {
    const inContainer = async (script: string, ...args: string[]) =>
      (
        await promisify(execFile)(
          'docker',
          ['exec', container as string, 'sh', '-c', script, '_', ...args],
          { maxBuffer: 64 * 1024 * 1024 },
        )
      ).stdout;
    const where = await db().rawRow<{ dir: string; oid: number }>(
      sql`SELECT current_setting('data_directory') AS dir, (SELECT oid::int FROM pg_database WHERE datname = current_database()) AS oid`,
    );
    const base = `${where?.dir}/base/${where?.oid}`;
    await inContainer('test -d "$1"', base); // the container must be the server
    /** The relations whose files in this database's directory hold the marker, by name. */
    const holding = async (): Promise<string[]> => {
      const out = await inContainer('cd "$1" && grep -rlaF -- "$2" . ; true', base, marker);
      const nodes = [
        ...new Set(
          out
            .split('\n')
            .map((f) => /^\.\/(\d+)/.exec(f)?.[1])
            .filter((n): n is string => !!n),
        ),
      ];
      if (!nodes.length) return [];
      const rows = await db().rawRows<{ name: string; node: string }>(sql`
        SELECT relname AS name, pg_relation_filenode(oid)::text AS node FROM pg_class
         WHERE pg_relation_filenode(oid)::text IN (${sql.join(
           nodes.map((n) => sql`${n}`),
           sql`, `,
         )})`);
      const named = new Map(rows.map((r) => [r.node, r.name]));
      return nodes.map((n) => named.get(n) ?? `(file ${n}, no relation of this database)`).sort();
    };
    /**
     * How often the key of the marker's first trigram is in the files of the given GIN indexes. pg_trgm stores a trigram as an int4 of its
     * three bytes (so the bytes are in the order of the machine: reversed on a little-endian one); both orders are counted.
     */
    const trigramKeys = async (...indexes: string[]): Promise<number> => {
      const key = marker.slice(0, 3);
      let total = 0;
      for (const index of indexes) {
        const node = (
          await db().rawRow<{ node: string }>(
            sql`SELECT pg_relation_filenode(${index}::regclass)::text AS node`,
          )
        )?.node;
        const n = await inContainer(
          'grep -a -o -e "$2" -e "$3" "$1/$4" | wc -l',
          base,
          key,
          [...key].reverse().join(''),
          String(node),
        );
        total += Number(n.trim());
      }
      return total;
    };
    const wal = async () =>
      (
        await inContainer('grep -rlaF -- "$2" "$1/pg_wal" | wc -l', where?.dir ?? '', marker)
      ).trim();
    /** One report line (`[purge-bytes]`) for the record of the run. */
    const report = async (step: string, found: string[], ...indexes: string[]) =>
      console.info(
        `[purge-bytes] ${step}: ${found.length ? found.join(', ') : '(no file)'}; trigram key in the GIN files: ${await trigramKeys(...indexes)}; pg_wal segments holding the text: ${await wal()}`,
      );
    return { holding, trigramKeys, report };
  }

  it.skipIf(!container)(
    'the text of a purged reading is in no file of the database directory afterwards, and was in the tables and the search table before',
    async () => {
      const M = 'qzxjvmarker'; // lowercase ASCII: the fold of the search table leaves it as it is
      const b = await bytes(M);
      const index = 'readings_search_doc_trgm';
      const keep = await ada.ok<ReadingDetail>(
        ada.post('/api/readings', threeCard({ tags: ['shared'] })),
        201,
      );
      const r = await ada.ok<ReadingDetail>(
        ada.post(
          '/api/readings',
          threeCard({
            question: `q ${M}q`,
            context_notes: `n ${M}n`,
            tags: ['shared', `${M}tag`],
          }),
        ),
        201,
      );
      const id = r.reading.id;
      await ada.ok(
        ada.patch(`/api/readings/${id}`, { expected_revision: 1, question: `e ${M}e`, reason: M }),
      );
      await ada.ok(
        ada.post(`/api/readings/${id}/interpretations`, {
          channel: 'manual',
          body_markdown: `i ${M}i`,
        }),
        201,
      );
      await ada.ok(
        ada.post(`/api/readings/${id}/followups`, { outcome: 'happened', text: `f ${M}f` }),
      );
      await ada.ok(ada.delete(`/api/readings/${id}`));
      await db().rawExec(sql`CHECKPOINT`);
      const before = await b.holding();
      await b.report('a reading through the route, before the purge', before, index);
      expect(before, 'the probe sees the reading and its search row').toEqual(
        expect.arrayContaining(['readings', 'readings_search']),
      );
      expect(
        await b.trigramKeys(index),
        'the probe sees the trigram key in the index',
      ).toBeGreaterThan(0);

      await purgeReading(id);
      await db().rawExec(sql`CHECKPOINT`);
      const after = await b.holding();
      await b.report('a reading through the route, after the purge', after, index);
      expect(after, 'no file of the database holds the text').toEqual([]);
      expect(await b.trigramKeys(index), 'the trigram key is gone from the index').toBe(0);
      await ada.ok(ada.get(`/api/readings/${keep.reading.id}`)); // the other reading is untouched
    },
    60_000,
  );

  it.skipIf(!container)(
    'the text of a deleted account (its name, a reading, a person) is in no file of the database directory afterwards',
    async () => {
      const M = 'qzxjvperson';
      const b = await bytes(M);
      const indexes = ['readings_search_doc_trgm', 'entities_search_doc_trgm'];
      const bea = await s.addUser({ name: M }); // the user name and the name in the settings are M
      await bea.ok(
        bea.post('/api/readings', threeCard({ question: `q ${M}q`, tags: [`${M}tag`] })),
        201,
      );
      await bea.ok(bea.post('/api/entities', { type: 'person', name: `${M} entity` }), 201);
      await db().rawExec(sql`CHECKPOINT`);
      const before = await b.holding();
      await b.report('an account through the route, before the deletion', before, ...indexes);
      expect(before, 'the probe sees the account, its reading and its person').toEqual(
        expect.arrayContaining(['users', 'settings', 'readings', 'readings_search', 'entities']),
      );
      expect(await b.trigramKeys(...indexes), 'the probe sees trigram keys').toBeGreaterThan(0);

      await bea.ok(
        bea.request('DELETE', '/api/me', { json: { passphrase: PASSPHRASE, confirm: M } }),
      );
      await db().rawExec(sql`CHECKPOINT`);
      const after = await b.holding();
      await b.report('an account through the route, after the deletion', after, ...indexes);
      expect(after, 'no file of the database holds the text').toEqual([]);
      expect(await b.trigramKeys(...indexes), 'the trigram keys are gone from the indexes').toBe(0);
    },
    60_000,
  );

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
