// The Mesoamerican cycles picture (MM.D wave 3, docs/handoffs/mm-diagrams-status.md 3.1): ONE scene with THREE panels, from the civil date of birth.
//  - Panel A, the Tzolk'in as a table of its 260 positions: the 20 day signs are the ROWS (named, in the order of the count, from
//    `labels.day_signs`) and the 13 numbers are the COLUMNS; the cell of sign s and number k holds the one position p, 1 to 260, with
//    (p - 1) mod 20 = s - 1 and (p - 1) mod 13 = k - 1. ROWS for the signs because a name is a word and a row has the width for one (a column
//    of a 640 wide picture is 34 units, a row 70), and because 20 rows by 13 columns is taller than wide, which a phone shows without a
//    sideways scroll. The day of the date is told by a heavier outline of its cell AND the word "Date" beside its row; its thirteen-day
//    group (13 cells, one in each column, in 13 consecutive rows counted round from the first sign, so a group can wrap from row 20 to row 1)
//    by a dashed outline AND the word of the legend under the table. Never by hue.
//  - Panel B, the Haab as a ring of its 19 periods (18 of 20 days and the last of 5, `labels.haab_months`, named and numbered in the order of
//    the year), each segment as wide as its days, so the five-day period is a narrow one; the day of the date is a tick on its period, whose
//    outline is heavier, with the word "Date" and the day in the centre.
//  - Panel C, the Calendar Round as two rings, the Haab of 365 days outside and the Tzolk'in of 260 positions inside, with the two positions
//    of the date marked (a solid mark on the Tzolk'in ring, an open one on the Haab ring) and named in two cells beside them. The constants
//    18980 days = 52 Haab years = 73 Tzolk'in cycles are arithmetic facts of the table twin and are not drawn. Nothing is called a gear.
// Typed state (one calm frame with one sentence, nothing else of the chart): a payload stored before round R-3a5, which lacks `labels.day_signs`
// or `labels.haab_months` (`not_stored`: never a grid or a ring with unnamed parts). A payload whose lists are present but wrong (not 20 and
// 19 entries, a key twice) or whose date and signs do not agree is not drawn at all (null). A 29 February is an ordinary date here: the Dreamspell
// count, which has the leap-day state, is not read.
//
// WHAT IT READS (the server's gates rely on this list; the adapter `mesoamericanCyclesOf` is the ONLY door between the payload and the picture
// and its table twin, and it picks field by field, never spreading the payload): `payload.tzolkin.{number, sign}`, `payload.haab.{day, month}`,
// `payload.thirteen_day_group.{index, day}`, `payload.options.correlation`, `payload.labels.day_signs[{key, name}]` and
// `payload.labels.haab_months[{key, name}]`. It reads no place, no time of birth and no gender (the provider reads the civil date only), no
// `long_count`, no `calendar_round` (the pair is the two fields above), no `year_bearer`, no `lord_of_night`, no `aztec`, no `dreamspell`, no
// `kiche` name, no `labels.maya`, `labels.nahuatl`, `labels.haab`, `labels.lords` or `labels.dreamspell`, no `library` and no `pack`.
//
// Names and numbers only (P2): nothing says what a position, a sign, a period or a cycle means; "position n of 260" is the traditional count's
// word, and "kin" belongs to the Dreamspell panel of the birth picture, which this picture does not draw. Neutral tones only: every cell and
// every period has the same tone and stroke; the date is told by a heavier outline of the tone `ink`, a dash for its group and the words, never by
// hue. No new tone, role, layer name, glyph or node type. No text, label or description holds a run of digits with separators (the 260 positions
// are never listed in a text). Keys are language independent and index based: `meso.cycles.tzolkin.<position>` for a cell, `meso.cycles.sign.<s>`,
// `meso.cycles.number.<k>`, `meso.cycles.haab.<period>`, `meso.cycles.round.*`; children continue their cell's key with a dot. The term ids are
// `meso:*` ids of the closed list that the birth picture's kind owns (`terms.ts`): no id is added.
import type { I18nName } from '../providers/chart-data.js';
import type { MesoamericanPayload } from '../providers/mesoamerican.js';
import { wrapText } from './header.js';
import { mesoamericanSpan, mesoamericanTextBox } from './mesoamerican-birth.js';
import {
  type MesoamericanCyclesStrings,
  mesoamericanCyclesWords,
} from './mesoamerican-cycles-strings.js';
import {
  type Density,
  type Layer,
  makeScene,
  type Role,
  type Scene,
  type SceneNode,
  type TextNode,
} from './scene.js';
import { type ChartStyle, layoutOf, styled } from './style.js';
import { type MesoamericanBirthTerm, termProp } from './terms.js';
import type { Tone } from './tones.js';
import {
  applyLinks,
  circle,
  group,
  line,
  type Relations,
  relate,
  round2,
  scriptOf,
} from './western-parts.js';

// ---- the closed lists ---------------------------------------------------------------------------------------------------------------

/** The families of node keys the picture uses (a key is one of these or one of these + `.` + more). A test holds every key to the list. */
export const MESOAMERICAN_CYCLES_MARKS = [
  'meso.cycles.background',
  'meso.cycles.panel',
  'meso.cycles.caption',
  'meso.cycles.correlation',
  'meso.cycles.axis',
  'meso.cycles.number',
  'meso.cycles.sign',
  'meso.cycles.tzolkin',
  'meso.cycles.date',
  'meso.cycles.legend',
  'meso.cycles.haab',
  'meso.cycles.tick',
  'meso.cycles.centre',
  'meso.cycles.note',
  'meso.cycles.round',
  'meso.cycles.state',
] as const;

