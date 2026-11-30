// The Vedic nakshatra picture (MM.D wave 2, docs/handoffs/mm-diagrams-status.md 3.3): a ring of 27 equal parts of 13 degrees 20 minutes
// (360/27: each part holds four padas of 3 degrees 20 minutes) round the sidereal zodiac, 0 degrees AT THE TOP and the longitude
// increasing CLOCKWISE (the picture says so in a note at every density), each part named from `labels.nakshatra` by its number and name,
// and a mark for each of the nine grahas at its own sidereal longitude on the rim. The part holding the Moon is told by a heavier
// outline AND the word (the Moon's own name in the description, the row of the table twin, the tooltip), never by hue and with no
// caption of a "birth star". The marks of grahas that fall close together are spread by the wheel's `layoutBodies` (the squares pack
// into boxes and have no ring; the wheel's rule is the one for a circle) with a leader line back to the true longitude.
//
// WHAT IT READS (the server's place gate relies on this list): `payload.grahas[].{body, longitude, nakshatra, pada, nakshatra_lord}`,
// `payload.labels.nakshatra` (all 27 names in the order of the circle: the position of a key, counted from 1, is the part's number) and
// `payload.labels.lord[<key>]` for the `nakshatra_lord` keys of the grahas ONLY. It reads no `lagna`, no `houses`, no `grahas[].house`,
// `.dignity`, `.rashi`, `.degree` or `.retrograde`, no `panchang`, no `dasha` and no block (`vargas`, `ashtakavarga`). `labels.lord` is never
// enumerated: its key set gains the Ascendant's lord when a place exists, so the object as a whole is place-dependent, a single key is
// not. The graha longitudes are place-free (`vedic.test.ts`: the nine rows without a place equal those with one, but for `house`).
//
// A payload whose `labels.nakshatra` does not hold exactly 27 names (a snapshot stored before the SPEC 12.13 round R-5a2: it holds only
// the keys the chart used) draws ONE frame with ONE sentence and nothing derived from the partial list: never a ring with unnamed parts.
// A graha the payload has no usable position for (absent, or a longitude that is not a finite number in 0..360, or a key that is not
// one of the 27) is not drawn and is said: a note under the picture, and `drawn: false` in the table twin.
//
// The lord of EVERY part cannot be told from the payload (it follows the dasha table, which this picture does not read), so the density
// `full` writes the lord's name in the parts that hold a graha only: the lord the payload gives that graha (`nakshatra_lord`).
//
// Names and numbers only (P2): nothing says what a nakshatra, a pada, a graha or a lord means; no longitude is written in any text. Neutral
// tones only: every part has the same fill and stroke; no colour by lord, no strong or weak. No new tone, role, layer name, glyph key or
// node type. One number per text node (a note that gives a width has two), no run of 8 digits in any text.
// Keys are language independent and index based: `vedic.nakshatra.part.<n>[.frame|.index|.name|.lord]`, `vedic.nakshatra.pada.<n>[.<k>]`,
// `vedic.nakshatra.body.<id>[.dot|.leader|.name|.pada]`, `vedic.nakshatra.moon.outline`, `vedic.nakshatra.caption`,
// `vedic.nakshatra.note.<name>.<line>`, `vedic.nakshatra.state.*`.
import { VEDIC_GRAHAS, type VedicGraha } from '../providers/chart-data-vedic.js';
import type { VedicPayload } from '../providers/vedic.js';
import { layoutBodies, radialLabel } from './geometry.js';
import { wrapText } from './header.js';
import {
  type Density,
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
import { type VedicNakshatraStrings, vedicNakshatraWords } from './vedic-nakshatra-strings.js';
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

// ---- the closed lists ------------------------------------------------------------------------------------------------------------

/** The families of node keys the picture uses (a key is `vedic.` + one of these + `.` + more, or exactly one of these). A test holds every key to the list. */
export const VEDIC_NAKSHATRA_MARKS = [
  'nakshatra.background',
  'nakshatra.caption',
  'nakshatra.part',
  'nakshatra.pada',
  'nakshatra.moon',
  'nakshatra.body',
  'nakshatra.note',
  'nakshatra.state',
] as const;

/** The names of the glossary terms this picture adds, namespace `vedic` (a guide serves them: `vedic-glossary`). */
export const VEDIC_NAKSHATRA_TERM_NAMES = ['nakshatra', 'pada'] as const;
/**
 * The term ids of the picture that are NOT yet in `terms.ts` (the wiring adds them to `SPACES['vedic-nakshatra']`): `vedic:nakshatra` on
 * every part and on the word in the middle, `vedic:pada` on the pada ticks and on the pada number beside a graha. They are set on the
 * nodes directly (`termProp` would drop an id the closed list does not hold yet).
 */
export const VEDIC_NAKSHATRA_TERMS: readonly string[] = VEDIC_NAKSHATRA_TERM_NAMES.map(
  (n) => `vedic:${n}`,
);
/** The ids a graha mark carries: the squares' ids (the seven planets, and Rahu and Ketu as the north and the south node). */
export const VEDIC_NAKSHATRA_GRAHA_TERMS: readonly string[] = [
  'planet:sun',
  'planet:moon',
  'planet:mars',
  'planet:mercury',
  'planet:jupiter',
  'planet:venus',
  'planet:saturn',
  'point:north-node',
  'point:south-node',
];
const NAKSHATRA_TERM = 'vedic:nakshatra';
const PADA_TERM = 'vedic:pada';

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

// ---- the input -------------------------------------------------------------------------------------------------------------------

/** One graha the picture can draw. */
export type VedicNakshatraGraha = {
  body: VedicGraha;
  /** Sidereal degrees, exactly the payload's (6 decimals): only the place of the mark, never written. */
  longitude: number;
  /** The part, 1 to 27: the position of the payload's `nakshatra` key in `labels.nakshatra`. */
  index: number;
  /** The part's name. */
  name: string;
  /** 1 to 4, the payload's. */
  pada: number;
  /** The name of the payload's `nakshatra_lord` (its key when `labels.lord` has none). */
  lord: string;
};
export type VedicNakshatraInput =
  | {
      status: 'ok';
      /** The 27 names in the order of the circle from 0 degrees. */
      names: readonly string[];
      /** The grahas drawn, in the payload's order. */
      grahas: readonly VedicNakshatraGraha[];
      /** The grahas with no usable position, in the order of `VEDIC_GRAHAS`. */
      missing: readonly VedicGraha[];
    }
  /** The payload holds no list of all 27 names: the calm typed state. */
  | { status: 'names_missing' };

/** One row of the table twin: one for each of the nine grahas, in the order of `VEDIC_GRAHAS`. One number in each cell. */
export type VedicNakshatraRow = {
  body: VedicGraha;
  /** False: the payload has no usable position for this graha (the other fields are null). */
  drawn: boolean;
  longitude: number | null;
  index: number | null;
  name: string | null;
  pada: number | null;
  lord: string | null;
  /** The row of the Moon is told by the word (the graha's name in the first column) and the heavier outline of its part. */
  moon: boolean;
};

export type VedicNakshatraOptions = {
  /** `en`, `zh-CN` or `zh-TW`: picks the words (the nakshatra and lord names are the payload's, in every language). */
  language?: string;
  /** Default: the style's density, else `labelled`. `glyphs`: the numbers and the marks; `full` adds the pada ticks, the pada beside each mark and the lord's name. */
  density?: Density;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** The look (ADR-0075). Never changes a calculation. */
  style?: ChartStyle;
  /** The words, when the caller has them (default: `vedicNakshatraWords(language)`). */
  strings?: VedicNakshatraStrings;
};

// ---- the adapter -------------------------------------------------------------------------------------------------------------------

const own = <T>(o: Record<string, T> | undefined, k: string): T | undefined =>
  o && Object.hasOwn(o, k) ? o[k] : undefined;
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const isGraha = (b: unknown): b is VedicGraha => (VEDIC_GRAHAS as readonly unknown[]).includes(b);
const NAMES = 27;

/**
 * The nakshatra ring of a stored payload as the picture reads it. Null for a payload with no grahas at all (nothing to draw);
 * `names_missing` when `labels.nakshatra` does not hold 27 names. `_language` is kept so that the web calls the adapters alike: the
 * payload's labels are in one language.
 */
export function vedicNakshatraOf(
  payload: VedicPayload,
  _language = 'en',
): VedicNakshatraInput | null {
  const rows = payload?.grahas;
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const labels = payload.labels?.nakshatra;
  const keys = labels && typeof labels === 'object' ? Object.keys(labels) : [];
  if (
    keys.length !== NAMES ||
    keys.some((k) => typeof labels?.[k] !== 'string' || labels[k] === '')
  )
    return { status: 'names_missing' };
  const grahas: VedicNakshatraGraha[] = [];
  for (const g of rows) {
    const index = keys.indexOf(g?.nakshatra) + 1;
    if (
      !isGraha(g?.body) ||
      grahas.some((x) => x.body === g.body) ||
      !finite(g.longitude) ||
      g.longitude < 0 ||
      g.longitude > 360 ||
      index < 1 ||
      !Number.isInteger(g.pada) ||
      g.pada < 1 ||
      g.pada > 4
    )
      continue;
    grahas.push({
      body: g.body,
      longitude: g.longitude,
      index,
      name: labels?.[g.nakshatra] as string,
      pada: g.pada,
      lord: own(payload.labels?.lord, g.nakshatra_lord) || String(g.nakshatra_lord ?? ''),
    });
  }
  return {
    status: 'ok',
    names: keys.map((k) => labels?.[k] as string),
    grahas,
    missing: VEDIC_GRAHAS.filter((b) => !grahas.some((g) => g.body === b)),
  };
}

/** The table twin: one row for each of the nine grahas. Empty for the typed state (the table of the grahas is the tab's own). */
export function vedicNakshatraRows(input: VedicNakshatraInput): VedicNakshatraRow[] {
  if (input.status !== 'ok') return [];
  return VEDIC_GRAHAS.map((body) => {
    const g = input.grahas.find((x) => x.body === body);
    return {
      body,
      drawn: g !== undefined,
      longitude: g?.longitude ?? null,
      index: g?.index ?? null,
      name: g?.name ?? null,
      pada: g?.pada ?? null,
      lord: g?.lord ?? null,
      moon: body === 'moon',
    };
  });
}

// ---- geometry ----------------------------------------------------------------------------------------------------------------------

/** The drawing frame: 640 wide, the ring about (320, 304) between two radii (the marks and their pada numbers reach 286 out); the notes begin at `notesAt`. */
export const NAKSHATRA_FRAME = {
  width: 640,
  cx: 320,
  cy: 304,
  rOut: 232,
  rIn: 84,
  notesAt: 604,
} as const;
/** A part is 360/27 degrees (13 degrees 20 minutes) and a pada a quarter of it. */
export const NAKSHATRA_PART = 360 / NAMES;
export const NAKSHATRA_PADA = NAKSHATRA_PART / 4;
/** The nearest two marks may be, in degrees of the circle (the labels are 14 high and about 22 wide at 262 from the centre: 29 px). */
export const NAKSHATRA_MIN_GAP = 6.5;
const { width: W, cx, cy, rOut, rIn, notesAt } = NAKSHATRA_FRAME;
/** Where the labels of the marks stand: the leader lines end at `LEADER`, the label is centred on `LABEL`, the pada number on `PADA_AT`. */
const R = {
  dot: rOut,
  leader: 249,
  label: 262,
  padaAt: 281,
  name: 220,
  index: 95,
  mid: (rOut + rIn) / 2,
} as const;

/** The point `r` from the centre at `bearing` degrees clockwise from the top (0 degrees of the zodiac). */
export function nakshatraPoint(bearing: number, r: number): { x: number; y: number } {
  const a = (bearing * Math.PI) / 180;
  return { x: round2(cx + r * Math.sin(a)), y: round2(cy - r * Math.cos(a)) };
}
const pointText = (bearing: number, r: number) => {
  const p = nakshatraPoint(bearing, r);
  return `${p.x} ${p.y}`;
};
/** The annular sector of part `i` (1 to 27), clockwise from `(i - 1)` parts. */
function partPath(i: number): string {
  const b0 = (i - 1) * NAKSHATRA_PART;
  const b1 = i * NAKSHATRA_PART;
  return `M${pointText(b0, rOut)} A${rOut} ${rOut} 0 0 1 ${pointText(b1, rOut)} L${pointText(b1, rIn)} A${rIn} ${rIn} 0 0 0 ${pointText(b0, rIn)} Z`;
}

const ASCENT = 0.8;
const DESCENT = 0.22;
const middleOf = (y: number, size: number) => y + ((ASCENT - DESCENT) / 2) * size;
const fill = (t: string, names: string) => t.replace('{names}', names);

type TextExtra = {
  anchor?: TextNode['anchor'];
  weight?: TextNode['weight'];
  role?: Role;
  term?: string;
  rotate?: number;
  dy?: number;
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
  ...(extra.term !== undefined ? { term: extra.term } : {}),
  ...(extra.rotate !== undefined ? { rotate: round2(extra.rotate) } : {}),
  ...(extra.dy !== undefined ? { dy: round2(extra.dy) } : {}),
});

