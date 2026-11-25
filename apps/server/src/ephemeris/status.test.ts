// GET /api/ephemeris and the data folders (ADR-0054, ADR-0057): which backend runs, what it can do, which files the
// bundled set and the owner's folder held at boot, and what happens when Swiss cannot load or a data file is not what
// its name says. Tests that need the built-in mode pass `bundledDir: null`: the bundled files change the last digits.
import { mkdir, mkdtemp, rm, symlink, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type EphemerisStatus, getEphemerisBackend, setEphemerisBackend } from '@seshatlas/core';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { bundledEphemerisDir, fileYears, MAX_DATA_FILE_BYTES, scanEphemerisDir } from './files.js';
import { initEphemeris } from './index.js';
import { createSwissBackend } from './swiss.js';

let s: TestServer;
let c: TestClient;
let root: string;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  root = await mkdtemp(join(tmpdir(), 'seshatlas-eph-'));
}, 60_000);
afterAll(async () => {
  setEphemerisBackend(null);
  await rm(root, { recursive: true, force: true });
  await s.close();
});
afterEach(() => setEphemerisBackend(null));

const status = () => c.ok<EphemerisStatus>(c.get('/api/ephemeris'));
const dataDir = async (name: string, files: Record<string, Buffer | number> = {}) => {
  const dir = join(root, name);
  await mkdir(join(dir, 'ephemeris'), { recursive: true });
  for (const [f, v] of Object.entries(files)) {
    const p = join(dir, 'ephemeris', f);
    if (typeof v === 'number') {
      await writeFile(p, '');
      await truncate(p, v);
    } else await writeFile(p, v);
  }
  return dir;
};

