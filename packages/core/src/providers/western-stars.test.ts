// The fixed-star block of the Western chart (SPEC §12.4, MM.4b fixed stars): a scripted ephemeris backend with a star function stands in for the
// Swiss one, so a conjunction can be built exactly. The six star positions below are COMPUTED with the Swiss library at JD 2451545.0 (2000-01-01 12:00 UT,
// ecliptic of date, from docs/handoffs/mm-4b-status.md section 5): they are not published values, and a test that uses one says so in its name. Every other star
// position is SYNTHETIC (an invented number, placed far from the planets of the test). The byte-identity proof with the block off is western-blocks-off.test.ts.
import { afterEach, describe, expect, it } from 'vitest';
import { ChartError } from './chart.js';
import {
  degradedBackend,
  type EphemerisBackend,
  setEphemerisBackend,
  type UnavailableReason,
} from './ephemeris.js';
import { westernAstrologyProvider } from './registry.js';
import type { ProviderOptions } from './types.js';
import {
  resolveWesternOptions,
  type WesternNatal,
  type WesternPayload,
  westernFacts,
} from './western.js';
import { bodiesPack, born, chartInput, type Script, scripted } from './western-blocks-test-util.js';
import { findStarConjunctions, type StarPoint, signedDifference } from './western-stars.js';

afterEach(() => setEphemerisBackend(null));

type Pos = { lon: number; lat?: number; mag?: number };
/** Computed with `fixstar2_ut` at JD 2451545.0, ecliptic of date: computed, not a published value (mm-4b-status.md section 5). */
const COMPUTED: Record<string, Pos> = {
  'Regulus,alLeo': { lon: 149.82904, lat: 0.464813, mag: 1.4 },
  'Spica,alVir': { lon: 203.836145, lat: -2.054285, mag: 0.97 },
  'Algol,bePer': { lon: 56.168193, lat: 22.430076, mag: 2.12 },
  'Aldebaran,alTau': { lon: 69.79032, lat: -5.467602, mag: 0.86 },
  'Antares,alSco': { lon: 249.753425, lat: -4.569717, mag: 0.91 },
  'Sirius,alCMa': { lon: 104.085307, lat: -39.605066, mag: -1.46 },
};
/** Synthetic: invented longitudes 292 to 319 (not star positions) for the other stars the two built-in sets name, away from every planet the tests place. */
const SYNTHETIC: Record<string, Pos> = Object.fromEntries(
  [
    'Fomalhaut,alPsA',
    'Alcyone,etTau',
    'Capella,alAur',
    'Procyon,alCMi',
    'Alkaid,etUMa',
    'Algorab,deCrv',
    'Arcturus,alBoo',
    'Alphecca,alCrB',
    'Vega,alLyr',
    'Deneb Algedi,deCap',
  ].map((lib, i) => [lib, { lon: 292 + i * 3, lat: 0.5, mag: 2 }]),
);
const TABLE: Record<string, Pos> = { ...COMPUTED, ...SYNTHETIC };

type Spy = { calls: { star: string; jd: number; ayanamsa: unknown }[] };
/** A scripted backend with a star function: `file: false` is a Swiss backend with no `sefstars.txt` (every star answers needs_data_files). */
function withStars(
  script: Script,
  opts: {
    table?: Record<string, Pos>;
    file?: boolean;
    answer?: Record<string, UnavailableReason | 'ok'>;
  } = {},
): EphemerisBackend & Spy {
  const base = scripted(script);
  const spy: Spy = { calls: [] };
  return {
    ...base,
    ...spy,
    star(q) {
      spy.calls.push({ star: q.star, jd: q.jd, ayanamsa: q.ayanamsa });
      const say = opts.answer?.[q.star];
      if (opts.file === false) return { ok: false, reason: 'needs_data_files' };
      if (say && say !== 'ok') return { ok: false, reason: say };
      const r = (opts.table ?? TABLE)[q.star];
      if (!r) return { ok: false, reason: 'error' };
      return {
        ok: true,
        lon: r.lon,
        lat: r.lat ?? 0,
        mag: r.mag ?? 2,
        mode: 'swieph',
      };
    },
  };
}

