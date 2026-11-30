// The Feng Shui facing picture, a ring of the 24 mountains (MM.D wave 3, docs/handoffs/mm-diagrams-status.md 3.2b), the third picture of the
// Feng Shui tab after the Eight Mansions compass and the Flying Stars plate. ONE scene:
//  - the ring: 24 spans of 15 degrees clockwise from North, the mountain at position n (counted from 1, 子 first) spanning (n - 1) x 15 - 7.5
//    up to, and not including, n x 15 - 7.5 degrees (SPEC 12.14: `labels.mountain` holds all 24 names in that order, round R-7.2), so 子
//    is centred on North. Each span holds its number; its name stands outside the ring, on the side it lies on. South is at the top unless
//    the options say North (`orientation`, as the compass and the plate: only places move, text is never rotated); four letters inside the
//    ring (the compass words of the plate) make either reading unambiguous. Nothing groups the mountains: no tone, stroke or word splits
//    them into sets of three or eight (no sourced layout), and no palace is drawn on the ring.
//  - the facing: a needle at `flying_stars.facing.degrees` from the ring's inner edge to just outside it, a heavier solid outline of the
//    mountain it falls in AND the word "Facing" beside that name, and the same for the sitting mountain (the one 12 places on, opposite) with
//    a dashed outline AND the word "Sitting". The bearing is written in the centre as a number. Never a hue.
//  - the typed states (one calm frame with one sentence, nothing else of the chart): no facing recorded (`flying_stars` unavailable with
//    `facing_missing`), a payload stored before round R-7.2 (`labels.mountain` does not hold 24 names: never a ring with unnamed parts) and
//    any other reason a facing could not be worked out ("Not computed"). The adapter answers null for a value that is not a Feng Shui
//    payload or whose facing and sitting do not agree with its own bearing and its own list of names.
//
// WHAT IT READS (the server's place and chart gates rely on this list; `fengShuiFacingOf` is the ONLY door between the payload and the
// picture and its table twin, and it picks field by field, never spreading the payload): `payload.flying_stars.{status, reason,
// facing.{degrees, mountain, palace}, sitting.{mountain, palace}}` and `payload.labels.mountain`. It reads no `kua`, no `annual` (so no Tai
// Sui and no Three Killings: they are never drawn), no period, no plates, no other label, no option and no pack. Feng Shui has no place and no
// birth-time rule beyond the chart gate (apps/server/src/context/feng-shui-gate.test.ts: "There is no place gate"; cycles-pictures-gate.test.ts:
// "NO PLACE GATE"), and the facing and sitting marks are on the layer `degrees` as the plate's are (commit dd51677), so the route's place
// backstop `sceneCarriesPlace` applies and stays meaningful: no layer `houses` or `angles`, no key of the place.
//
// Names and numbers only (P2). Neutral tones only (ink, muted, face, line.strong, paper). No new tone, role, layer name, glyph key or node
// type. One number per text node, no digit run in a label or in the description but the one bearing (the redactor reads a run of digits with
// separators as a telephone number). Keys are language independent: `fengshui.facing.mountain.<n>` (the mark of a span, 24, n counted from
// 1; children `.frame` `.number` `.name`), `fengshui.facing.rim.<N|E|S|W>`, `fengshui.facing.mark.<facing|sitting>` (children `.stroke`,
// `.needle`, `.head`, `.word`), `fengshui.facing.centre.<disc|facing|sitting>`, `fengshui.facing.note.<orientation|facing|sitting>`,
// `fengshui.facing.state`. The term ids are `FENG_SHUI_FACING_TERMS` below.
import type { Compass } from '../providers/chart-data-feng-shui.js';
import type { FengShuiPayload } from '../providers/feng-shui.js';
import { type FengShuiFacingStrings, fengShuiFacingWords } from './feng-shui-facing-strings.js';
import {
  COMPASS_BEARING,
  compassPoint,
  FENG_SHUI_COMPASS,
  type FengShuiLanguage,
  type FengShuiOrientation,
  fsText,
  isCompass,
  middleOf,
  nameLines,
  notesUnder,
  type TextExtra,
} from './feng-shui-geometry.js';
import { wrapText } from './header.js';
import {
  type Density,
  type Layer,
  makeScene,
  type Scene,
  type SceneNode,
  type TextNode,
} from './scene.js';
import { type ChartStyle, layoutOf, styled } from './style.js';
import { termProp } from './terms.js';
import type { Tone } from './tones.js';
import { vedicTextBox } from './vedic-square.js';
import { applyLinks, circle, group, line, type Relations, relate } from './western-parts.js';

