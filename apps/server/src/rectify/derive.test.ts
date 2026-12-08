// MRE R2b: the server search over HTTP (estimate, derive inline and as a job, job get and cancel, tz-segments), the compute gate, the
// quotas and the estimate gate. Real server, real database, the real built-in packs and the real worker thread. The estimate is replaced
// only where a test needs a number the machine cannot be trusted to produce (`h.fake`): to force a job, or a search over the budget.
import { Writable } from 'node:stream';
import {
  type CaseView,
  type DeriveResponse,
  type Estimate,
  type JobView,
  SettingsInput,
  type TzSegmentsView,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { auditEvents, rectificationCases, users } from '../db/schema.js';
import { createLogger } from '../log.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { jobsOf } from './jobs.js';
import { inputFor, people } from './runner.fixtures.js';

const h = vi.hoisted(() => ({ fake: null as number | null, manySegments: false }));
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

vi.mock('@seshatlas/core', async (orig) => {
  const real = await orig<typeof import('@seshatlas/core')>();
  return {
    ...real,
    // One zone name that has more offset changes than a route may return (no real zone does), for the bound of 2000.
    buildTzSegments: (tz: string, from: number, to: number) =>
      h.manySegments && tz === 'Test/Many'
        ? Array.from({ length: 2001 }, (_, i) => ({
            from: from + i,
            to: from + i + 1,
            offset_s: 0,
          }))
        : real.buildTzSegments(tz, from, to),
  };
});

const BASE = '/api/rectify/cases';
const MARK = 'Qzxjmarker';
const PLACE = { id: 'p1', name: 'Kuala Lumpur', lat: 3.1, lon: 101.7, tz: 'Asia/Kuala_Lumpur' };
const SMALL = { from: '1990-01-01', to: '1990-01-31', entered_as: 'solar' };
const WHOLE = { from: '1900-01-01', to: '2030-12-31', entered_as: 'solar' };
const weekday = (n: number) => ({ state: 'answered', value: { kind: 'weekday', weekday: n } });
const dayPillar = {
  state: 'answered',
  value: { kind: 'ganzhi', ganzhi: { stem: 0, branch: 0 } },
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
  h.manySegments = false;
});
afterAll(async () => {
  while (servers.length) await servers.pop()?.close();
});

const create = (c: TestClient, body: object) => c.ok<CaseView>(c.post(BASE, body), 201);
const small = (c: TestClient, extra: object = {}) =>
  create(c, {
    title: `${MARK} title`,
    settings: { range: SMALL, places: [{ ...PLACE, name: `${MARK} place` }], gender: 'female' },
    answers: { weekday: weekday(3) },
    ...extra,
  });
const big = (c: TestClient) =>
  create(c, {
    title: 'Whole span',
    settings: { range: WHOLE, places: [PLACE], gender: 'female' },
    answers: { day_pillar: dayPillar },
  });
const derive = (c: TestClient, id: string, body: object = {}) =>
  c.post(`${BASE}/${id}/derive`, body);
const problem = async (res: Response, status: number, code: string, finding?: string) => {
  const body = (await res.json()) as { code: string; errors?: { code: string }[] };
  expect(res.status).toBe(status);
  expect(body.code).toBe(code);
  if (finding) expect(body.errors?.map((e) => e.code)).toContain(finding);
};
const cancelAll = async (s: TestServer, c: TestClient, id: string, job: string) => {
  const gone = await c.ok<JobView>(c.delete(`${BASE}/${id}/derive/${job}`));
  expect(jobsOf(s.ctx).running()).toBe(0);
  return gone;
};

