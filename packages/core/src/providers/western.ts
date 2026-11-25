// Western astrology facts (SPEC §12.4): positions for an instant (transit snapshot), a natal chart for an entity with a
// known birth time, houses and angles, and the aspects between them. The sky comes from an ephemeris backend
// (`ephemeris.ts`): astronomy-engine by default (Sun to Pluto, tropical, no houses), or Swiss Ephemeris when the server
// registered it (houses, nodes, Lilith, Chiron, asteroids, sidereal zodiac). What a backend cannot do is listed in the
// payload with a reason; nothing is invented and no number silently changes backend (ADR-0046, ADR-0051).
// The aspect list, orb presets and shown bodies are method-pack data (`western-data.ts`). Calculations only (P2).
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { epochMs } from '../time.js';
import { asOfOf, ChartError } from './chart.js';
import {
  AYANAMSAS,
  type Ayanamsa,
  type BackendBody,
  type EphemerisBackend,
  getEphemerisBackend,
  HOUSE_SYSTEMS,
  type HouseSystem,
  julianDay,
  type UnavailableReason,
} from './ephemeris.js';
import { engineLongitude } from './ephemeris-astronomy.js';
import { degrees, type ZodiacSign, zodiacSignOf } from './moon.js';
import type { AspectName, ProviderInput, ProviderOptions } from './types.js';
import {
  type AspectDef,
  BLOCKS,
  type BodyDef,
  type LotsData,
  type Names,
  type OrbPreset,
  type ParallelsData,
  type PatternsData,
  parseWesternBlocks,
  parseWesternData,
  type SectRuleId,
  type StarsData,
  type WesternBlocks,
  type WesternData,
} from './western-data.js';
import { declinationOf, meanObliquity } from './western-declination.js';
import { isDayChart, type LotMissing, lotLongitudes, type WesternLots } from './western-lots.js';
import { findParallels, type WesternParallels } from './western-parallels.js';
import { findPatterns, type WesternPatterns } from './western-patterns.js';
import {
  findStarConjunctions,
  type StarPoint,
  starOrbRow,
  type WesternStars,
} from './western-stars.js';

export const WESTERN_BODIES = [
  'sun',
  'moon',
  'mercury',
  'venus',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
] as const;
export type WesternBody = (typeof WESTERN_BODIES)[number];

export const ASPECT_ANGLES: Readonly<Record<AspectName, number>> = {
  conjunction: 0,
  sextile: 60,
  square: 90,
  trine: 120,
  opposition: 180,
};

/** The modern preset's orbs for the five major aspects (orbs.yaml `modern`): same for every body, inclusive. */
export const DEFAULT_ORBS: Readonly<Record<AspectName, number>> = {
  conjunction: 8,
  opposition: 8,
  trine: 8,
  square: 7,
  sextile: 5,
};

/** Why something is not in the chart: a backend answer, or one of the two this layer adds. */
export type Missing =
  | UnavailableReason
  | 'ephemeris_not_loaded'
  | 'location_required'
  | 'place_withheld';

export type BodyPosition = {
  /** A body or angle id of the pack's bodies.yaml (`sun`, `north_node`, `asc`, ...). */
  body: string;
  /** Ecliptic longitude of date (tropical, or sidereal when chosen), degrees [0, 360), rounded to 0.01. */
  longitude: number;
  sign: ZodiacSign;
  /** Degrees into the sign, [0, 30). */
  degree: number;
  /** Apparent westward motion (speed below 0). The Sun and Moon never are; angles are not. */
  retrograde: boolean;
  /** Ecliptic latitude, degrees (backends that give it). */
  latitude?: number;
  /** Degrees per day, rounded to 0.0001. */
  speed?: number;
  /** House 1-12 in the natal chart, when the natal houses were computed. */
  house?: number;
  /** A transiting body's house in the natal chart, when the natal houses were computed. */
  natal_house?: number;
};

export type WesternAspect = {
  /** Natal chart: the first body. Transit table: the transiting body. */
  a: string;
  /** Natal chart: the second body. Transit table: the natal body. */
  b: string;
  /** An aspect id of the pack's aspects.yaml. */
  aspect: string;
  /** Distance from the exact angle, degrees, rounded to 0.01. */
  orb: number;
};

export type HouseCusp = { house: number; longitude: number; sign: ZodiacSign; degree: number };

export type WesternHouses =
  | {
      status: 'ok';
      /** The system asked for. */
      system: HouseSystem;
      /** The system used: Porphyry instead of Placidus or Koch inside the polar circle (|latitude| above about 66.56). */
      used: HouseSystem;
      fallback: 'polar_latitude' | null;
      /** Birth place used, degrees. */
      latitude: number;
      longitude: number;
      cusps: HouseCusp[];
    }
  | { status: 'unavailable'; reason: Missing };

export type WesternNatal =
  | {
      status: 'ok';
      /** Birth instant as stored (RFC 3339 with offset). */
      at: string;
      time_known: 'exact' | 'approximate';
      approximate_time: boolean;
      bodies: BodyPosition[];
      unavailable: { id: string; reason: Missing }[];
      houses: WesternHouses;
      /** Ascendant, Midheaven, Descendant, IC, Vertex (those the pack lists); empty when the houses are unavailable. */
      angles: BodyPosition[];
      aspects: WesternAspect[];
      /** The extra blocks (SPEC §12.4): each key is present only while its option is on. */
      lots?: WesternLots;
      patterns?: WesternPatterns;
      parallels?: WesternParallels;
      fixed_stars?: WesternStars;
    }
  | { status: 'not_computable'; reason: 'BIRTH_TIME_UNKNOWN' };

