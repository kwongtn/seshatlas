// MRE predicates/ (E1): the twelve hard predicate kinds as interval sets over UTC instants (docs/handoffs/mre-contracts.md sections 3, 4.1, 11).
// A hard predicate returns the instants of the variant's search space where the answer holds, widened by the stated precision and the
// resolved margin; it never returns a score (a `SoftEvaluation` cannot be a `PruneInput`). Pure: no clock, no Intl, no Node import.
//
// Cost is a function of the HULL of `ctx.space`, not of its measure (the kernels walk the hull and the result is clipped to the space).
// A caller that chunks a long range for the 100 ms checkpoint must give each chunk a pad of the margin on each side and clip the
// result back: a margin cannot reach past the range the kernel was given.

import { ASC_MAX_ABS_LAT, moonSignIntervals, signIntervals } from '../angles/index.js';
import { lunarDateIntervals, yunAgeIntervals } from '../calendar/index.js';
import { clockIntervals, variantSegments, weekdayIntervals } from '../civil/index.js';
import { complement, intersect, normalize, subtract, widen } from '../interval/index.js';
import {
  hourBranchIntervals,
  pillarIntervals,
  pillarSegments,
  zodiacIntervals,
} from '../pillars/index.js';
import { sunStateIntervals } from '../sun/index.js';
import {
  type AnswerValue,
  type HardEvaluation,
  type HardPredicateSpec,
  type Interval,
  type IntervalSet,
  type PillarSegment,
  PREDICATE_REQUIRES,
  PREDICATE_VALUE_KINDS,
  type Precision,
  type PredicateContext,
  type SchoolConventions,
  SUN_STATE_OPTIONS,
  type TzSegment,
} from '../types.js';
import type { KernelCache } from './cache.js';

const MIN = 60_000;
const DAY = 86_400_000;
const CHINA_S = 8 * 3600;
/** 起运 reads the 节 and the 立春 year only: the civil clock, 晚子时 and 真太阳时 change none of them. */
const YUN_SCHOOL: SchoolConventions = {
  late_zi_next_day: true,
  true_solar_time: false,
  year_divide: 'lichun',
};

/** Why a predicate cannot be evaluated for a variant, as the stable word the audit row carries. */
export type InertReason = 'no_place' | 'polar_latitude';
export type PredicateErrorCode = InertReason | 'value_refused' | 'missing_capability';

/** Raised when `evaluateHard` is called for something it must not evaluate. The message holds no case data. */
export class PredicateError extends Error {
  readonly code: PredicateErrorCode;
  constructor(code: PredicateErrorCode, message: string) {
    super(message);
    this.name = 'PredicateError';
    this.code = code;
  }
}

/** What a hard predicate needs, whatever the runner can do (`PREDICATE_REQUIRES`). */
export const predicateRequires = (spec: HardPredicateSpec) => PREDICATE_REQUIRES[spec.kind];

/**
 * True when the value is of a kind the predicate takes (`PREDICATE_VALUE_KINDS`) and, for `sun_state`, names one of
 * `SUN_STATE_OPTIONS`. The pack's own option list per question is checked where the question is known (D1).
 */
export function acceptsValue(spec: HardPredicateSpec, value: AnswerValue): boolean {
  const kinds: readonly AnswerValue['kind'][] = PREDICATE_VALUE_KINDS[spec.kind];
  if (!kinds.includes(value.kind)) return false;
  if (spec.kind === 'sun_state' && value.kind === 'choice')
    return SUN_STATE_OPTIONS.some((o) => o === value.option);
  return true;
}

/**
 * Why this predicate would not be evaluated for the variant, or null. `no_place`: it needs a place (the Sun, the angles, and the
 * pillars under 真太阳时 need a latitude or a longitude). `polar_latitude`: the Ascendant is undefined above `ASC_MAX_ABS_LAT`
 * (K3), so the question is set aside for that variant and never prunes. The engine asks first and records the word in the audit.
 */
