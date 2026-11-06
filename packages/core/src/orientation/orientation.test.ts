import { describe, expect, test } from 'vitest';
import type { OrientationModel } from '../packs/types.js';
import { analyzeBands } from './bands.js';
import {
  bandCenter,
  deriveCardOrientation,
  deriveOrientation,
  normalizeDegrees,
  orientationModelFor,
  snapRotation,
} from './orientation.js';

// SPEC §6.3 / §7.2 round deck.
const ROUND: OrientationModel = {
  type: 'banded',
  bands: [
    { key: 'upright', from: 345, to: 15 },
    { key: 'right_tilt', from: 15, to: 165, fallback: 'upright' },
    { key: 'reversed', from: 165, to: 195 },
    { key: 'left_tilt', from: 195, to: 345, fallback: 'reversed' },
  ],
};
const BINARY: OrientationModel = { type: 'binary' };
const key = (m: OrientationModel, d: number) => deriveOrientation(m, d).key;

describe('normalizeDegrees', () => {
  test.each([
    [0, 0],
    [360, 0],
    [720.5, 0.5],
    [-15, 345],
    [-360, 0],
    [359.999, 359.999],
    [-1e-15, 0], // rounds up to 360 in floating point
  ])('%d -> %d', (input, out) => {
    expect(normalizeDegrees(input)).toBe(out);
  });
  test('-0 becomes +0', () => {
    expect(Object.is(normalizeDegrees(-0), 0)).toBe(true);
  });
  test.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])('%d throws', (v) => {
    expect(() => normalizeDegrees(v)).toThrow(RangeError);
  });
});

describe('banded (from inclusive, to exclusive, wrap-around)', () => {
  test.each([
    [0, 'upright'],
    [359.9, 'upright'],
    [345, 'upright'],
    [14.999, 'upright'],
    [15, 'right_tilt'],
    [37, 'right_tilt'], // SPEC §7.2 placement example
    [164.999, 'right_tilt'],
    [165, 'reversed'],
    [195, 'left_tilt'],
    [344.999, 'left_tilt'],
    [360, 'upright'],
    [-15, 'upright'],
    [-180, 'reversed'],
  ])('%d -> %s', (d, k) => {
    expect(key(ROUND, d)).toBe(k);
  });
  test('[345, 15) contains 0, 359.9 and 345 but not 15', () => {
    for (const d of [0, 359.9, 345]) expect(key(ROUND, d)).toBe('upright');
    expect(key(ROUND, 15)).not.toBe('upright');
  });
  test('returns the band fallback', () => {
    expect(deriveOrientation(ROUND, 37)).toEqual({ key: 'right_tilt', fallback: 'upright' });
    expect(deriveOrientation(ROUND, 0)).toEqual({ key: 'upright' });
  });
  test('an uncovered angle throws instead of guessing', () => {
    const broken: OrientationModel = {
      type: 'banded',
      bands: [
        { key: 'upright', from: 0, to: 90 },
        { key: 'b', from: 180, to: 270 },
      ],
    };
    expect(() => key(broken, 100)).toThrow(RangeError);
  });
});

describe('binary snapping (SPEC §5.6 rule 4)', () => {
  test.each([
    [0, 'upright'],
    [44.9, 'upright'],
    [45, 'upright'],
    [89.9, 'upright'],
    [90, 'upright'], // exact tie resolves to upright (ADR-0004)
    [90.1, 'reversed'],
    [135, 'reversed'],
    [180, 'reversed'],
    [225, 'reversed'],
    [269.9, 'reversed'],
    [270, 'upright'],
    [315, 'upright'],
    [359.9, 'upright'],
  ])('%d -> %s', (d, k) => {
    expect(key(BINARY, d)).toBe(k);
  });
});

describe('none and continuous', () => {
  test('none is always upright', () => {
    for (const d of [0, 90, 180, 270.5]) expect(key({ type: 'none' }, d)).toBe('upright');
  });
  test.each([
    [0, 'deg:0'],
    [37.4, 'deg:37'],
    [37.5, 'deg:38'],
    [359.4, 'deg:359'],
    [359.5, 'deg:0'],
    [-0.4, 'deg:0'],
  ])('continuous %d -> %s', (d, k) => {
    expect(key({ type: 'continuous' }, d)).toBe(k);
  });
});

