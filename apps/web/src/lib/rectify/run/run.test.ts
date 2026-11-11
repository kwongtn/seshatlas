import {
  AppError,
  type Benchmark,
  type CaseView,
  type DeriveInput,
  type DeriveResult,
  type Progress,
  type TzSet,
} from '@seshatlas/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RunnerError } from '../runner/browser-runner.js';
import {
  BENCH,
  caps,
  caseView,
  estimateOf,
  HASH,
  ID,
  LONG,
  MEDIUM,
  PACK,
  PILLAR,
  resultOf,
  SHORT,
  SLOW,
  window,
} from './run.fixtures.js';
import { type CaseSource, type RunClient, type RunnerLike, RunStore } from './run.svelte.js';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  promise.catch(() => {});
  return { promise, resolve, reject };
}

class FakeCases implements CaseSource {
  readonly id = ID;
  case: CaseView | null;
  unsaved = false;
  flush = vi.fn(async () => true);
  patchSettings = vi.fn<CaseSource['patchSettings']>();
  constructor(c: CaseView | null = caseView()) {
    this.case = c;
  }
}

/** A browser runner whose jobs the test finishes by hand. */
function fakeRunner(bench: Benchmark = BENCH) {
  const jobs: {
    input: DeriveInput;
    on: { progress?: (p: Progress) => void };
    finish(r: DeriveResult): void;
    fail(e: unknown): void;
    cancel: ReturnType<typeof vi.fn>;
  }[] = [];
  const runner = {
    warm: vi.fn(async () => {}),
    benchmark: vi.fn(async () => bench),
    dispose: vi.fn(),
    start: vi.fn((input: DeriveInput, on: { progress?: (p: Progress) => void } = {}) => {
      const d = deferred<DeriveResult>();
      const job = {
        input,
        on,
        finish: d.resolve,
        fail: d.reject,
        cancel: vi.fn(() => d.reject(new RunnerError('CANCELLED'))),
      };
      jobs.push(job);
      return { job: `job-${jobs.length}`, result: d.promise, cancel: job.cancel };
    }),
  } satisfies RunnerLike;
  return { runner, jobs };
}

function fakeClient(over: Partial<RunClient> = {}) {
  return {
    pack: vi.fn(async () => ({ pack: PACK })),
    capabilities: vi.fn(async () => caps()),
    estimate: vi.fn(async () => estimateOf('auto')),
    derive: vi.fn(async () => ({ mode: 'inline' as const, result: resultOf() })),
    job: vi.fn(),
    cancelJob: vi.fn(async () => ({})),
    putSummary: vi.fn(async () => ({})),
    ...over,
  } satisfies RunClient;
}

const MANUAL: TzSet = { source: { kind: 'manual' }, places: {} };
const fakeTz = () => vi.fn(async () => ({ tz: MANUAL, differs: false }));

function store(
  a: {
    cases?: FakeCases;
    client?: ReturnType<typeof fakeClient>;
    runner?: ReturnType<typeof fakeRunner>;
    resolveTz?: ReturnType<typeof fakeTz>;
    clock?: () => number;
  } = {},
) {
  const cases = a.cases ?? new FakeCases();
  const client = a.client ?? fakeClient();
  const r = a.runner ?? fakeRunner();
  const s = new RunStore({
    cases,
    client,
    runner: r.runner,
    resolveTz: a.resolveTz ?? fakeTz(),
    browser: true,
    debounceMs: 400,
    pollMs: 500,
    nowIso: () => '2026-11-12T12:00:00.000Z',
    ...(a.clock ? { clock: a.clock } : {}),
  });
  return { s, cases, client, ...r };
}

