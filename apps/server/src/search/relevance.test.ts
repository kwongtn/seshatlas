// The readings search through the routes (readings/list.ts, search/fts.ts), on the backend this project runs: SQLite ranks by bm25 in
// SQL, PostgreSQL scores the candidates in TypeScript (`searchScore`, ADR-0140 decision 7). What must hold on both: every token
// must match, nothing of another account or of the trash, a total order with an offset cursor that, while the matching set and the
// scores do not change, never repeats or skips a reading, a re-index after an edit, and the folded snippet. What only PostgreSQL does (its fold finds more, ADR-0140 decision 9)
// is marked.
import { type ReadingDetail, shortId } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { backend } from '../db/backend.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { ownerSeqs, searchRowOf, searchSeqs } from '../test/search-tables.js';

const pgOnly = backend === 'pg';

interface Page {
  items: {
    id: string;
    snippet: { field: string; text: string; highlights: [number, number][] } | null;
  }[];
  next_cursor: string | null;
}

let s: TestServer;
let ada: TestClient;
let bea: TestClient;

beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  ada = s.client;
  await ada.setup('Ada');
  bea = await s.addUser({ name: 'Bea' });
}, 120_000);
afterAll(() => s.close());

/** A reading with no tags and no notes, so the text under test is the only thing that varies. */
async function make(c: TestClient, question: string, occurred_at: string, extra = {}) {
  const d = await c.ok<ReadingDetail>(
    c.post(
      '/api/readings',
      threeCard({ question, context_notes: '', tags: [], occurred_at, ...extra }),
    ),
    201,
  );
  return d.reading.id;
}

const url = (q: string, limit: number, cursor?: string | null) =>
  `/api/readings?q=${encodeURIComponent(q)}&sort=relevance&limit=${limit}${cursor ? `&cursor=${cursor}` : ''}`;
const first = (c: TestClient, q: string, limit = 100) => c.ok<Page>(c.get(url(q, limit)));
const ids = async (c: TestClient, q: string) => (await first(c, q)).items.map((r) => r.id);

/** Every page of `q` at `limit` per page, concatenated. */
async function paged(c: TestClient, q: string, limit: number): Promise<string[]> {
  const out: string[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 60; i++) {
    const p: Page = await c.ok<Page>(c.get(url(q, limit, cursor)));
    out.push(...p.items.map((r) => r.id));
    cursor = p.next_cursor;
    if (!cursor) return out;
  }
  throw new Error('the cursor never ended');
}

describe('the order of a relevance search', () => {
  it('puts the reading that says the word most, and shortest, first, not the newest', async () => {
    const w = 'quokkaz';
    const r1 = await make(ada, `${w} ${w} ${w}`, '2026-01-01T10:00:00+08:00');
    const r2 = await make(ada, w, '2026-02-01T10:00:00+08:00');
    const r3 = await make(ada, `${w}${' lorem'.repeat(50)}`, '2026-03-01T10:00:00+08:00');
    const r4 = await make(ada, `${w}${' ipsum'.repeat(180)}`, '2026-04-01T10:00:00+08:00');
    await make(bea, `${w} ${w} ${w} ${w}`, '2026-05-01T10:00:00+08:00'); // another account's, better than all of these
    // the date order of these four is the reverse of this one, so a fall back to date order goes red
    expect(await ids(ada, w)).toEqual([r1, r2, r3, r4]);
    const date = await ada.ok<Page>(ada.get(`/api/readings?q=${w}`));
    expect(date.items.map((r) => r.id)).toEqual([r4, r3, r2, r1]);
  });

  it('breaks a tie by recency and then by id, and, while nothing changes, its pages never repeat or skip a reading, at any page size', async () => {
    const t = 'zebratie';
    const hi: string[] = [];
    for (const day of ['01', '02'])
      hi.push(await make(ada, `${t} ${t}`, `2026-04-${day}T10:00:00+08:00`));
    const sameTime: string[] = [];
    for (let i = 0; i < 4; i++)
      sameTime.push(await make(ada, `${t} alpha`, '2026-05-01T10:00:00+08:00'));
    const distinctTimes: string[] = [];
    for (const day of ['02', '03', '04'])
      distinctTimes.push(await make(ada, `${t} alpha`, `2026-05-${day}T10:00:00+08:00`));
    for (const day of ['01', '02'])
      await make(bea, `${t} ${t} ${t}`, `2026-07-${day}T10:00:00+08:00`);

    const expected = [
      ...[...hi].reverse(), // the same score, the newer first
      ...[...distinctTimes].reverse(),
      ...[...sameTime].sort().reverse(), // the same score and the same time: the larger id first
    ];
    expect(await ids(ada, t)).toEqual(expected);
    for (const limit of [1, 2, 3, 4, 10])
      expect(await paged(ada, t, limit), `limit ${limit}`).toEqual(expected);
    expect(new Set(await paged(ada, t, 2)).size).toBe(expected.length);
    // the other account sees its own readings only, in its own order
    const theirs = await ids(bea, t);
    expect(theirs).toHaveLength(2);
    for (const id of theirs) expect(expected).not.toContain(id);
  });

  it('a cursor is bound to its query: another text is refused', async () => {
    const t = 'cursorbound';
    for (let i = 1; i <= 3; i++) await make(ada, `${t} ${i}`, `2026-08-0${i}T10:00:00+08:00`);
    const p = await first(ada, t, 1);
    expect(p.next_cursor).toBeTruthy();
    const res = await ada.get(url('another', 1, p.next_cursor));
    expect(res.status).toBe(400);
  });
});