describe('a search on the server', () => {
  it('answers a small search inline, writes the summary cache and an audit row of counts, and logs nothing of the case', async () => {
    const s = await setup();
    const c = s.client;
    lines.length = 0; // the account set-up is not what is checked here
    const made = await small(c);
    const est = await c.ok<Estimate>(c.get(`${BASE}/${made.id}/estimate`));
    expect(est).toMatchObject({ runner: 'server', level: expect.any(String) });
    expect(est.units.variants).toBe(1);

    const out = await c.ok<DeriveResponse>(derive(c, made.id));
    if (out.mode !== 'inline') throw new Error(`expected inline, got ${out.mode}`);
    expect(out.result).toMatchObject({ stage: 'hard' });
    expect(out.result.windows.length).toBeGreaterThan(0);
    expect(out.result.measure_after.total_ms).toBeLessThan(out.result.measure_before.total_ms);

    const got = await c.ok<CaseView>(c.get(`${BASE}/${made.id}`));
    expect(got.summary).toMatchObject({
      input_hash: out.result.input_hash,
      stage: 'hard',
      runner: 'server',
    });
    expect(got.summary?.best.length).toBeGreaterThan(0);
    expect(got.updated_at).toBe(made.updated_at); // a cache write is not an edit

    const rows = await s.ctx.db.rows(
      s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'rectify.derive')),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.details).toMatchObject({
      runner: 'server',
      stage: 'hard',
      windows: out.result.windows_total,
      code: null,
    });
    expect(lines.length).toBeGreaterThan(0);
    const logged =
      lines.join('') + JSON.stringify(await s.ctx.db.rows(s.ctx.db.select().from(auditEvents)));
    for (const secret of [MARK, 'Asia/Kuala_Lumpur', 'Kuala Lumpur'])
      expect(logged).not.toContain(secret);
  });

  it('starts a job when the estimate is over the inline limit; it can be read and cancelled, and a cancelled search writes no summary', async () => {
    const s = await setup();
    const c = s.client;
    const made = await big(c);
    h.fake = 5000;
    const out = await c.ok<DeriveResponse>(derive(c, made.id));
    if (out.mode !== 'job') throw new Error(`expected a job, got ${out.mode}`);
    expect(out.job).toMatchObject({
      case_id: made.id,
      state: 'running',
      result: null,
      error: null,
    });
    expect(out.job.finished_at).toBeNull();
    expect(out.job.started_at).toMatch(/^\d{4}-\d\d-\d\dT/);
    const read = await c.ok<JobView>(c.get(`${BASE}/${made.id}/derive/${out.job.id}`));
    expect(read.state).toBe('running');
    const gone = await cancelAll(s, c, made.id, out.job.id);
    expect(gone).toMatchObject({ state: 'cancelled', error: { code: 'CANCELLED' }, result: null });
    expect(gone.finished_at).not.toBeNull();
    expect((await c.ok<CaseView>(c.get(`${BASE}/${made.id}`))).summary).toBeNull();
    // cancelled searches count (they used the machine) and say how they ended
    const row = await s.ctx.db.row(
      s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'rectify.derive')),
    );
    expect(row?.details).toMatchObject({ code: 'CANCELLED', windows: 0 });
  }, 60_000);

  it('leaves the summary alone when the case was edited while the job ran', async () => {
    const s = await setup();
    const c = s.client;
    const made = await small(c);
    h.fake = 5000; // a job, though the search itself is quick
    const out = await c.ok<DeriveResponse>(derive(c, made.id));
    if (out.mode !== 'job') throw new Error('expected a job');
    await c.ok<CaseView>(c.patch(`${BASE}/${made.id}`, { answers: { weekday: weekday(5) } }));
    for (let i = 0; i < 200; i++) {
      const j = await c.ok<JobView>(c.get(`${BASE}/${made.id}/derive/${out.job.id}`));
      if (j.state !== 'running') {
        expect(j.state).toBe('done');
        break;
      }
      await new Promise((r) => setTimeout(r, 50));
    }
    // the audit row (and with it the summary decision) is written in the same step that makes the job final
    await vi.waitFor(async () =>
      expect(
        await s.ctx.db.rows(
          s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'rectify.derive')),
        ),
      ).toHaveLength(1),
    );
    expect((await c.ok<CaseView>(c.get(`${BASE}/${made.id}`))).summary).toBeNull();
    expect((await s.ctx.db.row(s.ctx.db.select().from(rectificationCases)))?.input_hash).toBeNull();
  }, 30_000);

  it('runs the soft stage on the windows it is given, and scores without moving an edge', async () => {
    const s = await setup();
    const c = s.client;
    const made = await small(c);
    // the one built-in pack carries the techniques (ADR-0114): no pack to choose first
    expect(made.packs.rectification?.ref).toContain('rectification-default');
    const hard = await c.ok<DeriveResponse>(derive(c, made.id));
    if (hard.mode !== 'inline') throw new Error('expected inline');
    const body = {
      stage: 'soft',
      windows: hard.result.windows,
      technique_ids: ['bazi_dayun_liunian'],
    };
    const soft = await c.ok<DeriveResponse>(derive(c, made.id, body));
    if (soft.mode !== 'inline')
      throw new Error(`expected inline, got ${JSON.stringify(soft).slice(0, 300)}`);
    expect(soft.result.stage).toBe('soft');
    const edges = (w: { start: number; end: number }[]) => w.map((x) => [x.start, x.end]);
    expect(edges(soft.result.windows)).toEqual(edges(hard.result.windows));
    // only the hard stage writes the summary
    expect((await c.ok<CaseView>(c.get(`${BASE}/${made.id}`))).summary?.stage).toBe('hard');
  }, 60_000);

  it('searches a case that recorded the retired soft pack with the active pack, and leaves the record as it was', async () => {
    const s = await setup();
    const c = s.client;
    const made = await small(c);
    const retired = {
      rectification: { ref: 'rectification-soft@1.0.0', hash: '0123456789abcdef' },
    };
    await s.ctx.db.exec(
      s.ctx.db
        .update(rectificationCases)
        .set({ packs: retired })
        .where(eq(rectificationCases.id, made.id)),
    );
    const out = await c.ok<DeriveResponse>(derive(c, made.id));
    if (out.mode !== 'inline') throw new Error(`expected inline, got ${out.mode}`);
    expect(out.result.windows.length).toBeGreaterThan(0);
    const got = await c.ok<CaseView>(c.get(`${BASE}/${made.id}`));
    expect(got.packs).toEqual(retired);
    expect(got.stale).toContain('pack');
  }, 30_000);

  it('refuses a stage request that does not fit: windows on a hard stage, a soft stage without windows, an unknown technique, a far window', async () => {
    const s = await setup();
    const c = s.client;
    const made = await small(c);
    // a window of a real result, moved to 1850 (the shape must pass; only its place on the axis is wrong)
    const hard = await c.ok<DeriveResponse>(derive(c, made.id));
    if (hard.mode !== 'inline') throw new Error('expected inline');
    const start = Date.parse('1850-01-01T00:00:00Z');
    const win = {
      ...(hard.result.windows[0] as object),
      id: `${start}-${start + 1}`,
      start,
      end: start + 1,
    };
    await problem(
      await derive(c, made.id, { stage: 'hard', windows: [] }),
      422,
      'VALIDATION_FAILED',
      'HARD_STAGE_TAKES_NO_WINDOWS',
    );
    await problem(
      await derive(c, made.id, { stage: 'soft' }),
      422,
      'VALIDATION_FAILED',
      'WINDOWS_REQUIRED',
    );
    await problem(
      await derive(c, made.id, { stage: 'soft', windows: [win] }),
      422,
      'VALIDATION_FAILED',
      'WINDOW_OUT_OF_RANGE',
    );
    await problem(
      await derive(c, made.id, { stage: 'soft', windows: [], technique_ids: ['no_such'] }),
      422,
      'VALIDATION_FAILED',
      'TECHNIQUE_UNKNOWN',
    );
    expect(jobsOf(s.ctx).running()).toBe(0);
  });

  it('takes the zone data the caller resolved; data that does not cover the range ends as a failed job, not a server fault', async () => {
    const s = await setup();
    const c = s.client;
    const made = await small(c);
    const out = await c.ok<DeriveResponse>(
      derive(c, made.id, { tz: { source: { kind: 'browser' }, places: { p1: [] } } }),
    );
    if (out.mode !== 'job') throw new Error(`expected a job view, got ${out.mode}`);
    expect(out.job).toMatchObject({
      state: 'failed',
      error: { code: 'INPUT_INVALID' },
      result: null,
    });
    expect(jobsOf(s.ctx).running()).toBe(0);
  });

  it('a range outside the span is a validation problem, not a server fault', async () => {
    const s = await setup();
    const c = s.client;
    const made = await small(c);
    // the case itself cannot hold it (D1 refuses), so reach the stored settings the way an older version could have left them
    await s.ctx.db.exec(
      s.ctx.db
        .update(rectificationCases)
        .set({
          settings: {
            ...made.settings,
            range: { from: '1800-01-01', to: '1801-01-01', entered_as: 'solar' },
          },
        })
        .where(eq(rectificationCases.id, made.id)),
    );
    await problem(
      await c.get(`${BASE}/${made.id}/estimate`),
      422,
      'VALIDATION_FAILED',
      'RANGE_OUT_OF_SPAN',
    );
    await problem(await derive(c, made.id), 422, 'VALIDATION_FAILED', 'RANGE_OUT_OF_SPAN');
  });
});

