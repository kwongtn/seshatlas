// The declination-parallel block (SPEC §12.4, MM.4b). Hand-worked fixtures (docs/handoffs/mm-4b-status.md, section 5): the orb is the
// difference of the declinations (parallel) or of their magnitudes (contraparallel), rounded to 0.01, inclusive; zero or more is north.
// The "Swiss" fixture is COMPUTED, not published: its declinations were derived on the Swiss backend at 2026-11-24 12:00 UT with the IAU 2006
// mean obliquity 23.43578, and are placed here by a scripted backend (longitude from the declination, latitude 0), so what is tested is the
// pairing, the boundary and the rounding; the Swiss agreement itself is tested on the server.
import { afterEach, describe, expect, it } from 'vitest';
import { setEphemerisBackend } from './ephemeris.js';
import { astronomyEngineBackend, julianDay } from './ephemeris-astronomy.js';
import type { ProviderOptions } from './types.js';
import { type WesternNatal, westernFacts } from './western.js';
import { bodiesPack, type Script, scripted } from './western-blocks-test-util.js';
import { declinationOf, meanObliquity } from './western-declination.js';
import { DEFAULT_WESTERN_PARALLELS } from './western-defaults.js';
import { findParallels } from './western-parallels.js';

afterEach(() => setEphemerisBackend(null));

const T = DEFAULT_WESTERN_PARALLELS;
const dec = (o: Record<string, number>) => new Map(Object.entries(o));

describe('parallel and contraparallel (pure, hand-worked)', () => {
  it('parallel: equal declination on the same side, within the orb', () => {
    expect(findParallels(T, dec({ moon: 20.6, mercury: 20.15 }), 23.44).pairs).toEqual([
      { a: 'moon', b: 'mercury', kind: 'parallel', orb: 0.45 },
    ]);
  });
  it('contraparallel: equal magnitude on opposite sides', () => {
    expect(findParallels(T, dec({ moon: 20.6, mercury: -20.3 }), 23.44).pairs).toEqual([
      { a: 'moon', b: 'mercury', kind: 'contraparallel', orb: 0.3 },
    ]);
  });
  it('the orb is inclusive and rounded to 0.01: 1.00 is in, 1.01 is out', () => {
    expect(findParallels(T, dec({ moon: 10, mercury: 11 }), 23.44).pairs).toEqual([
      { a: 'moon', b: 'mercury', kind: 'parallel', orb: 1 },
    ]);
    expect(findParallels(T, dec({ moon: 10, mercury: 11.01 }), 23.44).pairs).toEqual([]);
    expect(findParallels(T, dec({ moon: 10, mercury: -11 }), 23.44).pairs[0]).toMatchObject({
      kind: 'contraparallel',
      orb: 1,
    });
    expect(findParallels(T, dec({ moon: 10, mercury: -11.01 }), 23.44).pairs).toEqual([]);
  });
  it('+0.30 and -0.40 are on opposite sides: not a parallel (0.70 apart), a contraparallel at 0.10', () => {
    expect(findParallels(T, dec({ moon: 0.3, mercury: -0.4 }), 23.44).pairs).toEqual([
      { a: 'moon', b: 'mercury', kind: 'contraparallel', orb: 0.1 },
    ]);
  });
  it('a declination of exactly zero is north', () => {
    expect(findParallels(T, dec({ moon: 0, mercury: -0.2, venus: 0.2 }), 23.44).pairs).toEqual([
      { a: 'moon', b: 'mercury', kind: 'contraparallel', orb: 0.2 },
      { a: 'moon', b: 'venus', kind: 'parallel', orb: 0.2 },
      { a: 'mercury', b: 'venus', kind: 'contraparallel', orb: 0 },
    ]);
  });
  it('out of bounds: the magnitude exceeds the mean obliquity (23.50 against 23.4358 is out, 23.40 is in, an equal value is in); the Sun is left out', () => {
    const eps = 23.4358;
    const oob = (o: Record<string, number>) =>
      Object.fromEntries(
        findParallels(T, dec(o), eps).declinations.map((d) => [d.body, d.out_of_bounds]),
      );
    expect(oob({ moon: 23.5, mercury: -23.5, venus: 23.4, mars: 23.4358 })).toEqual({
      moon: true,
      mercury: true,
      venus: false,
      mars: false,
    });
    expect(oob({ sun: 23.5 })).toEqual({ sun: false });
  });
  it("lists the bodies in the pack's order, rounds the declination to 0.01 and never gives -0", () => {
    const r = findParallels(T, dec({ venus: -0.001, sun: 1.234, moon: -5.678 }), 23.44);
    expect(r.declinations.map((d) => [d.body, d.declination])).toEqual([
      ['sun', 1.23],
      ['moon', -5.68],
      ['venus', 0],
    ]);
    expect(Object.is(r.declinations[2]?.declination, -0)).toBe(false);
  });
});

