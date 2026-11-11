// MRE estimate/ (R3): exact unit counts of a case (contracts 7.3). Pure: no clock, no kernel call, imports engine/ helpers and types.ts.
import { activeHardQuestions, liveAnswers } from '../engine/capabilities.js';
import { effectiveRange } from '../engine/range.js';
import { variantsOf } from '../engine/variants.js';
import {
  type AnswersMap,
  type Capability,
  type CaseSettings,
  type DeriveStage,
  type Estimate,
  EstimateNote,
  PREDICATE_REQUIRES,
  type QuestionPack,
  RECTIFY_LIMITS,
  type SUN_STATE_OPTIONS,
  type UnitCounts,
} from '../types.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const YEAR_DAYS = 365.2425;
/** `effectiveRange` pads the civil days by 14 h before and 12 h after (engine/range.ts); a zero-width range is not padded. */
const RANGE_PAD_MS = 26 * HOUR;
/** Variants above this number get the `many_variants` note (contracts 7.3). */
const MANY_VARIANTS = 12;

/** Pillar boundaries of one walk: the day boundary and twelve 时辰 per day (13), twelve 节 and twelve 中气 per year (24, as the contract; the 中气 change no pillar). */
const SEGMENTS_PER_DAY = 13;
const SEGMENTS_PER_YEAR = 24;
/**
 * A 真太阳时 boundary costs about this many ASC solves (K2a: three `HourAngle` readings, 11 to 14 us a segment against 3.5 us a
 * solve; both are astronomy-engine work, so the ratio moves less across devices than one to the closed-form civil walk, 190x).
 * The walk is still counted in `segments`; this much extra goes to `angle_solves`. shortcut: a measured constant, not benchmarked
 * per device; the pinned test in reference.test.ts fails if it drifts by more than 2x, retune it in Z3.
 */
export const TRUE_SOLAR_SOLVES_PER_SEGMENT = 3;

/** Pillar segments of one civil-clock walk over `days` days: 95,445 for 20 years (plan 6.3: "about 95,000"). */
export const walkSegments = (days: number): number =>
  Math.round(days * SEGMENTS_PER_DAY + (days / YEAR_DAYS) * SEGMENTS_PER_YEAR);

/** Sun-state work in day units: `dawn_or_dusk` searches two thresholds (K0: about twice `light` or `dark`). */
export const sunDayUnits = (days: number, state: (typeof SUN_STATE_OPTIONS)[number]): number =>
  days * (state === 'dawn_or_dusk' ? 2 : 1);
/** ASC or MC sign intervals: two edges a day, per place. */
export const ascMcSolves = (days: number): number => days * 2;
/**
 * Moon sign intervals: one solve a day. The contract counts half a solve a day (about the edges of one sign), but a Moon edge costs
 * about twice an ASC solve (K3: 28 ms for 268 bands in 20 years), so a day count keeps one `angle_solve_us` for all three kinds.
 */
export const moonSolves = (days: number): number => days;

export type CountArgs = {
  settings: CaseSettings;
  answers: AnswersMap;
  pack: QuestionPack;
  stage: DeriveStage;
  /**
   * Soft stage only: how many windows the hard stage listed. Without it the worst case is taken
   * (`RECTIFY_LIMITS.max_listed_windows`), because the caller of a first estimate has no result yet.
   */
  listed_windows?: number;
};

const HARD_ZERO = { days: 0, segments: 0, sun_days: 0, angle_solves: 0 };