const PLANETS = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'];
/** Seven planets parked at longitudes no star of the tests is near (13, 40, 190, 230, 270, 280, 330): a body moved onto a star is the one under test. */
const PARKED: Script['lon'] = {
  sun: 13,
  moon: 40,
  mercury: 190,
  venus: 230,
  mars: 270,
  jupiter: 280,
  saturn: 330,
};
const chart = (
  lon: Script['lon'],
  o: ProviderOptions = { fixed_stars: true },
  backend: (s: Script) => EphemerisBackend = (s) => withStars(s),
  extra: Record<string, unknown> = {},
): WesternPayload => {
  setEphemerisBackend(backend({ lon: { ...PARKED, ...lon }, asc: 100 }));
  return westernFacts(chartInput(born(51.5)), {
    chart_data: { ...bodiesPack([...PLANETS, 'asc']), ...extra },
    ...o,
  });
};
const natal = (p: WesternPayload) => p.natal as Extract<WesternNatal, { status: 'ok' }>;
const block = (p: WesternPayload) => {
  const b = natal(p).fixed_stars;
  if (b?.status !== 'ok') throw new Error(`the block is not ok: ${JSON.stringify(b)}`);
  return b;
};
const r2 = (x: number) => Math.round(x * 100) / 100;
/** A user pack with its own star table (a test pack: every number invented). */
const stars = (over: Record<string, unknown>) => ({
  './fixed-stars.yaml': { source: 'A test pack.', ...over },
});

