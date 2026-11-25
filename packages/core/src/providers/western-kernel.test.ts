import { describe, expect, it } from 'vitest';
import {
  NAIBOD_DEG_PER_YEAR,
  naibodArc,
  norm360,
  profection,
  progressedMs,
  solarArc,
  TROPICAL_YEAR_DAYS,
} from './western-kernel.js';

// The expressions MRE (rectify/soft/western) used inline before the extraction: the kernel must give the same bits.
const oldProgressed = (natalMs: number, ms: number) => natalMs + (ms - natalMs) / 365.2422;
const oldNorm = (x: number) => ((x % 360) + 360) % 360;

describe('western kernel', () => {
  it('keeps the tropical year literal of MRE and the Naibod rate of the spec', () => {
    expect(TROPICAL_YEAR_DAYS).toBe(365.2422);
    expect(NAIBOD_DEG_PER_YEAR).toBeCloseTo(0.9856473, 7);
  });

  it('progressedMs is the old inline expression, bit for bit', () => {
    const natal = Date.UTC(1990, 5, 15, 12);
    for (const ms of [natal, Date.UTC(2026, 5, 15, 12), Date.UTC(2100, 0, 1, 3, 7), natal - 5e9])
      expect(progressedMs(natal, ms)).toBe(oldProgressed(natal, ms));
    // A day of life per year: 365.2422 days later is one day on.
    expect(progressedMs(0, 365.2422 * 86_400_000)).toBeCloseTo(86_400_000, 3);
    expect(progressedMs(0, 365.25 * 86_400_000, 365.25)).toBeCloseTo(86_400_000, 3);
  });

  it('solarArc and norm360 are the old inline expressions', () => {
    for (const [natal, progressed] of [
      [84.12957, 118.4741],
      [350, 10],
      [0, 0],
      [200.5, 199.5],
    ] as const) {
      expect(solarArc(natal, progressed)).toBe(oldNorm(progressed - natal));
      expect(norm360(progressed - natal)).toBe(oldNorm(progressed - natal));
    }
    expect(solarArc(350, 10)).toBe(20);
    expect(solarArc(200.5, 199.5)).toBe(359);
  });

  it('naibodArc is the age times 360 / 365.2422 (status 5.2: 36.00077 years is 35.484 degrees)', () => {
    expect(naibodArc(36.00077)).toBeCloseTo(35.48406, 4);
    expect(naibodArc(0)).toBe(0);
  });

  it('profection counts one whole sign a year from the Ascendant sign (status 5.3, Ascendant in Virgo = 5)', () => {
    expect(profection(0, 5)).toEqual({ house: 1, signIndex: 5 });
    expect(profection(12, 5)).toEqual({ house: 1, signIndex: 5 });
    expect(profection(29, 5)).toEqual({ house: 6, signIndex: 10 });
    expect(profection(30, 5)).toEqual({ house: 7, signIndex: 11 });
    expect(profection(31, 5)).toEqual({ house: 8, signIndex: 0 });
    expect(profection(35, 5)).toEqual({ house: 12, signIndex: 4 });
    expect(profection(36, 5)).toEqual({ house: 1, signIndex: 5 });
  });
});
