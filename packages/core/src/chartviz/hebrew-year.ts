// The Hebrew year picture (MM.D wave 2, docs/handoffs/mm-diagrams-status.md 3.5): ONE scene with up to TWO panels.
//  - Panel A: a ring of the months of the year of the date in the order of the calendar (12 in a common year, which has `adar`, and 13 in a
//    leap year, which has `adar-i` and `adar-ii`), each segment named. The month of the date is told by a heavier outline of its segment
//    AND the word "Date" in it (and a bold name); the day of the month is a small tick on that segment, at the middle of the day's slot
//    ((day - 0.5) / the length of the month, so the first day starts at the start of the segment and the last ends at its end). The centre
//    holds the day, the month, the year and the word leap or common.
//  - Panel B, ONLY when `omer` is a day of the count: a 7 by 7 grid of the 49 days, a row for each week and a column for each day of the
//    week, the rows and columns named by the seven sefirot of the payload. The SPEC rule (12.10): day n is the sefirah at position
//    ((n - 1) mod 7) + 1 she-be the sefirah at position ceil(n / 7), so the column of day n is its day of the week and the row its week.
//    The day of the date is told by a heavier outline AND the word "Date", and its pairing is written under the grid from `labels.omer`.
//    With `omer` null there is no panel B and no empty grid.
// Typed states (one calm frame with one sentence, nothing else of the chart): `date` or `omer` is `{ reason: 'place_withheld' }` (a date that
// turns at sunset when the place may not leave: nothing is computed from the place and no ring is guessed from the date), a `time_needed`
// answer, a payload stored before round R-3b3 (no `labels.year_months`, or no `labels.sefirot` while `omer` is a day of the count: never a
// ring or a grid with unnamed parts), any other reason: "Not computed".
//
// WHAT IT READS (the server's place gate relies on this list; the adapter `hebrewYearOf` is the ONLY door between the payload and the picture
// and its table twin, and it picks field by field, never spreading the payload): `payload.date.{year, month, day, leap}`, `payload.omer`,
// `payload.labels.year_months[{key, name}]`, `payload.labels.sefirot[{key, name}]` and `payload.labels.omer.{key, inner, outer}`. It reads no
// `angel` and no `labels.angel` (the 72 names are not drawn), no `labels.months` (the name of the month of the date is in `year_months`), no
// `options`, no `library` and no `pack`. The month lengths come from the calendar's own arithmetic (`monthsOf(year)`), a function of
// `date.year` alone. Nothing here is drawn from the birth place: under `sunset` the place reaches the picture only through `date` and `omer`,
// and those are the typed state when the place may not leave.
//
// Names and numbers only (P2): nothing says what a month, a day of the count or a pairing means, and no festival or holiday is named. Neutral
// tones only: every month and every cell has the same tone and stroke; the date is told by a heavier outline of the tone `ink` and the word,
// never by hue. No new tone, role, layer name, glyph or node type. Names are never taken from the `he` spelling (no Hebrew letters are drawn).
// One number per text node; no label or description holds a run of digits with separators (the 49 days are never listed as numbers).
// Keys are language independent and index based: `hebrew.month.<position in the year>`, `hebrew.omer.<day of the count>`, `hebrew.omer.week.<w>`,
// `hebrew.omer.day.<d>`; children continue their cell's key with a dot. The term ids are the closed list `HEBREW_YEAR_TERMS` below (the
// guide `hebrew-glossary` serves them; `she-be` is a term of the guide that no mark of this picture carries).
import type { I18nName } from '../providers/chart-data.js';
import type { HebrewPayload } from '../providers/hebrew.js';
import { monthsOf } from '../providers/hebrew-calendar.js';
import { wrapText } from './header.js';
import { type HebrewYearStrings, hebrewYearWords } from './hebrew-year-strings.js';
import { mesoamericanSpan } from './mesoamerican-birth.js';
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
import { HEBREW_YEAR_TERM_NAMES, type HebrewYearTermName, termProp } from './terms.js';
import type { Tone } from './tones.js';
import {
  applyLinks,
  group,
  line,
  type Relations,
  relate,
  round2,
  scriptOf,
} from './western-parts.js';