// ---- the builder -------------------------------------------------------------------------------------------------------------------

/** The scene of a Vedic payload, or null when it has no grahas to draw. A payload without the 27 names gives the typed state, not null. */
export function buildVedicNakshatraScene(
  payload: VedicPayload,
  options: VedicNakshatraOptions = {},
): Scene | null {
  const input = vedicNakshatraOf(payload, options.language ?? 'en');
  return input ? buildVedicNakshatraInputScene(input, options) : null;
}

/** The scene of an input, or null when the input is not a ring (a part number or a longitude out of range, a name that is not text). */
export function buildVedicNakshatraInputScene(
  input: VedicNakshatraInput,
  options: VedicNakshatraOptions = {},
): Scene | null {
  return styled(options.style, () => build(input, options));
}

function valid(i: VedicNakshatraInput | null | undefined): boolean {
  if (i?.status === 'names_missing') return true;
  if (i?.status !== 'ok') return false;
  return (
    Array.isArray(i.names) &&
    i.names.length === NAMES &&
    i.names.every((n) => typeof n === 'string' && n !== '') &&
    Array.isArray(i.grahas) &&
    Array.isArray(i.missing) &&
    i.grahas.every(
      (g, k) =>
        isGraha(g?.body) &&
        i.grahas.findIndex((x) => x.body === g.body) === k &&
        finite(g.longitude) &&
        g.longitude >= 0 &&
        g.longitude <= 360 &&
        Number.isInteger(g.index) &&
        g.index >= 1 &&
        g.index <= NAMES &&
        Number.isInteger(g.pada) &&
        g.pada >= 1 &&
        g.pada <= 4 &&
        typeof g.name === 'string' &&
        typeof g.lord === 'string',
    ) &&
    i.missing.every(isGraha)
  );
}