const BIRTH = '2026-11-24T12:00:00Z';
/** A longitude and latitude that give this declination: on the ecliptic where it reaches, else at a solstice with the latitude found by bisection. */
function skyFor(declination: number, eps: number): { lon: number; lat: number } {
  const rad = Math.PI / 180;
  if (Math.abs(declination) <= eps)
    return {
      lon:
        (((Math.asin(Math.sin(declination * rad) / Math.sin(eps * rad)) / rad) % 360) + 360) % 360,
      lat: 0,
    };
  const lon = declination > 0 ? 90 : 270;
  let [lo, hi] = [-10, 10];
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (declinationOf(lon, mid, eps) < declination) lo = mid;
    else hi = mid;
  }
  return { lon, lat: (lo + hi) / 2 };
}
const natalOf = (p: ReturnType<typeof westernFacts>) =>
  p.natal as Extract<WesternNatal, { status: 'ok' }>;
function parallelsOf(
  script: Script,
  ids: readonly string[],
  opts: ProviderOptions = {},
  pack: Record<string, unknown> = {},
) {
  setEphemerisBackend(scripted(script));
  const p = westernFacts(
    {
      occurred_at: '2026-11-24T12:00:00Z',
      tz: 'UTC',
      birth: { datetime: BIRTH, tz: 'UTC', time_known: 'exact' },
    },
    { parallels: true, chart_data: { ...bodiesPack(ids), ...pack }, ...opts },
  );
  const r = natalOf(p).parallels;
  if (r?.status !== 'ok') throw new Error(JSON.stringify(r));
  return { ...r, payload: p };
}

