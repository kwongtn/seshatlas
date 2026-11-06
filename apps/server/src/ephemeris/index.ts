// Boot-time registration of the ephemeris backend (ADR-0051). Swiss Ephemeris when it loads; otherwise astronomy-engine
// with a typed, visible reason (never a silent switch: payloads and cache keys carry the backend and its version).
import { join } from 'node:path';
import { degradedBackend, setEphemerisBackend } from '@seshatlas/core';
import type { Logger } from '../log.js';
import { scanEphemerisDir } from './files.js';
import { setBootScan } from './status.js';
import { createSwissBackend } from './swiss.js';

export { createSwissBackend } from './swiss.js';

/** Without paths: the detail goes into every western payload, which can leave the system in an export. */
const noPaths = (m: string) =>
  m.replace(/(?:[A-Za-z]:)?[\\/][\w@.\-\\/]{3,}/g, '<path>').slice(0, 300);

/**
 * Registers the backend in core. Call once at boot, before charts are computed. Never throws. The data folder
 * `<dataDir>/ephemeris` is scanned first (`files.ts`): one bad Swiss data file and the folder is not used at all.
 * `load` is for tests (a module that fails to load).
 */
export async function initEphemeris(opts: {
  dataDir: string;
  log?: Logger;
  load?: typeof createSwissBackend;
}) {
  const dir = join(opts.dataDir, 'ephemeris');
  const scan = scanEphemerisDir(dir);
  setBootScan(scan);
  if (scan.rejected)
    opts.log?.warn({}, 'ephemeris data files rejected; the built-in theory is used');
  try {
    const backend = await (opts.load ?? createSwissBackend)(
      scan.rejected ? {} : { ephemerisDir: dir },
    );
    setEphemerisBackend(backend);
    opts.log?.info(
      { backend: backend.id, version: backend.version, data: backend.data },
      'ephemeris ready',
    );
    return backend;
  } catch (e) {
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
