// `art.yaml`: path data only, re-serialised, with the per-pack budget.
import { describe, expect, it } from 'vitest';
import { parsePathData, pathDataProblem } from '../path-data.js';
import { checkedPath, parseDiagramArt, segmentCount } from './art.js';
import { ART_LIMITS } from './types.js';

const item = (paths: unknown[], over: Record<string, unknown> = {}) => ({
  box: [24, 24],
  paths,
  ...over,
});
const art = (items: Record<string, unknown>) => ({ schema: 'seshatlas/diagram-art/v1', items });
const ok = { d: 'M1 1L10 10Z', stroke: 'ink' };

describe('parseDiagramArt', () => {
  it('accepts an item and writes canonical path data (2 decimals, no -0)', () => {
    const r = parseDiagramArt(
      art({
        a: item([{ d: 'M 1.234 -0 l 2.005,3 z', fill: 'ink', stroke: 'muted', width: 1.5 }], {
          source: 'sha256:ab diagram-pack-from-svg/1',
        }),
      }),
    );
    expect(r.problems).toEqual([]);
    expect(r.art.a?.paths[0]).toEqual({
      d: 'M1.23 0l2.01 3z',
      fill: 'ink',
      stroke: 'muted',
      width: 1.5,
    });
    expect(pathDataProblem(r.art.a?.paths[0]?.d ?? '')).toBeNull();
    expect(r.art.a?.source).toContain('sha256');
    expect(r.bytes).toBeGreaterThan(0);
    expect(r.segments).toBe(3);
  });
  it('a path is in the closed grammar: no exponent, no unit, no unknown command, flags 0 or 1', () => {
    for (const d of [
      'M1 1L1e2 2',
      'M1 1L2px 2',
      'M1 1B2 2',
      'M1 1A1 1 0 2 0 5 5',
      'L1 1',
      '',
      'M1',
      'M1 1 L',
    ])
      expect(
        parseDiagramArt(art({ a: item([{ d, stroke: 'ink' }]) })).problems.length,
        d,
      ).toBeGreaterThan(0);
    expect(
      parseDiagramArt(art({ a: item([{ d: 'M0 0A5 5 0 1 1 10 0', stroke: 'ink' }]) })).problems,
    ).toEqual([]);
  });
  it('coordinates stay within -box to 2 x box', () => {
    expect(
      parseDiagramArt(art({ a: item([{ d: 'M-24 -24L48 48', stroke: 'ink' }]) })).problems,
    ).toEqual([]);
    expect(
      parseDiagramArt(art({ a: item([{ d: 'M-25 0L48 48', stroke: 'ink' }]) })).problems.join(),
    ).toMatch(/outside the box range/);
    expect(
      parseDiagramArt(art({ a: item([{ d: 'M0 0L49 48', stroke: 'ink' }]) })).problems.join(),
    ).toMatch(/outside the box range/);
    expect(
      parseDiagramArt(art({ a: item([{ d: 'M0 0L99999 1', stroke: 'ink' }]) })).problems.join(),
    ).toMatch(/outside the box range/);
  });
  it('refuses anything that is not path data: raster, href, image, transform, clip, style, fill-rule, an unknown top key', () => {
    for (const k of [
      'image',
      'href',
      'xlink:href',
      'src',
      'png',
      'transform',
      'clip',
      'clipPath',
      'style',
      'fill-rule',
      'opacity',
      'filter',
    ])
      expect(parseDiagramArt(art({ a: item([{ ...ok, [k]: 'x' }]) })).problems.join(), k).toMatch(
        /unknown key/,
      );
    expect(parseDiagramArt(art({ a: item([ok], { image: 'a.png' }) })).problems.join()).toMatch(
      /unknown key `image`/,
    );
    expect(parseDiagramArt({ ...art({ a: item([ok]) }), href: 'x' }).problems.join()).toMatch(
      /unknown top-level key/,
    );
    expect(parseDiagramArt({ schema: 'x', items: {} }).problems.join()).toMatch(/schema/);
    expect(parseDiagramArt([]).problems.join()).toMatch(/mapping/);
    expect(
      parseDiagramArt(
        JSON.parse('{"schema":"seshatlas/diagram-art/v1","items":{"__proto__":{}}}'),
      ).problems.join(),
    ).toMatch(/reserved/);
  });
  it('tones, widths, boxes, ids', () => {
    const p = (o: Record<string, unknown>) =>
      parseDiagramArt(art({ a: item([{ ...ok, ...o }]) })).problems.join();
    expect(p({ fill: 'red' })).toMatch(/not a tone/);
    expect(p({ stroke: '#000' })).toMatch(/not a tone/);
    expect(p({ width: 0 })).toMatch(/width/);
    expect(p({ width: 101 })).toMatch(/width/);
    expect(parseDiagramArt(art({ a: item([{ d: 'M0 0L5 5' }]) })).problems.join()).toMatch(
      /fill or a stroke/,
    );
    expect(parseDiagramArt(art({ a: { box: [0, 5], paths: [ok] } })).problems.join()).toMatch(
      /box/,
    );
    expect(parseDiagramArt(art({ a: { box: [1001, 5], paths: [ok] } })).problems.join()).toMatch(
      /box/,
    );
    expect(parseDiagramArt(art({ a: { box: [5], paths: [ok] } })).problems.join()).toMatch(/box/);
    expect(parseDiagramArt(art({ A: item([ok]) })).problems.join()).toMatch(/item id/);
    expect(parseDiagramArt(art({ a: item([]) })).problems.join()).toMatch(/at least one path/);
    expect(parseDiagramArt(art({ a: item([ok], { source: 'café' }) })).problems.join()).toMatch(
      /source/,
    );
  });
  it('the budget: 64 paths an item, 16 KiB an item, 128 items, 256 KiB and 8192 segments a pack', () => {
    expect(ART_LIMITS).toMatchObject({
      items: 128,
      pathsPerItem: 64,
      bytesPerItem: 16_384,
      bytesPerPack: 262_144,
      segmentsPerPack: 8192,
    });
    expect(
      parseDiagramArt(art({ a: item(Array.from({ length: 64 }, () => ok)) })).problems,
    ).toEqual([]);
    expect(
      parseDiagramArt(art({ a: item(Array.from({ length: 65 }, () => ok)) })).problems.join(),
    ).toMatch(/at most 64/);
    const many = (n: number) =>
      Object.fromEntries(Array.from({ length: n }, (_, i) => [`i${i}`, item([ok])]));
    expect(parseDiagramArt(art(many(128))).problems).toEqual([]);
    expect(parseDiagramArt(art(many(129))).problems.join()).toMatch(/at most 128/);
    const long = `M0 0${'L1 1'.repeat(600)}`; // 600 segments: over the 400 of one path
    expect(parseDiagramArt(art({ a: item([{ d: long, stroke: 'ink' }]) })).problems.join()).toMatch(
      /400 segments/,
    );
    const wide = `M0 0${'L10.55 10.55'.repeat(380)}`;
    expect(parseDiagramArt(art({ a: item([{ d: wide, stroke: 'ink' }]) })).problems.join()).toMatch(
      /4 KB/,
    );
    const mid = `M0 0${'L10 10'.repeat(390)}`; // about 2.3 KB
    expect(
      parseDiagramArt(
        art({ a: item(Array.from({ length: 8 }, () => ({ d: mid, stroke: 'ink' }))) }),
      ).problems.join(),
    ).toMatch(/at most 16384/);
    const items = Object.fromEntries(
      Array.from({ length: 128 }, (_, i) => [
        `i${i}`,
        item(Array.from({ length: 6 }, () => ({ d: mid, stroke: 'ink' }))),
      ]),
    );
    expect(parseDiagramArt(art(items)).problems.join()).toMatch(/at most 262144|at most 8192/);
  });
});

describe('checkedPath and segmentCount', () => {
  it('counts the segments the way parsePathData does', () => {
    const r = parsePathData('M0 0L1 1 2 2C1 1 2 2 3 3Z');
    expect('groups' in r && segmentCount(r.groups)).toBe(5);
    expect(checkedPath('M0 0L5 5', [10, 10])).toMatchObject({ d: 'M0 0L5 5', segments: 2 });
    expect(checkedPath(1, [10, 10])).toMatchObject({ problem: expect.stringContaining('string') });
  });
});
