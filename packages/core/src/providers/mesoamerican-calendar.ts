// Mesoamerican calendar arithmetic (SPEC §12.9, MM.3a): pure integers, no clock, no library, no table. The cycle
// rules live here; every name, constant and anchor comes from the pack. `n` is the day count under a correlation
// (JDN minus the constant), so 13.0.0.0.0 under 584283 is n = 1,872,000. Sign indices run 0..19 in list order
// (Imix/Cipactli first), Haab months 0..18 (Wayeb last).
import { ChartError } from './chart.js';

export interface CivilDate {
  y: number;
  m: number;
  d: number;
}

/** The first Gregorian day and the last day this provider computes (no Julian handling, no guess). */
export const FIRST_DATE: CivilDate = { y: 1582, m: 10, d: 15 };
export const LAST_DATE: CivilDate = { y: 2400, m: 12, d: 31 };

/** A remainder that is never negative (JavaScript `%` is, for a negative dividend). Not in the package barrel. */
export const mod = (a: number, b: number) => ((a % b) + b) % b;
const key = (c: CivilDate) => c.y * 10_000 + c.m * 100 + c.d;

/** Refuse a date outside 1582-10-15 to 2400-12-31. */
export function checkDateRange(c: CivilDate): void {
  if (key(c) < key(FIRST_DATE) || key(c) > key(LAST_DATE))
    throw new ChartError(
      'DATE_OUT_OF_RANGE',
      'The Mesoamerican calendars are computed for the Gregorian dates 1582-10-15 to 2400-12-31.',
    );
}

/** Julian Day Number of a proleptic Gregorian date (the standard integer algorithm). */
export function jdnOf({ y, m, d }: CivilDate): number {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return (
    d +
    Math.floor((153 * mm + 2) / 5) +
    365 * yy +
    Math.floor(yy / 4) -
    Math.floor(yy / 100) +
    Math.floor(yy / 400) -
    32045
  );
}

export interface LongCount {
  baktun: number;
  katun: number;
  tun: number;
  winal: number;
  kin: number;
}

/** A linear count: the baktun keeps counting after 13.0.0.0.0. */
export function longCount(n: number): LongCount {
  const baktun = Math.floor(n / 144_000);
  let r = n - baktun * 144_000;
  const katun = Math.floor(r / 7_200);
  r -= katun * 7_200;
  const tun = Math.floor(r / 360);
  r -= tun * 360;
  const winal = Math.floor(r / 20);
  return { baktun, katun, tun, winal, kin: r - winal * 20 };
}

export interface TzolkinDay {
  /** 1..13 */
  number: number;
  /** 0..19 */
  sign: number;
}
export const tzolkin = (n: number): TzolkinDay => ({
  number: mod(n + 3, 13) + 1,
  sign: mod(n + 19, 20),
});

/** The position in the 365-day year, 0 = day 0 of the first period. */
export const haabPosition = (n: number) => mod(n + 348, 365);

export interface HaabDay {
  /** Counted from 0: 0..19, or 0..4 in the Wayeb. */
  day: number;
  /** 0..17, 18 = Wayeb */
  month: number;
}
export function haab(n: number): HaabDay {
  const p = haabPosition(n);
  return { day: p < 360 ? p % 20 : p - 360, month: Math.floor(p / 20) };
}

export interface ThirteenDayGroup {
  /** 1..20 */
  index: number;
  /** 0..19: the sign the group begins with (1 Imix, 1 Ik' ... counted in steps of 13 through the list). */
  first_sign: number;
  /** 1..13 */
  day: number;
}
/** P = 0 is 1 Imix; the 260 days fall into twenty groups of thirteen. */
export function thirteenDayGroup(n: number): ThirteenDayGroup {
  return groupOf(mod(n + 159, 260));
}
const groupOf = (p: number): ThirteenDayGroup => {
  const g = Math.floor(p / 13);
  return { index: g + 1, first_sign: (13 * g) % 20, day: (p % 13) + 1 };
};

/** G1..G9 by n mod 9, 0 = G9. */
export const lordOfNight = (n: number) => mod(n, 9) || 9;

/** The Tzolk'in day of the latest day on or before `n` whose Haab position is `offset` (0, 1 or 2). */
export function yearBearer(n: number, offset: number): TzolkinDay {
  return tzolkin(n - mod(haabPosition(n) - offset, 365));
}

export interface AztecDay {
  number: number;
  sign: number;
  group: { index: number; first_sign: number };
}
/** An alignment: an anchor day (a JDN with its number and sign index), or the Tzolk'in position itself. */
export type AztecAlignment =
  | { anchor: { jdn: number; number: number; sign: number } }
  | { follow: 'tzolkin' };

/**
 * The Aztec day. With an anchor the 260-day position moves by the JDN difference from it (so no Julian-calendar
 * code is needed); `follow: tzolkin` uses the Maya count's own position, which moves with the correlation.
 */
export function aztecDay(jdn: number, n: number, a: AztecAlignment): AztecDay {
  let p: number;
  if ('follow' in a) p = mod(n + 159, 260);
  else {
    // The position x in 0..259 with x % 13 == number - 1 and x % 20 == sign (Chinese remainder, found by scan).
    const x = Array.from({ length: 260 }, (_, i) => i).find(
      (i) => i % 13 === a.anchor.number - 1 && i % 20 === a.anchor.sign,
    );
    if (x === undefined) throw new RangeError("The anchor is not a Tzolk'in day.");
    p = mod(x + (jdn - a.anchor.jdn), 260);
  }
  const g = groupOf(p);
  return {
    number: (p % 13) + 1,
    sign: p % 20,
    group: { index: g.index, first_sign: g.first_sign },
  };
}
