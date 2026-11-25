// The ephemeris behind the western chart (ADR-0051, ADR-0054): which backend runs, whether houses are available and
// which optional data files were found at boot. Facts about this server; no paths, no personal data.
import { z } from 'zod';

/** Calendar years, both ends included (`sepl_18.se1` covers 1800 to 2399). */
export const EphemerisYears = z.object({ from: z.int(), to: z.int() });
export type EphemerisYears = z.infer<typeof EphemerisYears>;

export const EphemerisDataFile = z.object({
  /** File name only (`sepl_18.se1`). */
  name: z.string(),
  size_bytes: z.int().nonnegative(),
  /** `bundled`: ships with the server (ADR-0057). `data_folder`: the owner's `<data dir>/ephemeris/`, which is searched first. */
  source: z.enum(['bundled', 'data_folder']),
  /** The years the file covers, read from its Swiss name; null for another name. */
  years: EphemerisYears.nullable(),
  /** `used`: read by the backend. `rejected`: a name that looks like Swiss data but failed a check (see `reason`); then no file is used. `ignored`: another name, or a bundled file the owner's file of the same name replaces (`overridden`). */
  status: z.enum(['used', 'rejected', 'ignored']),
  reason: z
    .enum([
      'not_a_regular_file',
      'too_large',
      'empty',
      'swiss_not_loaded',
      'overridden',
      'unreadable',
    ])
    .nullable(),
});
export type EphemerisDataFile = z.infer<typeof EphemerisDataFile>;

/** `GET /api/ephemeris` (session). Read at boot: add files, then restart. */
export const EphemerisStatus = z.object({
  /** `swiss`: Swiss Ephemeris (houses, nodes, Lilith, asteroids, sidereal). `astronomy-engine`: planets only. */
  backend: z.enum(['swiss', 'astronomy-engine']),
  /** Swiss Ephemeris library version (`2.10.03`); null when it is not loaded. */
  swiss_version: z.string().nullable(),
  /** `moshier`: built-in theory, no files needed. `files`: the Swiss data files were found and are used. Null without Swiss. */
  mode: z.enum(['moshier', 'files']).nullable(),
  houses_available: z.boolean(),
  /** Chiron, Ceres, Pallas, Juno and Vesta (need a `seas_*.se1` file; the bundled one covers 1800 to 2399). */
  asteroids_available: z.boolean(),
  /** Years where the loaded planet and Moon files answer; elsewhere the built-in mode runs. Merged, sorted. Empty without files. */
  planet_years: z.array(EphemerisYears),
  /** Years where Chiron and the asteroids can be calculated. Empty without a `seas_*.se1` file. */
  asteroid_years: z.array(EphemerisYears),
  /** Why Swiss is not in use: `swisseph_load_failed` (native module did not load), `ephemeris_files_rejected`. Absent when fine. */
  reason: z.string().exactOptional(),
  /** The bundled set plus what `<data dir>/ephemeris/` held at boot (owner's files first, then by name). */
  data_files: z.array(EphemerisDataFile),
  /** The fixed-star file the Swiss backend reads (MM.4b): the owner's `sefstars.txt` or the bundled one; null when there is none; absent without Swiss. */
  star_file: EphemerisDataFile.nullable().exactOptional(),
});
export type EphemerisStatus = z.infer<typeof EphemerisStatus>;
