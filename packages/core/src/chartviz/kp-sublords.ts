// The KP sub lord picture (MM.D wave 3, docs/handoffs/mm-diagrams-status.md 3.3, the first picture of the KP tab): the sidereal zodiac as
// TWELVE ROWS, one for each sign, because 249 parts do not fit one bar on a phone (a part is about 1.4 degrees). A row is a bar of 30 degrees
// divided into the parts of the pack's table, each part exactly as wide as its arc (540 units for 108,000 arcseconds: 0.005 a second, so a
// part of 2,400 seconds is 12 units wide), and, under it, a second bar of the nakshatras (13 degrees 20 minutes, cut where a sign ends).
// Above a row the nine planets stand as dots at their longitude with a leader to a short name; under it the twelve cusps (only when the
// payload holds them) stand as ticks at their longitude with a leader to their number. Neither is told by colour or weight: the form (a dot,
// a tick) and the place (above, under) tell them, and no part, nakshatra or mark is emphasised.
//
// WHAT IT READS (the server's place gate relies on this list; `kp-gate.test.ts` of the server holds the payload-level rule):
//   `payload.planets[].{body, longitude, nakshatra, sign_lord, star_lord, sub_lord, sub_sub_lord}`;
//   `payload.cusps.status`, and for `unavailable` `payload.cusps.reason` ONLY; for `ok` `payload.cusps.fallback` and
//   `payload.cusps.rows[].{cusp, longitude, nakshatra, sign_lord, star_lord, sub_lord, sub_sub_lord}` (the place's one field);
//   `payload.table.{lords[].id, first_star_lord, parts[]}` (the ring and the 249 parts: fixed pack data, no place, no birth);
//   `payload.labels.{nakshatra, lord, rashi}` (whole lists since SPEC 12.17, R-5c2: fixed pack data, the same with, without and with the
//   place withheld, which `kp.test.ts` asserts). It reads no `options`, no `library`, no `pack`, no `approximate_time` and no `rashi`,
//   `degree` or `years`: the sign of a point is floor(longitude / 30), the arcseconds of the table are never written anywhere.
// The bars do not depend on the place: a place-free file, a file with the place withheld and a file with the place hold the same rows,
// the same parts and the same marks of the nine planets, and the same height; only the layer `houses` (the cusp marks, the one layer the
// export gate's scan already treats as the place's) and one note differ.
//
// A payload without `table` (stored before SPEC 12.17, round R-5c2) or with a table that is not a division of the circle into parts that
// each lie inside one sign and one nakshatra is the typed state `table_missing`; a payload whose `labels.nakshatra` does not hold 27 names
// or whose `labels.lord` does not name every lord of the ring is `names_missing`: ONE frame with ONE sentence, never a bar with unnamed parts.
// A planet with no usable position (absent, not a number, outside 0..360, a name that is not one of the nine) is not drawn and is said: a
// note under the picture and `drawn: false` in the table twin. The cusps are drawn only when all twelve are usable; else one calm line.
//
// DENSITIES: `glyphs` the divisions (both bars), the sign numbers and the marks; `labelled` adds the sign names and the nakshatra numbers;
// `full` adds the sub lord's short name in every part wide enough to hold it and the star lord's short name beside each nakshatra number.
// A part too narrow for two letters carries no text at all (its name is in its tooltip and in the table twin).
// ARCSECONDS ARE NEVER DRAWN: widths and positions are coordinates, and the only digits in a text node are a sign number, a cusp number,
// a nakshatra number and the two counts of one note (the number of parts and of nakshatras), so no run of 8 digits can reach the redactor.
//
// Names and numbers only (P2): no significator, no "ruling planet", no cusp meaning, no sentence of what a lord is. Neutral tones only;
// no new tone, role, layer name, glyph key or node type. Keys are language independent: `kp.sublords.background`, `.row.<n>[.number|.name]`,
// `.part.<n>[.frame|.name]`, `.nak.<row>.<n>[.frame|.index|.lord]`, `.body.<id>[.dot|.leader|.name]`, `.cusp.<n>[.leader|.name]`,
// `.note.<name>.<line>`, `.state.*`.
import { KP_BODIES, type KpBody, type KpPayload } from '../providers/kp.js';
import { layoutBodies } from './geometry.js';
import { wrapText } from './header.js';
import { type KpSublordsStrings, kpSublordsWords } from './kp-sublords-strings.js';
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
import { vedicSpan } from './vedic-square.js';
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

/** The families of node keys the picture uses (a key is `kp.` + one of these + `.` + more, or exactly one of these). A test holds every key to the list. */
export const KP_SUBLORDS_MARKS = [
  'sublords.background',
  'sublords.row',
  'sublords.part',
  'sublords.nak',
  'sublords.body',
  'sublords.cusp',
  'sublords.note',
  'sublords.state',
] as const;

