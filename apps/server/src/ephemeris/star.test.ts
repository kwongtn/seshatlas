// The fixed-star function of the Swiss backend (MM.4b): `sefstars.txt` is bundled by the ADR-0057 route, the owner's copy
// in `<data dir>/ephemeris/` wins, and availability is the presence of the FILE (the C library answers Spica without it).
// Real backend, real library, no mocks. The pinned numbers are the file's own catalogue values and the status evidence
// (docs/handoffs/mm-4b-status.md, section 5), never a published apparent position.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Ayanamsa, getEphemerisBackend, setEphemerisBackend } from '@seshatlas/core';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  bundledEphemerisDir,
  MAX_STAR_FILE_BYTES,
  SWISS_STAR_FILE,
  scanEphemerisDir,
  starFileSafe,
  starFileShapeOk,
} from './files.js';
import { initEphemeris } from './index.js';
import { ephemerisStatus } from './status.js';
import { createSwissBackend } from './swiss.js';

type Sweph = typeof import('sweph');
const bundled = bundledEphemerisDir() as string;
const J2000 = 2451545;
const SIX = [
  'Regulus,alLeo',
  'Algol,bePer',
  'Aldebaran,alTau',
  'Antares,alSco',
  'Sirius,alCMa',
  'Fomalhaut,alPsA',
];
const ALL = [...SIX, 'Spica,alVir']; // Spica: the star the C library answers with no file
const arcsec = (deg: number) => Math.abs(deg) * 3600;
const wrap = (a: number, b: number) => ((a - b + 540) % 360) - 180;

let sw: Sweph;
let root: string;
beforeAll(async () => {
  sw = await import('sweph');
  root = await mkdtemp(join(tmpdir(), 'seshatlas-star-'));
});
afterAll(async () => {
  setEphemerisBackend(null);
  await rm(root, { recursive: true, force: true });
});
afterEach(() => setEphemerisBackend(null));

/**
 * The library loads the whole star file at the first call and keeps it until `swe_close`, whichever path is set later (one
 * path and one backend per process in the server, so this only matters here). Every backend of these tests starts clean.
 */
const fresh = (options?: Parameters<typeof createSwissBackend>[0]) => {
  sw.close();
  return createSwissBackend(options);
};

/** A fresh folder (the library holds one global path, so each test builds its backend and uses it straight away). */
const folder = async (name: string) => {
  const dir = join(root, name);
  await mkdir(dir, { recursive: true });
  return dir;
};
const bundledStars = () => join(bundled, SWISS_STAR_FILE);
/** The file's own record for `Name,nomenclature`: ICRS right ascension and declination in degrees, and the V magnitude. */
const record = (key: string) => {
  const [name, nom] = key.split(',') as [string, string];
  const line = readFileSync(bundledStars(), 'latin1')
    .split(/\r?\n/)
    .find((l) => {
      const f = l.split(',').map((x) => x.trim());
      return !l.startsWith('#') && f[0] === name && f[1] === nom;
    });
  const f = (line as string).split(',').map((x) => x.trim()) as string[];
  expect(f[2]).toBe('ICRS');
  const n = (i: number) => Number(f[i]);
  const dec = (f[6] as string).startsWith('-') ? -1 : 1;
  return {
    ra: (n(3) + n(4) / 60 + n(5) / 3600) * 15,
    dec: dec * (Math.abs(n(6)) + n(7) / 60 + n(8) / 3600),
    mag: n(13),
  };
};

