// Time helpers (SPEC §5.2, docs/IMPLEMENTATION.md §4). Pure: no clock. Timestamps are RFC 3339 with
// the offset the human used, and every human-entered timestamp travels with an IANA `tz`.
// Display always uses the record's tz, never the browser's.

const RFC3339 = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;
const WALL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(\.\d{1,3})?)?$/;
const IANA_NAME = /^[A-Za-z][A-Za-z0-9_+\-/]*$/;
const MINUTE = 60_000;
const DAY = 86_400_000;

export interface ParsedTimestamp {
  /** Milliseconds since the Unix epoch (sub-millisecond digits are truncated). */
  epochMs: number;
  /** The written offset, in minutes east of UTC (`Z` is 0). */
  offsetMinutes: number;
}

export type Disambiguation = 'compatible' | 'earlier' | 'later' | 'reject';

/** Milliseconds for a wall-clock reading interpreted as UTC, or undefined when it is not a real date. */
function utcFromWall(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  s: number,
  ms: number,
) {
  if (mo < 1 || mo > 12 || d < 1 || h > 23 || mi > 59 || s > 59) return undefined;
  const date = new Date(0);
  date.setUTCFullYear(y, mo - 1, d); // setUTCFullYear keeps years 0-99 literal, unlike Date.UTC
  date.setUTCHours(h, mi, s, ms);
  return date.getUTCDate() === d && date.getUTCMonth() === mo - 1 ? date.getTime() : undefined;
}

export function parseTimestamp(ts: string): ParsedTimestamp | undefined {
  const m = RFC3339.exec(ts);
  if (!m) return undefined;
  const [, y, mo, d, h, mi, s, frac, off = 'Z'] = m;
  const ms = frac ? Math.floor(Number(`0${frac}`) * 1000) : 0;
  const local = utcFromWall(Number(y), Number(mo), Number(d), Number(h), Number(mi), Number(s), ms);
  if (local === undefined) return undefined;
  let offsetMinutes = 0;
  if (off !== 'Z') {
    const oh = Number(off.slice(1, 3));
    const om = Number(off.slice(4, 6));
    if (oh > 23 || om > 59) return undefined;
    offsetMinutes = (off.startsWith('-') ? -1 : 1) * (oh * 60 + om);
  }
  return { epochMs: local - offsetMinutes * MINUTE, offsetMinutes };
}

export function isTimestamp(ts: string): boolean {
  return parseTimestamp(ts) !== undefined;
}

/** The instant of a timestamp. Throws RangeError when it is not RFC 3339 with an offset. */
export function epochMs(ts: string): number {
  const p = parseTimestamp(ts);
  if (!p) throw new RangeError(`Not an RFC 3339 timestamp with offset: ${ts}`);
  return p.epochMs;
}

/** Orders timestamps by instant; equal instants with different offsets compare as 0. */
export function compareTimestamps(a: string, b: string): number {
  return Math.sign(epochMs(a) - epochMs(b));
}

// Caches hold valid zones only, so arbitrary input cannot grow them.
const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(tz: string): Intl.DateTimeFormat | undefined {
  let f = partsFormatters.get(tz);
  if (f) return f;
  if (!IANA_NAME.test(tz)) return undefined; // offsets like "+08:00" are not IANA zones
  try {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
  } catch {
    return undefined;
  }
  partsFormatters.set(tz, f);
  return f;
}

/** True for an IANA zone name this runtime knows (`Asia/Kuala_Lumpur`, `UTC`). */
export function isValidTimeZone(tz: string): boolean {
  return partsFormatter(tz) !== undefined;
}

function formatter(tz: string): Intl.DateTimeFormat {
  const f = partsFormatter(tz);
  if (!f) throw new RangeError(`Unknown IANA time zone: ${tz}`);
  return f;
}

/** UTC offset of `tz` at an instant, in minutes east of UTC. */
export function tzOffsetMinutes(tz: string, atEpochMs: number): number {
  const whole = Math.floor(atEpochMs / 1000) * 1000;
  const p: Record<string, number> = {};
  for (const part of formatter(tz).formatToParts(whole)) p[part.type] = Number(part.value);
  const wall = utcFromWall(
    p.year ?? 0,
    p.month ?? 0,
    p.day ?? 0,
    p.hour ?? 0,
    p.minute ?? 0,
    p.second ?? 0,
    0,
  );
  // shortcut: pre-1900 local-mean-time offsets carry seconds; RFC 3339 offsets cannot, so they round to minutes.
  return Math.round(((wall ?? whole) - whole) / MINUTE);
}

