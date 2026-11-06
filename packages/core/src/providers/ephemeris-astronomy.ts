// The default ephemeris backend: astronomy-engine (MIT), geocentric apparent tropical longitude of date for the Sun to
// Pluto. It has no house system, nodes, Lilith, asteroids or sidereal zodiac: those answer `unsupported`.
import {
  Body,
  GeoVector,
  RotateVector,
  Rotation_EQJ_ECT,
  SphereFromVector,
} from 'astronomy-engine';
import { LIB_VERSIONS } from './chart.js';
import type { BackendBody, EphemerisBackend } from './ephemeris.js';

const MS_PER_DAY = 86_400_000;
const JD_AT_UNIX_EPOCH = 2_440_587.5;
/** Julian day (UT) of an instant in epoch milliseconds. */
export const julianDay = (ms: number) => ms / MS_PER_DAY + JD_AT_UNIX_EPOCH;
export const msOfJulianDay = (jd: number) => Math.round((jd - JD_AT_UNIX_EPOCH) * MS_PER_DAY);

export const ENGINE_BODY = {
  sun: Body.Sun,
  moon: Body.Moon,
  mercury: Body.Mercury,
  venus: Body.Venus,
  mars: Body.Mars,
  jupiter: Body.Jupiter,
  saturn: Body.Saturn,
  uranus: Body.Uranus,
  neptune: Body.Neptune,
  pluto: Body.Pluto,
} as const;
type EngineName = keyof typeof ENGINE_BODY;

const HALF_DAY = 43_200_000;
const norm360 = (x: number) => ((x % 360) + 360) % 360;

/** Apparent tropical ecliptic longitude and latitude of date at `ms`. */
function lonLat(body: EngineName, ms: number) {
  const at = new Date(ms);
  const v = GeoVector(ENGINE_BODY[body], at, true);
  const s = SphereFromVector(RotateVector(Rotation_EQJ_ECT(at), v));
  return { lon: norm360(s.lon), lat: s.lat };
}

/** Unrounded apparent tropical longitude of date, [0, 360). */
export const engineLongitude = (body: EngineName, ms: number) => lonLat(body, ms).lon;

export const astronomyEngineBackend: EphemerisBackend = {
  id: 'astronomy-engine',
  version: LIB_VERSIONS['astronomy-engine'],
  data: 'astronomy-engine',
  body({ body, jd, ayanamsa }) {
    if (ayanamsa || !Object.hasOwn(ENGINE_BODY, body)) return { ok: false, reason: 'unsupported' };
    const ms = msOfJulianDay(jd);
    const here = lonLat(body as EngineName, ms);
    // Mean motion over a day (the longitude 12 h later minus 12 h earlier), wrap-safe: its sign is the retrograde flag.
    const d =
      engineLongitude(body as EngineName, ms + HALF_DAY) -
      engineLongitude(body as EngineName, ms - HALF_DAY);
    return {
      ok: true,
      lon: here.lon,
      lat: here.lat,
      speed: ((d + 540) % 360) - 180,
      mode: 'astronomy-engine',
    };
  },
  houses: () => ({ ok: false, reason: 'unsupported' }),
  ayanamsa: () => null,
};

export const SUPPORTED_BY_ENGINE: readonly BackendBody[] = Object.keys(
  ENGINE_BODY,
) as BackendBody[];
