// The Mesoamerican birth picture (MM.D slice D-1, docs/handoffs/mm-diagrams-status.md 3.1, 5.1 and 5.5): ONE scene with TWO panels.
//  - Panel A, the traditional birth-day page, from today's payload only: the Long Count as five columns of bar-and-dot numerals, the
//    Tzolk'in cartouche with its position in the 260 count, the Haab day, the Calendar Round, the thirteen-day group strip, the nine
//    Lords of the Night ring, the year bearer and the Aztec day. The position is `13 * (index - 1) + day` of the thirteen-day group
//    (`groupOf` in mesoamerican-calendar.ts: p = 0 is 1 Imix, so the position is p + 1; at 13.0.0.0.0 it is 160, 4 Ajaw).
//  - Panel B, the Dreamspell cross (modern, 1990; not the traditional count), from `DreamspellInput`, which the payload does not hold
//    yet: absent, or a 29 February (no kin), it is a typed state, a frame with one sentence, never a guess.
// Names and numbers only (P2): nothing says what a position, a day or a lord means. Neutral tones only: a mark is told by a word, a
// stroke or an inverted cell, never by hue. No new tone, role, layer name, glyph key or node type. One number per text node; no text, label
// or description holds a run of digits with separators (`[phone]` of the redactor), so the dotted Long Count is drawn as separate texts.
// Keys are language independent: `meso.a.<cell>`, `meso.b.<position>`, children continue their cell's key with a dot.
// The term ids (`meso:...`) are the closed set of `terms.ts` (`termProp`), so a stray id is dropped.

import type { I18nName } from '../providers/chart-data.js';
import type { Label, MesoamericanPayload } from '../providers/mesoamerican.js';
import { wrapText } from './header.js';
import { mayaNumeral } from './maya-numerals.js';
import type { MesoamericanBirthStrings } from './mesoamerican-birth-strings.js';
import {
  type Density,
  type Layer,
  makeScene,
  type Role,
  type Scene,
  type SceneNode,
  type TextNode,
  walkNodes,
} from './scene.js';
import { type ChartStyle, layoutOf, styled } from './style.js';
import { MESOAMERICAN_BIRTH_TERMS, type MesoamericanBirthTerm, termProp } from './terms.js';
import type { Tone } from './tones.js';
import {
  applyLinks,
  group,
  line,
  pickName,
  type Relations,
  relate,
  round2,
  scriptOf,
} from './western-parts.js';

// ---- the input -----------------------------------------------------------------------------------------------------------------

export type DreamspellCell = {
  /** 1 to 260. */
  kin: number;
  /** A seal key of the pack; its name is `names.seal[seal]`. */
  seal: string;
  /** 1 to 13. */
  tone: number;
};
/** What panel B needs of the payload's `dreamspell` block (SPEC 12.9 after R-3a4) and its `labels.dreamspell`. */
export type DreamspellInput = {
  /** 1 to 260, or null on a 29 February (`reason: 'leap_day'`): then panel B is a typed state. */
  kin: number | null;
  reason?: 'leap_day';
  seal?: string;
  tone?: number;
  /** The four related kins of the cross; null or absent: only the centre is drawn. */
  positions?: {
    guide: DreamspellCell;
    analog: DreamspellCell;
    antipode: DreamspellCell;
    occult: DreamspellCell;
  } | null;
  /**
   * The names a file needs, in its language: a seal key to its name, a tone number (as text) to its name, and, only under a school whose
   * row shows them, the five traditional position names (`labels.dreamspell.positions`) in place of the plain words Centre, Top, Left,
   * Right and Bottom (the Destiny at the centre, the Guide above, the Analog on the right, the Antipode on the left, the Occult below).
   */
  names?: {
    seal?: Readonly<Record<string, string>>;
    tone?: Readonly<Record<string, string>>;
    position?: Readonly<Partial<Record<'centre' | 'top' | 'left' | 'right' | 'bottom', string>>>;
  };
};

/** The birth page as the picture reads it: every name already picked in the file's language. */
export type MesoamericanBirthInput = {
  longCount: { baktun: number; katun: number; tun: number; winal: number; kin: number };
  tzolkin: { number: number; sign: string };
  haab: { day: number; month: string };
  calendarRound: {
    tzolkin: { number: number; sign: string };
    haab: { day: number; month: string };
  };
  /** The thirteen-day group: 1 to 20, the day 1 to 13 in it, and the name of its first sign (named only when the birth day is not it). */
  group: { index: number; day: number; firstSign: string };
  /** 1 to 9. */
  lord: number;
  yearBearer: { number: number; sign: string };
  aztec: { number: number; sign: string; groupIndex: number; alignment: string };
  correlation: number;
  /** Null: the chart has no Dreamspell block (a typed state). */
  dreamspell: DreamspellInput | null;
};

