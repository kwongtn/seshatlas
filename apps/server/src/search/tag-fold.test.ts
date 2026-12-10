// The tags of a global search (search/routes.ts `tagCounts`, with the card hits beside them): the text typed and the tag names are folded
// the way search folds (ADR-0140: case, accents and width do not matter, no server locale), on both sides, whichever backend runs.
// tag-counts.test.ts pins the rest of the function: literal `_` and `%`, U+0000, the counts and the order.
import { foldForSearch, type ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let ada: TestClient;
let bea: TestClient;

beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  ada = s.client;
  await ada.setup('Ada');
  bea = await s.addUser({ name: 'Bea' });
  const make = (c: TestClient, tags: string[]) =>
    c.ok<ReadingDetail>(c.post('/api/readings', threeCard({ tags })), 201);
  await make(ada, ['Café Noir', 'señal']);
  await make(ada, ['café noir']);
  await make(bea, ['cafetera', 'señales']);
}, 60_000);
afterAll(() => s.close());

const tagsOf = async (c: TestClient, q: string) =>
  (
    await c.ok<{ tags: { name: string; count: number }[] }>(
      c.get(`/api/search?q=${encodeURIComponent(q)}`),
    )
  ).tags;

describe('the tags of a global search', () => {
  it('finds an accented tag by its plain spelling, in any case or width', async () => {
    for (const q of ['cafe', 'CAFÉ', 'ＣＡＦＥ noir', 'café', 'noir'])
      expect(await tagsOf(ada, q), q).toEqual([
        { name: 'café noir', color: null, description: null, count: 2 },
      ]);
    for (const q of ['senal', 'SEÑAL', 'ｓｅñａｌ'])
      expect(await tagsOf(ada, q), q).toEqual([
        { name: 'señal', color: null, description: null, count: 1 },
      ]);
    expect((await tagsOf(ada, 'cafe\u0000')).map((t) => t.name)).toEqual(['café noir']); // U+0000 is no part of a word
  });

  it('lists the asking account tags only', async () => {
    expect(await tagsOf(ada, 'cafetera')).toEqual([]);
    expect((await tagsOf(bea, 'cafe')).map((t) => t.name)).toEqual(['cafetera']);
    expect((await tagsOf(bea, 'senal')).map((t) => t.name)).toEqual(['señales']);
  });
});

describe('a query that folds to nothing', () => {
  const global = (c: TestClient, q: string) =>
    c.ok<{ readings: { items: unknown[] }; cards: unknown[]; tags: unknown[] }>(
      c.get(`/api/search?q=${encodeURIComponent(q)}`),
    );

  it('finds no reading, no card and no tag: nothing to look for is not everything', async () => {
    // a lone combining mark, a zero-width space, a soft hyphen, a variation selector: the fold removes each, and every text holds ''
    for (const q of ['\u0301', '\u200b', '\u00ad', '\ufe0f', '\u0301\u200b']) {
      expect(foldForSearch(q), 'the premise: this text folds to nothing').toBe('');
      const r = await global(ada, q);
      expect({ readings: r.readings.items, cards: r.cards, tags: r.tags }, q).toEqual({
        readings: [],
        cards: [],
        tags: [],
      });
    }
    // the same account does get cards and tags for a text that folds to something
    const real = await global(ada, 'pentacles');
    expect(real.cards.length).toBeGreaterThan(0);
    expect((await global(ada, 'cafe')).tags).toHaveLength(1);
  });
});
