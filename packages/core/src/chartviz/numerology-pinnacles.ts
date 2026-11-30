// The numerology pinnacles picture (MM.D slice N-1, docs/handoffs/mm-diagrams-status.md 3.5): a timeline from age 0 with the four pinnacles
// as four bands (`first_age` to `last_age`; a null `last_age` is an open end, drawn to the right edge with a chevron and the words "no end
// age"), the life path at the left of the bands, and the four challenge numbers in a row WITHOUT ages (the payload holds none and no rule
// is invented for them). Every number is shown with the compound it was reduced from. Names and numbers only (P2): nothing says what a
// number, a pinnacle or a challenge means. Every band and cell has the same tone and stroke; a master number (11, 22, 33) is drawn like
// any other: no emphasis. Neutral tones only (ink, muted, line.strong, paper, face); no new tone, role, layer name, glyph key or node type.
//
// ONLY DATE-DERIVED numbers are read: `life_path`, `pinnacles`, `challenges` and, for the density `full`, `options.{life_path_method,
// master_list}` and `labels.school`. The expression, the soul urge, the personality, the maturity, the karmic lessons, the karmic debt and the
// bridges come from the spelling of a name (or mix it in) and are never read: `numerologyPinnaclesOf` picks the fields one by one and
// never spreads the payload, so nothing else can reach the picture or its table twin (SPEC 10.5, 12.15).
//
// Ages are whole years and inclusive: a band covers [first_age, last_age + 1) on the axis, so bands that follow each other touch, and
// a jump in the ages is drawn as a gap. The axis runs from age 0 at x = axisX0 to `end` at x = axisX1, where `end` is the last finite age
// + 1 and, when the last band is open, OPEN_YEARS more: that allowance is a drawing choice, no text ever shows it.
// Redaction trap: one number per text node and per table cell; every age is a text of its own; no label or description holds a run of
// digits with separators (a hyphen between two ages would read as a telephone number).
// Keys are language independent: `numerology.life-path`, `numerology.pinnacle.<1..4>`, `numerology.challenge.<1..4>`, children continue
// their cell's key with a dot. The term ids are the closed list `NUMEROLOGY_PINNACLES_TERMS` of terms.ts (namespace `numerology`).

import type {
  NumerologyPayload,
  NumerologyPinnacle,
  NumerologyUnavailable,
} from '../providers/numerology.js';
import {
  mesoamericanBirthMarks,
  mesoamericanBirthNavigate,
  mesoamericanSpan,
} from './mesoamerican-birth.js';
import {
  type NumerologyPinnaclesStrings,
  numerologyPinnaclesWords,
} from './numerology-pinnacles-strings.js';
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
import { NUMEROLOGY_PINNACLES_TERMS, type NumerologyPinnaclesTerm, termProp } from './terms.js';
import type { Tone } from './tones.js';
import {
  applyLinks,
  group,
  pickName,
  type Relations,
  relate,
  round2,
  scriptOf,
} from './western-parts.js';

// ---- the closed lists ---------------------------------------------------------------------------------------------------------------

/** The term ids of the picture (namespace `numerology`, `numerology-glossary` guide) are the closed list of `terms.ts`; `bridge`, `karmic-debt` and `karmic-lesson` are not in it: nothing of them is drawn. */
export { NUMEROLOGY_PINNACLES_TERMS, type NumerologyPinnaclesTerm };

const term = (name: NumerologyPinnaclesTerm) => termProp('numerology', name);

/** The marks of the keyboard, in reading order: the life path, the four bands, the four challenges. */
export const NUMEROLOGY_PINNACLES_MARKS = [
  'numerology.life-path',
  'numerology.pinnacle.1',
  'numerology.pinnacle.2',
  'numerology.pinnacle.3',
  'numerology.pinnacle.4',
  'numerology.challenge.1',
  'numerology.challenge.2',
  'numerology.challenge.3',
  'numerology.challenge.4',
] as const;
/** The one mark of the typed state (a payload without a date of birth). */
export const NUMEROLOGY_PINNACLES_STATE_MARK = 'numerology.state';

/** The focusable cells of a pinnacles scene in reading order, and where an arrow key leads: the geometry rules of the birth picture hold here too. */
export const numerologyPinnaclesMarks = mesoamericanBirthMarks;
export const numerologyPinnaclesNavigate = mesoamericanBirthNavigate;

// ---- the input ---------------------------------------------------------------------------------------------------------------------

