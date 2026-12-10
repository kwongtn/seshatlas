// search_readings under a redaction profile (mcp/tools-readings.ts): the database finds the rows, and every word must then also occur in
// the REDACTED text, compared as the search compares (folded: case, accents, width), so a plain spelling finds an accented word there too.
import type { ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { backend } from '../db/backend.js';
import { type TestServer, testServer, threeCard } from '../test/harness.js';
import { ALL_SCOPES, callTool, localToken, parse } from './testing.js';

let s: TestServer;
let token: string;
let id: string;

beforeAll(async () => {
  s = await testServer();
  await s.client.setup('Ada');
  id = (
    await s.client.ok<ReadingDetail>(
      s.client.post(
        '/api/readings',
        threeCard({ question: 'A quiet Café by the sea', context_notes: '', tags: [] }),
      ),
      201,
    )
  ).reading.id;
  // a local token's profile defaults to pseudonymize: the words are checked against the redacted text
  token = (await localToken(s.client, { name: 'fold', scopes: ALL_SCOPES })).token;
}, 60_000);
afterAll(() => s.close());

const found = async (query: string) => {
  const r = await callTool(s.app, token, 'search_readings', { query });
  expect(r.isError, r.text).toBe(false);
  return parse<{ items: { id: string }[] }>(r.text).items.map((i) => i.id);
};

describe('search_readings with redaction on', () => {
  it('finds an accented word by its plain spelling, in any case', async () => {
    for (const q of ['cafe', 'CAFÉ', 'café quiet'] as const)
      expect(await found(q), q).toEqual([id]);
    expect(await found('cafe nowhere')).toEqual([]); // every word must match
  });

  it.skipIf(backend !== 'pg')('PostgreSQL: and by its full-width spelling', async () => {
    expect(await found('ｃａｆｅ')).toEqual([id]);
  });
});
