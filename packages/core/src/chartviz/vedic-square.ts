// The North and South Indian square pictures of the Vedic chart as scenes (MM.5f, docs/handoffs/mm-5f-status.md sections 3 to 5).
// The builders take a small input of TWELVE BOXES (a sign number 1 to 12, the grahas in it, an optional Ascendant mark), not the
// payload, so that a later divisional chart (5b) reuses them; `vedicBoxesOf` is the adapter from a `VedicPayload`.
// A box is a SIGN, put by the graha's `rashi` and never by its `house`: under the equal houses the two differ.
//  - North (`vedic-north`): the diamond of 3.6, houses fixed in place and counted counter-clockwise from the top kite, the signs
//    rotate: house h holds sign ((a + h - 2) mod 12) + 1 for an Ascendant in sign a. It needs the Ascendant: without one the
//    builder returns null (an invented Ascendant is refused, SPEC 12.13), so a North scene is always place-derived.
//  - South (`vedic-south`): the 4 by 4 grid of 3.2, signs fixed (Aries is the second box of the top row, clockwise), the Ascendant
//    an optional stroke and word in its box. A place-free South scene has no Ascendant node and no `angles` layer.
// Names and numbers only (P2): the grahas as abbreviations, the sign numerals, `Asc`, `R`, and at the density `full` the whole
// degree (truncated) and the rashi name of a South box. Colour is never the only cue. No new tone, role, layer name or glyph.
// Keys are language independent: `vedic.north.box.<h>`, `vedic.south.box.<sign>`, `vedic.<layout>.body.<id>`,
// `vedic.<layout>.mark.asc`, `vedic.<layout>.mark.retro.<id>`.
import type { VedicGraha } from '../providers/chart-data-vedic.js';
import type { VedicPayload } from '../providers/vedic.js';
import { wrapText } from './header.js';
import { type VedicDivision, vedicDivisionNumber } from './kinds.js';
import {
  type Density,
  type GroupNode,
  type Layer,
  makeScene,
  type Role,
  type Scene,
  type SceneNode,
  type TextNode,
} from './scene.js';
import { type ChartStyle, layoutOf, styled, withLabels } from './style.js';
import { termProp } from './terms.js';
import type { Tone } from './tones.js';
import type { VedicStrings } from './vedic-square-strings.js';
import {
  applyLinks,
  group,
  line,
  type Relations,
  relate,
  round2,
  scriptOf,
} from './western-parts.js';

// ---- the input -------------------------------------------------------------------------------------------------------------

export type VedicGrahaMark = {
  /** A graha id (`sun` ... `ketu`); a word the strings do not know is drawn as it is. */
  body: string;
  /** Degrees into the sign; the picture shows the whole degree, truncated. */
  degree: number;
  /** Exactly the payload's flag: the nodes' flag is not forced either way. */
  retrograde: boolean;
};
export type VedicBox = {
  /** 1 (Mesha) to 12 (Meena). */
  sign: number;
  /** In the order they are drawn. */
  grahas: readonly VedicGrahaMark[];
  /** This box is the Ascendant's sign. Only one box has it. */
  ascendant?: true;
  /** The name of the sign (the payload's `labels.rashi`), written in a South box at the density `full`. */
  name?: string;
};
export type VedicSquareInput = {
  /** Twelve boxes, signs 1 to 12 each once, in any order. */
  boxes: readonly VedicBox[];
  /** The chart's houses are the equal ones: the North picture says it is drawn by sign. South draws no house, so it says nothing. */
  equalHouses?: boolean;
};
export type VedicSceneOptions = {
  strings: VedicStrings;
  /** Default: the style's density, else `labelled`. `glyphs`: the abbreviations only; `full` adds the whole degree (and the rashi name in a South box). */
  density?: Density;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** The look (ADR-0075). Never changes a calculation. */
  style?: ChartStyle;
  /**
   * The boxes are a divisional chart (V-3): its number and its name (the payload's `labels.vargas`). The picture then says so, in a visible
   * line under the frame, in the title and in the description. Absent: the birth chart, drawn exactly as before.
   */
  division?: { varga: number; name?: string | undefined };
};

// ---- the geometry (status 3.6: exact fractions, in quarters of the square's side) ----------------------------------------------

