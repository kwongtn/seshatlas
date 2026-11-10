// The interpolation of ephemeris windows (M8.5 L0, ADR-0089). Smooth known curves, so the expected values are exact
// and nothing depends on an ephemeris here; the comparison with real Swiss numbers is `apps/server/src/learn/interpolate-budget.test.ts`.
import { describe, expect, it } from 'vitest';
import {
  type AngleSeries,
  findBreaks,
  HOUSE_CURVE_LIMIT,
  makeAngleSeries,
  sampleAngleSeries,
  unwrapAngles,
  wrap360,
} from './interpolate.js';

const grid = (n: number, step = 1, t0 = 0) => Array.from({ length: n }, (_, k) => t0 + k * step);
const series = (...args: Parameters<typeof makeAngleSeries>): AngleSeries => {
  const r = makeAngleSeries(...args);
  if (!r.ok) throw new Error(r.reason);
  return r.series;
};
const lonAt = (s: AngleSeries, x: number) => {
  const r = sampleAngleSeries(s, x);
  if (!r.ok) throw new Error(r.reason);
  return r;
};
const diff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe('wrap360 and unwrapAngles', () => {
  it('wrap360 maps into [0, 360)', () => {
    expect(wrap360(-0.5)).toBe(359.5);
    expect(wrap360(360)).toBe(0);
    expect(wrap360(725)).toBe(5);
    expect(wrap360(-1e-17)).toBe(0);
    expect(wrap360(0)).toBe(0);
  });
  it('unwrap makes a series continuous across 0/360 in both directions and keeps a plain one', () => {
    expect(unwrapAngles([350, 355, 0, 5, 10])).toEqual([350, 355, 360, 365, 370]);
    expect(unwrapAngles([10, 5, 0, 355, 350])).toEqual([10, 5, 0, -5, -10]);
    expect(unwrapAngles([10, 20, 30])).toEqual([10, 20, 30]);
    expect(unwrapAngles([])).toEqual([]);
  });
});

describe('Hermite series (bodies, with speeds)', () => {
  // lon = 100 + 7 t + 0.5 t^2 (deg, t in days): a cubic spline reproduces a quadratic exactly.
  const f = (t: number) => 100 + 7 * t + 0.5 * t * t;
  const df = (t: number) => 7 + t;
  const t = grid(6);
  const s = series({ t, lon: t.map(f), speed: t.map(df) });

  it('gives the node itself at every node instant, to the last bit, and the node speed', () => {
    for (const x of t) {
      const r = lonAt(s, x);
      expect(r.lon).toBe(wrap360(f(x)));
      expect(r.speed).toBe(df(x));
    }
  });
  it('reproduces a quadratic between nodes (value and speed)', () => {
    for (const x of [0.25, 1.5, 2.9, 4.999]) {
      const r = lonAt(s, x);
      expect(r.lon).toBeCloseTo(f(x), 9);
      expect(r.speed).toBeCloseTo(df(x), 9);
      expect(r.retrograde).toBe(false);
    }
  });
  it('is exact at a node whose raw longitude is wrapped (no 360 residue)', () => {
    const w = series({ t: [0, 1, 2], lon: [359.9, 0.1, 0.3], speed: [0.2, 0.2, 0.2] });
    expect(lonAt(w, 1).lon).toBe(0.1);
    expect(lonAt(w, 0).lon).toBe(359.9);
  });
  it('crosses 0/360 without a jump and wraps the answer', () => {
    // 359 -> 361 over one day at 2 deg/day: the middle is 0, not 180.
    const w = series({ t: [0, 1, 2], lon: [358, 360, 2], speed: [2, 2, 2] });
    expect(lonAt(w, 0.5).lon).toBeCloseTo(359, 9);
    expect(lonAt(w, 1.5).lon).toBeCloseTo(1, 9);
    const wrapped = series({ t: [0, 1, 2], lon: [358, 0, 2], speed: [2, 2, 2] });
    for (const x of [0.25, 0.75, 1.25, 1.75])
      expect(diff(lonAt(wrapped, x).lon, lonAt(w, x).lon)).toBeLessThan(1e-12);
    const backwards = series({ t: [0, 1, 2], lon: [2, 0, 358], speed: [-2, -2, -2] });
    expect(lonAt(backwards, 0.5).lon).toBeCloseTo(1, 9);
    expect(lonAt(backwards, 1.5).lon).toBeCloseTo(359, 9);
    expect(lonAt(backwards, 1.5).retrograde).toBe(true);
  });
  it('follows a station: the longitude stays smooth, the speed changes sign, the flag follows the speed', () => {
    // A turning point at t = 2.5: lon = 200 + (t - 2.5)^2, speed = 2 (t - 2.5), retrograde before it.
    const g = (x: number) => 200 + (x - 2.5) ** 2;
    const tt = grid(6);
    const st = series({ t: tt, lon: tt.map(g), speed: tt.map((x) => 2 * (x - 2.5)) });
    expect(lonAt(st, 1.2).speed).toBeLessThan(0);
    expect(lonAt(st, 1.2).retrograde).toBe(true);
    expect(lonAt(st, 2.4999).retrograde).toBe(true);
    expect(lonAt(st, 2.5001).retrograde).toBe(false);
    expect(lonAt(st, 3.7).retrograde).toBe(false);
    for (const x of [0.3, 1.7, 2.5, 3.3, 4.9]) expect(lonAt(st, x).lon).toBeCloseTo(g(x), 9);
  });
});

