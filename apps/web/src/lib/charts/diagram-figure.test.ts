// The figure of a diagram pack's picture (CP phase 3): the hit box of each mark, read from the node it names (a pack draws no `<key>.frame`
// rectangle), so that every mark the engine returns is focusable, and the arrow keys over those boxes. Pure.
import type { Scene, SceneNode } from '@seshatlas/core/chartviz';
import { diagramFilesFromText, evaluateDiagram, parseChartDiagram } from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import { diagramNavigate, markSpecs, nodeBox } from './diagram-figure.js';
import { EXAMPLE_NAMES, exampleText } from './diagram-test-fixtures.js';

const base = { key: 'k', tone: 'ink' as const };

describe('nodeBox', () => {
  it('reads a rectangle, a circle, a line and a path', () => {
    expect(nodeBox({ ...base, type: 'rect', x: 10, y: 20, w: 30, h: 8 })).toEqual({
      x: 10,
      y: 20,
      w: 30,
      h: 8,
    });
    expect(nodeBox({ ...base, type: 'circle', cx: 50, cy: 60, r: 4 })).toEqual({
      x: 46,
      y: 56,
      w: 8,
      h: 8,
    });
    expect(nodeBox({ ...base, type: 'line', x1: 30, y1: 5, x2: 10, y2: 25 })).toEqual({
      x: 10,
      y: 5,
      w: 20,
      h: 20,
    });
    expect(nodeBox({ ...base, type: 'path', d: 'M10 20L40 20L40 50Z' })).toEqual({
      x: 10,
      y: 20,
      w: 30,
      h: 30,
    });
  });

  it('puts a text where its anchor says: to the right of x for start, centred for middle, to the left for end', () => {
    const text = (anchor: 'start' | 'middle' | 'end') =>
      nodeBox({
        ...base,
        type: 'text',
        x: 100,
        y: 50,
        text: 'abcde',
        size: 10,
        anchor,
        script: 'latin',
      });
    // Five Latin letters at 0.6 of the size: 30 units wide, from the baseline up one size.
    expect(text('start')).toEqual({ x: 100, y: 40, w: 30, h: 12 });
    expect(text('middle')).toEqual({ x: 85, y: 40, w: 30, h: 12 });
    expect(text('end')).toEqual({ x: 70, y: 40, w: 30, h: 12 });
    // A CJK character is one whole size wide.
    expect(
      nodeBox({
        ...base,
        type: 'text',
        x: 0,
        y: 20,
        text: '南',
        size: 10,
        anchor: 'start',
        script: 'cjk',
      })?.w,
    ).toBe(10);
  });

  it('is the union of the children for a group, and null for nothing that holds a point', () => {
    const g: SceneNode = {
      ...base,
      type: 'g',
      children: [
        { ...base, key: 'a', type: 'rect', x: 0, y: 0, w: 10, h: 10 },
        { ...base, key: 'b', type: 'circle', cx: 30, cy: 30, r: 5 },
      ],
    };
    expect(nodeBox(g)).toEqual({ x: 0, y: 0, w: 35, h: 35 });
    expect(nodeBox({ ...base, type: 'g', children: [] })).toBeNull();
  });
});

describe('every mark of the three example packs is focusable', () => {
  it.each(EXAMPLE_NAMES)(
    '%s: a spec with a box for each mark the engine returns, in its order',
    (name) => {
      const parsed = parseChartDiagram(diagramFilesFromText(exampleText(name)).files);
      const pack = parsed.pack as NonNullable<typeof parsed.pack>;
      expect(parsed.problems).toEqual([]);
      for (const [file, payload] of Object.entries(pack.samples)) {
        const r = evaluateDiagram(pack, payload, { language: 'en' });
        const specs = markSpecs(r.scene, r.marks);
        expect(
          specs.map((m) => m.key),
          `${name} ${file}`,
        ).toEqual(r.marks.map((m) => m.key));
        for (const m of specs) {
          expect(m.box?.w, m.key).toBeGreaterThanOrEqual(0);
          expect(Number.isFinite(m.box?.x)).toBe(true);
        }
      }
    },
  );

  it('leaves out a mark whose node is not in the scene (a pack cannot name one, but a focusable mark must have a box)', () => {
    const scene = {
      layers: [{ name: 'grid', nodes: [{ ...base, type: 'rect', x: 0, y: 0, w: 5, h: 5 }] }],
    } as unknown as Scene;
    expect(
      markSpecs(scene, [
        { key: 'k', label: 'a' },
        { key: 'zz', label: 'b' },
      ]).map((m) => m.key),
    ).toEqual(['k']);
  });
});

describe('diagramNavigate', () => {
  const at = (key: string, x: number, y: number) => ({
    key,
    label: key,
    box: { x, y, w: 10, h: 10 },
  });
  //  a b c
  //  d . f
  const specs = [at('a', 0, 0), at('b', 20, 0), at('c', 40, 0), at('d', 0, 20), at('f', 40, 20)];
  const go = diagramNavigate(specs);

  it('goes to the nearest mark in the direction of the key', () => {
    expect(go('a', 'Right')).toBe('b');
    expect(go('b', 'Right')).toBe('c');
    expect(go('c', 'Left')).toBe('b');
    expect(go('a', 'Down')).toBe('d');
    expect(go('f', 'Up')).toBe('c');
    expect(go('d', 'Right')).toBe('f');
  });

  it('stays at an edge, and on a mark it does not know', () => {
    expect(go('a', 'Left')).toBe('a');
    expect(go('a', 'Up')).toBe('a');
    expect(go('f', 'Down')).toBe('f');
    expect(go('nope', 'Right')).toBe('nope');
  });

  it('goes to the first and the last in drawing order on Home and End', () => {
    expect(go('c', 'Home')).toBe('a');
    expect(go('a', 'End')).toBe('f');
  });
});
