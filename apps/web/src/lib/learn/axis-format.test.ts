import { describe, expect, it } from 'vitest';
import {
  civilFromDay,
  dayNumber,
  decimalsOf,
  formatIsoDate,
  formatTimeOfDay,
  parseIsoDate,
  parseNumber,
  parseTimeOfDay,
  roundTo,
} from './axis-format.js';

describe('axis formats', () => {
  it('counts the decimals of a step', () => {
    expect([1, 0.5, 0.25, 0.001, 1e-7, 10].map(decimalsOf)).toEqual([0, 1, 2, 3, 7, 0]);
    expect(roundTo(0.1 + 0.2, 1)).toBe(0.3);
  });

  it('reads a typed number: dot or comma, a Unicode minus, nothing else', () => {
    expect(parseNumber('51.5')).toBe(51.5);
    expect(parseNumber(' 51,5 ')).toBe(51.5);
    expect(parseNumber('−0.1278')).toBe(-0.1278);
    expect(parseNumber('+3')).toBe(3);
    expect(parseNumber('.5')).toBe(0.5);
    for (const bad of [
      '',
      ' ',
      'abc',
      '1e3',
      '0x10',
      '1.2.3',
      'NaN',
      'Infinity',
      '--1',
      '1 2',
      '51.5N',
    ])
      expect(parseNumber(bad), JSON.stringify(bad)).toBeUndefined();
  });

  it('day numbers match the calendar, also before 1970 and in far years', () => {
    expect(dayNumber(1970, 1, 1)).toBe(0);
    expect(dayNumber(2000, 3, 1)).toBe(11017);
    expect(dayNumber(1969, 12, 31)).toBe(-1);
    for (const [y, m, d] of [
      [1000, 1, 1],
      [1600, 2, 29],
      [1800, 1, 1],
      [1900, 2, 28],
      [2000, 2, 29],
      [2024, 12, 31],
      [3000, 12, 31],
    ] as const) {
      expect(civilFromDay(dayNumber(y, m, d))).toEqual({ year: y, month: m, day: d });
    }
    expect(dayNumber(1900, 3, 1) - dayNumber(1900, 2, 28)).toBe(1); // 1900 is not a leap year
    expect(dayNumber(2000, 3, 1) - dayNumber(2000, 2, 28)).toBe(2);
  });

  it('formats and parses an ISO date, refusing dates that do not exist', () => {
    expect(formatIsoDate(dayNumber(1995, 3, 2))).toBe('1995-03-02');
    expect(formatIsoDate(dayNumber(985, 7, 4))).toBe('0985-07-04');
    expect(parseIsoDate('1995-03-02')).toBe(dayNumber(1995, 3, 2));
    expect(parseIsoDate('2024-02-29')).toBe(dayNumber(2024, 2, 29));
    for (const bad of [
      '',
      '1995-3-2',
      '1995-02-30',
      '2023-02-29',
      '1900-02-29',
      '1995-13-01',
      '1995-00-10',
      '1995-01-00',
      '95-01-01',
      'tomorrow',
    ])
      expect(parseIsoDate(bad), bad).toBeUndefined();
  });

  it('formats and parses a time of day in minutes and in seconds', () => {
    expect(formatTimeOfDay(14 * 60 + 35)).toBe('14:35');
    expect(formatTimeOfDay(0)).toBe('00:00');
    expect(formatTimeOfDay(14 * 3600 + 35 * 60 + 9, true)).toBe('14:35:09');
    expect(parseTimeOfDay('14:35')).toBe(875);
    expect(parseTimeOfDay('9:05')).toBe(545);
    expect(parseTimeOfDay('23:59:59', true)).toBe(86399);
    expect(parseTimeOfDay('14:35:09')).toBe(875); // a minute twin reads the minute; seconds need the seconds flag
    expect(parseTimeOfDay('14:35:09', true)).toBe(14 * 3600 + 35 * 60 + 9);
    for (const bad of ['', '24:00', '12:60', '12:30:60', '1230', '12:3', 'noon'])
      expect(parseTimeOfDay(bad), bad).toBeUndefined();
  });
});
