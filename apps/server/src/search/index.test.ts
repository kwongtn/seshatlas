// The search index adapter (search/index.ts and the SQL of search/fts.ts, ADR-0140, ADR-0150) on the backend this project
// runs: FTS5 in `server`, readings_search and entities_search in `server-pg`. Rows are written with made-up seq values
// (neither backend ties a search row to its reading), read back through `ftsRowids` as the callers use it. The rows hold
// no user id: one account's rows are reached only through the callers' join on readings or entities with their user
// filter (P7 is the callers' job, proven by search/mu6-fts-scope.test.ts and the cross-user matrix), so nothing here filters.
import { type EntityView, type ReadingDetail, shortId } from '@seshatlas/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { backend } from '../db/backend.js';
import type { Db } from '../db/exec.js';
import { entities, readings } from '../db/schema.js';
import { type TestServer, testServer, threeCard } from '../test/harness.js';
import { ftsRowids } from './fts.js';
import {
  dropEntityIndex,
  dropReadingIndex,
  type EntityFields,
  indexEntity,
  indexReading,
  type ReadingFields,
  rebuildSearch,
} from './index.js';

const pgOnly = backend === 'pg';
const NUL = String.fromCodePoint(0);

let s: TestServer;
let db: Db;
beforeAll(async () => {
  s = await testServer();
  db = s.ctx.db;
}, 60_000);
afterAll(() => s.close());

const reading = (f: Partial<ReadingFields>): ReadingFields => ({
  question: '',
  context_notes: '',
  tags: '',
  cards: '',
  interpretations: '',
  entities: '',
  ...f,
});
const entity = (f: Partial<EntityFields>): EntityFields => ({
  name: '',
  aliases: '',
  summary: '',
  stories: '',
  ...f,
});

/** The seq values that match every token of `q`, as the callers join them; undefined when `q` has no token. */
async function find(
  table: 'readings_fts' | 'entities_fts',
  q: string,
): Promise<number[] | undefined> {
  const f = ftsRowids(table, q);
  if (!f) return undefined;
  return (
    await db.rawRows<{ seq: number | string }>(
      sql`SELECT f.rowid AS seq FROM (${f.sql}) f ORDER BY f.rowid`,
    )
  ).map((r) => Number(r.seq));
}
const findReadings = (q: string) => find('readings_fts', q);

