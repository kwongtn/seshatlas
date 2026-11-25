// Swiss Ephemeris backend for the western chart (ADR-0051). Node only: `sweph` is a native addon with prebuilt binaries
// (macOS arm64, Linux x64/arm64, glibc), loaded with `await import('sweph')` so a platform without one degrades to
// astronomy-engine instead of failing to start. Swiss Ephemeris is used under its AGPL option (this project is AGPL-3.0).
// The built-in Moshier mode needs no data files (about 1 arcsecond for the planets). The files that ship with the server
// (`sepl_18.se1`, `semo_18.se1` for higher precision 1800-2399, `seas_18.se1` for Chiron and the asteroids; ADR-0057) and any
// the owner adds in `<data dir>/ephemeris/` are searched in the order given, the first folder winning. The fixed-star
// database `sefstars.txt` (MM.4b) is found the same way. Nothing here interprets (P2).
import { readdirSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import type {
  Ayanamsa,
  BackendBody,
  BodyResult,
  EphemerisBackend,
  HouseSystem,
  HousesResult,
  UnavailableReason,
} from '@seshatlas/core';
import { SWISS_DATA_NAME, SWISS_STAR_FILE, starFileSafe } from './files.js';

type Sweph = typeof import('sweph');
/** `StarResult` of `packages/core/src/providers/ephemeris.ts` (the barrel does not export the name). */
type StarResult = ReturnType<NonNullable<EphemerisBackend['star']>>;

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

/** Swiss sidereal modes (SE_SIDM_*): `LAHIRI` is the standard mode (the Indian Astronomical Ephemeris form: 23°15'00".658 true ayanamsa at 1956-03-21 0:00 TDT); the 285 CE zero point belongs to the separate LAHIRI_VP285 mode and the ICRC value to LAHIRI_ICRC, neither of which is used. */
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
  /** Folders with `*.se1` files, searched in this order (the owner's `<data dir>/ephemeris` before the bundled set). None = Moshier only. */
  ephemerisDirs?: readonly string[];
}

/** A file the library wants for this date is not in any folder: with files loaded that means the date is outside their years. */
const errorReason = (error: string, haveFiles: boolean): UnavailableReason =>
  /not found/i.test(error)
    ? haveFiles
      ? 'out_of_range'
      : 'needs_data_files'
    : /beyond|outside|out of range/i.test(error)
      ? 'out_of_range'
      : 'error';

/**
 * A library star name `Name,nomenclature` (SPEC 12.8): it reaches a native buffer, so the shape is checked here too, not only
 * in the pack loader. The part after the comma is case-sensitive in the library and is passed as given.
 */
const STAR_NAME = /^[A-Za-z][A-Za-z0-9 ]{0,31},[A-Za-z0-9]{2,8}$/;

const names = (dir: string) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};

/** Loads Swiss Ephemeris and proves it works (one Sun calculation). Throws when the native module cannot load. */
export async function createSwissBackend(options: SwissOptions = {}): Promise<EphemerisBackend> {
  const sw: Sweph = await import('sweph');
  const c = sw.constants;
  // The library takes one string with the folders joined by ':' (';' on Windows); a folder with that character in it is left out.
  const dirs = (options.ephemerisDirs ?? []).filter((d) => !d.includes(delimiter));
  const listing = dirs.flatMap(names);
  const files = [...new Set(listing.filter((f) => SWISS_DATA_NAME.test(f)))].sort();
  // Not part of `files` (they are in every cache key and payload; the star file must not change a chart that has no star block).
  // The library reads the first folder that holds it; a file it would crash on (`starFileShapeOk`) is never handed over.
  const starDir = dirs.find((d) => names(d).includes(SWISS_STAR_FILE));
  const starFile = starDir
    ? starFileSafe(join(starDir, SWISS_STAR_FILE))
      ? 'ok'
      : 'damaged'
    : 'absent';
  const has = (kind: 'pl' | 'mo' | 'as') =>
    files.some((f) => SWISS_DATA_NAME.exec(f)?.[1] === kind);
  const planetFiles = has('pl') && has('mo');
  const asteroidFile = has('as');
  if (planetFiles || asteroidFile || starFile === 'ok') sw.set_ephe_path(dirs.join(delimiter));
  const base = c.SEFLG_SPEED | (planetFiles ? c.SEFLG_SWIEPH : c.SEFLG_MOSEPH);
  const smoke = sw.calc_ut(2451545, c.SE_SUN, base);
  if (smoke.flag < 0 || !Number.isFinite(smoke.data[0]))
    throw new Error(`Swiss Ephemeris self-test failed: ${smoke.error}`);
  // The library parses the star file at its first star call and keeps the table in memory. Doing that now, right after the
  // shape check above, means a later edit of the file cannot hand it a line that crashes it (tried: warm, it survives; cold, SIGSEGV).
  if (starFile === 'ok') sw.fixstar2_ut('Regulus,alLeo', 2451545, base);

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
    // Which files could answer, so a stored chart says what produced its numbers (the owner's folder may replace a bundled name).
    files,
    body({ body, jd, ayanamsa }): BodyResult {
      const asteroid = ASTEROIDS.has(body);
      if (asteroid && !asteroidFile) return { ok: false, reason: 'needs_data_files' };
      const r = sw.calc_ut(jd, c[BODY_ID[body] as 'SE_SUN'], base | sidereal(ayanamsa));
      if (r.flag < 0) return { ok: false, reason: errorReason(r.error, asteroidFile) };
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
    // Availability is the presence of the star file, never the library's answer: the C library holds a few stars built in
    // (Spica answers with no file) and words "no file" as "could not find star name", which `errorReason` would class as `error`.
    // Sidereal `fixstar2_ut` is untested here, so it is refused. The library's message (it carries paths) never leaves this function.
    star({ star, jd, ayanamsa }): StarResult {
      if (starFile === 'absent') return { ok: false, reason: 'needs_data_files' };
      if (ayanamsa) return { ok: false, reason: 'unsupported' };
      if (starFile === 'damaged') return { ok: false, reason: 'error' };
      if (!STAR_NAME.test(star)) return { ok: false, reason: 'error' };
      const r = sw.fixstar2_ut(star, jd, base);
      if (r.flag < 0) return { ok: false, reason: errorReason(r.error, planetFiles) };
      // The magnitude comes from the file (a built-in record has none, so a damaged file stays an `error`, not a position).
      const mag = sw.fixstar2_mag(star);
      const [lon, lat] = r.data;
      if (mag.flag < 0 || ![lon, lat, mag.data].every(Number.isFinite))
        return { ok: false, reason: 'error' };
      return {
        ok: true,
        lon: lon as number,
        lat: lat as number,
        mag: mag.data,
        // Outside the files' years the library says "using Moshier" in a warning and still returns the swieph flag.
        mode: /Moshier/i.test(r.error) ? 'moseph' : modeOf(r.flag),
      };
    },
    ayanamsa(jd, a) {
      sidereal(a);
      const r = sw.get_ayanamsa_ex_ut(jd, base);
      return r.flag < 0 || !Number.isFinite(r.data) ? null : r.data;
    },
  };
}
