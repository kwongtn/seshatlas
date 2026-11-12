// MRE.6 SW: fakes for the soft-stage tests of the run store and the run panel. Test-only (not imported by the app).
// A browser runner whose jobs the test finishes by hand, a fake server client, and a pack with one technique per kind of runner.
import {
  type AnswersMap,
  type Benchmark,
  type DeriveInput,
  type DeriveResult,
  type Progress,
  QuestionPack,
  type TimeWindow,
  type TzSet,
} from '@seshatlas/core';
import { type Mock, vi } from 'vitest';
import { RunnerError } from '../runner/browser-runner.js';
import { at, BENCH, caps, estimateOf, PACK, resultOf, window as windowOf } from './run.fixtures.js';
import type { RunClient, RunnerLike } from './run.svelte.js';

export function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  promise.catch(() => {});
  return { promise, resolve, reject };
}

export interface FakeJob {
  input: DeriveInput;
  on: { progress?: (p: Progress) => void };
  finish(r: DeriveResult): void;
  fail(e: unknown): void;
  cancel: Mock<() => void>;
}

/** A browser runner whose jobs the test finishes, fails and reports on by hand. */
export function fakeRunner(bench: Benchmark = BENCH) {
  const jobs: FakeJob[] = [];
  const runner = {
    warm: vi.fn(async () => {}),
    benchmark: vi.fn(async () => bench),
    dispose: vi.fn(),
    start: vi.fn((input: DeriveInput, on: { progress?: (p: Progress) => void } = {}) => {
      const d = deferred<DeriveResult>();
      const job: FakeJob = {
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

export function fakeClient(over: Partial<RunClient> = {}) {
  return {
    pack: vi.fn(async () => ({ pack: PACK_SOFT })),
    capabilities: vi.fn(async () => caps()),
    estimate: vi.fn(async () => estimateOf('auto', 'server')),
    derive: vi.fn(async () => ({ mode: 'inline' as const, result: resultOf() })),
    job: vi.fn(),
    cancelJob: vi.fn(async () => ({})),
    putSummary: vi.fn(async () => ({})),
    ...over,
  } satisfies RunClient;
}

export const MANUAL: TzSet = { source: { kind: 'manual' }, places: {} };

const technique = (id: string, kind: string, tradition: string, requires: string[]) => ({
  ...(PACK.techniques[0] ?? {}),
  id,
  kind,
  tradition,
  name: { en: `Technique ${id}` },
  requires,
});

const words = { en: 'x' };

/** The run-store pack with a technique for each place it can run: the browser (angles, pillars) and the server only (Swiss). */
export const PACK_SOFT = QuestionPack.parse({
  ...PACK,
  questions: [
    ...PACK.questions,
    {
      id: 'marriage',
      category: 'events',
      strength: 'soft',
      predicate: { kind: 'technique_rule', technique: 'astro_tech' },
      repeat: 3,
      reliability: 0.6,
      effort: 3,
      text: words,
      why: words,
    },
  ],
  techniques: [
    technique('astro_tech', 'western.transit_to_angle', 'western', [
      'kernel.angles',
      'ephemeris.astronomy',
    ]),
    technique('bazi_tech', 'bazi.dayun_liunian', 'bazi', ['kernel.pillars']),
    technique('swiss_only', 'western.secondary_progression', 'western', [
      'kernel.angles',
      'ephemeris.swiss',
    ]),
  ],
});

/** One dated event: what the soft stage counts. */
export const MARRIAGE = {
  state: 'answered' as const,
  value: { kind: 'event' as const, category: 'marriage' as const, date: '2010-05' },
  answered_at: at,
  history: [],
};
export const EVENT: AnswersMap = { marriage: MARRIAGE };

export const soft = (techniques: string[], enabled = true) => ({ enabled, techniques });

/** The hard result: two windows. */
export const HARD_WINDOWS: TimeWindow[] = [windowOf(1000, 2000), windowOf(5000, 6000)];
export const hardResult = (over: Partial<DeriveResult> = {}) =>
  resultOf({ windows: HARD_WINDOWS, windows_total: HARD_WINDOWS.length, ...over });

export const support = (held: number, tried: number, holdout: boolean | null = null) => ({
  held,
  tried,
  control: [
    { shift_min: -20, held: 1, tried },
    { shift_min: 20, held: 0, tried },
  ],
  holdout_stable: holdout,
});

/** What a soft run returns for its input: the given windows with a count each (the first holds `held` of `tried`, the rest none). */
export function softResultFor(input: DeriveInput, held = 3, tried = 4): DeriveResult {
  const windows = (input.windows ?? []).map((w, i) => ({
    ...w,
    support: support(i === 0 ? held : 0, tried, true),
  }));
  return resultOf({
    stage: 'soft',
    windows,
    windows_total: windows.length,
    charts: { made: 2, skipped: 1 },
    capabilities_used: ['civil.tz'],
  });
}