// ---- the closed lists ---------------------------------------------------------------------------------------------------------------

/** The families of node keys the picture uses (a key is one of these or one of these + `.` + more). A test holds every key to the list. */
export const HEBREW_YEAR_MARKS = [
  'hebrew.background',
  'hebrew.panel',
  'hebrew.caption',
  'hebrew.month',
  'hebrew.tick',
  'hebrew.centre',
  'hebrew.note',
  'hebrew.omer',
  'hebrew.state',
] as const;

/** The names of the glossary terms of the picture, namespace `hebrew` (the guide `hebrew-glossary` serves them, with `she-be`): the closed list of `terms.ts`. */
export { HEBREW_YEAR_TERM_NAMES, type HebrewYearTermName };
/**
 * The term ids of the picture, as strings: `hebrew:month` on the month cells, `hebrew:leap-year` on the word of the centre,
 * `hebrew:omer` on the cells of the count, `hebrew:sefirah-pairing` on the names of the rows and columns and on the pairing of the day.
 */
export const HEBREW_YEAR_TERMS: readonly string[] = HEBREW_YEAR_TERM_NAMES.map(
  (n) => `hebrew:${n}`,
);
const term = (name: HebrewYearTermName) => termProp('hebrew', name);

// ---- the input ---------------------------------------------------------------------------------------------------------------------

/** Why the picture is one frame with a sentence. */
export type HebrewYearState = 'place_withheld' | 'time_needed' | 'not_stored' | 'not_computed';

/** A key of the pack with its name already picked in the file's language. */
export type HebrewYearName = { key: string; name: string };

/** The Hebrew year as the picture reads it: names already picked in the file's language, or the typed state. */
export type HebrewYearInput =
  | { kind: 'state'; reason: HebrewYearState }
  | {
      kind: 'year';
      /** The Hebrew year (anno mundi). */
      year: number;
      leap: boolean;
      /** The key of the month of the date: one of `months`. */
      month: string;
      /** 1 to 30. */
      day: number;
      /** The months of the year in the order of the calendar: 12, or 13 in a leap year. */
      months: readonly HebrewYearName[];
      /** The count, only when the date is a day of it. */
      omer: {
        /** 1 to 49. */
        day: number;
        /** The seven sefirot in the order of the weeks and of the days of a week. */
        sefirot: readonly HebrewYearName[];
        /** The pairing of the day as the payload names it (`labels.omer`), or null. */
        pairing: { key: string; inner: string; outer: string } | null;
      } | null;
    };

export type HebrewYearOptions = {
  /** Default `en`. Picks the words, and the names of the payload's labels. */
  language?: 'en' | 'zh-CN' | 'zh-TW';
  /** Overrides the words of `language` (the server passes the export words). */
  strings?: HebrewYearStrings;
  /** Default: the style's density, else `labelled`. `glyphs`: names and numbers only; `full` adds the number of months and the names of the axes of the count. */
  density?: Density;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** The look (ADR-0075). Never changes a calculation. */
  style?: ChartStyle;
};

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
const HEBREW_LETTERS = /[\u0590-\u05FF]/;

/** The name of a label in `language`: the language, then Simplified for Traditional, then English, then any other but the Hebrew spelling, then the key. */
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
        .filter((k) => k !== 'he')
        .map((k) => own(n, k))
        .find((v) => v !== undefined)
    );
  };
  const s = clean(pick() ?? '');
  return s === '' || HEBREW_LETTERS.test(s) ? clean(key) || key : s;
}

/** The list of `{ key, name }` of the payload, or null when an entry is not one or a key repeats. */
function namedList(list: readonly unknown[], language: string): HebrewYearName[] | null {
  const out: HebrewYearName[] = [];
  for (const e of list) {
    if (!isObject(e) || typeof e.key !== 'string' || e.key === '') return null;
    out.push({ key: e.key, name: nameIn(e.name, language, e.key) });
  }
  return new Set(out.map((m) => m.key)).size === out.length ? out : null;
}

