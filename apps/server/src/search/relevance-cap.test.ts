// The cap of the PostgreSQL relevance order (search/fts.ts RELEVANCE_CANDIDATES, used by readings/list.ts `relevanceRows`): the NEWEST
// matches after every filter are scored; older ones are not returned in relevance order; a page past the cap is empty and the last page
// has no next cursor; the date sorts still page through every match; SQLite (bm25 with a LIMIT in SQL) has no cap. The cap is lowered to
// four here, so a handful of readings is more than it; relevance-perf.test.ts (opt-in) checks the real number on 10,000 readings.
import type { ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { backend } from '../db/backend.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

vi.mock('./fts.js', async (original) => ({
  ...(await original<typeof import('./fts.js')>()),
  RELEVANCE_CANDIDATES: 4,
}));

const CAP = 4;
const W = 'capwordx';
const pgOnly = backend === 'pg';
let s: TestServer;
let ada: TestClient;
let bea: TestClient;
/** Ada's three OLDEST readings: the word three times each (the best scores) and the tag `old`. */
const old: string[] = [];
/** Ada's four newer readings: the word once, among 3, 1, 5 and 2 filler words, so their scores differ and are not in date order. */
const newer: string[] = [];

interface Page {
  items: { id: string }[];
  next_cursor: string | null;
}

async function make(c: TestClient, question: string, occurred_at: string, tags: string[] = []) {
  const d = await c.ok<ReadingDetail>(
    c.post('/api/readings', threeCard({ question, context_notes: '', tags, occurred_at })),
    201,
  );
  return d.reading.id;
}

const url = (q: string, limit: number, extra = '', cursor?: string | null) =>
  `/api/readings?q=${encodeURIComponent(q)}&limit=${limit}${extra}${cursor ? `&cursor=${cursor}` : ''}`;
const get = (c: TestClient, path: string) => c.ok<Page>(c.get(path));

/** Every page of `q` at `limit` per page, concatenated. */
async function paged(c: TestClient, q: string, limit: number, extra: string): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | null = null;
  for (let pages = 0; pages < 30; pages++) {
    const p: Page = await get(c, url(q, limit, extra, cursor));
    ids.push(...p.items.map((r) => r.id));
    cursor = p.next_cursor;
    if (!cursor) return ids;
  }
  throw new Error('the cursor never ended');
}

beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  ada = s.client;
  await ada.setup('Ada');
  bea = await s.addUser({ name: 'Bea' });
  for (const day of ['01', '02', '03'])
    old.push(await make(ada, `${W} ${W} ${W}`, `2026-01-${day}T10:00:00+08:00`, ['old']));
  for (const [i, fillers] of [3, 1, 5, 2].entries())
    newer.push(
      await make(ada, `${W}${' pad'.repeat(fillers)}`, `2026-02-0${i + 1}T10:00:00+08:00`),
    );
  // another account's readings are the newest of all and the best scored: they must use up none of Ada's cap
  for (let i = 1; i <= 6; i++)
    await make(bea, `${W} ${W} ${W} ${W}`, `2026-03-0${i}T10:00:00+08:00`);
}, 120_000);
afterAll(() => s.close());

describe('the cap of the relevance order', () => {
  // the newer ones by score: one filler beats two beats three beats five
  const byScore = () => [newer[1], newer[3], newer[0], newer[2]];

  it.skipIf(!pgOnly)(
    'PostgreSQL ranks the newest matches only: older ones with better scores are not returned in relevance order',
    async () => {
      expect((await get(ada, url(W, 100, '&sort=relevance'))).items.map((r) => r.id)).toEqual(
        byScore(),
      );
      for (const limit of [1, 2, 3, 4])
        expect(await paged(ada, W, limit, '&sort=relevance'), `limit ${limit}`).toEqual(byScore());
    },
  );

  it.skipIf(!pgOnly)(
    'PostgreSQL: the last page has no next cursor, and a page past the cap is empty',
    async () => {
      const first = await get(ada, url(W, 2, '&sort=relevance'));
      expect(first.items).toHaveLength(2);
      expect(first.next_cursor).toBeTruthy();
      const second = await get(ada, url(W, 2, '&sort=relevance', first.next_cursor));
      expect(second.items).toHaveLength(2);
      expect(second.next_cursor).toBeNull(); // four candidates and four shown: nothing is claimed beyond the cap
      // the cursor is the server's own, base64url JSON: move its offset to the cap, and past it
      const made = JSON.parse(Buffer.from(first.next_cursor ?? '', 'base64url').toString('utf8'));
      for (const o of [CAP, CAP + 1, 1000]) {
        const moved = Buffer.from(JSON.stringify({ ...made, o })).toString('base64url');
        const past = await get(ada, url(W, 2, '&sort=relevance', moved));
        expect(past.items, `offset ${o}`).toEqual([]);
        expect(past.next_cursor, `offset ${o}`).toBeNull();
      }
    },
  );

  it('the date sorts page through every match, capped or not', async () => {
    for (const sort of ['occurred_desc', 'occurred_asc'] as const) {
      const ids = await paged(ada, W, 3, `&sort=${sort}`);
      expect(ids, sort).toHaveLength(7);
      expect(new Set(ids), sort).toEqual(new Set([...old, ...newer]));
    }
  });

  it.skipIf(!pgOnly)(
    'PostgreSQL takes the cap after every filter: newer readings that fail a filter use up none of it',
    async () => {
      // the three `old` readings are the OLDEST matches, so a cap taken before the tag filter would leave none of them
      const ids = await paged(ada, W, 100, '&sort=relevance&tags=old');
      expect(ids).toHaveLength(3);
      expect(new Set(ids)).toEqual(new Set(old));
    },
  );

  it.skipIf(!pgOnly)(
    'PostgreSQL: another account, with newer and better matches, uses up none of the cap (P7)',
    async () => {
      expect(await paged(ada, W, 100, '&sort=relevance')).toEqual(byScore());
      expect(await paged(bea, W, 100, '&sort=relevance')).toHaveLength(CAP); // six matches: the newest four
    },
  );

  it.skipIf(pgOnly)('SQLite ranks every match with bm25, with no cap', async () => {
    const ids = await paged(ada, W, 3, '&sort=relevance');
    expect(ids).toHaveLength(7);
    expect(new Set(ids)).toEqual(new Set([...old, ...newer]));
    expect(await paged(bea, W, 3, '&sort=relevance')).toHaveLength(6);
  });
});
