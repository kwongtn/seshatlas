// Test helper (not exported): a scripted ephemeris backend and small packs for the extra Western blocks (MM.4b). The positions are
// whatever a test writes, so a pattern, a lot or a declination can be built exactly; nothing here is a published value.
import type { EntityBirth } from '../domain/entity.js';
import type { BackendBody, EphemerisBackend, HouseSystem, UnavailableReason } from './ephemeris.js';
import type { ProviderInput } from './types.js';

const norm = (x: number) => ((x % 360) + 360) % 360;

export type Script = {
  /** Tropical ecliptic longitude by backend body. A body without one answers `unsupported`. */
  lon: Partial<Record<BackendBody, number>>;
  lat?: Partial<Record<BackendBody, number>>;
  /** Backend bodies that answer with this reason instead. */
  missing?: Partial<Record<BackendBody, UnavailableReason>>;
  /** Tropical Ascendant (default 100). Houses: equal from the Ascendant, or the signs of the Whole Sign system. */
  asc?: number;
  /** Degrees subtracted for a sidereal zodiac (Lahiri only). */
  ayanamsa?: number;
  /** Porphyry stands in for Placidus and Koch (polar latitude). */
  polar?: boolean;
  /** No houses at all (a backend that cannot). */
  noHouses?: boolean;
};

export function scripted(s: Script): EphemerisBackend {
  const offset = s.ayanamsa ?? 24;
  const asc = s.asc ?? 100;
  return {
    id: 'scripted',
    version: '1',
    data: 'moshier',
    body(q) {
      const gap = s.missing?.[q.body];
      if (gap) return { ok: false, reason: gap };
      const lon = s.lon[q.body];
      if (lon === undefined) return { ok: false, reason: 'unsupported' };
      return {
        ok: true,
        lon: norm(lon - (q.ayanamsa ? offset : 0)),
        lat: s.lat?.[q.body] ?? 0,
        speed: 1,
        mode: 'moseph',
      };
    },
    houses(q) {
      if (s.noHouses) return { ok: false, reason: 'unsupported' };
      const a = norm(asc - (q.ayanamsa ? offset : 0));
      const first = q.system === 'whole-sign' ? Math.floor(a / 30) * 30 : a;
      return {
        ok: true,
        used:
          s.polar && (q.system === 'placidus' || q.system === 'koch')
            ? ('porphyry' as HouseSystem)
            : q.system,
        cusps: Array.from({ length: 12 }, (_, i) => norm(first + 30 * i)),
        asc: a,
        mc: norm(a + 270),
        vertex: 50,
        mode: 'moseph',
      };
    },
    ayanamsa: (_jd, a) => (a === 'lahiri' ? offset : null),
  };
}

const PLANETS = [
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
const ANGLES = ['asc', 'mc', 'dsc', 'ic', 'vertex'];

/** A `chart_data` with a bodies.yaml of just these ids (all shown), so a chart holds exactly the bodies a test places. */
export function bodiesPack(ids: readonly string[]): Record<string, unknown> {
  return {
    './bodies.yaml': {
      bodies: ids.map((id) => ({
        id,
        group: ANGLES.includes(id)
          ? 'angle'
          : (PLANETS as readonly string[]).includes(id)
            ? 'planet'
            : 'point',
        default: true,
        names: { en: id },
      })),
    },
  };
}

/** The first n planets of the chart, placed at these longitudes (a test of patterns). */
export function planetsAt(lons: readonly number[]): { script: Script; ids: string[] } {
  const ids = PLANETS.slice(0, lons.length);
  return { script: { lon: Object.fromEntries(ids.map((id, i) => [id, lons[i]])) }, ids };
}

export const born = (lat?: number): EntityBirth => ({
  datetime: '2000-01-01T12:00:00Z',
  tz: 'UTC',
  time_known: 'exact',
  ...(lat === undefined ? {} : { location: { lat, lon: 0 } }),
});
export const chartInput = (b: EntityBirth | null = born(51.5)): ProviderInput => ({
  occurred_at: '2026-11-05T09:00:00Z',
  tz: 'UTC',
  birth: b,
});
