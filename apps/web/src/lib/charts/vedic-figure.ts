// The pure parts of the North and South Indian pictures of the Vedic chart (MM.5f): the keys of the twelve boxes, the text of a box
// (what its row of the table twin says), and where an arrow key leads. No DOM and no i18n module: the words come in as a translator.
// The picture is by sign (a box is a sign by the graha's `rashi`, never by its `house`), so the boxes here come from core's
// `vedicBoxesOf` and each is read the same way the table reads the payload.
import type { VedicPayload } from '@seshatlas/core';
import {
  VEDIC_ASHTAKAVARGA_DEFAULT_TABLE,
  VEDIC_ASHTAKAVARGA_TABLES,
  VEDIC_DIVISIONS,
  VEDIC_SOUTH_CELLS,
  type VedicAshtakavargaTable,
  type VedicDivision,
  type VedicSquareInput,
  vedicDivisionNumber,
  vedicNorthPolygon,
  vedicSignInHouse,
} from '@seshatlas/core/chartviz';
import type { Box, Direction } from './figure.js';
import type { Translate } from './scene-words.js';

export type VedicLayout = 'north' | 'south';
export const VEDIC_LAYOUTS = ['north', 'south'] as const satisfies readonly VedicLayout[];
/** The pictures of the Vedic tab: the two squares above, the dasha bars and the nakshatra ring (MM.D, wave 2) and the Ashtakavarga points (wave 3). */
export type VedicPicture = VedicLayout | 'dasha' | 'nakshatra' | 'ashtakavarga';
export const VEDIC_PICTURES = [
  'north',
  'south',
  'dasha',
  'nakshatra',
  'ashtakavarga',
] as const satisfies readonly VedicPicture[];

/** The tables the Ashtakavarga picture can draw (the seven grahas', the Ascendant's and the seven added); `sav` is the default. */
export { VEDIC_ASHTAKAVARGA_DEFAULT_TABLE, VEDIC_ASHTAKAVARGA_TABLES, type VedicAshtakavargaTable };
/** A table word read from an address or a remembered choice; anything that is not one is the seven added (never echoed). */
export const validAshtakavargaTable = (v: string | null | undefined): VedicAshtakavargaTable =>
  VEDIC_ASHTAKAVARGA_TABLES.find((t) => t === v) ?? VEDIC_ASHTAKAVARGA_DEFAULT_TABLE;
export type VedicDensity = 'glyphs' | 'labelled' | 'full';
export const VEDIC_DENSITIES = [
  'glyphs',
  'labelled',
  'full',
] as const satisfies readonly VedicDensity[];

/** The divisions the two squares can be drawn for (`d1`, the birth chart, is the default; the others need the `vargas` block). */
export { VEDIC_DIVISIONS, type VedicDivision };
/** A division word read from an address or a remembered choice; anything that is not one is the birth chart (never echoed). */
export const validDivision = (v: string | null | undefined): VedicDivision =>
  VEDIC_DIVISIONS.find((d) => d === v) ?? 'd1';
/** The divisions the payload holds, in the set's order, each with its name: none while the block is off or has no table. */
export function heldDivisions(
  payload: Pick<VedicPayload, 'vargas' | 'labels'>,
): { value: VedicDivision; name: string | undefined }[] {
  const block = payload.vargas;
  if (block?.status !== 'ok') return [];
  const held = new Set(block.rows.map((r) => r.varga));
  return VEDIC_DIVISIONS.filter((d) => held.has(vedicDivisionNumber(d))).map((value) => ({
    value,
    name: payload.labels?.vargas?.[String(vedicDivisionNumber(value))],
  }));
}
/** `D9, Navamsa` (or `D9` when the payload names none): the label of an option and the words of a caption after the word "Division". */
export const divisionLabel = (d: VedicDivision, name: string | undefined) =>
  `D${vedicDivisionNumber(d)}${name ? `, ${name}` : ''}`;

/** The key of a box in the scene: the house (North) or the sign (South), 1 to 12. */
export const boxKey = (layout: VedicLayout, n: number) => `vedic.${layout}.box.${n}`;
/** The twelve keys in reading order: houses 1 to 12 (North) or signs from Aries (South). */
export const boxKeys = (layout: VedicLayout): string[] =>
  Array.from({ length: 12 }, (_, i) => boxKey(layout, i + 1));

/** One box as the picture reads it. */
export type Region = {
  /** House (North) or sign (South), 1 to 12. */
  id: number;
  sign: number;
  name: string | undefined;
  ascendant: boolean;
  /** The grahas in it, in the order of the payload. */
  grahas: readonly { body: string; retrograde: boolean }[];
};