// ---- the closed lists -------------------------------------------------------------------------------------------------------------

/** The families of node keys the picture uses (a key is one of these or one of these + `.` + more). A test holds every key to the list. */
export const FENG_SHUI_FACING_MARKS = [
  'fengshui.facing.background',
  'fengshui.facing.mountain',
  'fengshui.facing.rim',
  'fengshui.facing.mark',
  'fengshui.facing.centre',
  'fengshui.facing.note',
  'fengshui.facing.state',
] as const;

/**
 * The names of the glossary terms the picture carries, namespace `fengshui` (the guide `feng-shui-glossary` serves them). `facing`,
 * `sitting` and `direction` exist; `mountain` (one of the 24 mountains of the ring, on the mark of each span) does NOT yet: `termProp`
 * drops it from the scene until the registry gives the kind its `SPACES` row with that name (and the guide its entry).
 */
export const FENG_SHUI_FACING_TERM_NAMES = ['mountain', 'facing', 'sitting', 'direction'] as const;
export const FENG_SHUI_FACING_TERMS: readonly string[] = FENG_SHUI_FACING_TERM_NAMES.map(
  (n) => `fengshui:${n}`,
);
const term = (name: (typeof FENG_SHUI_FACING_TERM_NAMES)[number]) => termProp('fengshui', name);

/** Why the picture is one frame with a sentence. */
export type FengShuiFacingState = 'facing_missing' | 'not_stored' | 'not_computed';

// ---- the arithmetic (the provider's own rule, SPEC 12.14) -----------------------------------------------------------------------

export const FENG_SHUI_MOUNTAINS = 24;
const norm = (d: number) => ((d % 360) + 360) % 360;
/** The number (1 to 24, 子 is 1) of the mountain a bearing falls in: a span is [from, to), so an edge belongs to the later one clockwise. */
export const fengShuiMountainNumber = (degrees: number): number =>
  Math.floor(norm(degrees + 7.5) / 15) + 1;
/** The bearings a mountain spans, in degrees clockwise from North: from (included) up to `to` (not included), both modulo 360. */
export const fengShuiMountainSpan = (n: number): { from: number; to: number } => ({
  from: norm((n - 1) * 15 - 7.5),
  to: norm(n * 15 - 7.5),
});
/** The number of the mountain opposite `n`, 12 places on: the sitting mountain of a facing in `n`. */
export const fengShuiOppositeNumber = (n: number): number => ((n - 1 + 12) % 24) + 1;
/** A bearing as written: the plate's one decimal (`165.0`), more only where the facing has more (`165.25`). */
export function fengShuiBearingText(degrees: number): string {
  const s = String(Math.round(degrees * 100) / 100);
  return s.includes('.') ? s : `${s}.0`;
}

// ---- the input --------------------------------------------------------------------------------------------------------------------

/** One of the 24 mountains: its key in the pack, its number (position counted from 1) and its name as the tab writes it. */
export type FengShuiFacingMountain = {
  key: string;
  number: number;
  /** `Zi (子)` in English, `子` in Chinese. */
  name: string;
  /** The lines the name is written in (`Zi`, `(子)`); the first is the short name that the density `glyphs` draws. */
  lines: readonly string[];
};
export type FengShuiFacingInput =
  | { kind: 'state'; reason: FengShuiFacingState }
  | {
      kind: 'ring';
      /** The 24 mountains in the order of the circle from North. */
      mountains: readonly FengShuiFacingMountain[];
      /** The bearing as measured, the number of the mountain it falls in and the palace id of that mountain. */
      facing: { degrees: number; number: number; palace: string };
      /** The mountain opposite the facing one and its palace id. */
      sitting: { number: number; palace: string };
    };
