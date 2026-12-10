// Opt-in: how long a relevance search takes on the seeded journal (SPEC §14.6: 10 000 readings, search p95 under 200 ms), per length of
// query and with and without a filter, on either backend (ADR-0140 decision 7: PostgreSQL scores every candidate in TypeScript):
//   SESHATLAS_PERF=1 corepack pnpm exec vitest run --project server src/search/relevance-perf.test.ts --reporter=verbose
//   SESHATLAS_PERF=1 SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url) \
//     corepack pnpm exec vitest run --config vitest.pg.config.ts --maxWorkers=1 src/search/relevance-perf.test.ts --reporter=verbose
// SESHATLAS_PERF_READINGS sets the count (10 000), SESHATLAS_PERF_RUNS the timed requests per row (15). The seed is perf/seed.ts.
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { backend } from '../db/backend.js';
import { users } from '../db/schema.js';
import { seedReadings } from '../perf/seed.js';
import { type TestServer, testServer } from '../test/harness.js';
import { ftsRowids, RELEVANCE_CANDIDATES } from './fts.js';

const ON = process.env.SESHATLAS_PERF === '1';
const N = Number(process.env.SESHATLAS_PERF_READINGS ?? 10_000);
const RUNS = Number(process.env.SESHATLAS_PERF_RUNS ?? 15);
let s: TestServer;

/** The p-th percentile (nearest rank) of the samples, in ms. */
function pct(samples: number[], p: number): number {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1))] ?? 0;
}

/** Every account's candidates, unfiltered: how many rows a relevance order has to choose from for this text. */
async function hitsOf(q: string): Promise<number> {
  const f = ftsRowids('readings_fts', q);
  if (!f) return 0;
  const row = await s.ctx.db.rawRow<{ n: number | string }>(
    sql`SELECT count(*) AS n FROM (${f.sql}) f`,
  );
  return Number(row?.n);
}

async function time(path: string): Promise<number> {
  const t = performance.now();
  const res = await s.client.get(path);
  await res.arrayBuffer();
  expect(res.status, path).toBe(200);
  return performance.now() - t;
}

// What the seed writes: Latin words of one to ten letters, Chinese words, card names in every locale.
const CLASSES = {
  '1 character': ['e', 'a', '工', '家'],
  '2 characters': ['ok', 'an', '工作', '搬家'],
  '3 or more characters': ['lighthouse', 'garden river', '压力很大', 'patience courage'],
} as const;
const FILTERS = ['', '&tags=work', '&kind=daily_draw', '&canonical=tarot:major:16'] as const;
/** The list with each filter, and the global search (`/api/search`: the same list plus the card hits and the tag counts). */
const ROUTES = [
  ...FILTERS.map((f) => ({
    name: f || 'none',
    path: (q: string) => `/api/readings?q=${q}&sort=relevance&limit=30${f}`,
  })),
  { name: '/api/search', path: (q: string) => `/api/search?q=${q}` },
];

