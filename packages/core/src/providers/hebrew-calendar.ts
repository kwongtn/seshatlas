// Hebrew calendar arithmetic (SPEC §12.10, MM.3b): the molad, the four postponements, the six year lengths and the
// civil date <-> day number <-> Hebrew date maps. Pure integers: no `Intl`, no library, no clock, no table (the names
// are pack data). `D = JDN - 347997` counts from 1 Tishri AM 1 (D = 1, a Monday; `D % 7`: 0 is Sunday). Parts: 1080 an
// hour, 25920 a day, a lunation 29 d 12 h 793 p = 765433, the epoch molad 31524 parts after Saturday 18:00 (BeHaRaD).
// Every product stays below 2^53 for any year up to 9999. A test compares it with the platform's Hebrew calendar on
// every civil day of the supported range; nothing here reads it at run time (P3).
import { ChartError } from './chart.js';
import { type CivilDate, jdnOf } from './mesoamerican-calendar.js';

export type { CivilDate };
export { jdnOf };

export type MonthKey =
  | 'tishri'
  | 'heshvan'
  | 'kislev'
  | 'tevet'
  | 'shevat'
  | 'adar'
  | 'adar-i'
  | 'adar-ii'
  | 'nisan'
  | 'iyar'
  | 'sivan'
  | 'tammuz'
  | 'av'
  | 'elul';

/** A common year has 12 months and `adar`; a leap year has 13 and `adar-i` and `adar-ii`, never `adar`. */
export const COMMON_MONTHS: readonly MonthKey[] = [
  'tishri',
  'heshvan',
  'kislev',
  'tevet',
  'shevat',
  'adar',
  'nisan',
  'iyar',
  'sivan',
  'tammuz',
  'av',
  'elul',
];
export const LEAP_MONTHS: readonly MonthKey[] = [
  'tishri',
  'heshvan',
  'kislev',
  'tevet',
  'shevat',
  'adar-i',
  'adar-ii',
  'nisan',
  'iyar',
  'sivan',
  'tammuz',
  'av',
  'elul',
];
/** The 14 keys, in the order of a leap year with `adar` after `shevat`. */
export const MONTH_KEYS: readonly MonthKey[] = [
  'tishri',
  'heshvan',
  'kislev',
  'tevet',
  'shevat',
  'adar',
  'adar-i',
  'adar-ii',
  'nisan',
  'iyar',
  'sivan',
  'tammuz',
  'av',
  'elul',
];

/** The first Gregorian day and the last day the date is computed for (no Julian handling, no guess). */
export const FIRST_DATE: CivilDate = { y: 1582, m: 10, d: 15 };
export const LAST_DATE: CivilDate = { y: 9999, m: 12, d: 31 };
/** `sunset` and an angel dating read the sky: the years of the Western sky (SPEC §12.4). */
export const SKY_FIRST_YEAR = 1000;
export const SKY_LAST_YEAR = 3000;

const key = (c: CivilDate) => c.y * 10_000 + c.m * 100 + c.d;

/** Refuse a date outside 1582-10-15 to 9999-12-31. */
export function checkDateRange(c: CivilDate): void {
  if (key(c) < key(FIRST_DATE) || key(c) > key(LAST_DATE))
    throw new ChartError(
      'DATE_OUT_OF_RANGE',
      'The Hebrew date is computed for the Gregorian dates 1582-10-15 to 9999-12-31.',
    );
}

/** Refuse a civil year outside 1000 to 3000 (the sky of `sunset` and of an angel dating). */
export function checkSkyRange(c: CivilDate): void {
  if (c.y < SKY_FIRST_YEAR || c.y > SKY_LAST_YEAR)
    throw new ChartError(
      'DATE_OUT_OF_RANGE',
      'The sunset and the dating of a name read the sky, which is computed for the years 1000 to 3000 only.',
    );
}

const DAY = 25920;
const LUNATION = 765433;
const EPOCH = 31524;
/** `JDN - SHIFT` is the day number D. */
const SHIFT = 347997;

/** A year is a leap year when (7 y + 1) mod 19 is below 7. */
export const isLeapYear = (y: number) => (7 * y + 1) % 19 < 7;