describe('the bundled star file and the Swiss backend', () => {
  it("six stars at JD 2451545.0: computed against the file's own catalogue values, not a published apparent position", async () => {
    const b = await fresh({ ephemerisDirs: [bundled] });
    expect(b.star).toBeTypeOf('function');
    // 84381.406" is the IAU 2006 mean obliquity at J2000: the file's ICRS right ascension and declination become the
    // J2000 ecliptic here, with the library's own coordinate function (not the star function under test).
    const eps = 84381.406 / 3600;
    for (const key of SIX) {
      const cat = record(key);
      const [lon0, lat0] = sw.cotrans([cat.ra, cat.dec, 1], eps);
      // The library called for J2000, with no aberration, deflection or nutation, reproduces the catalogue to 0.3" (Sirius
      // is the worst, about 0.24", its large parallax).
      const raw = sw.fixstar2_ut(
        key,
        J2000,
        sw.constants.SEFLG_SWIEPH |
          sw.constants.SEFLG_J2000 |
          sw.constants.SEFLG_NONUT |
          sw.constants.SEFLG_NOABERR |
          sw.constants.SEFLG_NOGDEFL,
      );
      expect(raw.flag, key).toBeGreaterThanOrEqual(0);
      expect(arcsec(wrap(raw.data[0] as number, lon0)), `${key} lon`).toBeLessThan(0.3);
      expect(arcsec((raw.data[1] as number) - lat0), `${key} lat`).toBeLessThan(0.3);
      // The backend's answer is the ecliptic of date: the catalogue position plus nutation and aberration (under 40").
      const r = b.star?.({ star: key, jd: J2000, ayanamsa: null });
      expect(r, key).toMatchObject({ ok: true, mode: 'swieph' });
      if (!r?.ok) continue;
      expect(arcsec(wrap(r.lon, lon0)), `${key} of date vs catalogue (lon)`).toBeLessThan(40);
      expect(arcsec(r.lat - lat0), `${key} of date vs catalogue (lat)`).toBeLessThan(40);
      expect(r.lon).toBeGreaterThanOrEqual(0);
      expect(r.lon).toBeLessThan(360);
      expect(r.mag, key).toBe(cat.mag);
    }
  });

  it('the evidence rows at JD 2451545.0 (status section 5, Moshier values) agree within 0.0001 degree, and each answer is the file’s V magnitude', async () => {
    const b = await fresh({ ephemerisDirs: [bundled] });
    const rows: Record<string, [number, number, number]> = {
      'Regulus,alLeo': [149.82904, 0.464813, 1.4],
      'Spica,alVir': [203.836145, -2.054285, 0.97],
      'Algol,bePer': [56.168193, 22.430076, 2.12],
      'Aldebaran,alTau': [69.79032, -5.467602, 0.86],
      'Antares,alSco': [249.753425, -4.569717, 0.91],
      'Sirius,alCMa': [104.085307, -39.605066, -1.46],
    };
    for (const [key, [lon, lat, mag]] of Object.entries(rows)) {
      const r = b.star?.({ star: key, jd: J2000, ayanamsa: null });
      expect(r?.ok, key).toBe(true);
      if (!r?.ok) continue;
      expect(Math.abs(wrap(r.lon, lon)), `${key} lon`).toBeLessThan(1e-4);
      expect(Math.abs(r.lat - lat), `${key} lat`).toBeLessThan(1e-4);
      expect(r.mag).toBe(mag);
    }
  });

  it('is deterministic, and the star file changes neither the data string nor the file list (cache keys and payloads stay as they were)', async () => {
    const b = await fresh({ ephemerisDirs: [bundled] });
    const q = { star: 'Regulus,alLeo', jd: 2460000.5, ayanamsa: null };
    expect(b.star?.(q)).toEqual(b.star?.(q));
    expect(JSON.stringify(b.star?.(q))).toBe(JSON.stringify(b.star?.(q)));
    expect(b).toMatchObject({
      data: 'swieph+seas',
      files: ['seas_18.se1', 'semo_18.se1', 'sepl_18.se1'],
    });
  });

  it('works from a folder that holds only the star file (Moshier planets) and says so in the mode', async () => {
    const only = await folder('only-star');
    copyFileSync(bundledStars(), join(only, SWISS_STAR_FILE));
    const b = await fresh({ ephemerisDirs: [only] });
    expect(b).toMatchObject({ data: 'moshier', files: [] });
    const r = b.star?.({ star: 'Regulus,alLeo', jd: J2000, ayanamsa: null });
    expect(r).toMatchObject({ ok: true, mode: 'moseph', mag: 1.4 });
    if (r?.ok) expect(Math.abs(wrap(r.lon, 149.82904))).toBeLessThan(1e-4);
  });

  it('outside the .se1 years the planets fall back to Moshier and the answer says so; far outside, out_of_range, in both modes', async () => {
    const withFiles = await fresh({ ephemerisDirs: [bundled] });
    expect(
      withFiles.star?.({ star: 'Regulus,alLeo', jd: 2341972.5, ayanamsa: null }),
    ).toMatchObject({
      ok: true,
      mode: 'moseph',
    });
    expect(withFiles.star?.({ star: 'Regulus,alLeo', jd: 3500000, ayanamsa: null })).toEqual({
      ok: false,
      reason: 'out_of_range',
    });
    const plain = await folder('plain');
    copyFileSync(bundledStars(), join(plain, SWISS_STAR_FILE));
    const moshier = await fresh({ ephemerisDirs: [plain] });
    expect(moshier.star?.({ star: 'Regulus,alLeo', jd: 3500000, ayanamsa: null })).toEqual({
      ok: false,
      reason: 'out_of_range',
    });
  });

  it('a sidereal request is unsupported, a malformed or unknown name is an error, and no answer carries a message or a path', async () => {
    const b = await fresh({ ephemerisDirs: [bundled] });
    for (const a of ['lahiri', 'fagan-bradley'] as Ayanamsa[])
      expect(b.star?.({ star: 'Regulus,alLeo', jd: J2000, ayanamsa: a })).toEqual({
        ok: false,
        reason: 'unsupported',
      });
    for (const bad of [
      'Regulus',
      '',
      ',alLeo',
      'Regulus,',
      'Regulus,a',
      'Regulus,alLeoAlLeo',
      '../../etc/passwd,alLeo',
      `${'A'.repeat(33)},alLeo`,
      'Regulus,alLeo\0',
      'Régulus,alLeo',
    ])
      expect(b.star?.({ star: bad, jd: J2000, ayanamsa: null }), JSON.stringify(bad)).toEqual({
        ok: false,
        reason: 'error',
      });
    const unknown = b.star?.({ star: 'Nosuchstar,alXx', jd: J2000, ayanamsa: null });
    expect(unknown).toEqual({ ok: false, reason: 'error' });
    expect(
      JSON.stringify([
        unknown,
        b.star?.({ star: 'Regulus,alLeo', jd: Number.NaN, ayanamsa: null }),
      ]),
    ).not.toContain(root);
  });
});