const reasonOf = (x: unknown): string | undefined =>
  isObject(x) && typeof x.reason === 'string' ? x.reason : undefined;
const STATES: Readonly<Record<string, HebrewYearState>> = {
  place_withheld: 'place_withheld',
  time_needed: 'time_needed',
};

/** The length of the month `key` of the Hebrew year `year` (29 or 30), or null when the year has no such month. */
export function hebrewMonthDays(year: number, key: string): number | null {
  return monthsOf(year).find((m) => m.key === key)?.days ?? null;
}

/**
 * The year of a stored payload as the picture reads it, the names picked in `language`. Null for a value that is not a Hebrew payload, or
 * whose date, count or lists are not valid (a month the year lacks, a day past the end of its month, a list of the wrong length, a date and
 * a leap flag that disagree). The typed states are checked first and in this order: a reason in `date` or in `omer`; a list of months that
 * is not there (a payload stored before round R-3b3); the seven sefirot missing while `omer` is a day of the count. A current payload with
 * `omer: null` has `sefirot: null`, and that is valid.
 */
export function hebrewYearOf(payload: HebrewPayload, language = 'en'): HebrewYearInput | null {
  const date: unknown = payload?.date;
  const omer: unknown = payload?.omer;
  if (!isObject(date)) return null;
  const reason = reasonOf(date) ?? reasonOf(omer);
  if (reason !== undefined)
    return {
      kind: 'state',
      reason: Object.hasOwn(STATES, reason) ? (STATES[reason] as HebrewYearState) : 'not_computed',
    };
  const { year, month, day, leap } = date;
  if (!isInt(year, 1, 99999) || typeof month !== 'string' || !isInt(day, 1, 30)) return null;
  if (typeof leap !== 'boolean') return null;
  if (omer !== null && !isInt(omer, 1, 49)) return null;
  const labels: unknown = payload.labels;
  const L = isObject(labels) ? labels : {};
  const ym = L.year_months;
  const sf = L.sefirot;
  if (!Array.isArray(ym) || ym.length === 0) return { kind: 'state', reason: 'not_stored' };
  if (omer !== null && (!Array.isArray(sf) || sf.length === 0))
    return { kind: 'state', reason: 'not_stored' };

  const months = namedList(ym, language);
  if (!months || ![12, 13].includes(months.length) || leap !== (months.length === 13)) return null;
  if (!months.some((m) => m.key === month)) return null;
  const len = hebrewMonthDays(year, month);
  if (len === null || day > len) return null;
  let count: Extract<HebrewYearInput, { kind: 'year' }>['omer'] = null;
  if (omer !== null) {
    const sefirot = namedList(sf as unknown[], language);
    if (sefirot?.length !== 7) return null;
    const p = L.omer;
    count = {
      day: omer,
      sefirot,
      pairing:
        isObject(p) && typeof p.key === 'string'
          ? {
              key: p.key,
              inner: nameIn(p.inner, language, ''),
              outer: nameIn(p.outer, language, ''),
            }
          : null,
    };
  }
  return { kind: 'year', year, leap, month, day, months, omer: count };
}

// ---- small things the builder and the twin share ----------------------------------------------------------------------------------------

const fill = (
  t: string,
  v: { n?: number; a?: string; b?: string; d?: number; m?: string; y?: number },
) =>
  t
    .replaceAll('{n}', String(v.n ?? ''))
    .replaceAll('{a}', v.a ?? '')
    .replaceAll('{b}', v.b ?? '')
    .replaceAll('{d}', String(v.d ?? ''))
    .replaceAll('{m}', v.m ?? '')
    .replaceAll('{y}', String(v.y ?? ''));

/** The week (1 to 7, the row) and the day of the week (1 to 7, the column) of day `n` of the count. */
export const omerPlace = (n: number): { week: number; weekday: number } => ({
  week: Math.ceil(n / 7),
  weekday: ((n - 1) % 7) + 1,
});