export type MesoamericanBirthOptions = {
  strings: MesoamericanBirthStrings;
  /** Default: the style's density, else `labelled`. `glyphs`: numerals and numbers only; `full` adds the correlation and the day count. */
  density?: Density;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** The look (ADR-0075). Never changes a calculation. */
  style?: ChartStyle;
};

export { MESOAMERICAN_BIRTH_TERMS };

type TermName = MesoamericanBirthTerm;
const term = (name: TermName) => termProp('meso', name);

/** The position 1 to 260 in the Tzolk'in count: `13 * (index - 1) + day` of the thirteen-day group. */
export const tzolkinPosition = (g: { index: number; day: number }): number =>
  13 * (g.index - 1) + g.day;

// ---- geometry --------------------------------------------------------------------------------------------------------------------

export const MESO_FRAME = { width: 640, left: 20, panelW: 600, innerX: 32, innerW: 576 } as const;
type Rect = { x: number; y: number; w: number; h: number };

const ASCENT = 0.8;
const DESCENT = 0.22;
const CJK = /[⺀-鿿豈-﫿＀-￯　-〿]/;
/** About how wide `s` runs at `size`, rounded up: a CJK character one em, a digit 0.6, a space 0.3, any other character 0.62. */
export function mesoamericanSpan(s: string, size: number): number {
  let w = 0;
  for (const c of s) w += CJK.test(c) ? 1 : /\d/.test(c) ? 0.6 : c === ' ' ? 0.3 : 0.62;
  return w * size;
}
/** The box a text node takes (the same numbers the builder lays out with). */
export function mesoamericanTextBox(n: Pick<TextNode, 'x' | 'y' | 'size' | 'text' | 'anchor'>) {
  const w = mesoamericanSpan(n.text, n.size);
  const x0 = n.anchor === 'start' ? n.x : n.anchor === 'end' ? n.x - w : n.x - w / 2;
  return { x0, x1: x0 + w, y0: n.y - ASCENT * n.size, y1: n.y + DESCENT * n.size };
}

type TextExtra = {
  anchor?: TextNode['anchor'];
  weight?: TextNode['weight'];
  role?: Role;
  label?: string;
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
  ...(extra.label !== undefined ? { label: extra.label } : {}),
  ...(extra.term !== undefined ? { term: extra.term } : {}),
});