/** Lets the pending estimate (a few awaits) finish. */
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the estimate and the three levels', () => {
  it('a small search is estimated in the browser and starts by itself after the pause', async () => {
    const { s, jobs, runner } = store();
    s.schedule();
    expect(s.status).toBe('preparing');
    await vi.advanceTimersByTimeAsync(399);
    expect(runner.benchmark).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await settle();
    expect(s.level).toBe('auto');
    expect(s.runner).toBe('browser-worker');
    expect(s.estimate?.runner).toBe('browser-worker');
    expect(jobs).toHaveLength(1);
    expect(s.status).toBe('running');
    jobs[0]?.finish(resultOf());
    await settle();
    expect(s.status).toBe('done');
    expect(s.result?.input_hash).toBe(HASH);
    expect(s.resultCurrent).toBe(true);
    expect(s.ranOn).toBe('browser-worker');
  });

  it('a larger search waits for the person: nothing starts at the run level, Run starts it', async () => {
    const cases = new FakeCases(caseView({ answers: PILLAR, settings: { range: LONG } }));
    const { s, jobs } = store({ cases, runner: fakeRunner(MEDIUM) });
    await s.refresh();
    expect(s.level).toBe('run');
    expect(s.status).toBe('ready');
    await vi.advanceTimersByTimeAsync(5000);
    expect(jobs).toHaveLength(0);
    const ran = s.run();
    await settle();
    expect(jobs).toHaveLength(1);
    jobs[0]?.finish(resultOf());
    expect(await ran).toBe(true);
    expect(s.status).toBe('done');
  });

  it('the strong confirmation needs the repeat: run() without it refuses, with it runs', async () => {
    const cases = new FakeCases(caseView({ answers: PILLAR, settings: { range: LONG } }));
    const { s, jobs } = store({ cases, runner: fakeRunner(SLOW) });
    await s.refresh();
    expect(s.level).toBe('confirm');
    expect(await s.run()).toBe(false);
    expect(jobs).toHaveLength(0);
    const ran = s.run({ confirmed: true });
    await settle();
    expect(jobs).toHaveLength(1);
    jobs[0]?.finish(resultOf());
    expect(await ran).toBe(true);
  });

  it('a range over 60 years is the strong confirmation whatever the time (the estimate says so)', async () => {
    const cases = new FakeCases(
      caseView({
        settings: { range: { from: '1900-01-01', to: '1990-12-31', entered_as: 'solar' } },
      }),
    );
    const { s } = store({ cases });
    await s.refresh();
    expect(s.level).toBe('confirm');
    expect(s.estimate?.notes).toContain('range_over_confirm');
  });

  it('asks the server for its own estimate when the server is first in the order', async () => {
    const cases = new FakeCases(
      caseView({ settings: { runner_order: ['server', 'browser-worker'] } }),
    );
    const client = fakeClient({ estimate: vi.fn(async () => estimateOf('run')) });
    const { s, runner, jobs } = store({ cases, client });
    await s.refresh();
    expect(client.estimate).toHaveBeenCalledWith(ID);
    expect(runner.benchmark).not.toHaveBeenCalled();
    expect(s.runner).toBe('server');
    expect(s.level).toBe('run');
    await vi.advanceTimersByTimeAsync(5000);
    expect(client.derive).not.toHaveBeenCalled();
    expect(jobs).toHaveLength(0);
  });
});

