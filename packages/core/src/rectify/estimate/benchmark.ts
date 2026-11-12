// MRE estimate/ (R3, EF): the on-device benchmark (contracts 7.3). It times the real kernels for about BENCHMARK_BUDGET_MS (never more
// than twice that) and returns unit costs. The clock is an argument (`now`): this file never reads one, so a test can inject a fake and a worker its own.
import { moonSignIntervals, signIntervals } from '../angles/index.js';
import { pillarSegments } from '../pillars/index.js';
import { sunStateIntervals } from '../sun/index.js';
import {
  BENCHMARK_BUDGET_MS,
  type Benchmark,
  type Interval,
  type RunnerKind,
  type SchoolConventions,
  type UnitCosts,
} from '../types.js';
import { ascMcSolves, moonSolves, sunDayUnits, walkSegments } from './formulas.js';

/**
 * A soft unit costs this many angle solves; a technique counts as `SOFT_KIND_UNITS[kind]` of them for each event and window
 * (formulas.ts). Measured by Z3 (docs/handoffs/mre-Z3-status.md): the guess was 50 for all five techniques, and the five really
 * differ from 20 to 1,100 angle solves a unit, so one factor was off by 0.3x to 20x.
 */
export const SOFT_UNIT_FACTOR = 10;
/** Milliseconds of one 紫微 chart when none was measured: `ziweiFacts` took 10 to 26 ms on the development laptop (plan 6.3, ADR-0046). */
export const DEFAULT_CHART_MS = 20;
/** Timed passes per unit; the unit cost is the median of them, so one pass that met a busy moment does not move it. */
const PASSES = 3;
/** Runs in a warm-up or a pass at most: a clock that never advances (or reads 0 ms for a fast kernel) must still end the loops. */
const MAX_REPS = 50;
/** The benchmark stops taking passes at this many budgets (about 400 ms): a slow or busy device must not wait for a benchmark. */
const CAP_BUDGETS = 2;

const DAY = 86_400_000;
const COMMON: SchoolConventions = {
  late_zi_next_day: true,
  true_solar_time: false,
  year_divide: 'lichun',
};
/**
 * The pillar probe walks ten years (47,716 segments). A segment costs more on a long walk than on a short one (hot, Apple M5, Node 24:
 * 0.04 us on two years, 0.05 on ten, 0.08 on twenty: the long walk allocates and collects more), and the question-phase constants
 * (`QUESTION_WALKS`, phases.ts) were fitted against a figure of about 0.055, which ten years reproduces and two years does not.
 */
const PILLAR_DAYS = 3652;
/** Where the probes run: a middle latitude, since the cost of a sun search moves with it (a day at 3 N costs up to twice one at 50 N). */
const PLACE = { lat: 25, lon: 101.69 };
const at = (days: number): Interval => ({
  start: Date.UTC(2000, 0, 1),
  end: Date.UTC(2000, 0, 1) + days * DAY,
});

/** One kernel being timed: what its cold run and warm-up showed, and the passes taken so far. */
interface Probe {
  work: () => unknown;
  units: number;
  cap: number;
  cold: number;
  /** Mean ms of a run in the warm-up. */
  each: number;
  /** Runs in a pass, so that a pass fills its slot. */
  reps: number;
  /** ms used so far, against `cap`. */
  used: number;
  passes: number[];
}

/**
 * One cold run, then a warm-up pass of half the unit's `share` ms. The warm-up repeats the work so the JIT has tiered up before anything
 * is timed (a pass in the middle of the tier-up reads 40% apart from the next), and its time is not a unit cost. The other half is cut
 * into `PASSES` slots, one per timed pass (`pass`), which repeat the work as often as the warm-up showed fits a slot.
 */
function warmUp(
  now: () => number,
  share: number,
  cap: number,
  units: number,
  work: () => unknown,
): Probe {
  const slot = share / 2 / PASSES;
  const t0 = now();
  work();
  const cold = now() - t0;
  const w0 = now();
  let runs = 0;
  do {
    work();
    runs++;
  } while (runs < MAX_REPS && now() - w0 < share / 2);
  const warm = now() - w0;
  const each = warm / runs;
  const reps = each > 0 ? Math.min(MAX_REPS, Math.max(1, Math.floor(slot / each))) : 1;
  return { work, units, cap, cold, each, reps, used: cold + warm, passes: [] };
}