describe('the shipped star strings and the file in use', () => {
  it('every `lib` string of the pack (royal and behenian sets, 16 stars) is found in the file, with the pack’s own V magnitude', async () => {
    const pack = parse(
      readFileSync(
        join(
          import.meta.dirname,
          '../../../../packages/packs/methods/western-astrology/fixed-stars.yaml',
        ),
        'utf8',
      ),
    ) as { stars: { id: string; lib: string; v: number }[] };
    expect(pack.stars).toHaveLength(16);
    const b = await fresh({ ephemerisDirs: [bundled] });
    for (const { id, lib, v } of pack.stars) {
      const r = b.star?.({ star: lib, jd: J2000, ayanamsa: null });
      expect(r, id).toMatchObject({ ok: true, mag: v, mode: 'swieph' });
      if (r?.ok) {
        expect(r.lon).toBeGreaterThanOrEqual(0);
        expect(r.lon).toBeLessThan(360);
        expect(Math.abs(r.lat)).toBeLessThanOrEqual(90);
      }
    }
  });

  it('the library keeps the star table read at boot: editing the file afterwards cannot reach the parser (a cold read of that edit ends the process)', async () => {
    const dir = await folder('edited-after-boot');
    copyFileSync(bundledStars(), join(dir, SWISS_STAR_FILE));
    const b = await fresh({ ephemerisDirs: [dir] });
    writeFileSync(join(dir, SWISS_STAR_FILE), 'junk\r\n'); // no comma: SIGSEGV when the library parses it
    expect(b.star?.({ star: 'Vega,alLyr', jd: J2000, ayanamsa: null })).toMatchObject({
      ok: true,
      mag: 0.03,
    });
  });
});