const fill = (template: string, n: number | string) => template.replace(/\{(?:n|id)\}/, String(n));
const isInt = (n: unknown, lo: number, hi: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi;

// ---- validity --------------------------------------------------------------------------------------------------------------------

const validCell = (c: DreamspellCell | undefined): boolean =>
  !!c &&
  isInt(c.kin, 1, 260) &&
  isInt(c.tone, 1, 13) &&
  typeof c.seal === 'string' &&
  c.seal !== '';
function validDreamspell(d: DreamspellInput | null): boolean {
  if (d === null) return true;
  if (d.kin === null) return true;
  if (!validCell({ kin: d.kin, seal: d.seal as string, tone: d.tone as number })) return false;
  const p = d.positions;
  return !p || [p.guide, p.analog, p.antipode, p.occult].every(validCell);
}
function valid(i: MesoamericanBirthInput | null | undefined): i is MesoamericanBirthInput {
  if (!i) return false;
  const lc = i.longCount;
  const nonNeg = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 0;
  return (
    !!lc &&
    [lc.baktun, lc.katun, lc.tun, lc.winal, lc.kin].every(nonNeg) &&
    isInt(i.tzolkin?.number, 1, 13) &&
    isInt(i.haab?.day, 0, 19) &&
    isInt(i.calendarRound?.tzolkin?.number, 1, 13) &&
    isInt(i.calendarRound?.haab?.day, 0, 19) &&
    isInt(i.group?.index, 1, 20) &&
    isInt(i.group?.day, 1, 13) &&
    isInt(i.lord, 1, 9) &&
    isInt(i.yearBearer?.number, 1, 13) &&
    isInt(i.aztec?.number, 1, 13) &&
    isInt(i.aztec?.groupIndex, 1, 20) &&
    nonNeg(i.correlation) &&
    validDreamspell(i.dreamspell ?? null)
  );
}

// ---- the builder -----------------------------------------------------------------------------------------------------------------

/** The scene, or null when the input is not a birth page (a number outside its range, a cross with a bad cell). */
export function buildMesoamericanBirthScene(
  input: MesoamericanBirthInput,
  options: MesoamericanBirthOptions,
): Scene | null {
  return styled(options.style, () => build(input, options));
}

const LC_H = 96;

function build(input: MesoamericanBirthInput, options: MesoamericanBirthOptions): Scene | null {
  if (!valid(input)) return null;
  const S = options.strings;
  const L = layoutOf(options.style);
  const density = options.density ?? (L.density as Density | undefined) ?? 'labelled';
  const named = density !== 'glyphs';
  const full = density === 'full';
  const { left, panelW, innerX, innerW } = MESO_FRAME;

  const grid: SceneNode[] = [];
  const cycles: SceneNode[] = [];
  const rel: Relations = new Map();
  const factsA: string[] = [];
  const bits = (...p: string[]) => p.join(', ');

  /** A mark: a group of the grid layer with its frame rect `<key>.frame`, in reading order. */
  const cell = (
    key: string,
    r: Rect,
    label: string,
    name: TermName,
    data?: Record<string, number>,
  ) => {
    const frame: SceneNode = {
      type: 'rect',
      key: `${key}.frame`,
      role: 'cell',
      ...r,
      tone: 'line.strong',
      fill: 'face',
      width: 1.5,
    };
    grid.push({
      ...group(key, [frame], { role: 'cell', label, ...term(name) }),
      ...(data ? { data } : {}),
    });
  };
  /** A drawn node that belongs to a cell: it lights with it. */
  const add = (cellKey: string, n: SceneNode) => {
    cycles.push(n);
    relate(rel, cellKey, n.key);
  };
  const caption = (
    cellKey: string,
    s: string,
    x: number,
    y: number,
    extra: TextExtra = {},
    k = 'caption',
  ) => {
    if (named)
      add(cellKey, text(`${cellKey}.${k}`, s, x, y, 10, 'muted', { role: 'summary', ...extra }));
  };
  const numeral = (
    cellKey: string,
    k: string,
    value: number,
    cx: number,
    cy: number,
    name: TermName,
  ) => {
    const n = mayaNumeral(`${cellKey}.${k}`, value, cx, cy, term(name));
    if (n) add(cellKey, n);
  };
  /** A number and, from the density `labelled` up, a name after it, on one baseline. Returns where it ends. */
  const pair = (
    cellKey: string,
    k: string,
    x: number,
    y: number,
    n: number,
    name: string,
    sizes: [number, number],
  ): number => {
    add(
      cellKey,
      text(`${cellKey}.${k}.n`, String(n), x, y, sizes[0], 'ink', {
        weight: 'bold',
        role: 'number',
      }),
    );
    const end = x + mesoamericanSpan(String(n), sizes[0]);
    if (!named) return end;
    add(cellKey, text(`${cellKey}.${k}.name`, name, end + 8, y, sizes[1], 'ink', { role: 'name' }));
    return end + 8 + mesoamericanSpan(name, sizes[1]);
  };

  // ---- panel A ----
  const lc = input.longCount;
  const tz = input.tzolkin;
  const pos = tzolkinPosition(input.group);
  const aY = 20;
  const y1 = aY + 34;
  const lcTop = y1 + 16;
  const r2 = lcTop + LC_H + 8;
  const r3 = r2 + 72 + 8;
  const r4 = r3 + 84 + 8;
  const r5 = r4 + 130 + 8;
  const aBottom = (full ? r5 + 48 : r4 + 130) + 12;

  grid.push({
    type: 'rect',
    key: 'meso.panel.a',
    role: 'ring',
    x: left,
    y: aY,
    w: panelW,
    h: aBottom - aY,
    tone: 'line.strong',
    width: 2.5,
  });
  if (named)
    cycles.push(
      text('meso.a.caption', S.traditional, innerX, aY + 22, 12, 'muted', {
        weight: 'bold',
        role: 'summary',
      }),
    );

  // Long Count: five columns (each its own mark), and the dotted string drawn as separate texts.
  if (named)
    cycles.push(
      text('meso.a.lc.caption', S.longCount, innerX, y1 + 12, 11, 'muted', {
        weight: 'bold',
        role: 'summary',
        ...term('long-count'),
      }),
    );
  const columns = [
    ['baktun', lc.baktun, S.baktun, 'baktun'],
    ['katun', lc.katun, S.katun, 'katun'],
    ['tun', lc.tun, S.tun, 'tun'],
    ['winal', lc.winal, S.winal, 'winal'],
    ['day', lc.kin, S.day, 'long-count-day'],
  ] as const;
  columns.forEach(([id, value, name, termName], i) => {
    const key = `meso.a.lc.${id}`;
    const r = { x: innerX + i * 60, y: lcTop, w: 50, h: LC_H };
    cell(key, r, `${name} ${value}`, termName, { value });
    caption(key, name, r.x + 25, lcTop + 14, { anchor: 'middle' });
    numeral(key, 'numeral', value, r.x + 25, lcTop + 46, 'bar-dot-numeral');
    add(
      key,
      text(`${key}.n`, String(value), r.x + 25, lcTop + 90, 16, 'ink', {
        anchor: 'middle',
        weight: 'bold',
        role: 'number',
      }),
    );
    if (i < 4)
      cycles.push(
        text(`meso.a.lc.sep.${i + 1}`, '.', r.x + 55, lcTop + 90, 16, 'muted', {
          anchor: 'middle',
          weight: 'bold',
          role: 'number',
        }),
      );
  });
  factsA.push(
    bits(
      `${S.longCount} ${S.baktun} ${lc.baktun}`,
      `${S.katun} ${lc.katun}`,
      `${S.tun} ${lc.tun}`,
      `${S.winal} ${lc.winal}`,
      `${S.day} ${lc.kin}`,
    ),
  );

  // Tzolk'in cartouche.
  {
    const key = 'meso.a.tzolkin';
    const r = { x: 332, y: lcTop, w: 276, h: LC_H };
    cell(key, r, `${S.tzolkin} ${tz.number} ${tz.sign}, ${fill(S.positionOf, pos)}`, 'tzolkin', {
      number: tz.number,
      position: pos,
    });
    caption(key, S.tzolkin, r.x + 10, lcTop + 14);
    numeral(key, 'numeral', tz.number, r.x + 32, lcTop + 58, 'bar-dot-numeral');
    pair(key, 'day', r.x + 78, lcTop + 50, tz.number, tz.sign, [26, 24]);
    add(
      key,
      text(
        `${key}.position`,
        named ? fill(S.positionOf, pos) : String(pos),
        r.x + 78,
        lcTop + 78,
        named ? 12 : 16,
        'muted',
        { role: 'number' },
      ),
    );
    factsA.push(`${S.tzolkin} ${tz.number} ${tz.sign}, ${fill(S.positionOf, pos)}`);
  }

  // Haab.
  const hb = input.haab;
  {
    const key = 'meso.a.haab';
    const r = { x: innerX, y: r2, w: 290, h: 72 };
    cell(key, r, `${S.haab} ${hb.day} ${hb.month}`, 'haab', { day: hb.day });
    caption(key, S.haab, r.x + 10, r2 + 14);
    numeral(key, 'numeral', hb.day, r.x + 32, r2 + 46, 'bar-dot-numeral');
    pair(key, 'day', r.x + 78, r2 + 50, hb.day, hb.month, [22, 20]);
    factsA.push(`${S.haab} ${hb.day} ${hb.month}`);
  }
  // Calendar Round: the two positions side by side.
  {
    const cr = input.calendarRound;
    const key = 'meso.a.round';
    const r = { x: 332, y: r2, w: 276, h: 72 };
    cell(
      key,
      r,
      `${S.calendarRound} ${cr.tzolkin.number} ${cr.tzolkin.sign}, ${cr.haab.day} ${cr.haab.month}`,
      'calendar-round',
    );
    caption(key, S.calendarRound, r.x + 10, r2 + 14);
    pair(key, 'tzolkin', r.x + 14, r2 + 52, cr.tzolkin.number, cr.tzolkin.sign, [20, 16]);
    add(
      key,
      line(
        `${key}.divider`,
        { x: r.x + 138, y: r2 + 26 },
        { x: r.x + 138, y: r2 + 62 },
        'line.strong',
        1,
      ),
    );
    pair(key, 'haab', r.x + 152, r2 + 52, cr.haab.day, cr.haab.month, [20, 16]);
    factsA.push(
      `${S.calendarRound} ${cr.tzolkin.number} ${cr.tzolkin.sign}, ${cr.haab.day} ${cr.haab.month}`,
    );
  }

  // The thirteen-day group: 13 cells, the birth day inverted and named, the first sign named.
  {
    const g = input.group;
    const key = 'meso.a.group';
    const r = { x: innerX, y: r3, w: innerW, h: 84 };
    cell(
      key,
      r,
      `${S.group} ${fill(S.groupOf, g.index)}, ${S.day} ${g.day}`,
      'thirteen-day-group',
      { index: g.index, day: g.day, position: pos },
    );
    caption(key, S.group, r.x + 10, r3 + 14);
    add(
      key,
      text(
        `${key}.index`,
        named ? fill(S.groupOf, g.index) : String(g.index),
        r.x + r.w - 10,
        r3 + 14,
        named ? 10 : 12,
        'muted',
        { anchor: 'end', role: 'number' },
      ),
    );
    const sx = r.x + (r.w - (13 * 40 + 12 * 2)) / 2;
    for (let d = 1; d <= 13; d++) {
      const birth = d === g.day;
      const cx = sx + (d - 1) * 42;
      grid.push({
        type: 'rect',
        key: `${key}.d${d}`,
        role: 'cell',
        x: cx,
        y: r3 + 24,
        w: 40,
        h: 30,
        tone: birth ? 'ink' : 'line.strong',
        fill: birth ? 'ink' : 'face',
        width: birth ? 2.5 : 1,
      });
      relate(rel, key, `${key}.d${d}`);
      add(
        key,
        text(
          `${key}.d${d}.n`,
          String(d),
          cx + 20,
          r3 + 44,
          birth ? 15 : 13,
          birth ? 'paper' : 'muted',
          { anchor: 'middle', weight: birth ? 'bold' : 'normal', role: 'number' },
        ),
      );
    }
    if (named) {
      if (g.day !== 1) pair(key, 'first', sx, r3 + 74, 1, g.firstSign, [13, 12]);
      // The birth day named at the right end, so the two names never meet.
      const nameW = mesoamericanSpan(tz.sign, 12);
      const endX = sx + 13 * 40 + 12 * 2;
      add(
        key,
        text(`${key}.birth.name`, tz.sign, endX, r3 + 74, 12, 'ink', {
          anchor: 'end',
          weight: 'bold',
          role: 'name',
        }),
      );
      add(
        key,
        text(`${key}.birth.n`, String(g.day), endX - nameW - 8, r3 + 74, 13, 'ink', {
          anchor: 'end',
          weight: 'bold',
          role: 'number',
        }),
      );
    }
    factsA.push(`${S.group} ${fill(S.groupOf, g.index)}, ${S.day} ${g.day}`);
  }

  // The Lords of the Night: a ring of nine, G1 at the top, clockwise; the birth lord inverted and named at the centre.
  {
    const key = 'meso.a.lord';
    const r = { x: innerX, y: r4, w: 180, h: 130 };
    const lordName = fill(S.lordName, input.lord);
    cell(key, r, `${S.lord} ${lordName}`, 'lord-of-night', { g: input.lord });
    caption(key, S.lord, r.x + 10, r4 + 14);
    const cx = r.x + 90;
    const cy = r4 + 76;
    add(key, { type: 'circle', key: `${key}.ring`, cx, cy, r: 36, tone: 'line', width: 1 });
    for (let k = 1; k <= 9; k++) {
      const a = ((-90 + (k - 1) * 40) * Math.PI) / 180;
      const x = round2(cx + 36 * Math.cos(a));
      const y = round2(cy + 36 * Math.sin(a));
      const birth = k === input.lord;
      add(key, {
        type: 'circle',
        key: `${key}.g${k}`,
        cx: x,
        cy: y,
        r: 11,
        tone: birth ? 'ink' : 'line.strong',
        fill: birth ? 'ink' : 'face',
        width: birth ? 2.5 : 1,
        role: 'cell',
      });
      add(
        key,
        text(
          `${key}.g${k}.n`,
          named ? fill(S.lordName, k) : String(k),
          x,
          y + 3.6,
          10,
          birth ? 'paper' : 'muted',
          { anchor: 'middle', weight: birth ? 'bold' : 'normal', role: 'number' },
        ),
      );
    }
    if (named)
      add(
        key,
        text(`${key}.name`, lordName, cx, cy + 5.6, 16, 'ink', {
          anchor: 'middle',
          weight: 'bold',
          role: 'name',
        }),
      );
    factsA.push(`${S.lord} ${lordName}`);
  }

  // The year bearer: the numeral above, number and name under it.
  {
    const yb = input.yearBearer;
    const key = 'meso.a.bearer';
    const r = { x: 220, y: r4, w: 180, h: 130 };
    cell(key, r, `${S.yearBearer} ${yb.number} ${yb.sign}`, 'year-bearer', { number: yb.number });
    caption(key, S.yearBearer, r.x + 10, r4 + 14);
    numeral(key, 'numeral', yb.number, r.x + 90, r4 + 54, 'bar-dot-numeral');
    const total =
      mesoamericanSpan(String(yb.number), 18) + (named ? 8 + mesoamericanSpan(yb.sign, 16) : 0);
    pair(key, 'day', r.x + 90 - total / 2, r4 + 106, yb.number, yb.sign, [18, 16]);
    factsA.push(`${S.yearBearer} ${yb.number} ${yb.sign}`);
  }

  // The Aztec day: the number and the sign, the group of 20 and the alignment id.
  {
    const az = input.aztec;
    const key = 'meso.a.aztec';
    const r = { x: 408, y: r4, w: 200, h: 130 };
    cell(
      key,
      r,
      `${S.aztec} ${az.number} ${az.sign}, ${fill(S.groupOf, az.groupIndex)}`,
      'aztec-day',
      { number: az.number, group: az.groupIndex },
    );
    caption(key, S.aztec, r.x + 10, r4 + 14);
    pair(key, 'day', r.x + 14, r4 + 54, az.number, az.sign, [22, 16]);
    add(
      key,
      text(
        `${key}.group`,
        named ? fill(S.groupOf, az.groupIndex) : String(az.groupIndex),
        r.x + 14,
        r4 + 84,
        named ? 12 : 16,
        'muted',
        { role: 'number' },
      ),
    );
    if (named)
      add(
        key,
        text(`${key}.alignment`, fill(S.alignment, az.alignment), r.x + 14, r4 + 108, 12, 'muted', {
          role: 'name',
        }),
      );
    factsA.push(
      `${S.aztec} ${az.number} ${az.sign}, ${fill(S.groupOf, az.groupIndex)}, ${fill(S.alignment, az.alignment)}`,
    );
  }

  // The density `full`: the correlation constant and the day count.
  if (full) {
    const key = 'meso.a.correlation';
    const days = lc.baktun * 144000 + lc.katun * 7200 + lc.tun * 360 + lc.winal * 20 + lc.kin;
    const r = { x: innerX, y: r5, w: innerW, h: 48 };
    cell(key, r, `${S.correlation} ${input.correlation}, ${S.dayCount} ${days}`, 'correlation', {
      correlation: input.correlation,
      days,
    });
    caption(key, S.correlation, r.x + 10, r5 + 16);
    add(
      key,
      text(`${key}.n`, String(input.correlation), r.x + 10, r5 + 38, 18, 'ink', {
        weight: 'bold',
        role: 'number',
      }),
    );
    caption(key, S.dayCount, r.x + 200, r5 + 16, {}, 'caption.days');
    add(
      key,
      text(`${key}.days`, String(days), r.x + 200, r5 + 38, 18, 'ink', {
        weight: 'bold',
        role: 'number',
      }),
    );
  }
  factsA.push(`${S.correlation} ${input.correlation}`);

  // ---- panel B ----
  const bY = aBottom + 20;
  const labelLines = wrapText(S.dreamLabel, 12, innerW);
  for (const [i, l] of labelLines.entries())
    cycles.push(
      text(`meso.b.label.${i}`, l, innerX, bY + 22 + 16 * i, 12, 'ink', {
        weight: 'bold',
        role: 'summary',
        ...(i === 0 ? term('dreamspell') : {}),
      }),
    );
  const crossTop = bY + 22 + 16 * labelLines.length + 12;
  const ds = input.dreamspell;
  const factsB: string[] = [];
  let bBottom = 0;

  const state = (s: string) => {
    const key = 'meso.b.state';
    const r = { x: innerX, y: crossTop, w: innerW, h: 96 };
    cell(key, r, s, 'dreamspell');
    add(
      key,
      text(`${key}.text`, s, r.x + r.w / 2, crossTop + 53, 14, 'muted', {
        anchor: 'middle',
        role: 'summary',
      }),
    );
    factsB.push(s);
    bBottom = crossTop + 96 + 14;
  };
  const dCell = (
    where: 'centre' | 'top' | 'left' | 'right' | 'bottom',
    c: DreamspellCell,
    r: Rect,
  ) => {
    const key = `meso.b.${where}`;
    const sealName = ds?.names?.seal?.[c.seal] ?? c.seal;
    const toneName = ds?.names?.tone?.[String(c.tone)];
    const kinText = fill(S.kin, c.kin);
    const word = ds?.names?.position?.[where] ?? S[where];
    const label = `${word}: ${kinText}, ${fill(S.tone, c.tone)}, ${sealName}`;
    cell(key, r, label, 'kin', { kin: c.kin, tone: c.tone });
    caption(key, word, r.x + 10, r.y + 14);
    if (full && toneName)
      add(
        key,
        text(`${key}.tone.name`, toneName, r.x + r.w - 8, r.y + 14, 10, 'muted', {
          anchor: 'end',
          role: 'name',
        }),
      );
    numeral(key, 'tone', c.tone, r.x + 36, r.y + 54, 'tone');
    add(
      key,
      text(`${key}.tone.n`, String(c.tone), r.x + 36, r.y + 90, 11, 'muted', {
        anchor: 'middle',
        role: 'number',
      }),
    );
    add(
      key,
      text(`${key}.kin`, named ? kinText : String(c.kin), r.x + 80, r.y + 40, 17, 'ink', {
        weight: 'bold',
        role: 'number',
      }),
    );
    if (named) {
      let size = 12;
      let lines = wrapText(sealName, size, 96);
      if (lines.length > 2) {
        size = 10;
        lines = wrapText(sealName, size, 96);
      }
      const kids: SceneNode[] = lines.map((l, i) =>
        text(`${key}.seal.${i}`, l, r.x + 80, r.y + 60 + 14 * i, size, 'ink', { role: 'name' }),
      );
      add(key, group(`${key}.seal`, kids, { role: 'name', label: sealName, ...term('seal') }));
    }
    factsB.push(label);
  };

  if (ds === null) state(S.notInChart);
  else if (ds.kin === null) state(S.leapDay);
  else {
    const centre: DreamspellCell = {
      kin: ds.kin,
      seal: ds.seal as string,
      tone: ds.tone as number,
    };
    const W = 180;
    const H = 96;
    const col = [left + 22, left + 22 + W + 8, left + 22 + 2 * (W + 8)];
    const row = [crossTop, crossTop + H + 8, crossTop + 2 * (H + 8)];
    const at = (c: number, r: number): Rect => ({
      x: col[c] as number,
      y: row[r] as number,
      w: W,
      h: H,
    });
    dCell('centre', centre, at(1, 1));
    if (ds.positions) {
      // The Guide above, the Analog on the right, the Antipode on the left, the Occult below (status 5.3); the cells say only their place.
      dCell('top', ds.positions.guide, at(1, 0));
      dCell('left', ds.positions.antipode, at(0, 1));
      dCell('right', ds.positions.analog, at(2, 1));
      dCell('bottom', ds.positions.occult, at(1, 2));
    }
    bBottom = ((ds.positions ? row[2] : row[1]) as number) + H + 14;
  }
  const bEnd = bBottom;
  grid.unshift({
    type: 'rect',
    key: 'meso.panel.b',
    role: 'ring',
    x: left,
    y: bY,
    w: panelW,
    h: bEnd - bY,
    tone: 'line.strong',
    width: 2.5,
  });

  const height = bEnd + 20;
  const background: SceneNode[] = [
    {
      type: 'rect',
      key: 'meso.background',
      role: 'background',
      x: 0,
      y: 0,
      w: MESO_FRAME.width,
      h: height,
      tone: 'paper',
      fill: 'paper',
      width: 1,
    },
  ];
  const layers: Layer[] = [
    { name: 'background', nodes: background },
    { name: 'grid', nodes: grid },
    { name: 'cycles', nodes: cycles },
  ];
  applyLinks(layers, rel);
  const base = options.label ? `${S.title}: ${options.label}` : S.title;
  return makeScene({
    width: MESO_FRAME.width,
    height,
    title: `${base}. ${S.dreamLabel}`,
    desc: [
      S.desc,
      `${S.traditional}: ${factsA.join('; ')}.`,
      `${S.dreamLabel}: ${factsB.join('; ')}.`,
    ].join(' '),
    density,
    layers,
  });
}

// ---- the marks and the arrow keys ---------------------------------------------------------------------------------------------------

export type MesoamericanBirthMark = {
  key: string;
  label: string;
  term: string | undefined;
  /** The frame of the cell, in scene units. */
  box: Rect;
};
/** The focusable cells of a birth scene in reading order: panel A, then panel B (centre first). */
export function mesoamericanBirthMarks(scene: Pick<Scene, 'layers'>): MesoamericanBirthMark[] {
  const frames = new Map<string, Rect>();
  for (const n of walkNodes(scene.layers))
    if (n.type === 'rect' && n.key.endsWith('.frame'))
      frames.set(n.key.slice(0, -'.frame'.length), { x: n.x, y: n.y, w: n.w, h: n.h });
  const out: MesoamericanBirthMark[] = [];
  for (const layer of scene.layers)
    if (layer.name === 'grid')
      for (const n of layer.nodes) {
        const box = n.type === 'g' && n.role === 'cell' ? frames.get(n.key) : undefined;
        if (n.type === 'g' && box)
          out.push({ key: n.key, label: n.label ?? n.key, term: n.term, box });
      }
  return out;
}

export type BirthDirection = 'Left' | 'Right' | 'Up' | 'Down' | 'Home' | 'End';
/**
 * Where an arrow key leads: the nearest cell in that direction whose span overlaps this one's across the arrow (so Down from the wide Haab
 * cell reaches the strip, not a narrower cell further down), ties to the one more nearly in line; else the same cell. Home is the first
 * cell and End the last, in reading order.
 */
export const mesoamericanBirthNavigate =
  (marks: readonly MesoamericanBirthMark[]) =>
  (active: string, d: BirthDirection): string => {
    const here = marks.find((m) => m.key === active);
    if (!here || marks.length === 0) return active;
    if (d === 'Home') return (marks[0] as MesoamericanBirthMark).key;
    if (d === 'End') return (marks[marks.length - 1] as MesoamericanBirthMark).key;
    const horizontal = d === 'Left' || d === 'Right';
    const sign = d === 'Left' || d === 'Up' ? -1 : 1;
    const centre = (m: MesoamericanBirthMark) =>
      horizontal ? m.box.x + m.box.w / 2 : m.box.y + m.box.h / 2;
    const cross = (m: MesoamericanBirthMark) =>
      horizontal
        ? ([m.box.y, m.box.y + m.box.h] as const)
        : ([m.box.x, m.box.x + m.box.w] as const);
    const [h0, h1] = cross(here);
    let best = here.key;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const m of marks) {
      if (m.key === here.key) continue;
      const along = sign * (centre(m) - centre(here));
      const [m0, m1] = cross(m);
      if (along <= 1 || Math.min(h1, m1) - Math.max(h0, m0) <= 0) continue;
      const score = along + 0.2 * Math.abs((m0 + m1) / 2 - (h0 + h1) / 2);
      if (score < bestScore) {
        best = m.key;
        bestScore = score;
      }
    }
    return best;
  };

