// MRE questions/ (E3): the answers a question is probed with. A probe is one possible answer; the share of the feasible time that
// each probe keeps is what the gain is computed from (contracts 10, brief E3). Fixed per predicate kind, so the order is the same everywhere.
import {
  type AnswerValue,
  type HardPredicateSpec,
  type Interval,
  type Question,
  SUN_STATE_OPTIONS,
} from '../types.js';

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
const HOURS = range(24).map((h) => String(h).padStart(2, '0'));

/** The 60 pairs of a pillar: stem 0..9 and branch 0..11 with the same parity. */
const PILLAR_PAIRS: AnswerValue[] = range(10).flatMap((stem) =>
  range(12)
    .filter((branch) => branch % 2 === stem % 2)
    .map((branch): AnswerValue => ({ kind: 'ganzhi', ganzhi: { stem, branch } })),
);

/** The UTC calendar year of an instant, by arithmetic on `Date.UTC` (no clock is read). */
function yearOf(ms: number): number {
  let y = 1970 + Math.floor(ms / 31_556_952_000);
  while (Date.UTC(y, 0, 1) > ms) y--;
  while (Date.UTC(y + 1, 0, 1) <= ms) y++;
  return y;
}

/**
 * The probes of a hard question over a feasible set whose hull is `hull`:
 * - `pillar_equals` the 60 pairs, `hour_branch_in` the 12 branches one by one, `weekday` 7, `zodiac_animal` 12 branches,
 *   `moon_sign` / `asc_sign` / `mc_sign` 12 signs, `clock_between` the 24 clock hours, `sun_state` its options (the question's
 *   own, among the three states);
 * - `lunar_date` the 15th day of each of the 12 months, and `yun_age` 0 to 10 years with 0 months and days. These two answers
 *   have more cells than the partition names (a month holds 30 days, a year of 起运 age 372 month and day pairs); every cell of
 *   a month or year keeps the same share, so one cell stands for them all and the size it keeps is what a full answer keeps;
 * - `date_between` one probe per calendar year the hull touches (a year-long span of birth).
 */
export function probesOf(q: Question, spec: HardPredicateSpec, hull: Interval): AnswerValue[] {
  switch (spec.kind) {
    case 'pillar_equals':
      return PILLAR_PAIRS;
    case 'hour_branch_in':
      return range(12).map((b) => ({ kind: 'branches', branches: [b] }));
    case 'sun_state':
      return SUN_STATE_OPTIONS.filter((o) => !q.options || q.options.includes(o)).map((option) => ({
        kind: 'choice',
        option,
      }));
    case 'weekday':
      return range(7).map((weekday) => ({ kind: 'weekday', weekday }));
    case 'lunar_date':
      return range(12).map((m) => ({ kind: 'lunar_date', month: m + 1, day: 15 }));
    case 'zodiac_animal':
      return range(12).map((branch) => ({ kind: 'branch', branch }));
    case 'yun_age':
      return range(11).map((years) => ({ kind: 'yun_age', years, months: 0, days: 0 }));
    case 'moon_sign':
    case 'asc_sign':
    case 'mc_sign':
      return range(12).map((sign) => ({ kind: 'sign', sign }));
    case 'clock_between':
      return HOURS.map((h, i) => ({
        kind: 'clock',
        from: `${h}:00`,
        to: `${HOURS[(i + 1) % 24]}:00`,
      }));
    case 'date_between': {
      const first = yearOf(hull.start);
      return range(yearOf(hull.end - 1) - first + 1).map((i) => ({
        kind: 'year_range',
        from_year: first + i,
        to_year: first + i,
      }));
    }
  }
}