describe('cancel, supersede, lost and failed runs', () => {
  it('cancel keeps the previous result and does not start again by itself', async () => {
    const { s, jobs, cases } = store();
    await s.refresh();
    jobs[0]?.finish(resultOf({ input_hash: 'b'.repeat(64) }));
    await settle();
    expect(s.result?.input_hash).toBe('b'.repeat(64));

    cases.case = caseView({ settings: { range: { ...SHORT, to: '1990-05-04' } } });
    await s.refresh();
    expect(jobs).toHaveLength(2);
    expect(s.status).toBe('running');
    s.cancel();
    await settle();
    expect(jobs[1]?.cancel).toHaveBeenCalled();
    expect(s.failure).toBeNull();
    expect(s.result?.input_hash).toBe('b'.repeat(64));
    expect(s.resultCurrent).toBe(false);
    expect(s.status).toBe('ready');
    // the same input, saved again: the person said stop, so nothing restarts
    cases.case = { ...(cases.case as CaseView), title: 'Renamed' };
    await s.refresh();
    expect(jobs).toHaveLength(2);
  });

  it('an edit that changes the input stops the running search and starts the new one', async () => {
    const { s, jobs, cases } = store();
    await s.refresh();
    expect(jobs).toHaveLength(1);
    cases.case = caseView({ settings: { range: { ...SHORT, to: '1990-05-10' } } });
    await s.refresh();
    await settle();
    expect(jobs[0]?.cancel).toHaveBeenCalled();
    expect(jobs).toHaveLength(2);
    expect(s.status).toBe('running');
    jobs[1]?.finish(resultOf());
    await settle();
    expect(s.status).toBe('done');
  });

  it('an edit that leaves the input alone (the title) does not run again', async () => {
    const { s, jobs, cases } = store();
    await s.refresh();
    jobs[0]?.finish(resultOf());
    await settle();
    cases.case = { ...(cases.case as CaseView), title: 'Another name' };
    await s.refresh();
    await settle();
    expect(jobs).toHaveLength(1);
    expect(s.status).toBe('done');
  });

  it('a lost worker is a failure the screens can word, and the previous result stays', async () => {
    const { s, jobs, cases } = store();
    await s.refresh();
    jobs[0]?.finish(resultOf({ input_hash: 'b'.repeat(64) }));
    await settle();
    cases.case = caseView({ settings: { range: { ...SHORT, to: '1990-05-12' } } });
    await s.refresh();
    jobs[1]?.fail(new RunnerError('WORKER_LOST', 'silence'));
    await settle();
    expect(s.status).toBe('failed');
    expect(s.lost).toBe(true);
    expect(s.failure).toEqual({ code: 'WORKER_LOST', detail: 'silence', runner: 'browser-worker' });
    expect(s.result?.input_hash).toBe('b'.repeat(64));
    // a failure is not retried by itself
    await vi.advanceTimersByTimeAsync(5000);
    expect(jobs).toHaveLength(2);
  });

  it('a failed derive leaves the case alone and says why; a new answer clears it', async () => {
    const { s, jobs, cases } = store();
    await s.refresh();
    jobs[0]?.fail(new RunnerError('INTERNAL'));
    await settle();
    expect(s.status).toBe('failed');
    expect(s.failure?.code).toBe('INTERNAL');
    expect(cases.patchSettings).not.toHaveBeenCalled();
    expect(s.blockedBy).toBeNull();
    cases.case = caseView({ settings: { range: { ...SHORT, to: '1990-05-20' } } });
    await s.refresh();
    expect(s.failure).toBeNull();
    expect(s.status).toBe('running');
  });

  it('progress tells the time left from the rate of the current phase', async () => {
    let now = 1000;
    const { s, jobs } = store({ clock: () => now });
    await s.refresh();
    const on = jobs[0]?.on;
    on?.progress?.({ phase: 'pillars', done: 0, total: 100 });
    expect(s.remainingMs).toBeNull();
    now = 3000;
    on?.progress?.({ phase: 'pillars', done: 20, total: 100 });
    expect(s.progress).toEqual({ phase: 'pillars', done: 20, total: 100 });
    expect(s.remainingMs).toBe(8000);
    now = 4000;
    on?.progress?.({ phase: 'sun', done: 5, total: 10 });
    expect(s.remainingMs).toBeNull();
    jobs[0]?.finish(resultOf());
    await settle();
    expect(s.progress).toBeNull();
  });
});

