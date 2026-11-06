import { describe, expect, it } from 'vitest';
import {
  compareYmd,
  daysInMonth,
  formatYmd,
  isoWeekday,
  type Period,
  parseYmd,
  periodBounds,
  plusDays,
  plusMonths,
} from './dates.js';

const ymd = parseYmd;

describe('daysInMonth', () => {
  it.each([
    [2026, 1, 31],
    [2026, 2, 28],
    [2028, 2, 29],
    [1900, 2, 28],
    [2000, 2, 29],
    [2026, 4, 30],
    [2026, 12, 31],
    [50, 2, 28], // years 0-99 stay literal
    [48, 2, 29],
  ])('%i-%i has %i days', (y, m, n) => {
    expect(daysInMonth(y, m)).toBe(n);
  });
});

describe('plusMonths', () => {
  it.each([
    ['2027-01-31', 1, '2027-02-28'],
    ['2028-01-31', 1, '2028-02-29'],
    ['2026-03-31', 1, '2026-04-30'],
    ['2026-08-31', 6, '2027-02-28'],
    ['2028-02-29', 12, '2029-02-28'],
    ['2028-02-29', 48, '2032-02-29'],
    ['2026-12-15', 1, '2027-01-15'],
    ['2026-12-31', 2, '2027-02-28'],
    ['2026-11-04', 0, '2026-11-04'],
    ['2026-01-15', 11988, '3025-01-15'],
  ])('%s + %i months = %s', (from, n, to) => {
    expect(formatYmd(plusMonths(ymd(from), n))).toBe(to);
  });
});

describe('plusDays', () => {
  it.each([
    ['2026-12-31', 1, '2027-01-01'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2027-02-28', 1, '2027-03-01'],
    ['2026-11-04', 21, '2026-11-25'],
    ['2026-11-04', -3, '2026-11-01'],
    ['2026-11-04', 99, '2027-02-11'],
  ])('%s + %i days = %s', (from, n, to) => {
    expect(formatYmd(plusDays(ymd(from), n))).toBe(to);
  });
});

describe('isoWeekday', () => {
  it.each([
    ['2026-11-01', 6], // Sunday
    ['2026-11-02', 0], // Monday
    ['2026-11-04', 2],
    ['2026-12-31', 3],
    ['2028-02-29', 1],
  ])('%s is %i', (d, w) => {
    expect(isoWeekday(ymd(d))).toBe(w);
  });
});

describe('periodBounds', () => {
  it.each<[Period, string, string, string]>([
    ['week', '2026-11-04', '2026-11-02', '2026-11-08'],
    ['week', '2026-11-01', '2026-10-26', '2026-11-01'],
    ['week', '2026-11-02', '2026-11-02', '2026-11-08'],
    ['week', '2026-12-31', '2026-12-28', '2027-01-03'],
    ['month', '2028-02-10', '2028-02-01', '2028-02-29'],
    ['quarter', '2026-01-01', '2026-01-01', '2026-03-31'],
    ['quarter', '2026-05-31', '2026-04-01', '2026-06-30'],
    ['quarter', '2026-09-30', '2026-07-01', '2026-09-30'],
    ['quarter', '2026-11-04', '2026-10-01', '2026-12-31'],
    ['year', '2026-11-04', '2026-01-01', '2026-12-31'],
  ])('%s of %s is %s..%s', (p, d, first, last) => {
    expect(periodBounds(p, ymd(d)).map(formatYmd)).toEqual([first, last]);
  });
});

describe('formatYmd and compareYmd', () => {
  it('pads small years and refuses years past 9999', () => {
    expect(formatYmd({ y: 50, m: 3, d: 7 })).toBe('0050-03-07');
    expect(formatYmd({ y: 9999, m: 12, d: 31 })).toBe('9999-12-31');
    expect(formatYmd({ y: 10000, m: 1, d: 1 })).toBeUndefined();
  });

  it('orders dates', () => {
    expect(compareYmd(ymd('2026-11-04'), ymd('2026-11-05'))).toBeLessThan(0);
    expect(compareYmd(ymd('2027-01-01'), ymd('2026-12-31'))).toBeGreaterThan(0);
    expect(compareYmd(ymd('2026-11-04'), ymd('2026-11-04'))).toBe(0);
  });
});