describe('Catmull-Rom series (no speeds)', () => {
  it('reproduces a quadratic exactly in the interior and at the ends (one-sided three-point slope)', () => {
    const f = (x: number) => 40 + 3 * x - 0.25 * x * x;
    const t = grid(8, 4); // 4 minute style grid
    const s = series({ t, lon: t.map(f) });
    expect(s.kind).toBe('catmull-rom');
    for (const x of [0.5, 2, 7.77, 13, 20.2, 27.9])
      expect(diff(lonAt(s, x).lon, f(x))).toBeLessThan(1e-9);
    for (const x of t) expect(lonAt(s, x).lon).toBe(wrap360(f(x)));
  });
  it('handles a non-uniform grid and an interior wrap', () => {
    const f = (x: number) => 355 + 0.8 * x; // crosses 360 at x = 6.25
    const t = [0, 2, 5, 6, 9, 12];
    const s = series({ t, lon: t.map(f) });
    for (const x of [1, 3.3, 5.5, 6.25, 7, 11])
      expect(diff(lonAt(s, x).lon, f(x))).toBeLessThan(1e-9);
  });
  it('a series of two nodes is a straight line', () => {
    const s = series({ t: [0, 10], lon: [10, 20] });
    expect(lonAt(s, 5).lon).toBeCloseTo(15, 12);
    expect(lonAt(s, 5).speed).toBeCloseTo(1, 12);
  });
});

describe('breaks', () => {
  const t = grid(7);
  const lon = [10, 20, 30, 40, 220, 230, 240]; // jumps 180 between node 3 and node 4
  const breaks = [false, false, false, false, true, false, false];
  const s = series({ t, lon, breaks });

  it('refuses a sample inside the broken segment and says where it is', () => {
    expect(sampleAngleSeries(s, 3.5)).toEqual({ ok: false, reason: 'break', from: 3, to: 4 });
  });
  it('answers exactly at the nodes on both sides of the break', () => {
    expect(lonAt(s, 3).lon).toBe(40);
    expect(lonAt(s, 4).lon).toBe(220);
  });
  it('interpolates each side from its own side only (a straight run stays straight to the edge)', () => {
    for (const x of [0.4, 1.5, 2.9, 3]) expect(lonAt(s, x).lon).toBeCloseTo(10 + 10 * x, 9);
    for (const x of [4, 4.1, 5.5, 6]) expect(lonAt(s, x).lon).toBeCloseTo(220 + 10 * (x - 4), 9);
  });
  it('a run of one node between two breaks answers at its own instant only', () => {
    const lone = series({ t: [0, 1, 2], lon: [10, 90, 170], breaks: [false, true, true] });
    expect(lonAt(lone, 1).lon).toBe(90);
    expect(sampleAngleSeries(lone, 0.5)).toMatchObject({ ok: false, reason: 'break' });
    expect(sampleAngleSeries(lone, 1.5)).toMatchObject({ ok: false, reason: 'break' });
  });
  it('a break on a Hermite series blocks the segment too', () => {
    const h = series({
      t: [0, 1, 2],
      lon: [10, 20, 30],
      speed: [10, 10, 10],
      breaks: [false, false, true],
    });
    expect(lonAt(h, 0.5).lon).toBeCloseTo(15, 12);
    expect(sampleAngleSeries(h, 1.5)).toMatchObject({ ok: false, reason: 'break', from: 1, to: 2 });
  });
  it('findBreaks flags a changed tag (house system used, data mode)', () => {
    const tag = ['placidus', 'placidus', 'porphyry', 'porphyry', 'porphyry', 'porphyry'];
    expect(findBreaks([1, 2, 3, 4, 5, 6], { tags: [tag] })).toEqual([
      false,
      false,
      true,
      false,
      false,
      false,
    ]);
    expect(findBreaks([1, 2, 3], {})).toEqual([false, false, false]);
    expect(findBreaks([], { tags: [] })).toEqual([]);
  });
  it('findBreaks flags a jump and the segments whose stencil it touches, not a smooth curve or a wrap', () => {
    const jump = [10, 11, 12, 13, 193, 194, 195, 196, 197, 198];
    const flags = findBreaks(jump, { maxCurve: HOUSE_CURVE_LIMIT });
    expect(flags[4]).toBe(true); // between 13 and 193
    expect(flags.filter(Boolean).length).toBeLessThanOrEqual(5);
    expect(flags[1] || flags[9]).toBe(false); // far from the jump
    // a steady run through 0/360 and a gentle curve are not breaks
    const wrapped = Array.from({ length: 12 }, (_, k) => (355 + 1.3 * k) % 360);
    expect(findBreaks(wrapped, { maxCurve: HOUSE_CURVE_LIMIT }).some(Boolean)).toBe(false);
    const curve = Array.from({ length: 12 }, (_, k) => 100 + 0.01 * k * k);
    expect(findBreaks(curve, { maxCurve: HOUSE_CURVE_LIMIT }).some(Boolean)).toBe(false);
    // a series too short for a third difference is left alone
    expect(findBreaks([1, 200, 5], { maxCurve: 1 })).toEqual([false, false, false]);
  });
  it('a series whose breaks come from findBreaks refuses exactly the flagged segments', () => {
    const t = grid(10);
    const lon = [10, 11, 12, 13, 193, 194, 195, 196, 197, 198];
    const breaks = findBreaks(lon, { maxCurve: HOUSE_CURVE_LIMIT });
    const s = series({ t, lon, breaks });
    expect(sampleAngleSeries(s, 3.5)).toMatchObject({ ok: false, reason: 'break' });
    expect(sampleAngleSeries(s, 8.5).ok).toBe(true);
    expect(sampleAngleSeries(s, 0.5).ok).toBe(true);
  });
});

