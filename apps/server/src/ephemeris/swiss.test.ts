// Swiss Ephemeris backend: loads, agrees with published charts and with astronomy-engine, and the options behave
// (ADR-0051). Published values are from astrotheme.com (Placidus, Rodden/AstroDatabank rating AA), read 2026-11-05.
import { readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  type Ayanamsa,
  computeSnapshot,
  type EntityBirth,
  eclipticLongitude,
  epochMs,
  HOUSE_SYSTEMS,
  julianDay,
  type ProviderInput,
  renderWesternBody,
  setEphemerisBackend,
  WESTERN_BODIES,
  type WesternNatal,
  westernAstrologyProvider,
  westernFacts,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { bundledEphemerisDir } from './files.js';
import { initEphemeris } from './index.js';
import { createSwissBackend } from './swiss.js';

let swiss: Awaited<ReturnType<typeof createSwissBackend>>;
beforeAll(async () => {
  swiss = await createSwissBackend({});
  setEphemerisBackend(swiss);
});
afterAll(() => setEphemerisBackend(null));

const SIGN = ['ari', 'tau', 'gem', 'can', 'leo', 'vir', 'lib', 'sco', 'sag', 'cap', 'aqu', 'pis'];
const at = (sign: string, d: number, m: number) => SIGN.indexOf(sign) * 30 + d + m / 60;
const diff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
const birth = (datetime: string, lat?: number, lon?: number, tz = 'UTC'): EntityBirth => ({
  datetime,
  tz,
  time_known: 'exact',
  ...(lat === undefined ? {} : { location: { lat, lon: lon ?? 0 } }),
});
const input = (b: EntityBirth, occurred_at = '2026-11-05T09:00:00Z'): ProviderInput => ({
  occurred_at,
  tz: 'UTC',
  birth: b,
});
const natal = (i: ProviderInput, o = {}) =>
  westernFacts(i, o).natal as Extract<WesternNatal, { status: 'ok' }>;
const pos = (n: Extract<WesternNatal, { status: 'ok' }>, id: string) =>
  [...n.bodies, ...n.angles].find((b) => b.body === id)?.longitude as number;
const cusps = (n: Extract<WesternNatal, { status: 'ok' }>) =>
  n.houses.status === 'ok' ? n.houses.cusps.map((c) => c.longitude) : [];

describe('the backend', () => {
  it('loads from the prebuilt binary with no data files, in Moshier mode', () => {
    expect(swiss).toMatchObject({ id: 'swisseph', version: '2.10.03', data: 'moshier' });
    expect(westernFacts(input(birth('2000-01-01T12:00:00Z', 51.5, 0))).ephemeris).toMatchObject({
      backend: 'swisseph',
      modes: ['moseph'],
      degraded: null,
    });
  });
  it('initEphemeris registers it and survives a data folder that does not exist', async () => {
    const b = await initEphemeris({
      dataDir: join(import.meta.dirname, 'no-such-folder'),
      bundledDir: null,
    });
    expect(b).toMatchObject({ id: 'swisseph', data: 'moshier' });
    setEphemerisBackend(swiss);
  });
  it('Chiron and the asteroids need the data files: unavailable with that reason, not guessed', () => {
    const p = westernFacts(input(birth('2000-01-01T12:00:00Z', 51.5, 0)), {
      extra_bodies: ['chiron', 'vesta'],
    });
    expect(p.transit_unavailable).toEqual([
      { id: 'chiron', reason: 'needs_data_files' },
      { id: 'vesta', reason: 'needs_data_files' },
    ]);
  });
  // The pinned files that ship with the server (ADR-0057); every other test here pins the built-in mode with `{}`.
  it('uses the bundled data files: Chiron and the asteroids, swieph mode, Moshier outside 1800-2399', async () => {
    const b = await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] });
    expect(b).toMatchObject({
      data: 'swieph+seas',
      files: ['seas_18.se1', 'semo_18.se1', 'sepl_18.se1'],
    });
    const r = b.body({ body: 'chiron', jd: 2451545, ayanamsa: null });
    expect(r.ok && diff(r.lon, 251.617624) < 1e-5).toBe(true); // Swiss Ephemeris, J2000, seas_18.se1
    const sun = b.body({ body: 'sun', jd: 2451545, ayanamsa: null });
    expect(sun.ok && sun.mode).toBe('swieph');
    // 1700 is outside the files: the planets fall back to Moshier for that call and the answer says so; Chiron has no
    // fallback, and the reason is the date range, not a missing file.
    const old = b.body({ body: 'sun', jd: 2341972.5, ayanamsa: null });
    expect(old.ok && old.mode).toBe('moseph');
    expect(b.body({ body: 'chiron', jd: 2341972.5, ayanamsa: null })).toEqual({
      ok: false,
      reason: 'out_of_range',
    });
  });
  it('searches the owner’s folder before the bundled one (a damaged file there is read first and fails the self-test)', async () => {
    const own = await mkdtemp(join(tmpdir(), 'seshatlas-own-'));
    try {
      await writeFile(join(own, 'sepl_18.se1'), 'not a Swiss file');
      await expect(
        createSwissBackend({ ephemerisDirs: [own, bundledEphemerisDir() as string] }),
      ).rejects.toThrow(/damaged/);
      const fine = await createSwissBackend({
        ephemerisDirs: [bundledEphemerisDir() as string, own],
      });
      expect(fine.body({ body: 'sun', jd: 2451545, ayanamsa: null })).toMatchObject({ ok: true });
    } finally {
      await rm(own, { recursive: true, force: true });
    }
  });
});

