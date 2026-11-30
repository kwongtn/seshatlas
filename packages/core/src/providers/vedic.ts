// The Vedic facts of an entity's birth (SPEC §12.13, MM.5a): nine grahas in the sidereal zodiac with their rashi, nakshatra,
// pada, lord, house and dignity name, the Ascendant and the houses, a dasha, and the panchang of the birth moment. Names
// and numbers only: nothing says what a placement, a dignity, a period or a panchang element means (P2). The arithmetic is
// `vedic-kernel.ts`; the names, the rings of lords, the dignity rows and the orders of the day division are the chart-data
// pack's (`chart-data-vedic.ts`, P4). The part that needs a place (the Ascendant, the houses, the weekday under `sunrise`
// and everything counted from the sunrise) is `{ status: 'unavailable', reason }` without one, and when the place gate
// withholds it nothing is computed from the place at all. The sidereal zodiac and the lunar nodes need the Swiss backend:
// on the astronomy-engine fallback the whole chart is `EPHEMERIS_UNAVAILABLE`, never a chart without Rahu and Ketu.
import { epochMs } from '../time.js';
import { asOfOf, ChartError, LIB_VERSIONS, requireBirth } from './chart.js';
import { pickSchool } from './chart-data.js';
import {
  type DashaLord,
  hasVedicData,
  type KaranaTable,
  parseVedicData,
  VEDIC_DAY_BEGINS,
  VEDIC_GRAHAS,
  type VedicChartData,
  type VedicDayBegins,
  type VedicGraha,
  type VedicSchool,
  type YearLength,
} from './chart-data-vedic.js';
import {
  AYANAMSAS,
  type Ayanamsa,
  type BackendBody,
  type EphemerisBackend,
  getEphemerisBackend,
  julianDay,
} from './ephemeris.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import {
  anyBlockOn,
  blockKeyParts,
  readBlocks,
  type VedicAshtakavarga,
  type VedicBlockLabels,
  type VedicBlockOptions,
  type VedicRuleHeld,
  type VedicVargas,
  vedicBlocks,
} from './vedic-blocks.js';
import {
  cellOf,
  choghadiyaAt,
  DAY_MS,
  dashaTree,
  dayPart,
  dignityOf,
  elongation,
  firstPass,
  horaAt,
  houseOf,
  karanaIndex,
  karanaName,
  nakshatraLordPos,
  type Period,
  runningChain,
  tithiIndex,
  tithiName,
  vedicDay,
  weekdayAt,
  wrap360,
  yogaIndex,
} from './vedic-kernel.js';
import { WESTERN_SPAN_MS } from './western.js';

export const VEDIC = { id: 'vedic', version: '1' } as const;
export const VEDIC_NODES = ['true', 'mean'] as const;
export const VEDIC_HOUSE_SYSTEMS = ['whole-sign', 'equal'] as const;
export type VedicHouseSystem = (typeof VEDIC_HOUSE_SYSTEMS)[number];
export const VEDIC_DASHA_LEVELS = [1, 2, 3, 4, 5] as const;
/** The deepest level the stored tree holds; levels 4 and 5 live in the running chain only. */
export const VEDIC_TREE_LEVELS = 3;

/** Why a part is not there (the payload's own words, not error codes). */
export type VedicMissing = 'location_required' | 'place_withheld' | 'no_sunrise';
export type VedicUnavailable = { status: 'unavailable'; reason: VedicMissing };

export type VedicGrahaRow = {
  body: VedicGraha;
  /** Sidereal longitude, degrees [0, 360), six decimals. */
  longitude: number;
  /** A pack key of `rashi.yaml`. */
  rashi: string;
  degree: number;
  /** A pack key of `nakshatras.yaml`. */
  nakshatra: string;
  pada: number;
  /** The lord id of the chosen dasha table. */
  nakshatra_lord: string;
  retrograde: boolean;
  house: number | null;
  /** `exalted`, `debilitated`, `moolatrikona` or `own`, or null. */
  dignity: string | null;
};
export type VedicLagna =
  | {
      status: 'ok';
      longitude: number;
      rashi: string;
      degree: number;
      nakshatra: string;
      pada: number;
      nakshatra_lord: string;
    }
  | VedicUnavailable;