/**
 * The term ids of the picture that are NOT yet in `terms.ts` (the wiring adds them to `SPACES['kp-sublords']`, namespace `kp`, a guide
 * `kp-glossary` serves them): `kp:sub-lord` on every part of the upper bar, `kp:star-lord` on every nakshatra of the lower bar and
 * `kp:cusp` on every cusp mark. They are set on the nodes directly (`termProp` would drop an id the closed list does not hold yet).
 * `kp:sign-lord` and `kp:sub-sub-lord` are NOT used here (no node stands for either: they are columns of the table twin).
 */
export const KP_SUBLORDS_TERM_NAMES = ['sub-lord', 'star-lord', 'cusp'] as const;
export const KP_SUBLORDS_TERMS: readonly string[] = KP_SUBLORDS_TERM_NAMES.map((n) => `kp:${n}`);
const SUB_LORD_TERM = 'kp:sub-lord';
const STAR_LORD_TERM = 'kp:star-lord';
const CUSP_TERM = 'kp:cusp';
/** The ids a planet mark carries (existing ids): the seven planets, and Rahu and Ketu as the north and the south node. */
export const KP_SUBLORDS_PLANET_TERMS: readonly string[] = [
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
const PLANET_TERM: Readonly<Record<string, readonly [string, string]>> = {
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
const planetTerm = (body: string) => {
  const pair = Object.hasOwn(PLANET_TERM, body) ? PLANET_TERM[body] : undefined;
  return pair ? termProp(pair[0], pair[1]) : {};
};

// ---- the input -------------------------------------------------------------------------------------------------------------------

/** The circle in arcseconds, a sign, and a nakshatra (a twenty-seventh): the arithmetic of SPEC 12.17. */
export const KP_CIRCLE_ARCSEC = 1_296_000;
export const KP_SIGN_ARCSEC = 108_000;
export const KP_NAKSHATRA_ARCSEC = 48_000;
const NAKSHATRAS = 27;
const SIGNS = 12;
const MAX_PARTS = 600;
const MAX_LORDS = 12;

/** One part of the table with what follows from the list and the ring: its sign (from 0), its nakshatra (from 1) and the lords. */
export type KpSublordsPart = {
  /** Where it starts and ends, in arcseconds from 0 degrees. Never written in a text. */
  start: number;
  to: number;
  sign: number;
  nak: number;
  /** Lord ids. */
  star: string;
  sub: string;
};

/** One point (a planet or a cusp) with the names of its lords: exactly the payload's, never worked out again. */
export type KpSublordsPoint = {
  kind: 'planet' | 'cusp';
  /** The body id, or the cusp number as text. */
  id: string;
  /** 1 to 12 for a cusp, else null. */
  number: number | null;
  /** Sidereal degrees, exactly the payload's (6 decimals): only the place of the mark, never written in the picture. */
  longitude: number;
  /** 1 to 12: floor(longitude / 30) + 1. */
  sign: number;
  /** The nakshatra's name by the payload's key ('' when `labels.nakshatra` has none). */
  nakshatra: string;
  signLord: string;
  starLord: string;
  subLord: string;
  /** Null while the payload's option `sub_sub` is off. */
  subSubLord: string | null;
};

export type KpSublordsCusps =
  | { status: 'ok'; points: readonly KpSublordsPoint[]; polar: boolean }
  /** The place gate withheld the place (`place_withheld`); the payload holds nothing of the place. */
  | { status: 'withheld' }
  /** The birth has no place (`location_required`). */
  | { status: 'no_place' }
  /** The cusps are absent or not all twelve usable. */
  | { status: 'unusable' };

export type KpSublordsInput =
  | {
      status: 'ok';
      table: {
        /** Lord ids in the ring's order. */
        lords: readonly string[];
        /** The position in the ring, from 0, of the lord of the first nakshatra. */
        first_star_lord: number;
        /** `[to, sub]` in order from 0 degrees, `to` in arcseconds. */
        parts: readonly (readonly [number, string])[];
      };
      names: {
        /** The 27 names in the order of the circle. */
        nakshatra: readonly string[];
        /** A name for every lord id of the ring. */
        lord: Readonly<Record<string, string>>;
        /** The 12 names in the order of the zodiac, or null when the payload does not hold all twelve. */
        rashi: readonly string[] | null;
      };
      /** The planets drawn, in the payload's order. */
      planets: readonly KpSublordsPoint[];
      /** The planets with no usable position, in the order of `KP_BODIES`. */
      missing: readonly KpBody[];
      cusps: KpSublordsCusps;
    }
  /** The payload holds no usable table (stored before round R-5c2). */
  | { status: 'table_missing' }
  /** The payload does not name the 27 nakshatras and all the lords. */
  | { status: 'names_missing' };

/** One row of the table twin: one for each of the nine planets, then (when the payload holds them) one for each of the twelve cusps. One number in each cell. */
export type KpSublordsRow = {
  kind: 'planet' | 'cusp';
  /** The planet's id, or null for a cusp. */
  body: KpBody | null;
  /** The cusp's number, or null for a planet. */
  cusp: number | null;
  /** False: the payload has no usable position for this planet (the other fields are null). */
  drawn: boolean;
  longitude: number | null;
  sign: number | null;
  signName: string | null;
  nakshatra: string | null;
  signLord: string | null;
  starLord: string | null;
  subLord: string | null;
  subSubLord: string | null;
};

export type KpSublordsOptions = {
  /** `en`, `zh-CN` or `zh-TW`: picks the words (the nakshatra, lord and sign names are the payload's, in every language). */
  language?: string;
  /** Default: the style's density, else `labelled`. */
  density?: Density;
  /** Already redacted text for the title (a pseudonym, or none). Never a raw name. */
  label?: string;
  /** The look (ADR-0075). Never changes a calculation. */
  style?: ChartStyle;
  /** The words, when the caller has them (default: `kpSublordsWords(language)`). */
  strings?: KpSublordsStrings;
};

// ---- the adapter -------------------------------------------------------------------------------------------------------------------

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const own = (o: unknown, k: string): unknown =>
  o && typeof o === 'object' && Object.hasOwn(o, k) ? (o as Record<string, unknown>)[k] : undefined;
const text1 = (x: unknown): x is string => typeof x === 'string' && x !== '';
const isBody = (b: unknown): b is KpBody => (KP_BODIES as readonly unknown[]).includes(b);

/**
 * The parts of a table with their sign, nakshatra and star lord, or null when it is not a division of the circle: the parts start at 0 and
 * each starts where the one before it ends, the last ends at 1,296,000, each lies inside one sign and one nakshatra, each sub lord is in
 * the ring, and the star lord of nakshatra n is the lord at position (first_star_lord + n - 1) modulo the ring (SPEC 12.17).
 */
export function kpSublordsPartsOf(
  lords: readonly string[],
  firstStarLord: number,
  parts: readonly (readonly [number, string])[],
): KpSublordsPart[] | null {
  if (
    !Array.isArray(lords) ||
    lords.length < 1 ||
    lords.length > MAX_LORDS ||
    !lords.every(text1) ||
    new Set(lords).size !== lords.length ||
    !Number.isInteger(firstStarLord) ||
    firstStarLord < 0 ||
    firstStarLord >= lords.length ||
    !Array.isArray(parts) ||
    parts.length < 1 ||
    parts.length > MAX_PARTS
  )
    return null;
  const out: KpSublordsPart[] = [];
  let start = 0;
  for (const p of parts) {
    if (!Array.isArray(p) || p.length !== 2) return null;
    const [to, sub] = p;
    if (!finite(to) || to <= start || to > KP_CIRCLE_ARCSEC || !text1(sub) || !lords.includes(sub))
      return null;
    const sign = Math.floor(start / KP_SIGN_ARCSEC);
    const nak = Math.floor(start / KP_NAKSHATRA_ARCSEC);
    // a part lies inside one sign and one nakshatra
    if (
      Math.floor((to - 1e-6) / KP_SIGN_ARCSEC) !== sign ||
      Math.floor((to - 1e-6) / KP_NAKSHATRA_ARCSEC) !== nak
    )
      return null;
    out.push({
      start,
      to,
      sign,
      nak: nak + 1,
      star: lords[(firstStarLord + nak) % lords.length] as string,
      sub,
    });
    start = to;
  }
  return start === KP_CIRCLE_ARCSEC ? out : null;
}

/**
 * The index of the part that holds a longitude, by the lookup of SPEC 12.17: the longitude in thirds of an arcsecond (times 10,800),
 * rounded to a millionth of a third and taken modulo the circle, belongs to the part whose first position is not above it and whose last
 * is above it, so a longitude on a boundary belongs to the later part.
 */
export function kpSublordsPartOf(parts: readonly KpSublordsPart[], longitude: number): number {
  const thirds = (Math.round(longitude * 10_800 * 1e6) / 1e6) % (KP_CIRCLE_ARCSEC * 3);
  const i = parts.findIndex((p) => thirds < p.to * 3);
  return i < 0 ? parts.length - 1 : i;
}

/**
 * The KP table of a stored payload as the picture reads it. Null for a payload with no planets at all (nothing to draw), `table_missing`
 * for one without a usable table and `names_missing` for one that does not name every nakshatra and lord. `_language` is kept so that the
 * web calls the adapters alike: the payload's labels are in one language.
 */
export function kpSublordsOf(payload: KpPayload, _language = 'en'): KpSublordsInput | null {
  const rows = payload?.planets;
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const t = payload.table as unknown;
  const lordRows = own(t, 'lords');
  const lordIds: unknown[] = Array.isArray(lordRows) ? lordRows.map((l) => own(l, 'id')) : [];
  const first = own(t, 'first_star_lord');
  const parts = own(t, 'parts');
  if (
    !lordIds.every(text1) ||
    !Array.isArray(parts) ||
    !Number.isInteger(first) ||
    !kpSublordsPartsOf(lordIds as string[], first as number, parts as [number, string][])
  )
    return { status: 'table_missing' };

  const nakLabels = own(payload.labels, 'nakshatra');
  const nakKeys = nakLabels && typeof nakLabels === 'object' ? Object.keys(nakLabels) : [];
  const nakNames = nakKeys.map((k) => own(nakLabels, k));
  const lordLabels = own(payload.labels, 'lord');
  const lordNames: Record<string, string> = {};
  for (const id of lordIds as string[]) {
    const n = own(lordLabels, id);
    if (text1(n)) lordNames[id] = n;
  }
  if (
    nakKeys.length !== NAKSHATRAS ||
    !nakNames.every(text1) ||
    Object.keys(lordNames).length !== lordIds.length
  )
    return { status: 'names_missing' };
  const rashiLabels = own(payload.labels, 'rashi');
  const rashiNames =
    rashiLabels && typeof rashiLabels === 'object'
      ? Object.values(rashiLabels as Record<string, unknown>)
      : [];
  const rashi =
    rashiNames.length === SIGNS && rashiNames.every(text1) ? (rashiNames as string[]) : null;

  const lordName = (id: unknown): string => (text1(id) ? (own(lordNames, id) as string) || id : '');
  const pointOf = (
    row: unknown,
    kind: 'planet' | 'cusp',
    id: string,
    number: number | null,
  ): KpSublordsPoint | null => {
    const longitude = own(row, 'longitude');
    if (!finite(longitude) || longitude < 0 || longitude >= 360) return null;
    const nak = own(row, 'nakshatra');
    const sub = own(row, 'sub_sub_lord');
    return {
      kind,
      id,
      number,
      longitude,
      sign: Math.floor(longitude / 30) + 1,
      nakshatra: text1(nak) ? ((own(nakLabels, nak) as string | undefined) ?? '') : '',
      signLord: lordName(own(row, 'sign_lord')),
      starLord: lordName(own(row, 'star_lord')),
      subLord: lordName(own(row, 'sub_lord')),
      subSubLord: text1(sub) ? lordName(sub) : null,
    };
  };

  const planets: KpSublordsPoint[] = [];
  for (const r of rows) {
    const body = own(r, 'body');
    if (!isBody(body) || planets.some((p) => p.id === body)) continue;
    const p = pointOf(r, 'planet', body, null);
    if (p) planets.push(p);
  }

  const c = payload.cusps as unknown;
  let cusps: KpSublordsCusps = { status: 'unusable' };
  const status = own(c, 'status');
  if (status === 'unavailable') {
    const reason = own(c, 'reason');
    cusps =
      reason === 'place_withheld'
        ? { status: 'withheld' }
        : reason === 'location_required'
          ? { status: 'no_place' }
          : { status: 'unusable' };
  } else if (status === 'ok') {
    const cr = own(c, 'rows');
    const points: KpSublordsPoint[] = [];
    if (Array.isArray(cr))
      for (const r of cr) {
        const n = own(r, 'cusp');
        const p =
          Number.isInteger(n) && (n as number) >= 1 && (n as number) <= SIGNS
            ? pointOf(r, 'cusp', String(n), n as number)
            : null;
        if (p && !points.some((x) => x.number === p.number)) points.push(p);
      }
    if (points.length === SIGNS)
      cusps = {
        status: 'ok',
        points: points.sort((a, b) => (a.number as number) - (b.number as number)),
        polar: own(c, 'fallback') !== null && own(c, 'fallback') !== undefined,
      };
  }

  return {
    status: 'ok',
    table: {
      lords: lordIds as string[],
      first_star_lord: first as number,
      parts: (parts as [number, string][]).map(([to, sub]) => [to, sub] as const),
    },
    names: { nakshatra: nakNames as string[], lord: lordNames, rashi },
    planets,
    missing: KP_BODIES.filter((b) => !planets.some((p) => p.id === b)),
    cusps,
  };
}

/**
 * The table twin: one row for each of the nine planets in the order of `KP_BODIES`, then one for each of the twelve cusps when the
 * payload holds them. Empty for a typed state. Each cell holds one number or one name; the longitude is the payload's own number.
 */
export function kpSublordsRows(input: KpSublordsInput): KpSublordsRow[] {
  if (input.status !== 'ok') return [];
  const rashiOf = (p: KpSublordsPoint) => input.names.rashi?.[p.sign - 1] ?? null;
  const rowOf = (p: KpSublordsPoint): KpSublordsRow => ({
    kind: p.kind,
    body: p.kind === 'planet' ? (p.id as KpBody) : null,
    cusp: p.number,
    drawn: true,
    longitude: p.longitude,
    sign: p.sign,
    signName: rashiOf(p),
    nakshatra: p.nakshatra,
    signLord: p.signLord,
    starLord: p.starLord,
    subLord: p.subLord,
    subSubLord: p.subSubLord,
  });
  const planets = KP_BODIES.map((body): KpSublordsRow => {
    const p = input.planets.find((x) => x.id === body);
    return p
      ? rowOf(p)
      : {
          kind: 'planet',
          body,
          cusp: null,
          drawn: false,
          longitude: null,
          sign: null,
          signName: null,
          nakshatra: null,
          signLord: null,
          starLord: null,
          subLord: null,
          subSubLord: null,
        };
  });
  return [...planets, ...(input.cusps.status === 'ok' ? input.cusps.points.map(rowOf) : [])];
}

// ---- geometry ----------------------------------------------------------------------------------------------------------------------

/**
 * The drawing frame, in units. A row is `pitch` high: the planet labels (their centre `planet` below the top of the row), the upper bar of the
 * parts, the lower bar of the nakshatras, the cusp leaders and their numbers. A bar starts at `barX` and is `barW` wide for 30 degrees.
 */
export const KP_SUBLORDS_FRAME = {
  width: 688,
  barX: 112,
  barW: 540,
  top: 10,
  pitch: 80,
  planet: 10,
  upperTop: 24,
  upper: 20,
  lower: 12,
  cuspEnd: 62,
  cuspLabel: 70,
} as const;
const { width: W, barX, barW, top, pitch } = KP_SUBLORDS_FRAME;
const F = KP_SUBLORDS_FRAME;
/** Units for one arcsecond: 540 / 108,000 = 0.005. */
const K = barW / KP_SIGN_ARCSEC;
const barBottom = F.upperTop + F.upper + F.lower;
const notesAt = top + SIGNS * pitch + 4;
/** Two labels may be this near, in degrees of a row (planet names are about 18 units wide, cusp numbers about 12). */
const PLANET_GAP = 24 / (barW / 30);
const CUSP_GAP = 18 / (barW / 30);

/** The top of row `r` (0 to 11, the sign). */
export const kpSublordsRowTop = (r: number) => top + r * pitch;
/** Where an absolute position in arcseconds stands: its row (the sign, from 0) and the x of the bar. */
export function kpSublordsAt(arcsec: number): { row: number; x: number } {
  const row = Math.min(SIGNS - 1, Math.floor(arcsec / KP_SIGN_ARCSEC));
  return { row, x: round2(barX + (arcsec - row * KP_SIGN_ARCSEC) * K) };
}

/** The smallest size of a short name inside a part: a part too narrow for it carries no text (its name is in the tooltip and the twin). */
const MIN_NAME = 6;
const ASCENT = 0.8;
const DESCENT = 0.22;
const middleOf = (y: number, size: number) => y + ((ASCENT - DESCENT) / 2) * size;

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
  size: round2(size),
  tone,
  anchor: extra.anchor ?? 'start',
  script: scriptOf(s),
  ...(extra.weight ? { weight: extra.weight } : {}),
  ...(extra.role ? { role: extra.role } : {}),
});

