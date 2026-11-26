// The arithmetic of the Vedic provider (SPEC §12.13, MM.5a): rashi, nakshatra and pada by integer division, the
// dasha periods of a ring of lords, tithi, yoga and karana from two longitudes, the Vedic day (sunrise by the sun kernel,
// anchored on the Sun's lower transit) and its division into hours, slots and parts. Numbers in, numbers out: the pack's
// tables arrive as arguments, no ephemeris, no clock, no throw but the sky's own.
import { Body, Observer, SearchHourAngle } from 'astronomy-engine';
import { sunriseSunset } from '../rectify/sun/sun.js';
import { tzOffsetMinutes } from '../time.js';
import type {
  ChoghadiyaCycle,
  DashaLord,
  DignityRow,
  HoraTable,
  KaranaTable,
  TithiTable,
} from './chart-data-vedic.js';
import { norm360 } from './western-kernel.js';

export const DAY_MS = 86_400_000;
/** A longitude on the circle [0, 360). A value already in it is returned as it is: `norm360` adds and takes away 360 and moves a boundary such as 40/3 by an ulp or more. */
export const wrap360 = (x: number): number => (x >= 0 && x < 360 ? x : norm360(x));
const HOUR_MS = 3_600_000;
const PADAS = 108;

// ---- rashi, nakshatra, pada ----

export type Cell = {
  /** 0 to 11 (0 = Mesha). */
  rashi: number;
  /** Degrees into the rashi. */
  degree: number;
  /** 0 to 26 (0 = Ashvini). */
  nakshatra: number;
  /** 1 to 4. */
  pada: number;
};

/**
 * The cell of a sidereal longitude, on the unrounded value, a boundary belonging to the later part:
 * `p = floor(longitude x 3 / 10)` (0 to 107, a pada of 3 degrees 20 minutes), nakshatra `floor(p / 4)`, pada `p mod 4 + 1`.
 */
export function cellOf(longitude: number): Cell {
  const lon = wrap360(longitude);
  const p = Math.min(PADAS - 1, Math.floor((lon * 3) / 10));
  const rashi = Math.min(11, Math.floor(lon / 30));
  return { rashi, degree: lon - rashi * 30, nakshatra: Math.floor(p / 4), pada: (p % 4) + 1 };
}

/** The name of the first row of the table for this graha that holds at `rashi` (0 to 11) and `degree`, or null. */
export const dignityOf = (
  rows: readonly DignityRow[],
  graha: string,
  rashi: number,
  degree: number,
): string | null =>
  rows.find((r) => r.graha === graha && r.sign === rashi + 1 && r.from <= degree && degree < r.to)
    ?.name ?? null;

/** The house (1 to 12) that holds a longitude among twelve cusps, house 1 first, the last interval wrapping. */
export function houseOf(lon: number, cusps: readonly number[]): number {
  for (let i = 0; i < 12; i++) {
    const start = cusps[i] as number;
    const span = ((cusps[(i + 1) % 12] as number) - start + 360) % 360 || 360;
    if ((lon - start + 360) % 360 < span) return i + 1;
  }
  return 1;
}

// ---- the dasha ----

export type Period = { lord: string; start: number; end: number; sub?: Period[] };

/** The lord of nakshatra `k` (0 = Ashvini): the ring position `(first + k) mod n`. */
export const nakshatraLordPos = (first: number, k: number, n: number) => (first + k) % n;

/**
 * The first pass through the ring: the lord of the Moon's nakshatra began `f x length` before the birth (`f` the part of the
 * nakshatra already crossed), and each next lord begins where the last ended. Instants in milliseconds, unrounded.
 */
export function firstPass(
  moon: number,
  ring: readonly DashaLord[],
  first: number,
  birthMs: number,
  yearMs: number,
): { pos: number; f: number; periods: (Period & { pos: number })[] } {
  const k = cellOf(moon).nakshatra;
  const x = (wrap360(moon) * 3) / 40;
  const f = Math.min(1, Math.max(0, x - k));
  const n = ring.length;
  const pos = nakshatraLordPos(first, k, n);
  let start = birthMs - f * (ring[pos]?.years ?? 0) * yearMs;
  const periods: (Period & { pos: number })[] = [];
  for (let i = 0; i < n; i++) {
    const p = (pos + i) % n;
    const lord = ring[p] as DashaLord;
    const end = start + lord.years * yearMs;
    periods.push({ lord: lord.id, start, end, pos: p });
    start = end;
  }
  return { pos, f, periods };
}

