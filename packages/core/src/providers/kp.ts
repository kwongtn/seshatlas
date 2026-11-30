// The KP facts of an entity's birth (SPEC §12.17, MM.5c): nine bodies in the sidereal zodiac of the Krishnamurti ayanamsa and,
// with a place, the twelve Placidus cusps, each with its sign, degree, nakshatra and the four lords found in the pack's table of
// 249 parts (sign lord, star lord, sub lord, sub-sub lord). Names and numbers only: nothing says what a lord, a cusp or a body
// means (P2). The arithmetic is `kp-kernel.ts`; the signs, the nakshatra names, the ring of the lords and the 249 rows are the
// chart-data pack's (`chart-data-kp.ts`, P4). The cusps are `{ status: 'unavailable', reason }` without a place, and when the
// place gate withholds it nothing is computed from the place at all. The sidereal zodiac, the lunar nodes and the houses need
// the Swiss backend: on the astronomy-engine fallback the whole chart is `EPHEMERIS_UNAVAILABLE`, never a chart without Rahu and Ketu.
import { epochMs } from '../time.js';
import { ChartError, requireBirth } from './chart.js';
import { pickSchool } from './chart-data.js';
import {
  hasKpData,
  type KpChartData,
  type KpNamed,
  type KpSchool,
  type KpSign,
  type KpTable,
  parseKpData,
} from './chart-data-kp.js';
import {
  type BackendBody,
  type EphemerisBackend,
  getEphemerisBackend,
  type HouseSystem,
  julianDay,
} from './ephemeris.js';
import { kpLookup } from './kp-kernel.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import { wrap360 } from './vedic-kernel.js';
import { WESTERN_SPAN_MS } from './western.js';

export const KP = { id: 'kp', version: '1' } as const;
export const KP_NODES = ['true', 'mean'] as const;
/** The nine bodies of a row, in the order of the payload. */
export const KP_BODIES = [
  'sun',
  'moon',
  'mars',
  'mercury',
  'jupiter',
  'venus',
  'saturn',
  'rahu',
  'ketu',
] as const;
export type KpBody = (typeof KP_BODIES)[number];
/** The ayanamsa and the house system are fixed (SPEC §12.17), recorded in `options`. */
const AYANAMSA = 'krishnamurti';
const HOUSE_SYSTEM = 'placidus';

/** Why a part is not there (the payload's own words, not error codes). */
export type KpMissing = 'location_required' | 'place_withheld';
export type KpUnavailable = { status: 'unavailable'; reason: KpMissing };

/** The point of a longitude: the same fields for a body and for a cusp. Every id is a pack key. */
export type KpPoint = {
  /** Sidereal longitude, degrees [0, 360), six decimals. */
  longitude: number;
  /** A pack key of `signs.yaml`. */
  rashi: string;
  degree: number;
  /** A pack key of `nakshatras.yaml`. */
  nakshatra: string;
  /** Lord ids of `proportions.yaml`. `sub_sub_lord` is null while the option is off. */
  sign_lord: string;
  star_lord: string;
  sub_lord: string;
  sub_sub_lord: string | null;
};
export type KpPlanetRow = {
  body: KpBody;
  longitude: number;
  rashi: string;
  degree: number;
  nakshatra: string;
  sign_lord: string;
  star_lord: string;
  sub_lord: string;
  sub_sub_lord: string | null;
};
export type KpCuspRow = {
  /** 1 to 12. */
  cusp: number;
  longitude: number;
  rashi: string;
  degree: number;
  nakshatra: string;
  sign_lord: string;
  star_lord: string;
  sub_lord: string;
  sub_sub_lord: string | null;
};
export type KpCusps =
  | {
      status: 'ok';
      system: typeof HOUSE_SYSTEM;
      /** The system actually used: Porphyry inside the polar circle, where Placidus is undefined. */
      used: HouseSystem;
      fallback: 'polar_latitude' | null;
      rows: KpCuspRow[];
    }
  | KpUnavailable;
/**
 * Names by pack key so that a stored payload renders without the pack (a name, never a meaning). The three lists are whole,
 * and the position of a key is its number: `rashi` the twelve signs from 0 degrees, `nakshatra` the 27 from 0 degrees and
 * `lord` the lords of the ring in the ring's order (SPEC §12.17, R-5c2).
 */
export type KpLabels = {
  rashi: Record<string, string>;
  nakshatra: Record<string, string>;
  lord: Record<string, string>;
};

/**
 * The school's table and the ring it divides (SPEC §12.17, R-5c2), so that a stored payload draws the whole zodiac without the
 * pack. `parts` are `[to, sub]` in order from 0 degrees, `to` in arcseconds (the last is 1,296,000); a part's start, nakshatra,
 * sign and star lord follow from the list and the ring. Depends on the pack and the school, not on the chart.
 */
export type KpTableOut = {
  lords: { id: string; years: number }[];
  first_star_lord: number;
  parts: [number, string][];
};

