// Moon facts for an instant (SPEC §12.3) via astronomy-engine (MIT). Geocentric, so no location is
// needed; every input goes in as an absolute instant, so the machine's time zone never matters.
import { Body, EclipticGeoMoon, Illumination, MoonPhase, SearchMoonPhase } from 'astronomy-engine';
import { epochMs, toOffsetTimestamp } from '../time.js';
import type { ProviderInput } from './types.js';

export const MOON_OCTANTS = [
  'new',
  'waxing_crescent',
  'first_quarter',
  'waxing_gibbous',
  'full',
  'waning_gibbous',
  'last_quarter',
  'waning_crescent',
] as const;
export type MoonOctant = (typeof MOON_OCTANTS)[number];

export const ZODIAC_SIGNS = [
  'aries',
  'taurus',
  'gemini',
  'cancer',
  'leo',
  'virgo',
  'libra',
  'scorpio',
  'sagittarius',
  'capricorn',
  'aquarius',
  'pisces',
] as const;
export type ZodiacSign = (typeof ZODIAC_SIGNS)[number];

export type MoonPayload = {
  /** Moon minus Sun geocentric ecliptic longitude, degrees [0, 360): 0 new, 90 first quarter, 180 full. */
  phase_angle: number;
  /** Illuminated fraction of the disc, 0–1. */
  illumination: number;
  phase: MoonOctant;
  /** At or before the instant. */
  previous_new: string;
  /** Strictly after the instant. */
  next_new: string;
  previous_full: string;
  next_full: string;
  /** Geocentric ecliptic longitude of date (tropical), degrees [0, 360). */
  moon_longitude: number;
  /** Tropical sign of `moon_longitude`. */
  moon_sign: ZodiacSign;
};

const round = (x: number, digits: number) => Math.round(x * 10 ** digits) / 10 ** digits;
/** Rounded so the payload is stable across JS engines (Math.sin is not required to be exact). */
export const degrees = (x: number) => round(x, 2) % 360;

/** Tropical sign of a longitude in degrees. */
export const zodiacSignOf = (longitude: number): ZodiacSign =>
  ZODIAC_SIGNS[Math.floor(longitude / 30) % 12] ?? 'aries';

/**
 * Eight 45° octants centred on the principal phases: `new` is [337.5, 22.5), `waxing_crescent`
 * [22.5, 67.5), … , `waning_crescent` [292.5, 337.5). Lower bounds are inclusive.
 */
export function moonOctant(phaseAngle: number): MoonOctant {
  const a = ((phaseAngle % 360) + 360) % 360;
  return MOON_OCTANTS[Math.floor(((a + 22.5) % 360) / 45)] ?? 'new';
}

/** Phase angle (rounded as in the payload) of an RFC 3339 instant. */
export function moonPhaseAngle(ts: string): number {
  return degrees(MoonPhase(new Date(epochMs(ts))));
}

/** The octant of an instant, consistent with the moon provider (for statistics). */
export function moonOctantAt(ts: string): MoonOctant {
  return moonOctant(moonPhaseAngle(ts));
}

/** Synodic month ≈ 29.53 days, so 40 days always holds one event each way. */
const WINDOW_DAYS = 40;

function eventAt(target: number, from: Date, days: number, tz: string): string {
  const t = SearchMoonPhase(target, from, days);
  if (!t) throw new RangeError(`No moon phase ${target}° within ${days} days`);
  return toOffsetTimestamp(Math.round(t.date.getTime() / 1000) * 1000, tz);
}

/** The moon provider's payload. Throws RangeError for a bad timestamp or zone. */
export function moonFacts(input: ProviderInput): MoonPayload {
  const ms = epochMs(input.occurred_at);
  const at = new Date(ms);
  // Searching forward from 1 ms later makes "next" strictly after the instant.
  const after = new Date(ms + 1);
  const longitude = degrees(EclipticGeoMoon(at).lon);
  const phase_angle = degrees(MoonPhase(at));
  return {
    phase_angle,
    illumination: round(Illumination(Body.Moon, at).phase_fraction, 4),
    phase: moonOctant(phase_angle),
    previous_new: eventAt(0, at, -WINDOW_DAYS, input.tz),
    next_new: eventAt(0, after, WINDOW_DAYS, input.tz),
    previous_full: eventAt(180, at, -WINDOW_DAYS, input.tz),
    next_full: eventAt(180, after, WINDOW_DAYS, input.tz),
    moon_longitude: longitude,
    moon_sign: zodiacSignOf(longitude),
  };
}