describe('with the star file absent', () => {
  it('answers needs_data_files for every star, Spica included (the library would answer it from a built-in record)', async () => {
    const empty = await folder('no-star-file');
    // A real planet file beside it: the folder is a normal ephemeris folder, only the star file is missing.
    copyFileSync(join(bundled, 'sepl_18.se1'), join(empty, 'sepl_18.se1'));
    copyFileSync(join(bundled, 'semo_18.se1'), join(empty, 'semo_18.se1'));
    for (const dirs of [[empty], [], undefined]) {
      const b = await fresh(dirs ? { ephemerisDirs: dirs } : {});
      for (const key of ALL)
        for (const ayanamsa of [null, 'lahiri' as const])
          expect(b.star?.({ star: key, jd: J2000, ayanamsa }), `${key} ${ayanamsa}`).toEqual({
            ok: false,
            reason: 'needs_data_files',
          });
    }
  });

  it('a star file that is not the real one never yields a position: an error, even for Spica (the library has a built-in record, the file has no magnitude)', async () => {
    const junk = await folder('junk-star-file');
    // A line with a comma, so the library parses it without crashing: it holds no star.
    await writeFile(join(junk, SWISS_STAR_FILE), 'not,a,star,file\r\n');
    const b = await fresh({ ephemerisDirs: [junk] });
    for (const key of ALL)
      expect(b.star?.({ star: key, jd: J2000, ayanamsa: null }), key).toEqual({
        ok: false,
        reason: 'error',
      });
  });

  // The C parser ends the whole process (SIGSEGV, found 2026-11-26 with a scratch script) on these. The test process still
  // standing after the calls is the assertion; the scan and the backend both refuse the file before the library sees it.
  it.each([
    ['a line with no comma', 'junk\r\n'],
    ['a whitespace-only line', '   \r\n'],
    ['a tab-only line', '\t\r\n'],
    ['a NUL that hides the comma from the library', 'junk\0,x\r\n'],
    ['a comment of 300 characters', `# ${'z'.repeat(298)}\r\n`],
    ['one line of 5000 characters', `${'x'.repeat(5000)}\r\n`],
    ['a line of 5000 commas', `${','.repeat(5000)}\r\n`],
    ['a lone carriage return inside a line', 'a,b\rjunk\r\n'],
  ])(
    'a star file with %s is rejected as unreadable and never read by the library',
    async (_what, bad) => {
      const real = readFileSync(bundledStars(), 'latin1');
      const dir = await folder(`crash-${_what.replace(/\W+/g, '-')}`);
      writeFileSync(join(dir, SWISS_STAR_FILE), `${real}${bad}`, 'latin1');
      expect(scanEphemerisDir(dir, 'data_folder')).toMatchObject({
        rejected: true,
        files: [{ name: SWISS_STAR_FILE, status: 'rejected', reason: 'unreadable', years: null }],
      });
      const b = await fresh({ ephemerisDirs: [dir] }); // handed over directly, as a test or a caller that skipped the scan would
      for (const key of ['Regulus,alLeo', 'Spica,alVir'])
        expect(b.star?.({ star: key, jd: J2000, ayanamsa: null }), key).toEqual({
          ok: false,
          reason: 'error',
        });
    },
  );

  it('the real file and its harmless variants pass the shape check', () => {
    expect(starFileShapeOk(readFileSync(bundledStars()))).toBe(true);
    for (const ok of ['', '# only a comment\r\n', '\r\n\r\n', 'a,b\n', 'x'.padEnd(150, ',')])
      expect(starFileShapeOk(Buffer.from(ok)), JSON.stringify(ok)).toBe(true);
    expect(starFileShapeOk(Buffer.from('x,'.padEnd(201, 'y')))).toBe(false);
    expect(starFileSafe(join(root, 'does-not-exist'))).toBe(false);
  });
});

describe('the owner’s star file takes precedence over the bundled one', () => {
  /** The bundled file with Regulus’s V magnitude changed from 1.4 to 1.5 (the only edit, an easy mark of which copy answered). */
  const marked = async (name: string) => {
    const dir = await folder(name);
    const text = readFileSync(bundledStars(), 'latin1');
    expect(text).toContain(',41.13,1.4,'); // the record appears more than once in the file
    writeFileSync(
      join(dir, SWISS_STAR_FILE),
      text.replaceAll(',41.13,1.4,', ',41.13,1.5,'),
      'latin1',
    );
    return dir;
  };
  const magOf = (b: Awaited<ReturnType<typeof createSwissBackend>>) => {
    const r = b.star?.({ star: 'Regulus,alLeo', jd: J2000, ayanamsa: null });
    return r?.ok ? r.mag : r;
  };

  it('the first folder in the list wins, as for the .se1 files', async () => {
    const own = await marked('own-first');
    expect(magOf(await fresh({ ephemerisDirs: [bundled] }))).toBe(1.4);
    expect(magOf(await fresh({ ephemerisDirs: [own, bundled] }))).toBe(1.5);
    expect(magOf(await fresh({ ephemerisDirs: [bundled, own] }))).toBe(1.4);
    expect(magOf(await fresh({ ephemerisDirs: [bundled] }))).toBe(1.4);
  });

  it('the server wiring: the owner’s copy answers and is reported as the data folder’s; without one the bundled copy is reported', async () => {
    const own = await marked('own-wiring');
    const dataDir = await folder('own-data');
    await mkdir(join(dataDir, 'ephemeris'), { recursive: true });
    copyFileSync(join(own, SWISS_STAR_FILE), join(dataDir, 'ephemeris', SWISS_STAR_FILE));
    sw.close();
    await initEphemeris({ dataDir });
    expect(magOf(getEphemerisBackend() as never)).toBe(1.5);
    expect(ephemerisStatus().star_file).toMatchObject({
      name: SWISS_STAR_FILE,
      source: 'data_folder',
      status: 'used',
      years: null,
      reason: null,
    });
    const plain = await folder('plain-data');
    sw.close();
    await initEphemeris({ dataDir: plain });
    expect(magOf(getEphemerisBackend() as never)).toBe(1.4);
    expect(ephemerisStatus().star_file).toEqual({
      name: SWISS_STAR_FILE,
      size_bytes: 136_618,
      source: 'bundled',
      years: null,
      status: 'used',
      reason: null,
    });
  });
});