/** One timed pass; after the first, only if it would not take the unit past its `cap` (a slow device). */
function pass(now: () => number, p: Probe): void {
  if (p.passes.length >= PASSES) return;
  if (p.passes.length > 0 && p.used + p.reps * p.each > p.cap) return;
  const s = now();
  for (let i = 0; i < p.reps; i++) p.work();
  const took = now() - s;
  p.used += took;
  p.passes.push(took / p.reps);
}

/** The median pass (the lower one when the cap left two), microseconds per unit, and the cold run's excess over it. */
function costOf(p: Probe) {
  const per =
    p.passes.length > 0
      ? ([...p.passes].sort((x, y) => x - y)[(p.passes.length - 1) >> 1] as number)
      : p.each;
  return { us: (per * 1000) / p.units, startup_ms: Math.max(0, p.cold - per) };
}

export type BenchmarkArgs = {
  runner: RunnerKind;
  now: () => number;
  budgetMs?: number;
  /** Milliseconds per 紫微 chart from `measureChartMs`; `DEFAULT_CHART_MS` when absent. */
  chart_ms?: number;
};

/**
 * Times the pillar segmenter, the sun-state search and the angle kernels (ASC, MC, Moon sign) on small fixed ranges and returns
 * microseconds per unit as `countUnits` counts them. Each unit is a cold run, a discarded warm-up and the median of three timed
 * passes (`probe`), about `BENCHMARK_BUDGET_MS` in all and never more than twice that, so one busy moment does not decide it. The 紫微 chart (a lazy `import('iztro')`) is not here: this function is
 * synchronous so the first-load bundle of a browser worker stays free of iztro; time one with `measureChartMs`
 * (chart-benchmark.ts) when a 紫微 technique is chosen and pass it as `chart_ms`.
 */
export function runBenchmark(a: BenchmarkArgs): Benchmark {
  const { now } = a;
  const budget = a.budgetMs ?? BENCHMARK_BUDGET_MS;
  const cap = CAP_BUDGETS * budget;
  const t0 = now();

  const pillarRange = at(PILLAR_DAYS);
  const pillarSegs = [{ from: pillarRange.start, to: pillarRange.end, offset_s: 8 * 3600 }];
  const sunRange = at(120);
  const angleRange = at(120);
  const probes = [
    warmUp(now, budget * 0.35, cap * 0.35, walkSegments(PILLAR_DAYS), () =>
      pillarSegments({ range: pillarRange, segs: pillarSegs, school: COMMON }),
    ),
    warmUp(now, budget * 0.35, cap * 0.35, sunDayUnits(120, 'dawn_or_dusk'), () =>
      sunStateIntervals({
        ...PLACE,
        range: sunRange,
        state: 'dawn_or_dusk',
        dark_below_deg: -6,
        light_above_deg: -0.833,
        marginMin: 0,
      }),
    ),
    warmUp(now, budget * 0.3, cap * 0.3, 2 * ascMcSolves(120) + moonSolves(120), () => {
      for (const body of ['asc', 'mc'] as const)
        signIntervals({ body, sign: 3, ...PLACE, range: angleRange, marginDeg: 0 });
      moonSignIntervals({ sign: 3, range: angleRange, marginDeg: 0 });
    }),
  ] as const;
  // One pass of each kernel in turn, three times over: a busy spell then lands on one pass of a kernel, not on all three.
  for (let i = 0; i < PASSES; i++) for (const p of probes) pass(now, p);
  const [pillar, sun, angle] = [costOf(probes[0]), costOf(probes[1]), costOf(probes[2])];

  const costs: UnitCosts = {
    pillar_segment_us: pillar.us,
    sun_day_us: sun.us,
    angle_solve_us: angle.us,
    soft_unit_us: SOFT_UNIT_FACTOR * angle.us,
    chart_ms: a.chart_ms ?? DEFAULT_CHART_MS,
    startup_ms: pillar.startup_ms + sun.startup_ms + angle.startup_ms,
  };
  return { runner: a.runner, duration_ms: now() - t0, costs };
}
