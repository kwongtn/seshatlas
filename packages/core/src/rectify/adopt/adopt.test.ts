import { describe, expect, it } from 'vitest';
import type { EntityBirth } from '../../domain/entity.js';
import { mulberry32 } from '../testing/prng.js';
import { adoptSource, defaultAdoptTime, isDocumentedBirth, roddenOf } from './adopt.js';

const MIN = 60_000;
const FIVE = 5 * MIN;
const person: EntityBirth = {
  datetime: '1995-03-02T09:40:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'approximate',
};

describe('roddenOf', () => {
  it.each([
    ['documented', 'AA'],
    ['memory', 'A'],
    ['biography', 'B'],
    ['conflicting', 'DD'],
    ['unknown', 'X'],
    ['rectified', 'C'],
  ] as const)('%s is graded %s', (source, grade) => {
    expect(roddenOf({ source })).toBe(grade);
  });
});

describe('isDocumentedBirth', () => {
  it('no birth is not documented', () => {
    expect(isDocumentedBirth(null)).toBe(false);
  });

  const cases: [string, Partial<EntityBirth>, boolean][] = [
    ['an exact time', { time_known: 'exact' }, true],
    ['graded AA', { reliability: 'AA' }, true],
    ['graded A', { reliability: 'A' }, true],
    ['approximate with no grade', {}, false],
    ['graded B', { reliability: 'B' }, false],
    ['graded DD', { reliability: 'DD' }, false],
    ['time unknown', { time_known: 'unknown' }, false],
    ['date only', { time_known: 'date_only' }, false],
    [
      'rectified by MRE (graded C, source "rectified (MRE")',
      {
        reliability: 'C',
        source: 'rectified (MRE case c1, window 1-2, 2026-11-12)',
      },
      false,
    ],
  ];
  it.each(cases)('%s', (_name, patch, documented) => {
    expect(isDocumentedBirth({ ...person, ...patch })).toBe(documented);
  });
});

describe('adoptSource', () => {
  it('names the case, the window and the date', () => {
    expect(
      adoptSource({ caseId: 'c1', window: { start: 100, end: 900 }, date: '2026-11-12' }),
    ).toBe('rectified (MRE case c1, window 100-900, 2026-11-12)');
  });

  it('adds the support as held of tried when given', () => {
    expect(
      adoptSource({
        caseId: 'c1',
        window: { start: 100, end: 900 },
        support: { held: 3, tried: 5 },
        date: '2026-11-12',
      }),
    ).toBe('rectified (MRE case c1, window 100-900, support 3 of 5, 2026-11-12)');
  });
});

describe('defaultAdoptTime', () => {
  const start = Date.parse('2000-01-01T10:00:00+08:00');

  it('takes the middle of a wide window', () => {
    expect(defaultAdoptTime({ start, end: start + 120 * MIN })).toBe(start + 60 * MIN);
  });

  it('rounds the middle to the nearest 5 minutes', () => {
    // the middle is 10:06, which rounds to 10:05
    expect(defaultAdoptTime({ start, end: start + 12 * MIN })).toBe(start + 5 * MIN);
  });

  it('a window narrower than 5 minutes takes its middle, unrounded', () => {
    expect(defaultAdoptTime({ start: 0, end: 2 * MIN })).toBe(MIN);
    expect(defaultAdoptTime({ start: 1000, end: 1003 })).toBe(1001);
  });

  it('a 5-minute window keeps its one multiple of 5 minutes inside the half-open end', () => {
    expect(defaultAdoptTime({ start: MIN, end: 6 * MIN })).toBe(FIVE);
    expect(defaultAdoptTime({ start: 0, end: FIVE })).toBe(0);
  });

  it('stays inside the window, and on a 5-minute multiple when wide enough (seeded windows)', () => {
    const next = mulberry32(20261112);
    for (let i = 0; i < 1000; i++) {
      const from = Math.floor(next() * 4e12) - 2e12;
      const width = Math.floor(next() * 3 * 24 * 60 * MIN) + 1;
      const t = defaultAdoptTime({ start: from, end: from + width });
      expect(t >= from && t < from + width).toBe(true);
      if (width >= FIVE) expect(t % FIVE === 0).toBe(true);
    }
  });
});