describe('the conjunction (the star positions are computed, not a published value; the planets are scripted)', () => {
  it('finds a body within the orb of a royal star, with the star position, the signed difference and the class (computed, not a published value)', () => {
    const b = block(chart({ mars: 149.83 + 1 }));
    expect(b).toMatchObject({ star_set: 'royal', orb_row: 'robson-1923' });
    expect(b.conjunctions).toEqual([
      {
        star: 'regulus',
        body: 'mars',
        longitude: 149.83,
        latitude: 0.46,
        sign: 'leo',
        degree: 29.83,
        difference: 1,
        orb: 1,
        magnitude_class: 1,
        mag: 1.4,
      },
    ]);
    expect(b.orbs).toEqual({ '1': 7.5, '2': 5.5, '3': 3.6667, '4': 1.5 });
    expect(b.unavailable).toEqual([]);
    expect(b.source).toMatch(/sefstars/);
  });

  it('does not find a body outside the orb, and a body ahead and a body behind a star have differences of opposite sign (computed, not a published value)', () => {
    expect(block(chart({ mars: 149.83 + 7.51 })).conjunctions).toEqual([]);
    const both = block(chart({ mars: 149.83 + 3, venus: 149.83 - 4 })).conjunctions;
    expect(both.map((c) => [c.body, c.difference])).toEqual([
      ['venus', -4],
      ['mars', 3],
    ]); // the order of the chart's own body list, not of the sign of the difference
  });

  it('uses the orb of each magnitude class, inclusive, on the 0.01 values the chart shows: class 1 7.5, class 2 5.5, class 3 3.6667 (a miss at 3.67), computed, not a published value', () => {
    const at = (lib: string) => r2((TABLE[lib] as Pos).lon);
    const hit = (set: string, star: string, lib: string, d: number) =>
      block(chart({ mars: at(lib) + d }, { fixed_stars: true, star_set: set })).conjunctions.filter(
        (c) => c.star === star,
      ).length;
    // class 1: Regulus (royal)
    expect([7.49, 7.5, 7.51].map((d) => hit('royal', 'regulus', 'Regulus,alLeo', d))).toEqual([
      1, 1, 0,
    ]);
    // class 2: Algol (behenian), V 2.12
    expect([5.49, 5.5, 5.51].map((d) => hit('behenian', 'algol', 'Algol,bePer', d))).toEqual([
      1, 1, 0,
    ]);
    // class 3: Alcyone (behenian), synthetic position: 3 deg 40 min is 3.6667, so 3.66 is in and 3.67 is out
    expect(
      [3.65, 3.66, 3.67, 3.68].map((d) => hit('behenian', 'alcyone', 'Alcyone,etTau', d)),
    ).toEqual([1, 1, 0, 0]);
    // the same on the other side of the star
    expect([-7.5, -7.51].map((d) => hit('royal', 'regulus', 'Regulus,alLeo', d))).toEqual([1, 0]);
  });

  it('uses the orb of class 4 (1.5 degrees) for a star of a user pack, and the orb row of the pack (a synthetic star)', () => {
    const pack = stars({
      stars: [{ id: 'faint', lib: 'Faintone,alTau', v: 3.6, class: 4, names: { en: 'Faint' } }],
      star_sets: [{ id: 'mine', default: true, names: { en: 'Mine' }, stars: ['faint'] }],
    });
    const table = { ...TABLE, 'Faintone,alTau': { lon: 100, lat: 0, mag: 3.6 } };
    const run = (d: number) =>
      block(chart({ mars: 100 + d }, { fixed_stars: true }, (s) => withStars(s, { table }), pack))
        .conjunctions.length;
    expect([1.49, 1.5, 1.51].map(run)).toEqual([1, 1, 0]);
    // a pack that widens the row changes the orb: the orbs are pack data
    const wide = stars({
      ...pack['./fixed-stars.yaml'],
      star_orbs: [{ id: 'wide', default: true, names: { en: 'Wide' }, orbs: { 4: 10 } }],
    });
    const w = block(
      chart({ mars: 108 }, { fixed_stars: true }, (s) => withStars(s, { table }), wide),
    );
    expect(w.orb_row).toBe('wide');
    expect(w.conjunctions.map((c) => c.orb)).toEqual([8]);
  });

  it('wraps around 0 and 360: a body at 2 degrees and a star at 359.5 are 2.5 apart, positive; the other way round is negative (synthetic stars)', () => {
    const pack = stars({
      stars: [
        { id: 'west', lib: 'Westwrap,alTau', v: 1, class: 1, names: { en: 'West' } },
        { id: 'east', lib: 'Eastwrap,alTau', v: 1, class: 1, names: { en: 'East' } },
      ],
      star_sets: [{ id: 'wrap', default: true, names: { en: 'Wrap' }, stars: ['west', 'east'] }],
    });
    const table = { 'Westwrap,alTau': { lon: 359.5 }, 'Eastwrap,alTau': { lon: 0.5 } };
    const b = block(
      chart({ mars: 2, venus: 358 }, { fixed_stars: true }, (s) => withStars(s, { table }), pack),
    );
    expect(b.conjunctions.map((c) => [c.star, c.body, c.difference, c.orb])).toEqual([
      ['west', 'venus', -1.5, 1.5],
      ['west', 'mars', 2.5, 2.5],
      ['east', 'venus', -2.5, 2.5],
      ['east', 'mars', 1.5, 1.5],
    ]);
    expect(signedDifference(359.9, 0.1)).toBe(-0.2);
    expect(signedDifference(0.1, 359.9)).toBe(0.2);
    expect(signedDifference(10, 10)).toBe(0);
    expect(Object.is(signedDifference(10, 10), 0)).toBe(true); // never -0: the payload is compared with isDeepStrictEqual
  });

  it('counts the bodies of the natal list, the nodes included, and not the angles or the cusps', () => {
    // The Ascendant is on Regulus, the north node opposite it (so the south node is on it too): the south node counts, the Ascendant does not.
    setEphemerisBackend(withStars({ lon: { ...PARKED, true_node: 329.83 }, asc: 149.83 }));
    const p = westernFacts(chartInput(born(51.5)), {
      fixed_stars: true,
      chart_data: bodiesPack([...PLANETS, 'north_node', 'south_node', 'asc', 'mc']),
    });
    expect(natal(p).angles.find((a) => a.body === 'asc')?.longitude).toBe(149.83);
    expect(block(p).conjunctions.map((c) => [c.star, c.body, c.difference])).toEqual([
      ['regulus', 'south_node', 0],
    ]);
  });

  it('a body that the chart does not show has no row, and a body the backend could not place is not a conjunction', () => {
    const p = chart({ mars: 149.83 }, { fixed_stars: true }, (s) =>
      withStars({ ...s, missing: { mars: 'needs_data_files' } }),
    );
    expect(block(p).conjunctions).toEqual([]);
    expect(natal(p).unavailable).toEqual([{ id: 'mars', reason: 'needs_data_files' }]);
  });
});