const sentenceOf = (reason: HebrewYearState, S: HebrewYearStrings): string =>
  reason === 'place_withheld'
    ? S.placeWithheld
    : reason === 'not_stored'
      ? S.notStored
      : reason === 'time_needed'
        ? S.timeNeeded
        : S.notComputed;

type Year = Extract<HebrewYearInput, { kind: 'year' }>;
const pairingText = (S: HebrewYearStrings, inner: string, outer: string) =>
  fill(S.pairingName, { a: inner, b: outer });
const dateText = (S: HebrewYearStrings, i: Year, monthName: string) =>
  fill(S.dateFact, { d: i.day, m: monthName, y: i.year });
const monthOf = (i: Year) => i.months.findIndex((m) => m.key === i.month);

// ---- geometry ----------------------------------------------------------------------------------------------------------------------

export const HEBREW_FRAME = { width: 640, left: 20, panelW: 600, innerX: 32, innerW: 576 } as const;
/**
 * The ring: angles run clockwise from the top, month 1 starts at the top. The centre is the same at every density, so a month's box does
 * not depend on the density.
 */
export const HEBREW_RING = {
  cx: 320,
  cy: 196,
  rOut: 132,
  rIn: 80,
  /** The radius the number of a month stands on, the ends of the tick and the anchor of a month's name. */
  number: 104,
  tickIn: 121,
  tickOut: 140,
  label: 144,
} as const;
/** The grid of the count: the cells of 68 by 30 from x = 124; the names of the weeks stand to the left of it. */
export const HEBREW_GRID = { x0: 124, cellW: 68, cellH: 30 } as const;

const A_TOP = 20;
const STEP_DEGREES = 3.5;

/** The point at `deg` (clockwise from the top) and radius `r` of the ring. */
export const hebrewRingPoint = (r: number, deg: number): { x: number; y: number } => {
  const a = (deg * Math.PI) / 180;
  return {
    x: round2(HEBREW_RING.cx + r * Math.sin(a)),
    y: round2(HEBREW_RING.cy - r * Math.cos(a)),
  };
};
/** The vertices of the segment of month `i` (0 based) of `n`: the outer edge clockwise, then the inner edge back (arcs in steps of 3.5 degrees at most). */
function segmentPoints(i: number, n: number): { x: number; y: number }[] {
  const a0 = (360 * i) / n;
  const a1 = (360 * (i + 1)) / n;
  const steps = Math.max(1, Math.ceil((a1 - a0) / STEP_DEGREES));
  const at = (r: number, k: number) => hebrewRingPoint(r, a0 + ((a1 - a0) * k) / steps);
  const ks = Array.from({ length: steps + 1 }, (_, k) => k);
  return [
    ...ks.map((k) => at(HEBREW_RING.rOut, k)),
    ...ks.reverse().map((k) => at(HEBREW_RING.rIn, k)),
  ];
}
/** The path data of the segment of month `i` (0 based) of `n`. */
export function hebrewMonthPath(i: number, n: number): string {
  return `${segmentPoints(i, n)
    .map((p, k) => `${k === 0 ? 'M' : 'L'}${p.x} ${p.y}`)
    .join('')}Z`;
}
/** The box round the segment of month `i` (0 based) of `n`, in drawing units (a mark's hit area and where its tooltip sits). */
export function hebrewMonthBox(
  i: number,
  n: number,
): { x: number; y: number; w: number; h: number } {
  const pts = segmentPoints(i, n);
  const x = Math.min(...pts.map((p) => p.x));
  const y = Math.min(...pts.map((p) => p.y));
  return {
    x,
    y,
    w: round2(Math.max(...pts.map((p) => p.x)) - x),
    h: round2(Math.max(...pts.map((p) => p.y)) - y),
  };
}
/** The angle of the tick of `day` in month `i` (0 based) of `n` whose length is `length` days: the middle of the day's slot of the segment. */
export const hebrewTickAngle = (i: number, n: number, day: number, length: number): number =>
  (360 * i) / n + ((360 / n) * (day - 0.5)) / length;

