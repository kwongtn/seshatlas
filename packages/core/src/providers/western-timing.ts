// The Western timing view (SPEC §12.11, MM.4a): one technique of a natal entity for a target the person types, as the Western chart
// of §12.4 for the moment the technique computes. A return is a crossing of the body's natal longitude found by root finding over the
// ephemeris backend (no interface change); a progression, a solar arc and a profection are arithmetic (`western-kernel.ts`) on the
// natal chart. It is computed when asked and never saved. Calculations only (P2): no meaning for a moment, a house or a ruler.
import { TIMING_BODIES, TIMING_TECHNIQUES } from '../api/views/context.js';
import type { EntityBirth } from '../domain/entity.js';
import { epochMs, toOffsetTimestamp, zonedTimestamp } from '../time.js';
import { birthKey, ChartError, civilDateOf, LIB_VERSIONS, requireBirth } from './chart.js';
import { type BackendBody, type BodyResult, getEphemerisBackend, julianDay } from './ephemeris.js';
import { ZODIAC_SIGNS, type ZodiacSign } from './moon.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import {
  hashOf,
  resolveWesternOptions,
  WESTERN_SPAN_MS,
  type WesternNatal,
  type WesternOptions,
  type WesternPayload,
  westernCacheKey,
  westernFacts,
  westernMovedNatal,
} from './western.js';
import {
  type Names,
  parseWesternData,
  parseWesternTiming,
  type RulershipSet,
  type WesternData,
  type YearLength,
} from './western-data.js';
import { naibodArc, norm360, profection, progressedMs, solarArc } from './western-kernel.js';

export type TimingTechnique = (typeof TIMING_TECHNIQUES)[number];
export type TimingBody = (typeof TIMING_BODIES)[number];
export type TimingDirection = 'direct' | 'retrograde';
export type TimingPass = { n: number; instant: string; direction: TimingDirection };

/** The `technique` block of the payload (SPEC §12.11): the keys in this order, then ONE of `passes`, `arc`, `profection` or none. */
export type TimingBlock = {
  technique: TimingTechnique;
  /** As typed. */
  target: string;
  /** The moment the chart is cast for, RFC 3339 UTC to the millisecond; null for a solar arc and a profection. */
  instant: string | null;
  /** The resolved options this technique used (only those it uses). */
  options: {
    place: { lat: number; lon: number; source: 'birth' | 'typed' };
    body?: TimingBody;
    solar_arc?: 'true' | 'naibod';
    progression_year_length?: { id: string; days: number };
    profection_rulers?: string;
  };
  passes?: { body: TimingBody; list: TimingPass[]; chosen: number };
  arc?: { kind: 'true' | 'naibod'; degrees: number };
  profection?: { age: number; house: number; sign: ZodiacSign; ruler: string };
};

/** The keys of the Western payload, in their order, for the technique's chart; then `technique`. The labels also hold the names the render needs. */
export type WesternTimingPayload = {
  library: WesternPayload['library'];
  ephemeris: WesternPayload['ephemeris'];
  options: WesternPayload['options'];
  labels: WesternPayload['labels'] & {
    /** The chosen rulership set (profection) and the chosen year-length row (progression, solar arc). */
    rulership_set?: Names;
    year_length?: Names;
  };
  as_of: string;
  transit: WesternPayload['transit'];
  transit_unavailable: WesternPayload['transit_unavailable'];
  natal: WesternPayload['natal'];
  transit_to_natal: null;
  technique: TimingBlock;
};

export const WESTERN_TIMING = { id: 'western-timing', version: '1' } as const;

const DAY = 86_400_000;
/** Scan steps (SPEC §12.11): the Moon covers at most 3.9 degrees a step, the Sun about 0.5, a planet far less. */
const STEP = { moon: DAY / 4, sun: DAY / 2, other: DAY } as const;
const NATAL_BODIES = TIMING_BODIES as readonly string[];

const round4 = (x: number) => Math.round(x * 1e4) / 1e4 + 0;
const wrap180 = (x: number) => norm360(x + 180) - 180;
const iso = (ms: number) => new Date(ms).toISOString();
const inSpan = (ms: number) => ms >= WESTERN_SPAN_MS.from && ms < WESTERN_SPAN_MS.to;

