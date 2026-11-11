// MRE.2b R1: the worker's message handling, with a fake clock and the real `derive` on a tiny input.
import { derive, type Progress, RUNNER_TIMING, type RunHooks } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { smallInput } from './runner.fixtures.js';
import { createHandler, type WorkerEnv, type WorkerOut } from './worker-handler.js';

function rig(over: Partial<WorkerEnv> = {}) {
  const out: WorkerOut[] = [];
  let clock = 0;
  const env: WorkerEnv = {
    post: (e) => out.push(e),
    now: () => clock,
    turn: () => Promise.resolve(),
    ...over,
  };
  return {
    out,
    handle: createHandler(env),
    advance: (ms: number) => {
      clock += ms;
    },
    types: () => out.map((e) => e.type),
  };
}
const start = (job: string, input = smallInput()) => ({ type: 'start', job, input });

describe('worker handler: a derive', () => {
  it('runs the real derive on a small input and posts progress, then the result', async () => {
    const r = rig();
    await r.handle(start('j1'));
    const last = r.out.at(-1);
    expect(last).toMatchObject({ type: 'result', job: 'j1' });
    expect(r.types()).toContain('progress');
    const direct = await derive(smallInput());
    expect(last?.type === 'result' ? last.result : null).toEqual(direct);
  });

  it('a range outside the span is INPUT_INVALID with a short word, not data', async () => {
    const r = rig();
    await r.handle(start('j2', smallInput({ from: '1850-01-01', to: '1850-01-03' })));
    expect(r.out.at(-1)).toEqual({
      type: 'error',
      job: 'j2',
      code: 'INPUT_INVALID',
      detail: 'range_out_of_span',
    });
  });

  it('a message that is not a valid start is refused when it names a job, ignored when it does not', async () => {
    const r = rig();
    await r.handle({ type: 'start', job: 'j3', input: { nonsense: true } });
    expect(r.out.at(-1)).toEqual({
      type: 'error',
      job: 'j3',
      code: 'INPUT_INVALID',
      detail: 'schema',
    });
    const n = r.out.length;
    await r.handle(null);
    await r.handle({ type: 'start' });
    await r.handle({ type: 'who' });
    expect(r.out).toHaveLength(n);
  });

  it('an unexpected throw is INTERNAL with the error name only', async () => {
    const r = rig({
      derive: () => Promise.reject(new TypeError('secret answer text')),
    });
    await r.handle(start('j4'));
    expect(r.out.at(-1)).toEqual({
      type: 'error',
      job: 'j4',
      code: 'INTERNAL',
      detail: 'TypeError',
    });
  });

  it('a second start while one runs is refused as busy', async () => {
    let release!: () => void;
    const gate = new Promise<void>((ok) => {
      release = ok;
    });
    const r = rig({
      derive: async () => {
        await gate;
        return derive(smallInput());
      },
    });
    const first = r.handle(start('a'));
    await r.handle(start('b'));
    expect(r.out).toContainEqual({ type: 'error', job: 'b', code: 'INTERNAL', detail: 'busy' });
    release();
    await first;
    expect(r.out.at(-1)).toMatchObject({ type: 'result', job: 'a' });
  });
});

describe('worker handler: checkpoints', () => {
  const fake =
    (body: (hooks: RunHooks) => Promise<void>) => async (_i: unknown, hooks: RunHooks) => {
      await body(hooks);
      return derive(smallInput());
    };

  it('posts a heartbeat when 500 ms passed since the last message, and not before', async () => {
    let advance!: (ms: number) => void;
    const r = rig({
      derive: fake(async (hooks) => {
        advance(RUNNER_TIMING.heartbeat_ms - 1);
        await hooks.checkpoint();
        advance(1);
        await hooks.checkpoint();
        advance(RUNNER_TIMING.heartbeat_ms);
        await hooks.checkpoint();
      }),
    });
    advance = r.advance;
    await r.handle(start('h'));
    const beats = r.out.filter((e) => e.type === 'heartbeat');
    expect(beats).toEqual([
      { type: 'heartbeat', job: 'h', at_ms: RUNNER_TIMING.heartbeat_ms },
      { type: 'heartbeat', job: 'h', at_ms: RUNNER_TIMING.heartbeat_ms * 2 },
    ]);
  });

  it('throttles progress inside a phase but never drops a new phase or the last step', async () => {
    let advance!: (ms: number) => void;
    const p = (phase: Progress['phase'], done: number, total: number): Progress => ({
      phase,
      done,
      total,
    });
    const r = rig({
      derive: fake(async (hooks) => {
        hooks.progress(p('pillars', 0, 10)); // first of its phase: posted
        advance(10);
        hooks.progress(p('pillars', 1, 10)); // 10 ms later, same phase: dropped
        advance(100);
        hooks.progress(p('pillars', 2, 10)); // 110 ms after the last post: posted
        hooks.progress(p('pillars', 10, 10)); // the last step: posted
        hooks.progress(p('sun', 0, 5)); // a new phase: posted
      }),
    });
    advance = r.advance;
    await r.handle(start('p'));
    const got = r.out.flatMap((e) => (e.type === 'progress' ? [e.progress] : []));
    expect(got).toEqual([
      p('pillars', 0, 10),
      p('pillars', 2, 10),
      p('pillars', 10, 10),
      p('sun', 0, 5),
    ]);
  });

  it('a cancel message is read at the next checkpoint and ends the job as CANCELLED', async () => {
    const turns: (() => void)[] = [];
    const r = rig({
      turn: () => new Promise<void>((ok) => turns.push(ok)),
      derive: async (_i, hooks) => {
        await hooks.checkpoint();
        await hooks.checkpoint(); // never reached once cancelled
        return derive(smallInput());
      },
    });
    const done = r.handle(start('c'));
    await r.handle({ type: 'cancel', job: 'other' }); // a cancel for another job changes nothing
    await r.handle({ type: 'cancel', job: 'c' });
    turns.shift()?.();
    await done;
    expect(r.out.at(-1)).toEqual({ type: 'error', job: 'c', code: 'CANCELLED' });
  });
});

describe('worker handler: the benchmark', () => {
  it('posts the figures of this device in the shape of Benchmark', async () => {
    const r = rig({ now: () => performance.now() });
    await r.handle({ type: 'benchmark', id: 7, chart: false });
    const e = r.out.at(-1);
    expect(e?.type).toBe('benchmark');
    if (e?.type !== 'benchmark') return;
    expect(e.id).toBe(7);
    expect(e.benchmark.runner).toBe('browser-worker');
    expect(e.benchmark.costs.pillar_segment_us).toBeGreaterThan(0);
  });

  it('is refused while a derive runs (it would measure the derive)', async () => {
    let release!: () => void;
    const gate = new Promise<void>((ok) => {
      release = ok;
    });
    const r = rig({
      derive: async () => {
        await gate;
        return derive(smallInput());
      },
    });
    const job = r.handle(start('x'));
    await r.handle({ type: 'benchmark', id: 1, chart: false });
    expect(r.out).toContainEqual({ type: 'benchmark_failed', id: 1 });
    release();
    await job;
  });
});
