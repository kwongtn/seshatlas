// Shared plumbing of the chart providers `ziwei`, `bazi` and `western-astrology` (ADR-0046): typed
// "not computable" errors, birth/gender checks, and the library versions the cache keys carry.
import type { ChartProviderId } from '../api/views/context.js';
import type { EntityBirth } from '../domain/entity.js';
import { epochMs } from '../time.js';
import { hasHebrewLetter } from './gematria-kernel.js';
import { foldLatin } from './numerology-kernel.js';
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
  | 'RETURN_NOT_FOUND'
  // feng-shui (SPEC §12.14): a property with no facing; a facing with neither a typed period nor a birth to read it from.
  | 'FACING_REQUIRED'
  | 'PERIOD_REQUIRED'
  // numerology and gematria (SPEC §12.15, §12.16): a chart that needs the spelling typed on the entry and finds none (gematria), or finds one the table has no value for (numerology, when no part can be computed).
  | 'SPELLING_REQUIRED'
  | 'SPELLING_UNSUPPORTED';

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
 * computes without it and says what it left out. `spelling` (numerology and gematria, MM.3c) is the spelling typed on the entry:
 * absent for every chart that reads none, `optional` when some parts need it, `required` when the chart is nothing without it.
 */
export const CHART_NEEDS: Record<
  ChartProviderId,
  {
    time: 'time' | 'date' | 'none';
    gender: boolean;
    place: 'none' | 'optional' | 'required';
    spelling?: 'optional' | 'required';
  }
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
  // Three blocks, each with its own inputs (a birth date and a gender, a facing, a typed target): `time: 'none'` is only documentation, `FENG_SHUI_CHECK` decides (SPEC §12.14).
  'feng-shui': { time: 'none', gender: false, place: 'none' },
  // The date parts read the civil date only (any `time_known`, no gender, no place); the name parts read the Latin spelling. A part without its input is `unavailable`: `NUMEROLOGY_CHECK` decides (SPEC §12.15).
  numerology: { time: 'date', gender: false, place: 'none', spelling: 'optional' },
  // Reads the Hebrew spelling only: no birth, gender or place (SPEC §12.16).
  gematria: { time: 'none', gender: false, place: 'none', spelling: 'required' },
  // The Moon and the cusps depend on the time of day: a date-only birth is `BIRTH_TIME_UNKNOWN`. No gender. The place is optional: without one the nine bodies still have their lords and the cusps are unavailable (SPEC §12.17).
  kp: { time: 'time', gender: false, place: 'optional' },
};

/**
 * Feng Shui is applicable when the Kua block (a birth and a gender) or the Flying Stars block (a facing, and a period typed or a
 * birth to read it from) can be computed; the annual block needs a target and never decides. Otherwise the typed state is the code
 * of the entity's own missing input: for a `property` its facing (`FACING_REQUIRED`) or its period (`PERIOD_REQUIRED`), for any
 * other type its gender or its birth. Checks presence only: a date the calendar cannot read is the block's own `unavailable`.
 */
export function FENG_SHUI_CHECK(
  input: Pick<ProviderInput, 'birth' | 'gender' | 'entity_type' | 'property'>,
  opts: Pick<ProviderOptions, 'gender_other_as'> = {},
): ChartCheck {
  const { birth, gender, property } = input;
  const facing = property?.facing_degrees;
  const kuaOk = !!birth && !!gender && (gender !== 'other' || !!opts.gender_other_as);
  const flyingOk = typeof facing === 'number' && (typeof property?.period === 'number' || !!birth);
  if (kuaOk || flyingOk) return { ok: true };
  const no = (code: ChartErrorCode, message: string): ChartCheck => ({ ok: false, code, message });
  if (input.entity_type === 'property')
    return typeof facing !== 'number'
      ? no('FACING_REQUIRED', 'This chart needs the facing of the property.')
      : no(
          'PERIOD_REQUIRED',
          'This chart needs the period: type it, or the date the property began.',
        );
  if (!gender) return no('GENDER_REQUIRED', 'This chart needs the entity gender.');
  if (gender === 'other' && !opts.gender_other_as)
    return no(
      'GENDER_UNSUPPORTED',
      'The Kua number needs male or female; set gender_other_as to compute this chart.',
    );
  return no('BIRTH_REQUIRED', 'This chart needs the entity birth data.');
}

/**
 * Numerology is applicable when some part can be computed: a birth (any `time_known`) for the date parts, or a Latin spelling that
 * holds at least one letter and no character with no base letter for the name parts. Otherwise the typed state is `BIRTH_REQUIRED`
 * for an entity with neither a birth nor a spelling and `SPELLING_UNSUPPORTED` for one with no birth whose spelling cannot be read.
 * Checks presence only: a date out of range is the provider's `DATE_OUT_OF_RANGE`.
 */
export function NUMEROLOGY_CHECK(input: Pick<ProviderInput, 'birth' | 'spelling'>): ChartCheck {
  if (input.birth) return { ok: true };
  const latin = input.spelling?.latin;
  if (typeof latin !== 'string' || latin.trim() === '')
    return {
      ok: false,
      code: 'BIRTH_REQUIRED',
      message: 'This chart needs the entity birth data or a spelling typed on the entry.',
    };
  const f = foldLatin(latin);
  if (f.ok && f.letters.length > 0) return { ok: true };
  return {
    ok: false,
    code: 'SPELLING_UNSUPPORTED',
    message: f.ok
      ? 'The spelling holds no letter that has a value.'
      : 'The spelling holds a letter that has no value in the table.',
  };
}

/** Gematria is applicable when the entity has a spelling in Hebrew letters (points and marks do not count); no birth, gender or place is read (SPEC §12.16). */
export function GEMATRIA_CHECK(input: Pick<ProviderInput, 'spelling'>): ChartCheck {
  const hebrew = input.spelling?.hebrew;
  if (typeof hebrew === 'string' && hasHebrewLetter(hebrew)) return { ok: true };
  return {
    ok: false,
    code: 'SPELLING_REQUIRED',
    message: 'This chart needs a spelling in Hebrew letters typed on the entry.',
  };
}

/** Whether chart `id` can be computed from this entity, without throwing (for the UI). */
export function chartApplicability(
  id: ChartProviderId,
  input: Pick<ProviderInput, 'birth' | 'gender' | 'entity_type' | 'property' | 'spelling'>,
  opts: ProviderOptions = {},
): ChartCheck {
  if (id === 'feng-shui') return FENG_SHUI_CHECK(input, opts);
  if (id === 'numerology') return NUMEROLOGY_CHECK(input);
  if (id === 'gematria') return GEMATRIA_CHECK(input);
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
