// What the two Feng Shui pictures share (MM.D slices F-1 and F-2, docs/handoffs/mm-diagrams-status.md 3.2): the compass of eight 45
// degree sectors and its rim, the 3 by 3 plate of nine cells, the orientation transform, the term ids, and where an arrow key leads.
// Orientation (owner decision 2026-11-29): SOUTH AT THE TOP by default, as the pack draws the plate (`stars.yaml` grid `se s sw / e c w
// / ne n nw`); `north_up` turns the picture half a turn. Only places move: text is never rotated, every key and every string stays
// the same, so a compass letter is read the same way up in both. Bearings run clockwise from North (the pack's mountains do too).
// No new tone, role, layer name or glyph, and nothing here says what a direction or a star means (P2).
import { COMPASS, type Compass } from '../providers/chart-data-feng-shui.js';
import type { FengShuiName } from '../providers/feng-shui.js';
import { wrapText } from './header.js';
import type { Role, SceneNode, TextNode } from './scene.js';
import type { Tone } from './tones.js';
import { group, round2, scriptOf } from './western-parts.js';

export type FengShuiOrientation = 'south_up' | 'north_up';
export const FENG_SHUI_ORIENTATIONS = [
  'south_up',
  'north_up',
] as const satisfies readonly FengShuiOrientation[];
/** The keys a picture's arrow keys know (the web figure's `Direction`). */
export type FengShuiArrow = 'Left' | 'Right' | 'Up' | 'Down' | 'Home' | 'End';

// ---- the term ids (registration in `terms.ts` is phase 2) ---------------------------------------------------------------------

/** The glossary terms the compass can carry, namespace `fengshui`. `eight-mansions` is the group word for all eight names (ADR-0085). */
export const FENG_SHUI_MANSIONS_TERMS = [
  'fengshui:kua',
  'fengshui:trigram',
  'fengshui:group',
  'fengshui:eight-mansions',
  'fengshui:direction',
] as const;
/** The glossary terms the plate can carry, namespace `fengshui`; the last five are the annual and monthly parts. */
export const FENG_SHUI_PLATE_TERMS = [
  'fengshui:base-plate',
  'fengshui:mountain-plate',
  'fengshui:water-plate',
  'fengshui:palace',
  'fengshui:period',
  'fengshui:facing',
  'fengshui:sitting',
  'fengshui:flight',
  'fengshui:annual-star',
  'fengshui:star-5',
  'fengshui:tai-sui',
  'fengshui:three-killings',
  'fengshui:monthly-plate',
] as const;

// ---- the compass ------------------------------------------------------------------------------------------------------------

/** The drawing frame: 640 wide, the compass round the point (320, 320); notes go under it (the scene grows). */
export const FENG_SHUI_COMPASS = {
  size: 640,
  cx: 320,
  cy: 320,
  /** The outer ring; the compass letters stand between it and the sectors. */
  rim: 304,
  letters: 277,
  /** The sectors run from `inner` to `outer`. */
  outer: 255,
  inner: 110,
  /** The radius the name of a mansion is centred on. */
  label: 182,
} as const;

/** The bearing of a compass point, in degrees clockwise from North. */
export const COMPASS_BEARING: Readonly<Record<Compass, number>> = {
  N: 0,
  NE: 45,
  E: 90,
  SE: 135,
  S: 180,
  SW: 225,
  W: 270,
  NW: 315,
};
export const isCompass = (d: unknown): d is Compass =>
  typeof d === 'string' && (COMPASS as readonly string[]).includes(d);

/** The point at `bearing` (clockwise from North) and radius `r` of the compass, the picture turned as the orientation says. */
export function compassPoint(
  r: number,
  bearing: number,
  orientation: FengShuiOrientation,
): { x: number; y: number } {
  const a = ((bearing + (orientation === 'south_up' ? 180 : 0)) * Math.PI) / 180;
  return {
    x: round2(FENG_SHUI_COMPASS.cx + r * Math.sin(a)),
    y: round2(FENG_SHUI_COMPASS.cy - r * Math.cos(a)),
  };
}