type Ring = Extract<FengShuiFacingInput, { kind: 'ring' }>;

export type FengShuiFacingOptions = {
  /** Default `en`. Picks the words, and the names of the payload's labels. */
  language?: FengShuiLanguage;
  /** Overrides the words of `language` (the server passes the export words). */
  strings?: FengShuiFacingStrings;
  /** Default: the style's density, else `labelled`. `glyphs`: the numbers, the short names and the bearing, the strokes of the marks without their words; `full` adds the palaces of the two marks. */
  density?: Density;
  /** Default `south_up`. */
  orientation?: FengShuiOrientation;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** The look (ADR-0075). Never changes a calculation. */
  style?: ChartStyle;
};

/** The key of the mark of the mountain `n` (1 to 24), and the keys of all 24 in the order of the circle: the marks of the keyboard. */
export const fengShuiMountainKey = (n: number) => `fengshui.facing.mountain.${n}`;
export const fengShuiMountainKeys = (): string[] =>
  Array.from({ length: FENG_SHUI_MOUNTAINS }, (_, i) => fengShuiMountainKey(i + 1));

const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
/** One plain line whatever the payload holds (a stored payload is data), at most 24 characters. */
const clean = (s: string) =>
  Array.from(s.replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').trim())
    .slice(0, 24)
    .join('');
const lineOf = (v: unknown, key: string): string =>
  (typeof v === 'string' ? clean(v) : '') || clean(key) || key;

/**
 * The input of a stored payload, in `language`. A typed state (`facing_missing`, `not_stored`, `not_computed`) when `flying_stars` is
 * unavailable or `labels.mountain` does not hold 24 names (a payload stored before R-7.2); null for a value that is not a Feng Shui
 * payload, or whose facing is not a bearing, whose mountains are not in its list of names, or whose facing and sitting mountains do not
 * agree with the bearing (the facing in the span of the bearing, the sitting 12 places on).
 */
export function fengShuiFacingOf(
  payload: FengShuiPayload,
  language: FengShuiLanguage = 'en',
): FengShuiFacingInput | null {
  const f: unknown = payload?.flying_stars;
  if (!isObject(f) || typeof f.status !== 'string') return null;
  if (f.status !== 'ok')
    return {
      kind: 'state',
      reason: f.reason === 'facing_missing' ? 'facing_missing' : 'not_computed',
    };
  const labels: unknown = payload.labels;
  const names = isObject(labels) ? labels.mountain : undefined;
  if (!isObject(names) || Object.keys(names).length !== FENG_SHUI_MOUNTAINS)
    return { kind: 'state', reason: 'not_stored' };
  const keys = Object.keys(names);
  const mountains = keys.map((key, i) => {
    const lines = nameLines(names as never, key, language).map((l) => lineOf(l, key));
    return { key, number: i + 1, name: lines.join(' '), lines };
  });
  const facing = f.facing;
  const sitting = f.sitting;
  if (!isObject(facing) || !isObject(sitting)) return null;
  const degrees = facing.degrees;
  if (typeof degrees !== 'number' || !Number.isFinite(degrees) || degrees < 0 || degrees >= 360)
    return null;
  const at = (k: unknown) => (typeof k === 'string' ? keys.indexOf(k) + 1 : 0);
  const fn = at(facing.mountain);
  const sn = at(sitting.mountain);
  if (fn === 0 || fn !== fengShuiMountainNumber(degrees) || sn !== fengShuiOppositeNumber(fn))
    return null;
  if (typeof facing.palace !== 'string' || typeof sitting.palace !== 'string') return null;
  return {
    kind: 'ring',
    mountains,
    facing: { degrees, number: fn, palace: facing.palace },
    sitting: { number: sn, palace: sitting.palace },
  };
}

/** Is `input` a ring the builder can draw: 24 numbered, named mountains, a bearing in the span of the facing mountain, the sitting one opposite. */
function ringIsValid(input: Ring): boolean {
  const ms = input.mountains;
  if (!Array.isArray(ms) || ms.length !== FENG_SHUI_MOUNTAINS) return false;
  if (
    !ms.every(
      (m, i) => m?.number === i + 1 && m.lines?.length > 0 && m.lines.every((l: string) => l),
    )
  )
    return false;
  const d = input.facing?.degrees;
  return (
    typeof d === 'number' &&
    Number.isFinite(d) &&
    d >= 0 &&
    d < 360 &&
    input.facing.number === fengShuiMountainNumber(d) &&
    input.sitting?.number === fengShuiOppositeNumber(input.facing.number) &&
    !!input.facing.palace &&
    !!input.sitting.palace
  );
}

// ---- geometry ----------------------------------------------------------------------------------------------------------------------

/**
 * The ring round the centre of the Feng Shui compass frame (640 wide, centre 320 by 320): the spans run from `inner` to `outer`, the
 * numbers stand on `number`, the four letters on `letters` (inside the ring), the needle runs from `inner` to `head`, and the names
 * stand outside the ring from `label` outwards (a name may stand on the side it lies on without leaving the frame).
 */
export const FENG_SHUI_FACING_RING = {
  inner: 124,
  outer: 206,
  number: 165,
  letters: 108,
  head: 220,
  label: 238,
} as const;
/** Where the notes begin under the ring (below the lowest name and its mark word). */
const NOTES_AT = 604;
const NAME_SIZE = 13;
const NUMBER_SIZE = 12;
const WORD_SIZE = 11;
const WORD_PITCH = 14;
const HEAD_BASE = 208;
const HEAD_HALF_DEGREES = 1.5;

/** The point at `bearing` (clockwise from North) and radius `r`, the picture turned as the orientation says. */
const at = (r: number, bearing: number, orientation: FengShuiOrientation) =>
  compassPoint(r, bearing, orientation);

/** The path data of the span of mountain `n`: an annular wedge of 15 degrees between `inner` and `outer`, drawn as the compass draws its sectors. */
export function fengShuiMountainPath(n: number, orientation: FengShuiOrientation): string {
  const { inner, outer } = FENG_SHUI_FACING_RING;
  const a0 = (n - 1) * 15 - 7.5;
  const a1 = n * 15 - 7.5;
  const p = (r: number, bearing: number) => {
    const { x, y } = at(r, bearing, orientation);
    return `${x} ${y}`;
  };
  return `M${p(outer, a0)} A${outer} ${outer} 0 0 1 ${p(outer, a1)} L${p(inner, a1)} A${inner} ${inner} 0 0 0 ${p(inner, a0)} Z`;
}

/** Where the name of mountain `n` stands: the anchor point on the side it lies on, the text anchor, and whether it lies in the upper half of the picture. */
function nameAt(n: number, orientation: FengShuiOrientation) {
  const bearing = (n - 1) * 15;
  const p = at(FENG_SHUI_FACING_RING.label, bearing, orientation);
  const a = ((bearing + (orientation === 'south_up' ? 180 : 0)) * Math.PI) / 180;
  const s = Math.sin(a);
  const c = Math.cos(a);
  return {
    x: p.x,
    y: p.y + NAME_SIZE * (0.33 - 0.67 * c),
    anchor: (Math.abs(s) < 0.2 ? 'middle' : s > 0 ? 'start' : 'end') as TextNode['anchor'],
    above: c >= 0,
  };
}

const fill = (t: string, v: { n?: number; a?: string }) =>
  t.replaceAll('{n}', String(v.n ?? '')).replaceAll('{a}', v.a ?? '');
const sentenceOf = (reason: FengShuiFacingState, S: FengShuiFacingStrings): string =>
  reason === 'facing_missing'
    ? S.facingMissing
    : reason === 'not_stored'
      ? S.notStored
      : S.notComputed;
/** The compass word of a palace id (`se`, `n`) as the plate writes it; any other id as it is. */
const palaceWord = (S: FengShuiFacingStrings, id: string): string =>
  isCompass(id.toUpperCase()) ? S.compass[id.toUpperCase() as Compass] : lineOf(id, id);

const haloed = (n: TextNode): TextNode => ({ ...n, halo: 'face' });

// ---- the builder -------------------------------------------------------------------------------------------------------------------

/** The scene of a Feng Shui payload, or null when it is not one, or its facing, its mountains or its names do not agree. */
export function buildFengShuiFacingScene(
  payload: FengShuiPayload,
  options: FengShuiFacingOptions = {},
): Scene | null {
  const input = fengShuiFacingOf(payload, options.language ?? 'en');
  return input ? buildFengShuiFacingInputScene(input, options) : null;
}

/** The scene of an input. Null when the input is not a ring the payload could hold. */
export function buildFengShuiFacingInputScene(
  input: FengShuiFacingInput,
  options: FengShuiFacingOptions = {},
): Scene | null {
  return styled(options.style, () => build(input, options));
}

function build(input: FengShuiFacingInput, options: FengShuiFacingOptions): Scene | null {
  const S = options.strings ?? fengShuiFacingWords(options.language ?? 'en');
  const density =
    options.density ?? (layoutOf(options.style).density as Density | undefined) ?? 'labelled';
  const title = options.label ? `${S.title}: ${options.label}` : S.title;
  if (input?.kind === 'state') return stateScene(input.reason, S, density, title);
  if (input?.kind !== 'ring' || !ringIsValid(input)) return null;

  const orientation = options.orientation ?? 'south_up';
  const glyphs = density === 'glyphs';
  const full = density === 'full';
  const { cx, cy } = FENG_SHUI_COMPASS;
  const R = FENG_SHUI_FACING_RING;
  const centre = { x: cx, y: cy };
  const rel: Relations = new Map();
  const gridNodes: SceneNode[] = [];
  const markNodes: SceneNode[] = [];
  const signNodes: SceneNode[] = [];
  const centreNodes: SceneNode[] = [];
  const nameNodes: TextNode[] = [];
  /** The boxes that a mark word must keep clear of: the other names, the other word, the ring's outer edge and the needle. */
  const placed: TextNode[] = [];

  const { facing, sitting } = input;
  const byNumber = (n: number) => input.mountains[n - 1] as FengShuiFacingMountain;
  const marks = [
    { id: 'facing', n: facing.number, word: S.facing },
    { id: 'sitting', n: sitting.number, word: S.sitting },
  ] as const;
  const markOf = (n: number) => marks.find((m) => m.n === n);
  const bearing = fengShuiBearingText(facing.degrees);

  // The 24 spans (the marks of the keyboard), each with its number inside and its name outside, on the side it lies on.
  for (const m of input.mountains) {
    const key = fengShuiMountainKey(m.number);
    const mark = markOf(m.number);
    const label = fill(S.mountainLabel, { n: m.number, a: m.name });
    gridNodes.push(
      group(
        key,
        [
          {
            type: 'path',
            key: `${key}.frame`,
            role: 'cell',
            d: fengShuiMountainPath(m.number, orientation),
            tone: 'line.strong',
            fill: 'face',
            width: 1.5,
          },
        ],
        {
          role: 'cell',
          label,
          title: mark ? `${label}${S.comma}${mark.word}` : label,
          ...term('mountain'),
        },
      ),
    );
    const num = at(R.number, (m.number - 1) * 15, orientation);
    signNodes.push(
      haloed(
        fsText(
          `${key}.number`,
          String(m.number),
          num.x,
          middleOf(num.y, NUMBER_SIZE),
          NUMBER_SIZE,
          mark ? 'ink' : 'muted',
          { anchor: 'middle', role: 'number', ...(mark ? { weight: 'bold' as const } : {}) },
        ),
      ),
    );
    relate(rel, key, `${key}.number`);
    const where = nameAt(m.number, orientation);
    const nameNode = fsText(
      `${key}.name`,
      glyphs ? (m.lines[0] as string) : m.name,
      where.x,
      where.y,
      NAME_SIZE,
      'ink',
      { anchor: where.anchor, role: 'name', ...(mark ? { weight: 'bold' as const } : {}) },
    );
    nameNodes.push(nameNode);
    signNodes.push(nameNode);
    relate(rel, key, `${key}.name`);
  }
  gridNodes.push(
    circle('fengshui.facing.centre.disc', centre, R.inner, 'line.strong', 1.5, {
      role: 'cell',
      fill: 'face',
    }),
  );

  // The four letters inside the ring: only the compass words of the plate, so either orientation reads without a note.
  for (const d of ['N', 'E', 'S', 'W'] as const) {
    const p = at(R.letters, COMPASS_BEARING[d], orientation);
    const key = `fengshui.facing.rim.${d}`;
    signNodes.push(
      group(
        key,
        [
          fsText(`${key}.name`, S.compass[d], p.x, middleOf(p.y, 15), 15, 'ink', {
            anchor: 'middle',
            weight: 'bold',
            role: 'name',
          }),
        ],
        { role: 'name', label: S.compass[d], ...term('direction') },
      ),
    );
  }

  // The needle as points (a mark word keeps clear of it): the line, sampled, and the three corners of the head.
  const needle = [
    ...Array.from({ length: 21 }, (_, k) => {
      const a = at(R.inner, facing.degrees, orientation);
      const b = at(HEAD_BASE, facing.degrees, orientation);
      return { x: a.x + ((b.x - a.x) * k) / 20, y: a.y + ((b.y - a.y) * k) / 20 };
    }),
    at(R.head, facing.degrees, orientation),
    at(HEAD_BASE, facing.degrees - HEAD_HALF_DEGREES, orientation),
    at(HEAD_BASE, facing.degrees + HEAD_HALF_DEGREES, orientation),
  ];

  // The marks: the heavier outline of the span (solid for the facing, dashed for the sitting) over the frames, the needle of the facing,
  // and from the density `labelled` the word beside the name. They are on the layer `degrees`, below the numbers and names.
  for (const mark of marks) {
    const m = byNumber(mark.n);
    const key = `fengshui.facing.mark.${mark.id}`;
    const isFacing = mark.id === 'facing';
    const children: SceneNode[] = [
      {
        type: 'path',
        key: `${key}.stroke`,
        role: 'mark',
        d: fengShuiMountainPath(mark.n, orientation),
        tone: 'ink',
        width: isFacing ? 4 : 3,
        ...(isFacing ? {} : { dash: [7, 4] as const }),
      },
    ];
    if (isFacing) {
      const tip = at(R.head, facing.degrees, orientation);
      const left = at(HEAD_BASE, facing.degrees - HEAD_HALF_DEGREES, orientation);
      const right = at(HEAD_BASE, facing.degrees + HEAD_HALF_DEGREES, orientation);
      children.push(
        line(
          `${key}.needle`,
          at(R.inner, facing.degrees, orientation),
          at(HEAD_BASE, facing.degrees, orientation),
          'ink',
          3,
          { role: 'mark', cap: 'round' },
        ),
        {
          type: 'path',
          key: `${key}.head`,
          role: 'mark',
          d: `M${tip.x} ${tip.y} L${left.x} ${left.y} L${right.x} ${right.y} Z`,
          tone: 'ink',
          fill: 'ink',
          width: 1,
        },
      );
    }
    if (!glyphs) {
      const where = nameAt(mark.n, orientation);
      const word = (dy: number) =>
        fsText(`${key}.word`, mark.word, where.x, where.y + dy, WORD_SIZE, 'ink', {
          anchor: where.anchor,
          weight: 'bold',
          role: 'mark',
        });
      // One line above or below its name, whichever side keeps clear of the other names, the other word, the ring and the needle (the
      // rows of names are close together near the bottom and the top of the ring); the side away from the poles is tried first.
      const steps = where.above ? [-1, 1, -2, 2] : [1, -1, 2, -2];
      const clear = (t: TextNode) => {
        const b = vedicTextBox(t);
        const corners = [
          [b.x0, b.y0],
          [b.x1, b.y0],
          [b.x1, b.y1],
          [b.x0, b.y1],
        ] as const;
        return (
          corners.every(([x, y]) => Math.hypot(x - cx, y - cy) > R.head + 2) &&
          [
            ...nameNodes.filter((n) => n.key !== `${fengShuiMountainKey(mark.n)}.name`),
            ...placed,
          ].every((o) => {
            const c = vedicTextBox(o);
            return !(b.x0 < c.x1 && c.x0 < b.x1 && b.y0 < c.y1 && c.y0 < b.y1);
          }) &&
          needle.every(
            (q) => !(q.x > b.x0 - 3 && q.x < b.x1 + 3 && q.y > b.y0 - 3 && q.y < b.y1 + 3),
          )
        );
      };
      const chosen = steps.map((k) => word(k * WORD_PITCH)).find(clear) ?? word(WORD_PITCH);
      placed.push(chosen);
      children.push(chosen);
    }
    markNodes.push(
      group(key, children, {
        role: 'mark',
        label: mark.word,
        title: `${mark.word}${S.colon}${m.name}`,
        ...term(mark.id),
      }),
    );
    relate(rel, fengShuiMountainKey(mark.n), key);
  }

  // The centre: the bearing as a number (the word Facing and the two names from the density `labelled`).
  const num = (k: string, s: string, y: number, size: number, tone: Tone, extra: TextExtra = {}) =>
    fsText(k, s, cx, middleOf(cy + y, size), size, tone, { anchor: 'middle', ...extra });
  const facingKey = 'fengshui.facing.centre.facing';
  centreNodes.push(
    group(
      facingKey,
      [
        ...(glyphs ? [] : [num(`${facingKey}.word`, S.facing, -52, 12, 'muted', { role: 'name' })]),
        num(`${facingKey}.bearing`, `${bearing}°`, glyphs ? 0 : -16, 32, 'ink', {
          weight: 'bold',
          role: 'number',
        }),
        ...(glyphs
          ? []
          : [
              num(`${facingKey}.name`, byNumber(facing.number).name, 14, 15, 'ink', {
                role: 'name',
              }),
            ]),
      ],
      { role: 'summary', label: `${S.bearing} ${bearing}°` },
    ),
  );
  relate(rel, 'fengshui.facing.mark.facing', facingKey);
  if (!glyphs) {
    const sittingKey = 'fengshui.facing.centre.sitting';
    centreNodes.push(
      group(
        sittingKey,
        [
          num(`${sittingKey}.word`, S.sitting, 44, 11, 'muted', { role: 'name' }),
          num(`${sittingKey}.name`, byNumber(sitting.number).name, 62, 14, 'ink', { role: 'name' }),
        ],
        { role: 'summary', label: `${S.sitting}${S.colon}${byNumber(sitting.number).name}` },
      ),
    );
    relate(rel, 'fengshui.facing.mark.sitting', sittingKey);
  }

  // The notes under the picture: which end is at the top and, at `full`, the palace of each of the two marked mountains.
  const orientationWord = orientation === 'south_up' ? S.southUp : S.northUp;
  const notes = notesUnder(
    [
      { key: 'fengshui.facing.note.orientation', text: orientationWord },
      ...(full
        ? [
            {
              key: 'fengshui.facing.note.facing',
              text: `${S.facingPalace}${S.colon}${palaceWord(S, facing.palace)}`,
            },
            {
              key: 'fengshui.facing.note.sitting',
              text: `${S.sittingPalace}${S.colon}${palaceWord(S, sitting.palace)}`,
            },
          ]
        : []),
    ],
    NOTES_AT,
    FENG_SHUI_COMPASS.size,
  );
  const background: SceneNode[] = [
    {
      type: 'rect',
      key: 'fengshui.facing.background',
      role: 'background',
      x: 0,
      y: 0,
      w: FENG_SHUI_COMPASS.size,
      h: notes.height,
      tone: 'paper',
      fill: 'paper',
      width: 1,
    },
    ...notes.nodes,
  ];
  const layers: Layer[] = [
    { name: 'background', nodes: background },
    { name: 'grid', nodes: gridNodes },
    { name: 'degrees', nodes: markNodes },
    { name: 'signs', nodes: signNodes },
    { name: 'centre', nodes: centreNodes },
  ];
  applyLinks(layers, rel);
  return makeScene({
    width: FENG_SHUI_COMPASS.size,
    height: notes.height,
    title,
    desc: [
      S.desc,
      `${orientationWord}${S.stop}`,
      `${S.facing}${S.colon}${byNumber(facing.number).name}${S.comma}${S.bearing} ${bearing}°${S.stop}`,
      `${S.sitting}${S.colon}${byNumber(sitting.number).name}${S.stop}`,
      `${S.listHead}${S.colon}${input.mountains.map((m) => m.name).join(S.comma)}${S.stop}`,
    ].join(' '),
    density,
    layers,
  });
}

/** The typed state: one frame with one sentence (wrapped), nothing else of the chart. */
function stateScene(
  reason: FengShuiFacingState,
  S: FengShuiFacingStrings,
  density: Density,
  title: string,
): Scene {
  const sentence = sentenceOf(reason, S);
  const lines = wrapText(sentence, 14, 576 - 40);
  const top = 36;
  const h = Math.max(96, 44 + lines.length * 20);
  const key = 'fengshui.facing.state';
  const first = top + h / 2 - ((lines.length - 1) * 20) / 2 + 5;
  const height = top + h + 36;
  return makeScene({
    width: FENG_SHUI_COMPASS.size,
    height,
    title,
    desc: `${sentence}${S.stop}`,
    density,
    layers: [
      {
        name: 'background',
        nodes: [
          {
            type: 'rect',
            key: 'fengshui.facing.background',
            role: 'background',
            x: 0,
            y: 0,
            w: FENG_SHUI_COMPASS.size,
            h: height,
            tone: 'paper',
            fill: 'paper',
            width: 1,
          },
        ],
      },
      {
        name: 'grid',
        nodes: [
          group(
            key,
            [
              {
                type: 'rect',
                key: `${key}.frame`,
                role: 'cell',
                x: 32,
                y: top,
                w: 576,
                h,
                tone: 'line.strong',
                fill: 'face',
                width: 1.5,
              },
            ],
            { role: 'cell', label: sentence },
          ),
        ],
      },
      {
        name: 'signs',
        nodes: lines.map((l, i) =>
          fsText(`${key}.text.${i + 1}`, l, 320, first + i * 20, 14, 'muted', {
            anchor: 'middle',
            role: 'summary',
          }),
        ),
      },
    ],
  });
}

// ---- the table twin ----------------------------------------------------------------------------------------------------------------

/** One table of the twin: every cell one number or one word, never two numbers. */
export type FengShuiFacingTable = {
  id: 'facing' | 'mountains' | 'state';
  head: string[];
  rows: string[][];
};

/**
 * The rows the picture draws, from the same input and in its order: the bearing with the facing and the sitting mountain and their palaces,
 * then the 24 mountains in the order of the circle with their number, name, the bearings they span (one number in each cell) and the mark
 * (the word Facing or Sitting, else empty). The words are `S` (default English). No table for an input the builder would not draw.
 */
export function fengShuiFacingRows(
  input: FengShuiFacingInput,
  S: FengShuiFacingStrings = fengShuiFacingWords('en'),
): FengShuiFacingTable[] {
  if (input?.kind === 'state')
    return [{ id: 'state', head: [S.notComputed], rows: [[sentenceOf(input.reason, S)]] }];
  if (input?.kind !== 'ring' || !ringIsValid(input)) return [];
  const name = (n: number) => (input.mountains[n - 1] as FengShuiFacingMountain).name;
  const degrees = (d: number) => fengShuiBearingText(d);
  return [
    {
      id: 'facing',
      head: [S.bearing, S.facingMountain, S.facingPalace, S.sittingMountain, S.sittingPalace],
      rows: [
        [
          degrees(input.facing.degrees),
          name(input.facing.number),
          palaceWord(S, input.facing.palace),
          name(input.sitting.number),
          palaceWord(S, input.sitting.palace),
        ],
      ],
    },
    {
      id: 'mountains',
      head: [S.number, S.mountain, S.from, S.upTo, S.mark],
      rows: input.mountains.map((m) => {
        const span = fengShuiMountainSpan(m.number);
        return [
          String(m.number),
          m.name,
          degrees(span.from),
          degrees(span.to),
          m.number === input.facing.number
            ? S.facing
            : m.number === input.sitting.number
              ? S.sitting
              : '',
        ];
      }),
    },
  ];
}