export function inertReason(
  spec: HardPredicateSpec,
  ctx: Pick<PredicateContext, 'place' | 'school'>,
): InertReason | null {
  switch (spec.kind) {
    case 'sun_state':
    case 'mc_sign':
      return ctx.place ? null : 'no_place';
    case 'asc_sign':
      if (!ctx.place) return 'no_place';
      return Math.abs(ctx.place.lat) > ASC_MAX_ABS_LAT ? 'polar_latitude' : null;
    case 'pillar_equals':
    case 'hour_branch_in':
    case 'zodiac_animal':
      return ctx.school.true_solar_time && !ctx.place ? 'no_place' : null;
    default:
      return null;
  }
}

const is = <K extends AnswerValue['kind']>(
  v: AnswerValue,
  kind: K,
): v is Extract<AnswerValue, { kind: K }> => v.kind === kind;

/** The half-width of a stated precision, in ms, for the family of answer it belongs to (a time precision means nothing for a date). */
const PRECISION: Record<Precision, { family: 'time' | 'date'; half_ms: number }> = {
  exact: { family: 'time', half_ms: 0 },
  '5min': { family: 'time', half_ms: 2.5 * MIN },
  '15min': { family: 'time', half_ms: 7.5 * MIN },
  '60min': { family: 'time', half_ms: 30 * MIN },
  // A civil day is the smallest cell of a date, so a date given to the day widens by nothing.
  day: { family: 'date', half_ms: 0 },
  month: { family: 'date', half_ms: 15 * DAY },
  year: { family: 'date', half_ms: 182.5 * DAY },
};
function halfWidthMs(family: 'time' | 'date', precision: Precision | undefined): number {
  const p = precision === undefined ? undefined : PRECISION[precision];
  return p?.family === family ? p.half_ms : 0;
}

const dayMs = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);

/** The same month and day `years` earlier; 29 February becomes 28 February where that year has none (as `engine/range.ts` does). */
function minusYears(ms: number, years: number): number {
  const d = new Date(ms);
  const year = d.getUTCFullYear() - years;
  const month = d.getUTCMonth();
  const last = new Date(0);
  last.setUTCFullYear(year, month + 1, 0);
  const out = new Date(0);
  out.setUTCFullYear(year, month, Math.min(d.getUTCDate(), last.getUTCDate()));
  return out.getTime();
}

/** Civil days [lo, hi) as UTC-midnight ms that a date answer allows (the same reading as `engine/range.ts`). */
function civilDays(value: AnswerValue): { lo: number; hi: number } | null {
  switch (value.kind) {
    case 'date_range':
      return { lo: dayMs(value.from), hi: dayMs(value.to) + DAY };
    case 'year_range':
      return {
        lo: dayMs(`${String(value.from_year).padStart(4, '0')}-01-01`),
        hi: dayMs(`${String(value.to_year + 1).padStart(4, '0')}-01-01`),
      };
    case 'age_now': {
      // Age N on day D: born after D - (N + 1) years and on or before D - N years.
      const asOf = dayMs(value.as_of);
      return {
        lo: minusYears(asOf, value.years + 1) + DAY,
        hi: minusYears(asOf, value.years) + DAY,
      };
    }
    default:
      return null;
  }
}

/** The instants whose local civil date lies in the days [lo, hi) (UTC-midnight ms), through the offset segments. */
function localDays(segs: readonly TzSegment[], lo: number, hi: number): Interval[] {
  const out: Interval[] = [];
  for (const s of segs) {
    const start = Math.max(s.from, lo - s.offset_s * 1000);
    const end = Math.min(s.to, hi - s.offset_s * 1000);
    if (end > start) out.push({ start, end });
  }
  return out;
}

function hull(space: IntervalSet): Interval | null {
  const first = space[0];
  const last = space[space.length - 1];
  return first && last ? { start: first.start, end: last.end } : null;
}

const refused = (spec: HardPredicateSpec, value: AnswerValue) =>
  new PredicateError('value_refused', `${spec.kind} does not take a ${value.kind} value`);

const intervalWeight = (set: IntervalSet): number => Math.ceil(set.length / 4);
const schoolKey = (s: SchoolConventions): string =>
  `${s.late_zi_next_day ? 1 : 0}${s.true_solar_time ? 1 : 0}${s.year_divide}`;