/** The twelve boxes in reading order. North needs the Ascendant's box (null without it); South has the signs in their own order. */
export function regionsOf(input: VedicSquareInput, layout: VedicLayout): Region[] | null {
  const bySign = new Map(input.boxes.map((b) => [b.sign, b]));
  const asc = input.boxes.find((b) => b.ascendant)?.sign;
  if (layout === 'north' && asc === undefined) return null;
  const regions: Region[] = [];
  for (let id = 1; id <= 12; id++) {
    const sign = layout === 'north' ? vedicSignInHouse(asc as number, id) : id;
    const box = bySign.get(sign);
    if (!box) return null;
    regions.push({
      id,
      sign,
      name: box.name,
      ascendant: box.ascendant === true,
      grahas: box.grahas.map((g) => ({ body: g.body, retrograde: g.retrograde })),
    });
  }
  return regions;
}

/**
 * The text of a mark: the row of the table twin for this box, as plain names, e.g. `House 1, sign 10, Makara: Ascendant, Sun, Venus
 * (retrograde)`. `graha` gives the name of a graha id in the chart language, the same word the table's first column uses.
 */
export function regionText(
  r: Region,
  layout: VedicLayout,
  t: Translate,
  graha: (id: string) => string,
): string {
  const parts = [
    ...(r.ascendant ? [t('charts.vd.fig.ascendant')] : []),
    ...r.grahas.map((g) =>
      g.retrograde ? `${graha(g.body)} (${t('charts.vd.fig.retro')})` : graha(g.body),
    ),
  ];
  return t(layout === 'north' ? 'charts.vd.fig.box.north' : 'charts.vd.fig.box.south', {
    house: r.id,
    sign: r.sign,
    rashi: r.name ?? String(r.sign),
    grahas: parts.length ? parts.join(', ') : t('charts.vd.fig.noGrahas'),
  });
}

/** The box around a North house, in scene units (a mark's hit area and where its tooltip sits). */
export function northBox(house: number): Box {
  const pts = vedicNorthPolygon(house);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
/** The exact outline of a North house as a path (the hit shape of its mark: the diamond's triangles are not their boxes). */
export const northShape = (house: number): string =>
  `${vedicNorthPolygon(house)
    .map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`)
    .join('')}Z`;

// ---- where an arrow key leads ----

const STEP: Partial<Record<Direction, readonly [number, number]>> = {
  Left: [-1, 0],
  Right: [1, 0],
  Up: [0, -1],
  Down: [0, 1],
};

const key = (k: string) => Number(k.slice(k.lastIndexOf('.') + 1));

/**
 * North: the houses that share an edge with each house (the diamond's neighbours), from the same polygons that draw it. An arrow
 * goes to the neighbour whose direction from here is nearest to the arrow (within about 53 degrees of the arrow; a tie goes to the lower house),
 * else it stays. Home is house 1 and End house 12.
 */
const centre = (house: number) => {
  const p = vedicNorthPolygon(house);
  return {
    x: p.reduce((s, v) => s + v.x, 0) / p.length,
    y: p.reduce((s, v) => s + v.y, 0) / p.length,
  };
};
const edges = (house: number) => {
  const p = vedicNorthPolygon(house);
  return p.map((a, i) => {
    const b = p[(i + 1) % p.length] as (typeof p)[number];
    return [`${a.x},${a.y}`, `${b.x},${b.y}`].sort().join('|');
  });
};
const NEIGHBOURS: readonly (readonly number[])[] = Array.from({ length: 12 }, (_, i) => {
  const mine = new Set(edges(i + 1));
  return Array.from({ length: 12 }, (_, j) => j + 1).filter(
    (h) => h !== i + 1 && edges(h).some((e) => mine.has(e)),
  );
});

/** The house an arrow leads to from `house`, or `house` itself. */
export function northStep(house: number, d: Direction): number {
  const step = STEP[d];
  if (!step) return house;
  const from = centre(house);
  let best = house;
  let bestCos = 0.6 - 1e-9;
  for (const n of NEIGHBOURS[house - 1] ?? []) {
    const to = centre(n);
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

/** South: the grid as it is drawn; the empty middle is crossed (the next box in that direction), and a key at the edge stays. */
export function southStep(sign: number, d: Direction): number {
  const step = STEP[d];
  const at = VEDIC_SOUTH_CELLS[sign - 1];
  if (!step || !at) return sign;
  let [c, r] = at;
  for (;;) {
    c += step[0];
    r += step[1];
    if (c < 0 || c > 3 || r < 0 || r > 3) return sign;
    const found = VEDIC_SOUTH_CELLS.findIndex((cell) => cell[0] === c && cell[1] === r);
    if (found >= 0) return found + 1;
  }
}

/** `navigate` of SceneFigure for a layout: the key to go to from the mark `active`. Home is the first box (house 1 or Aries), End the last. */
export const vedicNavigate =
  (layout: VedicLayout) =>
  (active: string, d: Direction): string => {
    const n = key(active);
    if (!Number.isInteger(n) || n < 1 || n > 12) return active;
    if (d === 'Home') return boxKey(layout, 1);
    if (d === 'End') return boxKey(layout, 12);
    return boxKey(layout, layout === 'north' ? northStep(n, d) : southStep(n, d));
  };