export type WesternOptions = {
  house_system: HouseSystem;
  zodiac: 'tropical' | 'sidereal';
  ayanamsa: Ayanamsa;
  node: 'true' | 'mean';
  lilith: 'none' | 'mean' | 'true';
  extra_bodies: string[];
  orb_preset: string;
  minor_aspects: boolean;
  /** Only present (true) for an export that must not carry the place: the cache key of every other chart is unchanged. */
  withhold_place?: true;
  /** The extra natal blocks: present (true) only while on, with the lot set and the sect rule the lots used (defaults of the pack applied). */
  lots?: true;
  lot_set?: string;
  sect_rule?: SectRuleId;
  patterns?: true;
  parallels?: true;
  /** The fixed-star block: present (true) only while on, with the star set it used (the pack's default applied). */
  fixed_stars?: true;
  star_set?: string;
};

export type WesternPayload = {
  /** The ephemeris library (astronomy-engine, swisseph): kept from ADR-0046. */
  library: { name: string; version: string };
  /** Which backend and data the numbers came from; `degraded` says why the Swiss backend is not in use. */
  ephemeris: {
    backend: string;
    version: string;
    data: string;
    /** The Swiss data files that could answer (sorted names; empty for the built-in mode), so a chart can be reproduced (ADR-0057). Absent in payloads stored before. */
    files?: string[];
    /** The data each answer used, e.g. `moseph` and `swieph` (files cover 1800-2400 only). */
    modes: string[];
    degraded: { reason: string; detail?: string } | null;
  };
  options: {
    zodiac: 'tropical' | 'sidereal';
    ayanamsa: Ayanamsa | null;
    /** Degrees subtracted from the tropical longitude at the as-of instant and at birth. */
    ayanamsa_degrees: { as_of: number; natal: number | null } | null;
    frame: string;
    /** Orb per aspect id for the aspects in use (empty for a moiety preset: see `body_orbs`). */
    orbs: Record<string, number>;
    orb_preset: string;
    body_orbs: Record<string, number> | null;
    minor_aspects: boolean;
    node: 'true' | 'mean';
    lilith: 'none' | 'mean' | 'true';
    houses: HouseSystem;
    /** `id@version` of the method pack the data came from; null = the built-in data. */
    pack: string | null;
    /** The extra natal blocks, only while on (absent otherwise). */
    lots?: true;
    lot_set?: string;
    sect_rule?: SectRuleId;
    patterns?: true;
    parallels?: true;
    fixed_stars?: true;
    star_set?: string;
  };
  /** Names from the method-pack data for what this payload uses, so a render needs nothing else. The block keys are present only while their block is on. */
  labels: {
    bodies: Record<string, Names>;
    aspects: Record<string, Names>;
    preset: Names;
    /** The lots of the chosen lot set, the lot set and the sect rule. */
    lots?: Record<string, Names>;
    lot_set?: Names;
    sect_rule?: Names;
    /** The patterns and clusters of the pack's table. */
    patterns?: Record<string, Names>;
    /** The stars of the chosen star set and the star set. */
    stars?: Record<string, Names>;
    star_set?: Names;
  };
  as_of: string;
  transit: BodyPosition[];
  transit_unavailable: { id: string; reason: Missing }[];
  /** Null when no birth data was given. */
  natal: WesternNatal | null;
  /** Transiting body (a) against natal body (b); null unless the natal chart was computed. */
  transit_to_natal: WesternAspect[] | null;
};

// `+ 0` turns -0 into 0: the payload is stored as JSON and compared with isDeepStrictEqual, which tells -0 from 0.
const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d + 0;
const round2 = (x: number) => round(x, 2);
const HALF_DAY = 43_200_000;

/** Unrounded apparent tropical longitude of date from astronomy-engine, [0, 360). */
export const eclipticLongitude = (body: WesternBody, ms: number): number =>
  engineLongitude(body, ms);

/** Retrograde when the longitude 12 hours later is smaller than 12 hours earlier (wrap-safe). */
export function isRetrograde(body: WesternBody, ms: number): boolean {
  if (body === 'sun' || body === 'moon') return false;
  const d = eclipticLongitude(body, ms + HALF_DAY) - eclipticLongitude(body, ms - HALF_DAY);
  return ((d + 540) % 360) - 180 < 0;
}

/** The ten classic bodies from astronomy-engine, whatever backend is registered. */
export function positionsAt(ms: number): BodyPosition[] {
  return WESTERN_BODIES.map((body) => {
    const longitude = degrees(eclipticLongitude(body, ms));
    return {
      body,
      longitude,
      sign: zodiacSignOf(longitude),
      degree: round2(longitude % 30),
      retrograde: isRetrograde(body, ms),
    };
  });
}

type Limit = { id: string; angle: number }[];
/** The closest aspect (of `defs`) within its limit between two longitudes (degrees, any range), or null. */
function closestAspect(
  lonA: number,
  lonB: number,
  defs: Limit,
  limit: (id: string) => number,
): { aspect: string; orb: number } | null {
  const raw = Math.abs(lonA - lonB) % 360;
  const sep = raw > 180 ? 360 - raw : raw;
  let best: { aspect: string; orb: number } | null = null;
  for (const d of defs) {
    const orb = round2(Math.abs(sep - d.angle));
    if (orb <= limit(d.id) && (!best || orb < best.orb)) best = { aspect: d.id, orb };
  }
  return best;
}