/**
 * The Sun's state through the two thresholds it is made of. `light` is the time above `light_above_deg`, `dark` the time below
 * `dark_below_deg`, `dawn_or_dusk` the time above the dark threshold and not above the light one (sun.ts), so the three states of a
 * question cost two threshold searches instead of four. The pieces are the kernel's own results for `light` and `dark` with no
 * margin; the last line is the kernel's last line. Tested equal to `sunStateIntervals` for every state, margin and latitude.
 */
function sunStateShared(
  a: Parameters<typeof sunStateIntervals>[0],
  cache: KernelCache,
): IntervalSet {
  const { range } = a;
  if (range.end <= range.start) return [];
  const piece = (state: 'light' | 'dark') =>
    cache.memo(
      `sun|${a.lat}|${a.lon}|${range.start}|${range.end}|${state}|${state === 'light' ? a.light_above_deg : a.dark_below_deg}`,
      intervalWeight,
      () => sunStateIntervals({ ...a, state, marginMin: 0 }),
    );
  let exact: IntervalSet;
  if (a.state === 'light') exact = piece('light');
  else if (a.state === 'dark') exact = piece('dark');
  else exact = subtract(complement(piece('dark'), range), piece('light'));
  return intersect(widen(exact, a.marginMin * 60_000), [range]);
}

/**
 * The instants of `ctx.space` where one answer holds. `ctx.margin` is already resolved (`resolveMargin`: 0 for `certain`, the pack
 * margin for `think_so`; a `guess` is never evaluated) and is in the unit of `MARGIN_UNITS[kind]`; the stated precision widens a
 * clock or date answer by half its width on each side, on top. Throws `PredicateError` for a value the predicate does not take, a
 * capability the context lacks, or a variant `inertReason` names; kernel `RangeError`s (a place whose zone has no segments, an
 * unreadable date) pass through.
 *
 * `cache` (E7) is the per-derive `KernelCache`: a pillar walk or a sun threshold already made for the same variant and range is
 * reused. It never changes the result, only how often the kernels run; without one every call computes everything, as before.
 */
