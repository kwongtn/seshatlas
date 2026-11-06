import { describe, expect, test } from 'vitest';
import { analyzeBands, bandSegments } from './bands.js';

const b = (key: string, from: number, to: number) => ({ key, from, to });

describe('analyzeBands', () => {
  test('the SPEC round-deck bands tile exactly', () => {
    expect(
      analyzeBands([b('upright', 345, 15), b('r', 15, 165), b('rev', 165, 195), b('l', 195, 345)]),
    ).toEqual({ gaps: [], overlaps: [] });
  });
  test('a band ending at 0 does not wrap', () => {
    expect(bandSegments(b('x', 180, 0))).toEqual([{ key: 'x', from: 180, to: 360 }]);
    expect(analyzeBands([b('upright', 0, 180), b('x', 180, 0)])).toEqual({
      gaps: [],
      overlaps: [],
    });
  });
  test('gap between bands', () => {
    expect(analyzeBands([b('upright', 345, 15), b('r', 20, 345)]).gaps).toEqual([
      { from: 15, to: 20 },
    ]);
  });
  test('a gap through 0 is reported once, wrapping', () => {
    expect(analyzeBands([b('upright', 10, 180), b('r', 180, 350)]).gaps).toEqual([
      { from: 350, to: 10 },
    ]);
  });
  test('14.999 next to 15 is a real gap (no rounding)', () => {
    expect(analyzeBands([b('upright', 345, 14.999), b('r', 15, 345)]).gaps).toEqual([
      { from: 14.999, to: 15 },
    ]);
  });
  test('overlap names both bands', () => {
    expect(analyzeBands([b('upright', 345, 15), b('r', 10, 345)]).overlaps).toEqual([
      { from: 10, to: 15, keys: ['upright', 'r'] },
    ]);
  });
  test('empty bands cover nothing', () => {
    expect(bandSegments(b('x', 90, 90))).toEqual([]);
    expect(analyzeBands([b('x', 90, 90)]).gaps).toEqual([{ from: 0, to: 360 }]);
  });
});