describe('with the bundled files and without (the determinism rule, ADR-0057)', () => {
  // The two modes agree to about 0.01 degree but not in the last printed digit, so the golden texts and the stored
  // snapshots are tied to the mode. Tests pin the mode; the payload records it; the cache key holds it.
  const i = input(birth('1990-07-01T12:00:00+01:00', 51.5074, -0.1278, 'Europe/London'));
  it('the payload names the data that produced the numbers, and the cache key differs', async () => {
    const files = await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] });
    try {
      setEphemerisBackend(files);
      const withFiles = westernFacts(i);
      expect(withFiles.ephemeris).toMatchObject({
        data: 'swieph+seas',
        files: ['seas_18.se1', 'semo_18.se1', 'sepl_18.se1'],
        modes: ['swieph'],
      });
      const keyFiles = westernAstrologyProvider.cacheKey(i, {});
      setEphemerisBackend(swiss);
      const plain = westernFacts(i);
      expect(plain.ephemeris).toMatchObject({ data: 'moshier', modes: ['moseph'] });
      expect(plain.ephemeris.files).toEqual([]);
      expect(westernAstrologyProvider.cacheKey(i, {})).not.toBe(keyFiles);
      // Same sky, within the rounding of the printed value (0.01 degree), body by body.
      const worst = withFiles.transit.reduce(
        (m, b, k) => Math.max(m, diff(b.longitude, plain.transit[k]?.longitude as number)),
        0,
      );
      expect(worst).toBeLessThanOrEqual(0.0100001);
      expect(renderWesternBody(withFiles, 'en')).toContain(
        '(swieph; seas_18.se1, semo_18.se1, sepl_18.se1)',
      );
    } finally {
      setEphemerisBackend(swiss);
    }
  });
});

