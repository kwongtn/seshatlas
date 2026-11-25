// The Swiss Ephemeris data files that ship with the server (ADR-0057; the star file: MM.4b): exactly the pinned set, byte for byte, and the
// build copies the folder into dist (an image without it runs without Chiron and the asteroids, silently).
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import {
  BUNDLED_DIR_NAME,
  bundledEphemerisDir,
  SWISS_STAR_FILE,
  scanEphemerisDir,
} from './files.js';

const dir = bundledEphemerisDir() as string;
const sums = (): Map<string, string> =>
  new Map(
    readFileSync(join(dir, 'SHA256SUMS'), 'utf8')
      .trim()
      .split('\n')
      .map((l) => {
        const [hash, name] = l.split(/\s+/);
        return [name as string, hash as string];
      }),
  );

it('the bundled folder holds the pinned files (three .se1 and the star file) and their hashes match SHA256SUMS', () => {
  expect(dir).toBeTruthy();
  const listed = sums();
  expect([...listed.keys()].sort()).toEqual([
    'seas_18.se1',
    'sefstars.txt',
    'semo_18.se1',
    'sepl_18.se1',
  ]);
  for (const [name, hash] of listed)
    expect(
      createHash('sha256')
        .update(readFileSync(join(dir, name)))
        .digest('hex'),
      name,
    ).toBe(hash);
  // Nothing else of Swiss shape sits in the folder unlisted, and the licence and provenance travel with the files.
  expect(
    readdirSync(dir)
      .filter((f) => f.endsWith('.se1') || f === SWISS_STAR_FILE)
      .sort(),
  ).toEqual([...listed.keys()].sort());
  expect(readdirSync(dir)).toEqual(expect.arrayContaining(['README', 'LICENSE-SWISSEPH']));
  const scan = scanEphemerisDir(dir, 'bundled');
  expect(scan.rejected).toBe(false);
  expect(scan.files.filter((f) => f.status === 'used')).toHaveLength(4);
});

it('the star file is the pinned one (136,618 bytes, sha256 from the upstream commit cae9ecd), kept byte for byte', () => {
  const bytes = readFileSync(join(dir, SWISS_STAR_FILE));
  expect(bytes.length).toBe(136_618);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(
    '18b0dcafbe5b7240773daba2c038a325f5b3fc4163f61e0a7f4e92abd4f517c6',
  );
  expect(sums().get(SWISS_STAR_FILE)).toBe(
    '18b0dcafbe5b7240773daba2c038a325f5b3fc4163f61e0a7f4e92abd4f517c6',
  );
  // CRLF and trailing blanks are part of the pinned bytes: git must be told not to touch them.
  expect(bytes.includes(0x0d)).toBe(true);
  expect(readFileSync(join(dir, '.gitattributes'), 'utf8')).toMatch(/^sefstars\.txt -text/m);
});

it('the build copies the folder into dist, and the server finds it there (a missing copy once crashed a release)', () => {
  const script = readFileSync(new URL('../../scripts/build.mjs', import.meta.url), 'utf8');
  expect(script).toContain(`'${BUNDLED_DIR_NAME}'`);
  expect(script).toMatch(/cp\(join\(root, 'ephemeris-data'\), join\(dist, 'ephemeris-data'\)/);
  // The bundle's `here` is dist/: the folder next to main.js is found, the source layout is not needed.
  const fakeDist = mkdtempSync(join(tmpdir(), 'seshatlas-dist-'));
  try {
    cpSync(dir, join(fakeDist, BUNDLED_DIR_NAME), { recursive: true });
    expect(bundledEphemerisDir(fakeDist)).toBe(join(fakeDist, BUNDLED_DIR_NAME));
  } finally {
    rmSync(fakeDist, { recursive: true, force: true });
  }
});