/** The sub-periods of a period, in ring order from the parent's own lord; the last ends where the parent ends. */
export function subPeriods(
  ring: readonly DashaLord[],
  total: number,
  parentPos: number,
  start: number,
  end: number,
): (Period & { pos: number })[] {
  const n = ring.length;
  const len = end - start;
  let t = start;
  const out: (Period & { pos: number })[] = [];
  for (let j = 0; j < n; j++) {
    const p = (parentPos + j) % n;
    const lord = ring[p] as DashaLord;
    const e = j === n - 1 ? end : t + (len * lord.years) / total;
    out.push({ lord: lord.id, start: t, end: e, pos: p });
    t = e;
  }
  return out;
}

/** The tree of one period down to `depth` more levels (0 = none). */
function grow(
  ring: readonly DashaLord[],
  total: number,
  p: Period & { pos: number },
  depth: number,
): Period {
  const { pos, ...rest } = p;
  if (depth <= 0) return rest;
  return {
    ...rest,
    sub: subPeriods(ring, total, pos, p.start, p.end).map((c) => grow(ring, total, c, depth - 1)),
  };
}

/** The stored tree: the first pass with its sub-periods down to `levels` levels in all (1 = the first pass only). */
export const dashaTree = (
  ring: readonly DashaLord[],
  total: number,
  pass: readonly (Period & { pos: number })[],
  levels: number,
): Period[] => pass.map((p) => grow(ring, total, p, levels - 1));

/**
 * The periods that hold `asOf` (start inclusive, end exclusive), one for each level up to `levels`, or null when the instant
 * lies outside the first pass. Levels 4 and 5 exist only here, never as a tree.
 */
export function runningChain(
  ring: readonly DashaLord[],
  total: number,
  pass: readonly (Period & { pos: number })[],
  asOf: number,
  levels: number,
): { level: number; lord: string; start: number; end: number }[] | null {
  const holds = (p: Period) => p.start <= asOf && asOf < p.end;
  let cur: (Period & { pos: number }) | undefined = pass.find(holds);
  const chain: { level: number; lord: string; start: number; end: number }[] = [];
  for (let level = 1; cur && level <= levels; level++) {
    chain.push({ level, lord: cur.lord, start: cur.start, end: cur.end });
    cur =
      level < levels ? subPeriods(ring, total, cur.pos, cur.start, cur.end).find(holds) : undefined;
  }
  if (chain.length !== levels) return null; // outside the pass (the children tile their parent, so no other way)
  return chain;
}

// ---- tithi, yoga, karana ----

/** The Moon's elongation from the Sun, [0, 360), from two tropical longitudes (the ayanamsa cancels). */
export const elongation = (moonTropical: number, sunTropical: number) =>
  wrap360(moonTropical - sunTropical);
/** Tithi 1 to 30: parts of 12 degrees of the elongation. */
export const tithiIndex = (e: number) => Math.min(30, Math.floor(wrap360(e) / 12) + 1);
/** Karana 1 to 60: parts of 6 degrees of the elongation. */
export const karanaIndex = (e: number) => Math.min(60, Math.floor(wrap360(e) / 6) + 1);
/** Yoga 1 to 27: parts of 13 degrees 20 minutes of the sum of the two sidereal longitudes. */
export const yogaIndex = (moonSidereal: number, sunSidereal: number) =>
  Math.min(27, Math.floor((wrap360(moonSidereal + sunSidereal) * 3) / 40) + 1);

/** The paksha and the name of tithi `index` (1 to 30): the fifteenth of a half is the table's `last` of that half. */
export function tithiName(t: TithiTable, index: number): { paksha: string; name: string } {
  const paksha = (index <= 15 ? t.pakshas[0] : t.pakshas[1]) as string;
  const n = (index - 1) % 15;
  return { paksha, name: (n < 14 ? t.names[n] : t.last[paksha]) as string };
}

/** The name of karana `index` (1 to 60): a fixed one where the table says, else the movable ring on from the first free place. */
export function karanaName(t: KaranaTable, index: number): string {
  const fixed = t.fixed.find((f) => f.at === index);
  if (fixed) return fixed.id;
  const before = t.fixed.filter((f) => f.at < index).length;
  return t.movable[(index - 1 - before) % t.movable.length] as string;
}

// ---- the Vedic day ----