// ---- the adapter -------------------------------------------------------------------------------------------------------------------

const own = <T>(o: Record<string, T> | undefined, k: string): T | undefined =>
  o && Object.hasOwn(o, k) ? o[k] : undefined;
const i18nName = (n: I18nName | undefined, language: string): string | undefined =>
  typeof n === 'string' ? n : pickName(n, language);
const nameOf = (l: Label | undefined, key: string, language: string): string =>
  i18nName(l?.name, language) || key;

/** The Dreamspell block of a stored payload as panel B reads it, the names picked in `language`. Null: the chart has no count (a payload from before round R-3a4, or a school that names no row): a typed state. */
function dreamspellInputOf(payload: MesoamericanPayload, language: string): DreamspellInput | null {
  const d = payload.dreamspell;
  if (!d || (d.kin === null && d.reason !== 'leap_day')) return null;
  if (d.kin === null) return { kin: null, reason: 'leap_day' };
  const L = payload.labels?.dreamspell;
  const names = (table: Record<string, Label> | undefined) =>
    Object.fromEntries(
      Object.keys(table ?? {}).map((k) => [k, nameOf(own(table ?? {}, k), k, language)]),
    );
  const traditional = L?.positions;
  // Only a school whose row shows the traditional names carries them; the plain words are the strings' own.
  const where = [
    ['centre', 'destiny'],
    ['top', 'guide'],
    ['right', 'analog'],
    ['left', 'antipode'],
    ['bottom', 'occult'],
  ] as const;
  const position = Object.fromEntries(
    where.flatMap(([place, k]) => {
      const w = i18nName(traditional?.[k], language);
      return w === undefined ? [] : [[place, w]];
    }),
  );
  return {
    kin: d.kin,
    seal: d.seal,
    tone: d.tone,
    positions: d.positions,
    names: {
      seal: names(L?.seals),
      tone: names(L?.tones),
      ...(traditional && Object.keys(position).length > 0 ? { position } : {}),
    },
  };
}

