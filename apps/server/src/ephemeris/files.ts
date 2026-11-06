// Swiss Ephemeris data folders (ADR-0051, ADR-0054, ADR-0057): the set that ships with the server (`ephemeris-data/`, hash-pinned)
// and the owner's optional `<data dir>/ephemeris/`, which is searched first. Files there are only ever read by the Swiss
// library as binary data (never executed, never parsed by us). Before a folder is handed to the library, every file with a
// Swiss data name is checked: a regular file (no link, device or directory), not empty, not above a size cap. One bad file
// and that folder is not used at all (the other one still is), and the status says so.
import { existsSync, lstatSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EphemerisDataFile, EphemerisYears } from '@seshatlas/core';

/** `sepl_18.se1` (planets), `semo_18.se1` (Moon), `seas_18.se1` (asteroids); `seplm06.se1` and so on for BC spans; `seas_102.se1`. */
export const SWISS_DATA_NAME = /^se(pl|mo|as)([_m])(\d{2,3})\.se1$/;
/** The folder next to `src/` (tsx, tests) or next to the bundle (`dist/`, the image); the build script copies it by this name. */
export const BUNDLED_DIR_NAME = 'ephemeris-data';

/** Each file spans 600 years from `NN * 100`; `m` names count back from year 0 (`seplm06` = 600 BC to 1 BC, astronomical -600 to -1). */
export function fileYears(name: string): EphemerisYears | null {
  const m = SWISS_DATA_NAME.exec(name);
  if (!m) return null;
  const from = (m[2] === 'm' ? -1 : 1) * Number(m[3]) * 100;
  return { from, to: from + 599 };
}

/** The bundled folder, or null when it is missing (a broken install: the built-in mode runs). `here` is for tests. */
export function bundledEphemerisDir(here = dirname(fileURLToPath(import.meta.url))): string | null {
  return (
    [join(here, BUNDLED_DIR_NAME), join(here, '../..', BUNDLED_DIR_NAME)].find((p) =>
      existsSync(p),
    ) ?? null
  );
}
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
export function scanEphemerisDir(dir: string, source: EphemerisDataFile['source']): ScanResult {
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
      files.push({
        name: printable(name),
        size_bytes: size,
        source,
        years: null,
        status: 'ignored',
        reason: null,
      });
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
      source,
      years: fileYears(name),
      status: reason ? 'rejected' : 'used',
      reason,
    });
  }
  return { files, rejected };
}
