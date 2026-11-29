// The bar-and-dot numerals 0 to 19 as scene geometry (MM.D slice D-1): every value, drawn from nothing but rects, circles and one shell
// path. Pure scene tests; a numeral is a fact of the Maya system (bar 5, dot 1, shell 0), no published value is involved.
import { describe, expect, it } from 'vitest';
import { MAYA_NUMERAL, mayaNumeral, mayaNumeralHeight, mayaNumeralParts } from './maya-numerals.js';
import { pathDataProblem } from './path-data.js';
import { makeScene, type SceneNode } from './scene.js';
import { sceneToSvg } from './svg.js';
import { expectClosedSvg } from './test-svg.js';

const VALUES = Array.from({ length: 20 }, (_, v) => v);
const kids = (v: number) => {
  const g = mayaNumeral('n', v, 100, 100);
  if (!g) throw new Error(`no numeral for ${v}`);
  return g.children;
};
const rects = (v: number) => kids(v).filter((n) => n.type === 'rect');
const circles = (v: number) => kids(v).filter((n) => n.type === 'circle');
const paths = (v: number) => kids(v).filter((n) => n.type === 'path');

describe('the numerals 0 to 19', () => {
  it.each(VALUES)(
    '%i is drawn with the bars and dots that add up to it (bar 5, dot 1, shell 0)',
    (v) => {
      const sum = rects(v).length * 5 + circles(v).length;
      expect(sum).toBe(v);
      if (v === 0) {
        expect(paths(0).map((p) => p.key)).toEqual(['n.shell', 'n.shell.fold']);
        expect(rects(0)).toHaveLength(0);
        expect(circles(0)).toHaveLength(0);
      } else {
        expect(paths(v)).toHaveLength(0);
        expect(rects(v)).toHaveLength(Math.floor(v / 5));
        expect(circles(v)).toHaveLength(v % 5);
      }
    },
  );

  it.each(VALUES)(
    '%i stays in the box, centred, with the dots above the bars and no overlap',
    (v) => {
      const h = mayaNumeralHeight(v) as number;
      expect(h).toBeLessThanOrEqual(MAYA_NUMERAL.maxH);
      const ys: [number, number][] = [];
      for (const r of rects(v) as Extract<SceneNode, { type: 'rect' }>[]) {
        expect(r.w).toBe(MAYA_NUMERAL.barW);
        expect(r.x + r.w / 2).toBeCloseTo(100, 5);
        ys.push([r.y, r.y + r.h]);
      }
      for (const c of circles(v) as Extract<SceneNode, { type: 'circle' }>[]) {
        expect(c.r).toBe(MAYA_NUMERAL.dotR);
        ys.push([c.cy - c.r, c.cy + c.r]);
      }
      if (v > 0) {
        const top = Math.min(...ys.map((y) => y[0]));
        const bottom = Math.max(...ys.map((y) => y[1]));
        expect(top).toBeCloseTo(100 - h / 2, 1);
        expect(bottom).toBeCloseTo(100 + h / 2, 1);
        // The bars are stacked with the gap between them (dots share one row, so only bars are compared).
        const bars = (rects(v) as { y: number; h: number }[])
          .map((r) => [r.y, r.y + r.h])
          .sort((p, q) => (p[0] as number) - (q[0] as number));
        for (let i = 1; i < bars.length; i++)
          expect((bars[i]?.[0] as number) - (bars[i - 1]?.[1] as number)).toBeCloseTo(
            MAYA_NUMERAL.barGap,
            1,
          );
        // The dots are above every bar.
        const dotBottom = Math.max(
          0,
          ...(circles(v) as { cy: number; r: number }[]).map((c) => c.cy + c.r),
        );
        const barTop = Math.min(1e9, ...(rects(v) as { y: number }[]).map((r) => r.y));
        if (circles(v).length && rects(v).length) expect(dotBottom).toBeLessThanOrEqual(barTop);
        // The dots are centred on the numeral.
        const xs = (circles(v) as { cx: number }[]).map((c) => c.cx);
        if (xs.length) expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(100, 1);
      }
    },
  );

  it.each(VALUES)(
    '%i has unique keys, only the closed node types, a label and the value as data',
    (v) => {
      const g = mayaNumeral('n', v, 100, 100, { term: 'meso:bar-dot-numeral' });
      expect(g?.label).toBe(String(v));
      expect(g?.data).toEqual({ value: v });
      expect(g?.role).toBe('number');
      expect(g?.term).toBe('meso:bar-dot-numeral');
      const keys = (g?.children ?? []).map((c) => c.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const c of g?.children ?? []) {
        expect(['rect', 'circle', 'path']).toContain(c.type);
        if (c.type === 'path') expect(pathDataProblem(c.d)).toBeNull();
      }
    },
  );

  it('refuses everything that is not a whole number from 0 to 19: never rounded, clamped or guessed', () => {
    for (const bad of [-1, 20, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 144000]) {
      expect(mayaNumeral('n', bad, 0, 0), String(bad)).toBeNull();
      expect(mayaNumeralParts(bad), String(bad)).toBeNull();
      expect(mayaNumeralHeight(bad), String(bad)).toBeNull();
    }
  });

  it('draws the same bytes twice, in a scene, in every theme, inside the closed vocabulary', () => {
    const scene = () =>
      makeScene({
        width: 800,
        height: 100,
        title: 'Numerals',
        desc: 'The numerals 0 to 19.',
        density: 'labelled',
        layers: [
          {
            name: 'cycles',
            nodes: VALUES.map((v) => mayaNumeral(`n.${v}`, v, 24 + v * 40, 50) as SceneNode),
          },
        ],
      });
    for (const theme of ['light', 'dark', 'print'] as const) {
      const svg = sceneToSvg(scene(), { mode: 'file', theme });
      expect(sceneToSvg(scene(), { mode: 'file', theme })).toBe(svg);
      expectClosedSvg(svg, '0 0 800 100', theme);
    }
  });
});
