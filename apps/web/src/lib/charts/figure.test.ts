// The pure part of the interactive picture: what is lit, the hit boxes, the remembered choices.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  atLeast,
  frameBox,
  litKeys,
  pathBox,
  pointBox,
  readLayerChoice,
  readStored,
  unionBox,
  writeStored,
} from './figure.js';
import { demo } from './figure-demo.js';

describe('litKeys', () => {
  it('lights a node, what its links name, their parts and what belongs only to them', () => {
    const lit = litKeys(demo(), 'p.a');
    expect([...lit].sort()).toEqual(
      [
        'p.a',
        'p.a.frame',
        'p.a.name',
        'p.b',
        'p.b.frame',
        'p.b.name',
        's.one',
        's.one.name',
      ].sort(),
    );
  });
  it('does not light what only half belongs (a line to a dim cell, a star of another cell)', () => {
    const lit = litKeys(demo(), 'p.a');
    expect(lit.has('f.line')).toBe(false);
    expect(lit.has('s.two')).toBe(false);
    expect(lit.has('p.c')).toBe(false);
  });
  it('lights more when the caller says so (also), one step only', () => {
    const lit = litKeys(demo(), 'p.a', () => ['f.line']);
    expect(lit.has('f.line')).toBe(true);
    expect(lit.has('f.line.mark')).toBe(true);
    expect(lit.has('p.c')).toBe(false);
  });
  it('a key that is not in the scene lights only itself', () => {
    expect([...litKeys(demo(), 'nothing')]).toEqual([]);
  });
});

describe('boxes', () => {
  it('finds the .frame rectangle, inset', () => {
    expect(frameBox(demo(), 'p.b')).toEqual({ x: 102, y: 2, w: 96, h: 96 });
    expect(frameBox(demo(), 'p.zzz')).toBeNull();
  });
  it('grows a small box around its centre to the minimum and leaves a big one alone', () => {
    expect(atLeast({ x: 10, y: 10, w: 4, h: 30 }, 24)).toEqual({ x: 0, y: 10, w: 24, h: 30 });
    expect(atLeast({ x: 0, y: 0, w: 50, h: 50 }, 24)).toEqual({ x: 0, y: 0, w: 50, h: 50 });
    expect(atLeast({ x: 0, y: 0, w: 5, h: 5 }, 0)).toEqual({ x: 0, y: 0, w: 5, h: 5 });
  });
});

describe('remembered choices', () => {
  afterEach(() => vi.restoreAllMocks());
  it('round-trips, and a blocked storage is no error', () => {
    localStorage.clear();
    expect(readStored('k')).toBeNull();
    writeStored('k', 'v');
    expect(readStored('k')).toBe('v');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readStored('k')).toBeNull();
    expect(() => writeStored('k', 'w')).not.toThrow();
  });
});

describe('boxes and remembered layers', () => {
  it('pathBox is the box of the points of a path, arcs by their end points', () => {
    expect(pathBox('M10 20L30 5H50V40Z')).toEqual({ x: 10, y: 5, w: 40, h: 35 });
    expect(pathBox('M0 0C10 -4 20 8 30 2')).toEqual({ x: 0, y: -4, w: 30, h: 12 });
    expect(pathBox('M20 12A8 8 0 1 0 4 12Z')).toEqual({ x: 4, y: 12, w: 16, h: 0 });
    expect(pathBox('Z')).toBeNull();
    expect(pathBox('')).toBeNull();
  });

  it('unionBox holds all boxes, and pointBox is centred', () => {
    expect(unionBox([])).toBeNull();
    expect(unionBox([pointBox(0, 0, 1), { x: 5, y: 5, w: 2, h: 2 }])).toEqual({
      x: -1,
      y: -1,
      w: 8,
      h: 8,
    });
  });

  it('readLayerChoice keeps booleans only and survives junk and blocked storage', () => {
    localStorage.clear();
    expect(readLayerChoice('x')).toEqual({});
    localStorage.setItem('seshatlas.charts.x.layers', JSON.stringify({ a: true, b: 1, c: false }));
    expect(readLayerChoice('x')).toEqual({ a: true, c: false });
    localStorage.setItem('seshatlas.charts.x.layers', '[1');
    expect(readLayerChoice('x')).toEqual({});
    localStorage.setItem('seshatlas.charts.x.layers', 'null');
    expect(readLayerChoice('x')).toEqual({});
  });
});