function build(input: VedicNakshatraInput, options: VedicNakshatraOptions): Scene | null {
  if (!valid(input)) return null;
  // A style's words (`vedic.graha.<id>`) over the caller's.
  const S = withLabels(
    options.strings ?? vedicNakshatraWords(options.language ?? 'en'),
    'vedic',
    options.style?.labels,
  );
  const density =
    options.density ?? (layoutOf(options.style).density as Density | undefined) ?? 'labelled';
  if (input.status !== 'ok') return stateScene(S, density, options.label);
  const glyphs = density === 'glyphs';
  const full = density === 'full';
  const rel: Relations = new Map();
  const abbrOf = (body: string) =>
    Object.hasOwn(S.graha, body) ? S.graha[body as VedicGraha] : body;

  const occupied = new Map<number, VedicNakshatraGraha[]>();
  for (const g of input.grahas) occupied.set(g.index, [...(occupied.get(g.index) ?? []), g]);
  const moon = input.grahas.find((g) => g.body === 'moon');

  // ---- the 27 parts, the pada ticks, the number and the name of each ----
  const gridNodes: SceneNode[] = [];
  const padaNodes: SceneNode[] = [];
  const signNodes: SceneNode[] = [];
  for (let i = 1; i <= NAMES; i++) {
    const key = `vedic.nakshatra.part.${i}`;
    const name = input.names[i - 1] as string;
    const who = occupied.get(i) ?? [];
    const mid = (i - 0.5) * NAKSHATRA_PART;
    gridNodes.push(
      group(
        key,
        [
          {
            type: 'path',
            key: `${key}.frame`,
            role: 'cell',
            d: partPath(i),
            tone: 'line.strong',
            fill: 'face',
            width: 1.25,
          },
        ],
        {
          role: 'cell',
          label: `${i}${S.comma}${name}`,
          title: [name, ...who.map((g) => S.grahaName[g.body])].join(S.comma),
          term: NAKSHATRA_TERM,
        },
      ),
    );
    // The number: upright, in the middle of the ring when it is all there is, at the inner end when the name fills the rest.
    const at = nakshatraPoint(mid, glyphs ? R.mid : R.index);
    const size = glyphs ? 17 : 12;
    signNodes.push(
      text(`${key}.index`, String(i), at.x, middleOf(at.y, size), size, glyphs ? 'ink' : 'muted', {
        anchor: 'middle',
        role: 'number',
      }),
    );
    relate(rel, key, `${key}.index`);
    if (glyphs) continue;
    // The name runs along the spoke from near the rim inward, upright on both halves; in the parts that hold a graha, `full` writes the lord under it.
    const along = radialLabel(90 - mid);
    const start = nakshatraPoint(mid, R.name);
    const stacked = full && who.length > 0;
    const place = (size: number, offset: number, k: string, s: string, tone: Tone) =>
      text(`${key}.${k}`, s, start.x, start.y, size, tone, {
        anchor: along.anchor,
        rotate: along.rotate,
        dy: 0.35 * size + offset,
        role: 'name',
      });
    signNodes.push(place(11, stacked ? -5.5 : 0, 'name', name, 'ink'));
    relate(rel, key, `${key}.name`);
    if (stacked) {
      signNodes.push(
        place(
          9.5,
          6.5,
          'lord',
          `${S.lordWord}${S.colon}${(who[0] as VedicNakshatraGraha).lord}`,
          'muted',
        ),
      );
      relate(rel, key, `${key}.lord`);
    }
    if (full) {
      const ticks: SceneNode[] = [1, 2, 3].map((k) => {
        const b = (i - 1) * NAKSHATRA_PART + k * NAKSHATRA_PADA;
        return line(
          `vedic.nakshatra.pada.${i}.${k}`,
          nakshatraPoint(b, rOut),
          nakshatraPoint(b, rOut - 8),
          'line',
          0.75,
          { role: 'tick' },
        );
      });
      padaNodes.push(
        group(`vedic.nakshatra.pada.${i}`, ticks, {
          role: 'tick',
          label: S.padaWord,
          term: PADA_TERM,
        }),
      );
      relate(rel, key, `vedic.nakshatra.pada.${i}`);
    }
  }

  // ---- the word in the middle, and the outline of the part that holds the Moon ----
  const cycleNodes: SceneNode[] = [];
  if (!glyphs)
    cycleNodes.push(
      text('vedic.nakshatra.caption', S.caption, cx, middleOf(cy, 14), 14, 'ink', {
        anchor: 'middle',
        weight: 'bold',
        role: 'summary',
        term: NAKSHATRA_TERM,
      }),
    );
  if (moon) {
    const key = 'vedic.nakshatra.moon.outline';
    cycleNodes.push({
      type: 'path',
      key,
      role: 'mark',
      d: partPath(moon.index),
      tone: 'ink',
      width: 3,
      label: S.grahaName.moon,
    });
    relate(rel, key, `vedic.nakshatra.part.${moon.index}`);
    relate(rel, key, 'vedic.nakshatra.body.moon');
  }

  // ---- the grahas: a dot at the longitude, a leader to the label, the abbreviation, at `full` the pada ----
  const bodyNodes: SceneNode[] = [];
  const shown = layoutBodies(
    input.grahas.map((g) => g.longitude),
    NAKSHATRA_MIN_GAP,
  );
  input.grahas.forEach((g, k) => {
    const id = `vedic.nakshatra.body.${g.body}`;
    const at = shown[k] as number;
    const label = nakshatraPoint(at, R.label);
    const abbr = abbrOf(g.body);
    bodyNodes.push(
      group(
        id,
        [
          circle(`${id}.dot`, nakshatraPoint(g.longitude, R.dot), 3, 'ink', 1, {
            role: 'body',
            fill: 'ink',
          }),
          line(
            `${id}.leader`,
            nakshatraPoint(g.longitude, R.dot + 3),
            nakshatraPoint(at, R.leader),
            'ink',
            1,
            { role: 'tick' },
          ),
          text(`${id}.name`, abbr, label.x, middleOf(label.y, 14), 14, 'ink', {
            anchor: 'middle',
            role: 'name',
          }),
        ],
        {
          role: 'body',
          label: S.grahaName[g.body],
          title: `${S.grahaName[g.body]}${S.colon}${g.index}${S.comma}${g.name}${S.comma}${S.padaWord} ${g.pada}`,
          ...grahaTerm(g.body),
        },
      ),
    );
    relate(rel, id, `vedic.nakshatra.part.${g.index}`);
    if (full) {
      const p = nakshatraPoint(at, R.padaAt);
      const pk = `${id}.pada`;
      padaNodes.push(
        text(pk, String(g.pada), p.x, middleOf(p.y, 10), 10, 'muted', {
          anchor: 'middle',
          role: 'number',
          term: PADA_TERM,
        }),
      );
      relate(rel, id, pk);
    }
  });

  // ---- the notes under the picture: where 0 degrees is (always), the width of a part and of a pada, what is not placed ----
  const notes: [string, string][] = [['zero', S.zero]];
  if (!glyphs) notes.push(['size', S.partSize]);
  if (full) notes.push(['pada', S.padaSize]);
  if (input.missing.length > 0)
    notes.push(['missing', fill(S.missing, input.missing.map(abbrOf).join(S.comma))]);
  const noteNodes: SceneNode[] = [];
  let lines = 0;
  for (const [name, words] of notes)
    wrapText(words, 11, 600).forEach((l, j) => {
      noteNodes.push(
        text(
          `vedic.nakshatra.note.${name}.${j}`,
          l,
          W / 2,
          notesAt + 16 * lines + ASCENT * 11,
          11,
          'muted',
          { anchor: 'middle', role: 'summary' },
        ),
      );
      lines++;
    });
  const height = notesAt + 16 * lines + 8;

  const layers: Layer[] = [
    {
      name: 'background',
      nodes: [
        {
          type: 'rect',
          key: 'vedic.nakshatra.background',
          role: 'background',
          x: 0,
          y: 0,
          w: W,
          h: height,
          tone: 'paper',
          fill: 'paper',
          width: 1,
        },
        ...noteNodes,
      ],
    },
    { name: 'grid', nodes: gridNodes },
    { name: 'degrees', nodes: padaNodes },
    { name: 'signs', nodes: signNodes },
    { name: 'cycles', nodes: cycleNodes },
    { name: 'bodies', nodes: bodyNodes },
  ];
  applyLinks(layers, rel);

  const facts = input.grahas
    .map(
      (g) =>
        `${S.grahaName[g.body]}${S.colon}${g.index}${S.comma}${g.name}${S.comma}${S.padaWord} ${g.pada}`,
    )
    .join(S.semi);
  return makeScene({
    width: W,
    height,
    title: options.label ? `${S.title}: ${options.label}` : S.title,
    desc: [
      glyphs ? S.descGlyphs : S.desc,
      `${S.zero}${S.stop}`,
      facts ? `${facts}${S.stop}` : '',
      input.missing.length > 0
        ? `${fill(S.missing, input.missing.map((b) => S.grahaName[b]).join(S.comma))}${S.stop}`
        : '',
    ]
      .filter(Boolean)
      .join(' '),
    density,
    layers,
  });
}