function pad(n: number, width = 2): string {
  return String(Math.abs(n)).padStart(width, '0');
}

function formatOffset(minutes: number): string {
  return `${minutes < 0 ? '-' : '+'}${pad(Math.trunc(minutes / 60))}:${pad(minutes % 60)}`;
}

/** RFC 3339 for an instant, written with the offset `tz` has at that instant (`2026-10-31T17:48:00+08:00`). */
export function toOffsetTimestamp(atEpochMs: number, tz: string): string {
  const offset = tzOffsetMinutes(tz, atEpochMs);
  const l = new Date(atEpochMs + offset * MINUTE);
  const ms = l.getUTCMilliseconds();
  const date = `${pad(l.getUTCFullYear(), 4)}-${pad(l.getUTCMonth() + 1)}-${pad(l.getUTCDate())}`;
  const time = `${pad(l.getUTCHours())}:${pad(l.getUTCMinutes())}:${pad(l.getUTCSeconds())}`;
  return `${date}T${time}${ms ? `.${pad(ms, 3)}` : ''}${formatOffset(offset)}`;
}

/** The wall-clock reading of a timestamp in `tz`, as `YYYY-MM-DDTHH:mm:ss` (the `datetime-local` form). */
export function wallClock(ts: string, tz: string): string {
  return toOffsetTimestamp(epochMs(ts), tz).slice(0, 19);
}

/**
 * The timestamp for a wall-clock reading (`YYYY-MM-DDTHH:mm[:ss[.sss]]`) in `tz`.
 * DST gaps and overlaps follow Temporal: `compatible` takes the earlier instant of an overlap and moves
 * a time in a gap forward; `reject` throws RangeError for both.
 */
export function zonedTimestamp(
  wall: string,
  tz: string,
  disambiguation: Disambiguation = 'compatible',
): string {
  const m = WALL.exec(wall);
  const [, y, mo, d, h, mi, s, frac] = m ?? [];
  const ms = frac ? Math.floor(Number(`0${frac}`) * 1000) : 0;
  const asUtc = m
    ? utcFromWall(Number(y), Number(mo), Number(d), Number(h), Number(mi), Number(s ?? 0), ms)
    : undefined;
  if (asUtc === undefined) throw new RangeError(`Not a wall-clock time: ${wall}`);
  const before = tzOffsetMinutes(tz, asUtc - DAY);
  const after = tzOffsetMinutes(tz, asUtc + DAY);
  const valid = [...new Set([before, after])]
    .map((off) => asUtc - off * MINUTE)
    .filter((t) => asUtc - tzOffsetMinutes(tz, t) * MINUTE === t)
    .sort((a, b) => a - b);
  let t: number | undefined;
  if (valid.length === 1) t = valid[0];
  else if (disambiguation === 'reject')
    throw new RangeError(`${wall} is ${valid.length ? 'ambiguous' : 'skipped'} in ${tz}`);
  else if (valid.length > 1) t = disambiguation === 'later' ? valid.at(-1) : valid[0];
  else t = disambiguation === 'earlier' ? asUtc - after * MINUTE : asUtc - before * MINUTE;
  return toOffsetTimestamp(t ?? asUtc, tz);
}

/** True when the written offset is the one `tz` had at that instant (the human's offset and zone agree). */
export function offsetMatchesTz(ts: string, tz: string): boolean {
  const p = parseTimestamp(ts);
  return !!p && isValidTimeZone(tz) && tzOffsetMinutes(tz, p.epochMs) === p.offsetMinutes;
}

/** Same wall-clock time `days` calendar days later in `tz` (DST-aware; `occurred_at + 21 days`). */
export function addDays(ts: string, days: number, tz: string): string {
  const wall = wallClock(ts, tz);
  const date = new Date(`${wall.slice(0, 10)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return zonedTimestamp(`${date.toISOString().slice(0, 10)}${wall.slice(10)}`, tz);
}

/** Formats a timestamp in the record's `tz` for the given locale(s). */
export function formatInTz(
  ts: string,
  tz: string,
  locales: string | readonly string[],
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' },
): string {
  formatter(tz); // validates tz with a clear error
  return new Intl.DateTimeFormat(locales, { ...options, timeZone: tz }).format(epochMs(ts));
}