describe('the compute gate', () => {
  it('answers COMPUTE_DISABLED with OPERATOR_DISABLED when the operator switched it off, and still serves the cheap routes', async () => {
    const s = await setup({ SESHATLAS_COMPUTE_SERVER_ENABLED: 'false' });
    const c = s.client;
    const made = await small(c);
    await problem(await derive(c, made.id), 403, 'COMPUTE_DISABLED', 'OPERATOR_DISABLED');
    await problem(
      await c.get(`${BASE}/${made.id}/estimate`),
      403,
      'COMPUTE_DISABLED',
      'OPERATOR_DISABLED',
    );
    const tz = await c.ok<TzSegmentsView>(
      c.get('/api/rectify/tz-segments?tz=Asia/Kuala_Lumpur&from=1990-01-01&to=1990-12-31'),
    );
    expect(tz.segments.length).toBeGreaterThan(0);
    // reading or cancelling a job needs no compute; an unknown job is not found, never forbidden
    await problem(await c.get(`${BASE}/${made.id}/derive/${made.id}`), 404, 'NOT_FOUND');
  });

  it('answers COMPUTE_DISABLED with PERSON_DISABLED when the person switched it off, and works again when they switch it on', async () => {
    const s = await setup();
    const c = s.client;
    const made = await small(c);
    const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    const doc = Object.fromEntries(
      Object.keys(SettingsInput.shape)
        .map((k) => [k, cur[k]])
        .filter(([, v]) => v !== undefined),
    );
    await c.ok(c.put('/api/settings', { ...doc, compute: { server: false } }));
    await problem(await derive(c, made.id), 403, 'COMPUTE_DISABLED', 'PERSON_DISABLED');
    await c.ok(c.put('/api/settings', { ...doc, compute: { server: true } }));
    expect((await c.ok<DeriveResponse>(derive(c, made.id))).mode).toBe('inline');
  });
});

