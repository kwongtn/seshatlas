import { describe, expect, it } from 'vitest';
import {
  aspectKind,
  layoutBodies,
  norm360,
  polar,
  radialLabel,
  sectorPath,
  shortName,
  wheelAngle,
} from './wheel.js';

/** Smallest distance between two angles on the circle. */
const apart = (a: number, b: number) => Math.min(norm360(a - b), norm360(b - a));
const minDistance = (xs: number[]) =>
  Math.min(...xs.flatMap((a, i) => xs.slice(i + 1).map((b) => apart(a, b))));

describe('layoutBodies', () => {
  it('leaves a single body, and bodies far enough apart, where they are', () => {
    expect(layoutBodies([123.45], 7)).toEqual([123.45]);
    expect(layoutBodies([10, 100.37, 250], 7)).toEqual([10, 100.37, 250]);
    expect(layoutBodies([], 7)).toEqual([]);
  });

  it('spreads a stellium of four within 3 degrees evenly around its mean', () => {
    const lons = [101, 100, 103, 102];
    const out = layoutBodies(lons, 7);
    expect(minDistance(out)).toBeGreaterThanOrEqual(7 - 1e-9);
    // Same order as the input, same order along the circle as the true longitudes.
    expect([...out.keys()].sort((a, b) => (out[a] as number) - (out[b] as number))).toEqual([
      1, 0, 3, 2,
    ]);
    expect(out.reduce((s, x) => s + x, 0) / 4).toBeCloseTo(101.5, 9);
    expect((out[2] as number) - (out[1] as number)).toBeCloseTo(21, 9);
  });

  it('keeps 359 and 1 apart across 0', () => {
    const out = layoutBodies([359, 1], 6);
    expect(minDistance(out)).toBeGreaterThanOrEqual(6 - 1e-9);
    expect(out[0]).toBeCloseTo(357, 9);
    expect(out[1]).toBeCloseTo(3, 9);
  });

  it('merges a cluster that grows into its neighbour, also across 0', () => {
    const lons = [352, 356, 358, 2, 6, 9, 200];
    const out = layoutBodies(lons, 7);
    expect(minDistance(out)).toBeGreaterThanOrEqual(7 - 1e-9);
    expect(out[6]).toBe(200);
  });

  it('shares the circle evenly when there is no room for the gap', () => {
    const out = layoutBodies([0, 1, 2, 3], 100);
    expect(minDistance(out)).toBeCloseTo(90, 9);
  });

  it('handles equal longitudes', () => {
    const out = layoutBodies([50, 50, 50], 5);
    expect(minDistance(out)).toBeGreaterThanOrEqual(5 - 1e-9);
    expect(out.reduce((s, x) => s + x, 0) / 3).toBeCloseTo(50, 9);
  });
});

describe('geometry', () => {
  it('puts the first cusp at 9 o’clock and counts longitude counter-clockwise', () => {
    expect(wheelAngle(77, 77)).toBe(180);
    expect(wheelAngle(107, 77)).toBe(210);
    expect(wheelAngle(70, 77)).toBe(173);
    expect(polar(180, 100)).toEqual({ x: 100, y: 200 });
    expect(polar(270, 100)).toEqual({ x: 200, y: 300 }); // 30 degrees on from 9 o'clock is below it
    const below = polar(wheelAngle(107, 77), 100);
    expect(below.y).toBeGreaterThan(200);
  });

  it('draws a sector between two radii and closes it', () => {
    expect(sectorPath(0, 30, 100, 50)).toMatch(
      /^M\S+ \S+ A100 100 0 0 0 .* L.* A50 50 0 0 1 .* Z$/,
    );
  });

  it('turns radial text upright on both halves', () => {
    expect(radialLabel(0)).toEqual({ rotate: 0, anchor: 'end' });
    expect(radialLabel(180)).toEqual({ rotate: 0, anchor: 'start' });
    expect(radialLabel(90)).toEqual({ rotate: -90, anchor: 'end' });
    expect(radialLabel(135).rotate).toBe(45);
  });
});

describe('names and aspect styles', () => {
  it('shortens names', () => {
    expect(shortName('Sun')).toBe('Sun');
    expect(shortName('Moon')).toBe('Moon');
    expect(shortName('Mercury')).toBe('Mer');
    expect(shortName('North Node')).toBe('NN');
    expect(shortName('太阳')).toBe('太阳');
    expect(shortName('北交点')).toBe('北交点');
  });

  it('draws the five major aspects in their own style and everything else as minor', () => {
    expect(['conjunction', 'sextile', 'square', 'trine', 'opposition'].map(aspectKind)).toEqual([
      'conjunction',
      'sextile',
      'square',
      'trine',
      'opposition',
    ]);
    expect(aspectKind('quincunx')).toBe('minor');
    expect(aspectKind('semi-sextile')).toBe('minor');
  });
});