const MAJORS: Limit = Object.entries(ASPECT_ANGLES).map(([id, angle]) => ({ id, angle }));

/** The closest of the five major aspects within its orb between two longitudes (degrees, any range), or null. */
export function aspectBetween(
  lonA: number,
  lonB: number,
  orbs: Readonly<Record<AspectName, number>> = DEFAULT_ORBS,
): { aspect: AspectName; orb: number } | null {
  return closestAspect(lonA, lonB, MAJORS, (id) => orbs[id as AspectName]) as {
    aspect: AspectName;
    orb: number;
  } | null;
}

const checkOrb = (name: string, v: unknown) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 30)
    throw new ChartError('ORB_INVALID', `The orb for ${name} must be between 0 and 30 degrees.`);
};

/** The five major orbs: the modern defaults with `opts.orbs` laid over them (0-30). */
export function resolveOrbs(opts: ProviderOptions): Record<AspectName, number> {
  const orbs = { ...DEFAULT_ORBS, ...opts.orbs };
  for (const [name, v] of Object.entries(orbs)) checkOrb(name, v);
  return orbs;
}

const bad = (key: string) =>
  new ChartError('OPTION_INVALID', `The western-astrology option \`${key}\` is not valid.`);
const oneOf = <T extends string>(key: string, v: unknown, list: readonly T[], dflt: T): T => {
  if (v === undefined) return dflt;
  if (typeof v === 'string' && (list as readonly string[]).includes(v)) return v as T;
  throw bad(key);
};

const flagOf = (key: 'lots' | 'patterns' | 'parallels' | 'fixed_stars', v: unknown): boolean => {
  if (v !== undefined && typeof v !== 'boolean') throw bad(key);
  return v === true;
};

/** The lot set and the sect rule: the person's choice, else the pack's default; an id the pack does not hold is OPTION_INVALID. Counted only while `lots` is on. */
function lotChoices(t: LotsData | undefined, opts: ProviderOptions) {
  if (!t)
    throw new ChartError('CHART_DATA_INVALID', 'The western-astrology pack data is not valid.');
  const set = opts.lot_set ?? (t.lot_sets.find((x) => x.default) ?? t.lot_sets[0])?.id;
  const rule = opts.sect_rule ?? t.sect.default;
  if (!t.lot_sets.some((x) => x.id === set)) throw bad('lot_set');
  if (!t.sect.rules.some((x) => x.id === rule)) throw bad('sect_rule');
  return { lot_set: set as string, sect_rule: rule as SectRuleId };
}

/** The star set: the person's choice, else the pack's default; an id the pack does not hold is OPTION_INVALID. Counted only while `fixed_stars` is on. */
function starChoice(t: StarsData | undefined, opts: ProviderOptions): string {
  if (!t)
    throw new ChartError('CHART_DATA_INVALID', 'The western-astrology pack data is not valid.');
  const set = opts.star_set ?? (t.star_sets.find((x) => x.default) ?? t.star_sets[0])?.id;
  if (!t.star_sets.some((x) => x.id === set)) throw bad('star_set');
  return set as string;
}

/**
 * The options with defaults applied and checked against the data. Throws ChartError OPTION_INVALID / ORB_INVALID.
 * A block option is in the result only while on (so a key the person has not set, or set to false, changes nothing), with the pack's
 * default lot set and sect rule applied when `lots` is on.
 */
export function resolveWesternOptions(
  opts: ProviderOptions,
  data: WesternData = parseWesternData(opts.chart_data),
  tables: WesternBlocks = parseWesternBlocks(opts.chart_data, data, opts),
): WesternOptions {
  const preset = data.presets.find((p) => p.default) ?? data.presets[0];
  const extra = opts.extra_bodies ?? [];
  if (
    !Array.isArray(extra) ||
    extra.length > 32 ||
    !extra.every((id) => data.bodies.some((b) => b.id === id && b.group !== 'angle'))
  )
    throw bad('extra_bodies');
  if (opts.minor_aspects !== undefined && typeof opts.minor_aspects !== 'boolean')
    throw bad('minor_aspects');
  if (opts.orb_preset !== undefined && !data.presets.some((p) => p.id === opts.orb_preset))
    throw bad('orb_preset');
  const lots = flagOf('lots', opts.lots);
  const patterns = flagOf('patterns', opts.patterns);
  const parallels = flagOf('parallels', opts.parallels);
  const fixedStars = flagOf('fixed_stars', opts.fixed_stars);
  for (const k of ['lot_set', 'sect_rule', 'star_set'] as const)
    if (opts[k] !== undefined && typeof opts[k] !== 'string') throw bad(k);
  return {
    house_system: oneOf('house_system', opts.house_system, HOUSE_SYSTEMS, 'placidus'),
    zodiac: oneOf('zodiac', opts.zodiac, ['tropical', 'sidereal'], 'tropical'),
    ayanamsa: oneOf('ayanamsa', opts.ayanamsa, AYANAMSAS, 'lahiri'),
    node: oneOf('node', opts.node, ['true', 'mean'], 'true'),
    lilith: oneOf('lilith', opts.lilith, ['none', 'mean', 'true'], 'none'),
    extra_bodies: [...new Set(extra)].sort(),
    orb_preset: opts.orb_preset ?? preset?.id ?? '',
    minor_aspects: opts.minor_aspects ?? false,
    ...(opts.withhold_place === true && { withhold_place: true as const }),
    ...(lots && { lots: true as const, ...lotChoices(tables.lots, opts) }),
    ...(patterns && { patterns: true as const }),
    ...(parallels && { parallels: true as const }),
    ...(fixedStars && {
      fixed_stars: true as const,
      star_set: starChoice(tables.fixed_stars, opts),
    }),
  };
}

