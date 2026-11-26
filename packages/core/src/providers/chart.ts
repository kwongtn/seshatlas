// Shared plumbing of the chart providers `ziwei`, `bazi` and `western-astrology` (ADR-0046): typed
// "not computable" errors, birth/gender checks, and the library versions the cache keys carry.
import type { ChartProviderId } from '../api/views/context.js';
import type { EntityBirth } from '../domain/entity.js';
import { epochMs } from '../time.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import { wallParts } from './wall.js';

/**
 * Library versions, in every cache key so an upgrade never reuses an old snapshot. A test compares
 * them with the installed `package.json` files (`chart.test.ts`), so they cannot drift. They are
 * constants because `cacheKey` is synchronous and `iztro` is loaded lazily.
 */
export const LIB_VERSIONS = {
  iztro: '2.6.4',
  'lunar-typescript': '1.8.6',
  'astronomy-engine': '2.1.19',
} as const;

export type ChartErrorCode =
  | 'BIRTH_REQUIRED'
  | 'BIRTH_TIME_UNKNOWN'
  | 'GENDER_REQUIRED'
  | 'GENDER_UNSUPPORTED'
  | 'LONGITUDE_REQUIRED'
  | 'DATE_OUT_OF_RANGE'
  | 'ORB_INVALID'
  | 'OPTION_INVALID'
  | 'CHART_DATA_INVALID'
  | 'SCHOOL_UNKNOWN'
  | 'EPHEMERIS_UNAVAILABLE'
  // hebrew (SPEC §12.10): polar day or night, so there is no sunset for the Hebrew day to turn on; never a fallback to midnight.
  | 'SUNSET_UNAVAILABLE'
  // western-timing (SPEC §12.11): the person typed no target (there is no default), or no crossing lies in the searched span.
  | 'TARGET_REQUIRED'
  | 'RETURN_NOT_FOUND';

/** A chart that cannot be computed from what the entity holds. Never a guess: the caller shows `code`. */
export class ChartError extends Error {
  readonly code: ChartErrorCode;
  constructor(code: ChartErrorCode, message: string) {
    super(message);
    this.name = 'ChartError';
    this.code = code;
  }
}

export type ChartCheck = { ok: true } | { ok: false; code: ChartErrorCode; message: string };

export interface BirthFacts {
  birth: EntityBirth;
  /** `time_known: approximate`: computed, but the hour-dependent parts may be wrong. */
  approximate_time: boolean;
}

/** The birth data a chart needs: present, with a time of day (`exact`, or `approximate` with a flag). */
export function requireBirth(input: Pick<ProviderInput, 'birth'>): BirthFacts {
  const birth = input.birth;
  if (!birth) throw new ChartError('BIRTH_REQUIRED', 'This chart needs the entity birth data.');
  if (birth.time_known !== 'exact' && birth.time_known !== 'approximate')
    throw new ChartError(
      'BIRTH_TIME_UNKNOWN',
      'This chart needs the time of birth (exact or approximate); it is not computed from a guess.',
    );
  return { birth, approximate_time: birth.time_known === 'approximate' };
}

/** 阴阳 direction needs male or female; `other` follows `gender_other_as` when the owner set it. */
export function requireGender(
  input: Pick<ProviderInput, 'gender'>,
  opts: Pick<ProviderOptions, 'gender_other_as'>,
): 'male' | 'female' {
  const g = input.gender;
  if (!g) throw new ChartError('GENDER_REQUIRED', 'This chart needs the entity gender.');
  if (g !== 'other') return g;
  if (opts.gender_other_as) return opts.gender_other_as;
  throw new ChartError(
    'GENDER_UNSUPPORTED',
    'The direction of the 大限/大运 needs male or female; set gender_other_as to compute this chart.',
  );
}

/** The birth data a date-only chart needs: present; the time of day may be unknown (`hidesTime`). */
export function requireBirthDate(input: Pick<ProviderInput, 'birth'>): EntityBirth {
  if (!input.birth)
    throw new ChartError('BIRTH_REQUIRED', 'This chart needs the entity birth data.');
  return input.birth;
}

/**
 * The civil date of a birth: the date of `birth.datetime` read in `birth.tz`, as typed. The entity form stores a
 * `date_only` or `unknown` time as local noon of the date typed (`birthBody`), so the UTC date or the machine's zone
 * would be a day off for a zone far from UTC; the zone is the birth's own (contract 5.4).
 */
export function civilDateOf(birth: Pick<EntityBirth, 'datetime' | 'tz'>): {
  y: number;
  m: number;
  d: number;
} {
  const w = wallParts(birth.datetime, birth.tz);
  return { y: w.y, m: w.mo, d: w.d };
}

/**
 * What each entity chart needs of the entity before it can be computed. A new chart id has no row until it is added
 * here (a type error), so it cannot be applicable by accident. `place: 'optional'` is only documentation: the chart
 * computes without it and says what it left out.
 */
export const CHART_NEEDS: Record<
  ChartProviderId,
  { time: 'time' | 'date'; gender: boolean; place: 'none' | 'optional' | 'required' }
> = {
  ziwei: { time: 'time', gender: true, place: 'none' },
  bazi: { time: 'time', gender: true, place: 'none' },
  'western-astrology': { time: 'time', gender: false, place: 'optional' },
  // Reads the civil date only: any `time_known`, no gender, no place (SPEC §12.9).
  mesoamerican: { time: 'date', gender: false, place: 'none' },
  // The civil date is read for any `time_known`; the time and the place only for `day_begins: sunset`, which the provider checks (SPEC §12.10).
  hebrew: { time: 'date', gender: false, place: 'optional' },
  // The design moment and the Moon depend on the time of day: a date-only birth is `BIRTH_TIME_UNKNOWN`. No gender, no place (SPEC §12.12).
  'human-design': { time: 'time', gender: false, place: 'none' },
  // The Moon and the Ascendant depend on the time of day: a date-only birth is `BIRTH_TIME_UNKNOWN`. No gender. The place is optional: without one the houses, the weekday under sunrise and the day division are unavailable and the rest is computed (SPEC §12.13).
  vedic: { time: 'time', gender: false, place: 'optional' },
};

/** Whether chart `id` can be computed from this entity, without throwing (for the UI). */
export function chartApplicability(
  id: ChartProviderId,
  input: Pick<ProviderInput, 'birth' | 'gender'>,
  opts: ProviderOptions = {},
): ChartCheck {
  const need = CHART_NEEDS[id];
  try {
    if (need.time === 'time') requireBirth(input);
    else requireBirthDate(input);
    if (need.gender) requireGender(input, opts);
    if (need.place === 'required' && input.birth?.location?.lon === undefined)
      throw new ChartError('LONGITUDE_REQUIRED', 'This chart needs the birth place.');
    return { ok: true };
  } catch (e) {
    if (e instanceof ChartError) return { ok: false, code: e.code, message: e.message };
    throw e;
  }
}

/** The instant the periods are read at: `opts.as_of`, else the reading's `occurred_at`. */
export const asOfOf = (input: ProviderInput, opts: ProviderOptions) =>
  opts.as_of ?? input.occurred_at;

/** Cache key head shared by the chart providers: id, version, libraries and the as-of instant. */
export const chartKeyHead = (
  p: { id: string; version: string },
  input: ProviderInput,
  opts: ProviderOptions,
) => [p.id, p.version, LIB_VERSIONS, epochMs(asOfOf(input, opts)), input.tz] as const;

/** The birth data a key depends on. */
export const birthKey = (b: EntityBirth | null | undefined) =>
  b ? [epochMs(b.datetime), b.tz, b.time_known] : null;