describe('the star sets and the star lookup', () => {
  it('looks up the four royal stars by default, at the birth instant, in the tropical zodiac, by their library name string', () => {
    setEphemerisBackend(null);
    const be = withStars({ lon: PARKED });
    setEphemerisBackend(be);
    const p = westernFacts(chartInput(born(51.5)), {
      fixed_stars: true,
      chart_data: bodiesPack(PLANETS),
    });
    expect(be.calls.map((c) => c.star)).toEqual([
      'Aldebaran,alTau',
      'Regulus,alLeo',
      'Antares,alSco',
      'Fomalhaut,alPsA',
    ]);
    for (const c of be.calls) expect(c).toMatchObject({ jd: 2451545, ayanamsa: null });
    expect(p.options).toMatchObject({ fixed_stars: true, star_set: 'royal' });
    expect(p.labels.star_set).toMatchObject({ en: expect.stringContaining('Royal') });
    expect(Object.keys(p.labels.stars ?? {})).toEqual([
      'aldebaran',
      'regulus',
      'antares',
      'fomalhaut',
    ]);
    // the data a star answer used is recorded in the block; the modes of the chart (and so the frame note of every render) do not change
    expect(block(p).modes).toEqual(['swieph']);
    expect(p.ephemeris.modes).not.toContain('swieph');
  });

  it('looks up the fifteen behenian stars for star_set behenian, and finds Algol and Spica (computed, not a published value)', () => {
    const be = withStars({ lon: { ...PARKED, mars: 56.17 + 1, venus: 203.84 - 2 } });
    setEphemerisBackend(be);
    const p = westernFacts(chartInput(born(51.5)), {
      fixed_stars: true,
      star_set: 'behenian',
      chart_data: bodiesPack(PLANETS),
    });
    expect(be.calls).toHaveLength(15);
    expect(new Set(be.calls.map((c) => c.star)).size).toBe(15);
    const b = block(p);
    expect(b.star_set).toBe('behenian');
    expect(b.conjunctions.map((c) => [c.star, c.body, c.difference])).toEqual([
      ['algol', 'mars', 1],
      ['spica', 'venus', -2],
    ]);
    expect(Object.keys(p.labels.stars ?? {})).toHaveLength(15);
  });

  it('refuses a star set the pack does not hold as OPTION_INVALID, while the block is on; with the block off the key counts for nothing', () => {
    setEphemerisBackend(withStars({ lon: PARKED }));
    for (const star_set of ['nope', 'Royal', '', '__proto__'])
      expect(() => westernFacts(chartInput(), { fixed_stars: true, star_set }), star_set).toThrow(
        expect.objectContaining({ code: 'OPTION_INVALID' }),
      );
    expect(() => westernFacts(chartInput(), { fixed_stars: true, star_set: 7 as never })).toThrow(
      ChartError,
    );
    expect(() => westernFacts(chartInput(), { fixed_stars: 'yes' as never })).toThrow(
      expect.objectContaining({ code: 'OPTION_INVALID' }),
    );
    expect(() => westernFacts(chartInput(), { star_set: 'nope' })).not.toThrow();
    expect(() =>
      westernFacts(chartInput(), { fixed_stars: false, star_set: 'nope' }),
    ).not.toThrow();
  });

  it('an unavailable star of a set is listed with its reason and the others are still searched (a backend that answers error for one)', () => {
    const p = chart({ mars: 149.83 }, { fixed_stars: true }, (s) =>
      withStars(s, { answer: { 'Antares,alSco': 'out_of_range', 'Fomalhaut,alPsA': 'error' } }),
    );
    const b = block(p);
    expect(b.conjunctions.map((c) => c.star)).toEqual(['regulus']);
    expect(b.unavailable).toEqual([
      { id: 'antares', reason: 'out_of_range' },
      { id: 'fomalhaut', reason: 'error' },
    ]);
  });
});

