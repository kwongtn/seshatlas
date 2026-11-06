// Wall-clock plumbing shared by the providers. Everything goes through the contract's time helpers,
// so results never depend on the machine's time zone.
import { epochMs, parseTimestamp, toOffsetTimestamp, wallClock } from '../time.js';

const MINUTE = 60_000;
/** The Chinese calendar is defined at UTC+8 without DST (lunar-typescript's 节气 times are too). */
const CHINA_OFFSET_MS = 8 * 60 * MINUTE;

export interface Wall {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
  s: number;
}

function split(wall: string): Wall {
  const [y = 0, mo = 0, d = 0, h = 0, mi = 0, s = 0] = wall.split(/[-T:]/).map(Number);
  return { y, mo, d, h, mi, s };
}

/** Local wall clock of `ts` in `tz`. Throws RangeError for a bad timestamp or zone. */
export function wallParts(ts: string, tz: string): Wall {
  return split(wallClock(ts, tz));
}

/**
 * Milliseconds of a wall reading taken as UTC. `Date.UTC` maps the years 0-99 to 1900-1999, which would
 * silently chart the wrong year for an ancient birth; `setUTCFullYear` keeps them literal.
 */
export function utcMs(w: Wall): number {
  const d = new Date(0);
  d.setUTCFullYear(w.y, w.mo - 1, w.d);
  d.setUTCHours(w.h, w.mi, w.s, 0);
  return d.getTime();
}

/** The same instant read on a UTC+8 clock. */
export function chinaWall(ts: string): Wall {
  return split(new Date(epochMs(ts) + CHINA_OFFSET_MS).toISOString().slice(0, 19));
}

/** A UTC+8 wall time (as lunar-typescript returns it) as an RFC 3339 timestamp in `tz`. */
export function fromChinaWall(w: Wall, tz: string): string {
  return toOffsetTimestamp(utcMs(w) - CHINA_OFFSET_MS, tz);
}

/**
 * `YYYY-MM-DD HH:mm` at the timestamp's own written offset (payload times are written in the
 * reading's tz), rounded to the nearest minute because the sources publish minutes.
 */
export function displayMinute(ts: string): string {
  const p = parseTimestamp(ts);
  if (!p) throw new RangeError(`Not an RFC 3339 timestamp with offset: ${ts}`);
  const local = Math.round(p.epochMs / MINUTE) * MINUTE + p.offsetMinutes * MINUTE;
  return new Date(local).toISOString().slice(0, 16).replace('T', ' ');
}