describe('what the search holds', () => {
  it('drops a trashed reading and finds it again, in the same place, once restored', async () => {
    const w = 'trashrestorez';
    const a = await make(ada, `${w} ${w}`, '2026-01-10T10:00:00+08:00');
    const b = await make(ada, w, '2026-01-11T10:00:00+08:00');
    expect(await ids(ada, w)).toEqual([a, b]);
    await ada.ok(ada.delete(`/api/readings/${a}`));
    expect(await ids(ada, w)).toEqual([b]);
    await ada.ok(ada.post(`/api/readings/${a}/restore`, {}));
    expect(await ids(ada, w)).toEqual([a, b]);
  });

  it('follows an interpretation: written, edited, trashed and restored', async () => {
    const id = await make(ada, 'plain question', '2026-01-12T10:00:00+08:00');
    const [one, two] = ['zyxwvone', 'qrstutwo'];
    const written = await ada.ok<{ interpretation: { id: string } }>(
      ada.post(`/api/readings/${id}/interpretations`, { channel: 'manual', body_markdown: one }),
      201,
    );
    const at = `/api/interpretations/${written.interpretation.id}`;
    expect(await ids(ada, one)).toEqual([id]);
    await ada.ok(ada.patch(at, { body_markdown: two }));
    expect(await ids(ada, one)).toEqual([]);
    expect(await ids(ada, two)).toEqual([id]);
    await ada.ok(ada.delete(at));
    expect(await ids(ada, two)).toEqual([]);
    await ada.ok(ada.post(`${at}/restore`, {}));
    expect(await ids(ada, two)).toEqual([id]);
  });

  it('finds Chinese words of one, two, three and four characters, and not their Traditional spelling', async () => {
    const id = await make(ada, '我想问塔罗关于新工作的事情', '2026-01-13T10:00:00+08:00', {
      context_notes: '最近压力很大',
    });
    for (const q of ['塔', '塔罗', '塔罗关', '压', '压力', '压力很大', '问 工作'])
      expect(await ids(ada, q), q).toContain(id);
    expect(await ids(ada, '塔羅')).not.toContain(id);
    expect(await ids(bea, '塔罗')).toEqual([]);
  });
});

describe('the snippet of a hit', () => {
  it('marks the accented spelling for a plain query, whichever database found it', async () => {
    const id = await make(ada, 'A quiet Café by the sea', '2026-01-14T10:00:00+08:00');
    const hit = (await first(ada, 'cafe')).items.find((r) => r.id === id);
    expect(hit?.snippet?.field).toBe('question');
    const [a, b] = hit?.snippet?.highlights[0] ?? [0, 0];
    expect(hit?.snippet?.text.slice(a, b)).toBe('Café');
  });

  it.skipIf(!pgOnly)(
    'PostgreSQL: case, full width, ß and accents fold on both sides of the match',
    async () => {
      const id = await make(
        ada,
        'Die STRAßE nach ＬＩＧＨＴ und Crème',
        '2026-01-15T10:00:00+08:00',
      );
      for (const q of ['strasse', 'light', 'LIGHT', 'creme', 'ＳＴＲＡＳＳＥ'])
        expect(await ids(ada, q), q).toContain(id);
      const hit = (await first(ada, 'strasse light')).items.find((r) => r.id === id);
      const marked = (hit?.snippet?.highlights ?? []).map(([a, b]) =>
        hit?.snippet?.text.slice(a, b),
      );
      expect(marked).toEqual(['STRAßE', 'ＬＩＧＨＴ']);
    },
  );
});

describe('the index row of a reading, read from the index itself', () => {
  it('is written with the reading, kept through a trash, follows an interpretation, and is dropped by a purge', async () => {
    const db = s.ctx.db;
    const id = await make(ada, 'Row under test', '2026-01-20T10:00:00+08:00');
    expect((await searchRowOf(db, 'readings', id))?.question).toBe('Row under test');
    expect((await searchRowOf(db, 'readings', id))?.interpretations).toBe('');

    const written = await ada.ok<{ interpretation: { id: string } }>(
      ada.post(`/api/readings/${id}/interpretations`, {
        channel: 'manual',
        body_markdown: 'first',
      }),
      201,
    );
    const at = `/api/interpretations/${written.interpretation.id}`;
    expect((await searchRowOf(db, 'readings', id))?.interpretations).toBe('first');
    await ada.ok(ada.patch(at, { body_markdown: 'second' }));
    expect((await searchRowOf(db, 'readings', id))?.interpretations).toBe('second'); // edited: re-indexed
    await ada.ok(ada.delete(at));
    expect((await searchRowOf(db, 'readings', id))?.interpretations).toBe(''); // trashed: gone from the index
    await ada.ok(ada.post(`${at}/restore`, {}));
    expect((await searchRowOf(db, 'readings', id))?.interpretations).toBe('second');

    await ada.ok(ada.delete(`/api/readings/${id}`));
    expect(await searchRowOf(db, 'readings', id)).toBeDefined(); // the trash keeps the row (a restore finds it again)
    await ada.ok(ada.post(`/api/readings/${id}/restore`, {}));
    expect(await searchRowOf(db, 'readings', id)).toBeDefined();

    await ada.ok(ada.delete(`/api/readings/${id}`));
    await ada.ok(ada.post(`/api/readings/${id}/purge`, { confirm: shortId(id) }));
    expect(await searchRowOf(db, 'readings', id)).toBeUndefined();
    expect(await searchSeqs(db, 'readings')).toEqual(await ownerSeqs(db, 'readings')); // nothing stale is left, nothing is missing
  });
});