describe.skipIf(!ON)(`relevance search on ${N} readings`, () => {
  beforeAll(async () => {
    s = await testServer();
    await s.client.setup();
    const user = await s.ctx.db.row(s.ctx.db.select({ id: users.id }).from(users).limit(1));
    const seeded = await seedReadings(s.ctx, user?.id ?? '', N);
    console.log(`${backend}: seeded ${seeded.readings} readings in ${seeded.ms} ms`);
    await s.ctx.db.rawExec(backend === 'pg' ? sql`ANALYZE` : sql`PRAGMA optimize`);
  }, 3_600_000);
  afterAll(() => s?.close());

  it('stays under the p95 bar for every length of query', async () => {
    const lines: string[] = [];
    const worst: Record<string, number> = {};
    for (const [label, queries] of Object.entries(CLASSES)) {
      const pooled: number[] = [];
      for (const q of queries) {
        const hits = await hitsOf(q);
        for (const route of ROUTES) {
          const path = route.path(encodeURIComponent(q));
          await time(path); // one run to warm the plan and the caches
          const samples: number[] = [];
          for (let i = 0; i < RUNS; i++) samples.push(await time(path));
          pooled.push(...samples);
          lines.push(
            `${backend} | ${label.padEnd(20)} | ${q.padEnd(16)} | ${route.name.padEnd(26)} | ${String(hits).padStart(5)} hits | p50 ${pct(samples, 0.5).toFixed(1).padStart(6)} ms | p95 ${pct(samples, 0.95).toFixed(1).padStart(6)} ms`,
          );
        }
      }
      worst[label] = pct(pooled, 0.95);
    }
    console.log(`\n${lines.join('\n')}`);
    console.log(
      `\n${backend} pooled p95 per class: ${Object.entries(worst)
        .map(([k, v]) => `${k} ${v.toFixed(1)} ms`)
        .join(', ')}`,
    );
    for (const [label, v] of Object.entries(worst)) expect(v, label).toBeLessThan(200);
  }, 1_800_000);

  it('ranks the newest RELEVANCE_CANDIDATES matches of a broad query on PostgreSQL, and every match on SQLite', async () => {
    const hits = await hitsOf('e'); // a letter every reading holds
    let reached = 0;
    let cursor: string | null = null;
    do {
      const res = await s.client.get(
        `/api/readings?q=e&sort=relevance&limit=100${cursor ? `&cursor=${cursor}` : ''}`,
      );
      const page = (await res.json()) as { items: unknown[]; next_cursor: string | null };
      reached += page.items.length;
      cursor = page.next_cursor;
    } while (cursor);
    console.log(`${backend}: 'e' has ${hits} matches, relevance pages reach ${reached}`);
    expect(reached).toBe(backend === 'pg' ? Math.min(hits, RELEVANCE_CANDIDATES) : hits);
  }, 600_000);

  // The seed's documents are short (about 1 KB, an interpretation on every fifth reading). A journal that keeps long interpretations
  // (up to 200 KB each) moves far more text per candidate, which only PostgreSQL pays for (it scores in TypeScript): padded here, so
  // the same words are timed on the seed's documents, then on documents of about 4.7 KB, then of about 16.7 KB, with two filters. More
  // samples than the other rows (with 15 the p95 is the slowest one, and one slow request on a shared machine decides it).
  it.skipIf(backend !== 'pg')(
    'PostgreSQL: documents of several KB, as a journal with long interpretations has them',
    async () => {
      const lines: string[] = [];
      const broad: [string, number][] = [];
      const runs = Math.max(RUNS, 25);
      for (const pad of [0, 4_000, 12_000]) {
        if (pad) {
          await s.ctx.db.rawExec(
            sql`UPDATE readings_search SET doc = doc || chr(10) || repeat('the quiet harbour and the long road home ', ${Math.ceil(pad / 41)})`,
          );
          await s.ctx.db.rawExec(sql`ANALYZE readings_search`);
        }
        const avg = Number(
          (
            await s.ctx.db.rawRow<{ n: number | string }>(
              sql`SELECT avg(octet_length(doc)) AS n FROM readings_search`,
            )
          )?.n,
        );
        for (const q of ['e', 'an', 'lighthouse', '压力很大']) {
          for (const f of ['', '&tags=work', '&kind=daily_draw']) {
            const path = `/api/readings?q=${encodeURIComponent(q)}&sort=relevance&limit=30${f}`;
            await time(path);
            const samples: number[] = [];
            for (let i = 0; i < runs; i++) samples.push(await time(path));
            const p95 = pct(samples, 0.95);
            lines.push(
              `pg | documents of ${Math.round(avg).toString().padStart(6)} bytes | ${q.padEnd(10)} | ${(f || 'none').padEnd(17)} | p50 ${pct(samples, 0.5).toFixed(1).padStart(7)} ms | p95 ${p95.toFixed(1).padStart(7)} ms | max ${Math.max(
                ...samples,
              )
                .toFixed(1)
                .padStart(7)} ms`,
            );
            if (q === 'e' || q === 'an') broad.push([`${q}${f} at ${Math.round(avg)} bytes`, p95]);
          }
        }
      }
      console.log(`\n${lines.join('\n')}`);
      // the cap is what keeps a word that most readings hold under the bar when the documents are this long
      for (const [what, p95] of broad) expect(p95, what).toBeLessThan(200);
    },
    1_800_000,
  );
});
