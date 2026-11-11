// MRE civil/ (K1): the clock of a birth as instants. Everything here is pure arithmetic over `TzSegment[]` (the explicit tz input,
// built once by `buildTzSegments` or by the runner's tz source); no `Intl`, no clock, no Node import (contracts 3 and 11.7).
// A local time in a DST gap has no instant, one in a fold has two; the kernels work in instants, so both fall out of the segments.
import { canonicalJson, sha256Hex } from '../engine/hash.js';
import { intersect, normalize, widen } from '../interval/index.js';
import type { CivilVariant, Interval, IntervalSet, Place, TzSegment, TzSet } from '../types.js';

const SEC = 1000;
const MIN = 60_000;
const DAY = 86_400_000;
/** No place: the clock is UTC+8, the one `chinaWall` already uses for the year and month pillars (contracts 4.2). */
const NO_PLACE_OFFSET_S = 8 * 3600;

/**
 * The offset segments one civil variant reads the birth clock by, over `range`. `tz_rule` is the segments as given (a place with
 * none is a caller bug and throws; no place: one UTC+8 segment), `manual_offset` is one segment of the typed minutes, `lmt` one of
 * longitude x 240 s rounded to a second (needs a place).
 */
export function variantSegments(
  v: CivilVariant,
  place: Place | null,
  tzSegments: readonly TzSegment[],
  range: Interval,
): TzSegment[] {
  const one = (offset_s: number): TzSegment[] =>
    range.end > range.start ? [{ from: range.start, to: range.end, offset_s }] : [];
  if (v.kind === 'manual_offset') return one(v.minutes * 60);
  if (v.kind === 'lmt') {
    if (!place) throw new RangeError('Local mean time needs a place (its longitude)');
    return one(Math.round(place.lon * 240));
  }
  if (!place) return one(NO_PLACE_OFFSET_S);
  if (tzSegments.length === 0) throw new RangeError(`No time-zone segments for place ${place.id}`);
  return [...tzSegments];
}

/** Index of the segment holding `ms`; the end of the last segment counts as inside it (a window's exclusive end reads a clock too). */
function segmentAt(segs: readonly TzSegment[], ms: number): number {
  let lo = 0;
  let hi = segs.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const s = segs[mid] as TzSegment;
    if (ms < s.from) hi = mid - 1;
    else if (ms >= s.to && !(mid === segs.length - 1 && ms === s.to)) lo = mid + 1;
    else return mid;
  }
  return -1;
}

const pad = (n: number, w = 2): string => String(n).padStart(w, '0');

/** The wall clock at an instant, `YYYY-MM-DDTHH:mm:ss` (`.sss` only when not zero), and the offset in force. Throws outside the segments. */
export function utcToLocal(
  ms: number,
  segs: readonly TzSegment[],
): { local: string; offset_s: number } {
  const i = segmentAt(segs, ms);
  const s = segs[i];
  if (!s) throw new RangeError('The instant is outside the time-zone segments');
  const d = new Date(ms + s.offset_s * SEC);
  const frac = d.getUTCMilliseconds();
  const date = `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
  return { local: `${date}T${time}${frac ? `.${pad(frac, 3)}` : ''}`, offset_s: s.offset_s };
}

/**
 * The instants at which the wall clock reads `localMs` (the reading taken as if it were UTC, so `Date.parse('2024-03-10T02:30:00Z')`):
 * none in a gap, two in a fold, one otherwise. Ascending.
 */
export function localToUtc(localMs: number, segs: readonly TzSegment[]): number[] {
  // An instant t read by a segment satisfies |localMs - t| <= max offset (one day), so only a few segments can match.
  let lo = 0;
  let hi = segs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((segs[mid] as TzSegment).to > localMs - DAY) hi = mid;
    else lo = mid + 1;
  }
  const out: number[] = [];
  for (let i = lo; i < segs.length; i++) {
    const s = segs[i] as TzSegment;
    if (s.from > localMs + DAY) break;
    const t = localMs - s.offset_s * SEC;
    if (t >= s.from && (t < s.to || (i === segs.length - 1 && t === s.to))) out.push(t);
  }
  return out.sort((a, b) => a - b);
}

function clockMs(text: string): number {
  const m = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(text);
  if (!m) throw new RangeError(`Not a clock time (HH:mm): ${text}`);
  return (Number(m[1]) * 60 + Number(m[2])) * MIN + Number(m[3] ?? 0) * SEC;
}

/** Each segment clipped to the range, with the offset in ms; empty overlaps are skipped. */
function* clipped(range: Interval, segs: readonly TzSegment[]) {
  for (const s of segs) {
    const from = Math.max(s.from, range.start);
    const to = Math.min(s.to, range.end);
    if (to > from) yield { from, to, off: s.offset_s * SEC };
  }
}

/** Widen by a margin, then keep inside the range (an edge the margin reaches past the range is the range's). */
const finish = (raw: Interval[], range: Interval, marginMs: number): IntervalSet =>
  intersect(widen(normalize(raw), marginMs), [range]);

/**
 * The instants of `range` at which the local clock reads from `from` up to (not including) `to`, widened by `marginMin` minutes.
 * No `to`: the one minute that starts at `from` (the clock reads HH:mm for a whole minute). A `to` at or before `from` runs past
 * midnight (equal: the whole day). Segments decide the offset, so a gap contributes nothing and a fold contributes twice.
 */
export function clockIntervals(
  range: Interval,
  segs: readonly TzSegment[],
  from: string,
  to: string | undefined,
  marginMin: number,
): IntervalSet {
  const a = clockMs(from);
  const len = to === undefined ? MIN : ((clockMs(to) - a + DAY - 1) % DAY) + 1; // 1..DAY
  const raw: Interval[] = [];
  for (const s of clipped(range, segs)) {
    // Local day d holds [d*DAY + a, d*DAY + a + len) of local time; start one day early for a span that crosses midnight.
    const first = Math.floor((s.from + s.off) / DAY) - 1;
    const lastDay = Math.floor((s.to - 1 + s.off) / DAY);
    for (let d = first; d <= lastDay; d++) {
      const start = Math.max(d * DAY + a - s.off, s.from);
      const end = Math.min(d * DAY + a + len - s.off, s.to);
      if (end > start) raw.push({ start, end });
    }
  }
  return finish(raw, range, marginMin * MIN);
}

/**
 * The instants of `range` whose local civil date falls on `weekday` (0 = Sunday ... 6 = Saturday), widened by `marginDays` days on
 * each side (so one day of margin on a Tuesday also admits Monday and Wednesday).
 */
export function weekdayIntervals(
  range: Interval,
  segs: readonly TzSegment[],
  weekday: number,
  marginDays: number,
): IntervalSet {
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6)
    throw new RangeError(`Not a weekday (0-6): ${weekday}`);
  const raw: Interval[] = [];
  for (const s of clipped(range, segs)) {
    const first = Math.floor((s.from + s.off) / DAY);
    const lastDay = Math.floor((s.to - 1 + s.off) / DAY);
    // 1970-01-01 (local day 0) was a Thursday (4).
    for (let d = first + ((((weekday - 4 - first) % 7) + 7) % 7); d <= lastDay; d += 7)
      raw.push({
        start: Math.max(d * DAY - s.off, s.from),
        end: Math.min((d + 1) * DAY - s.off, s.to),
      });
  }
  return finish(raw, range, marginDays * DAY);
}

/** sha256 hex of the canonical JSON of the per-place segments: the `tz` term of the input hash (contracts 4.9). */
export const tzSetHash = (set: TzSet['places']): string => sha256Hex(canonicalJson(set));
