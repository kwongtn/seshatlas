// One account's stored reader that PostgreSQL's jsonb refuses must not fail another account's entity pages (review of the port, B1).
// `readingIdsOf` and `readingCounts` (entities/store.ts) read `readings.reader` through `jsonAt`, which casts the text to jsonb on
// PostgreSQL for every row the query reads, and a document with an escaped NUL or an unpaired surrogate escape in a string fails that
// cast and with it the whole query. Both read the entity owner's readings only (an equality on `user_id`), so the pages of an
// account whose own readings are sound answer whatever another account holds. The poisoned text is written by a raw statement
// because the JSON codec no longer writes it: it stands for a row that is already stored (a database carried over, an older server).
// What each backend proves: on PostgreSQL (`server-pg`) a `user_id` condition removed from the reader arm of either query fails the
// owner's pages with a 22P0x error. SQLite casts nothing and takes both documents, so the poison fails nothing there; what pins the
// account scope on both backends is the third account, which owns no reading and so must find none of the entity's (any arm).
import type { EntityDetail, EntitySummary, EntityView, ReadingDetail } from '@seshatlas/core';
import { sql } from 'drizzle-orm';
import { unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { backend } from '../db/backend.js';
import { jsonAt } from '../db/fragments.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { readingCounts, readingIdsOf } from './store.js';

let s: TestServer;
let a: TestClient; // holds the poisoned reading, and no entity
let b: TestClient & { readonly userId: string }; // the entity and the readings that name it
let c: TestClient & { readonly userId: string }; // owns no reading
let pal: EntityView;
let poisoned: string; // account A's reading
const named: Record<'querent' | 'reader' | 'mention' | 'trashed', string> = {
  querent: '',
  reader: '',
  mention: '',
  trashed: '',
};
const live = () => [named.querent, named.reader, named.mention].sort();

beforeAll(async () => {
  s = await testServer();
  a = s.client;
  await a.setup('Ada');
  b = await s.addUser({ name: 'Bea' });
  c = await s.addUser({ name: 'Cy' });
  pal = await b.ok<EntityView>(b.post('/api/entities', { type: 'person', name: 'Pal' }), 201);
  const post = async (o: Record<string, unknown>) =>
    (await b.ok<ReadingDetail>(b.post('/api/readings', threeCard({ tags: [], ...o })), 201)).reading
      .id;
  const self = { type: 'entity', id: pal.id };
  named.querent = await post({ querent: self });
  named.reader = await post({ reader: self });
  named.mention = await post({ mentions: [pal.id] });
  named.trashed = await post({ querent: self }); // listed by readingIdsOf, never counted
  await b.ok(b.delete(`/api/readings/${named.trashed}`));
  // a live reading of account A (not trashed: the reader arm of readingCounts tests `deleted_at` first): its reader is poisoned below
  poisoned = (await a.ok<ReadingDetail>(a.post('/api/readings', threeCard({ tags: [] })), 201))
    .reading.id;
}, 120_000);
afterAll(() => s.close());

/** The reader column of A's reading, as the six ASCII characters of an escape inside the JSON text (a raw write: no codec). */
async function poison(bad: string): Promise<void> {
  const text = `{"type":"anonymous","label":"x${bad}y"}`;
  await s.ctx.db.rawExec(sql`UPDATE readings SET reader = ${text} WHERE id = ${poisoned}`);
  const stored = await s.ctx.db.rawRow<{ reader: string }>(
    sql`SELECT reader FROM readings WHERE id = ${poisoned}`,
  );
  expect(stored?.reader).toBe(text); // the escape is stored as written, not as the character it names
  // the poison is live where the cast runs: the one fragment both queries use refuses A's row on PostgreSQL, answers on SQLite
  const cast = s.ctx.db.rawRows(
    sql`SELECT ${jsonAt(sql`r.reader`, 'id')} AS id FROM readings r WHERE r.id = ${poisoned}`,
  );
  if (backend === 'pg')
    await expect(cast).rejects.toMatchObject({ code: expect.stringMatching(/^22P0[25]$/) });
  else await expect(cast).resolves.toEqual([{ id: null }]);
}

describe.each([
  ['an unpaired surrogate escape', '\\ud800'],
  ['an escaped NUL', '\\u0000'],
])("another account's reader label holds %s", (_what, bad) => {
  beforeAll(() => poison(bad));

  it("finds the entity's readings and counts the live ones, for the account that owns them", async () => {
    expect((await readingIdsOf(s.ctx.db, b.userId, pal.id)).sort()).toEqual(
      [...live(), named.trashed].sort(),
    );
    expect((await readingCounts(s.ctx.db, b.userId, [pal.id])).get(pal.id)).toBe(3);
  });

  it("finds none of them for an account that owns no reading: the readings read are the owner's", async () => {
    expect(await readingIdsOf(s.ctx.db, c.userId, pal.id)).toEqual([]);
    expect((await readingCounts(s.ctx.db, c.userId, [pal.id])).size).toBe(0);
  });

  it('answers the entity list, the entity page, the export and the transfer list', async () => {
    const list = await b.ok<{ items: EntitySummary[] }>(b.get('/api/entities'));
    expect(list.items.map((e) => [e.id, e.reading_count])).toEqual([[pal.id, 3]]);
    const page = await b.ok<EntityDetail>(b.get(`/api/entities/${pal.id}`));
    expect(page.reading_count).toBe(3);
    expect(page.readings.items.map((r) => r.id).sort()).toEqual(live());
    const zip = await b.get(`/api/entities/${pal.id}/export`);
    expect(zip.status).toBe(200);
    const files = Object.keys(unzipSync(new Uint8Array(await zip.arrayBuffer())));
    expect(files.filter((f) => f.startsWith('readings/'))).toHaveLength(4); // the trashed reading travels, as in the mirror
    const related = await b.ok<{ readings: number }>(
      b.get(`/api/entities/${pal.id}/transfer/related`),
    );
    expect(related.readings).toBe(3);
  });

  it("reindexes the entity's readings when its names change and when it is trashed and restored", async () => {
    await b.ok(b.patch(`/api/entities/${pal.id}`, { name: 'Pal Pat' }));
    await b.ok(b.delete(`/api/entities/${pal.id}`));
    await b.ok(b.post(`/api/entities/${pal.id}/restore`));
  });
});
