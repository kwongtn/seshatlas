// EF: the benchmark on a noisy machine. The kernels are replaced by stubs that advance a VIRTUAL clock by a seeded, noisy time, so the
// run is deterministic and takes no real time: a busy spell makes every call that starts inside it several times slower (a call that starts in one is hit whole), and the first
// call of each kernel pays a cold start. A benchmark that trusts one cold sample gets a spell wrong whenever it lands on that sample; the
// warm-up and the median of three passes must not (one spell hits one pass at most; two spells in one unit would, and are not claimed).
import { describe, expect, it, vi } from 'vitest';
import {
  answered,
  hardQuestion,
  settingsOf,
  testPack,
  yearPillar,
} from '../engine/e2a.fixtures.js';
import { mulberry32 } from '../testing/prng.js';
import { BENCHMARK_BUDGET_MS, type QuestionPack } from '../types.js';
import { runBenchmark } from './benchmark.js';
import { estimate } from './estimate.js';
import { countUnits } from './units.js';

/** Per call, in virtual ms (one benchmark run of the unit is one call of the pillar and the sun kernel, three of the angle kernels). */
const sim = vi.hoisted(() => ({
  t: 0,
  seen: new Set<string>(),
  slow: 1,
  spells: [] as { from: number; to: number; factor: number }[],
  jitter: (): number => 1,
  cost: { pillar: 2.6, sun: 14, angle: 0.6 } as Record<string, number>,
  cold: { pillar: 9, sun: 9, angle: 6 } as Record<string, number>,
  call(kind: string): never[] {
    const first = !sim.seen.has(kind);
    sim.seen.add(kind);
    const spell = sim.spells.find((s) => sim.t >= s.from && sim.t < s.to);
    const base = (sim.cost[kind] as number) * sim.slow * sim.jitter();
    sim.t += (spell ? base * spell.factor : base) + (first ? (sim.cold[kind] as number) : 0);
    return [];
  },
}));
vi.mock('../pillars/index.js', () => ({ pillarSegments: () => sim.call('pillar') }));
vi.mock('../sun/index.js', () => ({ sunStateIntervals: () => sim.call('sun') }));
vi.mock('../angles/index.js', () => ({
  signIntervals: () => sim.call('angle'),
  moonSignIntervals: () => sim.call('angle'),
}));

/** One benchmark on the virtual machine: `seed` null is a quiet one; otherwise one busy spell of 8 to 30 ms, 3 to 6 times slower, and 4% jitter on every call. */
function bench(seed: number | null, slow = 1) {
  sim.t = 0;
  sim.seen.clear();
  sim.slow = slow;
  const rnd = mulberry32((seed ?? 0) + 1);
  sim.spells =
    seed === null
      ? []
      : [rnd() * 230].map((from) => ({ from, to: from + 8 + rnd() * 22, factor: 3 + rnd() * 3 }));
  sim.jitter = seed === null ? () => 1 : () => 0.96 + rnd() * 0.08;
  return runBenchmark({ runner: 'server', now: () => sim.t });
}

// A narrow case, as the e2e specs make them: two years, one place, three schools, one pruning answer, and seven cheap questions.
const pack: QuestionPack = (() => {
  const p = testPack();
  return {
    ...p,
    questions: [
      ...p.questions,
      hardQuestion('lunar', { kind: 'lunar_date' }),
      hardQuestion('yun', { kind: 'yun_age', sect: 1 }),
      hardQuestion('zodiac', { kind: 'zodiac_animal' }),
    ],
  };
})();
const school = (id: string, late = true) => ({
  id,
  late_zi_next_day: late,
  true_solar_time: false,
  year_divide: 'lichun' as const,
});
const narrow = () =>
  countUnits({
    settings: settingsOf({
      range: { from: '1981-01-01', to: '1982-12-31', entered_as: 'solar' },
      schools: [
        school('a'),
        school('b', false),
        { ...school('c'), year_divide: 'lunar_new_year' as const },
      ],
    }),
    answers: { year_pillar: answered(yearPillar) },
    pack,
    stage: 'hard',
  });

const SEEDS = Array.from({ length: 20 }, (_, i) => i);

describe('runBenchmark on a noisy machine (virtual clock, seeded busy spells)', () => {
  const clean = bench(null);
  const keys = ['pillar_segment_us', 'sun_day_us', 'angle_solve_us'] as const;

  it('leaves the cold start out of the unit costs and reports it as startup_ms', () => {
    // Per-call costs 2.6 / 14 / 3 x 0.6 ms: the cost of a unit is the warm run, never the cold one that also built the tables.
    expect(clean.costs.pillar_segment_us).toBeCloseTo((2.6 * 1000) / 47_716, 2);
    expect(clean.costs.sun_day_us).toBeCloseTo((14 * 1000) / 240, 0);
    expect(clean.costs.angle_solve_us).toBeCloseTo((3 * 0.6 * 1000) / 600, 0);
    expect(clean.costs.startup_ms).toBeCloseTo(9 + 9 + 6, 0);
  });

  it('stays within a quarter of the quiet costs in at least 19 of 20 noisy runs, and the narrow case stays auto', () => {
    const ok = SEEDS.filter((s) => {
      const b = bench(s);
      return keys.every(
        (k) => b.costs[k] <= 1.25 * clean.costs[k] && b.costs[k] >= 0.8 * clean.costs[k],
      );
    });
    expect(ok.length).toBeGreaterThanOrEqual(19);
    const units = narrow();
    expect(estimate({ units, bench: clean }).level).toBe('auto');
    const auto = SEEDS.filter((s) => estimate({ units, bench: bench(s) }).level === 'auto');
    expect(auto.length).toBeGreaterThanOrEqual(19);
  });

  it('takes about its budget, never much more than twice, also on a device six times slower', () => {
    for (const s of [null, ...SEEDS]) {
      const d = bench(s).duration_ms;
      expect(d).toBeGreaterThan(BENCHMARK_BUDGET_MS * 0.5);
      expect(d).toBeLessThan(2.2 * BENCHMARK_BUDGET_MS);
    }
    // Slow: the cap stops the passes after the first, so the wait grows by a run or two, not six times.
    expect(bench(null, 6).duration_ms).toBeLessThan(2.8 * BENCHMARK_BUDGET_MS);
  });
});
