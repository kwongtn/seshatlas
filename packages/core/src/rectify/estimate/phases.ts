// MRE estimate/ (E7): what the question phase and the contradiction search add to a derive (docs/handoffs/mre-E7-status.md).
// R3 counted the hard stage only; a 20-year case with no answers took 5 s and was estimated at 14 ms. These are the extra unit counts,
// in the unit families of `UnitCounts` so the benchmark's costs price them, carried as OPTIONAL fields on the object `countUnits`
// returns (`types.ts` is frozen: the same fields as optional members of `UnitCounts` are proposed in the status file).
//
// The model follows what `planQuestions` really does (questions/plan.ts):
// - every question that can be asked is probed over the feasible hull; with the shared cache (predicates/cache.ts) a pillar walk,
//   a Sun threshold or an angle is made once, and each probe only scans it. `question_segments` prices the cheap questions in
//   pillar-segment units: a multiple of the walk of the range, per (civil rule x school x place) group;
// - the dear questions (Sun, ASC, MC, Moon) are left out when they cannot reach the n-th best rank, which is the usual case, but
//   not always (the budget of engine/budget.ts may have dropped the questions that would have raised that rank). Their cost is the
//   high end of the estimate only: `question_sun_days` and `question_angle_solves`;
// - after answers the feasible hull is usually much shorter than the range (a pillar answer leaves a year or less), which no count
//   can know before the run: `question_share` is the share of the cheap cost the point expects, the high end takes all of it;
// - the contradiction search runs only when nothing survives. It evaluates each pruning answer alone over the whole start space,
//   which is the cost the hard stage was counted at: `search_factor` times the hard kernel cost, again the high end only. The first
//   answer the hard stage evaluates sees that same space, so its walks and thresholds are already in the cache: a single pruning
//   answer adds nothing, two or more add the cost of the rest (counted whole).
// - the dear questions are counted only when the planner can reach them (EF): it scores them last and leaves one out once `next_questions`
//   cheap questions give it a rank to beat, so with that many cheap questions asked a dear one is not counted (see `DEAR_KINDS`).
import { affordablePack } from '../engine/budget.js';
import { activeHardQuestions } from '../engine/capabilities.js';
import { limitsOf } from '../engine/limits.js';
import type { variantsOf } from '../engine/variants.js';
import { answerCounts, appliesNow } from '../questions/applies.js';
import type { UnitCounts } from '../types.js';
import { ascMcSolves, moonSolves, sunDayUnits, walkSegments } from './formulas.js';
import type { CountArgs } from './units.js';

const DAY = 86_400_000;

/** The optional counts of the question phase and the search; absent means zero (an older caller's units are still valid). */
export interface PhaseUnits {
  /** Cheap questions (pillars, 时辰, 生肖, 起运, 农历, clock, weekday) over the whole range, in pillar-segment units. */
  question_segments?: number;
  /** The share of `question_segments` the point expects: 1 with no pruning answer, `ANSWERED_HULL_SHARE` after one. */
  question_share?: number;
  /** Sun-state thresholds of the dear Sun questions, in `sun_days` units. */
  question_sun_days?: number;
  /** Solves of the dear ASC, MC and Moon questions, in `angle_solves` units. */
  question_angle_solves?: number;
  /** The contradiction search as a multiple of the hard kernel cost (absent with fewer than two pruning answers). */
  search_factor?: number;
}
export type UnitCountsWithPhases = UnitCounts & PhaseUnits;

const PHASE_KEYS = [
  'question_segments',
  'question_share',
  'question_sun_days',
  'question_angle_solves',
  'search_factor',
] as const satisfies readonly (keyof PhaseUnits)[];

/** `units` without the phase fields: the shape of `UnitCounts` (the `Estimate` of the HTTP contract carries exactly that). */
export function baseUnitsOf(units: UnitCountsWithPhases): UnitCounts {
  const out: Record<string, unknown> = { ...units };
  for (const k of PHASE_KEYS) delete out[k];
  return out as UnitCounts;
}

/**
 * Costs of the cheap questions, in walks of the range (`walkSegments(days)` pillar segments) per group, measured on the development
 * laptop (M-class, Node 24) against the benchmark of the same process at 5 and 20 years, one, three schools, shared cache:
 * a pillar question 9 to 13 walks, a 时辰 question 4, 生肖 1 (+ 6.5 for its own walk, 农历 year), 起运 11 (+ 2.8), 农历 19, a clock
 * question 6.4, a weekday 0.5. The first question of the pillar family pays the walk itself (3). Linear in the range and in the groups.
 * shortcut: constants of one machine, kept in the unit of the benchmark so another device scales them; Z3 re-checks on a cold run.
 */
