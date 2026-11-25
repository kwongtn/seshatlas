// The Hebrew calendar arithmetic (SPEC §12.10): the platform's Hebrew calendar as the oracle on every civil day of the
// supported range, the published anchors (each with its source), the year types, the Omer and the range checks.
import { describe, expect, it } from 'vitest';
import { ChartError } from './chart.js';
import {
  checkDateRange,
  checkSkyRange,
  civilFromHebrew,
  civilOfJdn,
  FIRST_DATE,
  type HebrewDate,
  hebrewFromCivil,
  hebrewFromJdn,
  isLeapYear,
  jdnFromHebrew,
  jdnOf,
  LAST_DATE,
  MONTH_KEYS,
  type MonthKey,
  monthsOf,
  omerDay,
  roshDay,
} from './hebrew-calendar.js';

// The month names of Node's Hebrew calendar (English), by key. `Intl` has no leap flag: the two Adars say it.
const INTL_NAME: Record<MonthKey, string> = {
  tishri: 'Tishri',
  heshvan: 'Heshvan',
  kislev: 'Kislev',
  tevet: 'Tevet',
  shevat: 'Shevat',
  adar: 'Adar',
  'adar-i': 'Adar I',
  'adar-ii': 'Adar II',
  nisan: 'Nisan',
  iyar: 'Iyar',
  sivan: 'Sivan',
  tammuz: 'Tamuz',
  av: 'Av',
  elul: 'Elul',
};

const civil = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return { y: y ?? 0, m: m ?? 0, d: d ?? 0 };
};
const at = (s: string) => hebrewFromCivil(civil(s));
const is = (s: string, year: number, month: MonthKey, day: number, leap: boolean) =>
  expect(at(s), s).toEqual({ year, month, day, leap });

