// MRE.2b R1: the state machine of the browser runner, driven through a worker shim (no real Worker, fake timers).
import {
  type DeriveResult,
  derive,
  RUNNER_TIMING,
  type WorkerEvent,
  type WorkerRequest,
} from '@seshatlas/core';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BrowserRunner,
  forgetSessionBenchmark,
  RunnerError,
  type WorkerLike,
} from './browser-runner.js';
import { BENCHMARK, smallInput } from './runner.fixtures.js';
import type { BenchEvent, BenchRequest } from './worker-handler.js';

class FakeWorker implements WorkerLike {
  sent: (WorkerRequest | BenchRequest)[] = [];
  terminated = false;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  onmessageerror: ((e: MessageEvent) => void) | null = null;
  postMessage(m: WorkerRequest | BenchRequest): void {
    this.sent.push(m);
  }
  terminate(): void {
    this.terminated = true;
  }
  /** What the worker would say; a terminated worker says nothing a real browser would deliver, but the shim lets a test try. */
  say(data: WorkerEvent | BenchEvent): void {
    this.onmessage?.(new MessageEvent('message', { data }));
  }
}

let RESULT: DeriveResult;

let workers: FakeWorker[];
const runner = () =>
  new BrowserRunner({
    createWorker: () => {
      const w = new FakeWorker();
      workers.push(w);
      return w;
    },
  });
const lastJob = (w: FakeWorker): string => {
  const m = w.sent.at(-1);
  if (m?.type !== 'start') throw new Error('no start message');
  return m.job;
};

