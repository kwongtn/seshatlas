// The 四化 arrows (M8.5 L6a): the fixed order 禄 权 科 忌, numbers 1 to 4, geometry on the M7 grid, nothing drawn for a star the chart lacks,
// 自化 as a ring, and the draw-on schedule (one after the other; whole and static under reduced motion).
import { ZIWEI_CELL_H, ZIWEI_CELL_W, ZIWEI_PALACE_CELL } from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import {
  ARROW_MS,
  ARROW_STYLE,
  ARROW_TOTAL_MS,
  arrowProgress,
  arrowShapes,
  palaceCentre,
} from './arrows.js';
import type { Landing } from './payload.js';

const landing = (kind: Landing['kind'], palace: number | null, self = false): Landing => ({
  kind,
  star: kind,
  name: kind,
  palace,
  self,
});
const L = (...ps: (number | null)[]): Landing[] =>
  (['lu', 'quan', 'ke', 'ji'] as const).map((k, i) => landing(k, ps[i] ?? null, ps[i] === 0));

describe('geometry', () => {
  it('the centre of every palace is the centre of its cell in the M7 grid', () => {
    for (let i = 0; i < 12; i++) {
      const [row, col] = ZIWEI_PALACE_CELL[i] as readonly [number, number];
      expect(palaceCentre(i)).toEqual({
        x: (col - 1) * ZIWEI_CELL_W + ZIWEI_CELL_W / 2,
        y: (row - 1) * ZIWEI_CELL_H + ZIWEI_CELL_H / 2,
      });
    }
  });

  it('four arrows from one palace: numbered 1 to 4 in the order 禄 权 科 忌, each with a head and a badge on its own line', () => {
    const shapes = arrowShapes(3, L(5, 8, 1, 10));
    expect(shapes.map((s) => [s.n, s.kind])).toEqual([
      [1, 'lu'],
      [2, 'quan'],
      [3, 'ke'],
      [4, 'ji'],
    ]);
    for (const s of shapes) {
      expect(s.self).toBe(false);
      expect(s.line).toBeDefined();
      expect(s.head?.split(' ')).toHaveLength(3);
      expect(s.origin).toBe(3);
    }
    expect(shapes.map((s) => s.to)).toEqual([5, 8, 1, 10]);
    // The badges do not sit on top of one another.
    const spots = new Set(shapes.map((s) => `${s.badge.x},${s.badge.y}`));
    expect(spots.size).toBe(4);
    // The line starts in the middle of the layer's 命宫 palace.
    const from = palaceCentre(3);
    for (const s of shapes) expect([s.line?.x1, s.line?.y1]).toEqual([from.x, from.y]);
  });

  it('colour is never the only cue: weight and dash differ by kind, and the number and the label say it in text', () => {
    const shapes = arrowShapes(0, L(4, 5, 6, 7));
    const looks = shapes.map((s) => JSON.stringify([s.width, s.dash ?? null]));
    expect(new Set(looks).size).toBe(4);
    expect(ARROW_STYLE.ji.width).toBeGreaterThan(ARROW_STYLE.lu.width);
  });

  it('four arrows to the same palace end at four different points', () => {
    const ends = arrowShapes(0, L(6, 6, 6, 6)).map((s) => `${s.line?.x2},${s.line?.y2}`);
    expect(new Set(ends).size).toBe(4);
  });

  it('a star the chart lacks has no arrow (the table says so); a star in the layer’s own palace is a ring', () => {
    const shapes = arrowShapes(2, [
      landing('lu', 2, true),
      landing('quan', null),
      landing('ke', 9),
      landing('ji', 2, true),
    ]);
    expect(shapes.map((s) => s.n)).toEqual([1, 3, 4]);
    expect(shapes.filter((s) => s.self).map((s) => s.n)).toEqual([1, 4]);
    for (const s of shapes.filter((x) => x.self)) {
      expect(s.ring).toBeDefined();
      expect(s.line).toBeUndefined();
    }
    // Two rings of the same palace are different sizes.
    expect(new Set(shapes.filter((s) => s.self).map((s) => s.ring?.r)).size).toBe(2);
  });
});

describe('the draw-on', () => {
  it('goes one after the other: arrow 1 first, each in a quarter of a second', () => {
    expect(arrowProgress(0, false)).toEqual([0, 0, 0, 0]);
    expect(arrowProgress(ARROW_MS / 2, false)).toEqual([0.5, 0, 0, 0]);
    expect(arrowProgress(ARROW_MS, false)).toEqual([1, 0, 0, 0]);
    expect(arrowProgress(ARROW_MS * 2.5, false)).toEqual([1, 1, 0.5, 0]);
    expect(arrowProgress(ARROW_TOTAL_MS, false)).toEqual([1, 1, 1, 1]);
    expect(arrowProgress(ARROW_TOTAL_MS * 10, false)).toEqual([1, 1, 1, 1]);
    expect(ARROW_TOTAL_MS).toBe(1000);
  });
  it('under reduced motion all four are whole at once, whatever the time', () => {
    expect(arrowProgress(0, true)).toEqual([1, 1, 1, 1]);
    expect(arrowProgress(123, true)).toEqual([1, 1, 1, 1]);
  });
  it('never goes backwards and never leaves 0 to 1', () => {
    let last = [0, 0, 0, 0];
    for (let t = -50; t <= 1200; t += 7) {
      const p = arrowProgress(t, false);
      p.forEach((v, i) => {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
        if (t > -50) expect(v).toBeGreaterThanOrEqual(last[i] as number);
      });
      last = p;
    }
  });
});