describe('GET /api/ephemeris', () => {
  it('needs a session', async () => {
    const anon = await testServer();
    try {
      expect((await anon.app.request('/api/ephemeris')).status).toBe(401);
    } finally {
      await anon.close();
    }
  });

  it('reports astronomy-engine when Swiss was never registered (no houses, no alarm)', async () => {
    const st = await status();
    expect(st).toEqual({
      backend: 'astronomy-engine',
      swiss_version: null,
      mode: null,
      houses_available: false,
      asteroids_available: false,
      planet_years: [],
      asteroid_years: [],
      data_files: [],
    });
  });

  it('carries star_file over the wire (the response schema keeps it), and nothing about its path', async () => {
    await initEphemeris({ dataDir: await dataDir('stars-wire') });
    const st = await status();
    expect(st.star_file).toMatchObject({ name: 'sefstars.txt', source: 'bundled', status: 'used' });
    expect(JSON.stringify(st.star_file)).not.toContain(root);
  });

  it('reports Swiss in Moshier mode with houses, and nothing about paths, when no files exist', async () => {
    await initEphemeris({ dataDir: await dataDir('plain'), bundledDir: null });
    const st = await status();
    expect(st).toMatchObject({
      backend: 'swiss',
      swiss_version: '2.10.03',
      mode: 'moshier',
      houses_available: true,
      asteroids_available: false,
      planet_years: [],
      asteroid_years: [],
      data_files: [],
    });
    expect(st).not.toHaveProperty('reason');
    expect(JSON.stringify(st)).not.toContain(root);
  });

  it('uses the bundled set by default: files mode, 1800 to 2399, Chiron and the asteroids available', async () => {
    await initEphemeris({ dataDir: await dataDir('bundled-only') });
    const st = await status();
    expect(st).toMatchObject({
      backend: 'swiss',
      mode: 'files',
      asteroids_available: true,
      planet_years: [{ from: 1800, to: 2399 }],
      asteroid_years: [{ from: 1800, to: 2399 }],
    });
    expect(st).not.toHaveProperty('reason');
    expect(st.data_files.map((f) => [f.name, f.source, f.status, f.reason])).toEqual([
      ['seas_18.se1', 'bundled', 'used', null],
      ['semo_18.se1', 'bundled', 'used', null],
      ['sepl_18.se1', 'bundled', 'used', null],
    ]);
    expect(getEphemerisBackend().files).toEqual(['seas_18.se1', 'semo_18.se1', 'sepl_18.se1']);
    expect(JSON.stringify(st)).not.toContain(root);
  });

  it('adds the owner’s files to the bundled ones, joins the years, and lets the owner’s file of a name win', async () => {
    // Fake files: the library is only asked about 2000 (bundled) so it never reads them; the status is what is checked.
    const dir = await dataDir('extended', {
      'sepl_24.se1': Buffer.from('x'),
      'semo_24.se1': Buffer.from('x'),
      'seas_18.se1': Buffer.from('mine'),
    });
    let seen: string[] = [];
    await initEphemeris({
      dataDir: dir,
      load: async (o) => {
        seen = [...(o?.ephemerisDirs ?? [])];
        return createSwissBackend(o);
      },
    });
    expect(seen).toEqual([join(dir, 'ephemeris'), bundledEphemerisDir()]); // the owner's folder first
    const st = await status();
    expect(st.planet_years).toEqual([{ from: 1800, to: 2999 }]);
    expect(st.asteroid_years).toEqual([{ from: 1800, to: 2399 }]);
    expect(st.data_files.map((f) => [f.name, f.source, f.status, f.reason])).toEqual([
      ['seas_18.se1', 'data_folder', 'used', null],
      ['semo_24.se1', 'data_folder', 'used', null],
      ['sepl_24.se1', 'data_folder', 'used', null],
      ['seas_18.se1', 'bundled', 'ignored', 'overridden'],
      ['semo_18.se1', 'bundled', 'used', null],
      ['sepl_18.se1', 'bundled', 'used', null],
    ]);
  });

  it('says swisseph_load_failed when the native module cannot load, and keeps the path out of the payloads', async () => {
    await initEphemeris({
      dataDir: await dataDir('broken'),
      load: async () => {
        throw new Error(
          "Cannot find module '/app/node_modules/.pnpm/sweph/build/Release/sweph.node'",
        );
      },
    });
    const st = await status();
    expect(st).toMatchObject({
      backend: 'astronomy-engine',
      swiss_version: null,
      mode: null,
      houses_available: false,
      asteroids_available: false,
      reason: 'swisseph_load_failed',
    });
    const detail = getEphemerisBackend().degraded?.detail ?? '';
    expect(detail).toContain('Cannot find module');
    expect(detail).not.toMatch(/node_modules|\/app/);
  });

  it('lists the data folder; a valid asteroid file is used and others are ignored', async () => {
    const dir = await dataDir('good', {
      'seas_18.se1': Buffer.from('not really data'),
      'README.txt': Buffer.from('x'),
    });
    await initEphemeris({ dataDir: dir, bundledDir: null });
    const st = await status();
    expect(st).toMatchObject({
      backend: 'swiss',
      mode: 'moshier',
      asteroids_available: true,
      planet_years: [],
      asteroid_years: [{ from: 1800, to: 2399 }],
    });
    expect(st.data_files).toEqual([
      {
        name: 'README.txt',
        size_bytes: 1,
        source: 'data_folder',
        years: null,
        status: 'ignored',
        reason: null,
      },
      {
        name: 'seas_18.se1',
        size_bytes: 15,
        source: 'data_folder',
        years: { from: 1800, to: 2399 },
        status: 'used',
        reason: null,
      },
    ]);
  });

  it('does not use the owner’s folder at all when one Swiss data file is empty, a link or too large, and says so; the bundled set still runs', async () => {
    const dir = await dataDir('bad', {
      'sepl_06.se1': MAX_DATA_FILE_BYTES + 1,
      'seas_18.se1': Buffer.from('ok'),
    });
    await writeFile(join(root, 'target'), 'secret');
    await symlink(join(root, 'target'), join(dir, 'ephemeris', 'semo_06.se1'));
    await writeFile(join(dir, 'ephemeris', 'sepl_12.se1'), '');
    let seen: readonly string[] | undefined;
    await initEphemeris({
      dataDir: dir,
      load: async (o) => {
        seen = o?.ephemerisDirs;
        return createSwissBackend(o);
      },
    });
    expect(seen).toEqual([bundledEphemerisDir()]); // the owner's folder was not handed to the library
    const st = await status();
    expect(st).toMatchObject({
      backend: 'swiss',
      mode: 'files',
      asteroids_available: true,
      reason: 'ephemeris_files_rejected',
    });
    expect(st.data_files.map((f) => [f.name, f.source, f.status, f.reason])).toEqual([
      ['seas_18.se1', 'data_folder', 'ignored', null],
      ['semo_06.se1', 'data_folder', 'rejected', 'not_a_regular_file'],
      ['sepl_06.se1', 'data_folder', 'rejected', 'too_large'],
      ['sepl_12.se1', 'data_folder', 'rejected', 'empty'],
      ['seas_18.se1', 'bundled', 'used', null],
      ['semo_18.se1', 'bundled', 'used', null],
      ['sepl_18.se1', 'bundled', 'used', null],
    ]);
  });

  it('falls back to the bundled set when the owner’s files pass the checks but the library cannot read them', async () => {
    const dir = await dataDir('garbage', {
      'sepl_18.se1': Buffer.from('not a Swiss file'),
      'semo_18.se1': Buffer.from('not a Swiss file'),
    });
    await initEphemeris({ dataDir: dir });
    const st = await status();
    expect(st).toMatchObject({
      backend: 'swiss',
      mode: 'files',
      reason: 'ephemeris_files_rejected',
      planet_years: [{ from: 1800, to: 2399 }],
    });
    expect(st.data_files.map((f) => [f.name, f.source, f.status, f.reason])).toEqual([
      ['semo_18.se1', 'data_folder', 'rejected', 'unreadable'],
      ['sepl_18.se1', 'data_folder', 'rejected', 'unreadable'],
      ['seas_18.se1', 'bundled', 'used', null],
      ['semo_18.se1', 'bundled', 'used', null],
      ['sepl_18.se1', 'bundled', 'used', null],
    ]);
  });

  it('without the bundled folder (a broken install) the built-in mode runs and nothing crashes', async () => {
    await initEphemeris({ dataDir: await dataDir('nobundle'), bundledDir: join(root, 'missing') });
    expect(await status()).toMatchObject({ mode: 'moshier', asteroids_available: false });
  });
});