export type NumerologyPinnaclesInput = {
  lifePath: { number: number; compound: number } | NumerologyUnavailable;
  /** Four bands, or why there are none. */
  pinnacles: readonly NumerologyPinnacle[] | NumerologyUnavailable;
  /** Four numbers (a challenge can be 0), or why there are none. */
  challenges: readonly number[] | NumerologyUnavailable;
  /** The conventions of the school, for the density `full`: names and numbers of the pack, never a name of a person. */
  conventions: { school: string | null; method: string | null; masters: readonly number[] | null };
};

export type NumerologyPinnaclesOptions = {
  /** Default `en`. Picks the words, and the school's name in the payload's labels. */
  language?: 'en' | 'zh-CN' | 'zh-TW';
  /** Overrides the words of `language` (the server passes the export words). */
  strings?: NumerologyPinnaclesStrings;
  /** Default: the style's density, else `labelled`. `glyphs`: numbers only; `full` adds the school, the life path method and the master numbers. */
  density?: Density;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** The look (ADR-0075). Never changes a calculation. */
  style?: ChartStyle;
};

const gone = (x: unknown): x is NumerologyUnavailable =>
  typeof x === 'object' && x !== null && !Array.isArray(x) && 'status' in x;

/**
 * The date-derived part of a numerology payload, picked field by field, with the school's name in `language`. Null for a value that is
 * not a numerology payload. This is the ONLY door between the payload and the picture and its table twin.
 */
export function numerologyPinnaclesOf(
  payload: NumerologyPayload,
  language = 'en',
): NumerologyPinnaclesInput | null {
  const lp = payload?.life_path;
  const pn = payload?.pinnacles;
  const ch = payload?.challenges;
  if (!lp || typeof lp !== 'object' || !pn || typeof pn !== 'object') return null;
  if (!ch || typeof ch !== 'object') return null;
  const off = (x: unknown) =>
    gone(x) ? { status: 'unavailable' as const, reason: x.reason } : null;
  const masters = payload.options?.master_list;
  const method = payload.options?.life_path_method;
  const school = payload.labels?.school;
  return {
    lifePath: off(lp) ?? {
      number: (lp as { number: number }).number,
      compound: (lp as { compound: number }).compound,
    },
    pinnacles:
      off(pn) ??
      (Array.isArray(pn)
        ? pn.map((p) => ({
            number: p.number,
            compound: p.compound,
            first_age: p.first_age,
            last_age: p.last_age,
          }))
        : []),
    challenges: off(ch) ?? (Array.isArray(ch) ? [...ch] : []),
    conventions: {
      school: school ? (pickName(school, language) ?? null) : null,
      method: typeof method === 'string' ? method : null,
      masters: Array.isArray(masters) ? [...masters] : null,
    },
  };
}

// ---- validity ----------------------------------------------------------------------------------------------------------------------