type Limits = {
  preset: OrbPreset;
  defs: AspectDef[];
  orbs: Record<string, number>;
  bodyOrbs: Record<string, number> | null;
  limit: (aspect: string, a: string, b: string) => number;
};

function limitsOf(data: WesternData, o: WesternOptions, opts: ProviderOptions): Limits {
  const preset = data.presets.find((p) => p.id === o.orb_preset);
  if (!preset) throw bad('orb_preset');
  const usable = (a: AspectDef) => a.kind === 'major' || o.minor_aspects;
  if (preset.by === 'body') {
    const m = preset.body_orbs;
    const half = (id: string) => (m[id] ?? m.default ?? 5) / 2;
    return {
      preset,
      defs: data.aspects.filter((a) => preset.aspects.includes(a.id) && usable(a)),
      orbs: {},
      bodyOrbs: { ...m },
      limit: (_aspect, a, b) => half(a) + half(b),
    };
  }
  const orbs: Record<string, number> = { ...preset.orbs };
  for (const [id, v] of Object.entries(opts.orbs ?? {})) {
    checkOrb(id, v);
    if (!data.aspects.some((a) => a.id === id)) throw bad('orbs');
    orbs[id] = v as number;
  }
  const defs = data.aspects.filter((a) => a.id in orbs && usable(a));
  return {
    preset,
    defs,
    orbs: Object.fromEntries(defs.map((a) => [a.id, orbs[a.id] as number])),
    bodyOrbs: null,
    limit: (aspect) => orbs[aspect] ?? 0,
  };
}

type Pt = { id: string; lon: number; angle: boolean; aspects: boolean };

function aspectsAmong(
  xs: readonly Pt[],
  ys: readonly Pt[],
  samePair: boolean,
  lim: Limits,
): WesternAspect[] {
  const out: WesternAspect[] = [];
  xs.forEach((x, i) => {
    for (const [j, y] of ys.entries()) {
      if ((samePair && j <= i) || !x.aspects || !y.aspects || (x.angle && y.angle)) continue;
      const hit = closestAspect(x.lon, y.lon, lim.defs, (id) => lim.limit(id, x.id, y.id));
      if (hit) out.push({ a: x.id, b: y.id, ...hit });
    }
  });
  return out;
}

// astronomy-engine integrates Pluto numerically far from its tables: about 50 ms around the year 3000 but 1-5 s
// (all of it on the event loop) past the year 5000. The years 1000 to 3000 keep a call under about 0.1 s.
const SPAN_FROM = Date.UTC(1000, 0, 1);
const SPAN_TO = Date.UTC(3001, 0, 1);
const inSpan = (ms: number) => ms >= SPAN_FROM && ms < SPAN_TO;
/** The years the Western sky is computed for, as epoch milliseconds, `from` included and `to` excluded (the learners' windows refuse outside them). */
export const WESTERN_SPAN_MS = { from: SPAN_FROM, to: SPAN_TO } as const;
const outOfSpan = () =>
  new ChartError(
    'DATE_OUT_OF_RANGE',
    'The Western sky is computed for the years 1000 to 3000 only; an instant outside them is not charted.',
  );

type Ctx = {
  backend: EphemerisBackend;
  data: WesternData;
  o: WesternOptions;
  lim: Limits;
  modes: Set<string>;
};

const missing = (ctx: Ctx, reason: UnavailableReason): Missing =>
  reason === 'unsupported' && ctx.backend.degraded ? 'ephemeris_not_loaded' : reason;

/** The rows to compute: shown by default or asked for, lilith by its option, angles apart. */
function shownRows(ctx: Pick<Ctx, 'o' | 'data'>): { points: BodyDef[]; angles: BodyDef[] } {
  const { o, data } = ctx;
  const shown = (b: BodyDef) =>
    b.id === 'lilith' ? o.lilith !== 'none' : b.default || o.extra_bodies.includes(b.id);
  return {
    points: data.bodies.filter((b) => b.group !== 'angle' && shown(b)),
    angles: data.bodies.filter((b) => b.group === 'angle' && b.default),
  };
}

function place(id: string, lon: number, extra: Partial<BodyPosition> = {}): BodyPosition {
  const longitude = degrees(((lon % 360) + 360) % 360);
  return {
    body: id,
    longitude,
    sign: zodiacSignOf(longitude),
    degree: round2(longitude % 30),
    retrograde: false,
    ...extra,
  };
}

function backendBody(id: string, o: WesternOptions): BackendBody {
  if (id === 'north_node' || id === 'south_node') return `${o.node}_node`;
  if (id === 'lilith') return `${o.lilith === 'mean' ? 'mean' : 'true'}_lilith`;
  return id as BackendBody;
}