/** The drawing frame: 640 by 640, the square of side 600 at (20, 20); a quarter of the side is 150, so every vertex is a whole number. */
export const VEDIC_FRAME = { size: 640, margin: 20, side: 600, quarter: 150 } as const;
export type Q = readonly [number, number];
const P = {
  A: [0, 0],
  T: [2, 0],
  K: [4, 0],
  R: [4, 2],
  C: [4, 4],
  B: [2, 4],
  D: [0, 4],
  L: [0, 2],
  O: [2, 2],
  q1: [1, 1],
  q2: [3, 1],
  q3: [3, 3],
  q4: [1, 3],
} as const satisfies Record<string, Q>;
/**
 * The twelve regions of the North chart by house (index 0 is house 1), as vertices in quarters of the side (unit square y down):
 * 1 top kite, then counter-clockwise: 2 and 3 the top-left corner, 4 the left kite, 5 and 6 bottom-left, 7 the bottom kite,
 * 8 and 9 bottom-right, 10 the right kite, 11 and 12 top-right. Areas are 2/16 (a kite) and 1/16 (a triangle).
 */
export const VEDIC_NORTH_HOUSES: readonly (readonly Q[])[] = [
  [P.O, P.q1, P.T, P.q2],
  [P.A, P.T, P.q1],
  [P.A, P.q1, P.L],
  [P.O, P.q1, P.L, P.q4],
  [P.L, P.q4, P.D],
  [P.D, P.q4, P.B],
  [P.O, P.q4, P.B, P.q3],
  [P.B, P.q3, P.C],
  [P.C, P.q3, P.R],
  [P.O, P.q3, P.R, P.q2],
  [P.R, P.q2, P.K],
  [P.K, P.q2, P.T],
];
/** The box of each sign in the South grid, `[column, row]` from the top left; index 0 is Mesha (the second box of the top row), clockwise. */
export const VEDIC_SOUTH_CELLS: readonly (readonly [number, number])[] = [
  [1, 0],
  [2, 0],
  [3, 0],
  [3, 1],
  [3, 2],
  [3, 3],
  [2, 3],
  [1, 3],
  [0, 3],
  [0, 2],
  [0, 1],
  [0, 0],
];

/** The sign (1 to 12) in house `h` of a North chart whose Ascendant is in sign `a`. */
export const vedicSignInHouse = (a: number, h: number): number => ((a + h - 2) % 12) + 1;
/** The house (1 to 12) of sign `s` in a North chart whose Ascendant is in sign `a`. */
export const vedicHouseOfSign = (a: number, s: number): number => ((s - a + 12) % 12) + 1;

const px = (q: number) => VEDIC_FRAME.margin + VEDIC_FRAME.quarter * q;
type Pt = { x: number; y: number };
const pt = ([x, y]: Q): Pt => ({ x: px(x), y: px(y) });
/** The region of a North house in drawing units. */
export const vedicNorthPolygon = (house: number): Pt[] =>
  (VEDIC_NORTH_HOUSES[house - 1] ?? []).map(pt);
/** The box of a South sign in drawing units. */
export function vedicSouthRect(sign: number) {
  const [c, r] = VEDIC_SOUTH_CELLS[sign - 1] ?? [0, 0];
  return { x: px(c), y: px(r), w: VEDIC_FRAME.quarter, h: VEDIC_FRAME.quarter };
}

// ---- text metrics (conservative: a box too wide is harmless, one too narrow overlaps) -----------------------------------------

const ASCENT = 0.8;
const DESCENT = 0.22;
const CJK = /[⺀-鿿豈-﫿＀-￯　-〿]/;
/** About how wide `s` runs at `size`, rounded up: a CJK character one em, a digit 0.6, a degree sign 0.45, any other character 0.8. */
export function vedicSpan(s: string, size: number): number {
  let w = 0;
  for (const c of s)
    w += CJK.test(c) ? 1 : /\d/.test(c) ? 0.6 : c === '°' ? 0.45 : c === ' ' ? 0.3 : 0.8;
  return w * size;
}
/** The box a text node takes (the same numbers the builder lays out with). */
export function vedicTextBox(n: Pick<TextNode, 'x' | 'y' | 'size' | 'text' | 'anchor'>) {
  const w = vedicSpan(n.text, n.size);
  const x0 = n.anchor === 'start' ? n.x : n.anchor === 'end' ? n.x - w : n.x - w / 2;
  return { x0, x1: x0 + w, y0: n.y - ASCENT * n.size, y1: n.y + DESCENT * n.size };
}

// ---- small geometry on convex polygons -----------------------------------------------------------------------------------------

