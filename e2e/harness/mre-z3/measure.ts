// MRE Z3: the hard stage timed the way a person meets it, in one function that Node and a browser worker both run. A runner starts, takes
// the on-device benchmark, makes its estimate from the unit counts, then derives: `first_ms` is the first derive after that benchmark
// (cold library tables and JIT, what a fresh worker or server job pays), `warm_ms` the best of two more. Nothing here reads a random source.
import { derive } from '../../../packages/core/src/rectify/engine/derive.js';
import { buildDeriveInput } from '../../../packages/core/src/rectify/engine/input.js';
import {
  countUnits,
  estimate,
  estimateNotes,
  runBenchmark,
} from '../../../packages/core/src/rectify/estimate/index.js';
import type { DeriveParams } from '../mre-parity/derive/run.js';

export interface HardRow {
  low_ms: number;
  point_ms: number;
  high_ms: number;
  level: string;
  startup_ms: number;
  first_ms: number;
  warm_ms: number;
  windows_total: number;
  questions: number;
}

export async function measureHard(p: DeriveParams, now: () => number): Promise<HardRow> {
  const bench = runBenchmark({ runner: p.runner, now });
  const args = { settings: p.settings, answers: p.answers, pack: p.pack, stage: 'hard' } as const;
  const est = estimate({ units: countUnits(args), bench, notes: estimateNotes(args) });
  const input = buildDeriveInput({ stage: 'hard', ...p });
  let t0 = now();
  const r = await derive(input);
  const first_ms = now() - t0;
  let warm_ms = Number.POSITIVE_INFINITY;
  for (let i = 0; i < 2; i++) {
    t0 = now();
    await derive(input);
    warm_ms = Math.min(warm_ms, now() - t0);
  }
  return {
    low_ms: est.low_ms,
    point_ms: est.point_ms,
    high_ms: est.high_ms,
    level: est.level,
    startup_ms: bench.costs.startup_ms,
    first_ms,
    warm_ms,
    windows_total: r.windows_total,
    questions: r.next_questions.length,
  };
}