describe('bad input', () => {
  const reason = (input: Parameters<typeof makeAngleSeries>[0]) => {
    const r = makeAngleSeries(input);
    return r.ok ? 'ok' : r.reason;
  };
  it('refuses what cannot be a window, with a typed reason and no throw', () => {
    expect(reason({ t: [0], lon: [1] })).toBe('too_few_nodes');
    expect(reason({ t: [], lon: [] })).toBe('too_few_nodes');
    expect(reason({ t: [0, 1], lon: [1] })).toBe('length_mismatch');
    expect(reason({ t: [0, 1], lon: [1, 2], speed: [1] })).toBe('length_mismatch');
    expect(reason({ t: [0, 1], lon: [1, 2], breaks: [false] })).toBe('length_mismatch');
    expect(reason({ t: [0, 1], lon: [1, Number.NaN] })).toBe('not_finite');
    expect(reason({ t: [0, Number.POSITIVE_INFINITY], lon: [1, 2] })).toBe('not_finite');
    expect(reason({ t: [0, 1], lon: [1, 2], speed: [1, Number.NaN] })).toBe('not_finite');
    expect(reason({ t: [0, 1, 1], lon: [1, 2, 3] })).toBe('not_increasing');
    expect(reason({ t: [2, 1], lon: [1, 2] })).toBe('not_increasing');
  });
  it('refuses a sample outside the window or at a non-finite instant', () => {
    const s = series({ t: [0, 1, 2], lon: [1, 2, 3] });
    expect(sampleAngleSeries(s, -0.001)).toEqual({ ok: false, reason: 'out_of_window' });
    expect(sampleAngleSeries(s, 2.001)).toEqual({ ok: false, reason: 'out_of_window' });
    expect(sampleAngleSeries(s, Number.NaN)).toEqual({ ok: false, reason: 'not_finite' });
    expect(sampleAngleSeries(s, Number.POSITIVE_INFINITY)).toEqual({
      ok: false,
      reason: 'not_finite',
    });
    expect(sampleAngleSeries(s, 2)).toMatchObject({ ok: true, lon: 3 }); // the last instant is inside
  });
  it('does not keep a reference to the caller arrays', () => {
    const t = [0, 1, 2];
    const lon = [1, 2, 3];
    const s = series({ t, lon });
    t[1] = 99;
    lon[1] = 99;
    expect(lonAt(s, 1).lon).toBe(2);
  });
});
