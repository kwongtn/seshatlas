import { describe, expect, it } from 'vitest';
import { intIn, mulberry32 } from '../testing/prng.js';
import { type Interval, IntervalSet } from '../types.js';
import {
  complement,
  contains,
  intersect,
  measure,
  normalize,
  subtract,
  union,
  widen,
} from './algebra.js';

const U: Interval = { start: 0, end: 400 };

/** A random, unordered, possibly overlapping list of intervals inside [0, 400). */
function randomRaw(next: () => number): Interval[] {
  const n = intIn(next, 0, 8);
  const xs: Interval[] = [];
  for (let i = 0; i < n; i++) {
    const start = intIn(next, 0, 390);
    xs.push({ start, end: start + intIn(next, 1, 60) });
  }
  return xs;
}

const inRaw = (xs: readonly Interval[], t: number) => xs.some((x) => t >= x.start && t < x.end);
const points = (a: IntervalSet) => {
  const out: number[] = [];
  for (let t = -80; t < 500; t++) if (contains(a, t)) out.push(t);
  return out;
};

describe('interval algebra, 300 seeded cases against a point-by-point model', () => {
  const next = mulberry32(0x1d4a);
  for (let c = 0; c < 300; c++) {
    const ra = randomRaw(next);
    const rb = randomRaw(next);
    const a = normalize(ra);
    const b = normalize(rb);
    it(`case ${c}`, () => {
      // every result is in normal form
      for (const s of [
        a,
        b,
        union(a, b),
        intersect(a, b),
        subtract(a, b),
        complement(a, U),
        widen(a, 7),
      ]) {
        expect(IntervalSet.safeParse(s).success).toBe(true);
      }
      // the model: a point is in the set exactly when the raw intervals say so
      for (let t = -80; t < 500; t++) {
        const ia = inRaw(ra, t);
        const ib = inRaw(rb, t);
        expect(contains(a, t)).toBe(ia);
        expect(contains(union(a, b), t)).toBe(ia || ib);
        expect(contains(intersect(a, b), t)).toBe(ia && ib);
        expect(contains(subtract(a, b), t)).toBe(ia && !ib);
        expect(contains(complement(a, U), t)).toBe(t >= U.start && t < U.end && !ia);
        expect(contains(widen(a, 5), t)).toBe(ra.some((x) => t >= x.start - 5 && t < x.end + 5));
      }
      // laws
      expect(normalize(a)).toEqual(a);
      expect(union(a, a)).toEqual(a);
      expect(intersect(a, a)).toEqual(a);
      expect(union(a, b)).toEqual(union(b, a));
      expect(intersect(a, b)).toEqual(intersect(b, a));
      expect(subtract(a, a)).toEqual([]);
      expect(measure(union(a, b))).toBe(measure(a) + measure(b) - measure(intersect(a, b)));
      expect(measure(a)).toBe(points(a).length);
      // De Morgan inside the universe
      const lhs = complement(union(a, b), U);
      const rhs = intersect(complement(a, U), complement(b, U));
      expect(lhs).toEqual(rhs);
      expect(complement(intersect(a, b), U)).toEqual(union(complement(a, U), complement(b, U)));
      expect(union(intersect(a, [U]), complement(a, U))).toEqual([U]);
    });
  }
});

describe('interval algebra, fixed cases', () => {
  it('normalize sorts, merges overlapping and touching intervals and drops empty ones', () => {
    expect(
      normalize([
        { start: 10, end: 20 },
        { start: 0, end: 5 },
        { start: 5, end: 8 },
        { start: 30, end: 30 },
        { start: 15, end: 25 },
        { start: 40, end: 35 },
      ]),
    ).toEqual([
      { start: 0, end: 8 },
      { start: 10, end: 25 },
    ]);
  });

  it('half-open: touching sets do not intersect, and contains excludes the end', () => {
    expect(intersect([{ start: 0, end: 10 }], [{ start: 10, end: 20 }])).toEqual([]);
    expect(contains([{ start: 0, end: 10 }], 0)).toBe(true);
    expect(contains([{ start: 0, end: 10 }], 10)).toBe(false);
    expect(contains([], 5)).toBe(false);
  });

  it('subtract keeps the pieces on both sides of a hole and handles a b interval spanning two a intervals', () => {
    expect(subtract([{ start: 0, end: 100 }], [{ start: 40, end: 60 }])).toEqual([
      { start: 0, end: 40 },
      { start: 60, end: 100 },
    ]);
    expect(
      subtract(
        [
          { start: 0, end: 10 },
          { start: 20, end: 30 },
        ],
        [{ start: 5, end: 25 }],
      ),
    ).toEqual([
      { start: 0, end: 5 },
      { start: 25, end: 30 },
    ]);
  });

  it('complement of the empty set is the universe, and an empty universe gives nothing', () => {
    expect(complement([], U)).toEqual([U]);
    expect(complement([], { start: 5, end: 5 })).toEqual([]);
  });

  it('widen merges intervals that grow into each other, rounds up fractions and refuses a negative width', () => {
    expect(
      widen(
        [
          { start: 0, end: 10 },
          { start: 14, end: 20 },
        ],
        2,
      ),
    ).toEqual([{ start: -2, end: 22 }]);
    expect(widen([{ start: 0, end: 10 }], 0.2)).toEqual([{ start: -1, end: 11 }]);
    expect(() => widen([], -1)).toThrow(RangeError);
    expect(() => widen([], Number.NaN)).toThrow(RangeError);
  });
});