/** The label positions (degrees into the sign, may leave 0..30 a little) of the marks of one row, no two nearer than `gap`. */
function spread(offsets: readonly number[], gap: number): number[] {
  // `layoutBodies` works round a circle: a cluster at the start of a sign comes back near 360, so bring it back to a small negative number.
  return layoutBodies(offsets, gap).map((v) => (v > 180 ? v - 360 : v));
}
const clampX = (x: number) => Math.min(Math.max(x, barX - 22), barX + barW + 22);
const fill = (t: string, v: { parts?: number; nak?: number; names?: string }) =>
  t
    .replace('{parts}', String(v.parts ?? ''))
    .replace('{nak}', String(v.nak ?? ''))
    .replace('{names}', v.names ?? '');

// ---- the builder -------------------------------------------------------------------------------------------------------------------

/** The scene of a KP payload, or null when it has no planets to draw. A payload without the table or the names gives the typed state, not null. */
export function buildKpSublordsScene(
  payload: KpPayload,
  options: KpSublordsOptions = {},
): Scene | null {
  const input = kpSublordsOf(payload, options.language ?? 'en');
  return input ? buildKpSublordsInputScene(input, options) : null;
}

/** The scene of an input, or null when the input is not a table (a part out of place, a name that is not text, a position out of range). */
export function buildKpSublordsInputScene(
  input: KpSublordsInput,
  options: KpSublordsOptions = {},
): Scene | null {
  return styled(options.style, () => build(input, options));
}