/** The part of a convex polygon with `ux * x + uy * y >= d`. */
function clipHalf(poly: readonly Pt[], ux: number, uy: number, d: number): Pt[] {
  const out: Pt[] = [];
  const f = (p: Pt) => ux * p.x + uy * p.y - d;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length] as Pt;
    const fa = f(a);
    const fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa > 0 && fb < 0) || (fa < 0 && fb > 0)) {
      const t = fa / (fa - fb);
      out.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
    }
  });
  return out;
}
/** Where the horizontal line `y` crosses a convex polygon: the left and right x, or null. */
function chord(poly: readonly Pt[], y: number): [number, number] | null {
  const xs: number[] = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length] as Pt;
    if (a.y === b.y) {
      if (a.y === y) xs.push(a.x, b.x);
    } else if ((a.y <= y && y <= b.y) || (b.y <= y && y <= a.y))
      xs.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
  });
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
}
function centroidOf(poly: readonly Pt[]): Pt {
  let a = 0;
  let cx = 0;
  let cy = 0;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length] as Pt;
    const k = p.x * q.y - q.x * p.y;
    a += k;
    cx += (p.x + q.x) * k;
    cy += (p.y + q.y) * k;
  });
  return a === 0
    ? { x: poly[0]?.x ?? 0, y: poly[0]?.y ?? 0 }
    : { x: cx / (3 * a), y: cy / (3 * a) };
}

const GAP_X = 12;
const GAP_Y = 3;
const STEP = 2;
/**
 * Puts blocks of the same height `h` and the given widths, in order, in rows inside a convex polygon: the fewest rows that hold them,
 * the stack as near the polygon's centre as it can be, each row centred in the room it has (a block box with `pad` to spare against
 * the polygon). Returns the top-left of each block, or null when they do not fit.
 */
function pack(area: readonly Pt[], widths: readonly number[], h: number, pad: number): Pt[] | null {
  const n = widths.length;
  if (n === 0) return [];
  if (area.length < 3) return null;
  const ys = area.map((p) => p.y);
  const ymin = Math.min(...ys);
  const ymax = Math.max(...ys);
  const cy = centroidOf(area).y;
  for (const capped of [true, false])
    for (let rows = 1; rows <= n; rows++) {
      const height = rows * h + (rows - 1) * GAP_Y;
      const cap = capped ? Math.ceil(n / rows) : n;
      for (let k = 0; k <= 2 * Math.ceil((ymax - ymin) / STEP) + 2; k++) {
        const off = k === 0 ? 0 : (k % 2 === 1 ? -1 : 1) * Math.ceil(k / 2) * STEP;
        const top = cy - height / 2 + off;
        if (top - pad < ymin || top + height + pad > ymax) continue;
        const placed: Pt[] = [];
        let i = 0;
        for (let r = 0; r < rows && i < n; r++) {
          const y = top + r * (h + GAP_Y);
          const a = chord(area, y - pad);
          const b = chord(area, y + h + pad);
          if (!a || !b) continue;
          const lo = Math.max(a[0], b[0]) + pad;
          const hi = Math.min(a[1], b[1]) - pad;
          let used = 0;
          let m = 0;
          while (i + m < n && m < cap) {
            const next = used + (m ? GAP_X : 0) + (widths[i + m] as number);
            if (next > hi - lo) break;
            used = next;
            m++;
          }
          let x = (lo + hi) / 2 - used / 2;
          for (let j = 0; j < m; j++) {
            placed.push({ x, y });
            x += (widths[i + j] as number) + GAP_X;
          }
          i += m;
        }
        if (i === n) return placed;
      }
    }
  return null;
}

// ---- node makers -----------------------------------------------------------------------------------------------------------

