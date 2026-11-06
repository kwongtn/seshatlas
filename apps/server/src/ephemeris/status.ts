// `GET /api/ephemeris` (ADR-0054): which ephemeris backend runs and what it can do. Facts about this server, no paths.
import { type EphemerisDataFile, type EphemerisStatus, getEphemerisBackend } from '@seshatlas/core';
import type { Handlers } from '../http/handlers.js';
import type { ScanResult } from './files.js';

let boot: ScanResult = { files: [], rejected: false };

/** Called by `initEphemeris` with what the data folder held at boot. */
export const setBootScan = (scan: ScanResult) => {
  boot = scan;
};

export function ephemerisStatus(): EphemerisStatus {
  const b = getEphemerisBackend();
  const swiss = b.id === 'swisseph';
  const reason = b.degraded?.reason ?? (boot.rejected ? 'ephemeris_files_rejected' : undefined);
  // Files are "used" only when Swiss runs on the folder; otherwise they are listed, unused.
  const files: EphemerisDataFile[] = boot.files.map((f) =>
    f.status === 'used' && (!swiss || boot.rejected)
      ? { ...f, status: 'ignored', reason: swiss ? null : 'swiss_not_loaded' }
      : f,
  );
  return {
    backend: swiss ? 'swiss' : 'astronomy-engine',
    swiss_version: swiss ? b.version : null,
    mode: swiss ? (b.data.startsWith('swieph') ? 'files' : 'moshier') : null,
    houses_available: swiss,
    asteroids_available: swiss && b.data.includes('+seas'),
    ...(reason ? { reason } : {}),
    data_files: files,
  };
}

export const ephemerisHandlers = {
  'GET /api/ephemeris': () => ephemerisStatus(),
} satisfies Partial<Handlers>;
