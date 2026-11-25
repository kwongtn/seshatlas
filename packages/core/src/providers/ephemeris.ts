// Ephemeris backends for the western chart (ADR-0051). Core stays browser-safe and keeps `astronomy-engine` as the
// default backend; a Node-only backend (Swiss Ephemeris, `apps/server/src/ephemeris`) is registered at server boot.
// A backend answers three questions for a Julian day (UT): where is a body (ecliptic longitude, latitude, speed),
// what is the ayanamsa, and where are the house cusps. It never interprets (P2) and never guesses: what it cannot
// do is a typed `ok: false`, which the payload shows.
import { astronomyEngineBackend } from './ephemeris-astronomy.js';

export const HOUSE_SYSTEMS = [
  'placidus',
  'koch',
  'whole-sign',
  'equal',
  'porphyry',
  'regiomontanus',
  'campanus',
  'topocentric',
] as const;
export type HouseSystem = (typeof HOUSE_SYSTEMS)[number];

/** Sidereal zodiacs (ayanamsa = tropical minus sidereal longitude). Swiss Ephemeris constants in ADR-0051. */
export const AYANAMSAS = [
  'lahiri',
  'fagan-bradley',
  'raman',
  'krishnamurti',
  'j2000',
  'true-citra',
] as const;
export type Ayanamsa = (typeof AYANAMSAS)[number];

/** What a backend computes. Nodes and Lilith come in two kinds each; the chart picks one (`node`, `lilith` options). */
export const BACKEND_BODIES = [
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
  'mean_node',
  'true_node',
  'mean_lilith',
  'true_lilith',
  'chiron',
  'ceres',
  'pallas',
  'juno',
  'vesta',
] as const;
export type BackendBody = (typeof BACKEND_BODIES)[number];

/** Why a body or the houses are not there. `needs_data_files`: no `seas_*.se1`-style file is installed; `out_of_range`: the date is outside the years the files cover (ADR-0051, ADR-0057). */
export type UnavailableReason = 'unsupported' | 'needs_data_files' | 'out_of_range' | 'error';

export type BodyResult =
  | {
      ok: true;
      /** Ecliptic longitude of date (sidereal when an ayanamsa was asked for), degrees [0, 360). */
      lon: number;
      lat: number;
      /** Degrees per day; negative = retrograde. */
      speed: number;
      /** The data the answer came from, e.g. `moseph`, `swieph`. */
      mode: string;
    }
  | { ok: false; reason: UnavailableReason };

/** A fixed star at a Julian day: ecliptic longitude and latitude of date (sidereal when an ayanamsa was asked for), and the V magnitude from the star file. */
export type StarResult =
  | { ok: true; lon: number; lat: number; mag: number; mode: string }
  | { ok: false; reason: UnavailableReason };

export type HousesResult =
  | {
      ok: true;
      /** The system actually used: Placidus and Koch become Porphyry inside the polar circle. */
      used: HouseSystem;
      /** Twelve cusps, house 1 first, degrees [0, 360). */
      cusps: readonly number[];
      asc: number;
      mc: number;
      vertex: number;
      mode: string;
    }
  | { ok: false; reason: UnavailableReason };

export interface EphemerisBackend {
  /** `astronomy-engine`, `swisseph`, or the id of a swapped-in backend. */
  readonly id: string;
  /** The library's version. Part of every cache key and recorded in every payload. */
  readonly version: string;
  /** The configured data, e.g. `moshier` (no files), `swieph` (files found). Part of every cache key. */
  readonly data: string;
  /** Names of the data files that can answer (sorted), e.g. `sepl_18.se1`; part of the cache key and the payload so a chart can be reproduced. */
  readonly files?: readonly string[];
  /** Set when the backend you asked for could not load and this one stands in. Shown in the payload. */
  readonly degraded?: { readonly reason: string; readonly detail?: string };
  body(q: { body: BackendBody; jd: number; ayanamsa: Ayanamsa | null }): BodyResult;
  houses(q: {
    jd: number;
    lat: number;
    lon: number;
    system: HouseSystem;
    ayanamsa: Ayanamsa | null;
  }): HousesResult;
  /** Degrees, or null when this backend has no sidereal zodiac. */
  ayanamsa(jd: number, ayanamsa: Ayanamsa): number | null;
  /**
   * Optional (MM.4b fixed stars, SPEC 12.4): a fixed star by its library name string (`Name,nomenclature`). A backend with no
   * star function leaves it out. The Swiss backend answers `needs_data_files` for every star while `sefstars.txt` is not
   * installed (a star the C library holds built-in would otherwise answer without the file).
   */
  star?(q: { star: string; jd: number; ayanamsa: Ayanamsa | null }): StarResult;
}

let current: EphemerisBackend | null = null;

/** The server calls this once at boot with the Swiss backend. `null` goes back to astronomy-engine. */
export function setEphemerisBackend(backend: EphemerisBackend | null): void {
  current = backend;
}

/** Registered backend, else astronomy-engine (no houses, nodes, asteroids or sidereal zodiac). */
export function getEphemerisBackend(): EphemerisBackend {
  return current ?? astronomyEngineBackend;
}

/**
 * astronomy-engine standing in for a backend that failed to load: the same numbers as the default, but the payload
 * says why houses and the rest are missing. Call `setEphemerisBackend(degradedBackend(...))`.
 */
export function degradedBackend(reason: string, detail?: string): EphemerisBackend {
  return { ...astronomyEngineBackend, degraded: detail ? { reason, detail } : { reason } };
}

export { julianDay, msOfJulianDay } from './ephemeris-astronomy.js';