/**
 * The names of the glossary terms of the picture, namespace `meso`: ids that already exist (the kind `mesoamerican-birth` owns them in
 * `terms.ts`). No id names a day sign or a period; none is new.
 */
export const MESOAMERICAN_CYCLES_TERM_NAMES = [
  'tzolkin',
  'haab',
  'calendar-round',
  'thirteen-day-group',
  'correlation',
] as const satisfies readonly MesoamericanBirthTerm[];
export type MesoamericanCyclesTermName = (typeof MESOAMERICAN_CYCLES_TERM_NAMES)[number];
/**
 * The term ids of the picture, as strings: `meso:tzolkin` on the cells of the table and its caption, `meso:haab` on the periods, their caption
 * and the Haab cell of the Round, `meso:calendar-round` on the caption of the Round, `meso:thirteen-day-group` on the legend of the dashed
 * outline and `meso:correlation` on the correlation.
 */
export const MESOAMERICAN_CYCLES_TERMS: readonly string[] = MESOAMERICAN_CYCLES_TERM_NAMES.map(
  (n) => `meso:${n}`,
);
const term = (name: MesoamericanCyclesTermName) => termProp('meso', name);

// ---- the input ---------------------------------------------------------------------------------------------------------------------

/** Why the picture is one frame with a sentence. */
export type MesoamericanCyclesState = 'not_stored';

/** A key of the pack with its name already picked in the file's language. */
export type MesoamericanCyclesName = { key: string; name: string };

/** The cycles as the picture reads them: names already picked in the file's language, or the typed state. */
export type MesoamericanCyclesInput =
  | { kind: 'state'; reason: MesoamericanCyclesState }
  | {
      kind: 'cycles';
      /** The Julian day number of 0.0.0.0.0, as the payload's options hold it (584283, 584285 or 584286 in the built-in pack). */
      correlation: number;
      /** The 20 day signs in the order of the count: the position of an entry, counted from 1, is the number of the sign. */
      signs: readonly MesoamericanCyclesName[];
      /** The 19 periods in the order of the year, the five-day period last. */
      periods: readonly MesoamericanCyclesName[];
      /** The Tzolk'in day: the number 1 to 13, the sign 1 to 20 (a place in `signs`) and the position 1 to 260 in the count. */
      tzolkin: { number: number; sign: number; position: number };
      /** The thirteen-day group of the date: 1 to 20, and the day 1 to 13 in it (the number of the Tzolk'in day). */
      group: { index: number; day: number };
      /** The Haab day: the day of the period (counted from 0) and the period 1 to 19 (a place in `periods`) and the position 1 to 365 in the year. */
      haab: { day: number; period: number; position: number };
    };

export type MesoamericanCyclesOptions = {
  /** Default `en`. Picks the words, and the names of the payload's labels. */
  language?: 'en' | 'zh-CN' | 'zh-TW';
  /** Overrides the words of `language` (the server passes the export words). */
  strings?: MesoamericanCyclesStrings;
  /** Default: the style's density, else `labelled`. `glyphs`: names and numbers only; `full` adds the axes and the days of each period. */
  density?: Density;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** The look (ADR-0075). Never changes a calculation. */
  style?: ChartStyle;
};