describe('the platform oracle: every civil day from 1582-10-15 to 9999-12-31', () => {
  it('the platform has the Hebrew calendar (a degraded ICU fails here, loudly)', () => {
    const f = new Intl.DateTimeFormat('en-u-ca-hebrew', { timeZone: 'UTC' });
    expect(f.resolvedOptions().calendar).toBe('hebrew');
    expect(new Set(MONTH_KEYS).size).toBe(14);
  });

  it('equals `Intl` on every day (month, day, year and leap flag), and the civil date comes back from the Hebrew one', () => {
    const f = new Intl.DateTimeFormat('en-u-ca-hebrew', {
      timeZone: 'UTC',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    expect(f.resolvedOptions().calendar).toBe('hebrew');
    const first = jdnOf(FIRST_DATE);
    const last = jdnOf(LAST_DATE);
    // Noon UTC of each civil day; one `Date` arithmetic step per day (no month or year logic of the test's own).
    let ms = Date.UTC(1582, 9, 15, 12);
    let days = 0;
    const bad: string[] = [];
    for (let jdn = first; jdn <= last; jdn++, ms += 86_400_000) {
      const h = hebrewFromJdn(jdn);
      const want = `${h.day} ${INTL_NAME[h.month]} ${h.year}`;
      const got = f.format(ms);
      const leapName = h.month === 'adar-i' || h.month === 'adar-ii';
      if (
        got !== want ||
        h.leap !== isLeapYear(h.year) ||
        (leapName && !h.leap) || // Adar I and II only in a leap year
        (h.month === 'adar' && h.leap) || // Adar only in a common year
        jdnFromHebrew(h.year, h.month, h.day) !== jdn
      )
        bad.push(`${new Date(ms).toISOString().slice(0, 10)}: ${got} / ${want}`);
      days++;
    }
    expect(bad.slice(0, 5)).toEqual([]);
    expect(days).toBe(3_074_324); // 1582-10-15 to 9999-12-31 (a count that cannot drift: the span is not shrunk)
  }, 120_000);

  it('the Julian Day Number maps back to the civil date (the Gregorian day count of the supported span)', () => {
    for (const c of [
      FIRST_DATE,
      LAST_DATE,
      civil('2024-02-29'),
      civil('1600-02-29'),
      civil('2100-03-01'),
    ])
      expect(civilOfJdn(jdnOf(c))).toEqual(c);
    expect(civilOfJdn(jdnOf(FIRST_DATE) - 1)).toEqual({ y: 1582, m: 10, d: 14 }); // the proleptic day before
  });
});

describe('published anchors (Hebcal converter and Rosh Hashana list, read 2026-11-24; CC BY 4.0, output only)', () => {
  it('2026-11-18 is 8 Kislev 5787, a leap year of 385 days', () => {
    is('2026-11-18', 5787, 'kislev', 8, true);
    expect(roshDay(5788) - roshDay(5787)).toBe(385);
  });
  it('Rosh Hashana (1 Tishri) of 5781 to 5788', () => {
    is('2020-09-19', 5781, 'tishri', 1, false);
    is('2021-09-07', 5782, 'tishri', 1, true);
    is('2022-09-26', 5783, 'tishri', 1, false);
    is('2023-09-16', 5784, 'tishri', 1, true);
    is('2024-10-03', 5785, 'tishri', 1, false);
    is('2025-09-23', 5786, 'tishri', 1, false);
    is('2026-09-12', 5787, 'tishri', 1, true);
    is('2027-10-02', 5788, 'tishri', 1, false);
  });
  it('the six year lengths, each read from two Rosh Hashana dates', () => {
    const length = (y: number) => roshDay(y + 1) - roshDay(y);
    expect(length(5781)).toBe(353); // 2020-09-19 to 2021-09-07, deficient common
    expect(length(5786)).toBe(354); // 2025-09-23 to 2026-09-12, regular common
    expect(length(5785)).toBe(355); // 2024-10-03 to 2025-09-23, complete common
    expect(length(5784)).toBe(383); // 2023-09-16 to 2024-10-03, deficient leap
    expect(length(5782)).toBe(384); // 2021-09-07 to 2022-09-26, regular leap
    expect(length(5787)).toBe(385); // 2026-09-12 to 2027-10-02, complete leap
    for (const [y, heshvan, kislev] of [
      [5781, 29, 29],
      [5786, 29, 30],
      [5785, 30, 30],
      [5784, 29, 29],
      [5782, 29, 30],
      [5787, 30, 30],
    ] as const) {
      const m = Object.fromEntries(monthsOf(y).map((x) => [x.key, x.days]));
      expect([y, m.heshvan, m.kislev]).toEqual([y, heshvan, kislev]);
    }
  });
  it('a leap year has Adar I (30 days) and Adar II (29), never Adar; a common year has Adar (29)', () => {
    is('2024-02-29', 5784, 'adar-i', 20, true);
    is('2024-03-10', 5784, 'adar-i', 30, true); // computed only: the day before 1 Adar II
    is('2024-03-11', 5784, 'adar-ii', 1, true);
    is('2024-03-24', 5784, 'adar-ii', 14, true); // Purim
    const leap = monthsOf(5784).map((m) => m.key);
    expect(leap).toHaveLength(13);
    expect(leap).not.toContain('adar');
    const common = monthsOf(5786).map((m) => m.key);
    expect(common).toHaveLength(12);
    expect(common).toContain('adar');
    expect(common).not.toContain('adar-i');
    expect(common).not.toContain('adar-ii');
    expect(monthsOf(5784).find((m) => m.key === 'adar-i')?.days).toBe(30);
    expect(monthsOf(5784).find((m) => m.key === 'adar-ii')?.days).toBe(29);
    expect(monthsOf(5786).find((m) => m.key === 'adar')?.days).toBe(29);
  });
  it('Heshvan 30 and Kislev 29 and 30 on the dates the converter gives', () => {
    is('2023-12-12', 5784, 'kislev', 29, true); // deficient leap
    is('2024-12-01', 5785, 'heshvan', 30, false); // complete common
    is('2025-12-20', 5786, 'kislev', 30, false); // regular common
    is('2020-12-15', 5781, 'kislev', 29, false); // deficient common
  });
  it('the leap-year rule: (7 y + 1) mod 19 < 7, seven in nineteen', () => {
    const leaps = [5782, 5784, 5787].map(isLeapYear);
    expect(leaps).toEqual([true, true, true]);
    expect([5781, 5783, 5785, 5786, 5788].map(isLeapYear)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(Array.from({ length: 19 }, (_, i) => 5000 + i).filter(isLeapYear)).toHaveLength(7);
  });
  it('the Omer: 16 Nisan is day 1 and 5 Sivan is day 49, in a common and in a leap year', () => {
    is('2026-04-02', 5786, 'nisan', 15, false);
    is('2026-04-03', 5786, 'nisan', 16, false);
    is('2026-05-21', 5786, 'sivan', 5, false);
    is('2027-04-23', 5787, 'nisan', 16, true);
    is('2027-06-10', 5787, 'sivan', 5, true);
    expect(omerDay(at('2026-04-02'))).toBeNull();
    expect(omerDay(at('2026-04-03'))).toBe(1);
    expect(omerDay(at('2026-05-21'))).toBe(49);
    expect(omerDay(at('2026-05-22'))).toBeNull(); // 6 Sivan
    expect(omerDay(at('2027-04-23'))).toBe(1);
    expect(omerDay(at('2027-06-10'))).toBe(49);
    expect(omerDay(at('2026-11-18'))).toBeNull();
  });
  it('the Omer is 49 consecutive days from 16 Nisan to 5 Sivan in every year of the supported range', () => {
    for (let y = 5343; y <= 13_760; y++) {
      const start = jdnFromHebrew(y, 'nisan', 16);
      const days = Array.from({ length: 51 }, (_, i) => omerDay(hebrewFromJdn(start - 1 + i)));
      expect(days[0]).toBeNull();
      for (let k = 1; k <= 49; k++)
        if (days[k] !== k) throw new Error(`${y}: day ${k} is ${days[k]}`);
      expect(days[50]).toBeNull();
    }
  });
  it('the supported bounds, and the epoch (computed; the oracle above covers the bounds)', () => {
    is('1582-10-15', 5343, 'tishri', 19, false);
    is('2200-12-31', 5961, 'tevet', 24, true);
    is('9999-12-31', 13_760, 'heshvan', 28, false);
    // AM 1: 1 Tishri 1 is Monday 7 September 3761 BCE (proleptic Gregorian, year -3760), JDN 347998 (Wikibooks "Mathematics
    // of the Jewish Calendar", and the ICU4X calendrical_calculations test, cited only). Out of range for the provider.
    expect(jdnFromHebrew(1, 'tishri', 1)).toBe(347_998);
    expect(civilFromHebrew(1, 'tishri', 1)).toEqual({ y: -3760, m: 9, d: 7 });
    expect(347_998 % 7).toBe(0); // a Monday: the Julian Day Number mod 7 is 0 on a Monday
    expect(roshDay(1)).toBe(1);
  });
});

describe('the supported range', () => {
  const code = (fn: () => void) => {
    try {
      fn();
    } catch (e) {
      return e instanceof ChartError ? e.code : 'other';
    }
    return 'none';
  };
  it('the date: 1582-10-15 to 9999-12-31, else DATE_OUT_OF_RANGE', () => {
    expect(code(() => checkDateRange(civil('1582-10-15')))).toBe('none');
    expect(code(() => checkDateRange(civil('9999-12-31')))).toBe('none');
    expect(code(() => checkDateRange(civil('1582-10-14')))).toBe('DATE_OUT_OF_RANGE');
    expect(code(() => checkDateRange(civil('1500-01-01')))).toBe('DATE_OUT_OF_RANGE');
    expect(code(() => checkDateRange(civil('10000-01-01')))).toBe('DATE_OUT_OF_RANGE');
  });
  it('the sky: the years 1000 to 3000, else DATE_OUT_OF_RANGE', () => {
    expect(code(() => checkSkyRange(civil('1000-01-01')))).toBe('none');
    expect(code(() => checkSkyRange(civil('3000-12-31')))).toBe('none');
    expect(code(() => checkSkyRange(civil('999-12-31')))).toBe('DATE_OUT_OF_RANGE');
    expect(code(() => checkSkyRange(civil('3001-01-01')))).toBe('DATE_OUT_OF_RANGE');
  });
  it('a month a year lacks is a RangeError of the inverse, never a wrong day', () => {
    expect(() => jdnFromHebrew(5786, 'adar-i', 1)).toThrow(RangeError); // 5786 is a common year
    expect(() => jdnFromHebrew(5787, 'adar', 1)).toThrow(RangeError); // 5787 is a leap year
  });
});

describe('the date type', () => {
  it('has the four keys of SPEC 12.10 in order', () => {
    const h: HebrewDate = at('2026-11-18');
    expect(Object.keys(h)).toEqual(['year', 'month', 'day', 'leap']);
  });
});