/** The wedge of a compass point (45 degrees, between `inner` and `outer`) as path data: the outline of a sector's mark. */
export function sectorPath(direction: Compass, orientation: FengShuiOrientation): string {
  const { outer, inner } = FENG_SHUI_COMPASS;
  const b = COMPASS_BEARING[direction];
  const p = (r: number, bearing: number) => {
    const { x, y } = compassPoint(r, bearing, orientation);
    return `${x} ${y}`;
  };
  return `M${p(outer, b - 22.5)} A${outer} ${outer} 0 0 1 ${p(outer, b + 22.5)} L${p(inner, b + 22.5)} A${inner} ${inner} 0 0 0 ${p(inner, b - 22.5)} Z`;
}

/** The box round a sector, in drawing units (a mark's hit area and where its tooltip sits). */
export function sectorBox(direction: Compass, orientation: FengShuiOrientation) {
  const { outer, inner } = FENG_SHUI_COMPASS;
  const b = COMPASS_BEARING[direction];
  const pts = [outer, inner].flatMap((r) =>
    [b - 22.5, b, b + 22.5].map((a) => compassPoint(r, a, orientation)),
  );
  const x = Math.min(...pts.map((p) => p.x));
  const y = Math.min(...pts.map((p) => p.y));
  return {
    x,
    y,
    w: round2(Math.max(...pts.map((p) => p.x)) - x),
    h: round2(Math.max(...pts.map((p) => p.y)) - y),
  };
}

// ---- the plate --------------------------------------------------------------------------------------------------------------

/** The plate: nine cells of 180 in a 3 by 3 grid, 50 from the left and 20 from the top of a frame 640 wide. */
export const FENG_SHUI_PLATE = { size: 640, left: 50, top: 20, cell: 180 } as const;

/** The column and row (0 to 2, from the top left) where the cell at `index` of the pack's drawing order stands. */
export function plateSlot(index: number, orientation: FengShuiOrientation): [number, number] {
  const i = orientation === 'south_up' ? index : 8 - index;
  return [i % 3, Math.floor(i / 3)];
}

/** The rectangle of the cell at `index` of the pack's drawing order (`se s sw / e c w / ne n nw`, South at the top). */
export function plateCellRect(index: number, orientation: FengShuiOrientation) {
  const [col, row] = plateSlot(index, orientation);
  const { left, top, cell } = FENG_SHUI_PLATE;
  return { x: left + col * cell, y: top + row * cell, w: cell, h: cell };
}

// ---- where an arrow key leads -------------------------------------------------------------------------------------------------

const STEP: Partial<Record<FengShuiArrow, readonly [number, number]>> = {
  Left: [-1, 0],
  Right: [1, 0],
  Up: [0, -1],
  Down: [0, 1],
};

/**
 * Compass: the marks are the eight sectors in the payload's order (N to NW). An arrow goes to the neighbouring sector whose direction
 * from here is nearest to the arrow (within about 53 degrees of it), else it stays; Home is the first sector, End the last.
 */
export function mansionsStep(
  index: number,
  d: FengShuiArrow,
  orientation: FengShuiOrientation,
): number {
  if (index < 0 || index > 7) return index;
  if (d === 'Home') return 0;
  if (d === 'End') return 7;
  const step = STEP[d];
  if (!step) return index;
  const at = (i: number) =>
    compassPoint(FENG_SHUI_COMPASS.label, COMPASS_BEARING[COMPASS[i] as Compass], orientation);
  const from = at(index);
  let best = index;
  let bestCos = 0.6 - 1e-9;
  for (const n of [(index + 7) % 8, (index + 1) % 8]) {
    const to = at(n);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const cos = (dx * step[0] + dy * step[1]) / Math.hypot(dx, dy);
    if (cos > bestCos + 1e-9) {
      best = n;
      bestCos = cos;
    }
  }
  return best;
}

/** Plate: the marks are the nine cells in the pack's drawing order; an arrow goes to the next cell as it is drawn (a key at the edge stays), Home is the first mark, End the last. */
export function plateStep(
  index: number,
  d: FengShuiArrow,
  orientation: FengShuiOrientation,
): number {
  if (index < 0 || index > 8) return index;
  if (d === 'Home') return 0;
  if (d === 'End') return 8;
  const step = STEP[d];
  if (!step) return index;
  const [col, row] = plateSlot(index, orientation);
  const c = col + step[0];
  const r = row + step[1];
  if (c < 0 || c > 2 || r < 0 || r > 2) return index;
  const slot = r * 3 + c;
  return orientation === 'south_up' ? slot : 8 - slot;
}

