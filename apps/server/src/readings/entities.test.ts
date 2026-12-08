// sqlite-only: raw SQLite handle (sqliteClient)
// The reading write path with entities (IMPLEMENTATION §5.3, SPEC §9): references checked, `@` mentions
// kept from text and manual adds, names in search, context snapshots computed in the reading's tz.
import type {
  ContextPreview,
  EntityView,
  ReadingContext,
  ReadingDetail,
  RouteResponse,
  SearchResult,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../config.js';
import { sqliteClient } from '../db/sqlite.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

type ReadingPage = RouteResponse<'GET /api/readings'>;

let s: TestServer;
let c: TestClient;
let alex: EntityView;
let lh: EntityView;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  alex = await c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name: 'Alex Tan', aliases: ['Alex'] }),
    201,
  );
  lh = await c.ok<EntityView>(
    c.post('/api/entities', { type: 'project', name: 'Project Lighthouse', aliases: ['灯塔'] }),
    201,
  );
}, 60_000);
afterAll(() => s.close());

async function problem(res: Response, status: number) {
  expect(res.status).toBe(status);
  return (await res.json()) as { code: string; errors?: { code: string; pointer?: string }[] };
}
const create = (o: Record<string, unknown>) =>
  c.ok<ReadingDetail>(c.post('/api/readings', threeCard(o)), 201);
const ids = (p: ReadingPage) => p.items.map((r) => r.id);

describe('readings with entities', () => {
  it('accepts an entity querent and reader and names the querent in detail and list', async () => {
    const r = await create({
      querent: { type: 'entity', id: alex.id },
      reader: { type: 'entity', id: lh.id },
    });
    expect(r.querent_name).toBe('Alex Tan');
    const list = await c.ok<ReadingPage>(c.get(`/api/readings?querent=${alex.id}`));
    expect(list.items[0]).toMatchObject({ id: r.reading.id, querent_name: 'Alex Tan' });
    expect(ids(await c.ok(c.get(`/api/readings?entity_id=${lh.id}`)))).toContain(r.reading.id);
  });

  it('refuses unknown and trashed entities with a pointer to the field', async () => {
    const bad = await problem(
      await c.post(
        '/api/readings',
        threeCard({
          querent: { type: 'entity', id: '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e' },
          mentions: ['0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6f'],
        }),
      ),
      422,
    );
    expect(bad).toMatchObject({ code: 'REFERENCE_INVALID' });
    expect(bad.errors?.map((e) => [e.code, e.pointer])).toEqual([
      ['ENTITY_UNKNOWN', '/body/querent/id'],
      ['ENTITY_UNKNOWN', '/body/mentions/0'],
    ]);
    const gone = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'pet', name: 'Gone Cat' }),
      201,
    );
    await c.ok(c.delete(`/api/entities/${gone.id}`));
    await problem(await c.post('/api/readings', threeCard({ mentions: [gone.id] })), 422);
  });

  it('keeps @mentions from the text plus manual adds; renaming never rewrites the text', async () => {
    const r = await create({
      question: 'Will @Alex Tan join? 我和@灯塔团队',
      context_notes: 'cc me@alex.example',
      mentions: [lh.id],
    });
    expect(r.reading.mentions).toEqual([lh.id, alex.id]);
    const found = async (q: string) =>
      ids(await c.ok<ReadingPage>(c.get(`/api/readings?q=${encodeURIComponent(q)}`)));
    await c.ok(c.patch(`/api/entities/${alex.id}`, { name: 'Alexander Tan', aliases: ['Xander'] }));
    const after = await c.ok<ReadingDetail>(c.get(`/api/readings/${r.reading.id}`));
    expect(after.reading.question).toBe('Will @Alex Tan join? 我和@灯塔团队');
    expect(after.reading.mentions).toEqual([lh.id, alex.id]);
    expect(await found('Xander')).toContain(r.reading.id); // the entity's names are searchable
    const hit = await c.ok<SearchResult>(c.get('/api/search?q=Xander'));
    expect(hit.readings.items[0]?.snippet).toMatchObject({ field: 'entities' });
    // A trashed entity's names leave reading search; the reading still lists it and stays editable.
    await c.ok(c.delete(`/api/entities/${alex.id}`));
    expect(await found('Xander')).not.toContain(r.reading.id);
    await c.ok(
      c.patch(`/api/readings/${r.reading.id}`, { expected_revision: 1, tags: ['still-editable'] }),
    );
    await c.ok(c.post(`/api/entities/${alex.id}/restore`));
    expect(await found('Xander')).toContain(r.reading.id);
    expect(ids(await c.ok(c.get(`/api/readings?mentions_entity_id=${alex.id}`)))).toContain(
      r.reading.id,
    );
  });
});

