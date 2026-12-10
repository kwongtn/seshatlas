// The tag list and the tag part of global search (search/routes.ts `tagCounts`), on the backend this project runs (SQLite in `server`,
// PostgreSQL 19 in `server-pg`): tags with the number of live readings that carry them, optionally only those whose name contains a text.
// Two things are pinned here on both backends: the "contains" test is a literal substring of the folded names (search/routes.ts, never a LIKE
// pattern: `_` and `%` mean themselves), and PostgreSQL wants the GROUP BY to name the whole key (user_id, name) for the colour and
// description to follow. The function is called directly; search/tag-fold.test.ts proves the fold through `/api/search`.
import type { ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { users } from '../db/schema.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { tagCounts } from './routes.js';

let s: TestServer;
let c: TestClient;
let me: string;

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  me = (await s.ctx.db.row(s.ctx.db.select({ id: users.id }).from(users)))?.id as string;
  const make = (tags: string[]) =>
    c.ok<ReadingDetail>(c.post('/api/readings', threeCard({ tags })), 201);
  await make(['work', 'network']);
  await make(['work']);
  await make(['a_b', 'axb', '工作']);
  const trashed = await make(['work', 'ghost']); // a trashed reading counts for nothing, and a tag only it carries is not listed
  await c.ok(c.delete(`/api/readings/${trashed.reading.id}`));
}, 60_000);
afterAll(() => s.close());

const counts = async (contains?: string) =>
  (await tagCounts(s.ctx, me, contains)).map((t) => [t.name, t.count]);

describe('tagCounts', () => {
  it('lists the tags of live readings, most used first, then by name, with their colour and description', async () => {
    expect(await counts()).toEqual([
      ['work', 2],
      ['a_b', 1],
      ['axb', 1],
      ['network', 1],
      ['工作', 1],
    ]);
    expect((await tagCounts(s.ctx, me))[0]).toEqual({
      name: 'work',
      color: null,
      description: null,
      count: 2,
    });
    expect(await c.ok(c.get('/api/tags'))).toEqual(await tagCounts(s.ctx, me));
  });

  it('keeps the tags whose name contains the text: a literal substring, folded, never a pattern', async () => {
    expect(await counts('or')).toEqual([
      ['work', 2],
      ['network', 1],
    ]);
    expect(await counts('WORK')).toEqual([
      ['work', 2],
      ['network', 1],
    ]);
    expect(await counts('_')).toEqual([['a_b', 1]]); // LIKE would match 'axb' too
    expect(await counts('%')).toEqual([]);
    expect(await counts('工')).toEqual([['工作', 1]]);
    expect(await counts('nothing')).toEqual([]);
  });

  it('reads a U+0000 in the text as absent: PostgreSQL text holds none (22021), so the needle is cleaned before it is bound', async () => {
    const plain = await counts('wor');
    expect(plain).toEqual([
      ['work', 2],
      ['network', 1],
    ]);
    for (const nul of ['w\u0000or', 'wor\u0000', '\u0000wor', 'w\u0000o\u0000r\u0000'])
      expect(await counts(nul), 'a NUL in the needle').toEqual(plain);
    expect(await counts('\u0000')).toEqual([]); // only NULs folds to nothing, and nothing to look for names no tag (it is not '': that lists them all)
  });
});