const isInt = (n: unknown, lo: number, hi: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi;

/** True when `bands` are four bands whose ages are whole years in order, and only the last may be open. */
function validBands(bands: readonly NumerologyPinnacle[]): boolean {
  if (bands.length !== 4) return false;
  let prev = 0;
  return bands.every((b, i) => {
    const ok =
      isInt(b?.number, 0, 9999) &&
      isInt(b.compound, 0, 9999) &&
      isInt(b.first_age, prev, 999) &&
      (b.last_age === null ? i === 3 : isInt(b.last_age, b.first_age, 999));
    prev = b?.first_age ?? 0;
    return ok;
  });
}

// ---- geometry ----------------------------------------------------------------------------------------------------------------------

export const NUMEROLOGY_FRAME = {
  width: 640,
  left: 20,
  panelW: 600,
  innerX: 32,
  innerW: 576,
  /** The life path cell. */
  lifeW: 120,
  /** The axis: age 0 is at `axisX0`, the right edge of the last band at `axisX1`. */
  axisX0: 164,
  axisX1: 608,
} as const;
const AXIS_W = NUMEROLOGY_FRAME.axisX1 - NUMEROLOGY_FRAME.axisX0;
/** How many years of axis an open last band is drawn over: a drawing allowance, never shown as an age. */
export const NUMEROLOGY_OPEN_YEARS = 14;

const PANEL_TOP = 20;
const ROW_TOP = 56;
const BAND_H = 112;
const AGE_Y = ROW_TOP + BAND_H + 16;
const CH_TOP = AGE_Y + 20;
const CH_H = 64;
const NOTE_STEP = 18;

/** Age to x. `end` is the age at the right edge of the axis. */
export type NumerologyScale = { x: (age: number) => number; end: number };

export function numerologyPinnaclesScale(
  bands: readonly Pick<NumerologyPinnacle, 'first_age' | 'last_age'>[],
): NumerologyScale {
  const finite = bands.flatMap((b) => (b.last_age === null ? [] : [b.last_age + 1]));
  const open = bands.some((b) => b.last_age === null);
  const lastStart = Math.max(0, ...bands.map((b) => b.first_age));
  const end = open
    ? Math.max(0, ...finite, lastStart) + NUMEROLOGY_OPEN_YEARS
    : Math.max(1, ...finite);
  return { x: (age) => round2(NUMEROLOGY_FRAME.axisX0 + (age * AXIS_W) / end), end };
}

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
const fill = (template: string, a: number, b?: number) =>
  template.replace('{a}', String(a)).replace('{b}', String(b ?? ''));

// ---- the builder -------------------------------------------------------------------------------------------------------------------

/**
 * The scene of a numerology payload, or null when it is not one, or its date parts are only partly there, or a number or an age is out of
 * range. A payload with no date of birth (all three date parts unavailable) is the typed state: a frame with one sentence.
 */
export function buildNumerologyPinnaclesScene(
  payload: NumerologyPayload,
  options: NumerologyPinnaclesOptions = {},
): Scene | null {
  return styled(options.style, () => build(payload, options));
}

function build(payload: NumerologyPayload, options: NumerologyPinnaclesOptions): Scene | null {
  const language = options.language ?? 'en';
  const input = numerologyPinnaclesOf(payload, language);
  if (!input) return null;
  const S = options.strings ?? numerologyPinnaclesWords(language);
  const density =
    options.density ?? (layoutOf(options.style).density as Density | undefined) ?? 'labelled';
  const named = density !== 'glyphs';
  const full = density === 'full';
  const { left, panelW, innerX, innerW, lifeW, axisX0, axisX1 } = NUMEROLOGY_FRAME;

  const { lifePath, pinnacles, challenges } = input;
  const missing = [lifePath, pinnacles, challenges].filter(gone);
  if (missing.length > 0 && missing.length < 3) return null;

  const grid: SceneNode[] = [];
  const cycles: SceneNode[] = [];
  const rel: Relations = new Map();
  const facts: string[] = [];

  /** A mark: a group of the grid layer with its frame rect `<key>.frame`, the same tone and stroke for every cell. */
  const cell = (
    key: string,
    r: Rect,
    label: string,
    name?: NumerologyPinnaclesTerm,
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
      ...group(key, [frame], { role: 'cell', label, ...(name ? term(name) : {}) }),
      ...(data ? { data } : {}),
    });
  };
  /** A drawn node that belongs to a cell: it lights with it. */
  const add = (cellKey: string, n: SceneNode) => {
    cycles.push(n);
    relate(rel, cellKey, n.key);
  };

  const panel = (bottom: number) => {
    grid.unshift({
      type: 'rect',
      key: 'numerology.panel',
      role: 'ring',
      x: left,
      y: PANEL_TOP,
      w: panelW,
      h: bottom - PANEL_TOP,
      tone: 'line.strong',
      width: 2.5,
    });
  };
  const finish = (bottom: number, desc: string): Scene => {
    const height = bottom + 20;
    panel(bottom);
    const background: SceneNode[] = [
      {
        type: 'rect',
        key: 'numerology.background',
        role: 'background',
        x: 0,
        y: 0,
        w: NUMEROLOGY_FRAME.width,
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
    return makeScene({
      width: NUMEROLOGY_FRAME.width,
      height,
      title: options.label ? `${S.title}: ${options.label}` : S.title,
      desc: [S.desc, desc].join(' '),
      density,
      layers,
    });
  };
  if (named)
    cycles.push(
      text('numerology.caption', S.caption, innerX, PANEL_TOP + 22, 12, 'muted', {
        weight: 'bold',
        role: 'summary',
      }),
    );

  // The typed state: no date of birth, so no date part.
  if (missing.length === 3) {
    const reason = (lifePath as NumerologyUnavailable).reason;
    const sentence = reason === 'birth_required' ? S.birthRequired : S.notComputed;
    const key = NUMEROLOGY_PINNACLES_STATE_MARK;
    cell(key, { x: innerX, y: ROW_TOP, w: innerW, h: 96 }, sentence);
    add(
      key,
      text(`${key}.text`, sentence, innerX + innerW / 2, ROW_TOP + 53, 14, 'muted', {
        anchor: 'middle',
        role: 'summary',
      }),
    );
    return finish(ROW_TOP + 96 + 14, `${sentence}.`);
  }

  const lp = lifePath as { number: number; compound: number };
  const bands = pinnacles as readonly NumerologyPinnacle[];
  const ch = challenges as readonly number[];
  if (
    !isInt(lp.number, 0, 9999) ||
    !isInt(lp.compound, 0, 9999) ||
    !validBands(bands) ||
    ch.length !== 4 ||
    !ch.every((c) => isInt(c, 0, 9999))
  )
    return null;

  /** The stack of a cell: the word, the number, then the compound under its word. Centred on the cell. */
  const stack = (key: string, r: Rect, word: string, n: number, compound: number) => {
    const cx = r.x + r.w / 2;
    if (named)
      add(
        key,
        text(`${key}.caption`, word, cx, r.y + 16, 10, 'muted', {
          anchor: 'middle',
          role: 'summary',
        }),
      );
    add(
      key,
      text(`${key}.n`, String(n), cx, r.y + 62, 30, 'ink', {
        anchor: 'middle',
        weight: 'bold',
        role: 'number',
      }),
    );
    const ckey = `${key}.compound`;
    add(
      key,
      group(
        ckey,
        [
          ...(named
            ? [
                text(`${ckey}.word`, S.compound, cx, r.y + 86, 9, 'muted', {
                  anchor: 'middle',
                  role: 'summary',
                }),
              ]
            : []),
          text(`${ckey}.n`, String(compound), cx, r.y + 102, 13, 'muted', {
            anchor: 'middle',
            role: 'number',
          }),
        ],
        { role: 'number', label: `${S.compound} ${compound}`, ...term('compound-number') },
      ),
    );
  };

  // The life path, at the left.
  {
    const key = 'numerology.life-path';
    const label = `${S.lifePath} ${lp.number}, ${S.compound} ${lp.compound}`;
    const r = { x: innerX, y: ROW_TOP, w: lifeW, h: BAND_H };
    cell(key, r, label, 'life-path', { number: lp.number, compound: lp.compound });
    stack(key, r, S.lifePath, lp.number, lp.compound);
    facts.push(`${label}.`);
  }

  // The four bands on the axis.
  const scale = numerologyPinnaclesScale(bands);
  const bandFacts: string[] = [];
  bands.forEach((b, i) => {
    const n = i + 1;
    const key = `numerology.pinnacle.${n}`;
    const x0 = scale.x(b.first_age);
    const x1 = b.last_age === null ? axisX1 : scale.x(b.last_age + 1);
    const r = { x: x0, y: ROW_TOP, w: round2(x1 - x0), h: BAND_H };
    const ages =
      b.last_age === null
        ? fill(S.ageFrom, b.first_age)
        : fill(S.ageRange, b.first_age, b.last_age);
    const label = `${S.pinnacle} ${n}: ${b.number}, ${S.compound} ${b.compound}, ${ages}`;
    cell(key, r, label, 'pinnacle', {
      number: b.number,
      compound: b.compound,
      first_age: b.first_age,
      ...(b.last_age === null ? {} : { last_age: b.last_age }),
    });
    stack(key, r, S.pinnacle, b.number, b.compound);
    add(
      key,
      text(`${key}.from`, String(b.first_age), x0 + 4, AGE_Y, 11, 'muted', { role: 'number' }),
    );
    if (b.last_age === null) {
      const y = ROW_TOP + BAND_H / 2;
      add(key, {
        type: 'path',
        key: `${key}.open`,
        role: 'mark',
        d: `M ${axisX1 - 22} ${y - 9} L ${axisX1 - 14} ${y} L ${axisX1 - 22} ${y + 9}`,
        tone: 'ink',
        width: 2,
        cap: 'round',
      });
      if (named)
        add(
          key,
          text(`${key}.open.word`, S.openEnd, x1 - 4, AGE_Y, 11, 'muted', {
            anchor: 'end',
            role: 'summary',
          }),
        );
    } else
      add(
        key,
        text(`${key}.to`, String(b.last_age), x1 - 4, AGE_Y, 11, 'muted', {
          anchor: 'end',
          role: 'number',
        }),
      );
    bandFacts.push(label);
  });
  facts.push(`${bandFacts.join('; ')}.`);
  if (named)
    cycles.push(
      text('numerology.age.word', S.age, innerX, AGE_Y, 11, 'muted', { role: 'summary' }),
    );

  // The four challenges in a row, without ages.
  {
    const w = (AXIS_W - 3 * 8) / 4;
    if (named) {
      cycles.push(
        text('numerology.challenges.word', S.challenges, innerX, CH_TOP + 36, 11, 'muted', {
          weight: 'bold',
          role: 'summary',
        }),
      );
      cycles.push(
        text('numerology.challenges.note', S.noAges, axisX0, CH_TOP + CH_H + 16, 10, 'muted', {
          role: 'summary',
        }),
      );
    }
    ch.forEach((c, i) => {
      const key = `numerology.challenge.${i + 1}`;
      const r = { x: round2(axisX0 + i * (w + 8)), y: CH_TOP, w, h: CH_H };
      cell(key, r, `${S.challenge} ${i + 1}: ${c}`, 'challenge', { number: c });
      if (named)
        add(
          key,
          text(`${key}.caption`, S.challenge, r.x + w / 2, CH_TOP + 16, 10, 'muted', {
            anchor: 'middle',
            role: 'summary',
          }),
        );
      add(
        key,
        text(`${key}.n`, String(c), r.x + w / 2, CH_TOP + 50, 26, 'ink', {
          anchor: 'middle',
          weight: 'bold',
          role: 'number',
        }),
      );
    });
    facts.push(`${S.challenges} ${ch.join(', ')}.`);
  }

  // The density `full`: which school and which way of making the life path the numbers follow, and the master numbers the reduction stops at.
  let bottom = CH_TOP + CH_H + 34;
  if (full) {
    const c = input.conventions;
    let y = CH_TOP + CH_H + 36;
    const row = () => {
      const at = y;
      y += NOTE_STEP;
      bottom = at + 14;
      return at;
    };
    if (c.school) {
      const at = row();
      cycles.push(
        group(
          'numerology.note.school',
          [
            text('numerology.note.school.word', S.school, innerX, at, 11, 'muted'),
            text(
              'numerology.note.school.name',
              c.school,
              innerX + mesoamericanSpan(S.school, 11) + 8,
              at,
              11,
              'ink',
              {
                role: 'name',
              },
            ),
          ],
          { role: 'summary' },
        ),
      );
    }
    const method =
      c.method === 'reduce-parts'
        ? S.methodParts
        : c.method === 'sum-digits'
          ? S.methodDigits
          : null;
    if (method)
      cycles.push(
        text('numerology.note.method', method, innerX, row(), 11, 'ink', { role: 'name' }),
      );
    if (c.masters) {
      const at = row();
      const kids: SceneNode[] = [
        text('numerology.note.masters.word', S.masters, innerX, at, 11, 'muted'),
      ];
      let x = innerX + mesoamericanSpan(S.masters, 11) + 8;
      if (c.masters.length === 0)
        kids.push(text('numerology.note.masters.none', S.none, x, at, 11, 'ink', { role: 'name' }));
      for (const [k, m] of c.masters.entries()) {
        if (!isInt(m, 0, 9999)) continue;
        kids.push(
          text(`numerology.note.masters.${k + 1}`, String(m), x, at, 11, 'ink', { role: 'number' }),
        );
        x += mesoamericanSpan(String(m), 11) + 10;
      }
      cycles.push(
        group('numerology.note.masters', kids, { role: 'summary', ...term('master-number-set') }),
      );
    }
  }
  return finish(bottom, facts.join(' '));
}

// ---- the table twin ----------------------------------------------------------------------------------------------------------------

/** One table of the twin: every cell one number or one word, never two numbers. */
export type NumerologyPinnaclesTable = {
  id: 'life-path' | 'pinnacles' | 'challenges' | 'state';
  head: string[];
  rows: string[][];
};

/** The rows the picture draws, from the same input and in its order: the life path, the pinnacles with their ages, the challenges. */
export function numerologyPinnaclesRows(
  input: NumerologyPinnaclesInput,
  S: NumerologyPinnaclesStrings,
): NumerologyPinnaclesTable[] {
  const { lifePath, pinnacles, challenges } = input;
  if (gone(lifePath) || gone(pinnacles) || gone(challenges))
    return [
      {
        id: 'state',
        head: [S.notComputed],
        rows: [
          [
            gone(lifePath) && lifePath.reason === 'birth_required'
              ? S.birthRequired
              : S.notComputed,
          ],
        ],
      },
    ];
  return [
    {
      id: 'life-path',
      head: [S.lifePath, S.compound],
      rows: [[String(lifePath.number), String(lifePath.compound)]],
    },
    {
      id: 'pinnacles',
      head: [S.pinnacle, S.compound, S.fromAge, S.toAge],
      rows: pinnacles.map((p) => [
        String(p.number),
        String(p.compound),
        String(p.first_age),
        p.last_age === null ? S.none : String(p.last_age),
      ]),
    },
    { id: 'challenges', head: [S.challenge], rows: challenges.map((c) => [String(c)]) },
  ];
}
