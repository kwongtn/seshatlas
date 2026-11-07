// The aspect grid (ADR-0066): a triangle of body against body, an aspect glyph and the orb in each cell that has an
// aspect, the body's symbol on the diagonal. It is the picture of `natal.aspects` and nothing else: the same rows as
// the aspects table, so the table is its text twin. The rows are the natal bodies, then the Ascendant and the
// Midheaven, and only when the houses were calculated (without a birth place there are no angle rows and no cell that
// mentions an angle). Aspects to the Descendant, the IC and the Vertex are not drawn, as in the wheel; the table has them.
// The grid is its own scene (`buildAspectGridScene`) or the `aspect-grid` layer under the wheel.
import type { WesternPayload } from '../providers/western.js';
import { type AspectKind, aspectKind, shortName } from './geometry.js';
import { hasGlyph } from './glyphs.js';
import { makeScene, type Scene, type SceneNode } from './scene.js';
import { bodyTermProp, termProp } from './terms.js';
import {
  ASPECT_STYLE,
  applyLinks,
  glyph,
  group,
  line,
  namesOf,
  type Relations,
  relate,
  round2,
  scriptOf,
} from './western-parts.js';
import { fill, resolveStrings, type WesternStrings } from './western-strings.js';

export const GRID_CELL = 26;
export const GRID_MARGIN = 8;

export type GridCell = {
  /** `western.grid.<a>.<b>`, with the ids as the payload's aspect has them. */
  key: string;
  a: string;
  b: string;
  aspect: string;
  orb: number;
  kind: AspectKind;
  /** Row and column in the triangle (column at most row): the later body is the row. */
  row: number;
  col: number;
};
export type AspectGrid = {
  /** Body ids in the order of the rows (and of the diagonal): the natal bodies, then `asc` and `mc` when there are houses. */
  rows: string[];
  /** The angle ids among the rows; empty without houses. */
  angles: string[];
  cells: GridCell[];
};

/** The grid as data (the table twin), or null when there is no natal chart. */
export function westernAspectGrid(payload: WesternPayload): AspectGrid | null {
  const natal = payload.natal;
  if (natal?.status !== 'ok') return null;
  const angles =
    natal.houses.status === 'ok'
      ? natal.angles.filter((p) => p.body === 'asc' || p.body === 'mc').map((p) => p.body)
      : [];
  const rows = [...natal.bodies.map((b) => b.body), ...angles];
  const at = new Map(rows.map((id, i) => [id, i]));
  const cells = natal.aspects.flatMap((s): GridCell[] => {
    const i = at.get(s.a);
    const j = at.get(s.b);
    if (i === undefined || j === undefined || i === j) return [];
    return [
      {
        key: `western.grid.${s.a}.${s.b}`,
        a: s.a,
        b: s.b,
        aspect: s.aspect,
        orb: s.orb,
        kind: aspectKind(s.aspect),
        row: Math.max(i, j),
        col: Math.min(i, j),
      },
    ];
  });
  return { rows, angles, cells };
}

export const gridSize = (grid: AspectGrid): number =>
  grid.rows.length * GRID_CELL + 2 * GRID_MARGIN;