export type VedicHouses =
  | { status: 'ok'; system: VedicHouseSystem; cusps: number[] }
  | VedicUnavailable;
export type VedicPeriod = { lord: string; start: string; end: string; sub?: VedicPeriod[] };
export type VedicDashaPayload = {
  /** The id of the dasha table. */
  system: string;
  year_length: { id: string; days: number };
  birth_lord: string;
  /** What is left of the first period at birth. */
  balance: { years: number; days: number };
  levels: number;
  /** The tree to the level `min(levels, 3)`. */
  periods: VedicPeriod[];
  running: {
    as_of: string;
    chain: { level: number; lord: string; start: string; end: string }[];
  } | null;
};
export type VedicDayPayload =
  | {
      status: 'ok';
      sunrise: string;
      sunset: string;
      next_sunrise: string;
      hora: { index: number; lord: string; start: string; end: string };
      choghadiya: {
        period: 'day' | 'night';
        slot: number;
        name: string;
        start: string;
        end: string;
      };
      parts: { id: string; start: string; end: string }[];
    }
  | VedicUnavailable;
export type VedicPanchangPayload = {
  tithi: { index: number; paksha: string; name: string };
  nakshatra: { name: string; pada: number };
  yoga: { index: number; name: string };
  karana: { index: number; name: string };
  vara: { status: 'ok'; day: string; basis: VedicDayBegins } | VedicUnavailable;
  day: VedicDayPayload;
};
/** Names by pack key for the keys the payload uses (`rashi` all twelve, `nakshatra` all 27), so that a stored payload renders without the pack. */
export type VedicLabels = {
  rashi: Record<string, string>;
  nakshatra: Record<string, string>;
  lord: Record<string, string>;
  tithi: Record<string, string>;
  yoga: Record<string, string>;
  karana: Record<string, string>;
  vara: Record<string, string>;
  part: Record<string, string>;
  choghadiya: Record<string, string>;
} & VedicBlockLabels;

/** Keys in the order of SPEC §12.13; `approximate_time` is an addition (the flag a render needs, §12.4) and `labels` is last. */
export type VedicPayload = {
  grahas: VedicGrahaRow[];
  lagna: VedicLagna;
  houses: VedicHouses;
  dasha: VedicDashaPayload;
  panchang: VedicPanchangPayload;
  /** The blocks (SPEC §12.13, MM.5b and MM.5d): each key is there only while its option is on, in this order, after `panchang`. */
  vargas?: VedicVargas;
  ashtakavarga?: VedicAshtakavarga;
  rule_held?: VedicRuleHeld;
  /** The libraries used: the ephemeris backend and, when a sun time was computed, `astronomy-engine`. */
  library: Record<string, string>;
  options: {
    ayanamsa: Ayanamsa;
    /** The ayanamsa in degrees at the birth instant. */
    ayanamsa_degrees: number;
    node: (typeof VEDIC_NODES)[number];
    house_system: VedicHouseSystem;
    dasha_system: string;
    dasha_levels: number;
    year_length: string;
    day_begins: VedicDayBegins;
  } & VedicBlockOptions;
  /** `pack` is `id@version` of the pack the data came from (null when the caller gave none). */
  pack: { pack: string | null; hash: string; school: string };
  /** `time_known: approximate`: computed, the hour-dependent parts may be wrong. */
  approximate_time: boolean;
  labels: VedicLabels;
};

// ---- the pack ----

const parsed = new WeakMap<object, VedicChartData | null>();

/** The pack's data of a call: undefined without a pack of this adapter, null when it is invalid (parsed once per object). */
function load(files: ProviderOptions['chart_data']): VedicChartData | null | undefined {
  if (!files || !hasVedicData(files)) return undefined; // another adapter's data in a shared bag is not ours
  if (!parsed.has(files)) parsed.set(files, parseVedicData(files).data);
  return parsed.get(files);
}

