// MRE Z1, the security and privacy review as tests (docs/handoffs/mre-Z1-status.md, ADR-0112). One file for the walls that run across all 22
// routes, so a route added later cannot skip them: another person's case, CSRF, what a log line or an audit row may hold, the quotas under
// a race, the cost of the zone-data route, and an answer key that is also the name of something every object has.
import { Writable } from 'node:stream';
import {
  type CaseSummaryCache,
  type CaseView,
  CSRF_HEADER,
  type DeriveResponse,
  RECTIFY_ENGINE_VERSION,
  type RouteKey,
  routeEntries,
  shortId,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import {
  auditEvents,
  rectificationCaseRevisions,
  rectificationCases,
  sessions,
  tombstones,
  users,
} from '../db/schema.js';
import { createLogger } from '../log.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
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
const MARK = 'Qzxjmarker';
const EVE = 'eve-user-0000';
const PLACE = { id: 'p1', name: `${MARK} place`, lat: 3.1, lon: 101.7, tz: 'Asia/Kuala_Lumpur' };
const SMALL = { from: '1990-01-01', to: '1990-01-31', entered_as: 'solar' };
const WHOLE = { from: '1900-01-01', to: '2030-12-31', entered_as: 'solar' };
const weekday = (n: number) => ({ state: 'answered', value: { kind: 'weekday', weekday: n } });
const WINDOW = {
  start: Date.parse('1990-05-17T00:00:00Z'),
  end: Date.parse('1990-05-17T02:00:00Z'),
};
const SUMMARY: CaseSummaryCache = {
  input_hash: 'a'.repeat(64),
  engine_version: RECTIFY_ENGINE_VERSION,
  stage: 'hard',
  runner: 'browser-worker',
  capabilities: [],
  computed_at: '2026-11-12T10:00:00+08:00',
  measure: { total_ms: 3_600_000, windows: 4, days: 3, hours_per_day: 1.5 },
  best: [{ start: 1, end: 2 }],
  conflicts: 0,
};

const servers: TestServer[] = [];
const lines: string[] = [];
async function setup(env: Record<string, string> = {}) {
  const sink = new Writable({
    write(chunk, _enc, done) {
      lines.push(String(chunk));
      done();
    },
  });
  const s = await testServer(env, { log: createLogger('trace', sink) });
  servers.push(s);
  await s.client.setup();
  return s;
}
afterEach(() => {
  h.fake = null;
});
afterAll(async () => {
  while (servers.length) await servers.pop()?.close();
});

const create = (c: TestClient, body: object) => c.ok<CaseView>(c.post(BASE, body), 201);
const rawCase = async (s: TestServer, id: string) =>
  await s.ctx.db.row(
    s.ctx.db.select().from(rectificationCases).where(eq(rectificationCases.id, id)),
  );
const rectifyAudit = async (s: TestServer) =>
  (await s.ctx.db.rows(s.ctx.db.select().from(auditEvents))).filter((a) =>
    a.action.startsWith('rectify.'),
  );
const problem = async (res: Response, status: number, code: string) => {
  const body = (await res.json()) as { code: string };
  expect([res.status, body.code]).toEqual([status, code]);
};

/** The routes that do not name a case: they cannot be another person's. */
const NO_CASE: readonly RouteKey[] = [
  'GET /api/rectify/capabilities',
  'GET /api/rectify/cases',
  'POST /api/rectify/cases',
  'GET /api/rectify/pack',
  'GET /api/rectify/tz-segments',
];
const mre = routeEntries.filter((e) => e.path.startsWith('/api/rectify/'));

describe('the 22 routes', () => {
  it('are the 22 this review covers: a new route fails here until it has a body below', () => {
    expect(mre).toHaveLength(22);
    expect(mre.filter((e) => !NO_CASE.includes(e.key))).toHaveLength(17);
  });

  it("answer NOT_FOUND for another person's case on each of the 17 that name one, and write nothing", async () => {
    const s = await setup();
    const c = s.client;
    const mine = await create(c, { title: 'Mine', answers: { weekday: weekday(2) } });
    await c.ok(c.post(`${BASE}/${mine.id}/revisions`, {}), 201);
    await s.ctx.db.exec(
      s.ctx.db
        .insert(users)
        .values({ id: EVE, passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
    );
    await s.ctx.db.exec(
      s.ctx.db
        .update(rectificationCases)
        .set({ user_id: EVE })
        .where(eq(rectificationCases.id, mine.id)),
    );
    const before = await rawCase(s, mine.id);
    const audits = (await rectifyAudit(s)).length;

    const bodies: Partial<Record<RouteKey, unknown>> = {
      'PATCH /api/rectify/cases/:id': { title: 'Taken' },
      'POST /api/rectify/cases/:id/purge': { confirm: shortId(mine.id) },
      'POST /api/rectify/cases/:id/revisions': {},
      'PUT /api/rectify/cases/:id/summary': SUMMARY,
      'POST /api/rectify/cases/:id/derive': {},
      'POST /api/rectify/cases/:id/adopt': {
        window: WINDOW,
        birth_time: '1990-05-17T01:00:00Z',
        write_tz: false,
        write_location: false,
        place_id: null,
      },
    };
    for (const e of mre.filter((x) => !NO_CASE.includes(x.key))) {
      const path = e.path
        .replace(':id', mine.id)
        .replace(':job', mine.id)
        .replace(':revision', '1')
        .replace(':key', 'weekday');
      const sent = bodies[e.key] === undefined ? {} : { json: bodies[e.key] };
      const res = await c.request(e.method, path, sent);
      await problem(res, 404, 'NOT_FOUND').catch((err) => {
        throw new Error(`${e.key}: ${String(err)}`);
      });
    }

    expect(await rawCase(s, mine.id)).toEqual(before);
    expect(
      await s.ctx.db.rows(
        s.ctx.db
          .select()
          .from(rectificationCaseRevisions)
          .where(eq(rectificationCaseRevisions.case_id, mine.id)),
      ),
    ).toHaveLength(1);
    expect(await s.ctx.db.rows(s.ctx.db.select().from(tombstones))).toEqual([]);
    expect(await rectifyAudit(s)).toHaveLength(audits);
    // and the five that name no case show a person nothing of it
    for (const q of ['', '?deleted=only'])
      expect((await c.ok<{ items: unknown[] }>(c.get(`${BASE}${q}`))).items).toEqual([]);
    await c.ok(c.get('/api/rectify/capabilities'));
    await c.ok(c.get('/api/rectify/pack'));
    await c.ok(
      c.get('/api/rectify/tz-segments?tz=Asia/Kuala_Lumpur&from=1990-01-01&to=1990-01-31'),
    );
  });

  it('refuse a write without the CSRF token, with a wrong one, from another origin and cross-site, and write nothing', async () => {
    const s = await setup();
    const c = s.client;
    const mine = await create(c, { title: 'Mine', answers: { weekday: weekday(2) } });
    await c.ok(c.delete(`${BASE}/${mine.id}`)); // in the trash, so purge and restore reach their own checks too
    const before = await rawCase(s, mine.id);
    const audits = (await rectifyAudit(s)).length;
    const writes = mre.filter((e) => e.spec.csrf);
    expect(writes.length).toBeGreaterThanOrEqual(13);
    expect(mre.filter((e) => !e.spec.csrf).every((e) => e.method === 'GET')).toBe(true);

    const attacks: Record<string, { noCsrf: boolean; headers: Record<string, string> }> = {
      'no token': { noCsrf: true, headers: {} },
      'wrong token': { noCsrf: true, headers: { [CSRF_HEADER]: 'not-the-token' } },
      'another origin': { noCsrf: false, headers: { origin: 'http://evil.example' } },
      'cross-site': { noCsrf: false, headers: { 'sec-fetch-site': 'cross-site' } },
    };
    for (const e of writes) {
      const path = e.path
        .replace(':id', mine.id)
        .replace(':job', mine.id)
        .replace(':revision', '1')
        .replace(':key', 'weekday');
      for (const [how, sent] of Object.entries(attacks)) {
        const res = await c.request(e.method, path, { ...sent, json: {} });
        await problem(res, 403, 'CSRF_FAILED').catch((err) => {
          throw new Error(`${e.key} (${how}): ${String(err)}`);
        });
      }
    }
    expect(await rawCase(s, mine.id)).toEqual(before);
    expect(await rectifyAudit(s)).toHaveLength(audits);
  });
});

describe('an answer key that every object already has', () => {
  it('is an ordinary unknown question: kept, changed, undone, and never a 500', async () => {
    const s = await setup();
    const c = s.client;
    const made = await create(c, { title: 'Names' });
    const entry = (v: CaseView) =>
      Object.entries(v.answers).find(([k]) => k === 'constructor')?.[1];
    const text = (t: string) => ({ state: 'answered', value: { kind: 'text', text: t } });
    const one = await c.ok<CaseView>(
      c.patch(`${BASE}/${made.id}`, { answers: { constructor: text('a') } }),
    );
    expect(Object.hasOwn(one.answers, 'constructor')).toBe(true);
    const two = await c.ok<CaseView>(
      c.patch(`${BASE}/${made.id}`, { answers: { constructor: text('b') } }),
    );
    expect(entry(two)?.history).toHaveLength(1);
    const back = await c.ok<CaseView>(c.post(`${BASE}/${made.id}/answers/constructor/undo`));
    expect(entry(back)?.value).toEqual({ kind: 'text', text: 'a' });
    // a case made with one in it
    const born = await create(c, { title: 'Born with it', answers: { constructor: text('c') } });
    expect(Object.hasOwn(born.answers, 'constructor')).toBe(true);
  });
});

describe('one search at a time per person', () => {
  it('holds when two requests arrive together (the check is taken again just before the job starts)', async () => {
    const s = await setup({ SESHATLAS_COMPUTE_SERVER_MAX_CONCURRENT: '4' });
    const c = s.client;
    const made = await create(c, {
      title: 'Whole span',
      settings: { range: WHOLE, places: [PLACE], gender: 'female' },
      answers: {
        day_pillar: {
          state: 'answered',
          value: { kind: 'ganzhi', ganzhi: { stem: 0, branch: 0 } },
        },
      },
    });
    h.fake = 5000; // a job, not an inline answer
    const both = await Promise.all([0, 1].map(() => c.post(`${BASE}/${made.id}/derive`, {})));
    try {
      expect(both.map((r) => r.status).sort()).toEqual([200, 429]);
      expect(jobsOf(s.ctx).running()).toBe(1);
    } finally {
      for (const r of both)
        if (r.ok) {
          const out = (await r.clone().json()) as Extract<DeriveResponse, { mode: 'job' }>;
          await c.delete(`${BASE}/${made.id}/derive/${out.job.id}`);
        }
    }
    expect(jobsOf(s.ctx).running()).toBe(0);
  }, 60_000);
});

describe('the zone-data route', () => {
  it('shares the session’s compute allowance, charged by the length of the range', async () => {
    const s = await setup();
    const c = s.client;
    const full = '/api/rectify/tz-segments?tz=America/New_York&from=1898-11-26&to=2032-02-05';
    const day = '/api/rectify/tz-segments?tz=America/New_York&from=1990-01-01&to=1990-01-02';
    await c.ok(c.get(full)); // a fresh session holds a burst
    const hash = (await s.ctx.db.row(s.ctx.db.select().from(sessions)))?.token_hash ?? '';
    expect(hash).not.toBe('');
    s.ctx.learnLimit.take(hash, 3800, s.ctx.clock()); // nearly empty the allowance (the whole-span call above took about 150)
    const res = await c.get(full);
    await problem(res, 429, 'RATE_LIMITED');
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
    s.advance(10_000); // 2000 ms of compute come back: a day is cheap, the whole span (about 150) fits once or twice
    await c.ok(c.get(day));
    await c.ok(c.get(full));
  });
});

describe('what a log line or an audit row holds', () => {
  it('names no title, note, answer, place, zone, name or hash of the case, on any of the routes, errors included', async () => {
    const s = await setup();
    const c = s.client;
    lines.length = 0;
    const person = await c.ok<{ id: string }>(
      c.post('/api/entities', { type: 'person', name: `${MARK} Person` }),
      201,
    );
    const made = await create(c, {
      title: `${MARK} title`,
      entity_id: person.id,
      settings: { range: SMALL, places: [PLACE], gender: 'female' },
      answers: {
        weekday: weekday(3),
        'marriage#1': {
          state: 'answered',
          value: { kind: 'event', category: 'marriage', date: '2015-06', note: `${MARK} note` },
        },
        free: { state: 'answered', value: { kind: 'text', text: `${MARK} text` } },
      },
    });
    const patched = await c.ok<CaseView>(
      c.patch(`${BASE}/${made.id}`, { notes: `${MARK} notes`, answers: { weekday: weekday(4) } }),
    );
    expect(patched.input_hash).toBeNull();
    await c.ok(c.post(`${BASE}/${made.id}/answers/weekday/undo`));
    await c.ok(c.post(`${BASE}/${made.id}/revisions`, {}), 201);
    await c.ok(c.get(`${BASE}/${made.id}/revisions/1`));
    await c.ok(c.post(`${BASE}/${made.id}/revisions/1/restore`));
    await c.ok(c.get(`/api/rectify/tz-segments?tz=${PLACE.tz}&from=1989-12-01&to=1990-03-01`));
    await c.ok(c.get(`${BASE}/${made.id}/estimate`));
    const out = await c.ok<DeriveResponse>(c.post(`${BASE}/${made.id}/derive`, {}));
    const hash = out.mode === 'inline' ? out.result.input_hash : '';
    expect(hash).toHaveLength(64);
    const adopted = await c.post(`${BASE}/${made.id}/adopt`, {
      window: WINDOW,
      birth_time: '1990-05-17T01:00:00Z',
      write_tz: true,
      write_location: true,
      place_id: 'p1',
    });
    expect(adopted.status).toBe(200);
    await c.ok(c.post(`${BASE}/${made.id}/adopt/undo`));
    // the error paths, each carrying the marker in what the caller sent
    await problem(
      await c.patch(`${BASE}/${made.id}`, { title: MARK, [MARK]: MARK }),
      422,
      'VALIDATION_FAILED',
    );
    await problem(
      await c.get(`/api/rectify/tz-segments?tz=${MARK}/Zone&from=1990-01-01&to=1990-02-01`),
      422,
      'VALIDATION_FAILED',
    );
    await problem(
      await c.patch(`${BASE}/${made.id}`, {
        answers: { weekday: { state: 'answered', value: { kind: 'choice', option: MARK } } },
      }),
      422,
      'VALIDATION_FAILED',
    );
    await c.ok(c.delete(`${BASE}/${made.id}`));
    await problem(
      await c.post(`${BASE}/${made.id}/purge`, { confirm: `${MARK}-wrong` }),
      422,
      'PURGE_CONFIRMATION_MISMATCH',
    );
    await c.ok(c.post(`${BASE}/${made.id}/restore`));
    await c.ok(c.delete(`${BASE}/${made.id}`));
    await c.ok(c.post(`${BASE}/${made.id}/purge`, { confirm: shortId(made.id) }));

    const logged =
      lines.join('') + JSON.stringify(await s.ctx.db.rows(s.ctx.db.select().from(auditEvents)));
    expect(lines.length).toBeGreaterThan(10);
    expect((await rectifyAudit(s)).length).toBeGreaterThanOrEqual(7);
    for (const secret of [MARK, PLACE.tz, hash, '1990-05-17'])
      expect(logged, secret).not.toContain(secret);
  }, 60_000);
});