describe('published charts (astrotheme.com, Placidus, rating AA)', () => {
  // Birth data as published; coordinates are the places' usual ones, so a minute of arc of slack is expected.
  const charts = [
    {
      name: 'Albert Einstein, 14 Mar 1879 11:30 LMT, Ulm',
      // LMT at 9°59'E = UT + 39m56s
      birth: birth('1879-03-14T11:30:00+00:40', 48 + 24 / 60, 9 + 59 / 60),
      asc: at('can', 11, 38),
      mc: at('pis', 12, 50),
      node: at('aqu', 2, 44),
      sun: at('pis', 23, 30),
      moon: at('sag', 14, 32),
      houses: { sun: 10, moon: 6, mars: 7, jupiter: 9, uranus: 3, neptune: 11, pluto: 11 },
    },
    {
      name: 'Ayrton Senna, 21 Mar 1960 02:35 -03:00, São Paulo (southern hemisphere)',
      birth: birth('1960-03-21T02:35:00-03:00', -(23 + 33 / 60), -(46 + 38 / 60)),
      asc: at('aqu', 11, 15),
      mc: at('sco', 8, 14),
      node: at('vir', 24, 38),
      sun: at('ari', 0, 37),
      moon: at('cap', 13, 13),
      houses: {
        sun: 2,
        moon: 12,
        mars: 1,
        jupiter: 11,
        saturn: 12,
        uranus: 7,
        neptune: 10,
        pluto: 7,
      },
    },
    {
      name: 'Marilyn Monroe, 1 Jun 1926 09:30 -08:00, Los Angeles',
      birth: birth('1926-06-01T09:30:00-08:00', 34 + 3 / 60, -(118 + 15 / 60)),
      asc: at('leo', 13, 4),
      mc: at('tau', 6, 0),
      node: at('can', 16, 54),
      sun: at('gem', 10, 27),
      moon: at('aqu', 19, 6),
      // Not listed: Sun, Pluto and True Lilith, which stand 7 to 14 arc minutes before a cusp. The page puts them in the
      // next house (a near-cusp rule of its own); the cusp itself matches an independent Placidus computation.
      houses: {
        moon: 7,
        mercury: 10,
        venus: 9,
        mars: 8,
        jupiter: 7,
        saturn: 4,
        uranus: 8,
        neptune: 1,
      },
    },
  ];
  for (const c of charts)
    it(c.name, () => {
      const n = natal(input(c.birth));
      const arcmin = (a: number, b: number) => diff(a, b) * 60;
      expect(arcmin(pos(n, 'asc'), c.asc)).toBeLessThan(1);
      expect(arcmin(pos(n, 'mc'), c.mc)).toBeLessThan(1.5);
      expect(arcmin(pos(n, 'north_node'), c.node)).toBeLessThan(1); // true node
      expect(arcmin(pos(n, 'sun'), c.sun)).toBeLessThan(1);
      expect(arcmin(pos(n, 'moon'), c.moon)).toBeLessThan(1);
      for (const [id, house] of Object.entries(c.houses))
        expect(n.bodies.find((b) => b.body === id)?.house, id).toBe(house);
    });
  it('True Lilith (osculating apogee) agrees with the published one to 3 arc minutes (Einstein: 1°37′ Aries)', () => {
    const n = natal(input(charts[0]?.birth as EntityBirth), { lilith: 'true' });
    expect(diff(pos(n, 'lilith'), at('ari', 1, 37)) * 60).toBeLessThan(3);
  });
});