/** The nodes of the grid in a square of `gridSize` units with its corner at (0, 0), and the links they carry. */
export function gridNodes(
  payload: WesternPayload,
  grid: AspectGrid,
  S: Required<WesternStrings>,
  language: string,
  rel: Relations,
): SceneNode[] {
  const names = namesOf(payload, language);
  const n = grid.rows.length;
  const X = (c: number) => GRID_MARGIN + c * GRID_CELL;
  const Y = (r: number) => GRID_MARGIN + r * GRID_CELL;
  const nodes: SceneNode[] = [];

  // The staircase: row k's top edge spans the cells of rows k - 1 and k; column c's left edge spans from row c - 1.
  for (let k = 0; k <= n; k++)
    nodes.push(
      line(
        `western.grid.rule.h${k}`,
        { x: X(0), y: Y(k) },
        { x: X(Math.min(k + 1, n)), y: Y(k) },
        'line.strong',
        0.75,
        { role: 'ring' },
      ),
      line(
        `western.grid.rule.v${k}`,
        { x: X(k), y: Y(Math.max(k - 1, 0)) },
        { x: X(k), y: Y(n) },
        'line.strong',
        0.75,
        { role: 'ring' },
      ),
    );

  for (const c of grid.cells) {
    const cx = X(c.col) + GRID_CELL / 2;
    const cy = Y(c.row) + GRID_CELL / 2;
    const name = names.aspect(c.aspect);
    const text = fill(S.aspectLine, {
      a: names.body(c.a),
      aspect: name,
      b: names.body(c.b),
      orb: c.orb.toFixed(2),
    });
    const tone = ASPECT_STYLE[c.kind].tone;
    const sign = hasGlyph(`aspect.${c.aspect}`)
      ? glyph(`${c.key}.glyph`, `aspect.${c.aspect}`, { x: cx, y: cy - 5 }, 11, tone, false)
      : [
          {
            type: 'text' as const,
            key: `${c.key}.glyph`,
            role: 'glyph' as const,
            text: shortName(name),
            x: cx,
            y: cy - 5,
            dy: round2(0.35 * 9),
            size: 9,
            anchor: 'middle' as const,
            weight: 'bold' as const,
            tone,
            script: scriptOf(name),
          },
        ];
    nodes.push(
      group(
        c.key,
        [
          {
            type: 'rect',
            key: `${c.key}.cell`,
            role: 'cell',
            x: X(c.col),
            y: Y(c.row),
            w: GRID_CELL,
            h: GRID_CELL,
            tone: 'line.strong',
            fill: 'fill.sign.alt',
            width: 0.75,
          },
          ...sign,
          {
            type: 'text',
            key: `${c.key}.orb`,
            role: 'number',
            text: `${c.orb.toFixed(2)}°`,
            x: cx,
            y: cy + 8,
            dy: round2(0.35 * 7.5),
            size: 7.5,
            anchor: 'middle',
            tone: 'muted',
            script: 'latin',
          },
        ],
        { role: 'cell', label: text, title: text, ...termProp('aspect', c.aspect) },
      ),
    );
    for (const id of [c.a, c.b]) {
      relate(rel, c.key, `western.body.${id}`);
      relate(rel, c.key, `western.grid.body.${id}`);
    }
  }

  grid.rows.forEach((id, i) => {
    const key = `western.grid.body.${id}`;
    const at = { x: X(i) + GRID_CELL / 2, y: Y(i) + GRID_CELL / 2 };
    const point = grid.angles.includes(id);
    const name = point ? (id === 'asc' ? S.asc : S.mc) : names.body(id);
    const kids: SceneNode[] =
      !point && hasGlyph(`body.${id}`)
        ? glyph(`${key}.glyph`, `body.${id}`, at, 14, 'ink', false)
        : [
            {
              type: 'text',
              key: `${key}.name`,
              role: point ? 'point' : 'name',
              text: point ? name : shortName(name),
              x: at.x,
              y: at.y,
              dy: round2(0.35 * 9),
              size: 9,
              anchor: 'middle',
              weight: 'bold',
              tone: 'ink',
              script: scriptOf(name),
            },
          ];
    nodes.push(group(key, kids, { role: 'cell', label: name, ...bodyTermProp(id) }));
    relate(rel, key, `western.body.${id}`);
  });
  return nodes;
}

export type AspectGridOptions = {
  strings: WesternStrings;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  language?: string;
};

/** The grid alone as a scene, or null when there is no natal chart or no body. */
export function buildAspectGridScene(
  payload: WesternPayload,
  options: AspectGridOptions,
): Scene | null {
  const grid = westernAspectGrid(payload);
  if (!grid || grid.rows.length === 0) return null;
  const S = resolveStrings(options.strings);
  const rel: Relations = new Map();
  const size = gridSize(grid);
  const layers = [
    {
      name: 'background' as const,
      nodes: [
        {
          type: 'rect' as const,
          key: 'western.grid.background',
          role: 'background' as const,
          x: 0,
          y: 0,
          w: size,
          h: size,
          tone: 'paper' as const,
          fill: 'paper' as const,
          width: 1,
        },
      ],
    },
    {
      name: 'aspect-grid' as const,
      nodes: gridNodes(payload, grid, S, options.language ?? 'en', rel),
    },
  ];
  applyLinks(layers, rel);
  return makeScene({
    width: size,
    height: size,
    title: options.label ? `${S.gridTitle}: ${options.label}` : S.gridTitle,
    desc: fill(S.gridDesc, { bodies: grid.rows.length, aspects: grid.cells.length }),
    density: 'labelled',
    layers,
  });
}