describe('the gates after it', () => {
  it('refuses a search whose estimate is over the time budget: COMPUTE_TOO_LARGE, and starts nothing', async () => {
    const s = await setup();
    const c = s.client;
    const made = await small(c);
    h.fake = (s.ctx.config.compute.max_job_seconds + 1) * 1000;
    await problem(await derive(c, made.id), 422, 'COMPUTE_TOO_LARGE');
    expect(jobsOf(s.ctx).running()).toBe(0);
    expect(
      await s.ctx.db.rows(
        s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'rectify.derive')),
      ),
    ).toHaveLength(0);
  });

  it('one search at a time per person: COMPUTE_BUSY with Retry-After', async () => {
    const s = await setup();
    const c = s.client;
    const made = await big(c);
    h.fake = 5000;
    const first = await c.ok<DeriveResponse>(derive(c, made.id));
    if (first.mode !== 'job') throw new Error('expected a job');
    const second = await derive(c, made.id);
    expect(second.headers.get('retry-after')).toBe('5');
    await problem(second, 429, 'COMPUTE_BUSY', 'PER_USER_CONCURRENT');
    await cancelAll(s, c, made.id, first.job.id);
  }, 60_000);

  it('the process cap holds across people: COMPUTE_BUSY with Retry-After while max_concurrent searches run', async () => {
    const s = await setup({ SESHATLAS_COMPUTE_SERVER_PER_USER_CONCURRENT: '2' });
    const c = s.client;
    const made = await big(c);
    h.fake = 5000;
    const first = await c.ok<DeriveResponse>(derive(c, made.id));
    if (first.mode !== 'job') throw new Error('expected a job');
    const second = await derive(c, made.id);
    expect(second.headers.get('retry-after')).toBe('5');
    await problem(second, 429, 'COMPUTE_BUSY');
    await cancelAll(s, c, made.id, first.job.id);
  }, 60_000);

  it('a daily limit per person, counted on the owner’s local day: COMPUTE_BUSY until the next day', async () => {
    const s = await setup({ SESHATLAS_COMPUTE_SERVER_JOBS_PER_DAY: '1' });
    const c = s.client;
    const made = await small(c);
    expect((await c.ok<DeriveResponse>(derive(c, made.id))).mode).toBe('inline');
    const again = await derive(c, made.id);
    expect(Number(again.headers.get('retry-after'))).toBeGreaterThan(0);
    await problem(again, 429, 'COMPUTE_BUSY', 'JOBS_PER_DAY');
    s.advance(24 * 3_600_000);
    expect((await c.ok<DeriveResponse>(derive(c, made.id))).mode).toBe('inline');
  }, 60_000);
});