/** The pack of a call, or a typed refusal: with no library behind it, no pack means no tables. */
export function vedicData(files: ProviderOptions['chart_data']): VedicChartData {
  const d = load(files);
  if (d === undefined)
    throw new ChartError(
      'CHART_DATA_INVALID',
      'The Vedic chart-data pack is not installed or not enabled.',
    );
  if (d === null)
    throw new ChartError('CHART_DATA_INVALID', 'The Vedic chart-data pack is not valid.');
  return d;
}

const own = <T>(o: Record<string, T>, k: string): T | undefined =>
  Object.hasOwn(o, k) ? o[k] : undefined;

export interface VedicResolved {
  school: VedicSchool;
  ayanamsa: Ayanamsa;
  node: (typeof VEDIC_NODES)[number];
  house_system: VedicHouseSystem;
  dasha_system: string;
  dasha_levels: number;
  year_length: YearLength;
  day_begins: VedicDayBegins;
}

function oneOf<T>(what: string, v: unknown, allowed: readonly T[]): T | undefined {
  if (v === undefined) return undefined;
  if ((allowed as readonly unknown[]).includes(v)) return v as T;
  throw new ChartError('OPTION_INVALID', `${what} is not one of the values this chart accepts.`);
}

/**
 * The options a call resolves to: a value the person set beats the school's, which beats the built-in default
 * (`lahiri`, `true`, `whole-sign`, `vimshottari` through the school, 3, the pack's default year, `sunrise`). A value the
 * code or the pack does not hold is `OPTION_INVALID` with a fixed sentence that echoes nothing; a school it lacks is `SCHOOL_UNKNOWN`.
 */
export function resolveVedicOptions(data: VedicChartData, opts: ProviderOptions): VedicResolved {
  const ayanamsa = oneOf('ayanamsa', opts.ayanamsa, AYANAMSAS);
  const node = oneOf('node', opts.node, VEDIC_NODES);
  const house = oneOf('house_system', opts.house_system, VEDIC_HOUSE_SYSTEMS);
  const levels = oneOf('dasha_levels', opts.dasha_levels, VEDIC_DASHA_LEVELS);
  const day = oneOf('day_begins', opts.day_begins, VEDIC_DAY_BEGINS);
  if (opts.dasha_system !== undefined && own(data.dasha, opts.dasha_system) === undefined)
    throw new ChartError('OPTION_INVALID', 'dasha_system is not a dasha table of the pack.');
  const year =
    opts.year_length === undefined
      ? data.year_lengths.find((y) => y.default)
      : data.year_lengths.find((y) => y.id === opts.year_length);
  if (!year)
    throw new ChartError(
      'OPTION_INVALID',
      opts.year_length === undefined
        ? 'The pack has no default year length.'
        : 'year_length is not a year length of the pack.',
    );
  const school = pickSchool(data, opts.school);
  if (school === undefined)
    throw new ChartError('SCHOOL_UNKNOWN', 'The chart-data pack has no school with that id.');
  if (school === null)
    throw new ChartError('CHART_DATA_INVALID', 'The Vedic chart-data pack has no school.');
  return {
    school,
    ayanamsa: ayanamsa ?? 'lahiri',
    node: node ?? 'true',
    house_system: house ?? 'whole-sign',
    dasha_system: opts.dasha_system ?? school.conventions.dasha_system ?? school.dasha,
    dasha_levels: levels ?? 3,
    year_length: year,
    day_begins: day ?? school.conventions.day_begins ?? 'sunrise',
  };
}

// ---- the sky ----

const unavailable = (what: string) =>
  new ChartError(
    'EPHEMERIS_UNAVAILABLE',
    `The ephemeris backend could not place ${what}; the sidereal chart needs the Swiss backend (the zodiac, the lunar nodes and the houses).`,
  );

const GRAHA_BODIES = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'] as const;

const r6 = (x: number) => Math.round(x * 1e6) / 1e6 + 0;
/** An instant to the whole second below (a period's instants), as RFC 3339 UTC. */
const isoFloor = (ms: number) =>
  `${new Date(Math.floor(ms / 1000) * 1000).toISOString().slice(0, 19)}Z`;
