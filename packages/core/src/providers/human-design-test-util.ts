// Test helper (not exported by the package): the Brussels 1992 vector as a scripted ephemeris backend, shared by the
// Human Design tests. Longitudes are `computed, not a published value` (the Swiss backend, six decimals).
import type { EntityBirth } from '../domain/entity.js';
import { type BodyResult, type EphemerisBackend, msOfJulianDay } from './ephemeris.js';
import type { ProviderInput } from './types.js';
import { norm360 } from './western-kernel.js';

export const DAY = 86_400_000;
export const BIRTH_MS = Date.UTC(1992, 11, 8, 23, 35); // 1992-12-09 00:35 in Europe/Brussels (UTC+1)
export const DESIGN_MS = Date.UTC(1992, 8, 11, 15, 51, 17, 44);
export const SLOPE = 88 / ((BIRTH_MS - DESIGN_MS) / DAY);
/** Longitudes (degrees, six decimals) of the Brussels vector on the Swiss backend, `computed, not a published value`. */
export const P: Record<string, number> = {
  sun: 257.151206,
  moon: 64.466489,
  true_node: 261.499786,
  // the mean nodes are scripted, not computed: a visibly different node for the `mean` option
  mean_node: 261.644196,
  mercury: 236.402843,
  venus: 300.281725,
  mars: 116.927908,
  jupiter: 190.882083,
  saturn: 314.171439,
  uranus: 286.357255,
  neptune: 287.525836,
  pluto: 233.81259,
};
export const D: Record<string, number> = {
  sun: 169.151206,
  moon: 344.366622,
  true_node: 266.948491,
  mean_node: 267.1,
  mercury: 165.972172,
  venus: 193.48373,
  mars: 89.660917,
  jupiter: 173.78294,
  saturn: 312.768692,
  uranus: 284.097789,
  neptune: 286.25101,
  pluto: 230.658368,
};
/** A stand-in for Swiss: a Sun linear in time that stands at D.sun at exactly DESIGN_MS, and the table's other bodies near each instant. */
export function brussels(over: Partial<EphemerisBackend> = {}): EphemerisBackend {
  return {
    id: 'scripted',
    version: '1',
    data: 'scripted',
    body({ body, jd }): BodyResult {
      const ms = msOfJulianDay(jd);
      if (body === 'sun')
        return {
          ok: true,
          lon: norm360((P.sun ?? 0) + (SLOPE * (ms - BIRTH_MS)) / DAY),
          lat: 0,
          speed: SLOPE,
          mode: 'scripted',
        };
      const t =
        Math.abs(ms - BIRTH_MS) < DAY / 2 ? P : Math.abs(ms - DESIGN_MS) < DAY / 2 ? D : null;
      const lon = t?.[body];
      return lon === undefined
        ? { ok: false, reason: 'unsupported' }
        : { ok: true, lon, lat: 0, speed: 1, mode: 'scripted' };
    },
    houses: () => ({ ok: false, reason: 'unsupported' }),
    ayanamsa: () => null,
    ...over,
  };
}
export const birthOf = (datetime: string, over: Partial<EntityBirth> = {}): EntityBirth => ({
  datetime,
  tz: 'Europe/Brussels',
  time_known: 'exact',
  ...over,
});
export const inputOf = (b: EntityBirth | null): ProviderInput => ({
  occurred_at: '2026-11-26T09:00:00Z',
  tz: 'UTC',
  birth: b,
});
export const brusselsInput = () => inputOf(birthOf('1992-12-09T00:35:00+01:00'));
