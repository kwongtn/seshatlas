// Swiss Ephemeris backend for the western chart (ADR-0051). Node only: `sweph` is a native addon with prebuilt binaries
// (macOS arm64, Linux x64/arm64, glibc), loaded with `await import('sweph')` so a platform without one degrades to
// astronomy-engine instead of failing to start. Swiss Ephemeris is used under its AGPL option (this project is AGPL-3.0).
// The built-in Moshier mode needs no data files (about 1 arcsecond for the planets). Optional files in the data folder
// `ephemeris/` (`sepl_18.se1`, `semo_18.se1` for higher precision 1800-2400, `seas_18.se1` for Chiron and the asteroids)
// are used when present. Nothing here interprets (P2).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type {
  Ayanamsa,
  BackendBody,
  BodyResult,
  EphemerisBackend,
  HouseSystem,
  HousesResult,
  UnavailableReason,
} from '@seshatlas/core';

type Sweph = typeof import('sweph');

/** Swiss house-system letters. Only Placidus and Koch fall back (to Porphyry) inside the polar circle. */
const HSYS: Readonly<Record<HouseSystem, string>> = {
  placidus: 'P',
  koch: 'K',
  'whole-sign': 'W',
  equal: 'E',
  porphyry: 'O',
  regiomontanus: 'R',
  campanus: 'C',
  topocentric: 'T',
};

/** Swiss sidereal modes (SE_SIDM_*): Lahiri is the traditional one (zero point 285 CE), not the ICRC variant. */
const SIDM: Readonly<
  Record<Ayanamsa, 'FAGAN_BRADLEY' | 'LAHIRI' | 'RAMAN' | 'KRISHNAMURTI' | 'J2000' | 'TRUE_CITRA'>
> = {
  lahiri: 'LAHIRI',
  'fagan-bradley': 'FAGAN_BRADLEY',
  raman: 'RAMAN',
  krishnamurti: 'KRISHNAMURTI',
  j2000: 'J2000',
  'true-citra': 'TRUE_CITRA',
};

const BODY_ID: Readonly<Record<BackendBody, string>> = {
  sun: 'SE_SUN',
  moon: 'SE_MOON',
  mercury: 'SE_MERCURY',
  venus: 'SE_VENUS',
  mars: 'SE_MARS',
  jupiter: 'SE_JUPITER',
  saturn: 'SE_SATURN',
  uranus: 'SE_URANUS',
  neptune: 'SE_NEPTUNE',
  pluto: 'SE_PLUTO',
  mean_node: 'SE_MEAN_NODE',
  true_node: 'SE_TRUE_NODE',
  mean_lilith: 'SE_MEAN_APOG',
  true_lilith: 'SE_OSCU_APOG',
  chiron: 'SE_CHIRON',
  ceres: 'SE_CERES',
  pallas: 'SE_PALLAS',
  juno: 'SE_JUNO',
  vesta: 'SE_VESTA',
};
const ASTEROIDS = new Set<BackendBody>(['chiron', 'ceres', 'pallas', 'juno', 'vesta']);

export interface SwissOptions {
  /** Folder with optional `*.se1` files (`<data dir>/ephemeris`). */
  ephemerisDir?: string;
}

const errorReason = (error: string): UnavailableReason =>
  /not found/i.test(error)
    ? 'needs_data_files'
    : /beyond|outside|out of range/i.test(error)
      ? 'out_of_range'
      : 'error';

/** Loads Swiss Ephemeris and proves it works (one Sun calculation). Throws when the native module cannot load. */
export async function createSwissBackend(options: SwissOptions = {}): Promise<EphemerisBackend> {
  const sw: Sweph = await import('sweph');
  const c = sw.constants;
  const dir = options.ephemerisDir;
  const has = (f: string) => (dir ? existsSync(join(dir, f)) : false);
  const planetFiles = has('sepl_18.se1') && has('semo_18.se1');
  const asteroidFile = has('seas_18.se1');
  if (dir && (planetFiles || asteroidFile)) sw.set_ephe_path(dir);
  const base = c.SEFLG_SPEED | (planetFiles ? c.SEFLG_SWIEPH : c.SEFLG_MOSEPH);
  const smoke = sw.calc_ut(2451545, c.SE_SUN, base);
  if (smoke.flag < 0 || !Number.isFinite(smoke.data[0]))
    throw new Error(`Swiss Ephemeris self-test failed: ${smoke.error}`);

  const sidereal = (a: Ayanamsa | null): number => {
    if (!a) return 0;
    sw.set_sid_mode(c[`SE_SIDM_${SIDM[a]}`], 0, 0); // global state in the library: set right before each use
    return c.SEFLG_SIDEREAL;
  };
  const modeOf = (flag: number) =>
    flag & c.SEFLG_MOSEPH ? 'moseph' : flag & c.SEFLG_SWIEPH ? 'swieph' : 'other';

  return {
    id: 'swisseph',
    version: sw.version(),
    data: `${planetFiles ? 'swieph' : 'moshier'}${asteroidFile ? '+seas' : ''}`,
    body({ body, jd, ayanamsa }): BodyResult {
      const asteroid = ASTEROIDS.has(body);
      if (asteroid && !asteroidFile) return { ok: false, reason: 'needs_data_files' };
      const r = sw.calc_ut(jd, c[BODY_ID[body] as 'SE_SUN'], base | sidereal(ayanamsa));
      if (r.flag < 0) return { ok: false, reason: errorReason(r.error) };
      const [lon, lat, , speed] = r.data;
      // A NaN or null from the library (a non-finite instant) is an error, never a position (M6.1 review N3).
      if (![lon, lat, speed].every(Number.isFinite)) return { ok: false, reason: 'error' };
      return {
        ok: true,
        lon: lon as number,
        lat: lat as number,
        speed: speed as number,
        mode: asteroid ? 'swieph' : modeOf(r.flag),
      };
    },
    houses({ jd, lat, lon, system, ayanamsa }): HousesResult {
      const r = sw.houses_ex2(jd, sidereal(ayanamsa), lat, lon, HSYS[system] as 'P');
      // Inside the polar circle Swiss answers Placidus/Koch with an error flag but fills in Porphyry houses.
      const fallback = r.flag < 0 && /Porphyry/i.test(r.error);
      if (r.flag < 0 && !fallback) return { ok: false, reason: 'error' };
      const [asc, mc, , vertex] = r.data.points;
      const cusps = r.data.houses.slice(0, 12);
      if (![asc, mc, vertex, ...cusps].every(Number.isFinite))
        return { ok: false, reason: 'error' };
      return {
        ok: true,
        used: fallback ? 'porphyry' : system,
        cusps,
        asc: asc as number,
        mc: mc as number,
        vertex: vertex as number,
        mode: planetFiles ? 'swieph' : 'moseph',
      };
    },
    ayanamsa(jd, a) {
      sidereal(a);
      const r = sw.get_ayanamsa_ex_ut(jd, base);
      return r.flag < 0 || !Number.isFinite(r.data) ? null : r.data;
    },
  };
}
