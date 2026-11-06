// What only the Western wheel knows about its marks (ADR-0069): which scene nodes can be pinned, the text of each one (the
// row of its table), where each one is hit, the order the arrow keys walk, and which line goes with which grid cell. Pure
// functions over a core scene and the payload, so the keyboard model is tested without a DOM; SceneFigure does the rest.
import type {
  BodyPosition,
  HouseCusp,
  WesternAspect,
  WesternPayload,
  ZodiacSign,
} from '@seshatlas/core';
import { type Scene, type SceneNode, walkNodes } from '@seshatlas/core/chartviz';
import { type Box, type Direction, type MarkSpec, pathBox, pointBox, unionBox } from './figure.js';

/** The text of each kind of mark: the table row it stands for, written by the component in the chart language. */
export type WesternTexts = {
  body: (p: BodyPosition) => string;
  aspect: (a: WesternAspect) => string;
  house: (c: HouseCusp) => string;
  sign: (sign: ZodiacSign, inside: readonly BodyPosition[]) => string;
};

export const MARK_GROUPS = ['bodies', 'aspects', 'grid', 'signs', 'houses'] as const;
export type MarkGroup = (typeof MARK_GROUPS)[number];

export type WesternMarks = {
  /** In reading order: the bodies by longitude (where Tab enters), the aspect lines, the grid cells, the signs, the houses. */
  marks: MarkSpec[];
  groups: Record<MarkGroup, string[]>;
  /** The bodies (and the Ascendant and Midheaven, when placed) by longitude: one chip each. */
  bodies: { key: string; body: string }[];
  navigate: (active: string, direction: Direction) => string;
  /** An aspect line lights its grid cell and the cell its line (the scene's links carry the two bodies already). */
  also: (key: string) => string[];
};

/** The box a node covers, or null (a group: the union of its children). Text has no width here: a point is enough. */
function boxOf(n: SceneNode): Box | null {
  switch (n.type) {
    case 'path':
      return pathBox(n.d);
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
    case 'text':
      return pointBox(n.x, n.y + (n.dy ?? 0) - n.size / 3, n.size / 2);
    case 'g':
      return unionBox(n.children.flatMap((c) => boxOf(c) ?? []));
  }
}

export function westernMarks(
  scene: Scene,
  payload: WesternPayload,
  texts: WesternTexts,
): WesternMarks {
  const index = new Map<string, SceneNode>();
  for (const n of walkNodes(scene.layers)) index.set(n.key, n);
  const natal = payload.natal?.status === 'ok' ? payload.natal : null;
  const marks: MarkSpec[] = [];
  const groups: Record<MarkGroup, string[]> = {
    bodies: [],
    aspects: [],
    grid: [],
    signs: [],
    houses: [],
  };
  if (!natal) return { marks, groups, bodies: [], navigate: (active) => active, also: () => [] };
  const seen = new Set<string>();
  const add = (group: MarkGroup, spec: MarkSpec) => {
    if (seen.has(spec.key)) return; // a key is one mark, even if the table lists a pair twice
    seen.add(spec.key);
    marks.push(spec);
    groups[group].push(spec.key);
  };

  // Bodies in longitude order (the sort is stable: equal longitudes keep the table's order). The Ascendant and the Midheaven
  // are on the wheel as bodies, so they are marks; the other angles are spokes, labelled but nothing to pin.
  const placed = [
    ...natal.bodies,
    ...natal.angles.filter((p) => p.body === 'asc' || p.body === 'mc'),
  ]
    .filter((p) => index.has(`western.body.${p.body}`))
    .sort((a, b) => a.longitude - b.longitude);
  const bodies: { key: string; body: string }[] = [];
  for (const p of placed) {
    const key = `western.body.${p.body}`;
    const node = index.get(key);
    // The glyph and the start of the name; the tick and the leader line are not part of what is hit.
    const box =
      node?.type === 'g'
        ? unionBox(node.children.filter((c) => c.type !== 'line').flatMap((c) => boxOf(c) ?? []))
        : null;
    if (!box) continue;
    add('bodies', { key, label: texts.body(p), box });
    bodies.push({ key, body: p.body });
  }

  // Aspect lines (and the ring of a conjunction), in the order of the aspects table.
  const partner = new Map<string, string>();
  for (const s of natal.aspects) {
    const key = `western.aspect.${s.a}.${s.aspect}.${s.b}`;
    const node = index.get(key);
    if (node) {
      const box = boxOf(node);
      if (box)
        add('aspects', {
          key,
          label: texts.aspect(s),
          box,
          ...(node.type === 'line'
            ? {
                shape: {
                  kind: 'line' as const,
                  x1: node.x1,
                  y1: node.y1,
                  x2: node.x2,
                  y2: node.y2,
                },
              }
            : {}),
        });
    }
    // A cell is `western.grid.<a>.<b>`, the later body first or second; the pair is unique in the table.
    const cell = [`western.grid.${s.a}.${s.b}`, `western.grid.${s.b}.${s.a}`].find((k) =>
      index.has(k),
    );
    if (cell) {
      const rect = index.get(`${cell}.cell`);
      const box = rect ? boxOf(rect) : null;
      if (box) add('grid', { key: cell, label: texts.aspect(s), box });
      if (node) {
        partner.set(key, cell);
        partner.set(cell, key);
      }
    }
  }

  // Signs by their ring sector, in zodiac order.
  const inSign = (sign: ZodiacSign) => placed.filter((p) => p.sign === sign);
  for (const n of walkNodes(scene.layers)) {
    const m = /^western\.sign\.([a-z]+)\.sector$/.exec(n.key);
    if (m && n.type === 'path') {
      const sign = m[1] as ZodiacSign;
      const box = pathBox(n.d);
      if (box)
        add('signs', {
          key: `western.sign.${sign}`,
          label: texts.sign(sign, inSign(sign)),
          box,
          shape: { kind: 'path', d: n.d },
        });
    }
  }

  // Houses by their number on the ring.
  if (natal.houses.status === 'ok') {
    for (const c of natal.houses.cusps) {
      const key = `western.house.${c.house}`;
      const node = index.get(`${key}.number`);
      if (node?.type === 'text')
        add('houses', { key, label: texts.house(c), box: pointBox(node.x, node.y - 4, 11) });
    }
  }

  const also = (key: string) => {
    const p = partner.get(key);
    return p ? [p] : [];
  };
  const related = (key: string) => new Set([...(index.get(key)?.links ?? []), ...also(key)]);
  const order = MARK_GROUPS.filter((g) => groups[g].length > 0);

  function navigate(active: string, direction: Direction): string {
    const group = order.find((g) => groups[g].includes(active));
    if (!group) return active;
    const list = groups[group];
    const at = list.indexOf(active);
    switch (direction) {
      case 'Left':
        return list[Math.max(at - 1, 0)] ?? active;
      case 'Right':
        return list[Math.min(at + 1, list.length - 1)] ?? active;
      case 'Home':
        return list[0] ?? active;
      case 'End':
        return list[list.length - 1] ?? active;
      default: {
        // Up and Down jump to the neighbouring group, to the mark that goes with this one when there is one (a body's first
        // aspect line, a line's first body, a body's sign or house), else to the group's first mark. The ends stay put.
        const to = order[order.indexOf(group) + (direction === 'Down' ? 1 : -1)];
        if (!to) return active;
        const near = related(active);
        return groups[to].find((k) => near.has(k)) ?? groups[to][0] ?? active;
      }
    }
  }

  return { marks, groups, bodies, navigate, also };
}
