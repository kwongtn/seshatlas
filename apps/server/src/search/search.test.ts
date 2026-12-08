import { newId, type ReadingDetail, type ReadingSummary, type SearchResult } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { interpretations } from '../db/schema.js';
import { reindexReading } from '../readings/store.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { ftsString, matchingRowids, snippet, tokenize } from './fts.js';

let s: TestServer;
let c: TestClient;
const ids: Record<string, string> = {};

async function make(key: string, overrides: Record<string, unknown>) {
  const d = await c.ok<ReadingDetail>(c.post('/api/readings', threeCard(overrides)), 201);
  ids[key] = d.reading.id;
  return d;
}

/*@m11*/async function addInterpretation(
  readingId: string,
  body: string,
  status: 'accepted' | 'pending' | 'rejected',
  deleted = false,
) {
  const now = '2026-10-31T18:00:00+08:00';
  await s.ctx.db.exec(s.ctx.db
    .insert(interpretations)
    .values({
      id: newId(),
      reading_id: readingId,
      reading_revision: 1,
      author: { type: 'llm', name: 'm', provider: 'local', model: 'm', client_id: null },
      author_type: 'llm',
      provider: 'local',
      channel: status === 'accepted' ? 'paste' : 'mcp',
      status,
      status_changed_at: null,
      body_markdown: body,
      structured: null,
      trailer_error: null,
      prompt_ref: null,
      export_record_id: null,
      language: 'en',
      rating: null,
      created_at: now,
      updated_at: now,
      deleted_at: deleted ? now : null,
    }));
  await reindexReading(s.ctx, s.ctx.db, readingId);
}

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  await make('english', {
    question: 'Will the lighthouse project ship before winter?',
    tags: ['work'],
  });
  await make('chinese', {
    question: '我想问塔罗关于新工作的事情',
    context_notes: '最近压力很大',
    tags: ['工作'],
  });
  await make('quotes', { question: 'What about "NEAR" OR *stars* -minus col:question?', tags: [] });
  await make('trashed', { question: 'A trashed lighthouse question', tags: [] });
  await c.ok(c.delete(`/api/readings/${ids.trashed}`));
  await make('p10', { question: 'Plain question', tags: [] });
  await addInterpretation(ids.p10 ?? '', 'accepted body mentions zephyr winds', 'accepted');
  await addInterpretation(ids.p10 ?? '', 'pending body mentions quokka', 'pending');
  await addInterpretation(ids.p10 ?? '', 'rejected body mentions axolotl', 'rejected');
  await addInterpretation(ids.p10 ?? '', 'deleted body mentions narwhal', 'accepted', true);
}, 60_000);
afterAll(() => s.close());

const search = (q: string) => c.ok<SearchResult>(c.get(`/api/search?q=${encodeURIComponent(q)}`));
const hits = async (q: string) => (await search(q)).readings.items.map((r) => r.id);

describe('full-text search', () => {
  it('finds English words, case-insensitively, and never trashed readings', async () => {
    expect(await hits('LIGHTHOUSE')).toEqual([ids.english]);
    expect(await hits('lighthouse winter')).toEqual([ids.english]);
    expect(await hits('lighthouse nothing-matches')).toEqual([]);
  });

  it('finds Chinese text with two-character and longer queries', async () => {
    expect(await hits('塔罗')).toEqual([ids.chinese]);
    expect(await hits('新工作')).toEqual([ids.chinese]);
    expect(await hits('压力')).toEqual([ids.chinese]);
    expect(await hits('工作 压力')).toEqual([ids.chinese]);
  });

  it('finds card names in every locale and tags', async () => {
    expect(await hits('星币八')).toHaveLength(4); // every live reading holds the three-card body
    expect(await hits('Eight of Pentacles')).toHaveLength(4);
    const r = await search('工作');
    expect(r.tags.map((t) => t.name)).toEqual(['工作']);
    const cards = await search('moon');
    expect(cards.cards.map((x) => x.card_ref)).toContain('rws-1909/major-18');
  });

  it('treats FTS5 syntax as literal text', async () => {
    for (const q of [
      '"NEAR"',
      '*stars*',
      'OR',
      'col:question',
      '"unbalanced',
      'a"b"c',
      'NEAR(a b)',
      '-minus',
      '^start',
      "' OR 1=1 --",
    ]) {
      const res = await c.get(`/api/search?q=${encodeURIComponent(q)}`);
      expect(res.status, q).toBe(200);
    }
    expect(await hits('"NEAR"')).toEqual([ids.quotes]);
    expect(await hits('*stars*')).toEqual([ids.quotes]);
    expect(await hits('col:question')).toEqual([ids.quotes]);
    expect(ftsString('a"b')).toBe('"a""b"');
    expect(tokenize('  ab  abc\u0000d ')).toEqual({ long: ['abcd'], short: ['ab'] });
    expect(matchingRowids('   ')).toBeUndefined();
  });

  it('searches accepted, non-deleted interpretation bodies only (P10)', async () => {
    expect(await hits('zephyr')).toEqual([ids.p10]);
    expect(await hits('quokka')).toEqual([]);
    expect(await hits('axolotl')).toEqual([]);
    expect(await hits('narwhal')).toEqual([]);
    const list = await c.ok<{ items: ReadingSummary[] }>(
      c.get('/api/readings?author_type=llm&provider=local'),
    );
    expect(list.items.map((r) => r.id)).toEqual([ids.p10]);
    expect(list.items[0]?.interpretation_count).toBe(1);
  });

  it('returns plain-text snippets with highlight offsets and pages by relevance', async () => {
    const r = await search('lighthouse');
    const sn = r.readings.items[0]?.snippet;
    expect(sn?.field).toBe('question');
    const [a, b] = sn?.highlights[0] ?? [0, 0];
    expect(sn?.text.slice(a, b).toLowerCase()).toBe('lighthouse');
    const zh = (await search('压力')).readings.items[0]?.snippet;
    expect(zh?.field).toBe('context_notes');
    expect(zh?.text.slice(zh.highlights[0]?.[0], zh.highlights[0]?.[1])).toBe('压力');
    const page = await c.ok<{ items: ReadingSummary[]; next_cursor: string | null }>(
      c.get('/api/readings?q=pentacles&sort=relevance&limit=2'),
    );
    expect(page.items).toHaveLength(2);
    const rest = await c.ok<{ items: ReadingSummary[] }>(
      c.get(`/api/readings?q=pentacles&sort=relevance&limit=2&cursor=${page.next_cursor}`),
    );
    expect(rest.items).toHaveLength(2);
    expect(new Set([...page.items, ...rest.items].map((r) => r.id)).size).toBe(4);
    expect(snippet('<b>x</b>', [['question', 'a <b>x</b> b']])?.text).toBe('a <b>x</b> b');
  });

  it('serves the card page for a canonical key and a card ref', async () => {
    const page = await c.ok<{
      total: number;
      orientations: { key: string; count: number }[];
      card: { card_ref: string };
    }>(c.get('/api/cards/tarot:swords:02'));
    expect(page.card.card_ref).toBe('rws-1909/swords-02');
    expect(page.total).toBe(4);
    expect(page.orientations).toContainEqual(
      expect.objectContaining({ key: 'reversed', count: 4 }),
    );
    const byRef = await c.ok<{ total: number }>(c.get('/api/cards/rws-1909%2Fswords-02'));
    expect(byRef.total).toBe(4);
    const tags = await c.ok<{ name: string; count: number }[]>(c.get('/api/tags'));
    expect(tags).toContainEqual(expect.objectContaining({ name: 'work', count: 1 }));
  });
});
