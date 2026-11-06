// The optional Swiss Ephemeris data folder `<data dir>/ephemeris/` (ADR-0051, ADR-0054). Files there are only ever read by
// the Swiss library as binary data (never executed, never parsed by us). Before the folder is handed to the library,
// every file with a Swiss data name is checked: a regular file (no link, device or directory), not empty, not above a
// size cap. One bad file and the folder is not used at all (the built-in Moshier theory runs), and the status says so.
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { EphemerisDataFile } from '@seshatlas/core';

/** `sepl_18.se1` (planets), `semo_18.se1` (Moon), `seas_18.se1` (asteroids); `seplm06.se1` and so on for BC spans. */
export const SWISS_DATA_NAME = /^se(pl|mo|as)[_m]\d{2}\.se1$/;
/** The real files are 0.2 to 1.5 MB; 16 MB leaves room for any span and stops a planted huge file. */
export const MAX_DATA_FILE_BYTES = 16 * 1024 * 1024;
const MAX_ENTRIES = 200;

export interface ScanResult {
  files: EphemerisDataFile[];
  /** A file with a Swiss data name failed a check: the folder must not be used. */
  rejected: boolean;
}

const printable = (name: string) => (/^[\w.-]{1,64}$/.test(name) ? name : '?');

/** Looks at the folder once (at boot). A missing or unreadable folder is simply empty. */
export function scanEphemerisDir(dir: string): ScanResult {
  let names: string[];
  try {
    names = readdirSync(dir).sort().slice(0, MAX_ENTRIES);
  } catch {
    return { files: [], rejected: false };
  }
  const files: EphemerisDataFile[] = [];
  let rejected = false;
  for (const name of names) {
    let size = 0;
    let regular = false;
    try {
      const st = lstatSync(join(dir, name)); // lstat: a symbolic link is not a regular file
      size = st.size;
      regular = st.isFile();
    } catch {
      /* vanished: skipped as not regular */
    }
    if (!SWISS_DATA_NAME.test(name)) {
      files.push({ name: printable(name), size_bytes: size, status: 'ignored', reason: null });
      continue;
    }
    const reason = !regular
      ? 'not_a_regular_file'
      : size === 0
        ? 'empty'
        : size > MAX_DATA_FILE_BYTES
          ? 'too_large'
          : null;
    if (reason) rejected = true;
    files.push({
      name,
      size_bytes: size,
      status: reason ? 'rejected' : 'used',
      reason,
    });
  }
  return { files, rejected };
}