const bad = (key: string) =>
  new ChartError('OPTION_INVALID', `The western-timing option \`${key}\` is not valid.`);
const outOfRange = (what: string) =>
  new ChartError(
    'DATE_OUT_OF_RANGE',
    `${what} The Western sky is computed for the years 1000 to 3000 only.`,
  );

// ---- the crossing finder ----

/** What the finder asks of the sky: the longitude (degrees) and the speed (degrees a day) of one body at an instant. */
export type SkyAt = (ms: number) => { lon: number; speed: number };
export type Crossing = { ms: number; direction: TimingDirection };

/**
 * Every instant in [`fromMs`, `toMs`) at which the body's longitude equals `targetLon`, in time order, each to the whole millisecond,
 * with the direction of the body's motion (the sign of its speed) there. The longitude is scanned every `stepMs`; a step is accepted
 * only where the difference `wrap180(lon - target)` is under 90 degrees at both ends (never the +-180 jump). In a step where the sign
 * of the speed differs at the two ends the step is split at the zero of the speed, so a turning planet that crosses the longitude
 * twice inside one step is not missed.
 */
export function crossings(
  at: SkyAt,
  targetLon: number,
  fromMs: number,
  toMs: number,
  stepMs: number,
): Crossing[] {
  const diff = (ms: number) => wrap180(at(ms).lon - targetLon);
  const out: Crossing[] = [];

  // One piece [x, y] in which the longitude is monotonic: a sign change of the difference is exactly one crossing.
  const piece = (x: number, fx: number, y: number, fy: number) => {
    if (Math.abs(fx) >= 90 || Math.abs(fy) >= 90) return;
    const rising = fx < 0 && fy >= 0;
    if (!rising && !(fx > 0 && fy <= 0)) return;
    let lo = x;
    let hi = y;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (rising ? diff(mid) < 0 : diff(mid) > 0) lo = mid;
      else hi = mid;
    }
    const ms = Math.abs(diff(hi)) <= Math.abs(diff(lo)) ? hi : lo;
    if (ms >= fromMs && ms < toMs)
      out.push({ ms, direction: at(ms).speed < 0 ? 'retrograde' : 'direct' });
  };

  let a = fromMs;
  let sa = at(a);
  while (a < toMs) {
    const b = Math.min(a + stepMs, toMs);
    const sb = at(b);
    if (sa.speed < 0 !== sb.speed < 0) {
      // The speed changes sign inside the step: bisect on the speed for the turning point, then look in each half.
      let lo = a;
      let hi = b;
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if (at(mid).speed < 0 === sa.speed < 0) lo = mid;
        else hi = mid;
      }
      const fa = wrap180(sa.lon - targetLon);
      const fm = diff(lo);
      piece(a, fa, lo, fm);
      piece(lo, fm, b, wrap180(sb.lon - targetLon));
    } else piece(a, wrap180(sa.lon - targetLon), b, wrap180(sb.lon - targetLon));
    a = b;
    sa = sb;
  }
  return out;
}

// ---- the request ----

type Place = { lat: number; lon: number; source: 'birth' | 'typed' };
type Civil = { y: number; m: number; d: number };

type Plan = {
  birth: EntityBirth;
  birthMs: number;
  technique: TimingTechnique;
  /** As typed (trimmed). */
  typed: string;
  target: Civil;
  targetMs: number;
  body: TimingBody | null;
  pass: number | null;
  place: Place;
  solarArc: 'true' | 'naibod';
  yearLength: YearLength | null;
  rulers: RulershipSet | null;
  data: WesternData;
  o: WesternOptions;
  /** The Western options of the chart (the extra blocks are never passed: the timing view ignores them). */
  chart: ProviderOptions;
  age: number;
};

const CHART_KEYS = [
  'house_system',
  'zodiac',
  'ayanamsa',
  'node',
  'lilith',
  'extra_bodies',
  'orb_preset',
  'minor_aspects',
  'orbs',
  'chart_data',
  'chart_pack',
] as const;

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
function isRealDate(c: Civil): boolean {
  const t = new Date(0);
  t.setUTCFullYear(c.y, c.m - 1, c.d); // setUTCFullYear keeps years 0-99 literal, unlike Date.UTC
  return t.getUTCFullYear() === c.y && t.getUTCMonth() === c.m - 1 && t.getUTCDate() === c.d;
}

