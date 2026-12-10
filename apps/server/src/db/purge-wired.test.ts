// The four purge paths and what they do once the delete has committed (ADR-0157; `checkpointWal` in readings/purge.ts, the one place every
// purge ends in). SQLite: the checkpoint it always was, with the line it always logged. PostgreSQL: every table of the kind's list
// (db/purge-tables.ts) is rewritten into new files and no other table is; a purge that cannot rewrite still answers success, and the one line
// it logs carries no table and no value. The last part records every table each kind of purge writes (triggers) and checks it is in the
// kind's list: the dynamic twin of the drift test in purge-tables.test.ts.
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

// What the drift test (purge-tables.test.ts) cannot see: a writer outside the six files it reads (the helpers that re-index a reading or an
// entity, the search index) or one that is added later. On PostgreSQL every UPDATE, DELETE and TRUNCATE of a table of this scratch database
// is recorded by a trigger, cascades included, while each kind of purge runs against a fixture that reaches every helper; the tables it wrote
// must be in the kind's list (ADR-0157 decision 2). Triggers and not `pg_stat_user_tables`: the statistics are flushed lazily by each backend
// of the pool, so there is no moment at which a read is certain to see them (review R5, S3). Its own server: the triggers must not reach the
// lock, snapshot and byte tests above.
describe.skipIf(backend !== 'pg')('every table a purge writes is in the list of its kind', () => {
  let s: TestServer;
  let ada: TestClient;

  beforeAll(async () => {
    s = await testServer({ SESHATLAS_MAX_USERS: '10' });
    ada = s.client;
    await ada.setup('Ada');
    const db = s.ctx.db;
    await db.rawExec(
      sql`CREATE TABLE zz_writes (tbl text NOT NULL, op text NOT NULL, PRIMARY KEY (tbl, op))`,
    );
    await db.rawExec(sql`CREATE FUNCTION zz_log() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN INSERT INTO zz_writes VALUES (TG_TABLE_NAME, TG_OP) ON CONFLICT DO NOTHING; RETURN NULL; END $$`);
    const names = await db.rawRows<{ n: string }>(
      sql`SELECT tablename AS n FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'zz_writes'`,
    );
    for (const { n } of names) {
      await db.rawExec(
        sql.raw(
          `CREATE TRIGGER zz_row AFTER UPDATE OR DELETE ON "${n}" FOR EACH ROW EXECUTE FUNCTION zz_log()`,
        ),
      );
      await db.rawExec(
        sql.raw(
          `CREATE TRIGGER zz_truncate AFTER TRUNCATE ON "${n}" FOR EACH STATEMENT EXECUTE FUNCTION zz_log()`,
        ),
      );
    }
  }, 60_000);
  afterEach(() => forgetRewrites(s.ctx.db));
  afterAll(() => s.close());

  const db = () => s.ctx.db;
  /** The tables written while `purge` ran, with the operations. */
  async function writes(purge: () => Promise<unknown>): Promise<string[]> {
    await db().rawExec(sql`TRUNCATE zz_writes`);
    await purge();
    const rows = await db().rawRows<{ tbl: string; ops: string }>(
      sql`SELECT tbl, string_agg(op, '+' ORDER BY op) AS ops FROM zz_writes GROUP BY tbl ORDER BY tbl`,
    );
    console.info(`[purge-writes] ${rows.map((r) => `${r.tbl}(${r.ops})`).join(' ')}`);
    return rows.map((r) => r.tbl);
  }

  /**
   * The kind's list must name every table `written` holds. `seen` is what the fixture has to reach for the detector to prove anything: the
   * cascades (the children of a row a purge deletes) and the tables that only a helper writes. A table in `written` and in no list is a
   * writer the drift test did not see: it leaves old row versions that no rewrite removes.
   */
  function check(kind: PurgeKind, written: string[], seen: string[]) {
    expect(written, `the fixture of the ${kind} purge reaches what the detector must see`).toEqual(
      expect.arrayContaining(seen),
    );
    const listed: readonly string[] = PURGE_TABLES[kind];
    expect(
      written.filter((t) => !listed.includes(t)),
      `tables the ${kind} purge writes that PURGE_TABLES.${kind} (db/purge-tables.ts) does not name: add them, or the text they hold stays in their files`,
    ).toEqual([]);
  }

  it('sees an UPDATE, a DELETE and a TRUNCATE of any table', async () => {
    const user = await db().rawRow<{ id: string }>(sql`SELECT id FROM users LIMIT 1`);
    await db().rawExec(sql`INSERT INTO tags (user_id, name) VALUES (${user?.id}, 'zqwdetector')`);
    expect(await writes(() => db().rawExec(sql`UPDATE tags SET description = 'x'`))).toEqual([
      'tags',
    ]);
    expect(await writes(() => db().rawExec(sql`DELETE FROM tags`))).toEqual(['tags']);
    expect(await writes(() => db().rawExec(sql`TRUNCATE tags`))).toEqual(['tags']);
    expect(await writes(() => db().rawExec(sql`SELECT 1`)), 'a read writes nothing').toEqual([]);
  });

  it('a reading purge writes the reading tables, the cascades under them and no others', async () => {
    const r = await ada.ok<ReadingDetail>(
      ada.post('/api/readings', threeCard({ question: 'Zqw reading', tags: ['Zqwtag'] })),
      201,
    );
    const id = r.reading.id;
    await ada.ok(
      ada.patch(`/api/readings/${id}`, {
        expected_revision: 1,
        question: 'Zqw edited',
        reason: 'Zqw',
      }),
    );
    const i = await ada.ok<{ interpretation: { id: string } }>(
      ada.post(`/api/readings/${id}/interpretations`, {
        channel: 'manual',
        body_markdown: 'Zqw body',
      }),
      201,
    );
    await ada.ok(
      ada.post(`/api/interpretations/${i.interpretation.id}/predictions`, {
        text: 'Zqw prediction',
        horizon: { kind: 'relative', relative: 'later' },
      }),
      201,
    );
    await ada.ok(
      ada.post(`/api/readings/${id}/followups`, { outcome: 'happened', text: 'Zqw follow-up' }),
      201,
    );
    await ada.ok(ada.delete(`/api/readings/${id}`));
    const written = await writes(() =>
      ada.ok(ada.post(`/api/readings/${id}/purge`, { confirm: shortId(id) })),
    );
    check('reading', written, [
      'readings',
      'readings_search', // the index helper
      'placements', // cascades
      'revisions',
      'interpretations',
      'predictions',
      'followups',
      'reading_tags',
      'tags', // sweepTags
    ]);
  });

  it('an entity purge with the scrub on writes the entity tables, what its helpers write, and no others', async () => {
    // a person who is named in another entry, in a reading, a story, a link note and a case, and has a link, an alias, a story and a case of
    // their own: every statement of the purge and every helper it calls (reindexReading, reindexEntity, dropEntityIndex, applyCasePurge)
    const lou = await ada.ok<EntityView>(
      ada.post('/api/entities', {
        type: 'person',
        name: 'Zqwlou Vega',
        aliases: ['Zqwlouie'],
        summary: 'Zqwlouie is a friend',
        relationship: 'friend of Zqwlouie',
      }),
      201,
    );
    const pal = await ada.ok<EntityView>(
      ada.post('/api/entities', {
        type: 'person',
        name: 'Zqwpal Rae',
        summary: 'knows Zqwlouie well',
        relationship: 'neighbour of Zqwlouie',
      }),
      201,
    );
    await ada.ok(
      ada.put(`/api/entities/${lou.id}/links`, {
        links: [{ entity_id: pal.id, relation: 'friend', note: 'met through Zqwlouie' }],
      }),
    );
    await ada.ok(
      ada.put(`/api/entities/${pal.id}/links`, {
        links: [{ entity_id: lou.id, relation: 'friend', note: 'Zqwlouie again' }],
      }),
    );
    for (const [entity, text] of [
      [lou.id, 'the story of Zqwlouie'],
      [pal.id, 'Zqwlouie came by'],
    ] as const)
      await ada.ok(
        ada.post(`/api/entities/${entity}/stories`, { date: '2020-01-01', text, tags: [] }),
        201,
      );
    await ada.ok(
      ada.post(`/api/entities/${lou.id}/consent`, {
        llm_export: true,
        redaction_min: 'pseudonymize',
        note: 'Zqwlouie agreed',
      }),
    );
    const r = await ada.ok<ReadingDetail>(
      ada.post(
        '/api/readings',
        threeCard({
          question: 'Does @Zqwlou Vega know? Zqwlouie might.',
          context_notes: 'Zqwlouie asked',
          placements: threeCard().placements.map((p, n) =>
            n === 0 ? { ...p, note: 'Zqwlouie felt this card' } : p,
          ),
          querent: { type: 'entity', id: lou.id },
          mentions: [lou.id],
        }),
      ),
      201,
    );
    const id = r.reading.id;
    await ada.ok(
      ada.patch(`/api/readings/${id}`, { expected_revision: 1, question: 'Does Zqwlouie know?' }),
    );
    const i = await ada.ok<{ interpretation: { id: string } }>(
      ada.post(`/api/readings/${id}/interpretations`, {
        channel: 'manual',
        body_markdown: 'Zqwlouie hides something.',
      }),
      201,
    );
    await ada.ok(
      ada.post(`/api/interpretations/${i.interpretation.id}/predictions`, {
        text: 'Zqwlouie calls on Friday.',
        horizon: { kind: 'relative', relative: 'after Zqwlouie returns' },
      }),
      201,
    );
    await ada.ok(
      ada.post(`/api/readings/${id}/followups`, {
        outcome: 'did_not',
        text: 'Zqwlouie did not call.',
      }),
      201,
    );
    const c = await ada.ok<CaseView>(
      ada.post('/api/rectify/cases', { title: 'The case of Zqwlouie', entity_id: lou.id }),
      201,
    );
    await ada.ok(
      ada.patch(`/api/rectify/cases/${c.id}`, {
        answers: {
          'events#1': {
            state: 'answered',
            value: {
              kind: 'event',
              category: 'marriage',
              date: '2010-05',
              note: 'Zqwlouie married',
            },
          },
        },
      }),
    );
    await ada.ok(ada.post(`/api/rectify/cases/${c.id}/revisions`, { reason: 'manual' }), 201); // a saved version with the name in it
    await ada.ok(ada.delete(`/api/entities/${lou.id}`));

    const written = await writes(() =>
      ada.ok(
        ada.post(`/api/entities/${lou.id}/purge`, {
          confirm: shortId(lou.id),
          replace_with: 'placeholder',
          scrub: { mentions: true, plain_names: true },
        }),
      ),
    );
    check('entity', written, [
      'entities',
      'entity_aliases', // cascades
      'entity_stories',
      'entity_links',
      'consent_records',
      'readings', // the scrub
      'revisions',
      'placements',
      'interpretations',
      'predictions',
      'followups',
      'rectification_cases', // applyCasePurge
      'rectification_case_revisions',
      'readings_search', // reindexReading
      'entities_search', // dropEntityIndex and reindexEntity
    ]);
  });

  it('a case purge writes the two case tables and no others', async () => {
    const c = await ada.ok<CaseView>(ada.post('/api/rectify/cases', { title: 'Zqwcase' }), 201);
    await ada.ok(ada.post(`/api/rectify/cases/${c.id}/revisions`, { reason: 'manual' }), 201); // a saved version
    await ada.ok(ada.delete(`/api/rectify/cases/${c.id}`));
    const written = await writes(() =>
      ada.ok(ada.post(`/api/rectify/cases/${c.id}/purge`, { confirm: shortId(c.id) })),
    );
    check('case', written, ['rectification_cases', 'rectification_case_revisions']);
  });

  it('deleting an account writes only tables of the person list', async () => {
    const bea = await s.addUser({ name: 'Bea' });
    await bea.ok(bea.post('/api/readings', threeCard({ question: 'Zqwperson' })), 201);
    await bea.ok(bea.post('/api/entities', { type: 'person', name: 'Zqwbea Friend' }), 201);
    await bea.ok(bea.post('/api/rectify/cases', { title: 'Zqwbea case' }), 201);
    const written = await writes(() =>
      bea.ok(
        bea.request('DELETE', '/api/me', { json: { passphrase: PASSPHRASE, confirm: 'bea' } }),
      ),
    );
    check('person', written, [
      'users',
      'sessions', // cascades from users
      'settings',
      'readings',
      'readings_search',
      'entities',
      'entities_search',
      'rectification_cases',
    ]);
  });
});