/** The backend bodies a chart with these options asks for, once each (the north and south node share one): what a sky window must cover. */
export function westernBackendBodies(opts: ProviderOptions): BackendBody[] {
  const data = parseWesternData(opts.chart_data);
  const o = resolveWesternOptions(opts, data);
  return [...new Set(shownRows({ o, data }).points.map((b) => backendBody(b.id, o)))];
}

/** The backend's own longitude and latitude (unrounded, the south node already turned) by body id, kept for the declinations. */
type Raw = Map<string, { lon: number; lat: number }>;

function skyAt(ctx: Ctx, ms: number, ayanamsa: Ayanamsa | null, raw?: Raw) {
  const jd = julianDay(ms);
  const bodies: BodyPosition[] = [];
  const unavailable: { id: string; reason: Missing }[] = [];
  for (const row of shownRows(ctx).points) {
    const r = ctx.backend.body({ body: backendBody(row.id, ctx.o), jd, ayanamsa });
    if (!r.ok) {
      unavailable.push({ id: row.id, reason: missing(ctx, r.reason) });
      continue;
    }
    ctx.modes.add(r.mode);
    const south = row.id === 'south_node';
    raw?.set(row.id, { lon: south ? r.lon + 180 : r.lon, lat: south ? -r.lat : r.lat });
    bodies.push(
      place(row.id, south ? r.lon + 180 : r.lon, {
        retrograde: r.speed < 0,
        latitude: round2(south ? -r.lat : r.lat),
        speed: round(r.speed, 4),
      }),
    );
  }
  return { bodies, unavailable };
}

/** House 1-12 of a longitude among twelve cusps (wrap-safe). */
function houseOf(lon: number, cusps: readonly number[]): number {
  for (let i = 0; i < 12; i++) {
    const start = cusps[i] as number;
    const span = ((cusps[(i + 1) % 12] as number) - start + 360) % 360 || 360;
    if ((lon - start + 360) % 360 < span) return i + 1;
  }
  return 1;
}

function housesAt(
  ctx: Ctx,
  birth: NonNullable<ProviderInput['birth']>,
  ms: number,
  ayanamsa: Ayanamsa | null,
) {
  const lat = birth.location?.lat;
  const lon = birth.location?.lon;
  const none = (reason: Missing) => ({
    houses: { status: 'unavailable', reason } as WesternHouses,
    angles: [],
  });
  if (ctx.o.withhold_place) return none('place_withheld');
  if (lat === undefined || lon === undefined) return none('location_required');
  const r = ctx.backend.houses({
    jd: julianDay(ms),
    lat,
    lon,
    system: ctx.o.house_system,
    ayanamsa,
  });
  if (!r.ok) return none(missing(ctx, r.reason));
  ctx.modes.add(r.mode);
  const cusps = r.cusps.map((c, i): HouseCusp => {
    const p = place('', c);
    return { house: i + 1, longitude: p.longitude, sign: p.sign, degree: p.degree };
  });
  const at: Record<string, number> = {
    asc: r.asc,
    mc: r.mc,
    dsc: r.asc + 180,
    ic: r.mc + 180,
    vertex: r.vertex,
  };
  const angles = shownRows(ctx)
    .angles.filter((b) => b.id in at)
    .map((b) => place(b.id, at[b.id] as number));
  return {
    houses: {
      status: 'ok',
      system: ctx.o.house_system,
      used: r.used,
      fallback: r.used === ctx.o.house_system ? null : 'polar_latitude',
      latitude: lat,
      longitude: lon,
      cusps,
    } as WesternHouses,
    angles,
  };
}

const pts = (xs: readonly BodyPosition[], data: WesternData): Pt[] =>
  xs.map((x) => {
    const row = data.bodies.find((b) => b.id === x.body);
    return {
      id: x.body,
      lon: x.longitude,
      angle: row?.group === 'angle',
      aspects: row?.aspects !== false,
    };
  });

type NatalSky = ReturnType<typeof skyAt>;
type NatalBlocks = Pick<
  Extract<WesternNatal, { status: 'ok' }>,
  'lots' | 'patterns' | 'parallels' | 'fixed_stars'
>;

/** The lots of the chosen set: they need the Ascendant and the houses, so they are place-derived (the houses' own reason says why not). */
function lotsBlock(
  ctx: Ctx,
  t: LotsData,
  nat: NatalSky,
  houses: WesternHouses,
  angles: readonly BodyPosition[],
): WesternLots {
  if (houses.status !== 'ok') return { status: 'unavailable', reason: houses.reason };
  const rule = ctx.o.sect_rule as SectRuleId;
  const set = t.lot_sets.find((x) => x.id === ctx.o.lot_set);
  const sun = nat.bodies.find((b) => b.body === 'sun');
  const asc = angles.find((a) => a.body === 'asc');
  if (!set || !sun || sun.house === undefined || (rule === 'sun-horizon' && !asc))
    return {
      status: 'unavailable',
      reason: nat.unavailable.find((u) => u.id === 'sun')?.reason ?? 'operand_not_shown',
    };
  const day = isDayChart(rule, { longitude: sun.longitude, house: sun.house }, asc?.longitude ?? 0);
  const at = Object.fromEntries([...nat.bodies, ...angles].map((b) => [b.body, b.longitude]));
  const cusps = houses.cusps.map((c) => c.longitude);
  const r = lotLongitudes(
    t.lots,
    set,
    day,
    at,
    (id): LotMissing => nat.unavailable.find((u) => u.id === id)?.reason ?? 'operand_not_shown',
  );
  return {
    status: 'ok',
    lot_set: set.id,
    sect: { rule, chart: day ? 'day' : 'night' },
    lots: r.lots.map((l) => {
      const p = place(l.lot, l.longitude);
      return {
        ...l,
        longitude: p.longitude,
        sign: p.sign,
        degree: p.degree,
        house: houseOf(p.longitude, cusps),
      };
    }),
    unavailable: r.unavailable,
    source: t.source,
  };
}