function placeOf(birth: EntityBirth, typed: ProviderOptions['place']): Place {
  if (typed !== undefined) {
    const { lat, lon } = typed as Partial<{ lat: unknown; lon: unknown }>;
    if (
      typeof lat !== 'number' ||
      typeof lon !== 'number' ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      Math.abs(lat) > 90 ||
      Math.abs(lon) > 180
    )
      throw bad('place');
    return { lat, lon, source: 'typed' };
  }
  const { lat, lon } = birth.location ?? {};
  if (lat === undefined || lon === undefined)
    throw new ChartError(
      'LONGITUDE_REQUIRED',
      'The timing chart needs a place for its houses and angles: the birth has none and none was typed.',
    );
  return { lat, lon, source: 'birth' };
}

/** The check order of SPEC §12.11: birth, birth time, technique, target, body and options, place, dates. Throws ChartError; touches no ephemeris. */
function planOf(input: ProviderInput, opts: ProviderOptions): Plan {
  const { birth } = requireBirth(input);
  const technique = opts.technique;
  if (!technique || !(TIMING_TECHNIQUES as readonly string[]).includes(technique))
    throw bad('technique');

  if (opts.target !== undefined && typeof opts.target !== 'string') throw bad('target');
  const typed = (opts.target ?? '').trim();
  if (!typed)
    throw new ChartError(
      'TARGET_REQUIRED',
      'The timing view needs a target: type a year or a date. There is no default.',
    );
  const m = /^(\d{4})(?:-(\d{2})-(\d{2}))?$/.exec(typed);
  if (!m) throw bad('target');
  const typedYear = Number(m[1]);
  const typedDate: Civil | null = m[2] ? { y: typedYear, m: Number(m[2]), d: Number(m[3]) } : null;
  if (typedDate && !isRealDate(typedDate)) throw bad('target');
  if (technique === 'lunar-return' && !typedDate)
    throw new ChartError(
      'TARGET_REQUIRED',
      'The lunar return needs a date: a year holds about thirteen returns.',
    );

  // Body, pass and the options this technique uses; an id the pack does not hold is OPTION_INVALID.
  if (opts.body !== undefined && !NATAL_BODIES.includes(opts.body)) throw bad('body');
  if (technique === 'planetary-return' && opts.body === undefined) throw bad('body');
  if (opts.pass !== undefined && !(Number.isInteger(opts.pass) && opts.pass >= 1))
    throw bad('pass');
  const data = parseWesternData(opts.chart_data);
  const timing = parseWesternTiming(opts.chart_data);
  const chart: ProviderOptions = {};
  for (const k of CHART_KEYS) if (opts[k] !== undefined) Object.assign(chart, { [k]: opts[k] });
  const o = resolveWesternOptions(chart, data);
  const solar = opts.solar_arc ?? 'true';
  if (technique === 'solar-arc' && solar !== 'true' && solar !== 'naibod') throw bad('solar_arc');
  const pick = <T extends { id: string; default: boolean }>(
    rows: readonly T[],
    id: unknown,
    key: string,
  ) => {
    if (id !== undefined && typeof id !== 'string') throw bad(key);
    const row =
      id === undefined ? (rows.find((r) => r.default) ?? rows[0]) : rows.find((r) => r.id === id);
    if (!row) throw bad(key);
    return row;
  };
  const usesYear = technique === 'secondary-progression' || technique === 'solar-arc';
  const yearLength = usesYear
    ? pick(timing.year_lengths, opts.progression_year_length, 'progression_year_length')
    : null;
  const rulers =
    technique === 'profection'
      ? pick(timing.rulerships, opts.profection_rulers, 'profection_rulers')
      : null;

  const place = placeOf(birth, opts.place);

  // Dates: the birth, the target (the birthday of a typed year, at the birth's own wall-clock time) and what follows from them.
  const birthMs = epochMs(birth.datetime);
  if (!inSpan(birthMs)) throw outOfRange('The birth is outside the supported years.');
  const born = civilDateOf(birth);
  const birthday = (y: number): Civil =>
    born.m === 2 && born.d === 29 && !isLeap(y) ? { y, m: 3, d: 1 } : { y, m: born.m, d: born.d };
  const target = typedDate ?? birthday(typedYear);
  if (target.y < 1000 || target.y > 3000)
    throw outOfRange('The target is outside the supported years.');
  const wall = toOffsetTimestamp(birthMs, birth.tz).slice(11, -6); // HH:mm:ss(.sss)
  const two = (n: number) => String(n).padStart(2, '0');
  const targetMs = epochMs(
    zonedTimestamp(`${target.y}-${two(target.m)}-${two(target.d)}T${wall}`, birth.tz),
  );
  if (!inSpan(targetMs)) throw outOfRange('The target is outside the supported years.');
  if (targetMs < birthMs) throw outOfRange('The target is earlier than the birth.');
  const due = birthday(target.y);
  const age = target.y - born.y - (target.m * 100 + target.d < due.m * 100 + due.d ? 1 : 0);

  return {
    birth,
    birthMs,
    technique: technique as TimingTechnique,
    typed,
    target,
    targetMs,
    body: (opts.body as TimingBody | undefined) ?? null,
    pass: opts.pass ?? null,
    place,
    solarArc: solar,
    yearLength,
    rulers,
    data,
    o,
    chart,
    age,
  };
}