beforeAll(async () => {
  RESULT = await derive(smallInput()); // a real result, so the client's schema check sees what a worker would send
});
beforeEach(() => {
  workers = [];
  forgetSessionBenchmark();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('BrowserRunner: a job', () => {
  it('posts start, reports progress and resolves with the result', async () => {
    const r = runner();
    const progress = vi.fn();
    const run = r.start(smallInput(), { progress });
    const w = workers[0] as FakeWorker;
    w.say({ type: 'ready' });
    expect(w.sent[0]).toMatchObject({ type: 'start', job: run.job });
    w.say({ type: 'progress', job: run.job, progress: { phase: 'prepare', done: 1, total: 2 } });
    expect(progress).toHaveBeenCalledWith({ phase: 'prepare', done: 1, total: 2 });
    expect(r.running).toBe(true);
    w.say({ type: 'result', job: run.job, result: RESULT });
    await expect(run.result).resolves.toEqual(RESULT);
    expect(r.running).toBe(false);
    expect(w.terminated).toBe(false); // the warm worker stays for the next job
  });

  it('maps an error event to a RunnerError with its code and detail', async () => {
    const run = runner().start(smallInput());
    (workers[0] as FakeWorker).say({
      type: 'error',
      job: run.job,
      code: 'INPUT_INVALID',
      detail: 'tz_coverage',
    });
    await expect(run.result).rejects.toMatchObject({
      code: 'INPUT_INVALID',
      detail: 'tz_coverage',
    });
  });

  it('ignores events of another job', async () => {
    const r = runner();
    const run = r.start(smallInput());
    const w = workers[0] as FakeWorker;
    w.say({ type: 'result', job: 'job-999', result: RESULT });
    expect(r.running).toBe(true);
    w.say({ type: 'result', job: run.job, result: RESULT });
    await expect(run.result).resolves.toEqual(RESULT);
  });

  it('a second start cancels the first and uses a new worker', async () => {
    const r = runner();
    const first = r.start(smallInput());
    const second = r.start(smallInput());
    await expect(first.result).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(workers).toHaveLength(2);
    expect((workers[0] as FakeWorker).terminated).toBe(true);
    (workers[1] as FakeWorker).say({
      type: 'result',
      job: lastJob(workers[1] as FakeWorker),
      result: RESULT,
    });
    await expect(second.result).resolves.toEqual(RESULT);
  });

  it('a worker that cannot be created is UNAVAILABLE, not a crash', async () => {
    const r = new BrowserRunner({
      createWorker: () => {
        throw new Error('no Worker here');
      },
    });
    await expect(r.start(smallInput()).result).rejects.toMatchObject({
      code: 'UNAVAILABLE',
      detail: 'no_worker',
    });
  });
});

describe('BrowserRunner: cancel', () => {
  it('terminates the worker and rejects with CANCELLED', async () => {
    const r = runner();
    const run = r.start(smallInput());
    const w = workers[0] as FakeWorker;
    run.cancel();
    expect(w.terminated).toBe(true);
    expect(r.running).toBe(false);
    await expect(run.result).rejects.toBeInstanceOf(RunnerError);
    await expect(run.result).rejects.toMatchObject({ code: 'CANCELLED' });
  });

  it('a late result after cancel is ignored, and the next job gets a fresh worker', async () => {
    const r = runner();
    const first = r.start(smallInput());
    const old = workers[0] as FakeWorker;
    first.cancel();
    old.say({ type: 'result', job: first.job, result: RESULT }); // a message that was already on its way
    await expect(first.result).rejects.toMatchObject({ code: 'CANCELLED' });
    const next = r.start(smallInput());
    expect(workers).toHaveLength(2);
    (workers[1] as FakeWorker).say({ type: 'result', job: next.job, result: RESULT });
    await expect(next.result).resolves.toEqual(RESULT);
  });

  it('cancelling a finished job does nothing', async () => {
    const r = runner();
    const run = r.start(smallInput());
    const w = workers[0] as FakeWorker;
    w.say({ type: 'result', job: run.job, result: RESULT });
    await run.result;
    run.cancel();
    expect(w.terminated).toBe(false);
  });

  it('dispose terminates the worker and fails a job in flight', async () => {
    const r = runner();
    const run = r.start(smallInput());
    r.dispose();
    expect((workers[0] as FakeWorker).terminated).toBe(true);
    await expect(run.result).rejects.toMatchObject({ code: 'CANCELLED' });
  });
});

describe('BrowserRunner: the watchdog', () => {
  const SILENCE = RUNNER_TIMING.silence_ms;

  it('silence for 10 s is WORKER_LOST and the worker is terminated', async () => {
    const r = runner();
    const run = r.start(smallInput());
    const caught = run.result.catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(SILENCE - 1);
    expect(r.running).toBe(true);
    await vi.advanceTimersByTimeAsync(2);
    expect(await caught).toMatchObject({ code: 'WORKER_LOST', detail: 'silence' });
    expect((workers[0] as FakeWorker).terminated).toBe(true);
    expect(r.running).toBe(false);
  });

  it('every message, a heartbeat included, resets the silence', async () => {
    const r = runner();
    const run = r.start(smallInput());
    const w = workers[0] as FakeWorker;
    for (let i = 0; i < 5; i++) {
      await vi.advanceTimersByTimeAsync(SILENCE - 500);
      w.say({ type: 'heartbeat', job: run.job, at_ms: i });
    }
    expect(r.running).toBe(true); // 45 s of running, never 10 s of silence
    w.say({ type: 'result', job: run.job, result: RESULT });
    await expect(run.result).resolves.toEqual(RESULT);
    await vi.advanceTimersByTimeAsync(SILENCE * 3); // an idle worker is not watched
    expect(w.terminated).toBe(false);
  });

  it('an error event of the worker object is WORKER_LOST', async () => {
    const run = runner().start(smallInput());
    (workers[0] as FakeWorker).onerror?.(new ErrorEvent('error'));
    await expect(run.result).rejects.toMatchObject({ code: 'WORKER_LOST', detail: 'worker_error' });
  });

  it('warm() resolves on ready and is lost on silence', async () => {
    const r = runner();
    const warm = r.warm();
    (workers[0] as FakeWorker).say({ type: 'ready' });
    await expect(warm).resolves.toBeUndefined();
    const dead = new BrowserRunner({ createWorker: () => new FakeWorker() });
    const lost = dead.warm().catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(SILENCE + 1);
    expect(await lost).toMatchObject({ code: 'WORKER_LOST' });
  });
});

describe('BrowserRunner: the benchmark', () => {
  const answer = (w: FakeWorker, id: number) =>
    w.say({ type: 'benchmark', id, benchmark: BENCHMARK });
  const idOf = (w: FakeWorker): number => {
    const m = w.sent.at(-1);
    if (m?.type !== 'benchmark') throw new Error('no benchmark message');
    return m.id;
  };

  it('is asked of the worker once per session, whatever the runner', async () => {
    const r = runner();
    const first = r.benchmark();
    const w = workers[0] as FakeWorker;
    await vi.advanceTimersByTimeAsync(0);
    expect(w.sent.at(-1)).toMatchObject({ type: 'benchmark', chart: false });
    answer(w, idOf(w));
    await expect(first).resolves.toEqual(BENCHMARK);
    await expect(r.benchmark()).resolves.toEqual(BENCHMARK);
    r.dispose();
    await expect(runner().benchmark()).resolves.toEqual(BENCHMARK); // another runner, same session
    expect(workers).toHaveLength(1);
    expect(w.sent.filter((m) => m.type === 'benchmark')).toHaveLength(1);
  });

  it('asks for a chart separately, and a chart figure also answers a plain request', async () => {
    const r = runner();
    const chart = r.benchmark({ chart: true });
    const w = workers[0] as FakeWorker;
    await vi.advanceTimersByTimeAsync(0);
    expect(w.sent.at(-1)).toMatchObject({ type: 'benchmark', chart: true });
    answer(w, idOf(w));
    await chart;
    await expect(r.benchmark()).resolves.toEqual(BENCHMARK);
    expect(w.sent.filter((m) => m.type === 'benchmark')).toHaveLength(1);
  });

  it('a failure is reported and not remembered', async () => {
    const r = runner();
    const first = r.benchmark().catch((e: unknown) => e);
    const w = workers[0] as FakeWorker;
    await vi.advanceTimersByTimeAsync(0);
    w.say({ type: 'benchmark_failed', id: idOf(w) });
    expect(await first).toMatchObject({ code: 'INTERNAL', detail: 'benchmark' });
    const again = r.benchmark();
    await vi.advanceTimersByTimeAsync(0);
    answer(w, idOf(w));
    await expect(again).resolves.toEqual(BENCHMARK);
  });

  it('waits for a running job instead of measuring it', async () => {
    const r = runner();
    const run = r.start(smallInput());
    const w = workers[0] as FakeWorker;
    const bench = r.benchmark();
    await vi.advanceTimersByTimeAsync(0);
    expect(w.sent.some((m) => m.type === 'benchmark')).toBe(false);
    w.say({ type: 'result', job: run.job, result: RESULT });
    await run.result;
    await vi.advanceTimersByTimeAsync(0);
    answer(w, idOf(w));
    await expect(bench).resolves.toEqual(BENCHMARK);
  });
});