export function evaluateHard(
  value: AnswerValue,
  spec: HardPredicateSpec,
  ctx: PredicateContext,
  cache?: KernelCache,
): HardEvaluation {
  if (!acceptsValue(spec, value)) throw refused(spec, value);
  for (const need of PREDICATE_REQUIRES[spec.kind])
    if (!ctx.capabilities.has(need))
      throw new PredicateError('missing_capability', `${spec.kind} needs ${need}`);
  const reason = inertReason(spec, ctx);
  if (reason) throw new PredicateError(reason, `${spec.kind} cannot be evaluated here: ${reason}`);

  const range = hull(ctx.space);
  if (!range) return { kind: 'hard', intervals: [] };
  const { margin, place } = ctx;
  const civil = () => variantSegments(ctx.civil, place, ctx.segments, range);
  const walkWeight = (w: readonly PillarSegment[]) => w.length;
  // The key holds everything the walk reads: the civil rule, the place (its zone data and its longitude, which 真太阳时 reads),
  // the school's three conventions and the range. The gender of the variant is not in it: a walk does not depend on it.
  const walk = (school: SchoolConventions = ctx.school): readonly PillarSegment[] => {
    const make = () =>
      pillarSegments({ range, segs: civil(), school, ...(place ? { lon: place.lon } : {}) });
    return cache
      ? cache.memo(
          `walk|${JSON.stringify(ctx.civil)}|${place?.id ?? '-'}|${place?.lon ?? '-'}|${ctx.segments.length}|${schoolKey(school)}|${range.start}|${range.end}`,
          walkWeight,
          make,
        )
      : make();
  };

  let raw: IntervalSet;
  switch (spec.kind) {
    case 'pillar_equals': {
      if (!is(value, 'ganzhi')) throw refused(spec, value);
      raw = pillarIntervals(walk(), spec.pillar, value.ganzhi, margin);
      break;
    }
    case 'hour_branch_in': {
      if (!is(value, 'branches')) throw refused(spec, value);
      raw = hourBranchIntervals(walk(), value.branches, margin);
      break;
    }
    case 'zodiac_animal': {
      if (!is(value, 'branch')) throw refused(spec, value);
      // A person says "I am a Dragon" by the 农历 year (正月初一 to the next), whatever the school's 年柱 divide.
      raw = zodiacIntervals(
        walk({ ...ctx.school, year_divide: 'lunar_new_year' }),
        value.branch,
        margin,
      );
      break;
    }
    case 'yun_age': {
      if (!is(value, 'yun_age')) throw refused(spec, value);
      const makeWalk = () => {
        const utc8: TzSegment[] = [{ from: range.start, to: range.end, offset_s: CHINA_S }];
        return pillarSegments({ range, segs: utc8, school: YUN_SCHOOL });
      };
      raw = yunAgeIntervals({
        // The 节 walk of 起运 reads the range only (no civil rule, no place, no gender): every variant shares it.
        segments: cache
          ? cache.memo(`yun|${range.start}|${range.end}`, walkWeight, makeWalk)
          : makeWalk(),
        gender: ctx.variant.gender,
        sect: spec.sect,
        years: value.years,
        months: value.months,
        days: value.days,
        marginYunDays: margin,
      });
      break;
    }
    case 'sun_state': {
      if (!is(value, 'choice') || !place) throw refused(spec, value);
      const state = SUN_STATE_OPTIONS.find((o) => o === value.option);
      if (!state) throw refused(spec, value);
      const sun = {
        lat: place.lat,
        lon: place.lon,
        range,
        state,
        dark_below_deg: spec.dark_below_deg,
        light_above_deg: spec.light_above_deg,
        marginMin: margin,
      };
      raw = cache ? sunStateShared(sun, cache) : sunStateIntervals(sun);
      break;
    }
    case 'weekday': {
      if (!is(value, 'weekday')) throw refused(spec, value);
      raw = weekdayIntervals(range, civil(), value.weekday, margin);
      break;
    }
    case 'lunar_date': {
      if (!is(value, 'lunar_date')) throw refused(spec, value);
      raw = lunarDateIntervals({
        range,
        segs: civil(),
        month: value.month,
        day: value.day,
        ...(value.leap === undefined ? {} : { leap: value.leap }),
        ...(value.year === undefined ? {} : { year: value.year }),
        marginDays: margin,
      });
      break;
    }
    case 'moon_sign': {
      if (!is(value, 'sign')) throw refused(spec, value);
      const moon = { sign: value.sign, range, marginDeg: margin };
      raw = cache
        ? cache.memo(
            `moon|${moon.sign}|${range.start}|${range.end}|${margin}`,
            intervalWeight,
            () => moonSignIntervals(moon),
          )
        : moonSignIntervals(moon);
      break;
    }
    case 'asc_sign':
    case 'mc_sign': {
      if (!is(value, 'sign') || !place) throw refused(spec, value);
      const angle = {
        body: spec.kind === 'asc_sign' ? 'asc' : 'mc',
        sign: value.sign,
        lat: place.lat,
        lon: place.lon,
        range,
        marginDeg: margin,
      } as const;
      // The angles do not read the civil rule or the school: variants of one place share the result.
      raw = cache
        ? cache.memo(
            `${angle.body}|${angle.sign}|${angle.lat}|${angle.lon}|${range.start}|${range.end}|${margin}`,
            intervalWeight,
            () => signIntervals(angle),
          )
        : signIntervals(angle);
      break;
    }
    case 'clock_between': {
      if (!is(value, 'clock')) throw refused(spec, value);
      raw = clockIntervals(
        range,
        civil(),
        value.from,
        value.to,
        margin + halfWidthMs('time', ctx.precision) / MIN,
      );
      break;
    }
    case 'date_between': {
      const days = civilDays(value);
      if (!days) throw refused(spec, value);
      // A range that ends before it starts holds nowhere; the engine names that as a conflict instead of listing nothing.
      raw = widen(
        normalize(localDays(civil(), days.lo, days.hi)),
        margin * DAY + halfWidthMs('date', ctx.precision),
      );
      break;
    }
  }
  return { kind: 'hard', intervals: intersect(raw, ctx.space) };
}