describe('the block is unavailable, with a payload reason and never a thrown error, in three states', () => {
  const state = (p: WesternPayload) => natal(p).fixed_stars;

  it('needs_data_files when the star file is absent: one answer makes the whole block unavailable, with no partial row (Spica answers, as the C library does without the file)', () => {
    const absent = chart({ mars: 149.83 }, { fixed_stars: true }, (s) =>
      withStars(s, { file: false }),
    );
    expect(state(absent)).toEqual({ status: 'unavailable', reason: 'needs_data_files' });
    // A library that answers Spica without the file (the C library holds her built-in) and refuses the rest: Spica is asked first and must not be shown.
    const pair = stars({
      stars: [
        { id: 'spica', lib: 'Spica,alVir', v: 0.97, class: 1, names: { en: 'Spica' } },
        { id: 'regulus', lib: 'Regulus,alLeo', v: 1.4, class: 1, names: { en: 'Regulus' } },
      ],
      star_sets: [
        { id: 'pair', default: true, names: { en: 'Pair' }, stars: ['spica', 'regulus'] },
      ],
    });
    const some = chart(
      { mars: 203.84 },
      { fixed_stars: true },
      (s) => withStars(s, { answer: { 'Regulus,alLeo': 'needs_data_files' } }),
      pair,
    );
    expect(state(some)).toEqual({ status: 'unavailable', reason: 'needs_data_files' });
    // the rest of the chart is whole
    expect(natal(some).bodies.length).toBe(PLANETS.length);
  });

  it('unsupported on a backend with no star function (the astronomy fallback)', () => {
    setEphemerisBackend(null);
    const p = westernFacts(chartInput(born(51.5)), {
      fixed_stars: true,
      chart_data: bodiesPack(['sun', 'moon']),
    });
    expect(state(p)).toEqual({ status: 'unavailable', reason: 'unsupported' });
    expect(p.options).toMatchObject({ fixed_stars: true, star_set: 'royal' });
  });

  it('unsupported in a sidereal zodiac, and the star function is not called there', () => {
    const be = withStars({ lon: PARKED });
    setEphemerisBackend(be);
    const p = westernFacts(chartInput(born(51.5)), {
      fixed_stars: true,
      zodiac: 'sidereal',
      chart_data: bodiesPack(PLANETS),
    });
    expect(state(p)).toEqual({ status: 'unavailable', reason: 'unsupported' });
    expect(be.calls).toEqual([]);
    expect(natal(p).bodies.length).toBe(PLANETS.length); // the sidereal chart itself is whole
  });

  it('ephemeris_not_loaded when the Swiss module did not load (the astronomy fallback with its reason)', () => {
    setEphemerisBackend(degradedBackend('module_not_found'));
    const p = westernFacts(chartInput(born(51.5)), {
      fixed_stars: true,
      chart_data: bodiesPack(['sun', 'moon']),
    });
    expect(state(p)).toEqual({ status: 'unavailable', reason: 'ephemeris_not_loaded' });
  });

  it('needs no place: the block is the same with the birth place withheld and with no place', () => {
    const lon = { mars: 149.83 + 2 };
    const full = block(chart(lon)).conjunctions;
    const withheld = block(chart(lon, { fixed_stars: true, withhold_place: true })).conjunctions;
    setEphemerisBackend(withStars({ lon: { ...PARKED, ...lon } }));
    const noPlace = westernFacts(chartInput(born()), {
      fixed_stars: true,
      chart_data: bodiesPack(PLANETS),
    });
    expect(withheld).toEqual(full);
    expect(block(noPlace).conjunctions).toEqual(full);
    expect(natal(noPlace).houses).toMatchObject({
      status: 'unavailable',
      reason: 'location_required',
    });
  });

  it('is not computed when the birth time is unknown (no natal chart at all, so no block)', () => {
    setEphemerisBackend(withStars({ lon: PARKED }));
    const p = westernFacts(chartInput({ ...born(51.5), time_known: 'unknown' }), {
      fixed_stars: true,
    });
    expect(p.natal).toEqual({ status: 'not_computable', reason: 'BIRTH_TIME_UNKNOWN' });
  });
});