// ---- the techniques ----

type Cast = { natal: Extract<WesternNatal, { status: 'ok' }>; facts: WesternPayload };

/** The Western chart of the payload for a moment at the place, by `westernFacts` for a copy of the birth cast there (no transit halves). */
function chartAt(p: Plan, birth: EntityBirth, asOf: string): Cast {
  const facts = westernFacts(
    { occurred_at: asOf, tz: birth.tz, birth },
    { ...p.chart, as_of: asOf },
  );
  if (facts.natal?.status !== 'ok')
    throw new ChartError('BIRTH_TIME_UNKNOWN', 'The timing chart could not be computed.');
  return { natal: facts.natal, facts };
}

const castBirth = (p: Plan, ms: number): EntityBirth => ({
  datetime: iso(ms),
  tz: p.birth.tz,
  time_known: 'exact',
  location: { lat: p.place.lat, lon: p.place.lon },
});

/** The nearest crossing to the target (a tie: the earlier). */
const nearest = (list: readonly Crossing[], targetMs: number): number =>
  list.reduce(
    (best, c, i) =>
      Math.abs(c.ms - targetMs) < Math.abs((list[best] as Crossing).ms - targetMs) ? i : best,
    0,
  );

function westernTimingPayload(
  p: Plan,
  cast: Cast,
  block: Omit<TimingBlock, 'options'>,
  natal: WesternNatal,
): WesternTimingPayload {
  const { facts } = cast;
  const options: TimingBlock['options'] = {
    place: p.place,
    ...(p.body && p.technique === 'planetary-return' && { body: p.body }),
    ...(p.technique === 'solar-arc' && { solar_arc: p.solarArc }),
    ...(p.yearLength && {
      progression_year_length: { id: p.yearLength.id, days: p.yearLength.days },
    }),
    ...(p.rulers && { profection_rulers: p.rulers.id }),
  };
  const ruler = block.profection?.ruler;
  const rulerNames = ruler ? p.data.bodies.find((b) => b.id === ruler)?.names : undefined;
  return {
    library: facts.library,
    ephemeris: facts.ephemeris,
    options: facts.options,
    labels: {
      ...facts.labels,
      bodies: { ...facts.labels.bodies, ...(ruler && rulerNames && { [ruler]: rulerNames }) },
      ...(p.rulers && { rulership_set: p.rulers.names }),
      ...(p.yearLength && { year_length: p.yearLength.names }),
    },
    as_of: facts.as_of,
    transit: [],
    transit_unavailable: [],
    natal,
    transit_to_natal: null,
    technique: {
      technique: block.technique,
      target: block.target,
      instant: block.instant,
      options,
      ...(block.passes && { passes: block.passes }),
      ...(block.arc && { arc: block.arc }),
      ...(block.profection && { profection: block.profection }),
    },
  };
}