function hardUnits(a: CountArgs, variants: ReturnType<typeof variantsOf>, notes: Set<string>) {
  const range = effectiveRange(a.settings, a.answers);
  if (!range) {
    notes.add('no_range');
    return HARD_ZERO;
  }
  const days =
    range.end > range.start ? Math.round((range.end - range.start - RANGE_PAD_MS) / DAY) : 0;
  if (days > Math.ceil(RECTIFY_LIMITS.default_range_years * YEAR_DAYS))
    notes.add('range_over_default');
  if (days > Math.ceil(RECTIFY_LIMITS.confirm_range_years * YEAR_DAYS))
    notes.add('range_over_confirm');

  const places = a.settings.places.length;
  const active = activeHardQuestions(a);
  const needsPillars = active.some(({ question }) => {
    const kind = question.predicate.kind;
    const requires: readonly Capability[] =
      kind === 'technique_rule' ? [] : PREDICATE_REQUIRES[kind];
    return requires.includes('kernel.pillars');
  });
  // A walk is per (civil rule, school, place); gender only multiplies the cheap 起运 step.
  let walks = 0;
  let solarWalks = 0;
  if (needsPillars) {
    const solar = new Map(a.settings.schools.map((s) => [s.id, s.true_solar_time]));
    const seen = new Set<string>();
    for (const v of variants) {
      const key = `${v.civil}|${v.school}|${v.place}`;
      if (seen.has(key)) continue;
      seen.add(key);
      walks++;
      if (solar.get(v.school)) solarWalks++;
    }
  }

  let sun = 0;
  let angle = solarWalks * TRUE_SOLAR_SOLVES_PER_SEGMENT * walkSegments(days);
  for (const { question, entry } of active) {
    const kind = question.predicate.kind;
    if (kind === 'sun_state') {
      const state = entry.value?.kind === 'choice' ? entry.value.option : 'light';
      sun += sunDayUnits(days, state === 'dawn_or_dusk' ? 'dawn_or_dusk' : 'light') * places;
    } else if (kind === 'asc_sign' || kind === 'mc_sign') angle += ascMcSolves(days) * places;
    else if (kind === 'moon_sign') angle += moonSolves(days);
  }
  return {
    days,
    segments: walks * walkSegments(days),
    sun_days: Math.round(sun),
    angle_solves: Math.round(angle),
  };
}

function softUnits(a: CountArgs, notes: Set<string>) {
  const chosen = a.settings.soft.enabled
    ? a.pack.techniques.filter((t) => a.settings.soft.techniques.includes(t.id))
    : [];
  if (chosen.length === 0) return { charts: 0, soft_units: 0 };
  notes.add('soft_on');
  const windows = a.listed_windows ?? RECTIFY_LIMITS.max_listed_windows;
  const events = liveAnswers(a).filter(([, e]) => e.value?.kind === 'event').length;
  const ziwei = chosen.some((t) => t.tradition === 'ziwei');
  if (ziwei && a.listed_windows !== undefined && a.listed_windows > a.settings.max_charts)
    notes.add('charts_capped');
  return {
    charts: ziwei ? Math.min(a.settings.max_charts, windows) : 0,
    soft_units: chosen.length * events * windows,
  };
}

type Note = Estimate['notes'][number];

function analyse(a: CountArgs): { units: UnitCounts; notes: Note[] } {
  const variants = variantsOf(a.settings); // throws RectifyRangeError VARIANTS_TOO_MANY
  const notes = new Set<string>();
  if (variants.length > MANY_VARIANTS) notes.add('many_variants');
  const hard = a.stage === 'hard' ? hardUnits(a, variants, notes) : HARD_ZERO;
  const soft = a.stage === 'soft' ? softUnits(a, notes) : { charts: 0, soft_units: 0 };
  return {
    units: { ...hard, variants: Math.max(1, variants.length), ...soft },
    notes: EstimateNote.options.filter((n) => notes.has(n)),
  };
}

/**
 * Exact counts from the case (contracts 7.3), no kernel run. `days` is the civil days of the effective range (not multiplied by
 * variants); `segments` is walks x segments per walk, and 0 when no answer needs the pillar kernel; `sun_days` counts day units of
 * the sun-state searches over all places; `angle_solves` counts the ASC, MC and Moon searches plus the hour-angle readings of 真太阳时
 * walks (`TRUE_SOLAR_SOLVES_PER_SEGMENT`); the soft stage re-runs none of the hard work.
 * Throws `RectifyRangeError` (`RANGE_OUT_OF_SPAN`, `VARIANTS_TOO_MANY`) like `effectiveRange` and `variantsOf`.
 */
export function countUnits(a: CountArgs): UnitCounts {
  return analyse(a).units;
}

/** The notes of contracts 7.3 for the same case: pass them to `estimate`. */
export function estimateNotes(a: CountArgs): Note[] {
  return analyse(a).notes;
}
