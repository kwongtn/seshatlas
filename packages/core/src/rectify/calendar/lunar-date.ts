// A 农历 date as civil instants (MRE brief K2b, docs/handoffs/mre-contracts.md section 3). The 农历 date of an instant is the one of its
// LOCAL civil date (ADR-0015), so the answer is whole local days mapped through the given offset segments, never a UTC day.
// Lunar -> solar goes through the first Julian day of the lunar month (what `Lunar.fromYmd` does, without building a whole `Lunar`):
// one lookup per lunar year and month, about 130 for 1900-2030, never one per day.
import { LunarMonth, Solar } from 'lunar-typescript';
import { intersect, normalize, widen } from '../interval/index.js';
import type { Interval, IntervalSet, TzSegment } from '../types.js';

const DAY = 86_400_000;

/**
 * The instants whose local civil date has the given 农历 month and day, inside `range`, widened by `marginDays` (then clipped to `range`).
 * `leap` true = only the 闰月, false = only the ordinary month, absent = either. `year` is the 农历 year number. A day the month does not
 * have (the 30th of a 29-day month) or a 闰月 the year lacks gives an empty set. No offset segment over a day, no instants for it.
 */
export function lunarDateIntervals(a: {
  range: Interval;
  segs: readonly TzSegment[];
  month: number;
  day: number;
  leap?: boolean;
  year?: number;
  marginDays: number;
}): IntervalSet {
  if (!Number.isFinite(a.marginDays) || a.marginDays < 0)
    throw new RangeError('marginDays must be a finite number of days, zero or more');
  const slack = (a.marginDays + 2) * DAY; // the margin, plus a day for the local date differing from the UTC one
  const first = a.year ?? new Date(a.range.start - slack).getUTCFullYear() - 1;
  const last = a.year ?? new Date(a.range.end + slack).getUTCFullYear();
  const months = a.leap === true ? [-a.month] : a.leap === false ? [a.month] : [a.month, -a.month];
  const pieces: Interval[] = [];
  for (let year = Math.max(1, first); year <= Math.min(9999, last); year++) {
    for (const month of months) {
      const m = LunarMonth.fromYm(year, month);
      if (!m || a.day > m.getDayCount()) continue;
      const s = Solar.fromJulianDay(m.getFirstJulianDay() + a.day - 1);
      const n = Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay()) / DAY; // local day number
      for (const seg of a.segs) {
        const start = Math.max(seg.from, n * DAY - seg.offset_s * 1000);
        const end = Math.min(seg.to, (n + 1) * DAY - seg.offset_s * 1000);
        if (end > start) pieces.push({ start, end });
      }
    }
  }
  return intersect(widen(normalize(pieces), a.marginDays * DAY), [a.range]);
}
