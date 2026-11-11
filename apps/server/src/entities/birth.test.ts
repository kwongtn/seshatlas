// Lunar birth entry (SPEC §9) against the lunar provider fixtures (fixtures/providers/lunar.yaml, checked
// against HKO tables): entering each case's 农历 date and local time gives back the case's instant,
// and the stored lunar date equals what was entered (both calendars kept).
import { readFileSync } from 'node:fs';
import { BirthInput, wallClock } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { lunarDateOf, storedBirth } from './birth.js';

interface Case {
  name: string;
  at: string;
  tz: string;
  lunar: [number, number, number, boolean, string, string];
}
const cases = (
  parse(
    readFileSync(new URL('../../../../fixtures/providers/lunar.yaml', import.meta.url), 'utf8'),
  ) as { cases: Case[] }
).cases;

describe('lunar birth input', () => {
  it('has fixtures', () => expect(cases.length).toBeGreaterThan(10));

  it.each(cases.map((c) => [c.name, c] as const))('round-trips %s', (_n, c) => {
    const [year, month, day, leap_month] = c.lunar;
    const wall = wallClock(c.at, c.tz);
    const { birth, lunar } = storedBirth(
      BirthInput.parse({
        calendar: 'lunar',
        lunar: { year, month, day, leap_month },
        time: wall.slice(11, 16),
        tz: c.tz,
        time_known: 'exact',
      }),
    );
    expect(wallClock(birth.datetime, c.tz).slice(0, 16)).toBe(wall.slice(0, 16));
    expect(lunar).toEqual({ year, month, day, leap_month });
    // The same instant entered as solar stores the same 农历 date.
    expect(lunarDateOf({ datetime: c.at, tz: c.tz })).toEqual(lunar);
  });

  it('refuses dates the calendar does not have instead of shifting them', () => {
    for (const lunar of [
      { year: 2026, month: 6, day: 1, leap_month: true },
      { year: 2026, month: 2, day: 30 },
    ])
      expect(() =>
        storedBirth(
          BirthInput.parse({ calendar: 'lunar', lunar, tz: 'UTC', time_known: 'unknown' }),
        ),
      ).toThrow(/validation/);
  });

  it('keeps the reliability grade, and leaves it out when none is given', () => {
    const input = {
      datetime: '2000-01-01T08:00:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'approximate',
    };
    expect(storedBirth(BirthInput.parse({ ...input, reliability: 'C' })).birth.reliability).toBe(
      'C',
    );
    expect('reliability' in storedBirth(BirthInput.parse(input)).birth).toBe(false);
  });
});
