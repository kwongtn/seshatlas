// `GET /api/ephemeris` (ADR-0054): which ephemeris backend runs and what it can do. Facts about this server, no paths.
import {
  type EphemerisDataFile,
  type EphemerisStatus,
  type EphemerisYears,
  getEphemerisBackend,
} from '@seshatlas/core';
import type { Handlers } from '../http/handlers.js';
import type { ScanResult } from './files.js';

let boot: ScanResult = { files: [], rejected: false };
let bootStar: EphemerisDataFile | null = null;

/** Sorted spans with touching or overlapping ones joined (1800-2399 and 2400-2999 become 1800-2999). */
const merge = (spans: EphemerisYears[]): EphemerisYears[] =>
  spans
    .sort((a, b) => a.from - b.from)
    .reduce<EphemerisYears[]>((out, s) => {
      const last = out.at(-1);
      if (last && s.from <= last.to + 1) last.to = Math.max(last.to, s.to);
      else out.push({ ...s });
      return out;
    }, []);

/** Called by `initEphemeris` with the bundled folder and the owner's folder as they were at boot, and the star file in use (null = none). */
export const setBootScan = (scan: ScanResult, star: EphemerisDataFile | null = null) => {
  boot = scan;
  bootStar = star;
};

/**
 * `EphemerisStatus` plus `star_file` (MM.4b): the fixed-star file the backend reads (same shape as a `data_files` entry; the
 * owner's copy when there is one), or null when there is none; absent when Swiss is not running. Appended after the existing
 * fields, which are unchanged. The zod view in core does not hold it yet, so a client that parses with it drops it.
 */
export type EphemerisStatusView = EphemerisStatus & { star_file?: EphemerisDataFile | null };

export function ephemerisStatus(): EphemerisStatusView {
  const b = getEphemerisBackend();
  const swiss = b.id === 'swisseph';
  const reason = b.degraded?.reason ?? (boot.rejected ? 'ephemeris_files_rejected' : undefined);
  // Files are "used" only when Swiss runs on the folders; otherwise they are listed, unused.
  const files: EphemerisDataFile[] = boot.files.map((f) =>
    f.status === 'used' && !swiss ? { ...f, status: 'ignored', reason: 'swiss_not_loaded' } : f,
  );
  // A span is covered by the planets when the planet file and the Moon file for it are both there.
  const spans = (kind: string) =>
    files.filter((f) => f.status === 'used' && f.years && f.name.startsWith(`se${kind}`));
  const key = (f: EphemerisDataFile) => f.years?.from;
  const moon = new Set(spans('mo').map(key));
  const planetYears = merge(
    spans('pl')
      .filter((f) => moon.has(key(f)))
      .map((f) => ({ ...(f.years as EphemerisYears) })),
  );
  const asteroidYears = merge(spans('as').map((f) => ({ ...(f.years as EphemerisYears) })));
  return {
    backend: swiss ? 'swiss' : 'astronomy-engine',
    swiss_version: swiss ? b.version : null,
    mode: swiss ? (b.data.startsWith('swieph') ? 'files' : 'moshier') : null,
    houses_available: swiss,
    asteroids_available: swiss && b.data.includes('+seas'),
    planet_years: swiss ? planetYears : [],
    asteroid_years: swiss ? asteroidYears : [],
    ...(reason ? { reason } : {}),
    data_files: files,
    ...(swiss ? { star_file: bootStar } : {}),
  };
}

export const ephemerisHandlers = {
  'GET /api/ephemeris': () => ephemerisStatus(),
} satisfies Partial<Handlers>;