/** The extra natal blocks that are on; `{}` (no key at all) while all are off, so the payload is what it was. */
function extraBlocks(
  ctx: Ctx,
  tables: WesternBlocks,
  nat: NatalSky,
  houses: WesternHouses,
  angles: readonly BodyPosition[],
  aspects: readonly WesternAspect[],
  declination: { raw: Raw; offset: number | null; ms: number } | null,
  birthMs: number,
): NatalBlocks {
  const out: NatalBlocks = {};
  if (tables.lots) out.lots = lotsBlock(ctx, tables.lots, nat, houses, angles);
  if (tables.patterns) out.patterns = patternsBlock(ctx, tables.patterns, nat, angles, aspects);
  if (tables.parallels && declination)
    out.parallels = parallelsBlock(tables.parallels, nat, declination);
  if (tables.fixed_stars) out.fixed_stars = starsBlock(ctx, tables.fixed_stars, nat, birthMs);
  return out;
}

/**
 * The bodies of the natal list (planets, nodes, Chiron, the asteroids and Lilith when shown; not the angles or the cusps) in conjunction with
 * a star of the chosen set. Needs no place. `unsupported` on a backend with no star function and in a sidereal zodiac (the sidereal star call is not
 * tested), `ephemeris_not_loaded` when that is because the Swiss module did not load, `needs_data_files` when the backend says the star file is absent
 * (one answer is enough: the file is there for every star or for none).
 */
function starsBlock(ctx: Ctx, t: StarsData, nat: NatalSky, ms: number): WesternStars {
  if (ctx.o.zodiac === 'sidereal' || typeof ctx.backend.star !== 'function')
    return { status: 'unavailable', reason: missing(ctx, 'unsupported') };
  const set = t.star_sets.find((x) => x.id === ctx.o.star_set);
  if (!set) return { status: 'unavailable', reason: 'error' };
  const jd = julianDay(ms);
  const found: StarPoint[] = [];
  // The data a star answer used is recorded in the block, not in `ephemeris.modes`: the frame note of every render lists those, and it must not change with a block.
  const modes = new Set<string>();
  const unavailable: { id: string; reason: Missing }[] = [];
  for (const id of set.stars) {
    const row = t.stars.find((x) => x.id === id);
    if (!row) continue;
    const r = ctx.backend.star?.({ star: row.lib, jd, ayanamsa: null });
    if (r?.ok) {
      modes.add(r.mode);
      const p = place(id, r.lon);
      found.push({
        id,
        longitude: p.longitude,
        latitude: round2(r.lat),
        mag: round2(r.mag),
        magnitude_class: row.class,
      });
    } else if (r?.reason === 'needs_data_files')
      return { status: 'unavailable', reason: 'needs_data_files' };
    else unavailable.push({ id, reason: missing(ctx, r?.reason ?? 'unsupported') });
  }
  const orbs = starOrbRow(t);
  return {
    status: 'ok',
    star_set: set.id,
    orb_row: orbs.id,
    orbs: { ...orbs.orbs },
    modes: [...modes].sort(),
    conjunctions: findStarConjunctions(found, nat.bodies, orbs.orbs),
    unavailable,
    source: t.source,
  };
}

function patternsBlock(
  ctx: Ctx,
  t: PatternsData,
  nat: NatalSky,
  angles: readonly BodyPosition[],
  aspects: readonly WesternAspect[],
): WesternPatterns {
  // Members are the bodies that take part in aspects (the south node does not); the angles join only when the pack says so.
  const members = pts([...nat.bodies, ...(t.include_angles ? angles : [])], ctx.data)
    .filter((x) => x.aspects)
    .map((x) => ({ id: x.id, sign: zodiacSignOf(x.lon) }));
  const r = findPatterns(t, members, aspects, new Set(ctx.lim.defs.map((d) => d.id)));
  return { status: 'ok', found: r.found, not_searched: r.not_searched, source: t.source };
}

function parallelsBlock(
  t: ParallelsData,
  nat: NatalSky,
  d: { raw: Raw; offset: number | null; ms: number },
): WesternParallels {
  const obliquity = meanObliquity(julianDay(d.ms));
  const dec = new Map<string, number>();
  const unavailable: { id: string; reason: Missing }[] = [];
  for (const id of t.bodies) {
    const r = d.raw.get(id);
    // A sidereal longitude gets the ayanamsa back: the declination is the same in both zodiacs.
    if (r) dec.set(id, declinationOf(r.lon + (d.offset ?? 0), r.lat, obliquity));
    else {
      const gap = nat.unavailable.find((u) => u.id === id);
      if (gap) unavailable.push(gap);
    }
  }
  return {
    status: 'ok',
    orb: t.orb,
    obliquity: round(obliquity, 4),
    ...findParallels(t, dec, obliquity),
    unavailable,
    source: t.source,
  };
}