/** The natal half as the person's birth time knowledge: a chart cast from an approximate birth time says so (SPEC §12.4). */
const flagged = (p: Plan, natal: Extract<WesternNatal, { status: 'ok' }>): WesternNatal => ({
  ...natal,
  time_known: p.birth.time_known as 'exact' | 'approximate',
  approximate_time: p.birth.time_known === 'approximate',
});

/**
 * The Western timing view's payload (SPEC §12.11). Throws ChartError: BIRTH_REQUIRED, BIRTH_TIME_UNKNOWN, TARGET_REQUIRED, OPTION_INVALID,
 * LONGITUDE_REQUIRED, DATE_OUT_OF_RANGE, CHART_DATA_INVALID, EPHEMERIS_UNAVAILABLE, RETURN_NOT_FOUND (in that check order).
 */
export function westernTimingFacts(
  input: ProviderInput,
  opts: ProviderOptions = {},
): WesternTimingPayload {
  const p = planOf(input, opts);
  const backend = getEphemerisBackend();
  const ayanamsa = p.o.zodiac === 'sidereal' ? p.o.ayanamsa : null;
  if (ayanamsa && backend.ayanamsa(julianDay(p.birthMs), ayanamsa) === null)
    throw new ChartError(
      'EPHEMERIS_UNAVAILABLE',
      'The sidereal zodiac needs the Swiss Ephemeris backend, which is not loaded.',
    );
  const skyOf =
    (body: BackendBody): SkyAt =>
    (ms) => {
      const r: BodyResult = backend.body({ body, jd: julianDay(ms), ayanamsa });
      if (!r.ok)
        throw new ChartError(
          'EPHEMERIS_UNAVAILABLE',
          `The ephemeris backend cannot place the ${body} at this instant (${r.reason}).`,
        );
      return r;
    };
  const type = p.technique;

  if (type === 'solar-return' || type === 'lunar-return' || type === 'planetary-return') {
    const body: BackendBody =
      type === 'solar-return' ? 'sun' : type === 'lunar-return' ? 'moon' : (p.body as TimingBody);
    const at = skyOf(body);
    const natalLon = at(p.birthMs).lon;
    const step = body === 'moon' ? STEP.moon : body === 'sun' ? STEP.sun : STEP.other;
    let list: Crossing[];
    if (type === 'planetary-return') {
      // Every crossing of the typed calendar year in the birth zone, 1 January 00:00 to the next 1 January.
      const from = epochMs(zonedTimestamp(`${p.target.y}-01-01T00:00`, p.birth.tz));
      const to = epochMs(zonedTimestamp(`${p.target.y + 1}-01-01T00:00`, p.birth.tz));
      list = crossings(at, natalLon, from, to, step);
      if (!list.length)
        throw new ChartError(
          'RETURN_NOT_FOUND',
          'No crossing of the natal longitude lies in the typed calendar year.',
        );
    } else {
      const reach = (type === 'solar-return' ? 190 : 16) * DAY;
      list = crossings(at, natalLon, p.targetMs - reach, p.targetMs + reach, step);
      if (!list.length)
        throw new ChartError(
          'RETURN_NOT_FOUND',
          'No crossing of the natal longitude lies near the target.',
        );
    }
    let chosen = nearest(list, p.targetMs);
    if (p.pass !== null && type === 'planetary-return') {
      if (p.pass > list.length) throw bad('pass');
      chosen = p.pass - 1;
    }
    const at0 = (list[chosen] as Crossing).ms;
    if (!inSpan(at0)) throw outOfRange('The computed moment is outside the supported years.');
    const cast = chartAt(p, castBirth(p, at0), iso(at0));
    return westernTimingPayload(
      p,
      cast,
      {
        technique: type,
        target: p.typed,
        instant: iso(at0),
        ...(type === 'planetary-return' && {
          passes: {
            body: p.body as TimingBody,
            list: list.map((c, i) => ({ n: i + 1, instant: iso(c.ms), direction: c.direction })),
            chosen: chosen + 1,
          },
        }),
      },
      flagged(p, cast.natal),
    );
  }

  if (type === 'secondary-progression') {
    const days = (p.yearLength as YearLength).days;
    const moment = Math.round(progressedMs(p.birthMs, p.targetMs, days));
    if (!inSpan(moment)) throw outOfRange('The computed moment is outside the supported years.');
    const cast = chartAt(p, castBirth(p, moment), iso(moment));
    return westernTimingPayload(
      p,
      cast,
      { technique: type, target: p.typed, instant: iso(moment) },
      flagged(p, cast.natal),
    );
  }

  // The solar arc and the profection show the natal chart (houses at the place used) as of the target.
  const cast = chartAt(
    p,
    { ...p.birth, location: { lat: p.place.lat, lon: p.place.lon } },
    iso(p.targetMs),
  );
  if (type === 'solar-arc') {
    const days = (p.yearLength as YearLength).days;
    let degrees: number;
    if (p.solarArc === 'naibod') degrees = naibodArc((p.targetMs - p.birthMs) / (days * DAY));
    else {
      const sun = skyOf('sun');
      const moment = Math.round(progressedMs(p.birthMs, p.targetMs, days));
      degrees = solarArc(sun(p.birthMs).lon, sun(moment).lon);
    }
    const arc = round4(degrees);
    return westernTimingPayload(
      p,
      cast,
      { technique: type, target: p.typed, instant: null, arc: { kind: p.solarArc, degrees: arc } },
      flagged(p, westernMovedNatal(cast.natal, arc, p.chart)),
    );
  }

  // profection: the Ascendant's sign is the first house; without houses (the fallback backend) there is no guess.
  const houses = cast.natal.houses;
  if (houses.status !== 'ok')
    throw new ChartError(
      'EPHEMERIS_UNAVAILABLE',
      'The profection counts from the Ascendant, which needs houses; the Swiss Ephemeris backend is not loaded.',
    );
  const rulers = p.rulers as RulershipSet;
  const first = ZODIAC_SIGNS.indexOf((houses.cusps[0] as { sign: ZodiacSign }).sign);
  const r = profection(p.age, first);
  const sign = ZODIAC_SIGNS[r.signIndex] as ZodiacSign;
  return westernTimingPayload(
    p,
    cast,
    {
      technique: type,
      target: p.typed,
      instant: null,
      profection: { age: p.age, house: r.house, sign, ruler: rulers.rulers[sign] },
    },
    flagged(p, cast.natal),
  );
}