function valid(i: KpSublordsInput | null | undefined): boolean {
  if (i?.status === 'table_missing' || i?.status === 'names_missing') return true;
  if (i?.status !== 'ok') return false;
  const point = (p: KpSublordsPoint) =>
    finite(p?.longitude) &&
    p.longitude >= 0 &&
    p.longitude < 360 &&
    typeof p.id === 'string' &&
    typeof p.nakshatra === 'string' &&
    typeof p.signLord === 'string' &&
    typeof p.starLord === 'string' &&
    typeof p.subLord === 'string';
  const cuspsOk =
    i.cusps?.status === 'ok'
      ? Array.isArray(i.cusps.points) &&
        i.cusps.points.length === SIGNS &&
        i.cusps.points.every((p, k) => point(p) && p.number === k + 1)
      : ['withheld', 'no_place', 'unusable'].includes(i.cusps?.status);
  return (
    kpSublordsPartsOf(i.table?.lords, i.table?.first_star_lord, i.table?.parts) !== null &&
    Array.isArray(i.names?.nakshatra) &&
    i.names.nakshatra.length === NAKSHATRAS &&
    i.names.nakshatra.every(text1) &&
    i.table.lords.every((id) => text1(own(i.names.lord, id))) &&
    (i.names.rashi === null || (i.names.rashi.length === SIGNS && i.names.rashi.every(text1))) &&
    Array.isArray(i.planets) &&
    i.planets.every(
      (p, k) => point(p) && isBody(p.id) && i.planets.findIndex((x) => x.id === p.id) === k,
    ) &&
    Array.isArray(i.missing) &&
    i.missing.every(isBody) &&
    cuspsOk
  );
}

