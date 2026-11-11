// MRE engine/ (E2b, recalibrated in F5): a work budget for the "what to ask next" phase. E3 scores a question by evaluating every probe
// of it over the feasible time. Before E7 a probe cost what one answer costs, so a pillar question (60 probes) cost seconds and this
// file left such questions out. E7 made the probes of one variant share one walk (predicates/cache.ts), so a pillar question now costs
// about 45 ms per 20 years and group. This file prices each question by what the E7 code really spends, adds the prices in the order of
// the cheapest first, and leaves a question out only when its price is more than what is left of the budget. A question left out is
// not wrong, only not proposed yet: answering more shrinks the hull and brings it back.
//
// Pure: a function of the unit counts (years of hull, groups, civil rules, places, schools, gender) and of the pack. No clock, no
// randomness, no benchmark: the prices are constants of one machine, so the same `DeriveInput` always gets the same pack.
import { walkSegments } from '../estimate/formulas.js';
import { KERNEL_CACHE_MAX_WEIGHT } from '../predicates/cache.js';
import type { DeriveInput, HardPredicateKind, QuestionPack } from '../types.js';

const DAY = 86_400_000;
const YEAR_DAYS = 365.2425;

/**
 * What the phase may cost, in the measured laptop milliseconds of the prices below (Apple M5, Node 24, 2026-11-12). The old limit was 15 s
 * of a cost table that ran about twice the measured time, that is 7 to 8 s; this keeps the same wait for the person. Where it falls:
 * the default case (20 years, no answers, one group) is priced at 2.6 s with the Sun, Moon and angle questions in it, and 20 years
 * with three schools at 3.3 s, so both keep every question; 20 years with twelve groups (4.8 s of cheap questions, 10 s of dear ones)
 * loses the dearest Sun and Ascendant questions; 60 years with 24 groups keeps about 5 s of cheap ones.
 */
export const QUESTION_BUDGET_MS = 8_000;

/** A price in milliseconds for one group (civil rule x school x place): `fixed` plus `year` per year of hull. */
interface Price {
  fixed: number;
  year: number;
}

/**
 * The part of a question that does not repeat a walk: the scan of the probes over a cached walk. Measured with one question alone,
 * one group, 2 to 60 years (linear within 10%), then 3, 6 and 12 groups (linear in the groups): pillar 36 to 47 ms per 20 years,
 * 时辰 12, clock 20, 农历 130 to 160 (a library call per probe, 20 ms apart from the range), 起运 50 (10 apart from the range).
 * `yun_age` is probed once per gender when the gender is unknown, so only its variable part doubles.
 */
const SCAN: Readonly<Partial<Record<HardPredicateKind, Price>>> = {
  pillar_equals: { fixed: 0, year: 1.9 },
  hour_branch_in: { fixed: 0, year: 0.6 },
  clock_between: { fixed: 0, year: 1 },
  weekday: { fixed: 0, year: 0.1 },
  lunar_date: { fixed: 30, year: 5 },
  yun_age: { fixed: 10, year: 2.2 },
  date_between: { fixed: 0, year: 0.02 },
};

/**
 * A pillar walk per year of hull and group: 0.3 ms plain, 41 ms with 真太阳时 (850 ms for 20 years, 2.45 s for 60). The pillar and the
 * 时辰 questions share one walk per group while the cache holds all the walks of the case; 生肖 reads its own walk, which is just as
 * dear with 真太阳时.
 */
const WALK_YEAR = { plain: 0.3, solar: 41 } as const;
const ZODIAC_YEAR = { plain: 0.6, solar: 41 } as const;

/**
 * The dear questions, per year of hull and per distinct (civil rule, place) for the Sun, Ascendant and Midheaven (their thresholds
 * and angle bands are cached by place and range, so schools and genders add nothing) and per civil rule for the Moon: 39, 35 and 17 ms
 * for Sun, Ascendant and Midheaven, 12 ms for Moon, measured at 20 and 60 years. The planner's bound (questions/plan.ts) usually
 * leaves them out; they are priced in full here because the bound depends on ranks this file cannot know, and the budget has to hold
 * in the case where it does not apply.
 */
const DEAR_YEAR: Readonly<Partial<Record<HardPredicateKind, number>>> = {
  sun_state: 39,
  asc_sign: 35,
  mc_sign: 17,
  moon_sign: 12,
};
const NEEDS_PLACE: ReadonlySet<HardPredicateKind> = new Set(['sun_state', 'asc_sign', 'mc_sign']);

/** A question that was left out, and why: its price was more than the budget left. Whole milliseconds, modelled, not measured. */
export interface SkippedQuestion {
  id: string;
  cost_ms: number;
  left_ms: number;
}

