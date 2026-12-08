// sqlite-only: raw SQLite handle (sqliteClient)
// M9 P7, D6, D14: what a session holds for the practitioner (fee, booking reference, client-visible summary) never
// reaches a bundle, an export, an MCP tool or resource, a statistic or the search. The owner's own screens do show it
// (so the canaries below are findable, and a pass is not an empty one).
import type {
  BundleRender,
  EntityView,
  ExportResult,
  ReadingDetail,
  StatsResult,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ALL_SCOPES, callTool, localToken, rpc } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { sqliteClient } from '../db/sqlite.js';

let s: TestServer;
let c: TestClient;
let id: string;
let token: string;

const QUESTION = 'Zorblax: should the studio move?';
const CANARIES = ['BOOKREFCANARY', 'SUMMARYCANARY', '98765.43', '98765'];
const SESSION = {
  duration_min: 60,
  mode: 'in_person',
  fee: 98765.43,
  currency: 'MYR',
  booking_ref: 'BOOKREFCANARY-1',
  client_visible_summary: 'SUMMARYCANARY for the client only',
};
const hasCanary = (text: string) => CANARIES.find((x) => text.includes(x));

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  const client = await c.ok<EntityView>(
    c.post('/api/entities', {
      type: 'person',
      name: 'Clara Client',
      aliases: ['Clara'],
      is_client: true,
    }),
    201,
  );
  await c.ok(c.post(`/api/entities/${client.id}/consent`, { llm_export: true }), 201);
  const r = await c.ok<ReadingDetail>(
    c.post(
      '/api/readings',
      threeCard({
        kind: 'session',
        question: QUESTION,
        querent: { type: 'entity', id: client.id },
        session: SESSION,
      }),
    ),
    201,
  );
  id = r.reading.id;
  await c.ok(
    c.post(`/api/readings/${id}/interpretations`, {
      channel: 'manual',
      body_markdown: 'Take the staged path.',
    }),
    201,
  );
  token = (
    await localToken(c, {
      scopes: ALL_SCOPES,
      redaction_profile: 'pseudonymize',
      can_see_clients: true,
    })
  ).token;
}, 60_000);
afterAll(() => s.close());

describe('the owner sees the session fields (the canaries are findable)', () => {
  it('detail has them; the list, summary and search do not', async () => {
    const detail = JSON.stringify(await c.ok(c.get(`/api/readings/${id}`)));
    for (const x of CANARIES) expect(detail, x).toContain(x);
    for (const path of ['/api/readings', `/api/search?q=Zorblax`, `/api/search?q=BOOKREFCANARY`]) {
      const text = JSON.stringify(await c.ok(c.get(path)));
      expect(hasCanary(text), path).toBeUndefined();
    }
    expect(JSON.stringify(await c.ok(c.get('/api/search?q=Zorblax')))).toContain(id);
  });
});

describe('no egress carries them', () => {
  it('bundles and exports of the session, in every variant', async () => {
    for (const body of [
      {},
      { variant: 'minimal' },
      { variant: 'full', redaction_profile: 'none' },
    ]) {
      const b = await c.ok<BundleRender>(c.post(`/api/readings/${id}/bundle-preview`, body));
      expect(b.markdown, JSON.stringify(body)).toContain('Zorblax'); // the session is in the bundle
      expect(hasCanary(JSON.stringify(b))).toBeUndefined();
    }
    for (const format of ['markdown', 'markdown_json', 'json'])
      for (const destination of ['clipboard', 'file']) {
        const e = await c.ok<ExportResult>(
          c.post(`/api/readings/${id}/exports`, { destination, format }),
          201,
        );
        expect(JSON.stringify(e), `${format} ${destination}`).toContain('Zorblax');
        expect(hasCanary(JSON.stringify(e)), `${format} ${destination}`).toBeUndefined();
      }
    // The export record keeps hashes and ids, not text.
    const rows = sqliteClient(s.ctx.db).prepare('SELECT * FROM export_records').all();
    expect(hasCanary(JSON.stringify(rows))).toBeUndefined();
  });

  it('the MCP tools and resources a connected app can call', async () => {
    const seen: string[] = [];
    const tool = async (name: string, args: Record<string, unknown> = {}) => {
      const r = await callTool(s.app, token, name, args);
      expect(r.status, name).toBe(200);
      seen.push(r.rpc.raw);
      return r.text;
    };
    expect(await tool('search_readings', { query: 'Zorblax' })).toContain(id);
    expect(
      await tool('get_reading', { reading_id: id, include: ['interpretations', 'followups'] }),
    ).toContain('Zorblax');
    expect(await tool('get_context_bundle', { reading_id: id })).toContain('Zorblax');
    await tool('get_context_bundle', {
      reading_id: id,
      toggles: { history: 10, entities: true, querent: true },
    });
    await tool('get_statistics');
    await tool('list_open_predictions', { until: '2027-12-31T00:00:00Z' });
    await tool('list_entities');
    for (const [method, params] of [
      ['resources/list', {}],
      ['resources/read', { uri: `seshatlas://readings/${id}` }],
      ['prompts/get', { name: 'tpl.standard-tarot', arguments: { reading_id: id } }],
    ] as const)
      seen.push((await rpc(s.app, token, method, params)).raw);
    expect(seen.join('\n')).toContain(id);
    expect(hasCanary(seen.join('\n'))).toBeUndefined();
  });

  it('the statistics count the session and say nothing of its fields', async () => {
    const stats = await c.ok<StatsResult>(c.get('/api/stats'));
    expect(stats.readings).toBeGreaterThanOrEqual(1);
    expect(hasCanary(JSON.stringify(stats))).toBeUndefined();
  });
});