describe('indexReading, ftsRowids, dropReadingIndex', () => {
  it('indexes, finds by every field, replaces the row of a seq, and drops it', async () => {
    await indexReading(
      db,
      101,
      reading({
        question: 'Will the lighthouse stay lit?',
        context_notes: 'harbour notes',
        tags: 'work\nsea',
        cards: 'The Moon\n月亮',
        interpretations: 'A café by the water',
        entities: 'Ada Keeper',
      }),
    );
    for (const q of ['lighthouse', 'harbour', 'sea', 'moon', 'café', 'keeper', 'LIGHTHOUSE lit'])
      expect(await findReadings(q), q).toEqual([101]);
    expect(await findReadings('lighthouse nowhere')).toEqual([]); // every token must match

    await indexReading(db, 101, reading({ question: 'A new question about tides' }));
    expect(await findReadings('lighthouse')).toEqual([]);
    expect(await findReadings('tides')).toEqual([101]);
    const rows = await db.rawRows<{ n: number | string }>(
      pgOnly
        ? sql`SELECT count(*) AS n FROM readings_search WHERE seq = 101`
        : sql`SELECT count(*) AS n FROM readings_fts WHERE rowid = 101`,
    );
    expect(Number(rows[0]?.n)).toBe(1);

    await dropReadingIndex(db, 101);
    expect(await findReadings('tides')).toEqual([]);
    await dropReadingIndex(db, 101); // a second drop finds nothing and does not fail
  });

  it('finds Chinese words of one or two characters and of three or more', async () => {
    await indexReading(db, 102, reading({ question: '灯塔项目的塔罗问题', tags: '工作' }));
    await indexReading(db, 103, reading({ question: '另一个问题' }));
    expect(await findReadings('塔')).toEqual([102]);
    expect(await findReadings('塔罗')).toEqual([102]);
    expect(await findReadings('工作')).toEqual([102]);
    expect(await findReadings('灯塔项目')).toEqual([102]);
    expect(await findReadings('问题')).toEqual([102, 103]);
    expect(await findReadings('塔羅')).toEqual([]); // Simplified and Traditional are not unified (ADR-0140)
  });

  it('matches % _ and backslash literally, in short and long tokens', async () => {
    await indexReading(db, 111, reading({ question: 'rate 100% here' }));
    await indexReading(db, 112, reading({ question: 'rate 1000 here' }));
    await indexReading(db, 113, reading({ question: 'name a_b' }));
    await indexReading(db, 114, reading({ question: 'name axb' }));
    await indexReading(db, 115, reading({ question: 'path back\\slash' }));
    await indexReading(db, 116, reading({ question: 'path backxslash' }));
    expect(await findReadings('100%')).toEqual([111]);
    expect(await findReadings('0%')).toEqual([111]);
    expect(await findReadings('%')).toEqual([111]);
    expect(await findReadings('a_b')).toEqual([113]);
    expect(await findReadings('_')).toEqual([113]);
    expect(await findReadings('k\\s')).toEqual([115]);
    expect(await findReadings('\\')).toEqual([115]);
  });

  it('stores a field holding NUL: PostgreSQL removes it from the text and folds it out of doc', async () => {
    await indexReading(db, 121, reading({ question: `before${NUL}after words`, cards: NUL }));
    expect(await findReadings('before')).toEqual([121]);
    if (!pgOnly) return; // on SQLite a NUL ends LIKE, and FTS5 keeps it (ADR-0140 decision 9, class b)
    expect(await findReadings('after')).toEqual([121]);
    expect(await findReadings('beforeafter')).toEqual([121]); // the fold drops NUL, so the two halves meet
    const row = await db.rawRow<{ question: string; cards: string; doc: string }>(
      sql`SELECT question, cards, doc FROM readings_search WHERE seq = 121`,
    );
    expect(row).toEqual({
      question: 'beforeafter words',
      cards: '',
      doc: 'beforeafter words\n\n\n\n\n',
    });
  });

  it('keeps the first 16 tokens of a query and ignores the rest', async () => {
    const words = Array.from({ length: 16 }, (_, i) => `word${String(i).padStart(2, '0')}`);
    await indexReading(db, 131, reading({ question: words.join(' ') }));
    expect(await findReadings(words.join(' '))).toEqual([131]);
    expect(await findReadings(`${words.join(' ')} absent`)).toEqual([131]); // the 17th token is dropped
    expect(await findReadings(`absent ${words.join(' ')}`)).toEqual([]); // the first one is not
  });

  it('gives no query for blank text', async () => {
    expect(await findReadings('  \t ')).toBeUndefined();
    expect(ftsRowids('entities_fts', '')).toBeUndefined();
  });

  it.runIf(pgOnly)(
    'folds case, accents and compatibility forms on both sides (PostgreSQL)',
    async () => {
      await indexReading(db, 141, reading({ question: 'Straße zum Café', cards: 'ｶﾞｲﾄﾞ' }));
      for (const q of ['STRASSE', 'cafe', 'CAFÉ', 'ガイド', 'zum ｶﾞｲﾄﾞ'])
        expect(await findReadings(q), q).toEqual([141]);
      const f = ftsRowids('readings_fts', 'ab cde');
      expect(f?.ranked).toBe(false);
    },
  );
});

describe('indexEntity and dropEntityIndex', () => {
  it('indexes, finds by every field, replaces and drops an entity row', async () => {
    await indexEntity(
      db,
      201,
      entity({
        name: 'Ada Keeper',
        aliases: '阿达\nThe Keeper',
        summary: 'Owns a boat',
        stories: 'Met at the pier\nsea',
      }),
    );
    await indexEntity(db, 202, entity({ name: 'Bo Other' }));
    for (const q of ['ada', '阿达', 'boat', 'pier', 'keeper ada'])
      expect(await find('entities_fts', q), q).toEqual([201]);
    await indexEntity(db, 201, entity({ name: 'Ada Renamed' }));
    expect(await find('entities_fts', 'boat')).toEqual([]);
    expect(await find('entities_fts', 'renamed')).toEqual([201]);
    await dropEntityIndex(db, 201);
    expect(await find('entities_fts', 'ada')).toEqual([]);
    expect(await find('entities_fts', 'other')).toEqual([202]);
  });
});

