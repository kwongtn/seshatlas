// MRE R2a: the job registry (jobs.ts) and the server's estimate (estimate.ts). The fixture worker stands in wherever a job must hang,
// fail or hog memory; one test runs the real worker end to end.
import { CaseSettings, DEFAULT_COMPUTE_OPERATOR, Estimate, levelOf } from '@seshatlas/core';
import { afterEach, describe, expect, it } from 'vitest';
import { goldenPack } from '../../../../packages/core/src/rectify/testing/golden.js';
import { type TestServer, testServer } from '../test/harness.js';
import { serverEstimate } from './estimate.js';
import { FINISHED_KEEP_MS, RectifyJobs, serverBenchmark } from './jobs.js';
import { FIXTURE_WORKER, inputFor, people } from './runner.fixtures.js';

const servers: TestServer[] = [];
afterEach(async () => {
  while (servers.length) await servers.pop()?.close();
});
async function setup(env: Record<string, string> = {}) {
  const s = await testServer(env);
  servers.push(s);
  return s;
}
const hang = { mode: 'hang' } as never;
const estimate = () =>
  serverEstimate({
    settings: CaseSettings.parse({}),
    answers: {},
    pack: goldenPack(),
    stage: 'hard',
  });
const fixtureJobs = (s: TestServer) => new RectifyJobs(s.ctx, { workerFile: FIXTURE_WORKER });

describe('the registry', () => {
  it('runs a real job to done and keeps the result readable until it is dropped', async () => {
    const s = await setup();
    const jobs = new RectifyJobs(s.ctx);
    const input = inputFor(people(1)[0] as never, { keys: ['pillar_day', 'weekday'] });
    const { rec, finished } = jobs.start({
      userId: 'u1',
      caseId: 'c1',
      input,
      estimate: await estimate(),
    });
    expect(rec.state).toBe('running');
    expect(jobs.running()).toBe(1);
    await finished;
    expect(rec).toMatchObject({ state: 'done', error: null, finishedMs: s.ctx.clock() });
    expect(rec.result?.windows.length).toBeGreaterThan(0);
    expect(rec.progress?.phase).toBeDefined();
    expect(jobs.running()).toBe(0);
    // again, until ten minutes after it finished
    expect(jobs.get('u1', 'c1', rec.id).result).toBe(rec.result);
    s.advance(FINISHED_KEEP_MS - 1);
    expect(jobs.get('u1', 'c1', rec.id).state).toBe('done');
    s.advance(1);
    expect(() => jobs.get('u1', 'c1', rec.id)).toThrow(
      expect.objectContaining({ code: 'NOT_FOUND' }),
    );
  });

  it("another person's job, or another case's, is NOT_FOUND", async () => {
    const s = await setup();
    const jobs = fixtureJobs(s);
    const { rec } = jobs.start({
      userId: 'u1',
      caseId: 'c1',
      input: hang,
      estimate: await estimate(),
    });
    for (const [u, c] of [
      ['u2', 'c1'],
      ['u1', 'c2'],
    ] as const)
      expect(() => jobs.get(u, c, rec.id)).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    await jobs.cancel('u1', 'c1', rec.id);
  });

  it('refuses a second job at the process cap with COMPUTE_BUSY and Retry-After', async () => {
    const s = await setup();
    expect(s.ctx.config.compute.max_concurrent).toBe(DEFAULT_COMPUTE_OPERATOR.max_concurrent);
    const jobs = fixtureJobs(s);
    const est = await estimate();
    const first = jobs.start({ userId: 'u1', caseId: 'c1', input: hang, estimate: est });
    expect(() => jobs.start({ userId: 'u2', caseId: 'c2', input: hang, estimate: est })).toThrow(
      expect.objectContaining({ code: 'COMPUTE_BUSY', status: 429, retryAfterS: 5 }),
    );
    expect(jobs.running('u1')).toBe(1);
    expect(jobs.running('u2')).toBe(0);
    await jobs.cancel('u1', 'c1', first.rec.id);
  });

  it('cancel terminates the worker, frees the slot and a new job can start', async () => {
    const s = await setup();
    const jobs = fixtureJobs(s);
    const est = await estimate();
    const a = jobs.start({ userId: 'u1', caseId: 'c1', input: hang, estimate: est });
    await new Promise((r) => setTimeout(r, 200));
    const rec = await jobs.cancel('u1', 'c1', a.rec.id);
    expect(rec).toMatchObject({ state: 'cancelled', error: 'CANCELLED', result: null });
    expect(rec.finishedMs).not.toBeNull();
    expect(jobs.running()).toBe(0);
    const b = jobs.start({ userId: 'u1', caseId: 'c1', input: hang, estimate: est });
    expect(b.rec.state).toBe('running');
    await jobs.cancel('u1', 'c1', b.rec.id);
    // cancelling a finished job changes nothing
    expect((await jobs.cancel('u1', 'c1', b.rec.id)).state).toBe('cancelled');
  });

  it('the time budget of the operator fails the job: TIME_BUDGET', async () => {
    const s = await setup({ SESHATLAS_COMPUTE_SERVER_MAX_JOB_SECONDS: '1' });
    const jobs = fixtureJobs(s);
    const { rec, finished } = jobs.start({
      userId: 'u1',
      caseId: 'c1',
      input: hang,
      estimate: await estimate(),
    });
    await finished;
    expect(rec).toMatchObject({ state: 'failed', error: 'TIME_BUDGET' });
    expect(jobs.running()).toBe(0);
  });

  it('the memory limit fails the job: MEMORY', async () => {
    const s = await setup();
    const jobs = new RectifyJobs(s.ctx, { workerFile: FIXTURE_WORKER, maxOldGenerationSizeMb: 24 });
    const { rec, finished } = jobs.start({
      userId: 'u1',
      caseId: 'c1',
      input: { mode: 'hog' } as never,
      estimate: await estimate(),
    });
    await finished;
    expect(rec).toMatchObject({ state: 'failed', error: 'MEMORY' });
  });
});

describe('the server estimate', () => {
  it("is the R3 estimate with this machine's benchmark, cached for the process", async () => {
    const e = Estimate.parse(await estimate());
    expect(e.runner).toBe('server');
    expect(e.notes).toContain('no_range');
    expect(serverBenchmark()).toBe(serverBenchmark());
    expect(serverBenchmark().runner).toBe('server');
  });

  it('brackets a real small case and counts its units', async () => {
    const p = people(1)[0] as never;
    const input = inputFor(p, { keys: ['pillar_day', 'weekday'] });
    const e = await serverEstimate({
      settings: input.settings,
      answers: input.answers,
      pack: input.pack,
      stage: 'hard',
    });
    expect(e.units.days).toBeGreaterThan(0);
    expect(e.low_ms).toBeLessThan(e.point_ms);
    expect(e.point_ms).toBeLessThan(e.high_ms);
    // The level is the ladder on the HIGH end of a benchmark measured on this machine, so a busy CI box can leave 'auto' behind.
    expect(e.level).toBe(levelOf(e.high_ms));
    expect(e.notes).not.toContain('range_over_confirm');
  });
});
