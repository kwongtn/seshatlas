// MRE engine/ (E2a): the search range of a case, the case range narrowed by the person's date answers (contracts 3).
import {
  type AnswersMap,
  type AnswerValue,
  type CaseSettings,
  type Interval,
  RECTIFY_LIMITS,
} from '../types.js';
import { RectifyRangeError } from './limits.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/**
 * A civil date occupies different UTC instants in different zones. The farthest offsets of the measured span are +14 h (a
 * typed manual offset, Kiritimati) and -12 h (local mean time at 180 degrees), so the instants of [first day, last day] in
 * ANY zone lie inside [first day 00:00 UTC - 14 h, day after the last 00:00 UTC + 12 h]. The range is that cover; the
 * `date_between` predicate (E1) clips it to the exact civil days of each variant.
 */
const EAST_PAD = 14 * HOUR;
const WEST_PAD = 12 * HOUR;

/**
 * How far beyond the search range the zone data is asked for (the browser runner's `tz-source.ts` and the server's `tz-segments` route
 * share this one number). The engine clips its kernels' look-around (the widest is a 起运 walk, 45 days, plus a year-precision answer,
 * 183 days, plus its margin) to the zone data it was given, so data that stops at the range would make the windows at its edge less exact.
 */
export const TZ_PAD_DAYS = 400;

const dayMs = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);

/** The same month and day `years` earlier; 29 February becomes 28 February where that year has none. */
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

/** Civil days [first, end) in UTC-midnight milliseconds that one answer allows, or null when it is not a date answer. */
function bounds(value: AnswerValue): { lo: number; hi: number } | null {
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

/**
 * The instants the search covers: the case range narrowed by every active date answer (`date_range`, `year_range`, `age_now`),
 * widened to cover every zone (see `EAST_PAD`). `null` means unbounded (no range and no such answer).
 * - Only answers with confidence `certain` (or none given) bound the range. A `think_so` answer needs the pack's margin and a
 *   `guess` never prunes; both still act through the `date_between` predicate inside the range.
 * - Bounds that contradict each other give a zero-width interval (`end === start`), which `normalize` drops; the caller names the
 *   conflict instead of listing nothing.
 * - Throws `RectifyRangeError` `RANGE_OUT_OF_SPAN` when the civil days lie outside `RECTIFY_LIMITS.span`.
 */
export function effectiveRange(settings: CaseSettings, answers: AnswersMap): Interval | null {
  let lo = Number.NEGATIVE_INFINITY;
  let hi = Number.POSITIVE_INFINITY;
  if (settings.range) {
    lo = dayMs(settings.range.from);
    hi = dayMs(settings.range.to) + DAY;
  }
  const ignored = new Set(settings.ignored_answers);
  for (const [key, entry] of Object.entries(answers)) {
    if (ignored.has(key) || entry.state !== 'answered' || !entry.value) continue;
    if (entry.confidence === 'think_so' || entry.confidence === 'guess') continue;
    const b = bounds(entry.value);
    if (!b) continue;
    lo = Math.max(lo, b.lo);
    hi = Math.min(hi, b.hi);
  }
  if (lo === Number.NEGATIVE_INFINITY) return null; // every bound sets both ends
  if (hi <= lo) return { start: lo, end: lo };
  if (lo < dayMs(RECTIFY_LIMITS.span.from) || hi > dayMs(RECTIFY_LIMITS.span.to) + DAY)
    throw new RectifyRangeError('RANGE_OUT_OF_SPAN', 'The range is outside the measured span');
  return { start: lo - EAST_PAD, end: hi + WEST_PAD };
}