describe('whose it is', () => {
  it('another person’s case, and another case’s job, are NOT_FOUND on every derive route', async () => {
    const s = await setup();
    const c = s.client;
    const mine = await small(c);
    const other = await small(c);
    const EVE = 'eve-user-0000';
    await s.ctx.db.exec(
      s.ctx.db
        .insert(users)
        .values({ id: EVE, passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
    );
    await s.ctx.db.exec(
      s.ctx.db
        .update(rectificationCases)
        .set({ user_id: EVE })
        .where(eq(rectificationCases.id, other.id)),
    );
    for (const [method, path] of [
      ['GET', `${BASE}/${other.id}/estimate`],
      ['POST', `${BASE}/${other.id}/derive`],
      ['GET', `${BASE}/${other.id}/derive/${mine.id}`],
      ['DELETE', `${BASE}/${other.id}/derive/${mine.id}`],
    ] as const)
      await problem(
        await c.request(method, path, method === 'POST' ? { json: {} } : {}),
        404,
        'NOT_FOUND',
      );

    // a job of mine is invisible through another case of mine, and a job of another person through mine
    h.fake = 5000;
    const out = await c.ok<DeriveResponse>(derive(c, mine.id));
    if (out.mode !== 'job') throw new Error('expected a job');
    const spare = await small(c);
    await problem(await c.get(`${BASE}/${spare.id}/derive/${out.job.id}`), 404, 'NOT_FOUND');
    await cancelAll(s, c, mine.id, out.job.id);
    const theirs = jobsOf(s.ctx).start({
      userId: EVE,
      caseId: mine.id,
      input: inputFor(people(1)[0] as never, { keys: ['weekday'] }),
      estimate: await c.ok<Estimate>(c.get(`${BASE}/${mine.id}/estimate`)),
    });
    await theirs.finished;
    await problem(await c.get(`${BASE}/${mine.id}/derive/${theirs.rec.id}`), 404, 'NOT_FOUND');
    await problem(await c.delete(`${BASE}/${mine.id}/derive/${theirs.rec.id}`), 404, 'NOT_FOUND');
  }, 60_000);
});

describe('time-zone segments', () => {
  it('serves the offset segments of the server’s ICU, with its data version', async () => {
    const s = await setup();
    const c = s.client;
    const tz = await c.ok<TzSegmentsView>(
      c.get('/api/rectify/tz-segments?tz=Asia/Kuala_Lumpur&from=1981-06-01&to=1982-06-01'),
    );
    expect(tz.tz).toBe('Asia/Kuala_Lumpur');
    // Kuala Lumpur moved from +07:30 to +08:00 on 1982-01-01
    expect(tz.segments.map((x) => x.offset_s)).toEqual([27_000, 28_800]);
    expect(tz.segments[0]?.from).toBe(Date.parse('1981-06-01T00:00:00Z'));
    expect(tz.segments.at(-1)?.to).toBe(Date.parse('1982-06-02T00:00:00Z')); // `to` is a date, included
    expect(tz.data_version === null || tz.data_version.length <= 40).toBe(true);
  });

  it('allows the padded span the browser asks for (the whole-span search included), and refuses one day more, a reversed range, an unknown zone', async () => {
    const s = await setup();
    const c = s.client;
    const q = (v: string) => c.get(`/api/rectify/tz-segments?${v}`);
    await c.ok<TzSegmentsView>(
      c.get('/api/rectify/tz-segments?tz=UTC&from=1899-03-01&to=1900-02-01'),
    );
    await c.ok<TzSegmentsView>(
      c.get('/api/rectify/tz-segments?tz=UTC&from=2030-06-01&to=2031-12-31'),
    );
    // The browser's request for the whole span 1900-01-01 to 2030-12-31: the search range is 14 h before and 12 h after it, and the
    // zone data is asked for 400 days beyond that (T2 finding 3). Both edges are the last dates served.
    const lo = '1898-11-26';
    const hi = '2032-02-05';
    const whole = await c.ok<TzSegmentsView>(q(`tz=America/New_York&from=${lo}&to=${hi}`));
    expect(whole.segments.length).toBeGreaterThan(100);
    expect(whole.segments.length).toBeLessThanOrEqual(2000);
    expect(whole.segments[0]?.from).toBe(Date.parse(`${lo}T00:00:00Z`));
    expect(whole.segments.at(-1)?.to).toBe(Date.parse(`${hi}T00:00:00Z`) + 86_400_000);
    await c.ok<TzSegmentsView>(q(`tz=UTC&from=${lo}&to=${lo}`));
    await c.ok<TzSegmentsView>(q(`tz=UTC&from=${hi}&to=${hi}`));
    for (const v of [
      'tz=UTC&from=1898-11-25&to=1900-02-01',
      'tz=UTC&from=1890-01-01&to=1900-02-01',
      'tz=UTC&from=2030-06-01&to=2032-02-06',
      'tz=UTC&from=2030-01-01&to=2033-01-01',
    ])
      await problem(await q(v), 422, 'VALIDATION_FAILED', 'RANGE_OUT_OF_SPAN');
    await problem(
      await q('tz=UTC&from=1990-02-01&to=1990-01-01'),
      422,
      'VALIDATION_FAILED',
      'RANGE_INVALID',
    );
    await problem(
      await q('tz=Nowhere/Land&from=1990-01-01&to=1990-02-01'),
      422,
      'VALIDATION_FAILED',
      'TZ_UNKNOWN',
    );
    // dates only: a time of day is not a date
    expect((await q('tz=UTC&from=1990-01-01T00:00:00Z&to=1990-02-01')).status).toBe(422);
  });

  it('keeps the bound of 2000 segments', async () => {
    const s = await setup();
    const c = s.client;
    h.manySegments = true;
    await problem(
      await c.get('/api/rectify/tz-segments?tz=Test/Many&from=1990-01-01&to=1990-02-01'),
      422,
      'VALIDATION_FAILED',
      'TOO_MANY_SEGMENTS',
    );
  });

  it('the server runner’s own zone data reaches the first day of the span (a search that starts on 1900-01-01)', async () => {
    const s = await setup();
    const c = s.client;
    const made = await create(c, {
      title: 'Edge',
      settings: {
        range: { from: '1900-01-01', to: '1900-01-20', entered_as: 'solar' },
        places: [PLACE],
        gender: 'female',
      },
      answers: { weekday: weekday(3) },
    });
    const out = await c.ok<DeriveResponse>(derive(c, made.id));
    if (out.mode !== 'inline') throw new Error(`expected inline, got ${out.mode}`);
    expect(out.result.windows.length).toBeGreaterThan(0);
  });

  it('needs a session', async () => {
    const s = await setup();
    const res = await s
      .newClient()
      .get('/api/rectify/tz-segments?tz=UTC&from=1990-01-01&to=1990-02-01');
    expect(res.status).toBe(401);
  });
});
