// History bundles (SPEC §10.1, P7): only the readings the person's filter selects may leave.
import type { BundleRender, ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let anchor: string;

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  const make = async (question: string) =>
    (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard({ question, tags: [] })), 201))
      .reading.id;
  anchor = await make('Anchor reading');
  await make('Will the lighthouse beacon hold?');
  await make('Private garden river question');
}, 60_000);
afterAll(() => s.close());

const history = async (history_filter: Record<string, unknown>) =>
  (
    await c.ok<BundleRender>(
      c.post(`/api/readings/${anchor}/bundle-preview`, { variant: 'history', history_filter }),
    )
  ).markdown;

describe('history bundle filter', () => {
  it('applies the text query, so unmatched readings never leave', async () => {
    const md = await history({ q: 'lighthouse' });
    expect(md).toContain('lighthouse beacon');
    expect(md).not.toContain('garden river');
    const none = await history({ q: 'nothing-matches-this' });
    expect(none).not.toContain('lighthouse beacon');
    expect(none).not.toContain('garden river');
    const exp = await c.ok<{ content: string }>(
      c.post(`/api/readings/${anchor}/exports`, {
        destination: 'clipboard',
        format: 'markdown_json',
        variant: 'history',
        history_filter: { q: 'lighthouse' },
      }),
      201,
    );
    expect(exp.content).not.toContain('garden river');
  });
});