type Rect = { x: number; y: number; w: number; h: number };
type TextExtra = { anchor?: TextNode['anchor']; weight?: TextNode['weight']; role?: Role };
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
});

// ---- the builder -------------------------------------------------------------------------------------------------------------------

/** The scene of a Hebrew payload, or null when it is not one, or its date, its count or its lists are not valid. */
export function buildHebrewYearScene(
  payload: HebrewPayload,
  options: HebrewYearOptions = {},
): Scene | null {
  const input = hebrewYearOf(payload, options.language ?? 'en');
  return input ? buildHebrewYearInputScene(input, options) : null;
}

/** The scene of an input. Null when the input is not a year the payload could hold. */
export function buildHebrewYearInputScene(
  input: HebrewYearInput,
  options: HebrewYearOptions = {},
): Scene | null {
  return styled(options.style, () => build(input, options));
}

function build(input: HebrewYearInput, options: HebrewYearOptions): Scene | null {
  const S = options.strings ?? hebrewYearWords(options.language ?? 'en');
  const density =
    options.density ?? (layoutOf(options.style).density as Density | undefined) ?? 'labelled';
  const named = density !== 'glyphs';
  const full = density === 'full';
  const { left, panelW, innerX, innerW } = HEBREW_FRAME;
  const { cx, cy } = HEBREW_RING;

  const grid: SceneNode[] = [];
  const cycles: SceneNode[] = [];
  const rel: Relations = new Map();
  const panels: Rect[] = [];

  /** A drawn node that belongs to a cell: it lights with it. */
  const add = (cellKey: string, n: SceneNode) => {
    cycles.push(n);
    relate(rel, cellKey, n.key);
  };
  const finish = (desc: string): Scene => {
    const bottom = Math.max(...panels.map((p) => p.y + p.h));
    const height = bottom + 20;
    for (const [i, p] of panels.entries())
      grid.splice(i, 0, {
        type: 'rect',
        key: `hebrew.panel.${i === 0 ? 'a' : 'b'}`,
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
            key: 'hebrew.background',
            role: 'background',
            x: 0,
            y: 0,
            w: HEBREW_FRAME.width,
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
      width: HEBREW_FRAME.width,
      height,
      title: options.label ? `${S.title}: ${options.label}` : S.title,
      desc: [S.desc, desc].join(' '),
      density,
      layers,
    });
  };
  if (named)
    cycles.push(
      text('hebrew.caption', S.caption, innerX, A_TOP + 22, 12, 'muted', {
        weight: 'bold',
        role: 'summary',
      }),
    );

  // The typed state: one frame, one sentence (wrapped), nothing else of the chart.
  if (input.kind === 'state') {
    const sentence = sentenceOf(input.reason, S);
    const lines = wrapText(sentence, 14, innerW - 40);
    const top = 56;
    const h = Math.max(96, 44 + lines.length * 20);
    const key = 'hebrew.state';
    grid.push(
      group(
        key,
        [
          {
            type: 'rect',
            key: `${key}.frame`,
            role: 'cell',
            x: innerX,
            y: top,
            w: innerW,
            h,
            tone: 'line.strong',
            fill: 'face',
            width: 1.5,
          },
        ],
        { role: 'cell', label: sentence },
      ),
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

  const n = input.months.length;
  const marked = monthOf(input);
  const markedName = (input.months[marked] as HebrewYearName).name;
  const monthLen = hebrewMonthDays(input.year, input.month) as number;
  const when = dateText(S, input, markedName);
  const bold = { weight: 'bold' } as const;

  // ---- panel A: the ring ----
  const aBottom = cy + (full ? 192 : 170);
  panels.push({ x: left, y: A_TOP, w: panelW, h: aBottom - A_TOP });
  input.months.forEach((m, i) => {
    const key = `hebrew.month.${i + 1}`;
    const isDate = i === marked;
    const path = hebrewMonthPath(i, n);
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
            ? fill(S.monthMarked, { n: i + 1, a: m.name, b: when })
            : fill(S.monthLabel, { n: i + 1, a: m.name }),
          ...term('month'),
        },
      ),
      data: isDate ? { position: i + 1, day: input.day } : { position: i + 1 },
    });
    const mid = (360 * (i + 0.5)) / n;
    // the number of the month and, on the month of the date, the word: stacked on the middle of the segment
    const p = hebrewRingPoint(HEBREW_RING.number, mid);
    const stacked = isDate && named;
    add(
      key,
      text(`${key}.n`, String(i + 1), p.x, p.y + (stacked ? -1 : 4), 11, isDate ? 'ink' : 'muted', {
        anchor: 'middle',
        role: 'number',
        ...(isDate ? bold : {}),
      }),
    );
    if (stacked)
      add(
        key,
        text(`${key}.date`, S.date, p.x, p.y + 11, 9, 'muted', {
          anchor: 'middle',
          role: 'summary',
        }),
      );
    // the name, outside the ring, on the side it lies on
    const s = Math.sin((mid * Math.PI) / 180);
    const c = Math.cos((mid * Math.PI) / 180);
    const at = hebrewRingPoint(HEBREW_RING.label, mid);
    add(
      key,
      text(`${key}.name`, m.name, at.x, at.y + 12 * (0.33 - 0.67 * c), 12, 'ink', {
        anchor: Math.abs(s) < 0.2 ? 'middle' : s > 0 ? 'start' : 'end',
        role: 'name',
        ...(isDate ? bold : {}),
      }),
    );
    if (isDate) {
      // the heavier outline of the segment, drawn over the frames (a neighbour never covers it) and the tick of the day
      add(key, {
        type: 'path',
        key: `${key}.mark`,
        role: 'mark',
        d: path,
        tone: 'ink',
        width: 3.5,
      });
      const ang = hebrewTickAngle(i, n, input.day, monthLen);
      add(
        key,
        line(
          'hebrew.tick',
          hebrewRingPoint(HEBREW_RING.tickIn, ang),
          hebrewRingPoint(HEBREW_RING.tickOut, ang),
          'ink',
          3,
          { role: 'tick', cap: 'round' },
        ),
      );
    }
  });

  // the centre: the date and the kind of year
  const markKey = `hebrew.month.${marked + 1}`;
  const centre = (k: string, s: string, y: number, size: number, tone: Tone, extra: TextExtra) =>
    add(
      markKey,
      text(`hebrew.centre.${k}`, s, cx, cy + y, size, tone, { anchor: 'middle', ...extra }),
    );
  if (named) centre('word', S.date, -42, 10, 'muted', { role: 'summary' });
  centre('day', String(input.day), named ? -8 : 4, 30, 'ink', { ...bold, role: 'number' });
  if (named) centre('name', markedName, 14, 14, 'ink', { role: 'name' });
  centre('year', String(input.year), named ? 32 : 26, 12, named ? 'muted' : 'ink', {
    role: 'number',
  });
  if (named) {
    const word = input.leap ? S.leapYear : S.commonYear;
    add(
      markKey,
      group(
        'hebrew.centre.leap',
        [
          text('hebrew.centre.leap.text', word, cx, cy + 50, 10, 'muted', {
            anchor: 'middle',
            role: 'summary',
          }),
        ],
        { role: 'summary', label: word, ...term('leap-year') },
      ),
    );
  }
  if (full) {
    const y = cy + 178;
    cycles.push(
      group(
        'hebrew.note.months',
        [
          text('hebrew.note.months.word', S.monthsInYear, innerX, y, 11, 'muted'),
          text(
            'hebrew.note.months.n',
            String(n),
            innerX + mesoamericanSpan(S.monthsInYear, 11) + 8,
            y,
            11,
            'ink',
            { role: 'number' },
          ),
        ],
        { role: 'summary' },
      ),
    );
  }

  const facts = [
    `${S.date}${S.colon}${when}${S.stop}`,
    `${input.leap ? S.leapYear : S.commonYear}${S.stop}`,
    `${S.caption}${S.colon}${input.months.map((m) => m.name).join(S.sep)}${S.stop}`,
  ];

  // ---- panel B: the count, only when the date is a day of it ----
  const omer = input.omer;
  if (omer) {
    const { x0, cellW, cellH } = HEBREW_GRID;
    const bTop = aBottom + 14;
    const headY = bTop + (full ? 58 : named ? 46 : 22);
    const gridTop = headY + 8;
    const gridBottom = gridTop + 7 * cellH;
    const here = omerPlace(omer.day);
    const omerText = (day: number, plain: string | null) =>
      plain ? fill(S.omerLabel, { n: day, a: plain }) : `${S.omerDay} ${day}`;
    const pair = (k: number) => {
      const p = omerPlace(k);
      return pairingText(
        S,
        (omer.sefirot[p.weekday - 1] as HebrewYearName).name,
        (omer.sefirot[p.week - 1] as HebrewYearName).name,
      );
    };
    if (named)
      cycles.push(
        text('hebrew.omer.caption', S.omerCaption, innerX, bTop + 22, 12, 'muted', {
          weight: 'bold',
          role: 'summary',
        }),
      );
    if (full) {
      cycles.push(
        text('hebrew.omer.axis.day', S.dayOfWeek, x0 + (7 * cellW) / 2, bTop + 40, 10, 'muted', {
          anchor: 'middle',
          role: 'summary',
        }),
        text('hebrew.omer.axis.week', S.week, innerX, headY, 10, 'muted', { role: 'summary' }),
      );
    }
    const dateCellKey = `hebrew.omer.${omer.day}`;
    // the names of the columns (the days of the week) and of the rows (the weeks)
    omer.sefirot.forEach((sf, k) => {
      const d = k + 1;
      const dk = `hebrew.omer.day.${d}`;
      cycles.push(
        group(
          dk,
          [
            text(`${dk}.name`, sf.name, x0 + k * cellW + cellW / 2, headY, 11, 'ink', {
              anchor: 'middle',
              role: 'name',
            }),
          ],
          {
            role: 'name',
            label: fill(S.dayLabel, { n: d, a: sf.name }),
            ...term('sefirah-pairing'),
          },
        ),
      );
      const wk = `hebrew.omer.week.${d}`;
      cycles.push(
        group(
          wk,
          [
            text(`${wk}.name`, sf.name, x0 - 8, gridTop + k * cellH + 20, 11, 'ink', {
              anchor: 'end',
              role: 'name',
            }),
          ],
          {
            role: 'name',
            label: fill(S.weekLabel, { n: d, a: sf.name }),
            ...term('sefirah-pairing'),
          },
        ),
      );
      if (d === here.weekday) relate(rel, dateCellKey, dk);
      if (d === here.week) relate(rel, dateCellKey, wk);
    });
    // the 49 cells, all alike; the day of the date is told by the overlay below
    for (let k = 1; k <= 49; k++) {
      const p = omerPlace(k);
      const key = `hebrew.omer.${k}`;
      const r: Rect = {
        x: x0 + (p.weekday - 1) * cellW,
        y: gridTop + (p.week - 1) * cellH,
        w: cellW,
        h: cellH,
      };
      const isDate = k === omer.day;
      grid.push({
        ...group(
          key,
          [
            {
              type: 'rect',
              key: `${key}.frame`,
              role: 'cell',
              ...r,
              tone: 'line.strong',
              fill: 'face',
              width: 1.5,
            },
          ],
          { role: 'cell', label: fill(S.omerLabel, { n: k, a: pair(k) }), ...term('omer') },
        ),
        data: { day: k, week: p.week, weekday: p.weekday },
      });
      const stacked = isDate && named;
      add(
        key,
        text(`${key}.n`, String(k), r.x + cellW / 2, r.y + (stacked ? 14 : 20), 13, 'ink', {
          anchor: 'middle',
          role: 'number',
          ...(isDate ? bold : {}),
        }),
      );
      if (stacked)
        add(
          key,
          text(`${key}.date`, S.date, r.x + cellW / 2, r.y + 26, 9, 'muted', {
            anchor: 'middle',
            role: 'summary',
          }),
        );
      if (isDate)
        add(key, { type: 'rect', key: `${key}.mark`, role: 'mark', ...r, tone: 'ink', width: 3.5 });
    }
    // the pairing of the day, from the payload's own label
    const plain = omer.pairing ? pairingText(S, omer.pairing.inner, omer.pairing.outer) : null;
    const py = gridBottom + 24;
    const bits: SceneNode[] = [];
    let x = innerX;
    if (named) {
      bits.push(text('hebrew.omer.pairing.word', S.omerDay, x, py, 12, 'muted'));
      x += mesoamericanSpan(S.omerDay, 12) + 8;
    }
    if (named || plain) {
      bits.push(
        text('hebrew.omer.pairing.n', String(omer.day), x, py, 12, 'ink', {
          ...bold,
          role: 'number',
        }),
      );
      x += mesoamericanSpan(String(omer.day), 12) + 8;
    }
    if (plain)
      bits.push(text('hebrew.omer.pairing.name', plain, x, py, 12, 'ink', { role: 'name' }));
    if (bits.length > 0) {
      cycles.push(
        group('hebrew.omer.pairing', bits, {
          role: 'summary',
          label: omerText(omer.day, plain),
          ...term('sefirah-pairing'),
        }),
      );
      relate(rel, dateCellKey, 'hebrew.omer.pairing');
    }
    panels.push({ x: left, y: bTop, w: panelW, h: py + 14 - bTop });
    facts.push(`${omerText(omer.day, plain)}${S.stop}`);
  }
  return finish(facts.join(' '));
}