describe('house systems', () => {
  const london = input(birth('2000-01-01T12:00:00Z', 51.5, -0.1));
  const sys = (system: (typeof HOUSE_SYSTEMS)[number]) => natal(london, { house_system: system });
  let asc = 0;
  let mc = 0;
  beforeAll(() => {
    asc = pos(sys('placidus'), 'asc');
    mc = pos(sys('placidus'), 'mc');
  });
  it('every system gives twelve increasing cusps (mod 360) starting at the Ascendant, except Whole Sign', () => {
    for (const s of HOUSE_SYSTEMS) {
      const c = cusps(sys(s));
      expect(c, s).toHaveLength(12);
      const gaps = c.map((x, i) => ((c[(i + 1) % 12] as number) - x + 360) % 360);
      expect(
        gaps.every((g) => g > 0 && g < 180),
        s,
      ).toBe(true);
      expect(Math.round(gaps.reduce((a, b) => a + b, 0)), s).toBe(360);
      expect(sys(s).houses).toMatchObject({ system: s, used: s, fallback: null });
      if (s !== 'whole-sign') expect(diff(c[0] as number, asc), s).toBeLessThan(0.011);
    }
  });
  it('Whole Sign: cusp 1 is 0° of the Ascendant sign and every cusp is a multiple of 30', () => {
    const c = cusps(sys('whole-sign'));
    expect(c[0]).toBe(Math.floor(asc / 30) * 30);
    for (const [i, x] of c.entries()) expect(x).toBe(((c[0] as number) + 30 * i) % 360);
  });
  it('Equal (from the Ascendant): cusp k is the Ascendant plus 30(k-1)', () => {
    for (const [i, x] of cusps(sys('equal')).entries())
      expect(diff(x, asc + 30 * i)).toBeLessThan(0.011);
  });
  it('Porphyry: each quadrant is cut into three equal parts', () => {
    const c = cusps(sys('porphyry'));
    const third = (((mc + 180) % 360) - asc + 360) % 360; // Asc to IC, then trisected
    expect(diff(c[3] as number, mc + 180)).toBeLessThan(0.011);
    expect(diff(c[1] as number, asc + third / 3)).toBeLessThan(0.02);
    expect(diff(c[2] as number, asc + (2 * third) / 3)).toBeLessThan(0.02);
    expect(diff(c[9] as number, mc)).toBeLessThan(0.011);
    for (const i of [0, 1, 2, 3, 4, 5])
      expect(diff((c[i] as number) + 180, c[i + 6] as number)).toBeLessThan(0.011);
  });
  it('the angles: MC and IC, Ascendant and Descendant are opposite; cusp 10 is the MC in the quadrant systems', () => {
    const n = sys('placidus');
    expect(diff(pos(n, 'dsc'), asc + 180)).toBeLessThan(0.011);
    expect(diff(pos(n, 'ic'), mc + 180)).toBeLessThan(0.011);
    expect(diff(cusps(n)[9] as number, mc)).toBeLessThan(0.011);
    expect(diff(cusps(n)[3] as number, mc + 180)).toBeLessThan(0.011);
  });
  it('Placidus differs from Whole Sign, and a body keeps its house under both only by chance', () => {
    expect(cusps(sys('placidus'))[1]).not.toBe(cusps(sys('whole-sign'))[1]);
  });
  it('the MC at the 0/360 wrap: cusps stay in [0, 360) and every body has a house', () => {
    let hit = 0;
    for (let min = 0; min < 1440 && hit < 3; min++) {
      const iso = new Date(Date.UTC(2000, 5, 1, 0, min)).toISOString();
      const h = swiss.houses({
        jd: julianDay(epochMs(iso)),
        lat: 40,
        lon: 0,
        system: 'placidus',
        ayanamsa: null,
      });
      if (!h.ok || !(h.mc > 359.5 || h.mc < 0.5)) continue;
      hit++;
      expect(h.cusps.every((x) => x >= 0 && x < 360)).toBe(true);
      const n = natal(input(birth(iso, 40, 0)));
      expect(
        n.bodies.every(
          (b) => Number.isInteger(b.house) && (b.house as number) >= 1 && (b.house as number) <= 12,
        ),
      ).toBe(true);
    }
    expect(hit).toBeGreaterThan(0);
  });
  it('polar latitudes: Placidus and Koch fall back to Porphyry beyond about 66.56° and say so; the others do not', () => {
    const p = (lat: number, house_system: (typeof HOUSE_SYSTEMS)[number]) =>
      natal(input(birth('2000-06-21T08:00:00Z', lat, 25)), { house_system }).houses;
    expect(p(66, 'placidus')).toMatchObject({ used: 'placidus', fallback: null });
    expect(p(67, 'placidus')).toMatchObject({
      system: 'placidus',
      used: 'porphyry',
      fallback: 'polar_latitude',
    });
    expect(p(-70, 'koch')).toMatchObject({
      system: 'koch',
      used: 'porphyry',
      fallback: 'polar_latitude',
    });
    for (const s of [
      'whole-sign',
      'equal',
      'porphyry',
      'regiomontanus',
      'campanus',
      'topocentric',
    ] as const)
      expect(p(70, s), s).toMatchObject({ status: 'ok', used: s, fallback: null });
    const text = renderWesternBody(
      westernFacts(input(birth('2000-06-21T08:00:00Z', 70, 25))),
      'en',
    );
    expect(text).toContain(
      'Placidus: this system is undefined inside the polar circle; Porphyry is used',
    );
    expect(p(90, 'placidus')).toMatchObject({ status: 'ok' });
  });
});