export interface QuestionBudget {
  /** The same object as `input.pack` when every question fits, else the pack without the skipped questions (order kept). */
  pack: QuestionPack;
  skipped: SkippedQuestion[];
  /** The modelled cost of the questions kept, in whole milliseconds. */
  kept_ms: number;
}

/**
 * Prices the questions of the pack for a hull of `hullMs` and `variants` = (civil rule x school x place) groups still alive, then keeps
 * them cheapest first (ties by pack order) while each price, less the walk an earlier question already paid, fits what is left. A
 * question that does not fit is skipped and the next, cheaper after the walk, may still fit.
 */
export function questionBudget(
  input: Pick<DeriveInput, 'pack' | 'settings'>,
  hullMs: number,
  variants: number,
): QuestionBudget {
  const { settings } = input;
  const days = Math.max(0, hullMs) / DAY;
  const years = days / YEAR_DAYS;
  const groups = Math.max(1, variants);
  const places = settings.places.length;
  const genders = settings.gender === 'unknown' ? 2 : 1;
  // A school is priced as solar by its share of the case: the alive groups are not listed here, the schools of the case are.
  const solar =
    settings.schools.filter((s) => s.true_solar_time).length / Math.max(1, settings.schools.length);
  const mix = (p: { plain: number; solar: number }) => p.plain + (p.solar - p.plain) * solar;
  // The cache keeps `KERNEL_CACHE_MAX_WEIGHT` of pillar segments (about four walks of 20 years). When all the walks fit, the pillar
  // questions pay each walk once between them; when they do not, the least recently used walk goes before it is read again, so each
  // question pays every walk (measured: 5 solar groups at 20 years, 4.2 s for one question and 21 s for five).
  const shared = groups * walkSegments(days) <= KERNEL_CACHE_MAX_WEIGHT;
  const walk = mix(WALK_YEAR) * years * groups;
  const dearGroups = (kind: HardPredicateKind) =>
    kind === 'moon_sign'
      ? Math.min(groups, settings.civil.length)
      : Math.min(groups, settings.civil.length * places);

  const priced = input.pack.questions.map((q, index) => {
    const kind = q.predicate.kind;
    let scan = 0;
    let ownWalk = 0; // the walk of the pillar family, shared or repeated
    if (kind === 'technique_rule') return { id: q.id, index, scan, ownWalk };
    const dear = DEAR_YEAR[kind];
    if (dear !== undefined) {
      scan = NEEDS_PLACE.has(kind) && places === 0 ? 0 : dear * years * dearGroups(kind);
    } else if (kind === 'zodiac_animal') {
      scan = mix(ZODIAC_YEAR) * years * groups;
    } else {
      const p = SCAN[kind] as Price;
      const variable = p.year * years * (kind === 'yun_age' ? genders : 1);
      scan = (p.fixed + variable) * groups;
      if (kind === 'pillar_equals' || kind === 'hour_branch_in') ownWalk = walk;
    }
    return { id: q.id, index, scan, ownWalk };
  });

  // Cheapest first. When the walks are shared the walk is not a property of one question, so it is left out of the order (the pillar
  // family of five questions then comes before a 生肖 question that pays a walk of its own); when they are not, every question pays it.
  const rank = (p: (typeof priced)[number]) => p.scan + (shared ? 0 : p.ownWalk);
  const order = [...priced].sort((a, b) => rank(a) - rank(b) || a.index - b.index);
  const kept = new Set<number>();
  const skipped: SkippedQuestion[] = [];
  let left = QUESTION_BUDGET_MS;
  let walkPaid = false;
  for (const p of order) {
    const cost = p.scan + (p.ownWalk > 0 && !(shared && walkPaid) ? p.ownWalk : 0);
    if (cost <= left) {
      kept.add(p.index);
      left -= cost;
      if (p.ownWalk > 0) walkPaid = true;
    } else skipped.push({ id: p.id, cost_ms: Math.round(cost), left_ms: Math.round(left) });
  }
  const keptMs = Math.round(QUESTION_BUDGET_MS - left);
  if (skipped.length === 0) return { pack: input.pack, skipped, kept_ms: keptMs };
  return {
    pack: { ...input.pack, questions: input.pack.questions.filter((_, i) => kept.has(i)) },
    skipped,
    kept_ms: keptMs,
  };
}

/** The pack to hand to the question selector (see `questionBudget`): the same object when nothing is left out. */
export const affordablePack = (
  input: Pick<DeriveInput, 'pack' | 'settings'>,
  hullMs: number,
  variants: number,
): QuestionPack => questionBudget(input, hullMs, variants).pack;