/** An instant to the nearest second (a sun time and what is counted from it), as RFC 3339 UTC. */
const isoRound = (ms: number) =>
  `${new Date(Math.round(ms / 1000) * 1000).toISOString().slice(0, 19)}Z`;
/** `pratipada` -> `Pratipada`: the name of a key the pack gives no spelling for. */
const titled = (id: string) =>
  id
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

const treeOf = (p: Period): VedicPeriod => ({
  lord: p.lord,
  start: isoFloor(p.start),
  end: isoFloor(p.end),
  ...(p.sub && { sub: p.sub.map(treeOf) }),
});

function body(backend: EphemerisBackend, b: BackendBody, jd: number, ayanamsa: Ayanamsa | null) {
  const r = backend.body({ body: b, jd, ayanamsa });
  if (!r.ok) throw unavailable(b.replace('_', ' '));
  return r;
}

/** The provider's payload. Throws ChartError when the chart is not computable (never a guess). */
export function vedicFacts(input: ProviderInput, opts: ProviderOptions = {}): VedicPayload {
  const { birth, approximate_time } = requireBirth(input);
  const birthMs = epochMs(birth.datetime);
  if (birthMs < WESTERN_SPAN_MS.from || birthMs >= WESTERN_SPAN_MS.to)
    throw new ChartError(
      'DATE_OUT_OF_RANGE',
      'The birth is outside the supported years. The Vedic chart is computed for the years 1000 to 3000 only.',
    );
  const data = vedicData(opts.chart_data);
  const o = resolveVedicOptions(data, opts);
  const blocks = readBlocks(opts.chart_data, opts); // only the files of the blocks that are on
  const dignities = own(data.dignities, o.school.dignities);
  const dasha = own(data.dasha, o.dasha_system);
  const karana = own(data.panchang.karana, o.school.karana);
  if (!dignities || !dasha || !karana)
    throw new ChartError('CHART_DATA_INVALID', 'The school names a table the pack lacks.');

  const backend = getEphemerisBackend();
  const jd = julianDay(birthMs);
  const ayanamsaDegrees = backend.ayanamsa(jd, o.ayanamsa);
  if (ayanamsaDegrees === null) throw unavailable('the sidereal zodiac');

  const sky = new Map<string, { lon: number; speed: number }>();
  for (const b of GRAHA_BODIES) sky.set(b, body(backend, b, jd, o.ayanamsa));
  const node = body(backend, `${o.node}_node`, jd, o.ayanamsa);
  sky.set('rahu', node);
  sky.set('ketu', { lon: node.lon >= 180 ? node.lon - 180 : node.lon + 180, speed: node.speed });

  const ring = dasha.lords;
  const lordOf = (nakshatra: number) =>
    (ring[nakshatraLordPos(dasha.first_nakshatra_lord, nakshatra, ring.length)] as DashaLord).id;
  const rashis = data.rashi.rashis;
  const naks = data.nakshatras.nakshatras;
  const used = {
    lord: new Set<string>(),
    tithi: new Set<string>(),
    yoga: new Set<string>(),
    karana: new Set<string>(),
    vara: new Set<string>(),
    part: new Set<string>(),
    choghadiya: new Set<string>(),
  };
  /** The rashi, nakshatra, pada and lord keys of a longitude. */
  const place = (lon: number) => {
    const c = cellOf(lon);
    const rashi = (rashis[c.rashi] as { id: string }).id;
    const nakshatra = (naks[c.nakshatra] as { id: string }).id;
    const nakshatra_lord = lordOf(c.nakshatra);
    used.lord.add(nakshatra_lord);
    return { c, rashi, nakshatra, nakshatra_lord };
  };

  // ---- the place: the Ascendant, the houses and the day (the gate first: a withheld place computes nothing) ----
  const lat = birth.location?.lat;
  const lon = birth.location?.lon;
  const withheld = opts.withhold_place === true;
  const noPlace: VedicMissing | null = withheld
    ? 'place_withheld'
    : lat === undefined || lon === undefined
      ? 'location_required'
      : null;
  let lagna: VedicLagna = { status: 'unavailable', reason: noPlace ?? 'location_required' };
  let houses: VedicHouses = { status: 'unavailable', reason: noPlace ?? 'location_required' };
  let cusps: readonly number[] | null = null;
  let ascendant: { longitude: number; rashi: number } | null = null;
  if (noPlace === null && lat !== undefined && lon !== undefined) {
    const h = backend.houses({ jd, lat, lon, system: o.house_system, ayanamsa: o.ayanamsa });
    if (!h.ok) throw unavailable('the houses');
    cusps = h.cusps;
    const a = place(h.asc);
    ascendant = { longitude: wrap360(h.asc), rashi: a.c.rashi };
    lagna = {
      status: 'ok',
      longitude: r6(wrap360(h.asc)),
      rashi: a.rashi,
      degree: r6(a.c.degree),
      nakshatra: a.nakshatra,
      pada: a.c.pada,
      nakshatra_lord: a.nakshatra_lord,
    };
    houses = { status: 'ok', system: o.house_system, cusps: h.cusps.map((c) => r6(wrap360(c))) };
  }

  const grahas: VedicGrahaRow[] = VEDIC_GRAHAS.map((id) => {
    const s = sky.get(id) as { lon: number; speed: number };
    const p = place(s.lon);
    return {
      body: id,
      longitude: r6(wrap360(s.lon)),
      rashi: p.rashi,
      degree: r6(p.c.degree),
      nakshatra: p.nakshatra,
      pada: p.c.pada,
      nakshatra_lord: p.nakshatra_lord,
      retrograde: s.speed < 0,
      house: cusps ? houseOf(wrap360(s.lon), cusps) : null,
      dignity: dignityOf(dignities.rows, id, p.c.rashi, p.c.degree),
    };
  });

  // ---- the dasha ----
  const moon = sky.get('moon') as { lon: number };
  const yearMs = o.year_length.days * DAY_MS;
  const pass = firstPass(moon.lon, ring, dasha.first_nakshatra_lord, birthMs, yearMs);
  const first = pass.periods[0] as Period & { pos: number };
  const firstYears = (ring[pass.pos] as DashaLord).years;
  const asOf = epochMs(asOfOf(input, opts));
  const chain = runningChain(ring, dasha.total_years, pass.periods, asOf, o.dasha_levels);
  for (const p of pass.periods) used.lord.add(p.lord);
  used.lord.add(first.lord);
  const dashaPayload: VedicDashaPayload = {
    system: o.dasha_system,
    year_length: { id: o.year_length.id, days: o.year_length.days },
    birth_lord: first.lord,
    balance: {
      years: r6((1 - pass.f) * firstYears),
      days: Math.round((1 - pass.f) * firstYears * o.year_length.days * 1000) / 1000,
    },
    levels: o.dasha_levels,
    periods: dashaTree(
      ring,
      dasha.total_years,
      pass.periods,
      Math.min(o.dasha_levels, VEDIC_TREE_LEVELS),
    ).map(treeOf),
    running: chain && {
      as_of: isoFloor(asOf),
      chain: chain.map((c) => ({
        level: c.level,
        lord: c.lord,
        start: isoFloor(c.start),
        end: isoFloor(c.end),
      })),
    },
  };
  for (const c of chain ?? []) used.lord.add(c.lord);

  // ---- the panchang at the instant of birth ----
  const library: Record<string, string> = { [backend.id]: backend.version };
  const sunTropical = body(backend, 'sun', jd, null).lon;
  const moonTropical = body(backend, 'moon', jd, null).lon;
  const e = elongation(moonTropical, sunTropical);
  const tithi = tithiIndex(e);
  const tn = tithiName(data.panchang.tithi, tithi);
  const yoga = yogaIndex(moon.lon, (sky.get('sun') as { lon: number }).lon);
  const yogaKey = data.panchang.yoga.names[yoga - 1] as string;
  const kIndex = karanaIndex(e);
  const kName = karanaName(karana as KaranaTable, kIndex);
  const moonCell = grahas[1] as VedicGrahaRow;
  used.tithi.add(tn.name);
  used.yoga.add(yogaKey);
  used.karana.add(kName);

  let vara: VedicPanchangPayload['vara'] = {
    status: 'unavailable',
    reason: noPlace ?? 'location_required',
  };
  let day: VedicDayPayload = { status: 'unavailable', reason: noPlace ?? 'location_required' };
  const days = data.panchang.vara.days;
  const civilWeekday = weekdayAt(birthMs, birth.tz);
  if (o.day_begins === 'midnight')
    vara = { status: 'ok', day: (days[civilWeekday] as { id: string }).id, basis: 'midnight' };
  if (noPlace === null && lat !== undefined && lon !== undefined) {
    library['astronomy-engine'] = LIB_VERSIONS['astronomy-engine'];
    const v = vedicDay(birthMs, lat, lon);
    if (!v) {
      day = { status: 'unavailable', reason: 'no_sunrise' };
      if (o.day_begins === 'sunrise') vara = { status: 'unavailable', reason: 'no_sunrise' };
    } else {
      const wd = o.day_begins === 'midnight' ? civilWeekday : weekdayAt(v.r0, birth.tz);
      const weekday = days[wd] as { id: string; lord: string };
      if (o.day_begins === 'sunrise') vara = { status: 'ok', day: weekday.id, basis: 'sunrise' };
      const hora = horaAt(birthMs, v, weekday.lord, data.panchang.hora);
      const slot = choghadiyaAt(birthMs, v, wd, data.panchang.choghadiya);
      const parts = data.panchang.dayParts.rows.map((r) => ({
        id: r.id,
        ...dayPart(v, r.part[wd] as number),
      }));
      used.vara.add(weekday.id);
      used.choghadiya.add(slot.name);
      for (const r of parts) used.part.add(r.id);
      day = {
        status: 'ok',
        sunrise: isoRound(v.r0),
        sunset: isoRound(v.s0),
        next_sunrise: isoRound(v.r1),
        hora: {
          index: hora.index,
          lord: hora.lord,
          start: isoRound(hora.start),
          end: isoRound(hora.end),
        },
        choghadiya: {
          period: slot.period,
          slot: slot.slot,
          name: slot.name,
          start: isoRound(slot.start),
          end: isoRound(slot.end),
        },
        parts: parts.map((r) => ({ id: r.id, start: isoRound(r.start), end: isoRound(r.end) })),
      };
    }
  }
  if (vara.status === 'ok') used.vara.add(vara.day);

  const named = (set: Set<string>, latin: (id: string) => string | undefined) =>
    Object.fromEntries([...set].map((k) => [k, latin(k) ?? titled(k)]));
  const labels: VedicLabels = {
    // all twelve, in the order of the zodiac (the houses are named from it); the twelve names are the pack's, not birth data
    rashi: Object.fromEntries(rashis.map((x) => [x.id, x.latin])),
    // all 27, in the order of the circle from 0 degrees (SPEC 12.13: the index of a part is its position from 1); the pack's list, not birth data
    nakshatra: Object.fromEntries(naks.map((x) => [x.id, x.latin])),
    lord: named(used.lord, () => undefined),
    tithi: named(used.tithi, () => undefined),
    yoga: named(used.yoga, () => undefined),
    karana: named(used.karana, () => undefined),
    vara: named(used.vara, (k) => data.panchang.vara.days.find((x) => x.id === k)?.latin),
    part: named(used.part, (k) => data.panchang.dayParts.rows.find((x) => x.id === k)?.latin),
    choghadiya: named(used.choghadiya, (k) => data.panchang.choghadiya.latin[k]),
  };

  // ---- the blocks that are on (the unrounded longitudes, not the six decimals of the rows) ----
  const longitude = Object.fromEntries(
    VEDIC_GRAHAS.map((g) => [g, wrap360((sky.get(g) as { lon: number }).lon)]),
  ) as Record<VedicGraha, number>;
  const blockOut = anyBlockOn(opts)
    ? vedicBlocks({
        opts,
        blocks,
        longitude,
        rashi: Object.fromEntries(
          VEDIC_GRAHAS.map((g) => [g, cellOf(longitude[g]).rashi]),
        ) as Record<VedicGraha, number>,
        lagna: ascendant ?? { reason: noPlace ?? 'location_required' },
        rashiKeys: rashis.map((x) => x.id),
        // a rule that reads a graha at the as-of instant: only the house is computed, and a body that cannot be placed leaves the rule not searched
        asOf: (subjects) => {
          if (subjects.length === 0) return undefined;
          const ajd = julianDay(asOf);
          const at: Partial<Record<VedicGraha, number>> = {};
          try {
            for (const g of subjects) {
              const r = backend.body({
                body: (g === 'rahu' || g === 'ketu' ? `${o.node}_node` : g) as BackendBody,
                jd: ajd,
                ayanamsa: o.ayanamsa,
              });
              if (!r.ok) return { reason: 'ephemeris_not_loaded' };
              at[g] = cellOf(wrap360(g === 'ketu' ? r.lon + 180 : r.lon)).rashi;
            }
          } catch {
            return { reason: 'ephemeris_not_loaded' };
          }
          return { at: isoFloor(asOf), rashis: at };
        },
      })
    : null;
  if (blockOut) Object.assign(labels, blockOut.labels);

  return {
    grahas,
    lagna,
    houses,
    dasha: dashaPayload,
    panchang: {
      tithi: { index: tithi, paksha: tn.paksha, name: tn.name },
      nakshatra: { name: moonCell.nakshatra, pada: moonCell.pada },
      yoga: { index: yoga, name: yogaKey },
      karana: { index: kIndex, name: kName },
      vara,
      day,
    },
    ...(blockOut?.vargas && { vargas: blockOut.vargas }),
    ...(blockOut?.ashtakavarga && { ashtakavarga: blockOut.ashtakavarga }),
    ...(blockOut?.rule_held && { rule_held: blockOut.rule_held }),
    library: Object.fromEntries(
      Object.entries(library).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    ),
    options: {
      ayanamsa: o.ayanamsa,
      ayanamsa_degrees: r6(ayanamsaDegrees),
      node: o.node,
      house_system: o.house_system,
      dasha_system: o.dasha_system,
      dasha_levels: o.dasha_levels,
      year_length: o.year_length.id,
      day_begins: o.day_begins,
      ...blockOut?.options,
    },
    pack: { pack: opts.chart_pack ?? null, hash: data.hash, school: o.school.id },
    approximate_time,
    labels,
  };
}