describe('zodiac, nodes, parity', () => {
  it('the sidereal longitude is the tropical one minus the ayanamsa, and the ayanamsas are the known ones at J2000', () => {
    const known: [Ayanamsa, number, number][] = [
      ['lahiri', 23.857, 0.01],
      ['fagan-bradley', 24.74, 0.02],
      ['raman', 22.4, 0.02],
      ['krishnamurti', 23.76, 0.02],
      ['j2000', 0, 0.01],
    ];
    for (const [a, deg, tol] of known)
      expect(Math.abs((swiss.ayanamsa(2451545, a) as number) - deg), a).toBeLessThan(tol);
    expect(Math.abs((swiss.ayanamsa(2451545, 'true-citra') as number) - 23.8)).toBeLessThan(0.5);
    for (const a of [
      'lahiri',
      'fagan-bradley',
      'raman',
      'krishnamurti',
      'j2000',
      'true-citra',
    ] as const)
      for (const jd of [2451545, 2442000.5, 2460000.5]) {
        const t = swiss.body({ body: 'moon', jd, ayanamsa: null });
        const s = swiss.body({ body: 'moon', jd, ayanamsa: a });
        if (!t.ok || !s.ok) throw new Error('moon');
        expect(diff(t.lon - (swiss.ayanamsa(jd, a) as number), s.lon), `${a} ${jd}`).toBeLessThan(
          2e-3,
        );
      }
    const sid = westernFacts(input(birth('2000-01-01T12:00:00Z', 51.5, -0.1)), {
      zodiac: 'sidereal',
      ayanamsa: 'lahiri',
    });
    const trop = westernFacts(input(birth('2000-01-01T12:00:00Z', 51.5, -0.1)));
    expect(
      diff(
        (trop.transit[0]?.longitude as number) - (sid.options.ayanamsa_degrees?.as_of as number),
        sid.transit[0]?.longitude as number,
      ),
    ).toBeLessThan(0.02);
    expect(sid.options).toMatchObject({ zodiac: 'sidereal', ayanamsa: 'lahiri' });
    expect(
      natal(input(birth('2000-01-01T12:00:00Z', 51.5, -0.1)), { zodiac: 'sidereal' }).houses,
    ).toMatchObject({ status: 'ok' });
  });
  it('the true node stays within 2° of the mean node (1900-2100, monthly)', () => {
    let max = 0;
    for (let jd = 2415020.5; jd < 2488069.5; jd += 30.4) {
      const t = swiss.body({ body: 'true_node', jd, ayanamsa: null });
      const m = swiss.body({ body: 'mean_node', jd, ayanamsa: null });
      if (!t.ok || !m.ok) throw new Error('node');
      max = Math.max(max, diff(t.lon, m.lon));
    }
    expect(max).toBeLessThan(2);
    expect(max).toBeGreaterThan(0.1);
  });
  it('Lilith: the mean and the osculating apogee are different points within about 30°', () => {
    const m = swiss.body({ body: 'mean_lilith', jd: 2451545, ayanamsa: null });
    const t = swiss.body({ body: 'true_lilith', jd: 2451545, ayanamsa: null });
    if (!m.ok || !t.ok) throw new Error('lilith');
    expect(diff(m.lon, t.lon)).toBeGreaterThan(0.01);
    expect(diff(m.lon, t.lon)).toBeLessThan(30);
  });
  it('Sun to Pluto agree with JPL Horizons (fixtures/providers/western.yaml) within 0.01°, unrounded', () => {
    const fx = parse(
      readFileSync(
        join(import.meta.dirname, '../../../../fixtures/providers/western.yaml'),
        'utf8',
      ),
    ) as { longitudes: ({ at: string } & Record<string, number | string>)[] };
    for (const row of fx.longitudes)
      for (const body of WESTERN_BODIES) {
        const r = swiss.body({ body, jd: julianDay(epochMs(row.at)), ayanamsa: null });
        if (!r.ok) throw new Error(body);
        expect(diff(r.lon, row[body] as number), `${row.at} ${body}`).toBeLessThan(0.01);
      }
  });
  it('Swiss Moshier and astronomy-engine agree for the Sun to Pluto: 0.01° over 1950-2050, 0.02° over 1900-2100', () => {
    const scan = (from: number, to: number) => {
      let max = 0;
      for (let ms = from; ms < to; ms += 11 * 86_400_000 + 3_600_000)
        for (const body of WESTERN_BODIES) {
          const r = swiss.body({ body, jd: julianDay(ms), ayanamsa: null });
          if (!r.ok) throw new Error(body);
          max = Math.max(max, diff(r.lon, eclipticLongitude(body, ms)));
        }
      return max;
    };
    // Measured 2026-11-05: 0.0057 (1950-2050, Venus), 0.0183 (1900-2100, the Moon near 2099). At the worst instant JPL Horizons
    // gives 192.08785 for the Moon: Swiss is 0.004 away, astronomy-engine 0.024, so the gap there is the engine's.
    expect(scan(Date.UTC(1950, 0, 1), Date.UTC(2050, 0, 1))).toBeLessThan(0.01);
    expect(scan(Date.UTC(1900, 0, 1), Date.UTC(2100, 0, 1))).toBeLessThan(0.02);
  });
});