describe('the block is absent while off, and the options and the cache key follow the other blocks', () => {
  const sky = { lon: { ...PARKED, mars: 150 } };
  const run = (o: ProviderOptions) => {
    setEphemerisBackend(withStars(sky));
    return westernFacts(chartInput(), { chart_data: bodiesPack(PLANETS), ...o });
  };
  const key = (o: ProviderOptions) => westernAstrologyProvider.cacheKey(chartInput(), o);

  it('has no fixed_stars key, no option, no label, and a byte-identical payload while off, however the off options are written', () => {
    const plain = JSON.stringify(run({}));
    for (const o of [
      { fixed_stars: false },
      { star_set: 'behenian' },
      { fixed_stars: false, star_set: 'behenian' },
    ])
      expect(JSON.stringify(run(o)), JSON.stringify(o)).toBe(plain);
    expect(plain).not.toContain('fixed_stars');
    expect(plain).not.toContain('star_set');
    expect(plain).not.toContain('"stars"');
    expect(Object.keys(resolveWesternOptions({ fixed_stars: false }))).toEqual(
      Object.keys(resolveWesternOptions({})),
    );
  });

  it('does not change the cache key while off, and changes it with the block, the set, and the table of the pack only while on', () => {
    const K0 = key({});
    for (const o of [
      { fixed_stars: false },
      { star_set: 'behenian' },
      { fixed_stars: false, star_set: 'behenian' },
    ])
      expect(key(o), JSON.stringify(o)).toBe(K0);
    expect(K0).not.toContain('fixed_stars');
    const on = key({ fixed_stars: true });
    const keys = [
      on,
      key({ fixed_stars: true, star_set: 'behenian' }),
      key({ fixed_stars: true, lots: true }),
      key({ lots: true }),
    ];
    expect(new Set([K0, ...keys]).size).toBe(keys.length + 1);
    expect(key({ fixed_stars: true, star_set: 'royal' })).toBe(on); // the default written out
    // the table is hashed only while on
    const a = stars({
      stars: [{ id: 'x', lib: 'Xstar,alTau', v: 1, class: 1, names: { en: 'X' } }],
      star_sets: [{ id: 's', default: true, names: { en: 'S' }, stars: ['x'] }],
    });
    const b = stars({
      stars: [{ id: 'x', lib: 'Xstar,alTau', v: 1, class: 2, names: { en: 'X' } }],
      star_sets: [{ id: 's', default: true, names: { en: 'S' }, stars: ['x'] }],
    });
    const k = (data: Record<string, unknown>, o: ProviderOptions) =>
      key({ chart_data: data, chart_pack: 'mine@1.0.0', ...o });
    expect(k(a, {})).toBe(k(b, {}));
    expect(k(a, { lots: true })).toBe(k(b, { lots: true }));
    expect(k(a, { fixed_stars: true })).not.toBe(k(b, { fixed_stars: true }));
  });

  it('changes with the presence of the star file only while the block is on (the file is not in the backend file list, so a chart without the block keeps its key)', () => {
    const keyWith = (be: EphemerisBackend, o: ProviderOptions) => {
      setEphemerisBackend(be);
      return key(o);
    };
    const present = withStars(sky);
    const absent = withStars(sky, { file: false });
    expect(keyWith(present, { fixed_stars: true })).not.toBe(
      keyWith(absent, { fixed_stars: true }),
    );
    expect(keyWith(present, {})).toBe(keyWith(absent, {}));
    expect(keyWith(present, { lots: true })).toBe(keyWith(absent, { lots: true }));
    // a backend with no star function, and a sidereal chart: a key, not a throw, and the same whatever the file
    expect(keyWith(scripted(sky), { fixed_stars: true })).toEqual(expect.any(String));
    expect(keyWith(present, { fixed_stars: true, zodiac: 'sidereal' })).toBe(
      keyWith(absent, { fixed_stars: true, zodiac: 'sidereal' }),
    );
    const throwing = {
      ...withStars(sky),
      star: () => {
        throw new Error('boom');
      },
    };
    expect(() => keyWith(throwing, { fixed_stars: true })).not.toThrow();
  });

  it('adds fixed_stars and star_set to the resolved options only while on, after the other blocks (the order of the key)', () => {
    expect(resolveWesternOptions({ fixed_stars: true })).toMatchObject({
      fixed_stars: true,
      star_set: 'royal',
    });
    const keys = Object.keys(
      resolveWesternOptions({ fixed_stars: true, parallels: true, patterns: true, lots: true }),
    );
    expect(keys.slice(-7)).toEqual([
      'lots',
      'lot_set',
      'sect_rule',
      'patterns',
      'parallels',
      'fixed_stars',
      'star_set',
    ]);
  });

  it('is a key, not a throw, for a star set the compute will refuse', () => {
    expect(() => key({ fixed_stars: true, star_set: 'nope' })).not.toThrow();
    expect(key({ fixed_stars: true, star_set: 'nope' })).not.toBe(key({}));
  });

  it('is the same payload and the same cache key on every run with the block on (determinism)', () => {
    const a = JSON.stringify(run({ fixed_stars: true, star_set: 'behenian' }));
    const b = JSON.stringify(run({ fixed_stars: true, star_set: 'behenian' }));
    expect(a).toBe(b);
    expect(key({ fixed_stars: true })).toBe(key({ fixed_stars: true }));
  });
});

describe('the arithmetic (pure)', () => {
  const star = (over: Partial<StarPoint> = {}): StarPoint => ({
    id: 's',
    longitude: 100,
    latitude: 0,
    mag: 1,
    magnitude_class: 1,
    ...over,
  });
  it('is inclusive at the orb, skips a class the orb row has no value for, and keeps the order of the stars and then of the bodies', () => {
    const orbs = { '1': 7.5, '2': 5.5 };
    const bodies = [
      { body: 'a', longitude: 107.5 },
      { body: 'b', longitude: 92.5 },
      { body: 'c', longitude: 107.51 },
    ];
    expect(findStarConjunctions([star()], bodies, orbs).map((c) => c.body)).toEqual(['a', 'b']);
    expect(findStarConjunctions([star({ magnitude_class: 3 })], bodies, orbs)).toEqual([]);
    expect(
      findStarConjunctions(
        [star({ id: 'x' }), star({ id: 'y', longitude: 107 })],
        [{ body: 'a', longitude: 104 }],
        orbs,
      ).map((c) => c.star),
    ).toEqual(['x', 'y']);
  });
});