describe('the summary cache', () => {
  it('a browser run writes the three narrowest windows back', async () => {
    const { s, jobs, client } = store();
    await s.refresh();
    jobs[0]?.finish(
      resultOf({
        windows: [window(0, 900), window(1000, 1100), window(2000, 2500), window(3000, 3050)],
        windows_total: 4,
        conflicts: [],
      }),
    );
    await settle();
    expect(client.putSummary).toHaveBeenCalledTimes(1);
    const sent = vi.mocked(client.putSummary).mock.calls[0];
    expect(sent?.[0]).toBe(ID);
    expect(sent?.[1]).toMatchObject({
      input_hash: HASH,
      stage: 'hard',
      runner: 'browser-worker',
      computed_at: '2026-11-12T12:00:00.000Z',
      conflicts: 0,
      best: [
        { start: 3000, end: 3050 },
        { start: 1000, end: 1100 },
        { start: 2000, end: 2500 },
      ],
    });
  });

  it('a failed write is not a failed search', async () => {
    const client = fakeClient({
      putSummary: vi.fn(async () => Promise.reject(new AppError('INTERNAL'))),
    });
    const { s, jobs } = store({ client });
    await s.refresh();
    jobs[0]?.finish(resultOf());
    await settle();
    expect(s.status).toBe('done');
    expect(s.failure).toBeNull();
  });
});

describe('a case that was computed with an older engine or pack', () => {
  it('prompts a rerun instead of showing the old numbers, and clears once it has run', async () => {
    const cases = new FakeCases(
      caseView({ stale: ['pack', 'no_summary'], answers: PILLAR, settings: { range: LONG } }),
    );
    const { s, jobs } = store({ cases, runner: fakeRunner(MEDIUM) });
    await s.refresh();
    expect(s.status).toBe('ready');
    expect(s.stale).toEqual(['pack']);
    expect(s.result).toBeNull();
    expect(jobs).toHaveLength(0);
    const ran = s.run();
    await settle();
    jobs[0]?.finish(resultOf());
    await ran;
    expect(s.stale).toEqual([]);
  });

  it('a small search is simply run again at once', async () => {
    const cases = new FakeCases(caseView({ stale: ['engine'] }));
    const { s, jobs } = store({ cases });
    await s.refresh();
    expect(jobs).toHaveLength(1);
  });
});