describe('rebuildSearch', () => {
  let t: TestServer;
  beforeAll(async () => {
    t = await testServer();
    await t.client.setup();
  }, 60_000);
  afterAll(() => t.close());

  it('re-indexes every reading and entity from the data and drops the rows of what is gone', async () => {
    const c = t.client;
    const tdb = t.ctx.db;
    const a = await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ question: 'Where is the beacon?' })),
      201,
    );
    await c.ok(c.post('/api/readings', threeCard({ question: 'A second question' })), 201);
    await c.ok(c.post('/api/entities', { type: 'person', name: 'Rebuild Person' }), 201);
    const look = async (table: 'readings_fts' | 'entities_fts', q: string) => {
      const f = ftsRowids(table, q);
      if (!f) throw new Error('no token');
      const rows = await tdb.rawRows<{ seq: number | string }>(
        sql`SELECT f.rowid AS seq FROM (${f.sql}) f`,
      );
      return rows.map((r) => Number(r.seq));
    };
    const rs = await tdb.rows(tdb.select({ seq: readings.seq, id: readings.id }).from(readings));
    const es = await tdb.rows(tdb.select({ seq: entities.seq }).from(entities));
    const seqA = rs.filter((r) => r.id === a.reading.id).map((r) => r.seq);
    expect(await look('readings_fts', 'beacon')).toEqual(seqA); // the write path indexed it
    expect(await look('entities_fts', 'rebuild person')).toHaveLength(1);

    // what the dump tool leaves (no search row), plus the rows of a reading and an entity that are gone
    for (const { seq } of rs) await dropReadingIndex(tdb, seq);
    for (const { seq } of es) await dropEntityIndex(tdb, seq);
    await indexReading(tdb, 9_999_999, reading({ question: 'orphan beacon' }));
    await indexEntity(tdb, 9_999_999, entity({ name: 'orphan person' }));
    expect(await look('readings_fts', 'beacon')).toEqual([9_999_999]);
    expect(await look('entities_fts', 'rebuild')).toEqual([]);

    const counts = { readings: rs.length, entities: es.length };
    expect(counts.readings).toBe(2);
    expect(await rebuildSearch(t.ctx)).toEqual(counts);
    expect(await look('readings_fts', 'beacon')).toEqual(seqA);
    expect(await look('readings_fts', 'second question')).toHaveLength(1);
    expect(await look('entities_fts', 'rebuild person')).toHaveLength(1);
    expect(await look('entities_fts', 'orphan')).toEqual([]);
    expect(await rebuildSearch(t.ctx)).toEqual(counts); // again: the same rows, once each
    expect(await look('readings_fts', 'beacon')).toEqual(seqA);
    expect(await look('entities_fts', 'rebuild person')).toHaveLength(1);
  });
});

describe('the write paths keep the index in step', () => {
  let t: TestServer;
  beforeAll(async () => {
    t = await testServer();
    await t.client.setup();
  }, 60_000);
  afterAll(() => t.close());

  it('holds live interpretation text only (P10), and nothing of a purged reading or person', async () => {
    const c = t.client;
    const tdb = t.ctx.db;
    const look = async (table: 'readings_fts' | 'entities_fts', q: string) => {
      const f = ftsRowids(table, q);
      if (!f) throw new Error('no token');
      return (await tdb.rawRows(sql`SELECT f.rowid FROM (${f.sql}) f`)).length;
    };
    const rows = async () =>
      (
        await tdb.rawRows<{ n: number | string }>(
          pgOnly
            ? sql`SELECT (SELECT count(*) FROM readings_search) + (SELECT count(*) FROM entities_search) AS n`
            : sql`SELECT (SELECT count(*) FROM readings_fts) + (SELECT count(*) FROM entities_fts) AS n`,
        )
      ).map((r) => Number(r.n))[0];
    const r = (
      await c.ok<ReadingDetail>(
        c.post('/api/readings', threeCard({ question: 'Ask the tide' })),
        201,
      )
    ).reading.id;
    const i = await c.ok<{ interpretation: { id: string } }>(
      c.post(`/api/readings/${r}/interpretations`, {
        channel: 'manual',
        body_markdown: 'The quokkamark sign',
      }),
      201,
    );
    expect(await look('readings_fts', 'quokkamark')).toBe(1);
    await c.ok(c.delete(`/api/interpretations/${i.interpretation.id}`));
    expect(await look('readings_fts', 'quokkamark')).toBe(0); // a trashed interpretation leaves the index
    expect(await look('readings_fts', 'tide')).toBe(1);
    await c.ok(c.post(`/api/interpretations/${i.interpretation.id}/restore`));
    expect(await look('readings_fts', 'quokkamark')).toBe(1);

    const e = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Purgeable Zed' }),
      201,
    );
    expect(await look('entities_fts', 'purgeable')).toBe(1);
    expect(await rows()).toBe(2);
    await c.ok(c.delete(`/api/readings/${r}`));
    await c.ok(c.post(`/api/readings/${r}/purge`, { confirm: shortId(r) }));
    await c.ok(c.delete(`/api/entities/${e.id}`));
    await c.ok(
      c.post(`/api/entities/${e.id}/purge`, {
        confirm: shortId(e.id),
        replace_with: 'anonymous',
        scrub: { mentions: true, plain_names: true },
      }),
    );
    expect(await look('readings_fts', 'quokkamark')).toBe(0);
    expect(await look('entities_fts', 'purgeable')).toBe(0);
    expect(await rows()).toBe(0);
  });
});