export const QUESTION_WALKS = {
  walk: 3,
  pillar: 10.5,
  branch: 3.8,
  zodiac_walk: 6.5,
  zodiac: 1.1,
  yun_walk: 2.8,
  yun: 10.7,
  lunar: 19,
  clock: 6.4,
  weekday: 0.5,
  date: 0.03,
} as const;
/** The 农历 and 起运 questions have a cost that does not grow with the range (library tables, one call per probe): in pillar segments. */
export const LUNAR_FIXED_SEGMENTS = 1_000_000;
export const YUN_FIXED_SEGMENTS = 350_000;
/** After a pruning answer the hull the questions are asked over is expected to be this share of the range (a pillar answer: a year or less). */
export const ANSWERED_HULL_SHARE = 0.3;
/**
 * The questions the planner scores last and skips when they cannot enter the first `next_questions` (questions/plan.ts, `DEAR`). Their
 * bound is `reliability x (log2 probes + 0.05) / effort`, about 1.0 to 1.1 in the built-in pack, against the ranks of eleven cheap questions.
 * shortcut: the cheap questions are assumed to outrank the bound. EF measured 105 narrow cases (3 months to 2 years, one place, up to three
 * variants, no or one pruning answer) on the built-in pack and no dear question was scored in any; a pack whose cheap questions all rank
 * below its dear ones would be under-estimated here. Revisit when a pack's reliability or effort values change.
 */
const DEAR_KINDS: readonly string[] = ['sun_state', 'asc_sign', 'mc_sign', 'moon_sign'];
/** Probes of an angle question (the twelve signs), as `questions/probes.ts`. */
const SIGN_PROBES = 12;

type Variants = ReturnType<typeof variantsOf>;

/** Phase counts for a hard-stage case with a range; `null` when there is no question phase to count (soft stage, no range). */
export function phaseUnits(a: CountArgs, days: number, variants: Variants): PhaseUnits | null {
  if (a.stage !== 'hard' || days <= 0) return null;
  const places = a.settings.places.length;
  const groups = Math.max(
    1,
    new Set(variants.map((v) => `${v.civil}|${v.school}|${v.place ?? '-'}`)).size,
  );
  const genders = a.settings.gender === 'unknown' ? 2 : 1;
  const view = { settings: a.settings, answers: a.answers };
  const counts = answerCounts(a.answers);
  // Hard questions the person has not dealt with that apply to the case.
  const open = a.pack.questions.filter(
    (q) =>
      q.predicate.kind !== 'technique_rule' &&
      (counts.get(q.id) ?? 0) < (q.repeat ?? 1) &&
      appliesNow(q, view),
  );
  const kept = new Set(
    affordablePack({ pack: a.pack, settings: a.settings }, days * DAY, groups).questions.map(
      (q) => q.id,
    ),
  );
  const n = (kinds: readonly string[], among = open) =>
    among.filter((q) => kinds.includes(q.predicate.kind)).length;
  const asked = open.filter((q) => kept.has(q.id));

  // Cheap questions, those the budget keeps: multiples of one walk of the range.
  const w = walkSegments(days);
  const pillars = n(['pillar_equals'], asked);
  const branches = n(['hour_branch_in'], asked);
  const zodiacs = n(['zodiac_animal'], asked);
  const yuns = n(['yun_age'], asked);
  const lunars = n(['lunar_date'], asked);
  const K = QUESTION_WALKS;
  const walks =
    (pillars + branches > 0 ? K.walk * groups : 0) +
    (zodiacs > 0 ? K.zodiac_walk * groups : 0) +
    (yuns > 0 ? K.yun_walk : 0) +
    pillars * K.pillar * groups +
    branches * K.branch * groups +
    zodiacs * K.zodiac * groups +
    yuns * K.yun * groups * genders +
    lunars * K.lunar * groups +
    n(['clock_between'], asked) * K.clock * groups +
    n(['weekday'], asked) * K.weekday * groups +
    n(['date_between'], asked) * K.date * groups;
  const question_segments = Math.round(
    walks * w + lunars * LUNAR_FIXED_SEGMENTS * groups + yuns * YUN_FIXED_SEGMENTS * groups,
  );

  // Dear questions, whichever the budget keeps, when fewer than `next_questions` cheap ones give the planner a rank to beat; the bound
  // leaves them out otherwise, and when it does not they only widen the high end.
  const cheapAsked = asked.filter(
    (q) => !DEAR_KINDS.includes(q.predicate.kind) && q.category !== 'documents',
  ).length;
  const reachable = cheapAsked < limitsOf(a.settings).next_questions;
  const sun = reachable && places > 0 ? n(['sun_state']) : 0;
  const rising = reachable && places > 0 ? n(['asc_sign', 'mc_sign']) : 0;
  const moon = reachable ? n(['moon_sign']) : 0;
  const question_sun_days = Math.round(sun * sunDayUnits(days, 'dawn_or_dusk') * places);
  const question_angle_solves = Math.round(
    rising * SIGN_PROBES * ascMcSolves(days) * places + moon * SIGN_PROBES * moonSolves(days),
  );

  // A pruning answer is a hard answer that is not a guess (a guess ranks and never prunes).
  const pruning = activeHardQuestions(a).filter(({ entry }) => entry.confidence !== 'guess').length;
  return {
    ...(question_segments > 0 ? { question_segments } : {}),
    ...(question_segments > 0 && pruning > 0 ? { question_share: ANSWERED_HULL_SHARE } : {}),
    ...(question_sun_days > 0 ? { question_sun_days } : {}),
    ...(question_angle_solves > 0 ? { question_angle_solves } : {}),
    ...(pruning > 1 ? { search_factor: 1 } : {}),
  };
}
