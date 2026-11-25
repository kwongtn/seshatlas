// Boot-time registration of the ephemeris backend (ADR-0051). Swiss Ephemeris when it loads; otherwise astronomy-engine
// with a typed, visible reason (never a silent switch: payloads and cache keys carry the backend and its version).
import { join } from 'node:path';
import { degradedBackend, type EphemerisDataFile, setEphemerisBackend } from '@seshatlas/core';
import type { Logger } from '../log.js';
import {
  bundledEphemerisDir,
  type ScanResult,
  SWISS_STAR_FILE,
  scanEphemerisDir,
} from './files.js';
import { setBootScan } from './status.js';
import { createSwissBackend } from './swiss.js';

export { createSwissBackend } from './swiss.js';

/** Without paths: the detail goes into every western payload, which can leave the system in an export. */
const noPaths = (m: string) =>
  m.replace(/(?:[A-Za-z]:)?[\\/][\w@.\-\\/]{3,}/g, '<path>').slice(0, 300);

/** A folder that failed is not used at all: its Swiss files are listed as `status`, with `reason` where there is one. */
const failed = (
  s: ScanResult,
  status: 'ignored' | 'rejected',
  reason: 'unreadable' | null,
): ScanResult => ({
  rejected: true,
  files: s.files.map((f) => (f.status === 'used' ? { ...f, status, reason } : f)),
});

/**
 * Registers the backend in core. Call once at boot, before charts are computed. Never throws. Two folders are scanned
 * first (`files.ts`) and handed to the library in this order: the owner's `<dataDir>/ephemeris` (its files win, and it
 * may add years or asteroids), then the set that ships with the server (ADR-0057). One bad Swiss data file, or files the
 * library cannot read, and that folder is not used at all; the other one still is. `load` and `bundledDir` (null = none)
 * are for tests.
 */
export async function initEphemeris(opts: {
  dataDir: string;
  log?: Logger;
  load?: typeof createSwissBackend;
  bundledDir?: string | null;
}) {
  const ownDir = join(opts.dataDir, 'ephemeris');
  const bundledDir = opts.bundledDir === undefined ? bundledEphemerisDir() : opts.bundledDir;
  let own = scanEphemerisDir(ownDir, 'data_folder');
  if (own.rejected) own = failed(own, 'ignored', null);
  let bundled: ScanResult = bundledDir
    ? scanEphemerisDir(bundledDir, 'bundled')
    : { files: [], rejected: false };
  if (bundled.rejected) bundled = failed(bundled, 'ignored', null);
  if (own.rejected || bundled.rejected)
    opts.log?.warn(
      { own: own.rejected, bundled: bundled.rejected },
      'ephemeris data files rejected; that folder is not used',
    );
  const publish = () => {
    const taken = new Set(own.files.filter((f) => f.status === 'used').map((f) => f.name));
    // The star file is reported on its own (`star_file`), not in `data_files`: that list keeps its shape. A rejected one is listed there.
    const listed = (f: EphemerisDataFile) => f.name !== SWISS_STAR_FILE || f.status === 'rejected';
    setBootScan(
      {
        rejected: own.rejected || bundled.rejected,
        files: [
          ...own.files.filter(listed),
          // Only Swiss data is listed from the bundled folder (not its README); a name the owner also has is theirs.
          ...bundled.files
            .filter((f) => (f.years || f.status === 'rejected') && listed(f))
            .map((f) =>
              taken.has(f.name) && f.status === 'used'
                ? { ...f, status: 'ignored' as const, reason: 'overridden' as const }
                : f,
            ),
        ],
      },
      // The owner's copy wins, like the `.se1` files.
      [...own.files, ...bundled.files].find(
        (f) => f.name === SWISS_STAR_FILE && f.status === 'used',
      ) ?? null,
    );
  };
  const load = opts.load ?? createSwissBackend;
  const dirs = () => [
    ...(own.rejected ? [] : [ownDir]),
    ...(bundledDir && !bundled.rejected ? [bundledDir] : []),
  ];
  try {
    let backend: Awaited<ReturnType<typeof createSwissBackend>>;
    try {
      backend = await load({ ephemerisDirs: dirs() });
    } catch (e) {
      // The library cannot read the owner's files (they pass the size and type checks but are not Swiss data): the
      // bundled set is the next best thing, and the status says so.
      // Only `.se1` files count: the library's self-test never reads the star file, so a star-only folder is not the cause.
      if (own.rejected || !own.files.some((f) => f.status === 'used' && f.years)) throw e;
      own = failed(own, 'rejected', 'unreadable');
      opts.log?.warn({}, 'ephemeris data files unreadable; the data folder is not used');
      backend = await load({ ephemerisDirs: dirs() });
    }
    publish();
    setEphemerisBackend(backend);
    opts.log?.info(
      {
        backend: backend.id,
        version: backend.version,
        data: backend.data,
        files: backend.files?.length ?? 0,
      },
      'ephemeris ready',
    );
    return backend;
  } catch (e) {
    publish();
    const detail = noPaths(e instanceof Error ? e.message : String(e));
    const backend = degradedBackend('swisseph_load_failed', detail);
    setEphemerisBackend(backend);
    opts.log?.warn(
      { backend: backend.id, reason: 'swisseph_load_failed', detail },
      'ephemeris degraded',
    );
    return backend;
  }
}