describe('the folder scan', () => {
  it('treats a missing folder as empty and caps and cleans what it lists', async () => {
    expect(scanEphemerisDir(join(root, 'nothing-here'), 'data_folder')).toEqual({
      files: [],
      rejected: false,
    });
    const dir = await dataDir('many');
    for (let i = 0; i < 210; i++)
      await writeFile(join(dir, 'ephemeris', `f${String(i).padStart(3, '0')}.txt`), 'x');
    await writeFile(join(dir, 'ephemeris', 'weird name ‮.txt'), 'x');
    const r = scanEphemerisDir(join(dir, 'ephemeris'), 'data_folder');
    expect(r.files.length).toBeLessThanOrEqual(200);
    expect(r.files.every((f) => /^[\w.-]{1,64}$|^\?$/.test(f.name))).toBe(true);
    expect(r.rejected).toBe(false);
  });
});

describe('the years a Swiss file covers', () => {
  it('reads them from the name: 600 years from NN*100; m names count back from year 0; three digits work', () => {
    expect(fileYears('sepl_18.se1')).toEqual({ from: 1800, to: 2399 });
    expect(fileYears('seas_00.se1')).toEqual({ from: 0, to: 599 });
    expect(fileYears('seplm06.se1')).toEqual({ from: -600, to: -1 });
    expect(fileYears('seas_102.se1')).toEqual({ from: 10200, to: 10799 });
    expect(fileYears('README.txt')).toBeNull();
    expect(fileYears('sepl_18.se1.bak')).toBeNull();
  });
});

describe('the credit on the About page', () => {
  it('lists the Swiss Ephemeris and Astrodienst, without a session', async () => {
    const res = await s.app.request('/api/about');
    const about = (await res.json()) as {
      credits?: { id: string; name: string; holder: string; url: string; license: string }[];
    };
    expect(about.credits).toEqual([
      {
        id: 'swiss-ephemeris',
        name: 'Swiss Ephemeris, including its data files',
        holder: 'Astrodienst AG',
        url: 'https://www.astro.com/swisseph/',
        license: 'AGPL-3.0',
      },
    ]);
  });
});