// ---- text and notes (the same metrics as the Vedic squares: a box too wide is harmless, one too narrow overlaps) ----------------

export const ASCENT = 0.8;
export const DESCENT = 0.22;
export type TextExtra = {
  anchor?: TextNode['anchor'];
  weight?: TextNode['weight'];
  role?: Role;
  label?: string;
  title?: string;
  term?: string;
};
/** A text node, rounded to two decimals; `term` is set as it stands (the ids of this file are registered in phase 2, so `termProp` would drop them). */
export const fsText = (
  key: string,
  s: string,
  x: number,
  y: number,
  size: number,
  tone: Tone,
  extra: TextExtra = {},
): TextNode => ({
  type: 'text',
  key,
  text: s,
  x: round2(x),
  y: round2(y),
  size: round2(size),
  tone,
  anchor: extra.anchor ?? 'start',
  script: scriptOf(s),
  ...(extra.weight ? { weight: extra.weight } : {}),
  ...(extra.role ? { role: extra.role } : {}),
  ...(extra.label !== undefined ? { label: extra.label } : {}),
  ...(extra.title !== undefined ? { title: extra.title } : {}),
  ...(extra.term !== undefined ? { term: extra.term } : {}),
});
/** The baseline that puts the middle of a text's box on `cy`. */
export const middleOf = (cy: number, size: number) => cy + ((ASCENT - DESCENT) / 2) * size;

/** One line of a note under a picture: its key, its words and, when the line names a thing of the glossary, the term. */
export type NoteLine = { key: string; text: string; term?: string; label?: string };
const NOTE_SIZE = 12;
const NOTE_STEP = 16;
/**
 * The notes under a picture, centred, wrapped to the width of the frame: the nodes (a line with a term is a group of its wrapped
 * lines) and the height the scene needs. `top` is where the notes begin.
 */
export function notesUnder(
  lines: readonly NoteLine[],
  top: number,
  size: number,
  fallbackHeight = size,
): { nodes: SceneNode[]; height: number } {
  const nodes: SceneNode[] = [];
  let row = 0;
  for (const l of lines) {
    const rows = wrapText(l.text, NOTE_SIZE, size - 40);
    const texts = rows.map((r, i) =>
      fsText(
        l.term || rows.length > 1 ? `${l.key}.${i}` : l.key,
        r,
        size / 2,
        top + NOTE_STEP * (row + i) + ASCENT * NOTE_SIZE,
        NOTE_SIZE,
        'muted',
        { anchor: 'middle', role: 'summary' },
      ),
    );
    row += rows.length;
    if (l.term)
      nodes.push(
        group(l.key, texts, {
          role: 'summary',
          term: l.term,
          ...(l.label !== undefined ? { label: l.label } : {}),
        }),
      );
    else nodes.push(...texts);
  }
  return { nodes, height: row ? top + NOTE_STEP * row + 8 : fallbackHeight };
}

// ---- names, as the tab shows them -------------------------------------------------------------------------------------------

export type FengShuiLanguage = 'en' | 'zh-CN' | 'zh-TW';
export const own = <T>(g: Record<string, T> | undefined, id: string): T | undefined =>
  g && Object.hasOwn(g, id) ? g[id] : undefined;
/**
 * The lines of a pack name exactly as the tab writes it (`FengShuiChart.svelte` `nameIn`): in English the name and the Chinese in
 * brackets (`Wu Gui`, `(五鬼)`), in Chinese the Chinese name alone; a name the payload lacks is its key.
 */
export function nameLines(
  names: Record<string, FengShuiName> | undefined,
  id: string,
  language: FengShuiLanguage,
): string[] {
  const n = own(names, id);
  if (!n) return [id];
  const zh = language === 'zh-TW' ? (n['zh-TW'] ?? n['zh-CN']) : (n['zh-CN'] ?? n['zh-TW']);
  if (language !== 'en') return [zh ?? n.en];
  const cn = n['zh-CN'] ?? n['zh-TW'];
  return cn ? [n.en, `(${cn})`] : [n.en];
}
/** The name as one string, as the table of the tab holds it: `Wu Gui (五鬼)`. */
export const nameText = (
  names: Record<string, FengShuiName> | undefined,
  id: string,
  language: FengShuiLanguage,
) => nameLines(names, id, language).join(' ');