/**
 * The birth page of a stored payload, with the names picked in `language` from the payload's own `labels` (a key with no label is drawn as
 * the key). Panel B reads `payload.dreamspell` (SPEC 12.9 after R-3a4; ADR-0133): a kin and its four positions with the names of
 * `labels.dreamspell`, the typed state `leap_day`, and, for a payload without the key (an old snapshot) or `not_in_pack`, the typed state
 * "not in this chart". Null for a payload that is not a Mesoamerican one.
 */
export function mesoamericanBirthOf(
  payload: MesoamericanPayload,
  language = 'en',
): MesoamericanBirthInput | null {
  if (!payload?.long_count || !payload.tzolkin || !payload.haab || !payload.thirteen_day_group)
    return null;
  const maya = (k: string) => nameOf(own(payload.labels?.maya, k), k, language);
  const haabName = (k: string) => nameOf(own(payload.labels?.haab, k), k, language);
  const nahuatl = (k: string) => nameOf(own(payload.labels?.nahuatl, k), k, language);
  const day = (d: { number: number; sign: string }) => ({ number: d.number, sign: maya(d.sign) });
  const hb = (h: { day: number; month: string }) => ({ day: h.day, month: haabName(h.month) });
  const g = payload.thirteen_day_group;
  const cr = payload.calendar_round;
  return {
    longCount: { ...payload.long_count },
    tzolkin: day(payload.tzolkin),
    haab: hb(payload.haab),
    calendarRound: { tzolkin: day(cr.tzolkin), haab: hb(cr.haab) },
    group: { index: g.index, day: g.day, firstSign: maya(g.first_sign) },
    lord: payload.lord_of_night?.g,
    yearBearer: day(payload.year_bearer),
    aztec: {
      number: payload.aztec?.number,
      sign: nahuatl(payload.aztec?.sign),
      groupIndex: payload.aztec?.group?.index,
      alignment: payload.aztec?.alignment,
    },
    correlation: payload.options?.correlation,
    dreamspell: dreamspellInputOf(payload, language),
  };
}