/** The typed state of a payload that holds no list of the 27 names: one frame, one sentence, nothing from the partial list. */
function stateScene(S: VedicNakshatraStrings, density: Density, label: string | undefined): Scene {
  const sentence = wrapText(S.unnamed, 13, 560);
  const frameH = 24 + 20 * sentence.length + 16;
  const height = frameH + 40;
  const layers: Layer[] = [
    {
      name: 'background',
      nodes: [
        {
          type: 'rect',
          key: 'vedic.nakshatra.background',
          role: 'background',
          x: 0,
          y: 0,
          w: W,
          h: height,
          tone: 'paper',
          fill: 'paper',
          width: 1,
        },
        {
          type: 'rect',
          key: 'vedic.nakshatra.state.frame',
          role: 'cell',
          x: 20,
          y: 20,
          w: W - 40,
          h: frameH,
          tone: 'line',
          fill: 'face',
          width: 1,
        },
        ...sentence.map((l, i) =>
          text(`vedic.nakshatra.state.text.${i}`, l, 40, 20 + 32 + 20 * i, 13, 'ink', {
            role: 'summary',
          }),
        ),
      ],
    },
  ];
  return makeScene({
    width: W,
    height,
    title: label ? `${S.title}: ${label}` : S.title,
    desc: S.unnamed,
    density,
    layers,
  });
}