describe('determinism, time zones and rendering', () => {
  const b = birth('1990-07-01T12:00:00+01:00', 51.5074, -0.1278, 'Europe/London');
  const i = {
    occurred_at: '2026-11-05T09:00:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    birth: b,
  } satisfies ProviderInput;
  it('the same input gives the same bytes', async () => {
    const run = () =>
      computeSnapshot(
        westernAstrologyProvider,
        i,
        { house_system: 'koch' },
        { now: '2026-11-05T00:00:00Z' },
      );
    expect(JSON.stringify(await run())).toBe(JSON.stringify(await run()));
  });
  it('a summer-time (BST) birth is the stored instant: the same chart as the equivalent UTC birth', () => {
    const utc = { ...i, birth: birth('1990-07-01T11:00:00Z', 51.5074, -0.1278, 'Europe/London') };
    const a = westernFacts(i).natal as Extract<WesternNatal, { status: 'ok' }>;
    const c = westernFacts(utc).natal as Extract<WesternNatal, { status: 'ok' }>;
    expect({ ...a, at: '' }).toEqual({ ...c, at: '' });
    // One hour of clock error would move the Ascendant by about 15 degrees: this is the BST clock, not GMT.
    const gmt = westernFacts({ ...i, birth: birth('1990-07-01T12:00:00Z', 51.5074, -0.1278) })
      .natal as typeof a;
    expect(diff(pos(a, 'asc'), pos(gmt, 'asc'))).toBeGreaterThan(8);
  });
  for (const l of ['en', 'zh-CN', 'zh-TW'])
    it(`renders golden text in ${l} with houses, angles, nodes, extra aspects and the Swiss ephemeris line`, async () => {
      const p = westernFacts(i, { minor_aspects: true, lilith: 'true' });
      await expect(renderWesternBody(p, l)).toMatchFileSnapshot(
        join(import.meta.dirname, `../../../../fixtures/providers/golden/western-swiss.${l}.md`),
      );
    });
  it('the render ends with the unchanged footer', async () => {
    const p = await westernAstrologyProvider.compute(i, {});
    expect(
      westernAstrologyProvider
        .render(p, 'en')
        .trimEnd()
        .endsWith(
          'Computed by western-astrology v1. This is a calculation, not an interpretation.',
        ),
    ).toBe(true);
  });
  it('P2: no sentence of interpretation in any render', () => {
    const text = ['en', 'zh-CN', 'zh-TW']
      .map((l) => renderWesternBody(westernFacts(i, { minor_aspects: true }), l))
      .join('\n');
    expect(text).not.toMatch(/\b(means|indicates|suggests|will|tends to|represents)\b/i);
  });
});