type TextExtra = {
  anchor?: TextNode['anchor'];
  weight?: TextNode['weight'];
  role?: Role;
  label?: string;
  title?: string;
  term?: string | undefined;
};
const text = (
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
const middleOf = (cy: number, size: number) => cy + ((ASCENT - DESCENT) / 2) * size;

/** The term of a graha id: the Western ids for the seven planets and the two nodes (a local map: `BODY_TERM` is the Western payload's). */
const GRAHA_TERM: Readonly<Record<string, readonly [string, string]>> = {
  sun: ['planet', 'sun'],
  moon: ['planet', 'moon'],
  mars: ['planet', 'mars'],
  mercury: ['planet', 'mercury'],
  jupiter: ['planet', 'jupiter'],
  venus: ['planet', 'venus'],
  saturn: ['planet', 'saturn'],
  rahu: ['point', 'north-node'],
  ketu: ['point', 'south-node'],
};
const grahaTerm = (body: string) => {
  const pair = Object.hasOwn(GRAHA_TERM, body) ? GRAHA_TERM[body] : undefined;
  return pair ? termProp(pair[0], pair[1]) : {};
};

// ---- the builders --------------------------------------------------------------------------------------------------------------

/** The sizes of the abbreviations by density; a crowded box steps the whole picture down through `SCALES`. */
const BASE_SIZE: Readonly<Record<Density, number>> = { glyphs: 20, labelled: 17, full: 15 };
const SCALES = [1, 0.85, 0.72, 0.6] as const;
const NUMERAL = 12;
const ASC_SIZE = 11;
const NAME_SIZE = 10;
/** The reserved depth from a North region's inner vertex: the numeral, then (house 1) the word `Asc`. */
const NUMERAL_AT = 22;
const ASC_AT = 41;
const RESERVE_NUMERAL = 36;
const RESERVE_ASC = 53;

type Region = {
  /** House (North) or sign (South). */
  id: number;
  box: VedicBox;
  key: string;
  frame: SceneNode;
  /** Where the grahas may go. */
  area: Pt[];
  pad: number;
  numeral: TextNode | null;
  asc: GroupNode | null;
  name: TextNode | null;
};

/** The twelve boxes by sign, or null when the input is not twelve boxes of signs 1 to 12 once each (or has two Ascendants). */
function bySign(input: VedicSquareInput): Map<number, VedicBox> | null {
  const map = new Map<number, VedicBox>();
  for (const b of input?.boxes ?? [])
    if (Number.isInteger(b.sign) && b.sign >= 1 && b.sign <= 12 && !map.has(b.sign))
      map.set(b.sign, b);
  if (map.size !== 12 || input.boxes.length !== 12) return null;
  if ([...map.values()].filter((b) => b.ascendant).length > 1) return null;
  return map;
}

type Dim = { g: VedicGrahaMark; abbr: string; w: number; h: number; line1: number; abbrW: number };

/** The North picture, or null when there is no Ascendant box (the picture is drawn from it) or the input is not twelve boxes. */
export function buildVedicNorthScene(
  input: VedicSquareInput,
  options: VedicSceneOptions,
): Scene | null {
  return styled(options.style, () => build('north', input, options));
}
/** The South picture, with the Ascendant marked when a box has it. Null only when the input is not twelve boxes. */
export function buildVedicSouthScene(
  input: VedicSquareInput,
  options: VedicSceneOptions,
): Scene | null {
  return styled(options.style, () => build('south', input, options));
}

function build(
  layout: 'north' | 'south',
  input: VedicSquareInput,
  options: VedicSceneOptions,
): Scene | null {
  const boxes = bySign(input);
  if (!boxes) return null;
  const ascBox = [...boxes.values()].find((b) => b.ascendant);
  if (layout === 'north' && !ascBox) return null;
  // A style's words (`vedic.asc`, `vedic.retrograde`, `vedic.graha.<id>`) over the caller's.
  const S = withLabels(options.strings, 'vedic', options.style?.labels);
  const L = layoutOf(options.style);
  const density = options.density ?? (L.density as Density | undefined) ?? 'labelled';
  const showNumerals = density !== 'glyphs';
  const showAsc = showNumerals && ascBox !== undefined;
  const showR = showNumerals;
  const full = density === 'full';
  // A divisional chart has no degree in its boxes (the block holds the sign only): no room is kept for one.
  const degrees =
    full && [...boxes.values()].some((b) => b.grahas.some((g) => Number.isFinite(g.degree)));
  const ns = `vedic.${layout}`;
  const ascSign = ascBox?.sign ?? 1;

  // The regions in the order they are read: houses 1 to 12 (North) or signs 1 to 12 (South).
  const regions: Region[] = Array.from({ length: 12 }, (_, i) => {
    const id = i + 1;
    const sign = layout === 'north' ? vedicSignInHouse(ascSign, id) : id;
    const box = boxes.get(sign) as VedicBox;
    const key = `${ns}.box.${id}`;
    const label = String(sign);
    if (layout === 'north') {
      const verts = VEDIC_NORTH_HOUSES[i] as readonly Q[];
      const poly = verts.map(pt);
      // The inner vertex (the centre for a kite, the right angle for a corner triangle) and the axis towards the middle of the region.
      const inner = (
        verts.length === 4 ? P.O : verts.find((v) => v[0] % 2 === 1 && v[1] % 2 === 1)
      ) as Q;
      const mid = [
        verts.reduce((s, v) => s + v[0], 0) / verts.length,
        verts.reduce((s, v) => s + v[1], 0) / verts.length,
      ];
      const ux = Math.sign(Math.round(((mid[0] as number) - inner[0]) * 100));
      const uy = Math.sign(Math.round(((mid[1] as number) - inner[1]) * 100));
      const at = pt(inner);
      const isAsc = box.ascendant === true;
      const reserve = showNumerals ? (showAsc && isAsc ? RESERVE_ASC : RESERVE_NUMERAL) : 0;
      const area = reserve ? clipHalf(poly, ux, uy, ux * at.x + uy * at.y + reserve) : poly;
      const frame: SceneNode = {
        type: 'path',
        key: `${key}.frame`,
        role: 'cell',
        d: `${poly.map((p, j) => `${j ? 'L' : 'M'}${round2(p.x)} ${round2(p.y)}`).join('')}Z`,
        tone: 'line.strong',
        fill: 'face',
        width: 1.5,
      };
      const numeral = showNumerals
        ? text(
            `${key}.sign`,
            label,
            at.x + ux * NUMERAL_AT,
            middleOf(at.y + uy * NUMERAL_AT, NUMERAL),
            NUMERAL,
            'muted',
            { anchor: 'middle', role: 'number' },
          )
        : null;
      const asc =
        showAsc && isAsc
          ? group(
              `${ns}.mark.asc`,
              [
                text(
                  `${ns}.mark.asc.name`,
                  S.asc,
                  at.x + ux * ASC_AT,
                  middleOf(at.y + uy * ASC_AT, ASC_SIZE),
                  ASC_SIZE,
                  'ink',
                  { anchor: 'middle', weight: 'bold', role: 'mark' },
                ),
              ],
              { role: 'mark', label: S.asc, ...termProp('angle', 'ascendant') },
            )
          : null;
      return { id, box, key, frame, area, pad: 4, numeral, asc, name: null };
    }
    const r = vedicSouthRect(id);
    const frame: SceneNode = {
      type: 'rect',
      key: `${key}.frame`,
      role: 'cell',
      x: r.x,
      y: r.y,
      w: r.w,
      h: r.h,
      tone: 'line.strong',
      fill: 'face',
      width: 1.5,
    };
    const named = full && box.name !== undefined;
    const area: Pt[] = [
      { x: r.x + 6, y: r.y + 26 },
      { x: r.x + r.w - 6, y: r.y + 26 },
      { x: r.x + r.w - 6, y: r.y + r.h - (named ? 20 : 6) },
      { x: r.x + 6, y: r.y + r.h - (named ? 20 : 6) },
    ];
    const numeral = showNumerals
      ? text(`${key}.sign`, label, r.x + r.w - 6, r.y + 8 + ASCENT * NUMERAL, NUMERAL, 'muted', {
          anchor: 'end',
          role: 'number',
        })
      : null;
    const asc =
      showAsc && box.ascendant === true
        ? group(
            `${ns}.mark.asc`,
            [
              line(
                `${ns}.mark.asc.stroke`,
                { x: r.x, y: r.y + 30 },
                { x: r.x + 30, y: r.y },
                'ink',
                2,
                { role: 'tick' },
              ),
              text(
                `${ns}.mark.asc.name`,
                S.asc,
                r.x + 34,
                r.y + 8 + ASCENT * ASC_SIZE,
                ASC_SIZE,
                'ink',
                { weight: 'bold', role: 'mark' },
              ),
            ],
            { role: 'mark', label: S.asc, ...termProp('angle', 'ascendant') },
          )
        : null;
    const name = named
      ? text(`${key}.name`, box.name as string, r.x + r.w / 2, r.y + r.h - 8, NAME_SIZE, 'muted', {
          anchor: 'middle',
          role: 'name',
        })
      : null;
    return { id, box, key, frame, area, pad: 0, numeral, asc, name };
  });

  // The grahas: a block each (abbreviation, then `R` after it, and the whole degree under it at `full`), packed per region,
  // the whole picture stepping down in size until every region holds its blocks.
  const abbrOf = (body: string) =>
    Object.hasOwn(S.graha, body) ? S.graha[body as VedicGraha] : body;
  let blocks: { dims: Dim[]; at: Pt[]; sz: number; rs: number; ds: number }[] | null = null;
  for (const scale of SCALES) {
    const sz = round2(BASE_SIZE[density] * scale);
    const rs = round2(sz * 0.72);
    const ds = round2(sz * 0.73);
    const h = sz * (ASCENT + DESCENT) + (degrees ? 3 + ds * (ASCENT + DESCENT) : 0);
    const tried: { dims: Dim[]; at: Pt[]; sz: number; rs: number; ds: number }[] = [];
    for (const region of regions) {
      const dims: Dim[] = region.box.grahas.map((g) => {
        const abbr = abbrOf(g.body);
        const abbrW = vedicSpan(abbr, sz);
        const line1 = abbrW + (showR && g.retrograde ? 1.5 + vedicSpan(S.retrograde, rs) : 0);
        const degW =
          full && Number.isFinite(g.degree) ? vedicSpan(`${Math.trunc(g.degree)}°`, ds) : 0;
        return { g, abbr, w: Math.max(line1, degW), h, line1, abbrW };
      });
      const at = pack(
        region.area,
        dims.map((d) => d.w),
        h,
        region.pad,
      );
      if (!at) break;
      tried.push({ dims, at, sz, rs, ds });
    }
    if (tried.length === 12) {
      blocks = tried;
      break;
    }
  }
  // shortcut: a style label near its 40-character limit in a crowded box can fit at no step, and the picture is then null (the export says it cannot be drawn); shorten the label, or let the abbreviation shrink alone if a pack needs it.
  if (!blocks) return null;

  const rel: Relations = new Map();
  const gridNodes: SceneNode[] = [];
  const signNodes: SceneNode[] = [];
  const angleNodes: SceneNode[] = [];
  const bodyNodes: SceneNode[] = [];
  const retroNodes: SceneNode[] = [];
  const degreeNodes: SceneNode[] = [];
  const facts: string[] = [];
  regions.forEach((region, ri) => {
    const placed = blocks?.[ri] as NonNullable<typeof blocks>[number];
    gridNodes.push(
      group(region.key, [region.frame], {
        role: 'cell',
        label: String(region.box.sign),
        ...(region.box.name !== undefined ? { title: region.box.name } : {}),
      }),
    );
    if (region.numeral) {
      signNodes.push(region.numeral);
      relate(rel, region.key, region.numeral.key);
    }
    if (region.name) {
      signNodes.push(region.name);
      relate(rel, region.key, region.name.key);
    }
    if (region.asc) {
      angleNodes.push(region.asc);
      relate(rel, region.key, region.asc.key);
    }
    placed.dims.forEach((d, i) => {
      const at = placed.at[i] as Pt;
      const id = `${ns}.body.${d.g.body}`;
      const baseline = at.y + ASCENT * placed.sz;
      const x1 = at.x + (d.w - d.line1) / 2;
      const deg = Math.trunc(d.g.degree);
      const where = region.box.name ?? String(region.box.sign);
      const hasDegree = Number.isFinite(d.g.degree);
      bodyNodes.push(
        group(
          id,
          [
            text(`${id}.name`, d.abbr, x1 + d.abbrW / 2, baseline, placed.sz, 'ink', {
              anchor: 'middle',
              role: 'name',
            }),
          ],
          {
            role: 'body',
            label: d.abbr,
            title: hasDegree ? `${d.abbr} ${deg}° ${where}` : `${d.abbr} ${where}`,
            ...grahaTerm(d.g.body),
          },
        ),
      );
      relate(rel, region.key, id);
      if (showR && d.g.retrograde) {
        const rk = `${ns}.mark.retro.${d.g.body}`;
        retroNodes.push(
          text(rk, S.retrograde, x1 + d.abbrW + 1.5, baseline, placed.rs, 'ink', {
            role: 'mark',
            label: S.retrograde,
            ...termProp('motion', 'retrograde'),
          }),
        );
        relate(rel, id, rk);
      }
      if (full && hasDegree) {
        const dk = `${id}.degree`;
        degreeNodes.push(
          text(
            dk,
            `${deg}°`,
            at.x + d.w / 2,
            at.y + placed.sz * (ASCENT + DESCENT) + 3 + ASCENT * placed.ds,
            placed.ds,
            'muted',
            { anchor: 'middle', role: 'number' },
          ),
        );
        relate(rel, id, dk);
      }
      facts.push(
        `${d.abbr}${hasDegree ? ` ${deg}°` : ''} ${where}${d.g.retrograde ? ` ${S.retrograde}` : ''}`,
      );
    });
  });
  gridNodes.push({
    type: 'rect',
    key: `${ns}.frame`,
    role: 'ring',
    x: VEDIC_FRAME.margin,
    y: VEDIC_FRAME.margin,
    w: VEDIC_FRAME.side,
    h: VEDIC_FRAME.side,
    tone: 'line.strong',
    width: 2.5,
  });

  // The note under a North picture whose houses are the equal ones: the boxes are whole signs. A divisional chart names its division in
  // a line of its own just under the frame (names and numbers only: the word, D and the number, the division's name).
  const division = options.division;
  const caption = division
    ? `${S.division} D${division.varga}${division.name ? `, ${division.name}` : ''}`
    : null;
  const captionLines = caption ? wrapText(caption, 12, 600) : [];
  const noteLines = layout === 'north' && input.equalHouses ? wrapText(S.bySign, 11, 600) : [];
  const lines = captionLines.length + noteLines.length;
  const height = lines ? 636 + 16 * lines + 8 : VEDIC_FRAME.size;
  const background: SceneNode[] = [
    {
      type: 'rect',
      key: `${ns}.background`,
      role: 'background',
      x: 0,
      y: 0,
      w: VEDIC_FRAME.size,
      h: height,
      tone: 'paper',
      fill: 'paper',
      width: 1,
    },
    ...captionLines.map((l, i) =>
      text(
        `${ns}.note.division.${i}`,
        l,
        VEDIC_FRAME.size / 2,
        636 + 16 * i + ASCENT * 12,
        12,
        'ink',
        {
          anchor: 'middle',
          role: 'summary',
        },
      ),
    ),
    ...noteLines.map((l, i) =>
      text(
        `${ns}.note.sign.${i}`,
        l,
        VEDIC_FRAME.size / 2,
        636 + 16 * (captionLines.length + i) + ASCENT * 11,
        11,
        'muted',
        {
          anchor: 'middle',
          role: 'summary',
        },
      ),
    ),
  ];
  applyLinks(
    [
      { name: 'grid', nodes: gridNodes },
      { name: 'signs', nodes: signNodes },
      { name: 'angles', nodes: angleNodes },
      { name: 'bodies', nodes: bodyNodes },
      { name: 'retrograde', nodes: retroNodes },
      { name: 'degrees', nodes: degreeNodes },
    ],
    rel,
  );
  const layers: Layer[] = [
    { name: 'background', nodes: background },
    { name: 'grid', nodes: gridNodes },
    { name: 'signs', nodes: signNodes },
    { name: 'angles', nodes: angleNodes },
    { name: 'bodies', nodes: bodyNodes },
    { name: 'retrograde', nodes: retroNodes },
    { name: 'degrees', nodes: degreeNodes },
  ];
  const base =
    layout === 'north'
      ? showNumerals
        ? S.northDesc
        : S.northDescPlain
      : showAsc
        ? S.southDesc
        : S.southDescNoAsc;
  const kindTitle = layout === 'north' ? S.northTitle : S.southTitle;
  const title = caption ? `${kindTitle}, ${caption}` : kindTitle;
  return makeScene({
    width: VEDIC_FRAME.size,
    height,
    title: options.label ? `${title}: ${options.label}` : title,
    desc: [caption ? `${caption}.` : '', base, facts.length ? `${facts.join('; ')}.` : '']
      .filter(Boolean)
      .join(' '),
    density,
    layers,
  });
}

// ---- the adapter -------------------------------------------------------------------------------------------------------------

export type VedicBoxes = {
  /** Null without the Ascendant (`lagna.status` is not `ok`): the North picture is not drawn then. */
  north: VedicSquareInput | null;
  /** The same boxes without the Ascendant mark when there is none. Null only for a payload whose rashi do not map to twelve signs. */
  south: VedicSquareInput | null;
};

/**
 * The twelve boxes of a stored payload. A graha is in the box of its `rashi` (a key of `labels.rashi`, whose twelve names are in the
 * order of the zodiac, so its place in that list is the sign number): never of its `house`, which follows the chosen house system.
 */
export function vedicBoxesOf(payload: VedicPayload): VedicBoxes {
  const none: VedicBoxes = { north: null, south: null };
  const names = payload?.labels?.rashi;
  const keys = names ? Object.keys(names) : [];
  if (keys.length !== 12) return none;
  const signOf = (key: string) => keys.indexOf(key) + 1;
  const boxes: { sign: number; grahas: VedicGrahaMark[]; ascendant?: true; name: string }[] =
    keys.map((k, i) => ({ sign: i + 1, grahas: [], name: names?.[k] ?? k }));
  for (const g of payload.grahas ?? []) {
    const s = signOf(g.rashi);
    if (!s) return none;
    (boxes[s - 1] as (typeof boxes)[number]).grahas.push({
      body: g.body,
      degree: g.degree,
      retrograde: g.retrograde === true,
    });
  }
  const equalHouses = payload.options?.house_system === 'equal';
  const south: VedicSquareInput = { boxes: boxes.map((b) => ({ ...b })), equalHouses };
  const lagna = payload.lagna;
  if (lagna?.status !== 'ok') return { north: null, south };
  const a = signOf(lagna.rashi);
  if (!a) return none;
  const withAsc: VedicSquareInput = {
    boxes: boxes.map((b) => (b.sign === a ? { ...b, ascendant: true as const } : { ...b })),
    equalHouses,
  };
  return { north: withAsc, south: withAsc };
}

// ---- the divisional charts (V-3) ----------------------------------------------------------------------------------------------

/** Why a division cannot be drawn: the block is off (no `vargas` key), the pack has no table, the set does not hold it, or the payload does not read. */
export type VedicDivisionReason = 'block_off' | 'not_in_pack' | 'not_held' | 'unreadable';
export type VedicDivisionBoxes =
  | {
      status: 'ok';
      /** Absent for the birth chart (`d1`): it is drawn with no division line, exactly as before. */
      division?: { varga: number; name?: string | undefined };
      boxes: VedicBoxes;
    }
  | { status: 'unavailable'; reason: VedicDivisionReason };

/**
 * The twelve boxes of a division of a stored payload. `d1` is the birth chart whatever the payload holds (the block may be off): the same
 * boxes `vedicBoxesOf` gives. Any other division is read from the `vargas` block only: its Ascendant column and its nine grahas, each a
 * sign key; a division the block does not hold is a typed reason, never the birth chart in its place. A graha has no degree and no
 * retrograde flag there (the block holds the sign only), so none is drawn. The place rule is the D1 one: without an Ascendant (the chart's
 * own, and the block's column) North is null and South has no Ascendant mark; nothing is invented.
 */
export function vedicDivisionBoxes(
  payload: VedicPayload,
  division: VedicDivision,
): VedicDivisionBoxes {
  const varga = vedicDivisionNumber(division);
  if (varga === 1) return { status: 'ok', boxes: vedicBoxesOf(payload) };
  const block = payload?.vargas;
  if (!block) return { status: 'unavailable', reason: 'block_off' };
  if (block.status !== 'ok') return { status: 'unavailable', reason: block.reason };
  const row = (block.rows ?? []).find((r) => r.varga === varga);
  if (!row) return { status: 'unavailable', reason: 'not_held' };
  const unreadable = { status: 'unavailable', reason: 'unreadable' } as const;
  const names = payload.labels?.rashi;
  const keys = names ? Object.keys(names) : [];
  if (keys.length !== 12) return unreadable;
  const signOf = (key: string) => keys.indexOf(key) + 1;
  const boxes: { sign: number; grahas: VedicGrahaMark[]; ascendant?: true; name: string }[] =
    keys.map((k, i) => ({ sign: i + 1, grahas: [], name: names?.[k] ?? k }));
  for (const g of payload.grahas ?? []) {
    const s = Object.hasOwn(row.grahas ?? {}, g.body) ? signOf(row.grahas[g.body]) : 0;
    if (!s) return unreadable;
    (boxes[s - 1] as (typeof boxes)[number]).grahas.push({
      body: g.body,
      degree: Number.NaN,
      retrograde: false,
    });
  }
  const picked = { varga, name: payload.labels?.vargas?.[String(varga)] };
  const south: VedicSquareInput = { boxes: boxes.map((b) => ({ ...b })), equalHouses: false };
  // The place rule, failing closed: the chart's own Ascendant, the block's and the division's must all be there.
  if (payload.lagna?.status !== 'ok' || block.lagna?.status !== 'ok' || row.lagna == null)
    return { status: 'ok', division: picked, boxes: { north: null, south } };
  const a = signOf(row.lagna);
  if (!a) return unreadable;
  const withAsc: VedicSquareInput = {
    boxes: boxes.map((b) => (b.sign === a ? { ...b, ascendant: true as const } : { ...b })),
    equalHouses: false,
  };
  return { status: 'ok', division: picked, boxes: { north: withAsc, south: withAsc } };
}
