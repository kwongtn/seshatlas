// MRE engine/ (E2b): one hard answer over one variant's feasible time, in chunks. A kernel is one synchronous call, so the caller cuts a long
// hull into chunks of bounded cost and awaits a checkpoint between them (contracts 7.2). E1's note applies: a kernel cannot see past the
// range it is given, so each chunk is evaluated over the chunk plus a pad (the reach of the margin, the stated precision and the kernel's
// own look-around) and the result is cut back to the chunk. Chunk sizes come from a fixed cost table, never from a clock.
import { intersect, normalize } from '../interval/index.js';
import { evaluateHard, type KernelCache } from '../predicates/index.js';
import {
  type AnswerValue,
  type HardPredicateKind,
  type HardPredicateSpec,
  type Interval,
  type IntervalSet,
  MARGIN_UNITS,
  type Precision,
  type PredicateContext,
  type SchoolVariant,
} from '../types.js';
import { DeriveError } from './error.js';
import { CHECKPOINT_COST_MS, type Pacer } from './pace.js';

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

/**
 * Estimated cost of one call per year of hull, in laptop milliseconds (the numbers E1 measured for 20 years, divided by 20 and rounded up;
 * 真太阳时 and the Sun are the dear ones). Estimates, not measurements: they decide chunk sizes and checkpoint spacing, never a result.
 */
const COST_MS_PER_YEAR: Readonly<Record<HardPredicateKind, number>> = {
  pillar_equals: 1,
  hour_branch_in: 1,
  zodiac_animal: 2.5,
  yun_age: 3,
  lunar_date: 1,
  sun_state: 25,
  weekday: 0.2,
  clock_between: 0.2,
  date_between: 0.2,
  moon_sign: 2,
  asc_sign: 3,
  mc_sign: 3,
};
const TRUE_SOLAR_COST_MS_PER_YEAR = 50;
const WALKS_PILLARS = new Set<HardPredicateKind>([
  'pillar_equals',
  'hour_branch_in',
  'zodiac_animal',
]);

/** Estimated cost of one call per day of hull, in laptop milliseconds. */
export const costPerDay = (spec: HardPredicateSpec, school: SchoolVariant): number =>
  (school.true_solar_time && WALKS_PILLARS.has(spec.kind)
    ? TRUE_SOLAR_COST_MS_PER_YEAR
    : COST_MS_PER_YEAR[spec.kind]) / 365;

/** Days per chunk: what costs about `CHECKPOINT_COST_MS`, between a month and ten years. */
export const chunkDaysOf = (spec: HardPredicateSpec, school: SchoolVariant): number =>
  Math.min(3650, Math.max(30, Math.floor(CHECKPOINT_COST_MS / costPerDay(spec, school))));

const hullOf = (set: IntervalSet): Interval | null => {
  const first = set[0];
  const last = set[set.length - 1];
  return first && last ? { start: first.start, end: last.end } : null;
};

/** How many chunks the evaluation of a set will take (for the progress total). */
export function plannedChunks(
  space: IntervalSet,
  spec: HardPredicateSpec,
  school: SchoolVariant,
): number {
  const h = hullOf(space);
  return h ? Math.ceil((h.end - h.start) / (chunkDaysOf(spec, school) * DAY)) : 0;
}

/** Half the width a stated precision adds each side, rounded up (the predicate applies the exact figure). */
const PRECISION_PAD: Readonly<Record<Precision, number>> = {
  exact: 0,
  '5min': 3 * MIN,
  '15min': 8 * MIN,
  '60min': 30 * MIN,
  day: 0,
  month: 15 * DAY,
  year: 183 * DAY,
};
/** Longest a degree, or a day of 起运, can take in time: the Moon about 2.1 h, the angles minutes to a few hours; a 起运 day about 12 minutes. */
const MS_PER_MARGIN_UNIT = { days: DAY, minutes: MIN, degrees: 3 * HOUR, yun_days: 20 * MIN };

/**
 * How far outside a chunk the kernel must look. A flat 2 days for the day boundaries and the 时辰 of a walk; 45 days for 起运, which
 * reads a 节 up to a month away; plus the margin and the precision.
 */
export function padOf(
  spec: HardPredicateSpec,
  margin: number,
  precision: Precision | undefined,
): number {
  const base = spec.kind === 'yun_age' ? 45 * DAY : 2 * DAY;
  return (
    base +
    margin * MS_PER_MARGIN_UNIT[MARGIN_UNITS[spec.kind]] +
    PRECISION_PAD[precision ?? 'exact']
  );
}

/**
 * The instants of `ctx.space` where the answer holds, chunk by chunk. Equal to one `evaluateHard` call over the whole space (tested);
 * whole-second kinds exactly, root-found edges to the bisect tolerance. A kernel `RangeError` (zone segments that do not cover the
 * range, a date the library cannot read) is the input's fault: `INPUT_INVALID`.
 */
export async function evaluateOver(a: {
  value: AnswerValue;
  spec: HardPredicateSpec;
  ctx: PredicateContext;
  pace: Pacer;
  /** The derive's shared kernel pieces (E7); the result is the same with or without it. */
  cache?: KernelCache;
  /** Tests only: a smaller chunk than the cost table gives. */
  chunkDays?: number;
}): Promise<IntervalSet> {
  const { value, spec, ctx, pace, cache } = a;
  const space = ctx.space;
  const hull = hullOf(space);
  if (!hull) return [];
  const chunk = (a.chunkDays ?? chunkDaysOf(spec, ctx.school)) * DAY;
  const pad = padOf(spec, ctx.margin, ctx.precision);
  const first = ctx.segments[0];
  const last = ctx.segments[ctx.segments.length - 1];
  // A walk over the zone's own segments must stay inside them; the other civil rules make their segments to fit the range.
  const zone =
    ctx.civil.kind === 'tz_rule' && ctx.place && first && last
      ? { start: first.from, end: last.to }
      : null;
  const out: Interval[] = [];
  for (let from = hull.start; from < hull.end; from += chunk) {
    const to = Math.min(from + chunk, hull.end);
    const piece = intersect(space, [{ start: from, end: to }]);
    if (piece.length === 0) {
      pace.advance(1);
      continue;
    }
    // Time the zone data does not reach cannot be judged; saying "no" for it would prune the truth silently.
    if (
      zone &&
      ((piece[0] as Interval).start < zone.start ||
        (piece[piece.length - 1] as Interval).end > zone.end)
    )
      throw new DeriveError('INPUT_INVALID', 'tz_coverage');
    const cover = {
      start: Math.max(from - pad, zone?.start ?? Number.NEGATIVE_INFINITY),
      end: Math.min(to + pad, zone?.end ?? Number.POSITIVE_INFINITY),
    };
    try {
      out.push(
        ...intersect(evaluateHard(value, spec, { ...ctx, space: [cover] }, cache).intervals, piece),
      );
    } catch (e) {
      if (e instanceof RangeError) throw new DeriveError('INPUT_INVALID', 'range');
      throw e;
    }
    await pace.work((costPerDay(spec, ctx.school) * (cover.end - cover.start)) / DAY);
  }
  return normalize(out);
}