describe('GET /api/ephemeris says whether the star file is there, and the other fields stay as they were', () => {
  const dataDirWith = async (name: string, star?: Buffer | number) => {
    const dir = await folder(name);
    await mkdir(join(dir, 'ephemeris'), { recursive: true });
    const p = join(dir, 'ephemeris', SWISS_STAR_FILE);
    if (typeof star === 'number') {
      await writeFile(p, '');
      await truncate(p, star);
    } else if (star) await writeFile(p, star);
    return dir;
  };

  it('has no star_file when Swiss is not running, null when there is no star file, and keeps data_files free of it', async () => {
    expect(ephemerisStatus()).not.toHaveProperty('star_file');
    await initEphemeris({ dataDir: await dataDirWith('st-none'), bundledDir: null });
    const none = ephemerisStatus();
    expect(none).toMatchObject({ backend: 'swiss', star_file: null });
    expect(none.data_files).toEqual([]);
    sw.close();
    await initEphemeris({ dataDir: await dataDirWith('st-bundled') });
    const st = ephemerisStatus();
    expect(st.star_file).toMatchObject({ source: 'bundled', status: 'used' });
    expect(st.data_files.map((f) => f.name)).toEqual(['seas_18.se1', 'semo_18.se1', 'sepl_18.se1']);
    expect(Object.keys(st).slice(0, 9)).toEqual([
      'backend',
      'swiss_version',
      'mode',
      'houses_available',
      'asteroids_available',
      'planet_years',
      'asteroid_years',
      'data_files',
      'star_file',
    ]);
    expect(JSON.stringify(st)).not.toContain(root);
  });

  it('checks the owner’s star file like a Swiss data file: empty, a link or too large rejects the folder, and the bundled file answers', async () => {
    const big = await dataDirWith('st-big', MAX_STAR_FILE_BYTES + 1);
    const empty = await dataDirWith('st-empty', 0);
    const link = await dataDirWith('st-link');
    await writeFile(join(root, 'link-target'), 'x');
    await symlink(join(root, 'link-target'), join(link, 'ephemeris', SWISS_STAR_FILE));
    for (const [dir, reason] of [
      [big, 'too_large'],
      [empty, 'empty'],
      [link, 'not_a_regular_file'],
    ] as const) {
      const scan = scanEphemerisDir(join(dir, 'ephemeris'), 'data_folder');
      expect(scan.rejected, reason).toBe(true);
      expect(scan.files).toEqual([
        {
          name: SWISS_STAR_FILE,
          size_bytes: expect.any(Number),
          source: 'data_folder',
          years: null,
          status: 'rejected',
          reason,
        },
      ]);
      await initEphemeris({ dataDir: dir });
      const st = ephemerisStatus();
      expect(st).toMatchObject({
        reason: 'ephemeris_files_rejected',
        star_file: { source: 'bundled' },
      });
      expect(st.data_files[0]).toMatchObject({ name: SWISS_STAR_FILE, status: 'rejected', reason });
      expect(
        getEphemerisBackend().star?.({ star: 'Regulus,alLeo', jd: J2000, ayanamsa: null }),
      ).toMatchObject({ ok: true, mag: 1.4 });
    }
  });

  it('a star-only owner folder is not blamed when the native module fails: the degraded status stays as it was', async () => {
    const dir = await dataDirWith('st-only', readFileSync(bundledStars()));
    await initEphemeris({
      dataDir: dir,
      bundledDir: null,
      load: async () => {
        throw new Error('native module did not load');
      },
    });
    expect(ephemerisStatus()).toMatchObject({
      backend: 'astronomy-engine',
      reason: 'swisseph_load_failed',
    });
    expect(ephemerisStatus()).not.toHaveProperty('star_file');
    expect(getEphemerisBackend().star).toBeUndefined();
  });
});
