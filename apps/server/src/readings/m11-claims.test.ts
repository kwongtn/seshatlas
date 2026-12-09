// M11.0 check-then-write race on the search row of a reading (c3 H-H4b-03, H-H4b-04; review C-1). `reindexReading` deletes the
// reading's FTS5 row and, some reads later, inserts the new one. Before M11 that was one synchronous stretch. Now two reindexes
// of one reading that start together interleave (A.DELETE, B.DELETE, A.INSERT, B.INSERT) and FTS5 refuses the second row with
// the same rowid: the request answers 500. The fix is one transaction (a savepoint under a caller's) around the whole function.
import type { SearchResult } from '@seshatlas/core';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
beforeAll(async () => {
  s = await testServer();
  await s.client.setup('Ada');
}, 60_000);
afterAll(() => s.close());

const WORD = 'wombatine';
const hits = async (q: string) =>
  (await s.client.ok<SearchResult>(s.client.get(`/api/search?q=${encodeURIComponent(q)}`))).readings
    .items;

it('H-H4b-03: interpretations of one reading deleted together all answer 200 and leave its search row current', async () => {
  const c = s.client;
  const made = await c.ok<{ reading: { id: string } }>(
    c.post('/api/readings', threeCard({ question: 'fts claims' })),
    201,
  );
  const rid = made.reading.id;
  const ids: string[] = [];
  for (const n of [1, 2, 3, 4, 5, 6]) {
    const made = await c.ok<{ interpretation: { id: string } }>(
      c.post(`/api/readings/${rid}/interpretations`, {
        channel: 'manual',
        body_markdown: `${WORD} ${n}`,
      }),
      201,
    );
    ids.push(made.interpretation.id);
  }
  expect((await hits(WORD)).map((r) => r.id)).toEqual([rid]);
  const answers = await Promise.all(ids.map((id) => c.delete(`/api/interpretations/${id}`)));
  expect(answers.map((r) => r.status)).toEqual(ids.map(() => 200));
  // every body is gone from the index: the last reindex read the committed state
  expect(await hits(WORD)).toEqual([]);
  expect((await hits('claims')).map((r) => r.id)).toEqual([rid]);
});
