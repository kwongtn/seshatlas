// Swiss Ephemeris data folders (ADR-0051, ADR-0054, ADR-0057): the set that ships with the server (`ephemeris-data/`, hash-pinned)
// and the owner's optional `<data dir>/ephemeris/`, which is searched first. Files there are only ever read by the Swiss
// library as binary data (never executed, never parsed by us). Before a folder is handed to the library, every file with a
// Swiss data name is checked: a regular file (no link, device or directory), not empty, not above a size cap. One bad file
// and that folder is not used at all (the other one still is), and the status says so. The fixed-star file `sefstars.txt`
// (MM.4b) is a text file the library parses; it passes the same checks with a smaller cap.
import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EphemerisDataFile, EphemerisYears } from '@seshatlas/core';

/** `sepl_18.se1` (planets), `semo_18.se1` (Moon), `seas_18.se1` (asteroids); `seplm06.se1` and so on for BC spans; `seas_102.se1`. */
export const SWISS_DATA_NAME = /^se(pl|mo|as)([_m])(\d{2,3})\.se1$/;
/** The fixed-star database (text, not `.se1`); `swe_fixstar2` finds it in the same folders. */
export const SWISS_STAR_FILE = 'sefstars.txt';
/** Every name the checks apply to: the `.se1` files and the star file. */
export const isSwissDataName = (name: string) =>
  SWISS_DATA_NAME.test(name) || name === SWISS_STAR_FILE;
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
/** The real star file is 137 KB (1,360 records); 1 MiB stops a planted huge one before the C parser reads it. */
export const MAX_STAR_FILE_BYTES = 1024 * 1024;
const MAX_ENTRIES = 200;

/**
 * Whether the library can read this star file without crashing it. `swe_fixstar2` parses the text with fixed 256-byte buffers
 * and no checks: tried with 2.10.03 on 2026-11-26, a line that is neither empty nor a `#` comment and has no comma (a
 * whitespace-only line too), and a line of more than about 255 bytes, end the whole server process with SIGSEGV; a NUL
 * hides the comma from the library but not from a JavaScript check. So the shape accepted is the real file's, and a little
 * wider: lines of at most 200 printable ASCII characters (a tab too) that are empty, start with `#` or hold a comma.
 */
export function starFileShapeOk(bytes: Uint8Array): boolean {
  return Buffer.from(bytes)
    .toString('latin1')
    .split('\n')
    .every((raw) => {
      const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
      return (
        line.length <= 200 &&
        /^[\t\x20-\x7e]*$/.test(line) &&
        (line === '' || line.startsWith('#') || line.includes(','))
      );
    });
}

/** The star file at `path` is small enough and has the accepted shape (`starFileShapeOk`). Never throws. */
export function starFileSafe(path: string): boolean {
  try {
    return statSync(path).size <= MAX_STAR_FILE_BYTES && starFileShapeOk(readFileSync(path));
  } catch {
    return false;
  }
}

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
    if (!isSwissDataName(name)) {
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
    const reason: EphemerisDataFile['reason'] = !regular
      ? 'not_a_regular_file'
      : size === 0
        ? 'empty'
        : size > (name === SWISS_STAR_FILE ? MAX_STAR_FILE_BYTES : MAX_DATA_FILE_BYTES)
          ? 'too_large'
          : name === SWISS_STAR_FILE && !starFileSafe(join(dir, name))
            ? 'unreadable'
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