/** The western-astrology provider's payload. Throws ChartError for a bad option, bad pack data, a sidereal zodiac the backend lacks or a date outside 1000-3000, RangeError for a bad timestamp. */
export function westernFacts(input: ProviderInput, opts: ProviderOptions = {}): WesternPayload {
  const data = parseWesternData(opts.chart_data);
  const tables = parseWesternBlocks(opts.chart_data, data, opts);
  const o = resolveWesternOptions(opts, data, tables);
  const lim = limitsOf(data, o, opts);
  const asOf = asOfOf(input, opts);
  const asMs = epochMs(asOf);
  if (!inSpan(asMs)) throw outOfSpan();
  const backend = getEphemerisBackend();
  const ctx: Ctx = { backend, data, o, lim, modes: new Set() };
  const ayanamsa = o.zodiac === 'sidereal' ? o.ayanamsa : null;
  const offsetAt = (ms: number) => (ayanamsa ? backend.ayanamsa(julianDay(ms), ayanamsa) : null);
  if (ayanamsa && offsetAt(asMs) === null)
    throw new ChartError(
      'EPHEMERIS_UNAVAILABLE',
      'The sidereal zodiac needs the Swiss Ephemeris backend, which is not loaded.',
    );

  const sky = skyAt(ctx, asMs, ayanamsa);
  let natal: WesternNatal | null = null;
  let natalOffset: number | null = null;
  let t2n: WesternAspect[] | null = null;
  if (input.birth) {
    const b = input.birth;
    if (b.time_known !== 'exact' && b.time_known !== 'approximate')
      natal = { status: 'not_computable', reason: 'BIRTH_TIME_UNKNOWN' };
    else {
      const bMs = epochMs(b.datetime);
      if (!inSpan(bMs)) throw outOfSpan();
      natalOffset = offsetAt(bMs);
      const raw: Raw | undefined = o.parallels ? new Map() : undefined;
      const nat = skyAt(ctx, bMs, ayanamsa, raw);
      const { houses, angles } = housesAt(ctx, b, bMs, ayanamsa);
      if (houses.status === 'ok') {
        const cusps = houses.cusps.map((c) => c.longitude);
        for (const x of nat.bodies) x.house = houseOf(x.longitude, cusps);
        for (const x of angles) x.house = houseOf(x.longitude, cusps);
        for (const x of sky.bodies) x.natal_house = houseOf(x.longitude, cusps);
      }
      const targets = [...nat.bodies, ...angles];
      const aspects = aspectsAmong(pts(targets, data), pts(targets, data), true, lim);
      natal = {
        status: 'ok',
        at: b.datetime,
        time_known: b.time_known,
        approximate_time: b.time_known === 'approximate',
        bodies: nat.bodies,
        unavailable: nat.unavailable,
        houses,
        angles,
        aspects,
        ...extraBlocks(
          ctx,
          tables,
          nat,
          houses,
          angles,
          aspects,
          raw ? { raw, offset: natalOffset, ms: bMs } : null,
          bMs,
        ),
      };
      t2n = aspectsAmong(pts(sky.bodies, data), pts(targets, data), false, lim);
    }
  }

  const shown = [...shownRows(ctx).points, ...shownRows(ctx).angles];
  return {
    library: { name: backend.id, version: backend.version },
    ephemeris: {
      backend: backend.id,
      version: backend.version,
      data: backend.data,
      files: [...(backend.files ?? [])],
      modes: [...ctx.modes].sort(),
      degraded: backend.degraded ? { ...backend.degraded } : null,
    },
    options: {
      zodiac: o.zodiac,
      ayanamsa,
      ayanamsa_degrees: ayanamsa
        ? {
            as_of: round(offsetAt(asMs) ?? 0, 4),
            natal: natalOffset === null ? null : round(natalOffset, 4),
          }
        : null,
      frame:
        o.zodiac === 'tropical'
          ? 'geocentric apparent ecliptic of date'
          : 'geocentric apparent ecliptic of date, sidereal',
      orbs: lim.orbs,
      orb_preset: lim.preset.id,
      body_orbs: lim.bodyOrbs,
      minor_aspects: o.minor_aspects,
      node: o.node,
      lilith: o.lilith,
      houses: o.house_system,
      pack: opts.chart_pack ?? null,
      ...(o.lots && { lots: true as const, lot_set: o.lot_set, sect_rule: o.sect_rule }),
      ...(o.patterns && { patterns: true as const }),
      ...(o.parallels && { parallels: true as const }),
      ...(o.fixed_stars && { fixed_stars: true as const, star_set: o.star_set }),
    },
    labels: {
      bodies: Object.fromEntries(shown.map((b) => [b.id, b.names])),
      aspects: Object.fromEntries(lim.defs.map((a) => [a.id, a.names])),
      preset: lim.preset.names,
      ...blockLabels(tables, o),
    },
    as_of: asOf,
    transit: sky.bodies,
    transit_unavailable: sky.unavailable,
    natal,
    transit_to_natal: t2n,
  };
}

/**
 * A natal chart with every body and angle moved on by `arc` degrees (the solar arc of the Western timing view, SPEC §12.11).
 * The cusps stay the natal cusps and each moved point's house is its house among them; retrograde, speed and latitude stay the
 * natal values; the aspects are those among the moved points under the chart's orb preset. `opts` are the chart's own options.
 */