/** Keys in the order of SPEC §12.17; `approximate_time` is the flag a render needs (§12.4), `table` the school's table and `labels` is last. */
export type KpPayload = {
  planets: KpPlanetRow[];
  cusps: KpCusps;
  /** The libraries used: the ephemeris backend. */
  library: Record<string, string>;
  options: {
    ayanamsa: typeof AYANAMSA;
    /** The ayanamsa in degrees at the birth instant. */
    ayanamsa_degrees: number;
    node: (typeof KP_NODES)[number];
    sub_sub: boolean;
    house_system: typeof HOUSE_SYSTEM;
  };
  /** `pack` is `id@version` of the pack the data came from (null when the caller gave none). */
  pack: { pack: string | null; hash: string; school: string };
  /** `time_known: approximate`: computed, the hour-dependent parts may be wrong. */
  approximate_time: boolean;
  table: KpTableOut;
  labels: KpLabels;
};

// ---- the pack ----

const parsed = new WeakMap<object, KpChartData | null>();

/** The pack's data of a call: undefined without a pack of this adapter, null when it is invalid (parsed once per object). */
function load(files: ProviderOptions['chart_data']): KpChartData | null | undefined {
  if (!files || !hasKpData(files)) return undefined; // another adapter's data in a shared bag is not ours
  if (!parsed.has(files)) parsed.set(files, parseKpData(files).data);
  return parsed.get(files);
}

/** The pack of a call, or a typed refusal: with no library behind it, no pack means no tables. */
export function kpData(files: ProviderOptions['chart_data']): KpChartData {
  const d = load(files);
  if (d === undefined)
    throw new ChartError(
      'CHART_DATA_INVALID',
      'The KP chart-data pack is not installed or not enabled.',
    );
  if (d === null)
    throw new ChartError('CHART_DATA_INVALID', 'The KP chart-data pack is not valid.');
  return d;
}

const own = <T>(o: Record<string, T>, k: string): T | undefined =>
  Object.hasOwn(o, k) ? o[k] : undefined;

export interface KpResolved {
  school: KpSchool;
  node: (typeof KP_NODES)[number];
  sub_sub: boolean;
}

/**
 * The options a call resolves to: `node` (`true`), `sub_sub` (on) and the school (the pack's default). A value the code does not
 * hold is `OPTION_INVALID` with a fixed sentence that echoes nothing; a school the pack lacks is `SCHOOL_UNKNOWN`.
 */
export function resolveKpOptions(data: KpChartData, opts: ProviderOptions): KpResolved {
  const { node, sub_sub: subSub } = opts;
  if (node !== undefined && !(KP_NODES as readonly unknown[]).includes(node))
    throw new ChartError('OPTION_INVALID', 'node is not one of the values this chart accepts.');
  if (subSub !== undefined && typeof subSub !== 'boolean')
    throw new ChartError('OPTION_INVALID', 'sub_sub is not one of the values this chart accepts.');
  const school = pickSchool(data, opts.school);
  if (school === undefined)
    throw new ChartError('SCHOOL_UNKNOWN', 'The chart-data pack has no school with that id.');
  if (school === null)
    throw new ChartError('CHART_DATA_INVALID', 'The KP chart-data pack has no school.');
  return { school, node: node ?? 'true', sub_sub: subSub ?? true };
}

// ---- the sky ----

const unavailable = (what: string) =>
  new ChartError(
    'EPHEMERIS_UNAVAILABLE',
    `The ephemeris backend could not place ${what}; the KP chart needs the Swiss backend (the zodiac, the lunar nodes and the houses).`,
  );

const BODIES = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'] as const;

const r6 = (x: number) => Math.round(x * 1e6) / 1e6 + 0;
/** A longitude as the payload shows it: six decimals, never 360 itself. */
const lon6 = (x: number) => {
  const r = r6(wrap360(x));
  return r >= 360 ? 0 : r;
};
/** `ashvini` -> `Ashvini`: the name of a key the pack gives no spelling for. */
const titled = (id: string) =>
  id
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

function body(backend: EphemerisBackend, b: BackendBody, jd: number) {
  const r = backend.body({ body: b, jd, ayanamsa: AYANAMSA });
  if (!r.ok) throw unavailable(b.replace('_', ' '));
  return r;
}