/**
 * The cache key (the contract asks for one though nothing is stored): the chart key head with the target instant as the as-of
 * instant, the birth, the technique and its typed body, pass and place, the timing options it resolved and the hashes of the timing
 * rows it read, then the Western part (backend, place, resolved chart options, pack data) as `westernCacheKey` makes it. No clock.
 */
export function westernTimingCacheKey(input: ProviderInput, opts: ProviderOptions): string {
  const head = [WESTERN_TIMING.id, WESTERN_TIMING.version, LIB_VERSIONS];
  try {
    const p = planOf(input, opts);
    const chartInput: ProviderInput = {
      ...input,
      birth: { ...p.birth, location: { lat: p.place.lat, lon: p.place.lon } },
    };
    return westernCacheKey(
      [
        ...head,
        p.targetMs,
        input.tz,
        birthKey(p.birth),
        p.technique,
        p.technique === 'planetary-return' ? p.body : null,
        p.technique === 'planetary-return' ? p.pass : null,
        p.place,
        p.technique === 'solar-arc' ? p.solarArc : null,
        p.yearLength ? [p.yearLength.id, hashOf(p.yearLength)] : null,
        p.rulers ? [p.rulers.id, hashOf(p.rulers)] : null,
      ],
      chartInput,
      p.chart,
    );
  } catch {
    // compute() reports the typed error; the key still separates what was typed.
    return JSON.stringify([
      ...head,
      'invalid',
      input.tz,
      birthKey(input.birth),
      opts.technique ?? null,
      opts.target ?? null,
      opts.body ?? null,
      opts.pass ?? null,
      opts.place ?? null,
      opts.solar_arc ?? null,
      opts.progression_year_length ?? null,
      opts.profection_rulers ?? null,
    ]);
  }
}