/** The range of a correlation constant in the pack (300000 to 1000000): a number of 6 or 7 digits, never a run the redactor could take for a phone number. */
const CORRELATION = { min: 300000, max: 1000000 } as const;
const isInt = (n: unknown, lo: number, hi: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi;
const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const own = (o: Record<string, unknown>, k: string): string | undefined =>
  Object.hasOwn(o, k) && typeof o[k] === 'string' ? (o[k] as string) : undefined;
/** One plain line whatever the payload holds (a stored payload is data), at most 24 characters. */
const clean = (s: string) =>
  Array.from(s.replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').trim())
    .slice(0, 24)
    .join('');

/** The name of a label in `language`: the language, then Simplified for Traditional, then English, then any other, then the key. */
function nameIn(n: I18nName | unknown, language: string, key: string): string {
  const pick = (): string | undefined => {
    if (typeof n === 'string') return n;
    if (!isObject(n)) return undefined;
    const zh = language.startsWith('zh') ? (own(n, 'zh-CN') ?? own(n, 'zh')) : undefined;
    return (
      own(n, language) ??
      zh ??
      own(n, 'en') ??
      Object.keys(n)
        .map((k) => own(n, k))
        .find((v) => v !== undefined)
    );
  };
  const s = clean(pick() ?? '');
  return s === '' ? clean(key) || key : s;
}

/** The list of `{ key, name }` of the payload, or null when it is not `length` entries, an entry is not one, or a key repeats. */
function namedList(
  list: unknown,
  length: number,
  language: string,
): MesoamericanCyclesName[] | null {
  if (!Array.isArray(list) || list.length !== length) return null;
  const out: MesoamericanCyclesName[] = [];
  for (const e of list as unknown[]) {
    if (!isObject(e) || typeof e.key !== 'string' || e.key === '') return null;
    out.push({ key: e.key, name: nameIn(e.name, language, e.key) });
  }
  return new Set(out.map((m) => m.key)).size === out.length ? out : null;
}

// ---- the arithmetic the builder, the twin and the tests share -----------------------------------------------------------------------------

/**
 * The position 1 to 260 of the cell of the sign row `s` (1 to 20) and the number column `k` (1 to 13): the one `p` with (p - 1) mod 20 = s - 1
 * and (p - 1) mod 13 = k - 1. Closed form of the Chinese remainder theorem: 40 is 0 mod 20 and 1 mod 13, 221 is 1 mod 20 and 0 mod 13.
 */
export const tzolkinCellPosition = (s: number, k: number): number =>
  ((40 * (k - 1) + 221 * (s - 1)) % 260) + 1;
/** The thirteen-day group 1 to 20 that holds the position `p` (1 to 260): the positions 13 * (g - 1) + 1 to 13 * g (`thirteen_day_group` of the payload). */
export const tzolkinGroupOfPosition = (p: number): number => Math.floor((p - 1) / 13) + 1;
/** The days of the period `i` (1 to 19) of the Haab: 20, and 5 for the last. */
export const haabPeriodDays = (i: number): number => (i === 19 ? 5 : 20);
/** The two angles (degrees clockwise from the top) the period `i` (1 to 19) spans: as wide as its days, in a ring of 365. */
export function haabPeriodArc(i: number): { a0: number; a1: number } {
  const a0 = (360 * 20 * (i - 1)) / 365;
  return { a0, a1: i === 19 ? 360 : (360 * 20 * i) / 365 };
}
/** The angle of the middle of the day of position `p` (1 to 365) in the ring of the Haab, and of position `p` (1 to 260) in the ring of the Tzolk'in. */
export const haabAngle = (p: number): number => (360 * (p - 0.5)) / 365;
export const tzolkinAngle = (p: number): number => (360 * (p - 0.5)) / 260;
/** The angle of the tick of the day `day` (from 0) of the period `i`: the middle of the day's slot of the segment. */
export function haabTickAngle(i: number, day: number): number {
  const { a0, a1 } = haabPeriodArc(i);
  return a0 + ((a1 - a0) * (day + 0.5)) / haabPeriodDays(i);
}

/**
 * The cycles of a stored payload as the picture reads it, the names picked in `language`. Null for a value that is not a Mesoamerican payload,
 * or whose fields or lists are not valid (a number or a sign outside its range, a Haab day past the end of its period, a position of the
 * group that does not agree with the number and the sign, a list that is not 20 or 19 entries or repeats a key, a sign or a period that is
 * not in its list). The typed state comes next: a payload stored before round R-3a5 (a list that is not there) is `not_stored`.
 */
export function mesoamericanCyclesOf(
  payload: MesoamericanPayload,
  language = 'en',
): MesoamericanCyclesInput | null {
  const tz: unknown = payload?.tzolkin;
  const hb: unknown = payload?.haab;
  const g: unknown = payload?.thirteen_day_group;
  const opt: unknown = payload?.options;
  if (!isObject(tz) || !isObject(hb) || !isObject(g)) return null;
  const correlation = isObject(opt) ? opt.correlation : undefined;
  if (!isInt(correlation, CORRELATION.min, CORRELATION.max)) return null;
  if (!isInt(tz.number, 1, 13) || typeof tz.sign !== 'string') return null;
  if (!isInt(hb.day, 0, 19) || typeof hb.month !== 'string') return null;
  if (!isInt(g.index, 1, 20) || !isInt(g.day, 1, 13)) return null;
  const labels: unknown = payload.labels;
  const L = isObject(labels) ? labels : {};
  // a list that is not there, or empty, is a payload stored before round R-3a5
  const stored = (x: unknown) => Array.isArray(x) && x.length > 0;
  if (!stored(L.day_signs) || !stored(L.haab_months))
    return { kind: 'state', reason: 'not_stored' };
  const signs = namedList(L.day_signs, 20, language);
  const periods = namedList(L.haab_months, 19, language);
  if (!signs || !periods) return null;
  const s = signs.findIndex((x) => x.key === tz.sign) + 1;
  const m = periods.findIndex((x) => x.key === hb.month) + 1;
  if (s === 0 || m === 0) return null;
  if (hb.day >= haabPeriodDays(m)) return null;
  const position = 13 * (g.index - 1) + g.day;
  // the sign, the number and the group must name one and the same position of the count
  if (tzolkinCellPosition(s, tz.number) !== position) return null;
  return {
    kind: 'cycles',
    correlation,
    signs,
    periods,
    tzolkin: { number: tz.number, sign: s, position },
    group: { index: g.index, day: g.day },
    haab: { day: hb.day, period: m, position: 20 * (m - 1) + hb.day + 1 },
  };
}

// ---- small things the builder and the twin share ----------------------------------------------------------------------------------------

const fill = (
  t: string,
  v: { n?: number; a?: string | number; b?: string; d?: number; e?: number },
) =>
  t
    .replaceAll('{n}', String(v.n ?? ''))
    .replaceAll('{a}', String(v.a ?? ''))
    .replaceAll('{b}', v.b ?? '')
    .replaceAll('{d}', String(v.d ?? ''))
    .replaceAll('{e}', String(v.e ?? ''));

/** `s` cut to the characters that run no wider than `max` at `size` (a name of a pack is data: a long one never leaves its box). */
function fit(s: string, size: number, max: number): string {
  let out = s;
  while (out.length > 1 && mesoamericanSpan(out, size) > max)
    out = Array.from(out).slice(0, -1).join('');
  return out;
}

// ---- geometry ----------------------------------------------------------------------------------------------------------------------

export const MESO_CYCLES_FRAME = {
  width: 640,
  left: 20,
  panelW: 600,
  innerX: 32,
  innerW: 576,
} as const;
/** The table of panel A: the 13 columns start at `x0`, the cells are `cellW` by `cellH`, the number heads stand on `headY` and the 20 rows start at `gridTop`. */
export const MESO_CYCLES_TABLE = {
  x0: 136,
  cellW: 34,
  cellH: 22,
  axisY: 58,
  headY: 74,
  gridTop: 82,
} as const;
/** The ring of panel B (the centre is `cx`, and `cy` is 176 below the top of the panel): angles run clockwise from the top. */
export const MESO_CYCLES_HAAB = {
  cx: 320,
  rOut: 132,
  rIn: 80,
  /** The radius the number of a period stands on, then its days (the density `full`), the ends of the tick and the anchor of a name. */
  number: 104,
  days: 88,
  tickIn: 121,
  tickOut: 140,
  label: 144,
} as const;
/** The two rings of panel C (the centre is `cx`, and `cy` is 170 below the top of the panel) and the two cells that name the positions. */
export const MESO_CYCLES_ROUND = {
  cx: 180,
  rHaab: 104,
  rTzolkin: 68,
  marker: 6,
  /** Where the number of the Haab position stands (outside) and the number of the Tzolk'in position (inside). */
  outer: 122,
  inner: 48,
  entryX: 340,
  entryW: 268,
  entryH: 96,
} as const;

const A_TOP = 20;
const STEP_DEGREES = 3.5;
const GRID_ROWS = 20;
const GRID_COLUMNS = 13;

type Rect = { x: number; y: number; w: number; h: number };
type TextExtra = {
  anchor?: TextNode['anchor'];
  weight?: TextNode['weight'];
  role?: Role;
  term?: string;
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
  size,
  tone,
  anchor: extra.anchor ?? 'start',
  script: scriptOf(s),
  ...(extra.weight ? { weight: extra.weight } : {}),
  ...(extra.role ? { role: extra.role } : {}),
  ...(extra.term !== undefined ? { term: extra.term } : {}),
});

/** The point at `deg` (clockwise from the top) and radius `r` about (`cx`, `cy`). */
export const cyclesRingPoint = (
  cx: number,
  cy: number,
  r: number,
  deg: number,
): { x: number; y: number } => {
  const a = (deg * Math.PI) / 180;
  return { x: round2(cx + r * Math.sin(a)), y: round2(cy - r * Math.cos(a)) };
};
/** The path data of the segment of period `i` (1 to 19) of the ring about (`cx`, `cy`): the outer edge clockwise, then the inner edge back (arcs in steps of 3.5 degrees at most). */
export function haabPeriodPath(i: number, cx: number, cy: number): string {
  const { a0, a1 } = haabPeriodArc(i);
  const steps = Math.max(1, Math.ceil((a1 - a0) / STEP_DEGREES));
  const at = (r: number, k: number) => cyclesRingPoint(cx, cy, r, a0 + ((a1 - a0) * k) / steps);
  const ks = Array.from({ length: steps + 1 }, (_, k) => k);
  const pts = [
    ...ks.map((k) => at(MESO_CYCLES_HAAB.rOut, k)),
    ...ks.reverse().map((k) => at(MESO_CYCLES_HAAB.rIn, k)),
  ];
  return `${pts.map((p, k) => `${k === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join('')}Z`;
}

const sentenceOf = (reason: MesoamericanCyclesState, S: MesoamericanCyclesStrings): string =>
  reason === 'not_stored' ? S.notStored : S.notComputed;

// ---- the builder -------------------------------------------------------------------------------------------------------------------

/** The scene of a Mesoamerican payload, or null when it is not one, or its fields or lists are not valid. */
export function buildMesoamericanCyclesScene(
  payload: MesoamericanPayload,
  options: MesoamericanCyclesOptions = {},
): Scene | null {
  const input = mesoamericanCyclesOf(payload, options.language ?? 'en');
  return input ? buildMesoamericanCyclesInputScene(input, options) : null;
}

/** The scene of an input (null only where a style's own builder refuses it). */
export function buildMesoamericanCyclesInputScene(
  input: MesoamericanCyclesInput,
  options: MesoamericanCyclesOptions = {},
): Scene | null {
  return styled(options.style, () => build(input, options));
}

function build(input: MesoamericanCyclesInput, options: MesoamericanCyclesOptions): Scene {
  const S = options.strings ?? mesoamericanCyclesWords(options.language ?? 'en');
  const density =
    options.density ?? (layoutOf(options.style).density as Density | undefined) ?? 'labelled';
  const named = density !== 'glyphs';
  const full = density === 'full';
  const { left, panelW, innerX, innerW } = MESO_CYCLES_FRAME;
  const right = innerX + innerW;

  const grid: SceneNode[] = [];
  const cycles: SceneNode[] = [];
  const rel: Relations = new Map();
  const panels: Rect[] = [];
  const bold = { weight: 'bold' } as const;

  /** A drawn node that belongs to a cell: it lights with it. */
  const add = (cellKey: string, n: SceneNode) => {
    cycles.push(n);
    relate(rel, cellKey, n.key);
  };
  const frameOf = (key: string, r: Rect, width: number): SceneNode => ({
    type: 'rect',
    key: `${key}.frame`,
    role: 'cell',
    ...r,
    tone: 'line.strong',
    fill: 'face',
    width,
  });
  const finish = (desc: string): Scene => {
    const bottom = Math.max(...panels.map((p) => p.y + p.h));
    const height = bottom + 20;
    for (const [i, p] of panels.entries())
      grid.splice(i, 0, {
        type: 'rect',
        key: `meso.cycles.panel.${'abc'[i]}`,
        role: 'ring',
        ...p,
        tone: 'line.strong',
        width: 2.5,
      });
    const layers: Layer[] = [
      {
        name: 'background',
        nodes: [
          {
            type: 'rect',
            key: 'meso.cycles.background',
            role: 'background',
            x: 0,
            y: 0,
            w: MESO_CYCLES_FRAME.width,
            h: height,
            tone: 'paper',
            fill: 'paper',
            width: 1,
          },
        ],
      },
      { name: 'grid', nodes: grid },
      { name: 'cycles', nodes: cycles },
    ];
    applyLinks(layers, rel);
    return makeScene({
      width: MESO_CYCLES_FRAME.width,
      height,
      title: options.label ? `${S.title}: ${options.label}` : S.title,
      desc: [S.desc, desc].join(' '),
      density,
      layers,
    });
  };

  // The typed state: one frame, one sentence (wrapped), nothing else of the chart.
  if (input.kind === 'state') {
    const sentence = sentenceOf(input.reason, S);
    const lines = wrapText(sentence, 14, innerW - 40);
    const top = 56;
    const h = Math.max(96, 44 + lines.length * 20);
    const key = 'meso.cycles.state';
    if (named)
      cycles.push(
        text('meso.cycles.caption.a', S.title, innerX, A_TOP + 22, 12, 'muted', {
          ...bold,
          role: 'summary',
        }),
      );
    grid.push(
      group(key, [frameOf(key, { x: innerX, y: top, w: innerW, h }, 1.5)], {
        role: 'cell',
        label: sentence,
      }),
    );
    const first = top + h / 2 - ((lines.length - 1) * 20) / 2 + 5;
    for (const [i, l] of lines.entries())
      add(
        key,
        text(`${key}.text.${i + 1}`, l, innerX + innerW / 2, first + i * 20, 14, 'muted', {
          anchor: 'middle',
          role: 'summary',
        }),
      );
    panels.push({ x: left, y: A_TOP, w: panelW, h: top + h + 14 - A_TOP });
    return finish(`${sentence}${S.stop}`);
  }

  const T = MESO_CYCLES_TABLE;
  const H = MESO_CYCLES_HAAB;
  const R = MESO_CYCLES_ROUND;
  const tz = input.tzolkin;
  const hb = input.haab;
  const signName = (input.signs[tz.sign - 1] as MesoamericanCyclesName).name;
  const periodName = (input.periods[hb.period - 1] as MesoamericanCyclesName).name;
  const birthKey = `meso.cycles.tzolkin.${tz.position}`;
  const facts: string[] = [
    `${fill(S.tzolkinFact, { a: tz.number, b: signName, n: tz.position })}${S.stop}`,
    `${fill(S.haabFact, { a: hb.day, b: periodName, n: hb.position })}${S.stop}`,
    `${fill(S.groupOf, { n: input.group.index })}${S.stop}`,
    `${S.correlation} ${input.correlation}${S.stop}`,
  ];

  // ---- panel A: the table of the 260 positions ----
  const gridBottom = T.gridTop + GRID_ROWS * T.cellH;
  const gridRight = T.x0 + GRID_COLUMNS * T.cellW;
  const aBottom = gridBottom + 40;
  panels.push({ x: left, y: A_TOP, w: panelW, h: aBottom - A_TOP });
  if (named)
    cycles.push(
      text('meso.cycles.caption.a', S.tzolkin, innerX, A_TOP + 22, 12, 'muted', {
        ...bold,
        role: 'summary',
        ...term('tzolkin'),
      }),
    );
  // the correlation: a number at every density, and its word from `labelled`
  {
    const key = 'meso.cycles.correlation';
    const n = String(input.correlation);
    const kids: SceneNode[] = [
      text(`${key}.n`, n, right, A_TOP + 22, 12, 'ink', {
        anchor: 'end',
        ...bold,
        role: 'number',
      }),
    ];
    if (named)
      kids.push(
        text(
          `${key}.word`,
          S.correlation,
          right - mesoamericanSpan(n, 12) - 8,
          A_TOP + 22,
          11,
          'muted',
          { anchor: 'end', role: 'summary' },
        ),
      );
    cycles.push(
      group(key, kids, {
        role: 'summary',
        label: `${S.correlation} ${input.correlation}`,
        ...term('correlation'),
      }),
    );
  }
  if (full) {
    cycles.push(
      text(
        'meso.cycles.axis.number',
        S.number,
        T.x0 + (GRID_COLUMNS * T.cellW) / 2,
        T.axisY,
        10,
        'muted',
        {
          anchor: 'middle',
          role: 'summary',
        },
      ),
      text('meso.cycles.axis.sign', S.sign, innerX, T.headY, 10, 'muted', { role: 'summary' }),
    );
  }
  // the heads of the 13 columns
  for (let k = 1; k <= GRID_COLUMNS; k++) {
    const mine = k === tz.number;
    cycles.push(
      text(
        `meso.cycles.number.${k}`,
        String(k),
        T.x0 + (k - 0.5) * T.cellW,
        T.headY,
        11,
        mine ? 'ink' : 'muted',
        {
          anchor: 'middle',
          role: 'number',
          ...(mine ? bold : {}),
        },
      ),
    );
  }
  // the heads of the 20 rows: the number of the sign and its name
  for (let s = 1; s <= GRID_ROWS; s++) {
    const mine = s === tz.sign;
    const name = (input.signs[s - 1] as MesoamericanCyclesName).name;
    const key = `meso.cycles.sign.${s}`;
    const y = T.gridTop + (s - 1) * T.cellH + 15.5;
    cycles.push(
      group(
        key,
        [
          text(`${key}.n`, String(s), innerX + 16, y, 11, mine ? 'ink' : 'muted', {
            anchor: 'end',
            role: 'number',
            ...(mine ? bold : {}),
          }),
          text(`${key}.name`, fit(name, 12, T.x0 - 6 - (innerX + 24)), innerX + 24, y, 12, 'ink', {
            role: 'name',
            ...(mine ? bold : {}),
          }),
        ],
        { role: 'name', label: fill(S.signLabel, { n: s, a: name }) },
      ),
    );
  }
  // the 260 cells: every cell has the same frame, the same tone and the same size; the date and its group are told by the overlays
  for (let s = 1; s <= GRID_ROWS; s++)
    for (let k = 1; k <= GRID_COLUMNS; k++) {
      const p = tzolkinCellPosition(s, k);
      const key = `meso.cycles.tzolkin.${p}`;
      const r: Rect = {
        x: T.x0 + (k - 1) * T.cellW,
        y: T.gridTop + (s - 1) * T.cellH,
        w: T.cellW,
        h: T.cellH,
      };
      const isDate = p === tz.position;
      const inGroup = tzolkinGroupOfPosition(p) === input.group.index;
      const name = (input.signs[s - 1] as MesoamericanCyclesName).name;
      const label = fill(isDate ? S.cellDate : inGroup ? S.cellGroup : S.cellLabel, {
        n: p,
        a: k,
        b: name,
      });
      grid.push({
        ...group(key, [frameOf(key, r, 1)], { role: 'cell', label, ...term('tzolkin') }),
        data: { position: p, number: k, sign: s },
      });
      add(
        key,
        text(
          `${key}.n`,
          String(p),
          r.x + r.w / 2,
          r.y + (isDate ? 15.5 : 15),
          isDate ? 12 : 11,
          isDate || inGroup ? 'ink' : 'muted',
          { anchor: 'middle', role: 'number', ...(isDate ? bold : {}) },
        ),
      );
      if (isDate) {
        add(key, { type: 'rect', key: `${key}.mark`, role: 'mark', ...r, tone: 'ink', width: 3.5 });
        relate(rel, key, `meso.cycles.sign.${s}`);
        relate(rel, key, `meso.cycles.number.${k}`);
      } else if (inGroup)
        add(key, {
          type: 'rect',
          key: `${key}.group`,
          role: 'mark',
          ...r,
          tone: 'ink',
          width: 2,
          dash: [4, 2.5],
        });
      if (inGroup) relate(rel, key, 'meso.cycles.legend.group');
    }
  if (named) {
    // the word of the date, at the right of its row, and the key of the two outlines under the table
    const rowY = T.gridTop + (tz.sign - 1) * T.cellH + 15;
    add(
      birthKey,
      text('meso.cycles.date', S.date, gridRight + 6, rowY, 10, 'ink', {
        ...bold,
        role: 'summary',
      }),
    );
    const ly = gridBottom + 24;
    const keyOf = (id: string, swatch: SceneNode, word: TextNode, extra: { term?: string }) =>
      cycles.push(group(id, [swatch, word], { role: 'summary', label: word.text, ...extra }));
    keyOf(
      'meso.cycles.legend.date',
      {
        type: 'rect',
        key: 'meso.cycles.legend.date.swatch',
        role: 'mark',
        x: innerX,
        y: ly - 11,
        w: 24,
        h: 14,
        tone: 'ink',
        width: 3.5,
      },
      text('meso.cycles.legend.date.word', S.date, innerX + 34, ly, 11, 'ink', { role: 'summary' }),
      {},
    );
    const gx = innerX + 120;
    keyOf(
      'meso.cycles.legend.group',
      {
        type: 'rect',
        key: 'meso.cycles.legend.group.swatch',
        role: 'mark',
        x: gx,
        y: ly - 11,
        w: 24,
        h: 14,
        tone: 'ink',
        width: 2,
        dash: [4, 2.5],
      },
      text(
        'meso.cycles.legend.group.word',
        fill(S.groupOf, { n: input.group.index }),
        gx + 34,
        ly,
        11,
        'ink',
        { role: 'summary' },
      ),
      term('thirteen-day-group'),
    );
    relate(rel, birthKey, 'meso.cycles.legend.date');
    relate(rel, birthKey, 'meso.cycles.date');
  }

  // ---- panel B: the Haab as a ring of 19 periods ----
  const bTop = aBottom + 14;
  const cy = bTop + 176;
  const bBottom = cy + (full ? 192 : 170);
  panels.push({ x: left, y: bTop, w: panelW, h: bBottom - bTop });
  const hx = H.cx;
  if (named)
    cycles.push(
      text('meso.cycles.caption.b', S.haab, innerX, bTop + 22, 12, 'muted', {
        ...bold,
        role: 'summary',
        ...term('haab'),
      }),
    );
  const placed: ReturnType<typeof mesoamericanTextBox>[] = [];
  const apart = (a: (typeof placed)[number], b: (typeof placed)[number]) =>
    a.x1 <= b.x0 - 3 || b.x1 <= a.x0 - 3 || a.y1 <= b.y0 - 3 || b.y1 <= a.y0 - 3;
  const markKey = `meso.cycles.haab.${hb.period}`;
  input.periods.forEach((m, idx) => {
    const i = idx + 1;
    const key = `meso.cycles.haab.${i}`;
    const isDate = i === hb.period;
    const len = haabPeriodDays(i);
    const path = haabPeriodPath(i, hx, cy);
    const { a0, a1 } = haabPeriodArc(i);
    const mid = (a0 + a1) / 2;
    grid.push({
      ...group(
        key,
        [
          {
            type: 'path',
            key: `${key}.frame`,
            role: 'cell',
            d: path,
            tone: 'line.strong',
            fill: 'face',
            width: 1.5,
          },
        ],
        {
          role: 'cell',
          label: isDate
            ? fill(S.periodDate, { n: i, a: m.name, d: len, e: hb.day })
            : fill(S.periodLabel, { n: i, a: m.name, d: len }),
          ...term('haab'),
        },
      ),
      data: isDate ? { position: i, days: len, day: hb.day } : { position: i, days: len },
    });
    // the five-day period is a narrow one: its number is smaller and a little further out, so that it stays inside its segment
    const narrow = len < 20;
    const p = cyclesRingPoint(hx, cy, narrow ? H.number + 10 : H.number, mid);
    add(
      key,
      text(
        `${key}.n`,
        String(i),
        p.x,
        p.y + (narrow ? 3 : 4),
        narrow ? 8 : 10,
        isDate ? 'ink' : 'muted',
        {
          anchor: 'middle',
          role: 'number',
          ...(isDate ? bold : {}),
        },
      ),
    );
    if (full) {
      const d = cyclesRingPoint(hx, cy, H.days, mid);
      add(
        key,
        text(`${key}.days`, String(len), d.x, d.y + 3.5, 9, 'muted', {
          anchor: 'middle',
          role: 'number',
        }),
      );
    }
    // the name, outside the ring on the side it lies on, one step further out when it would touch a name already placed
    const sin = Math.sin((mid * Math.PI) / 180);
    const cos = Math.cos((mid * Math.PI) / 180);
    const anchor = Math.abs(sin) < 0.2 ? 'middle' : sin > 0 ? 'start' : 'end';
    // a name above or below the ring has the width of one period's arc (49 units) at most; one at the side has room
    const shown = fit(m.name, 12, anchor === 'middle' ? 46 : 120);
    let node: TextNode | undefined;
    for (let bump = 0; bump <= 1 && !node; bump++) {
      const at = cyclesRingPoint(hx, cy, H.label + 13 * bump, mid);
      const t = text(`${key}.name`, shown, at.x, at.y + 12 * (0.33 - 0.67 * cos), 12, 'ink', {
        anchor,
        role: 'name',
        ...(isDate ? bold : {}),
      });
      const box = mesoamericanTextBox(t);
      if (bump === 1 || placed.every((q) => apart(box, q))) {
        placed.push(box);
        node = t;
      }
    }
    add(key, node as TextNode);
    if (isDate) {
      // the heavier outline of the segment, drawn over the frames (a neighbour never covers it), and the tick of the day
      add(key, {
        type: 'path',
        key: `${key}.mark`,
        role: 'mark',
        d: path,
        tone: 'ink',
        width: 3.5,
      });
      const ang = haabTickAngle(i, hb.day);
      add(
        key,
        line(
          'meso.cycles.tick',
          cyclesRingPoint(hx, cy, H.tickIn, ang),
          cyclesRingPoint(hx, cy, H.tickOut, ang),
          'ink',
          3,
          { role: 'tick', cap: 'round' },
        ),
      );
    }
  });
  // the centre: the date and the position in the 365 of the year
  {
    const centre = (k: string, s: string, y: number, size: number, tone: Tone, extra: TextExtra) =>
      add(
        markKey,
        text(`meso.cycles.centre.${k}`, s, hx, cy + y, size, tone, { anchor: 'middle', ...extra }),
      );
    if (named) centre('word', S.date, -42, 10, 'muted', { role: 'summary' });
    centre('day', String(hb.day), named ? -8 : 4, 30, 'ink', { ...bold, role: 'number' });
    if (named) centre('name', fit(periodName, 14, 110), 14, 14, 'ink', { role: 'name' });
    centre(
      'position',
      named ? fill(S.positionOf365, { n: hb.position }) : String(hb.position),
      named ? 34 : 28,
      named ? 10 : 12,
      'muted',
      { role: 'number' },
    );
  }
  if (full)
    cycles.push(
      text('meso.cycles.note.days', S.daysNote, innerX, cy + 178, 11, 'muted', { role: 'summary' }),
    );

  // ---- panel C: the Calendar Round as two rings ----
  const cTop = bBottom + 14;
  const ry = cTop + 170;
  const cBottom = ry + 134 + 16;
  panels.push({ x: left, y: cTop, w: panelW, h: cBottom - cTop });
  if (named)
    cycles.push(
      text('meso.cycles.caption.c', S.calendarRound, innerX, cTop + 22, 12, 'muted', {
        ...bold,
        role: 'summary',
        ...term('calendar-round'),
      }),
    );
  cycles.push(
    circle('meso.cycles.round.ring.haab', { x: R.cx, y: ry }, R.rHaab, 'line.strong', 1.5, {
      role: 'ring',
    }),
    circle('meso.cycles.round.ring.tzolkin', { x: R.cx, y: ry }, R.rTzolkin, 'line.strong', 1.5, {
      role: 'ring',
    }),
  );
  // the 19 starts of a period on the outer ring, the 20 starts of a thirteen-day group on the inner one
  for (let i = 0; i < 19; i++) {
    const a = (360 * 20 * i) / 365;
    cycles.push(
      line(
        `meso.cycles.round.tick.haab.${i + 1}`,
        cyclesRingPoint(R.cx, ry, R.rHaab - 6, a),
        cyclesRingPoint(R.cx, ry, R.rHaab + 6, a),
        'line',
        1,
        { role: 'tick' },
      ),
    );
  }
  for (let g = 0; g < 20; g++) {
    const a = (360 * 13 * g) / 260;
    cycles.push(
      line(
        `meso.cycles.round.tick.tzolkin.${g + 1}`,
        cyclesRingPoint(R.cx, ry, R.rTzolkin - 6, a),
        cyclesRingPoint(R.cx, ry, R.rTzolkin + 6, a),
        'line',
        1,
        { role: 'tick' },
      ),
    );
  }
  const entry = (
    id: 'tzolkin' | 'haab',
    y: number,
    number: number,
    name: string,
    position: number,
    total: 260 | 365,
    caption: string,
    fact: string,
  ) => {
    const key = `meso.cycles.round.${id}`;
    const r: Rect = { x: R.entryX, y, w: R.entryW, h: R.entryH };
    grid.push({
      ...group(key, [frameOf(key, r, 1.5)], {
        role: 'cell',
        label: fact,
        ...term(id),
      }),
      data: { number, position },
    });
    // the same mark as on the ring: solid for the Tzolk'in, open for the Haab
    const mark = (k: string, c: { x: number; y: number }) =>
      circle(k, c, R.marker, 'ink', id === 'tzolkin' ? 1 : 2.5, {
        role: 'mark',
        fill: id === 'tzolkin' ? 'ink' : 'paper',
      });
    add(key, mark(`${key}.swatch`, { x: r.x + 22, y: y + 22 }));
    if (named)
      add(
        key,
        text(`${key}.caption`, caption, r.x + 38, y + 26, 12, 'muted', {
          ...bold,
          role: 'summary',
        }),
      );
    add(
      key,
      text(`${key}.n`, String(number), r.x + 14, y + 64, 26, 'ink', { ...bold, role: 'number' }),
    );
    add(
      key,
      text(
        `${key}.name`,
        fit(name, 20, R.entryW - 14 - mesoamericanSpan(String(number), 26) - 8 - 12),
        r.x + 14 + mesoamericanSpan(String(number), 26) + 8,
        y + 64,
        20,
        'ink',
        { role: 'name' },
      ),
    );
    add(
      key,
      text(
        `${key}.position`,
        named
          ? fill(total === 260 ? S.positionOf260 : S.positionOf365, { n: position })
          : String(position),
        r.x + 14,
        y + 86,
        named ? 12 : 14,
        'muted',
        { role: 'number' },
      ),
    );
    // the mark on its ring and the number beside it
    const ring = id === 'tzolkin' ? R.rTzolkin : R.rHaab;
    const ang = id === 'tzolkin' ? tzolkinAngle(position) : haabAngle(position);
    const m = cyclesRingPoint(R.cx, ry, ring, ang);
    add(key, mark(`${key}.marker`, m));
    const at = cyclesRingPoint(R.cx, ry, id === 'tzolkin' ? R.inner : R.outer, ang);
    add(
      key,
      text(`${key}.at`, String(position), at.x, at.y + 3.5, 10, 'ink', {
        anchor: 'middle',
        ...bold,
        role: 'number',
      }),
    );
  };
  entry(
    'tzolkin',
    ry - R.entryH - 8,
    tz.number,
    signName,
    tz.position,
    260,
    S.tzolkin,
    fill(S.tzolkinFact, { a: tz.number, b: signName, n: tz.position }),
  );
  entry(
    'haab',
    ry + 8,
    hb.day,
    periodName,
    hb.position,
    365,
    S.haab,
    fill(S.haabFact, { a: hb.day, b: periodName, n: hb.position }),
  );
  return finish(facts.join(' '));
}

// ---- the table twin ----------------------------------------------------------------------------------------------------------------

/** One table of the twin: every cell one number or one word, never two numbers. */
export type MesoamericanCyclesTable = {
  id: 'date' | 'tzolkin' | 'haab' | 'constants' | 'state';
  head: string[];
  rows: string[][];
};

/** The Calendar Round in days, in Haab years and in Tzolk'in cycles: 52 * 365 = 73 * 260 = 18980 (arithmetic facts, not drawn). */
export const CALENDAR_ROUND = { days: 18980, haabYears: 52, tzolkinCycles: 73 } as const;

/**
 * The rows the picture draws, from the same input and in its order: the date (its two positions and its group), the 20 rows of the table of
 * positions with the sign's number and name, the 19 periods with their days and the one of the date marked, and the constants of the Calendar
 * Round. The words are `S` (default English).
 */
export function mesoamericanCyclesRows(
  input: MesoamericanCyclesInput,
  S: MesoamericanCyclesStrings = mesoamericanCyclesWords('en'),
): MesoamericanCyclesTable[] {
  if (input.kind === 'state')
    return [{ id: 'state', head: [S.notComputed], rows: [[sentenceOf(input.reason, S)]] }];
  const tz = input.tzolkin;
  const hb = input.haab;
  return [
    {
      id: 'date',
      head: [
        S.tzolkinNumber,
        S.tzolkinSign,
        S.position260,
        S.groupHead,
        S.haabDay,
        S.haabPeriod,
        S.position365,
        S.correlation,
      ],
      rows: [
        [
          String(tz.number),
          (input.signs[tz.sign - 1] as MesoamericanCyclesName).name,
          String(tz.position),
          String(input.group.index),
          String(hb.day),
          (input.periods[hb.period - 1] as MesoamericanCyclesName).name,
          String(hb.position),
          String(input.correlation),
        ],
      ],
    },
    {
      id: 'tzolkin',
      head: [
        S.signNumber,
        S.sign,
        ...Array.from({ length: GRID_COLUMNS }, (_, k) => String(k + 1)),
      ],
      rows: input.signs.map((sign, s) => [
        String(s + 1),
        sign.name,
        ...Array.from({ length: GRID_COLUMNS }, (_, k) =>
          String(tzolkinCellPosition(s + 1, k + 1)),
        ),
      ]),
    },
    {
      id: 'haab',
      head: [S.position, S.period, S.days, S.date],
      rows: input.periods.map((m, i) => [
        String(i + 1),
        m.name,
        String(haabPeriodDays(i + 1)),
        i + 1 === hb.period ? S.date : '',
      ]),
    },
    {
      id: 'constants',
      head: [S.roundDays, S.haabYears, S.tzolkinCycles],
      rows: [
        [
          String(CALENDAR_ROUND.days),
          String(CALENDAR_ROUND.haabYears),
          String(CALENDAR_ROUND.tzolkinCycles),
        ],
      ],
    },
  ];
}