/** The weekday (0 = Sunday) of the civil date that holds an instant in a zone. */
export const weekdayAt = (ms: number, tz: string): number =>
  new Date(ms + tzOffsetMinutes(tz, ms) * 60_000).getUTCDay();

const toSecond = (ms: number) => Math.round(ms / 1000) * 1000;

export type DayTimes = { r0: number; s0: number; r1: number };

/**
 * The sunrise and sunset of the civil day `y`-`m`-`d` (month 0 to 11) at a place: the Sun's lower transit first after local
 * mean midnight minus 6 h, then the first rise after it and the first set. The kernel's `sunriseSunset` moves by up to a
 * second with its start, so every day starts from the same transit. A null is a day without that event (polar day or night).
 */
export function sunOfCivilDay(lat: number, lon: number, y: number, m: number, d: number) {
  const mean = Date.UTC(y, m, d) - lon * 240_000;
  const lower = SearchHourAngle(
    Body.Sun,
    new Observer(lat, lon, 0),
    12,
    new Date(mean - 6 * HOUR_MS),
  );
  const { rise, set } = sunriseSunset(lat, lon, lower.time.date.getTime());
  return { rise: rise === null ? null : toSecond(rise), set: set === null ? null : toSecond(set) };
}

/**
 * The Vedic day of an instant: the last sunrise at or before it among the civil days two before and two after its UTC
 * date, that day's sunset and the next day's sunrise, each to the whole second. Null when there is no sunrise or sunset
 * on that day or the next (polar day or night): never a guess.
 */
export function vedicDay(ms: number, lat: number, lon: number): DayTimes | null {
  const at = new Date(ms);
  const days = [-2, -1, 0, 1, 2].map((k) =>
    sunOfCivilDay(lat, lon, at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() + k),
  );
  let k = -1;
  days.forEach((d, i) => {
    if (d.rise !== null && d.rise <= ms) k = i;
  });
  const today = days[k];
  const next = days[k + 1];
  if (!today || !next || today.rise === null || today.set === null || next.rise === null)
    return null;
  if (!(today.rise < today.set && today.set < next.rise && ms < next.rise)) return null;
  return { r0: today.rise, s0: today.set, r1: next.rise };
}

// ---- the division of the day (no sky) ----

/** `day` and `night` lengths. */
const lengths = (v: DayTimes) => ({ day: v.s0 - v.r0, night: v.r1 - v.s0 });

/** Hora 1 to 24: twelve equal parts of the day from sunrise, then twelve of the night; the first belongs to the weekday's lord. */
export function horaAt(
  t: number,
  v: DayTimes,
  weekdayLord: string,
  table: HoraTable,
): { index: number; lord: string; start: number; end: number } {
  const { day, night } = lengths(v);
  const isDay = t < v.s0;
  const part = (isDay ? day : night) / 12;
  const from = isDay ? v.r0 : v.s0;
  const i = Math.min(11, Math.max(0, Math.floor((t - from) / part))) + (isDay ? 0 : 12);
  const base = table.cycle.indexOf(weekdayLord);
  const start = from + (i % 12) * part;
  return {
    index: i + 1,
    lord: table.cycle[(base + i) % table.cycle.length] as string,
    start,
    end: start + part,
  };
}

/** The slot 1 to 8 of the day or of the night that holds `t`, named by the cycle and the opener of the weekday. */
export function choghadiyaAt(
  t: number,
  v: DayTimes,
  weekday: number,
  cycles: { day: ChoghadiyaCycle; night: ChoghadiyaCycle },
): { period: 'day' | 'night'; slot: number; name: string; start: number; end: number } {
  const { day, night } = lengths(v);
  const isDay = t < v.s0;
  const part = (isDay ? day : night) / 8;
  const from = isDay ? v.r0 : v.s0;
  const j = Math.min(7, Math.max(0, Math.floor((t - from) / part)));
  const c = isDay ? cycles.day : cycles.night;
  const start = from + j * part;
  return {
    period: isDay ? 'day' : 'night',
    slot: j + 1,
    name: c.cycle[((c.opener[weekday] ?? 0) + j) % c.cycle.length] as string,
    start,
    end: start + part,
  };
}

/** Part `q` (1 to 8) of the eight equal parts from sunrise to sunset. */
export function dayPart(v: DayTimes, q: number): { start: number; end: number } {
  const eighth = (v.s0 - v.r0) / 8;
  return { start: v.r0 + (q - 1) * eighth, end: v.r0 + q * eighth };
}