describe('where it runs', () => {
  it('COMPUTE_DISABLED from the server falls back to the browser runner and keeps the reason', async () => {
    const cases = new FakeCases(
      caseView({ settings: { runner_order: ['server', 'browser-worker'] } }),
    );
    const client = fakeClient({
      derive: vi.fn(async () => {
        throw new AppError('COMPUTE_DISABLED', {
          errors: [{ code: 'PERSON_DISABLED', detail: 'Server compute is off' }],
        });
      }),
    });
    const { s, jobs, runner } = store({ cases, client });
    await s.refresh();
    await settle();
    expect(client.derive).toHaveBeenCalledTimes(1);
    expect(s.serverOff).toBe('person');
    expect(runner.benchmark).toHaveBeenCalled();
    expect(jobs).toHaveLength(1);
    expect(s.runner).toBe('browser-worker');
    jobs[0]?.finish(resultOf());
    await settle();
    expect(s.status).toBe('done');
    expect(s.ranOn).toBe('browser-worker');
  });

  it('capabilities that say the server is off plan the browser and list what only the server can do', async () => {
    const cases = new FakeCases(
      caseView({ settings: { soft: { enabled: true, techniques: ['swiss_only'] } } }),
    );
    const client = fakeClient({
      capabilities: vi.fn(async () => caps({ available: false, operator_enabled: false })),
    });
    const { s } = store({ cases, client });
    await s.refresh();
    expect(s.serverOff).toBe('operator');
    expect(s.runner).toBe('browser-worker');
    expect(s.unavailable).toEqual([
      {
        what: 'technique',
        id: 'swiss_only',
        requires: 'ephemeris.swiss',
        reason: 'server_disabled_by_operator',
      },
    ]);
  });

  it('offline: capabilities fail, the browser still runs', async () => {
    const client = fakeClient({
      capabilities: vi.fn(async () => Promise.reject(new AppError('NETWORK_ERROR'))),
    });
    const { s, jobs } = store({ client });
    await s.refresh();
    expect(s.offline).toBe(true);
    expect(s.runner).toBe('browser-worker');
    expect(jobs).toHaveLength(1);
  });

  it('no worker and no server is blocked in words: no runner here', async () => {
    const client = fakeClient({
      capabilities: vi.fn(async () => Promise.reject(new AppError('NETWORK_ERROR'))),
    });
    const cases = new FakeCases(caseView({ answers: PILLAR }));
    const r = fakeRunner();
    const s = new RunStore({
      cases,
      client,
      runner: r.runner,
      resolveTz: fakeTz(),
      browser: false,
    });
    await s.refresh();
    expect(s.status).toBe('blocked');
    expect(s.blockedBy).toBe('no_runner');
    expect(s.runner).toBeNull();
    expect(await s.run()).toBe(false);
  });

  it('a worker that cannot start sends the search to the server, when the order allows', async () => {
    const cases = new FakeCases(
      caseView({ settings: { runner_order: ['browser-worker', 'server'] } }),
    );
    const r = fakeRunner();
    r.runner.benchmark.mockRejectedValueOnce(new RunnerError('UNAVAILABLE', 'no_worker'));
    const client = fakeClient({ estimate: vi.fn(async () => estimateOf('run')) });
    const { s } = store({ cases, client, runner: r });
    await s.refresh();
    expect(s.runner).toBe('server');
    expect(client.estimate).toHaveBeenCalled();
  });

  it('use() moves the next run to the server for this visit', async () => {
    const cases = new FakeCases(caseView({ answers: PILLAR, settings: { range: LONG } }));
    const client = fakeClient({ estimate: vi.fn(async () => estimateOf('run')) });
    const { s } = store({ cases, client, runner: fakeRunner(MEDIUM) });
    await s.refresh();
    expect(s.runner).toBe('browser-worker');
    s.use('server');
    await settle();
    expect(s.runner).toBe('server');
    expect(s.preferred).toBe('server');
  });

  it('a server job is polled to the end, with its progress, and the server writes the summary', async () => {
    const cases = new FakeCases(
      caseView({ settings: { runner_order: ['server', 'browser-worker'] } }),
    );
    const job = (
      state: 'queued' | 'running' | 'done',
      progress: Progress | null,
      result: DeriveResult | null,
    ) => ({
      id: 'j'.repeat(26),
      case_id: ID,
      state,
      progress,
      estimate: estimateOf('auto'),
      started_at: null,
      finished_at: null,
      result,
      error: null,
    });
    const client = fakeClient({
      derive: vi.fn(async () => ({ mode: 'job' as const, job: job('queued', null, null) })),
      job: vi
        .fn()
        .mockResolvedValueOnce(job('running', { phase: 'pillars', done: 1, total: 4 }, null))
        .mockResolvedValueOnce(job('done', null, resultOf())),
    });
    const { s } = store({ cases, client });
    await s.refresh();
    await settle();
    expect(s.status).toBe('running');
    expect(client.derive).toHaveBeenCalledWith(ID, MANUAL);
    await vi.advanceTimersByTimeAsync(500);
    expect(s.progress).toEqual({ phase: 'pillars', done: 1, total: 4 });
    await vi.advanceTimersByTimeAsync(500);
    expect(s.status).toBe('done');
    expect(s.ranOn).toBe('server');
    expect(client.putSummary).not.toHaveBeenCalled();
  });

  it('cancelling a server job asks the server to stop it', async () => {
    const cases = new FakeCases(
      caseView({ settings: { runner_order: ['server', 'browser-worker'] } }),
    );
    const running = {
      id: 'j'.repeat(26),
      case_id: ID,
      state: 'running' as const,
      progress: null,
      estimate: estimateOf('auto'),
      started_at: null,
      finished_at: null,
      result: null,
      error: null,
    };
    const client = fakeClient({
      derive: vi.fn(async () => ({ mode: 'job' as const, job: running })),
      job: vi.fn(async () => running),
    });
    const { s } = store({ cases, client });
    await s.refresh();
    await settle();
    s.cancel();
    await settle();
    expect(client.cancelJob).toHaveBeenCalledWith(ID, running.id);
    expect(s.status).toBe('ready');
    expect(s.failure).toBeNull();
  });

  it('COMPUTE_TOO_LARGE is shown as a failure, not retried', async () => {
    const cases = new FakeCases(
      caseView({ settings: { runner_order: ['server', 'browser-worker'] } }),
    );
    const client = fakeClient({
      derive: vi.fn(async () => {
        throw new AppError('COMPUTE_TOO_LARGE');
      }),
    });
    const { s } = store({ cases, client });
    await s.refresh();
    await settle();
    expect(s.status).toBe('failed');
    expect(s.failure).toEqual({ code: 'COMPUTE_TOO_LARGE', runner: 'server' });
    await vi.advanceTimersByTimeAsync(5000);
    expect(client.derive).toHaveBeenCalledTimes(1);
  });
});

