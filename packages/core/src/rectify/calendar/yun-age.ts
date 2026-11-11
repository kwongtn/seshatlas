// A printed 起运 age as birth instants (MRE brief K2b, docs/handoffs/mre-contracts.md section 3), reading lunar-typescript's `Yun` exactly.
//   direction: 阳年男 and 阴年女 count forward to the NEXT 节, the others back from the PREVIOUS 节 (year stem of the 立春 year).
//   sect 2: the distance is whole minutes (wall minutes, seconds dropped); 12 minutes = 1 起运 day, 360 起运 days = 1 year (3 days = 1 year).
//   sect 1: the distance is a day count and a 时辰 count (the hour 23 counts with 亥); one step of 时辰 = 10 起运 days, so the printed days are 0, 10 or 20.
// The printed age is a cell of time next to a 节: 12 minutes (sect 2) or one 时辰 slot of one date (sect 1). Both are UTC+8 wall readings.
import { Solar } from 'lunar-typescript';
import { intersect, normalize } from '../interval/index.js';
import type { Interval, IntervalSet, PillarSegment } from '../types.js';

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const CHINA_MS = 8 * HOUR; // lunar-typescript reads and writes 节 on UTC+8
const MAX_CELL = 12 * 33; // sect 1 steps in a month's distance: more than a month away is never in the month

/** A run of segments with one month pillar: the stretch between two 节. `prev`/`next` are the 节 around it once known. */
interface Span {
  start: number;
  end: number;
  fwd: Interval[];
  back: Interval[];
  prev: number | null;
  next: number | null;
}

/** The 节 before and after an instant, from the library: only needed where the segments end before the month does. */
function jieAround(ms: number): { prev: number; next: number } {
  const w = new Date(ms + CHINA_MS);
  const lunar = Solar.fromYmdHms(
    w.getUTCFullYear(),
    w.getUTCMonth() + 1,
    w.getUTCDate(),
    w.getUTCHours(),
    w.getUTCMinutes(),
    w.getUTCSeconds(),
  ).getLunar();
  const at = (s: Solar) =>
    Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay(), s.getHour(), s.getMinute(), s.getSecond()) -
    CHINA_MS;
  return { prev: at(lunar.getPrevJie().getSolar()), next: at(lunar.getNextJie().getSolar()) };
}

function monthSpans(segments: readonly PillarSegment[], gender: 'female' | 'male'): Span[] {
  const spans: Span[] = [];
  let key = '';
  for (const s of segments) {
    const k = `${s.month.stem}.${s.month.branch}`;
    let span = spans[spans.length - 1];
    if (!span || span.end !== s.start || k !== key) {
      // A month change right after the previous segment is a 节; a gap is not, so the 节 around it stay unknown.
      const joined = span?.end === s.start;
      if (span && joined) span.next = s.start;
      span = {
        start: s.start,
        end: s.start,
        fwd: [],
        back: [],
        prev: joined ? s.start : null,
        next: null,
      };
      spans.push(span);
      key = k;
    }
    span.end = s.end;
    // The direction follows the segment's year pillar: exact for the 立春 year, which is what the library uses.
    // shortcut: a school that divides the year at 正月初一 flips it between 立春 and the new year; take 立春 segments for 起运.
    const forward = (s.year.stem % 2 === 0) === (gender === 'male');
    (forward ? span.fwd : span.back).push({ start: s.start, end: s.end });
  }
  return spans;
}

const slotOf = (hour: number) => (hour === 0 ? 0 : Math.min(11, Math.ceil(hour / 2)));

/** Sect 2: birth minutes whose distance from the 节 is `lo`..`hi` 起运 days (12 minutes each), minutes floored as the library does. */
function minuteCell(anchor: number, forward: boolean, lo: number, hi: number): Interval {
  const a = Math.floor(anchor / MINUTE);
  return forward
    ? { start: (a - 12 * hi - 11) * MINUTE, end: (a - 12 * lo + 1) * MINUTE }
    : { start: (a + 12 * lo) * MINUTE, end: (a + 12 * hi + 12) * MINUTE };
}

/** Sect 1: one (date, 时辰 slot) per step `k` = 12 x days + 时辰 count, 10 起运 days per step. */
function slotCells(anchor: number, forward: boolean, kLo: number, kHi: number): Interval[] {
  const wall = anchor + CHINA_MS;
  const day = Math.floor(wall / DAY);
  const z = slotOf(Math.floor((wall - day * DAY) / HOUR));
  const out: Interval[] = [];
  for (let k = kLo; k <= kHi; k++) {
    const h = k % 12;
    const d = (k - h) / 12;
    const s = forward ? (z - h + 12) % 12 : (z + h) % 12;
    // The library borrows a day when the 时辰 difference would be negative.
    const borrow = forward ? h > z : z + h >= 12;
    const n = forward ? day - d - (borrow ? 1 : 0) : day + d + (borrow ? 1 : 0);
    const from = s === 0 ? 0 : s === 11 ? 21 : 2 * s - 1;
    const to = s === 0 ? 1 : s === 11 ? 24 : 2 * s + 1;
    out.push({ start: n * DAY + from * HOUR - CHINA_MS, end: n * DAY + to * HOUR - CHINA_MS });
  }
  return out;
}

/**
 * The birth instants, inside `segments`, whose 起运 age under `sect` is the printed one (or within `marginYunDays` 起运 days of it).
 * `segments` come from the pillar segmenter (the month pillar changes at each 节) and may be cut anywhere: the 节 around a cut edge
 * are read from the library. Sect 1 can only print days of 0, 10 and 20: any other printed day gives an empty set unless the margin reaches a step.
 */
export function yunAgeIntervals(a: {
  segments: readonly PillarSegment[];
  gender: 'female' | 'male';
  sect: 1 | 2;
  years: number;
  months: number;
  days: number;
  marginYunDays: number;
}): IntervalSet {
  const age = a.years * 360 + a.months * 30 + a.days; // in 起运 days
  if (!Number.isFinite(age) || age < 0) throw new RangeError('A 起运 age is zero or more');
  if (!Number.isFinite(a.marginYunDays) || a.marginYunDays < 0)
    throw new RangeError('marginYunDays must be a finite number of days, zero or more');
  const margin = Math.floor(a.marginYunDays);
  const out: Interval[] = [];
  for (const span of monthSpans(a.segments, a.gender)) {
    for (const forward of [true, false]) {
      const region = normalize(forward ? span.fwd : span.back);
      if (region.length === 0) continue;
      if (span.prev === null || span.next === null) {
        const jie = jieAround(span.start);
        span.prev ??= jie.prev;
        span.next ??= jie.next;
      }
      const anchor = forward ? span.next : span.prev;
      const cells =
        a.sect === 2
          ? [minuteCell(anchor, forward, Math.max(0, age - margin), age + margin)]
          : slotCells(
              anchor,
              forward,
              Math.max(0, Math.ceil((age - margin) / 10)),
              Math.min(MAX_CELL, Math.floor((age + margin) / 10)),
            );
      out.push(...intersect(normalize(cells), region));
    }
  }
  return normalize(out);
}
