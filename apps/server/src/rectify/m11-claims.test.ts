// M11 parallel claims in rectify/: since the async conversion another request can run at every await, so the per-person
// quotas of a server search are checked again just before the job starts, with no await in between (derive.ts). z1-review.test.ts
// holds the concurrency limit for two requests; this file holds the daily limit, which is decided by `used + running`.
import type { CaseView, DeriveResponse } from '@seshatlas/core';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';
import { jobsOf } from './jobs.js';

const h = vi.hoisted(() => ({ fake: null as number | null }));
// The estimate is replaced only to force a job (a number the machine cannot be trusted to produce), as derive.test.ts does.
vi.mock('./estimate.js', async (orig) => {
  const real = await orig<typeof import('./estimate.js')>();
  return {
    serverEstimate: async (a: Parameters<typeof real.serverEstimate>[0]) => {
      const e = await real.serverEstimate(a);
      return h.fake === null
        ? e
        : { ...e, point_ms: h.fake, low_ms: h.fake * 0.6, high_ms: h.fake * 2.5, level: 'run' };
    },
  };
});

const BASE = '/api/rectify/cases';
const PLACE = { id: 'p1', name: 'Kuala Lumpur', lat: 3.1, lon: 101.7, tz: 'Asia/Kuala_Lumpur' };
const WHOLE = { from: '1900-01-01', to: '2030-12-31', entered_as: 'solar' };

const servers: TestServer[] = [];
afterEach(() => {
  h.fake = null;
});
afterAll(async () => {
  while (servers.length) await servers.pop()?.close();
});

describe('the daily limit of server searches under parallel starts (H-H5-02)', () => {
  it('8 searches of one person in one tick with a limit of 2 a day: two start, six are COMPUTE_BUSY JOBS_PER_DAY', async () => {
    // The per-person and process caps are above the limit, so the daily count alone decides (and no bare COMPUTE_BUSY of `jobs.start` masks it).
    const s = await testServer({
      SESHATLAS_COMPUTE_SERVER_MAX_CONCURRENT: '8',
      SESHATLAS_COMPUTE_SERVER_PER_USER_CONCURRENT: '8',
      SESHATLAS_COMPUTE_SERVER_JOBS_PER_DAY: '2',
    });
    servers.push(s);
    const c = s.client;
    await c.setup();
    const made = await c.ok<CaseView>(
      c.post(BASE, {
        title: 'Whole span',
        settings: { range: WHOLE, places: [PLACE], gender: 'female' },
        answers: {
          day_pillar: {
            state: 'answered',
            value: { kind: 'ganzhi', ganzhi: { stem: 0, branch: 0 } },
          },
        },
      }),
      201,
    );
    h.fake = 5000; // a job, not an inline answer
    const all = await Promise.all(
      Array.from({ length: 8 }, () => c.post(`${BASE}/${made.id}/derive`, {})),
    );
    try {
      expect(all.filter((r) => r.ok)).toHaveLength(2);
      for (const r of all.filter((x) => !x.ok)) {
        const body = (await r.clone().json()) as { code: string; errors?: { code: string }[] };
        expect([r.status, body.code, body.errors?.map((e) => e.code)]).toEqual([
          429,
          'COMPUTE_BUSY',
          ['JOBS_PER_DAY'],
        ]);
      }
      expect(jobsOf(s.ctx).running()).toBe(2);
    } finally {
      for (const r of all)
        if (r.ok) {
          const out = (await r.clone().json()) as Extract<DeriveResponse, { mode: 'job' }>;
          await c.delete(`${BASE}/${made.id}/derive/${out.job.id}`);
        }
    }
    expect(jobsOf(s.ctx).running()).toBe(0);
  }, 60_000);
});