describe('what stops it before it starts', () => {
  it('unsaved answers block the search (the server copy would be stale)', async () => {
    const cases = new FakeCases();
    cases.flush.mockResolvedValue(false);
    const { s, jobs } = store({ cases });
    await s.refresh();
    expect(s.status).toBe('blocked');
    expect(s.blockedBy).toBe('unsaved');
    expect(jobs).toHaveLength(0);
    cases.flush.mockResolvedValue(true);
    await s.refresh();
    expect(s.blockedBy).toBeNull();
    expect(jobs).toHaveLength(1);
  });

  it('a pause that ends while the person is still typing does not send the draft early', async () => {
    const cases = new FakeCases();
    cases.unsaved = true;
    const { s, jobs } = store({ cases });
    s.schedule();
    await vi.advanceTimersByTimeAsync(400);
    expect(cases.flush).not.toHaveBeenCalled();
    expect(jobs).toHaveLength(0);
    // a person pressing Run does want it saved first
    cases.flush.mockImplementation(async () => {
      cases.unsaved = false;
      return true;
    });
    const ran = s.run();
    await settle();
    expect(cases.flush).toHaveBeenCalled();
    expect(jobs).toHaveLength(1);
    jobs[0]?.finish(resultOf());
    expect(await ran).toBe(true);
  });

  it('a range outside 1900 to 2030 and a missing pack are named', async () => {
    const cases = new FakeCases(
      caseView({
        settings: { range: { from: '1800-01-01', to: '1800-02-01', entered_as: 'solar' } },
      }),
    );
    const { s } = store({ cases });
    await s.refresh();
    expect(s.blockedBy).toBe('range_out_of_span');

    const noPack = store({ client: fakeClient({ pack: vi.fn(async () => ({ pack: null })) }) });
    await noPack.s.refresh();
    expect(noPack.s.blockedBy).toBe('no_pack');
  });

  it('writes the source of the civil-time data into the case once, and keeps a differing one as a note', async () => {
    const source = { kind: 'server' as const, hash: 'd'.repeat(64) };
    const tz = vi.fn(async () => ({ tz: { source, places: {} }, differs: false }));
    const { s, cases } = store({ resolveTz: tz });
    await s.refresh();
    expect(cases.patchSettings).toHaveBeenCalledWith({ tz_source: source });
    cases.patchSettings.mockClear();
    cases.case = caseView({ settings: { tz_source: source } });
    await s.refresh();
    expect(cases.patchSettings).not.toHaveBeenCalled();

    const differs = vi.fn(async () => ({
      tz: { source: { kind: 'browser' as const }, places: {} },
      differs: true,
    }));
    const other = store({
      resolveTz: differs,
      cases: new FakeCases(caseView({ settings: { tz_source: source } })),
    });
    await other.s.refresh();
    expect(other.s.tzDiffers).toBe(true);
    expect(other.cases.patchSettings).not.toHaveBeenCalled();
  });
});

describe('leaving', () => {
  it('destroy stops the pause, the search and the worker', async () => {
    const { s, jobs, runner } = store();
    await s.refresh();
    s.destroy();
    await settle();
    expect(jobs[0]?.cancel).toHaveBeenCalled();
    expect(runner.dispose).toHaveBeenCalled();
    s.schedule();
    s.destroy();
    await vi.advanceTimersByTimeAsync(1000);
    expect(jobs).toHaveLength(1);
  });
});