describe('context snapshots', () => {
  it('computes lunar and moon at save time in the reading tz and recomputes when stale', async () => {
    const r = await create({ occurred_at: '2026-02-17T12:00:00+08:00' });
    const snaps = r.reading.context_snapshots;
    expect(snaps.map((x) => x.provider_id)).toEqual(['lunar', 'moon']);
    expect(snaps[0]).toMatchObject({ provider_version: '1.0', as_of: '2026-02-17T12:00:00+08:00' });
    expect(snaps[0]?.payload).toMatchObject({ date: { month_name: '正月' } });
    expect(snaps[0]?.rendered_text.en).toMatch(/Computed by lunar v1\.0\. This is a calculation/);
    const ctx = await c.ok<ReadingContext>(c.get(`/api/readings/${r.reading.id}/context`));
    expect(ctx).toEqual({ providers: ['lunar', 'moon'], snapshots: snaps });
    const forced = await c.ok<ReadingContext>(
      c.post(`/api/readings/${r.reading.id}/context/recompute`),
    );
    expect(forced.snapshots.map((x) => x.input_hash)).toEqual(snaps.map((x) => x.input_hash));
    expect(forced.snapshots[0]?.id).not.toBe(snaps[0]?.id);
    // A changed setting that the lunar provider reads makes its snapshot stale.
    const settings = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    const { ics_feed_url: _i, updated_at: _u, providers, ...doc } = settings;
    expect(providers).toEqual(['lunar', 'moon']);
    await c.ok(c.put('/api/settings', { ...doc, late_zi_next_day: true }));
    const late = await c.ok<ReadingContext>(c.get(`/api/readings/${r.reading.id}/context`));
    expect(late.snapshots[0]?.input_hash).not.toBe(snaps[0]?.input_hash);
    expect(late.snapshots[1]?.input_hash).toBe(snaps[1]?.input_hash); // moon ignores it
    await c.ok(c.put('/api/settings', { ...doc, late_zi_next_day: false }));
    const moved = await c.ok<ReadingDetail>(
      c.patch(`/api/readings/${r.reading.id}`, {
        expected_revision: 1,
        occurred_at: '2025-01-29T12:00:00+08:00',
      }),
    );
    expect(moved.reading.context_snapshots[0]?.payload).toMatchObject({ ganzhi: { year: '乙巳' } });
  });

  it('previews without storing anything and checks the offset', async () => {
    const before = sqliteClient(s.ctx.db)
      .prepare('SELECT count(*) AS n FROM context_snapshots')
      .get();
    const p = await c.ok<ContextPreview>(
      c.get('/api/context?datetime=2026-02-17T12:00:00%2B08:00&tz=Asia/Kuala_Lumpur'),
    );
    expect(p.snapshots.map((x) => x.provider_id)).toEqual(['lunar', 'moon']);
    expect('id' in (p.snapshots[0] ?? {})).toBe(false);
    expect(
      sqliteClient(s.ctx.db).prepare('SELECT count(*) AS n FROM context_snapshots').get(),
    ).toEqual(before);
    const bad = await problem(
      await c.get('/api/context?datetime=2026-02-17T12:00:00Z&tz=Asia/Kuala_Lumpur'),
      422,
    );
    expect(bad.errors?.[0]?.code).toBe('OFFSET_TZ_MISMATCH');
  });

  it('follows SESHATLAS_PROVIDERS and refuses unknown providers at boot', async () => {
    const moonOnly = await testServer({ SESHATLAS_PROVIDERS: 'moon' });
    try {
      await moonOnly.client.setup();
      const r = await moonOnly.client.ok<ReadingDetail>(
        moonOnly.client.post('/api/readings', threeCard()),
        201,
      );
      expect(r.reading.context_snapshots.map((x) => x.provider_id)).toEqual(['moon']);
    } finally {
      await moonOnly.close();
    }
    expect(() => loadConfig({ SESHATLAS_ENV: 'test', SESHATLAS_PROVIDERS: 'lunar,tarot' })).toThrow(
      /SESHATLAS_PROVIDERS/,
    );
    expect(loadConfig({ SESHATLAS_ENV: 'test', SESHATLAS_PROVIDERS: '' }).providers).toEqual([]);
  });
});
