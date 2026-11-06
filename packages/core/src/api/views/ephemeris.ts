// The ephemeris behind the western chart (ADR-0051, ADR-0054): which backend runs, whether houses are available and
// which optional data files were found at boot. Facts about this server; no paths, no personal data.
import { z } from 'zod';

export const EphemerisDataFile = z.object({
  /** File name only (`sepl_18.se1`). */
  name: z.string(),
  size_bytes: z.int().nonnegative(),
  /** `used`: read by the backend. `rejected`: a name that looks like Swiss data but failed a check (see `reason`); then no file is used. `ignored`: another name. */
  status: z.enum(['used', 'rejected', 'ignored']),
  reason: z.enum(['not_a_regular_file', 'too_large', 'empty', 'swiss_not_loaded']).nullable(),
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
  /** Chiron, Ceres, Pallas, Juno and Vesta (need `seas_18.se1`). */
  asteroids_available: z.boolean(),
  /** Why Swiss is not in use: `swisseph_load_failed` (native module did not load), `ephemeris_files_rejected`. Absent when fine. */
  reason: z.string().exactOptional(),
  /** What the folder `<data dir>/ephemeris/` held at boot, sorted by name. */
  data_files: z.array(EphemerisDataFile),
});
export type EphemerisStatus = z.infer<typeof EphemerisStatus>;
