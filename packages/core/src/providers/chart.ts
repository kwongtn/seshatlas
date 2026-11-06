// Shared plumbing of the chart providers `ziwei`, `bazi` and `western-astrology` (ADR-0046): typed
// "not computable" errors, birth/gender checks, and the library versions the cache keys carry.
import type { EntityBirth } from '../domain/entity.js';
import { epochMs } from '../time.js';
import type { ProviderInput, ProviderOptions } from './types.js';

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
  | 'EPHEMERIS_UNAVAILABLE';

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

/** Whether `ziwei`/`bazi` can be computed, without throwing (for the UI). */
export function chartApplicability(
  input: Pick<ProviderInput, 'birth' | 'gender'>,
  opts: ProviderOptions = {},
): ChartCheck {
  try {
    requireBirth(input);
    requireGender(input, opts);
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
