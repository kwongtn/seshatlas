// What a diagram pack's picture needs to be a figure (CP phase 3): the hit box of each mark and the arrow-key model. A pack gives
// marks as keys and the text of their table rows, with no `<key>.frame` rectangle like the built-in pictures draw, so the box is read
// from the node the mark names. Pure: a scene goes in, boxes come out. A mark with no box is not focusable (SceneFigure drops it), so
// `markSpecs` never returns one without.
import { type Scene, type SceneNode, walkNodes } from '@seshatlas/core/chartviz';
import { type Box, type Direction, type MarkSpec, pathBox, pointBox, unionBox } from './figure.js';

const CJK = /[⺀-鿿豈-﫿＀-￯　-〿]/;

/** A text's width in scene units, from its size: about 0.6 of it for a Latin letter and a whole size for a CJK one (no font is measured). */
const textWidth = (text: string, size: number): number =>
  [...text].reduce((w, c) => w + (CJK.test(c) ? size : 0.6 * size), 0);

/** The box of a node in scene units (a group: all its children), or null for a node that holds no point. */
export function nodeBox(n: SceneNode): Box | null {
  switch (n.type) {
    case 'rect':
      return { x: n.x, y: n.y, w: n.w, h: n.h };
    case 'circle':
      return pointBox(n.cx, n.cy, n.r);
    case 'line':
      return {
        x: Math.min(n.x1, n.x2),
        y: Math.min(n.y1, n.y2),
        w: Math.abs(n.x2 - n.x1),
        h: Math.abs(n.y2 - n.y1),
      };
    case 'path':
      return pathBox(n.d);
    case 'text': {
      const w = textWidth(n.text, n.size);
      const x = n.anchor === 'middle' ? n.x - w / 2 : n.anchor === 'end' ? n.x - w : n.x;
      const y = n.y + (n.dy ?? 0) - n.size;
      return { x, y, w, h: n.size * 1.2 };
    }
    case 'g':
      return unionBox(n.children.flatMap((c) => nodeBox(c) ?? []));
  }
}

/** One focusable mark per mark the engine returned, each with the box (and the line shape) of its node; a mark whose node holds no point is left out. */
export function markSpecs(
  scene: Scene,
  marks: readonly { key: string; label: string }[],
): MarkSpec[] {
  const nodes = new Map<string, SceneNode>();
  for (const n of walkNodes(scene.layers)) nodes.set(n.key, n);
  return marks.flatMap((m): MarkSpec[] => {
    const node = nodes.get(m.key);
    const box = node ? nodeBox(node) : null;
    if (!node || !box) return [];
    return [
      {
        key: m.key,
        label: m.label,
        box,
        ...(node.type === 'line'
          ? { shape: { kind: 'line' as const, x1: node.x1, y1: node.y1, x2: node.x2, y2: node.y2 } }
          : {}),
      },
    ];
  });
}

/**
 * Where an arrow key leads: the nearest mark in that direction (along the key's axis, a little weight on the other), Home and End the
 * first and last in drawing order. At the edge it stays where it is.
 */
export const diagramNavigate =
  (specs: readonly MarkSpec[]) =>
  (active: string, d: Direction): string => {
    const here = specs.find((m) => m.key === active);
    const first = specs[0];
    const last = specs[specs.length - 1];
    if (!here || !first || !last) return active;
    if (d === 'Home') return first.key;
    if (d === 'End') return last.key;
    const c = (m: MarkSpec) => {
      const b = m.box as Box;
      return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    };
    const from = c(here);
    const horizontal = d === 'Left' || d === 'Right';
    const sign = d === 'Left' || d === 'Up' ? -1 : 1;
    let best = active;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const m of specs) {
      if (m.key === active) continue;
      const p = c(m);
      const along = sign * (horizontal ? p.x - from.x : p.y - from.y);
      if (along <= 0.5) continue;
      const across = Math.abs(horizontal ? p.y - from.y : p.x - from.x);
      const score = along + 2 * across;
      if (score < bestScore) {
        best = m.key;
        bestScore = score;
      }
    }
    return best;
  };