function build(input: KpSublordsInput, options: KpSublordsOptions): Scene | null {
  if (!valid(input)) return null;
  // A style's words (`vedic.graha.<id>`) over the caller's.
  const S = withLabels(
    options.strings ?? kpSublordsWords(options.language ?? 'en'),
    'vedic',
    options.style?.labels,
  );
  const density =
    options.density ?? (layoutOf(options.style).density as Density | undefined) ?? 'labelled';
  if (input.status !== 'ok') return stateScene(S, input.status, density, options.label);
  const parts = kpSublordsPartsOf(
    input.table.lords,
    input.table.first_star_lord,
    input.table.parts,
  ) as KpSublordsPart[];
  const glyphs = density === 'glyphs';
  const full = density === 'full';
  const named = !glyphs;
  const rel: Relations = new Map();
  const nameOf = (id: string) => (Object.hasOwn(input.names.lord, id) ? input.names.lord[id] : id);
  /** The short name of a lord: the squares' abbreviation for one of the nine grahas, else the first two characters of its name. */
  const abbrOf = (id: string) =>
    Object.hasOwn(S.graha, id)
      ? S.graha[id as KpBody]
      : Array.from(nameOf(id) as string)
          .slice(0, 2)
          .join('');
  const nakName = (n: number) => input.names.nakshatra[n - 1] as string;
  const lordsOf = (p: KpSublordsPoint) =>
    [p.signLord, p.starLord, p.subLord, ...(p.subSubLord === null ? [] : [p.subSubLord])].filter(
      (x) => x !== '',
    );

  // ---- the upper bar: every part, as wide as its arc ----
  const partNodes: SceneNode[] = [];
  const partKey = (i: number) => `kp.sublords.part.${i + 1}`;
  parts.forEach((p, i) => {
    const key = partKey(i);
    const t = kpSublordsRowTop(p.sign);
    const x = round2(barX + (p.start - p.sign * KP_SIGN_ARCSEC) * K);
    const w = round2((p.to - p.start) * K);
    const children: SceneNode[] = [
      {
        type: 'rect',
        key: `${key}.frame`,
        role: 'cell',
        x,
        y: t + F.upperTop,
        w,
        h: F.upper,
        tone: 'line',
        fill: 'face',
        width: 0.75,
      },
    ];
    if (full) {
      const abbr = abbrOf(p.sub);
      const size = Math.min(9, Math.floor(((w - 2) / vedicSpan(abbr, 1)) * 2) / 2);
      if (abbr !== '' && size >= MIN_NAME)
        children.push(
          text(
            `${key}.name`,
            abbr,
            x + w / 2,
            middleOf(t + F.upperTop + F.upper / 2, size),
            size,
            'ink',
            { anchor: 'middle', role: 'name' },
          ),
        );
    }
    partNodes.push(
      group(key, children, {
        role: 'cell',
        label: `${S.subLord} ${nameOf(p.sub)}`,
        title: [
          `${S.nakshatraWord} ${p.nak}`,
          nakName(p.nak),
          `${S.starLord} ${nameOf(p.star)}`,
          `${S.subLord} ${nameOf(p.sub)}`,
        ].join(S.comma),
        term: SUB_LORD_TERM,
      }),
    );
  });

  // ---- the lower bar: the nakshatras, cut where a sign ends ----
  const nakNodes: SceneNode[] = [];
  for (let r = 0; r < SIGNS; r++) {
    const t = kpSublordsRowTop(r);
    const from = Math.floor((r * KP_SIGN_ARCSEC) / KP_NAKSHATRA_ARCSEC);
    const last = Math.floor(((r + 1) * KP_SIGN_ARCSEC - 1) / KP_NAKSHATRA_ARCSEC);
    for (let k = from; k <= last; k++) {
      const a = Math.max(r * KP_SIGN_ARCSEC, k * KP_NAKSHATRA_ARCSEC);
      const b = Math.min((r + 1) * KP_SIGN_ARCSEC, (k + 1) * KP_NAKSHATRA_ARCSEC);
      const key = `kp.sublords.nak.${r + 1}.${k + 1}`;
      const x = round2(barX + (a - r * KP_SIGN_ARCSEC) * K);
      const w = round2((b - a) * K);
      const star = input.table.lords[(input.table.first_star_lord + k) % input.table.lords.length];
      const y = t + F.upperTop + F.upper;
      const children: SceneNode[] = [
        {
          type: 'rect',
          key: `${key}.frame`,
          role: 'cell',
          x,
          y,
          w,
          h: F.lower,
          tone: 'line.strong',
          fill: 'face',
          width: 1.25,
        },
      ];
      if (named) {
        const number = String(k + 1);
        children.push(
          text(`${key}.index`, number, x + 3, middleOf(y + F.lower / 2, 8), 8, 'muted', {
            role: 'number',
          }),
        );
        if (full && star !== undefined) {
          const lx = x + 3 + vedicSpan(number, 8) + 4;
          const abbr = abbrOf(star);
          if (lx + vedicSpan(abbr, 8) <= x + w - 2)
            children.push(
              text(`${key}.lord`, abbr, lx, middleOf(y + F.lower / 2, 8), 8, 'ink', {
                role: 'name',
              }),
            );
        }
      }
      nakNodes.push(
        group(key, children, {
          role: 'cell',
          label: `${S.nakshatraWord} ${k + 1}`,
          title: [
            `${S.nakshatraWord} ${k + 1}`,
            nakName(k + 1),
            `${S.starLord} ${star === undefined ? '' : nameOf(star)}`,
          ].join(S.comma),
          term: STAR_LORD_TERM,
        }),
      );
    }
  }

  // ---- the sign of each row: its number, and from `labelled` its name ----
  const rowNodes: SceneNode[] = [];
  for (let r = 0; r < SIGNS; r++) {
    const key = `kp.sublords.row.${r + 1}`;
    const mid = kpSublordsRowTop(r) + F.upperTop + (F.upper + F.lower) / 2;
    const name = input.names.rashi?.[r];
    const kids: SceneNode[] = named
      ? [
          text(`${key}.number`, String(r + 1), 26, middleOf(mid, 11), 11, 'ink', {
            anchor: 'end',
            role: 'number',
          }),
          ...(name
            ? [text(`${key}.name`, name, 32, middleOf(mid, 10), 10, 'muted', { role: 'name' })]
            : []),
        ]
      : [
          text(`${key}.number`, String(r + 1), barX - 10, middleOf(mid, 11), 11, 'ink', {
            anchor: 'end',
            role: 'number',
          }),
        ];
    rowNodes.push(
      group(key, kids, {
        role: 'sign',
        label: `${S.signWord} ${r + 1}`,
        title: name ? `${S.signWord} ${r + 1}${S.comma}${name}` : `${S.signWord} ${r + 1}`,
      }),
    );
  }

  // ---- the planets: a dot at the longitude on the upper bar, a leader to the label above ----
  const bodyNodes: SceneNode[] = [];
  for (let r = 0; r < SIGNS; r++) {
    const here = input.planets.filter((p) => Math.floor(p.longitude / 30) === r);
    if (here.length === 0) continue;
    const t = kpSublordsRowTop(r);
    const shown = spread(
      here.map((p) => p.longitude - r * 30),
      PLANET_GAP,
    );
    here.forEach((p, k) => {
      const id = `kp.sublords.body.${p.id}`;
      const trueX = round2(barX + (p.longitude - r * 30) * (barW / 30));
      const labelX = round2(clampX(barX + (shown[k] as number) * (barW / 30)));
      const body = p.id as KpBody;
      bodyNodes.push(
        group(
          id,
          [
            circle(`${id}.dot`, { x: trueX, y: t + F.upperTop }, 2.5, 'ink', 1, {
              role: 'body',
              fill: 'ink',
            }),
            line(
              `${id}.leader`,
              { x: trueX, y: t + F.upperTop - 2.5 },
              { x: labelX, y: t + F.planet + 7 },
              'ink',
              0.75,
              { role: 'tick' },
            ),
            text(`${id}.name`, S.graha[body], labelX, middleOf(t + F.planet, 11), 11, 'ink', {
              anchor: 'middle',
              role: 'name',
            }),
          ],
          {
            role: 'body',
            label: S.grahaName[body],
            title: `${S.grahaName[body]}${S.colon}${lordsOf(p).join(S.comma)}`,
            ...planetTerm(p.id),
          },
        ),
      );
      relate(rel, id, partKey(kpSublordsPartOf(parts, p.longitude)));
    });
  }

  // ---- the cusps (the place's one layer, and only when the payload holds them): a tick at the longitude under the lower bar, a leader to the number ----
  const cuspNodes: SceneNode[] = [];
  if (input.cusps.status === 'ok')
    for (let r = 0; r < SIGNS; r++) {
      const here = input.cusps.points.filter((p) => Math.floor(p.longitude / 30) === r);
      if (here.length === 0) continue;
      const t = kpSublordsRowTop(r);
      const shown = spread(
        here.map((p) => p.longitude - r * 30),
        CUSP_GAP,
      );
      here.forEach((p, k) => {
        const id = `kp.sublords.cusp.${p.number}`;
        const trueX = round2(barX + (p.longitude - r * 30) * (barW / 30));
        const labelX = round2(clampX(barX + (shown[k] as number) * (barW / 30)));
        cuspNodes.push(
          group(
            id,
            [
              line(
                `${id}.leader`,
                { x: trueX, y: t + barBottom },
                { x: labelX, y: t + F.cuspEnd },
                'ink',
                1,
                { role: 'tick' },
              ),
              text(
                `${id}.name`,
                String(p.number),
                labelX,
                middleOf(t + F.cuspLabel, 10),
                10,
                'ink',
                { anchor: 'middle', role: 'number' },
              ),
            ],
            {
              role: 'house',
              label: `${S.cuspWord} ${p.number}`,
              title: `${S.cuspWord} ${p.number}${S.colon}${lordsOf(p).join(S.comma)}`,
              term: CUSP_TERM,
            },
          ),
        );
        relate(rel, id, partKey(kpSublordsPartOf(parts, p.longitude)));
      });
    }

  // ---- the notes under the picture: how to read the rows (always), the bars, the marks, the cusps' state, the planets not placed ----
  const counts = { parts: parts.length, nak: NAKSHATRAS };
  const notes: [string, string][] = [['zero', S.zero]];
  if (named) notes.push(['tiers', fill(full ? S.tiersFull : S.tiers, counts)]);
  notes.push(['marks', S.marks]);
  if (input.cusps.status === 'withheld') notes.push(['cusps', S.cuspsWithheld]);
  else if (input.cusps.status === 'no_place') notes.push(['cusps', S.cuspsNoPlace]);
  else if (input.cusps.status === 'unusable') notes.push(['cusps', S.cuspsUnusable]);
  else if (input.cusps.polar) notes.push(['polar', S.polar]);
  if (input.missing.length > 0)
    notes.push([
      'missing',
      fill(S.missing, { names: input.missing.map((b) => S.graha[b]).join(S.comma) }),
    ]);
  const noteNodes: SceneNode[] = [];
  let lines = 0;
  for (const [name, words] of notes)
    wrapText(words, 11, W - 48).forEach((l, j) => {
      noteNodes.push(
        text(
          `kp.sublords.note.${name}.${j}`,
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
          key: 'kp.sublords.background',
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
    { name: 'grid', nodes: [...partNodes, ...nakNodes] },
    { name: 'signs', nodes: rowNodes },
    // The cusps are the place's: the one layer the export gate's scan reads as the place's, absent unless the payload holds them.
    { name: 'houses', nodes: cuspNodes },
    { name: 'bodies', nodes: bodyNodes },
  ];
  applyLinks(layers, rel);

  const facts = [
    ...input.planets.map(
      (p) => `${S.grahaName[p.id as KpBody]}${S.colon}${lordsOf(p).join(S.comma)}`,
    ),
    ...(input.cusps.status === 'ok'
      ? input.cusps.points.map(
          (p) => `${S.cuspWord} ${p.number}${S.colon}${lordsOf(p).join(S.comma)}`,
        )
      : []),
  ].join(S.semi);
  return makeScene({
    width: W,
    height,
    title: options.label ? `${S.title}: ${options.label}` : S.title,
    desc: [
      S.desc,
      input.cusps.status === 'ok' ? S.descCusps : '',
      `${S.zero}${S.stop}`,
      facts ? `${S.lordsLead}${S.colon}${facts}${S.stop}` : '',
      input.missing.length > 0
        ? `${fill(S.missing, { names: input.missing.map((b) => S.grahaName[b]).join(S.comma) })}${S.stop}`
        : '',
    ]
      .filter(Boolean)
      .join(' '),
    density,
    layers,
  });
}

/** The typed state of a payload without the table or the names: one frame, one sentence, nothing from what is there. */
function stateScene(
  S: KpSublordsStrings,
  status: 'table_missing' | 'names_missing',
  density: Density,
  label: string | undefined,
): Scene {
  const sentence = wrapText(status === 'table_missing' ? S.tableMissing : S.namesMissing, 13, 600);
  const frameH = 24 + 20 * sentence.length + 16;
  const height = frameH + 40;
  const layers: Layer[] = [
    {
      name: 'background',
      nodes: [
        {
          type: 'rect',
          key: 'kp.sublords.background',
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
          key: 'kp.sublords.state.frame',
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
          text(`kp.sublords.state.text.${i}`, l, 40, 20 + 32 + 20 * i, 13, 'ink', {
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
    desc: status === 'table_missing' ? S.tableMissing : S.namesMissing,
    density,
    layers,
  });
}