describe('per-card models', () => {
  const deck = { orientation_model: ROUND };
  test('the deck model applies by default', () => {
    expect(orientationModelFor(deck, {})).toBe(ROUND);
    expect(orientationModelFor(deck)).toBe(ROUND);
  });
  test('a per-card model overrides the deck', () => {
    expect(orientationModelFor(deck, { orientation_model: BINARY })).toBe(BINARY);
    expect(deriveCardOrientation(deck, { orientation_model: BINARY }, 100).key).toBe('reversed');
  });
  test('reversible: false forces upright, even over a per-card model', () => {
    const card = { reversible: false, orientation_model: BINARY };
    expect(orientationModelFor(deck, card).type).toBe('none');
    expect(deriveCardOrientation(deck, card, 180)).toEqual({ key: 'upright' });
  });
});

describe('bandCenter and snapRotation', () => {
  test.each([
    ['upright', 0],
    ['right_tilt', 90],
    ['reversed', 180],
    ['left_tilt', 270],
  ])('banded %s centre is %d and derives back', (k, c) => {
    expect(bandCenter(ROUND, k)).toBe(c);
    expect(key(ROUND, c)).toBe(k);
  });
  test('other models', () => {
    expect(bandCenter(BINARY, 'reversed')).toBe(180);
    expect(bandCenter(BINARY, 'upright')).toBe(0);
    expect(bandCenter({ type: 'none' }, 'upright')).toBe(0);
    expect(bandCenter({ type: 'continuous' }, 'deg:37')).toBe(37);
    expect(bandCenter({ type: 'continuous' }, 'deg:360')).toBeUndefined();
    expect(bandCenter(ROUND, 'sideways')).toBeUndefined();
  });
  test('snap', () => {
    expect(snapRotation(BINARY, 100)).toBe(180);
    expect(snapRotation(BINARY, 80)).toBe(0);
    expect(snapRotation({ type: 'none' }, 123)).toBe(0);
    expect(snapRotation(ROUND, 37.4)).toBe(37);
    expect(snapRotation(ROUND, 37.4, 5)).toBe(35);
    expect(snapRotation(ROUND, 358, 5)).toBe(0);
    expect(snapRotation({ type: 'continuous' }, -0.2)).toBe(0);
    expect(() => snapRotation(ROUND, 10, 0)).toThrow(RangeError);
  });
});

// Property-style, deterministic (P1: no randomness anywhere): every tiling built from these cut
// points maps each probed angle to exactly one band, and deriveOrientation agrees.
describe('any valid tiling covers every angle exactly once', () => {
  const CUTS = [0, 7.5, 15, 90.25, 180, 222.2, 345, 359.9];
  const tilings: OrientationModel[] = [];
  for (let mask = 3; mask < 1 << CUTS.length; mask++) {
    const cuts = CUTS.filter((_, i) => mask & (1 << i));
    if (cuts.length < 2 || cuts.length > 5) continue;
    for (let shift = 0; shift < cuts.length; shift++) {
      const rotated = [...cuts.slice(shift), ...cuts.slice(0, shift)];
      const bands = rotated.map((from, i) => ({
        key: i === 0 ? 'upright' : `b${i}`,
        from,
        to: rotated[(i + 1) % rotated.length] ?? 0,
      }));
      tilings.push({ type: 'banded', bands });
    }
  }
  const probes = [
    ...Array.from({ length: 720 }, (_, i) => i / 2),
    ...CUTS,
    ...CUTS.map((c) => c - 1e-9).filter((c) => c >= 0),
  ];
  test(`${tilings.length} tilings x ${probes.length} angles`, () => {
    expect(tilings.length).toBeGreaterThan(500);
    for (const model of tilings) {
      expect(analyzeBands(model.bands ?? [])).toEqual({ gaps: [], overlaps: [] });
      for (const d of probes) {
        const hits = (model.bands ?? []).filter((b) =>
          b.from < b.to ? d >= b.from && d < b.to : d >= b.from || d < b.to,
        );
        expect(hits.length).toBe(1);
        expect(key(model, d)).toBe(hits[0]?.key);
      }
    }
  });
});