describe('the block in a chart: the server fixture of 2026-11-24 12:00 UT (COMPUTED on the Swiss backend, placed by a scripted one)', () => {
  const eps = meanObliquity(julianDay(Date.parse(BIRTH)));
  const SWISS: Record<string, number> = {
    sun: -20.6011,
    moon: 25.1217,
    mercury: -13.7161,
    venus: -9.2205,
    mars: 13.6861,
    jupiter: 13.4208,
    saturn: 0.8419,
    uranus: 20.7497,
    neptune: -0.6073,
    pluto: -23.5236,
  };
  const ids = Object.keys(SWISS);
  const sky = Object.entries(SWISS).map(([k, d]) => [k, skyFor(d, eps)] as const);
  const script: Script = {
    lon: Object.fromEntries(sky.map(([k, v]) => [k, v.lon])),
    lat: Object.fromEntries(sky.map(([k, v]) => [k, v.lat])),
  };

  it('finds exactly these parallels and contraparallels, and these two bodies out of bounds (the Sun excluded)', () => {
    const r = parallelsOf(script, ids);
    expect(r.obliquity).toBe(23.4358);
    expect(r.orb).toBe(1);
    const key = (x: { a: string; b: string; kind: string }) => `${x.kind}:${x.a}-${x.b}`;
    expect(r.pairs.map(key).sort()).toEqual(
      [
        'parallel:mars-jupiter',
        'contraparallel:sun-uranus',
        'contraparallel:mercury-mars',
        'contraparallel:mercury-jupiter',
        'contraparallel:saturn-neptune',
      ].sort(),
    );
    // Each orb to 0.01 only (three of them sit within 0.0004 of a rounding edge: the fixture says so).
    const orb = (k: string) => r.pairs.find((x) => key(x) === k)?.orb ?? Number.NaN;
    expect(orb('parallel:mars-jupiter')).toBeCloseTo(0.2653, 1);
    expect(orb('contraparallel:sun-uranus')).toBeCloseTo(0.1486, 1);
    expect(orb('contraparallel:mercury-mars')).toBeCloseTo(0.03, 1);
    expect(orb('contraparallel:mercury-jupiter')).toBeCloseTo(0.2953, 1);
    expect(orb('contraparallel:saturn-neptune')).toBeCloseTo(0.2346, 1);
    expect(r.declinations.filter((d) => d.out_of_bounds).map((d) => d.body)).toEqual([
      'moon',
      'pluto',
    ]);
    for (const d of r.declinations)
      expect(d.declination, d.body).toBeCloseTo(SWISS[d.body] ?? Number.NaN, 2);
  });

  it('is the same in a sidereal zodiac: the ayanamsa is added back to the longitude', () => {
    const tropical = parallelsOf(script, ids);
    const sidereal = parallelsOf(script, ids, { zodiac: 'sidereal', ayanamsa: 'lahiri' });
    expect(sidereal.declinations).toEqual(tropical.declinations);
    expect(sidereal.pairs).toEqual(tropical.pairs);
    expect(sidereal.payload.options.zodiac).toBe('sidereal');
  });

  it('reads no place: it works with the place withheld and on a backend without houses', () => {
    expect(
      parallelsOf({ ...script, noHouses: true }, ids, { withhold_place: true }).pairs,
    ).toHaveLength(5);
  });

  it('a body the backend cannot place is listed with its reason; a body the chart does not show is simply not there', () => {
    const r = parallelsOf({ ...script, missing: { pluto: 'needs_data_files' } }, ids);
    expect(r.unavailable).toEqual([{ id: 'pluto', reason: 'needs_data_files' }]);
    expect(r.declinations.map((d) => d.body)).not.toContain('pluto');
    const fewer = parallelsOf(script, ids.slice(0, 9));
    expect(fewer.unavailable).toEqual([]);
    expect(fewer.declinations).toHaveLength(9);
  });

  it("the south node is the north node reversed: its declination is the other one's with the sign changed (a contraparallel at 0.00)", () => {
    const own = {
      './patterns.yaml': {
        parallels: {
          orb: 1,
          bodies: ['north_node', 'south_node'],
          out_of_bounds: { boundary: 'mean-obliquity', exclude: [] },
        },
      },
    };
    const r = parallelsOf({ lon: { true_node: 100 } }, ['north_node', 'south_node'], {}, own);
    const [n, s] = r.declinations;
    expect(n?.declination).toBeCloseTo(lonDecl(100, eps), 2);
    expect(s?.declination).toBeCloseTo(-(n?.declination ?? 0), 2);
    expect(r.pairs).toEqual([{ a: 'north_node', b: 'south_node', kind: 'contraparallel', orb: 0 }]);
  });

  it('is deterministic and records its pack note', () => {
    const a = parallelsOf(script, ids);
    expect(JSON.stringify(a.payload)).toBe(JSON.stringify(parallelsOf(script, ids).payload));
    expect(a.source).toBe(DEFAULT_WESTERN_PARALLELS.source);
    expect(a.source).toContain('secondary sources only');
    expect(a.payload.options).toMatchObject({ parallels: true });
    expect(astronomyEngineBackend.id).toBe('astronomy-engine');
  });
});

/** sin d = sin e sin l, latitude 0. */
const lonDecl = (lon: number, eps: number) =>
  (Math.asin(Math.sin((eps * Math.PI) / 180) * Math.sin((lon * Math.PI) / 180)) * 180) / Math.PI;
