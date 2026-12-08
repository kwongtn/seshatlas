// sqlite-only: raw SQLite handle (sqliteClient)
// Opt-in: SESHATLAS_PERF=1 corepack pnpm exec vitest run --project server src/perf
// SPEC §14.6 targets: 10 000 readings / 100 000 placements, search p95 < 200 ms, bundle < 300 ms.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { type TestServer, testServer } from '../test/harness.js';
import { seedReadings } from './seed.js';

const ON = process.env.SESHATLAS_PERF === '1';
const N = Number(process.env.SESHATLAS_PERF_READINGS ?? 10_000);
let s: TestServer;

function p95(samples: number[]): number {
  const sorted = [...samples].sort((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)] ?? 0);
}

async function time(fn: () => Promise<Response>): Promise<number> {
  const t = performance.now();
  const res = await fn();
  await res.arrayBuffer();
  expect(res.status).toBeLessThan(300);
  return performance.now() - t;
}

describe.skipIf(!ON)(`performance with ${N} readings`, () => {
  beforeAll(async () => {
    s = await testServer();
    await s.client.setup();
    const userId = sqliteClient(s.ctx.db).prepare('SELECT id FROM users').get() as { id: string };
    const seeded = await seedReadings(s.ctx, userId.id, N);
    console.log(
      `seeded ${seeded.readings} readings / ${seeded.placements} placements in ${seeded.ms} ms`,
    );
    sqliteClient(s.ctx.db).pragma('optimize');
  }, 600_000);
  afterAll(() => s?.close());

  it('searches within the p95 target', async () => {
    const queries = [
      'lighthouse',
      'garden river',
      '工作',
      '新工作',
      '压力很大',
      'Tower',
      '星币',
      'ok',
      'patience courage',
      'xyzzy',
    ];
    const filters = ['', '&tags=work', '&canonical=tarot:major:16', '&kind=daily_draw'];
    const samples: number[] = [];
    for (let round = 0; round < 3; round++)
      for (const q of queries) {
        samples.push(await time(() => s.client.get(`/api/search?q=${encodeURIComponent(q)}`)));
        for (const f of filters)
          samples.push(
            await time(() => s.client.get(`/api/readings?q=${encodeURIComponent(q)}${f}`)),
          );
      }
    const list: number[] = [];
    for (const f of [
      '',
      '?tags=love',
      '?canonical=tarot:major:13',
      '?orientation_key=reversed&deck_id=rws-1909',
      '?has_photo=false&from=2025-01-01T00:00:00Z',
    ])
      for (let i = 0; i < 5; i++) list.push(await time(() => s.client.get(`/api/readings${f}`)));
    console.log(
      `search p95 ${p95(samples)} ms over ${samples.length} requests; list p95 ${p95(list)} ms`,
    );
    expect(p95(samples)).toBeLessThan(200);
    expect(p95(list)).toBeLessThan(200);
  }, 300_000);

  it('renders bundles within the target', async () => {
    const ids = (
      sqliteClient(s.ctx.db)
        .prepare('SELECT id FROM readings ORDER BY seq DESC LIMIT 20')
        .all() as {
        id: string;
      }[]
    ).map((r) => r.id);
    const samples: number[] = [];
    for (const id of ids)
      samples.push(
        await time(() =>
          s.client.post(`/api/readings/${id}/bundle-preview`, { toggles: { history: 20 } }),
        ),
      );
    console.log(`bundle p95 ${p95(samples)} ms over ${samples.length} renders (history 20)`);
    expect(p95(samples)).toBeLessThan(300);
  }, 120_000);

  it('computes statistics and serves entity routes', async () => {
    const c = s.client;
    const people: string[] = [];
    for (let i = 0; i < 200; i++)
      people.push(
        (
          await c.ok<{ id: string }>(
            c.post('/api/entities', {
              type: 'person',
              name: `Person ${i} Tan`,
              aliases: [`P${i}x`],
            }),
            201,
          )
        ).id,
      );
    // Every 10th reading mentions the first person (bypassing the write path: perf data only).
    const db = sqliteClient(s.ctx.db);
    const target = people[0] ?? '';
    db.prepare(
      `INSERT INTO reading_mentions (reading_id, entity_id, position)
       SELECT id, ?, 0 FROM readings WHERE seq % 10 = 0`,
    ).run(target);
    const stats: number[] = [];
    for (const q of [
      '',
      '?granularity=iso_week',
      '?tags=work',
      `?querent=${target}`,
      '?from=2025-01-01T00:00:00Z',
    ])
      for (let i = 0; i < 4; i++) stats.push(await time(() => c.get(`/api/stats${q}`)));
    const ent: number[] = [];
    for (const q of ['Per', 'Person 1', 'p19', 'tan', '']) {
      ent.push(await time(() => c.get(`/api/entity-suggestions?q=${encodeURIComponent(q)}`)));
      ent.push(await time(() => c.get(`/api/entities?q=${encodeURIComponent(q || 'Tan')}`)));
    }
    for (let i = 0; i < 5; i++) ent.push(await time(() => c.get(`/api/entities/${target}`)));
    console.log(
      `stats p95 ${p95(stats)} ms over ${stats.length} requests; entity routes p95 ${p95(ent)} ms over ${ent.length}`,
    );
    expect(p95(ent)).toBeLessThan(200);
  }, 300_000);
});
