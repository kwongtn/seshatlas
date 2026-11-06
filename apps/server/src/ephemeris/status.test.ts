// GET /api/ephemeris and the optional data folder (ADR-0054): which backend runs, what it can do, which files the
// folder held at boot, and what happens when Swiss cannot load or a data file is not what its name says.
import { mkdir, mkdtemp, rm, symlink, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type EphemerisStatus, getEphemerisBackend, setEphemerisBackend } from '@seshatlas/core';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { MAX_DATA_FILE_BYTES, scanEphemerisDir } from './files.js';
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
      data_files: [],
    });
  });

  it('reports Swiss in Moshier mode with houses, and nothing about paths', async () => {
    await initEphemeris({ dataDir: await dataDir('plain') });
    const st = await status();
    expect(st).toMatchObject({
      backend: 'swiss',
      swiss_version: '2.10.03',
      mode: 'moshier',
      houses_available: true,
      asteroids_available: false,
      data_files: [],
    });
    expect(st).not.toHaveProperty('reason');
    expect(JSON.stringify(st)).not.toContain(root);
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
    await initEphemeris({ dataDir: dir });
    const st = await status();
    expect(st).toMatchObject({ backend: 'swiss', mode: 'moshier', asteroids_available: true });
    expect(st.data_files).toEqual([
      { name: 'README.txt', size_bytes: 1, status: 'ignored', reason: null },
      { name: 'seas_18.se1', size_bytes: 15, status: 'used', reason: null },
    ]);
  });

  it('does not use the folder at all when one Swiss data file is empty, a link or too large, and says so', async () => {
    const dir = await dataDir('bad', {
      'sepl_06.se1': MAX_DATA_FILE_BYTES + 1,
      'seas_18.se1': Buffer.from('ok'),
    });
    await writeFile(join(root, 'target'), 'secret');
    await symlink(join(root, 'target'), join(dir, 'ephemeris', 'semo_06.se1'));
    await writeFile(join(dir, 'ephemeris', 'sepl_12.se1'), '');
    let seen: { ephemerisDir?: string } | undefined;
    await initEphemeris({
      dataDir: dir,
      load: async (o) => {
        seen = o;
        return createSwissBackend(o);
      },
    });
    expect(seen).toEqual({}); // the folder was not handed to the library
    const st = await status();
    expect(st).toMatchObject({
      backend: 'swiss',
      mode: 'moshier',
      asteroids_available: false,
      reason: 'ephemeris_files_rejected',
    });
    expect(st.data_files.map((f) => [f.name, f.status, f.reason])).toEqual([
      ['seas_18.se1', 'ignored', null],
      ['semo_06.se1', 'rejected', 'not_a_regular_file'],
      ['sepl_06.se1', 'rejected', 'too_large'],
      ['sepl_12.se1', 'rejected', 'empty'],
    ]);
  });
});

describe('the folder scan', () => {
  it('treats a missing folder as empty and caps and cleans what it lists', async () => {
    expect(scanEphemerisDir(join(root, 'nothing-here'))).toEqual({ files: [], rejected: false });
    const dir = await dataDir('many');
    for (let i = 0; i < 210; i++)
      await writeFile(join(dir, 'ephemeris', `f${String(i).padStart(3, '0')}.txt`), 'x');
    await writeFile(join(dir, 'ephemeris', 'weird name ‮.txt'), 'x');
    const r = scanEphemerisDir(join(dir, 'ephemeris'));
    expect(r.files.length).toBeLessThanOrEqual(200);
    expect(r.files.every((f) => /^[\w.-]{1,64}$|^\?$/.test(f.name))).toBe(true);
    expect(r.rejected).toBe(false);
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
        name: 'Swiss Ephemeris',
        holder: 'Astrodienst AG',
        url: 'https://www.astro.com/swisseph/',
        license: 'AGPL-3.0',
      },
    ]);
  });
});