/**
 * What the cache key needs beyond the birth and the as-of instant (the head has that): the resolved options (the raw ones when
 * the pack is unusable), the pack, the place (the Ascendant, the houses and the sunrise read it) and whether it may leave
 * (only when it may not, so no key of another chart changes), and the ephemeris backend with its data. Never throws.
 */
export function vedicKeyParts(input: ProviderInput, opts: ProviderOptions): unknown[] {
  const d = load(opts.chart_data);
  let resolved: VedicResolved | null = null;
  if (d) {
    try {
      resolved = resolveVedicOptions(d, opts);
    } catch {
      resolved = null; // compute() reports the typed error
    }
  }
  const loc = input.birth?.location;
  const backend = getEphemerisBackend();
  return [
    {
      ayanamsa: resolved?.ayanamsa ?? opts.ayanamsa ?? null,
      node: resolved?.node ?? opts.node ?? null,
      house_system: resolved?.house_system ?? opts.house_system ?? null,
      dasha_system: resolved?.dasha_system ?? opts.dasha_system ?? null,
      dasha_levels: resolved?.dasha_levels ?? opts.dasha_levels ?? null,
      year_length: resolved?.year_length.id ?? opts.year_length ?? null,
      day_begins: resolved?.day_begins ?? opts.day_begins ?? null,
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
    ...blockKeyParts(opts.chart_data, opts),
  ];
}