export function westernMovedNatal(
  natal: Extract<WesternNatal, { status: 'ok' }>,
  arc: number,
  opts: ProviderOptions,
): Extract<WesternNatal, { status: 'ok' }> {
  const data = parseWesternData(opts.chart_data);
  const lim = limitsOf(data, resolveWesternOptions(opts, data), opts);
  const cusps = natal.houses.status === 'ok' ? natal.houses.cusps.map((c) => c.longitude) : null;
  const move = (x: BodyPosition): BodyPosition => {
    const moved = place(x.body, x.longitude + arc, {
      retrograde: x.retrograde,
      ...(x.latitude !== undefined && { latitude: x.latitude }),
      ...(x.speed !== undefined && { speed: x.speed }),
    });
    if (cusps) moved.house = houseOf(moved.longitude, cusps);
    return moved;
  };
  const bodies = natal.bodies.map(move);
  const angles = natal.angles.map(move);
  const targets = pts([...bodies, ...angles], data);
  return { ...natal, bodies, angles, aspects: aspectsAmong(targets, targets, true, lim) };
}

/** The names the render needs for the blocks that are on (absent keys while they are off). */
function blockLabels(tables: WesternBlocks, o: WesternOptions) {
  const names = (rows: readonly { id: string; names: Names }[]) =>
    Object.fromEntries(rows.map((r) => [r.id, r.names]));
  const lots = tables.lots;
  const set = lots?.lot_sets.find((x) => x.id === o.lot_set);
  const rule = lots?.sect.rules.find((x) => x.id === o.sect_rule);
  const stars = tables.fixed_stars;
  const starSet = stars?.star_sets.find((x) => x.id === o.star_set);
  return {
    ...(lots &&
      set &&
      rule && {
        lots: names(lots.lots.filter((l) => set.lots.includes(l.id))),
        lot_set: set.names,
        sect_rule: rule.names,
      }),
    ...(tables.patterns && {
      patterns: names([...tables.patterns.patterns, ...tables.patterns.clusters]),
    }),
    ...(starSet && {
      stars: names(stars?.stars.filter((x) => starSet.stars.includes(x.id)) ?? []),
      star_set: starSet.names,
    }),
  };
}

/** `ok`, or the reason the backend gives for the first star of the chosen set (J2000, tropical); `none` where the block is unsupported. Never throws. */
function starFileState(
  backend: EphemerisBackend,
  t: StarsData | undefined,
  o: WesternOptions,
): string {
  const first = t?.star_sets.find((x) => x.id === o.star_set)?.stars[0];
  const lib = t?.stars.find((x) => x.id === first)?.lib;
  if (!lib || o.zodiac === 'sidereal' || typeof backend.star !== 'function') return 'none';
  try {
    const r = backend.star?.({ star: lib, jd: 2451545, ayanamsa: null });
    return r?.ok ? 'ok' : (r?.reason ?? 'none');
  } catch {
    return 'error';
  }
}

const dataHashes = new WeakMap<object, string>();
/** A short hash of a data table (memoised per object), for the cache keys. */
export const hashOf = (data: object) => {
  let h = dataHashes.get(data);
  if (!h) {
    h = bytesToHex(sha256(utf8ToBytes(JSON.stringify(data)))).slice(0, 16);
    dataHashes.set(data, h);
  }
  return h;
};

/**
 * Everything the output depends on, for `inputHash`: the instants, the birth and its place (houses), the resolved
 * options, the pack data, and the backend with its library version and data. A change in any of them makes a stored
 * snapshot stale. `w2` marks the ADR-0051 payload, so snapshots written before it are stale too.
 */
export function westernCacheKey(
  head: readonly unknown[],
  input: ProviderInput,
  opts: ProviderOptions,
): string {
  const backend = getEphemerisBackend();
  let resolved: unknown;
  try {
    const data = parseWesternData(opts.chart_data);
    const tables = parseWesternBlocks(opts.chart_data, data, opts);
    const o = resolveWesternOptions(opts, data, tables);
    // The table of a block enters the key only while the block is on; the three old sections are hashed as before.
    const blocks = BLOCKS.flatMap((n) => (tables[n] ? [[n, hashOf(tables[n])]] : []));
    // The star file is data the chart depends on that is not in `backend.files` (it must not change a chart without the block), so while the block is on
    // the backend's answer for the first star of the set stands for it: a snapshot taken without the file is stale once the file is installed.
    const starFile = o.fixed_stars ? [starFileState(backend, tables.fixed_stars, o)] : [];
    resolved = [
      o,
      hashOf(data),
      opts.chart_pack ?? null,
      limitsOf(data, o, opts).orbs,
      ...blocks,
      ...starFile,
    ];
  } catch {
    resolved = ['invalid', JSON.stringify(opts.orbs ?? null)]; // compute() reports the typed error
  }
  const loc = input.birth?.location;
  return JSON.stringify([
    'w2',
    ...head,
    [
      backend.id,
      backend.version,
      backend.data,
      backend.degraded?.reason ?? null,
      ...(backend.files?.length ? [backend.files.join(',')] : []),
    ],
    loc?.lat ?? null,
    loc?.lon ?? null,
    resolved,
  ]);
}