// ---- the table twin ----------------------------------------------------------------------------------------------------------------

/** One table of the twin: every cell one number or one word, never two numbers. */
export type HebrewYearTable = {
  id: 'date' | 'months' | 'sefirot' | 'omer' | 'state';
  head: string[];
  rows: string[][];
};

/**
 * The rows the picture draws, from the same input and in its order: the date, the months of the year in order with the one of the date
 * marked, and, only when the date is a day of the count, the seven sefirot and the day with its week, its day of the week and its pairing.
 * The words are `S` (default English).
 */
export function hebrewYearRows(
  input: HebrewYearInput,
  S: HebrewYearStrings = hebrewYearWords('en'),
): HebrewYearTable[] {
  if (input.kind === 'state')
    return [{ id: 'state', head: [S.notComputed], rows: [[sentenceOf(input.reason, S)]] }];
  const tables: HebrewYearTable[] = [
    {
      id: 'date',
      head: [S.year, S.month, S.day, S.monthsInYear],
      rows: [
        [
          String(input.year),
          (input.months[monthOf(input)] as HebrewYearName).name,
          String(input.day),
          String(input.months.length),
        ],
      ],
    },
    {
      id: 'months',
      head: [S.position, S.month, S.date],
      rows: input.months.map((m, i) => [
        String(i + 1),
        m.name,
        m.key === input.month ? S.date : '',
      ]),
    },
  ];
  const omer = input.omer;
  if (omer) {
    const p = omerPlace(omer.day);
    tables.push(
      {
        id: 'sefirot',
        head: [S.position, S.name],
        rows: omer.sefirot.map((s, i) => [String(i + 1), s.name]),
      },
      {
        id: 'omer',
        head: [S.omerDay, S.week, S.dayOfWeek, S.pairing],
        rows: [
          [
            String(omer.day),
            String(p.week),
            String(p.weekday),
            omer.pairing ? pairingText(S, omer.pairing.inner, omer.pairing.outer) : '',
          ],
        ],
      },
    );
  }
  return tables;
}