/** The provider's payload. Throws ChartError when the chart is not computable (never a guess). */
export function kpFacts(input: ProviderInput, opts: ProviderOptions = {}): KpPayload {
  const { birth, approximate_time } = requireBirth(input);
  const birthMs = epochMs(birth.datetime);
  if (birthMs < WESTERN_SPAN_MS.from || birthMs >= WESTERN_SPAN_MS.to)
    throw new ChartError(
      'DATE_OUT_OF_RANGE',
      'The birth is outside the supported years. The KP chart is computed for the years 1000 to 3000 only.',
    );
  const data = kpData(opts.chart_data);
  const o = resolveKpOptions(data, opts);
  const table = own(data.tables, o.school.table) as KpTable | undefined;
  if (!table)
    throw new ChartError('CHART_DATA_INVALID', 'The school names a table the pack lacks.');

  const backend = getEphemerisBackend();
  const jd = julianDay(birthMs);
  const ayanamsaDegrees = backend.ayanamsa(jd, AYANAMSA);
  if (ayanamsaDegrees === null) throw unavailable('the sidereal zodiac');

  const sky = new Map<string, number>();
  for (const b of BODIES) sky.set(b, body(backend, b, jd).lon);
  const node = body(backend, `${o.node}_node`, jd).lon;
  sky.set('rahu', node);
  sky.set('ketu', node >= 180 ? node - 180 : node + 180);

  const signs = data.signs.signs;
  const naks = data.nakshatras.nakshatras;
  /** The sign, degree, nakshatra and four lords of a longitude. */
  const point = (lon: number): KpPoint => {
    const c = kpLookup(lon, data.proportions, table.rows, o.sub_sub);
    const sign = signs[c.sign] as KpSign;
    const nakshatra = (naks[c.nak - 1] as KpNamed).id;
    return {
      longitude: lon6(lon),
      rashi: sign.id,
      degree: r6(c.degree),
      nakshatra,
      sign_lord: sign.lord,
      star_lord: c.star,
      sub_lord: c.sub,
      sub_sub_lord: c.subSub,
    };
  };

  const planets: KpPlanetRow[] = KP_BODIES.map((id) => ({
    body: id,
    ...point(sky.get(id) as number),
  }));

  // ---- the place: the cusps (the gate first: a withheld place computes nothing) ----
  const lat = birth.location?.lat;
  const lon = birth.location?.lon;
  const noPlace: KpMissing | null =
    opts.withhold_place === true
      ? 'place_withheld'
      : lat === undefined || lon === undefined
        ? 'location_required'
        : null;
  let cusps: KpCusps = { status: 'unavailable', reason: noPlace ?? 'location_required' };
  if (noPlace === null && lat !== undefined && lon !== undefined) {
    const h = backend.houses({ jd, lat, lon, system: HOUSE_SYSTEM, ayanamsa: AYANAMSA });
    if (!h.ok) throw unavailable('the houses');
    cusps = {
      status: 'ok',
      system: HOUSE_SYSTEM,
      used: h.used,
      fallback: h.used === HOUSE_SYSTEM ? null : 'polar_latitude',
      rows: h.cusps.map((c, i) => ({ cusp: i + 1, ...point(c) })),
    };
  }

  return {
    planets,
    cusps,
    library: { [backend.id]: backend.version },
    options: {
      ayanamsa: AYANAMSA,
      ayanamsa_degrees: r6(ayanamsaDegrees),
      node: o.node,
      sub_sub: o.sub_sub,
      house_system: HOUSE_SYSTEM,
    },
    pack: { pack: opts.chart_pack ?? null, hash: data.hash, school: o.school.id },
    approximate_time,
    // the school's table and its ring, whole: the pack's, not birth data
    table: {
      lords: data.proportions.lords.map((l) => ({ id: l.id, years: l.years })),
      first_star_lord: data.proportions.first_star_lord,
      parts: table.rows.map((r) => [r.to, r.sub]),
    },
    labels: {
      // all of each, in the order of the circle (signs, nakshatras) and of the ring (lords): the pack's names, not birth data
      rashi: Object.fromEntries(signs.map((x) => [x.id, x.latin])),
      nakshatra: Object.fromEntries(naks.map((x) => [x.id, x.latin])),
      lord: Object.fromEntries(data.proportions.lords.map((l) => [l.id, titled(l.id)])),
    },
  };
}

/**
 * What the cache key needs beyond the birth and the as-of instant (the head has that): the resolved options (the raw ones when
 * the pack is unusable), the pack, the place (the cusps read it) and whether it may leave (only when it may not, so no key of
 * another chart changes), and the ephemeris backend with its data. Never throws.
 */
export function kpKeyParts(input: ProviderInput, opts: ProviderOptions): unknown[] {
  const d = load(opts.chart_data);
  let resolved: KpResolved | null = null;
  if (d) {
    try {
      resolved = resolveKpOptions(d, opts);
    } catch {
      resolved = null; // compute() reports the typed error
    }
  }
  const loc = input.birth?.location;
  const backend = getEphemerisBackend();
  return [
    {
      node: resolved?.node ?? opts.node ?? null,
      sub_sub: resolved?.sub_sub ?? opts.sub_sub ?? null,
      school: resolved?.school.id ?? opts.school ?? null,
    },
    [loc?.lat ?? null, loc?.lon ?? null],
    ...(opts.withhold_place === true ? [{ withhold_place: true }] : []),
    [
      backend.id,
      backend.version,
      backend.data,
      backend.degraded?.reason ?? null,
      ...(backend.files?.length ? [backend.files.join(',')] : []),
    ],
    d ? { pack: opts.chart_pack ?? null, hash: d.hash } : null,
  ];
}