/** D of 1 Tishri of AM year `y`: the molad of Tishri and the four postponements (Maimonides, Kiddush HaChodesh 6 to 8). */
export function roshDay(y: number): number {
  const p = EPOCH + Math.floor((235 * y - 234) / 19) * LUNATION;
  const d = Math.floor(p / DAY);
  const t = p % DAY;
  const wd = d % 7;
  if (wd === 2 && t >= 9924 && !isLeapYear(y)) return d + 2; // GaTaRaD: a Tuesday molad from 9 h 204 p in a common year
  if (wd === 1 && t >= 16789 && y > 1 && isLeapYear(y - 1)) return d + 1; // BeTUTaKPaT: a Monday molad from 15 h 589 p after a leap year
  const r = t >= 19440 ? d + 1 : d; // molad zaken: from 18 h
  return [0, 3, 5].includes(r % 7) ? r + 1 : r; // lo ADU rosh: never a Sunday, Wednesday or Friday
}

export interface MonthLength {
  key: MonthKey;
  days: number;
}
/** The months of AM year `y` in order with their lengths: the year has 353, 354, 355 or 383, 384, 385 days. */
export function monthsOf(y: number): MonthLength[] {
  const len = roshDay(y + 1) - roshDay(y);
  return (isLeapYear(y) ? LEAP_MONTHS : COMMON_MONTHS).map((k) => ({
    key: k,
    days: monthDays(k, len),
  }));
}
/** Heshvan and Kislev follow the year's length; every other month has its fixed length. */
function monthDays(k: MonthKey, yearLength: number): number {
  switch (k) {
    case 'heshvan':
      return yearLength % 10 === 5 ? 30 : 29;
    case 'kislev':
      return yearLength % 10 === 3 ? 29 : 30;
    case 'tishri':
    case 'shevat':
    case 'adar-i':
    case 'nisan':
    case 'sivan':
    case 'av':
      return 30;
    default:
      return 29; // tevet, adar, adar-ii, iyar, tammuz, elul
  }
}

export interface HebrewDate {
  /** The Hebrew year (anno mundi). */
  year: number;
  /** The year's own key: `adar` only in a common year, `adar-i` and `adar-ii` only in a leap year. */
  month: MonthKey;
  /** 1 to 30 */
  day: number;
  leap: boolean;
}

/** The Hebrew date of a Julian Day Number. */
export function hebrewFromJdn(jdn: number): HebrewDate {
  const day = jdn - SHIFT;
  let year = Math.floor(day / 365.2468) + 1; // an estimate, then at most two steps
  while (roshDay(year) > day) year--;
  while (roshDay(year + 1) <= day) year++;
  let left = day - roshDay(year);
  for (const m of monthsOf(year)) {
    if (left < m.days) return { year, month: m.key, day: left + 1, leap: isLeapYear(year) };
    left -= m.days;
  }
  throw new RangeError('A day beyond the end of its year.'); // unreachable: roshDay(year + 1) > day
}

/** The Hebrew date of a civil (proleptic Gregorian) date. */
export const hebrewFromCivil = (c: CivilDate): HebrewDate => hebrewFromJdn(jdnOf(c));

/** The civil date of a Julian Day Number (the standard integer algorithm). */
export function civilOfJdn(j: number): CivilDate {
  const a = j + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return {
    y: 100 * b + d - 4800 + Math.floor(m / 10),
    m: m + 3 - 12 * Math.floor(m / 10),
    d: e - Math.floor((153 * m + 2) / 5) + 1,
  };
}

/** The Julian Day Number of a Hebrew date (the inverse of `hebrewFromJdn`); a RangeError for a month the year lacks. */
export function jdnFromHebrew(year: number, month: MonthKey, day: number): number {
  let n = roshDay(year) + day - 1;
  for (const m of monthsOf(year)) {
    if (m.key === month) return n + SHIFT;
    n += m.days;
  }
  throw new RangeError('No such month in this year.');
}

/** The civil date of a Hebrew date (a test's inverse). */
export const civilFromHebrew = (year: number, month: MonthKey, day: number): CivilDate =>
  civilOfJdn(jdnFromHebrew(year, month, day));

/** Day 1 of the Omer count is 16 Nisan (the rabbinic reading), day 49 is 5 Sivan. */
export const OMER_FIRST = { month: 'nisan', day: 16 } as const;
/**
 * The day of the count of a Hebrew date, or null outside it. Nisan has 30 days and Iyar 29 in every year, so the map does not
 * depend on the year.
 */
export function omerDay(h: Pick<HebrewDate, 'month' | 'day'>): number | null {
  if (h.month === 'nisan') return h.day >= 16 ? h.day - 15 : null;
  if (h.month === 'iyar') return 15 + h.day;
  if (h.month === 'sivan') return h.day <= 5 ? 44 + h.day : null;
  return null;
}
