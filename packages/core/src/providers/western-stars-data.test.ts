// The pack file of the fixed-star block (SPEC §12.8, MM.4b fixed stars): `fixed-stars.yaml` of the built-in `western-astrology` pack, the reader that takes
// it (and the built-in copy in western-defaults.ts), and the hostile-input checks of the loader (ADR-0042 L3/L4 style). A library name string reaches a native
// library, so the pattern is tested against a list of strings that must be refused.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { BUILTIN, loadChartPack, REPO } from './chart-data-test-util.js';
import { type EphemerisBackend, setEphemerisBackend } from './ephemeris.js';
import { type WesternNatal, westernFacts } from './western.js';
import { bodiesPack, chartInput, scripted } from './western-blocks-test-util.js';
import { parseWesternBlocks, parseWesternData, westernDataProblems } from './western-data.js';
import { DEFAULT_WESTERN_DATA, DEFAULT_WESTERN_STARS } from './western-defaults.js';

afterEach(() => setEphemerisBackend(null));

const dir = BUILTIN('western-astrology');
const yaml = (f: string) => parse(readFileSync(join(dir, f), 'utf8')) as Record<string, unknown>;
const three = () => ({
  './aspects.yaml': yaml('aspects.yaml'),
  './orbs.yaml': yaml('orbs.yaml'),
  './bodies.yaml': yaml('bodies.yaml'),
});
const withStarsFile = () => ({ ...three(), './fixed-stars.yaml': yaml('fixed-stars.yaml') });

describe('the built-in pack with fixed-stars.yaml', () => {
  it('is valid, and the built-in copy is exactly what the reader makes of the YAML (edit both together); the three old sections are what they were', () => {
    expect(westernDataProblems(withStarsFile())).toEqual([]);
    const data = parseWesternData(withStarsFile());
    expect(data).toEqual(DEFAULT_WESTERN_DATA); // applying the built-in pack changes nothing
    expect(parseWesternBlocks(withStarsFile(), data, { fixed_stars: true }).fixed_stars).toEqual(
      DEFAULT_WESTERN_STARS,
    );
    expect(yaml('method.yaml').version).toBe('1.0.0');
  });

  it('is read only while the block is on', () => {
    const data = parseWesternData(withStarsFile());
    for (const on of [{}, { fixed_stars: false }, { fixed_stars: 'yes' }])
      expect(parseWesternBlocks(withStarsFile(), data, on)).toEqual({});
  });

  it('loads through the installer like a user pack with zero warnings, and the chart with the block on is the chart of the built-in copy', async () => {
    const pack = await loadChartPack(dir);
    expect(pack.ref).toBe('western-astrology@1.0.0');
    expect(pack.warnings).toEqual([]);
    expect(westernDataProblems(pack.data)).toEqual([]);
    const star: EphemerisBackend = {
      ...scripted({ lon: { sun: 150.5, moon: 70 } }),
      star: (q) => ({
        ok: true,
        lon: q.star.startsWith('Regulus') ? 149.83 : q.star.startsWith('Aldebaran') ? 69.79 : 20,
        lat: 0,
        mag: 1,
        mode: 'swieph',
      }),
    };
    setEphemerisBackend(star);
    const run = (chart_data?: Record<string, unknown>) =>
      westernFacts(chartInput(), {
        fixed_stars: true,
        chart_pack: pack.ref,
        chart_data: chart_data
          ? { ...chart_data, ...bodiesPack(['sun', 'moon']) }
          : bodiesPack(['sun', 'moon']),
      }).natal as Extract<WesternNatal, { status: 'ok' }>;
    const fromPack = run(pack.data);
    const fromCode = run(undefined); // the built-in copy: no fixed-stars.yaml in the data
    expect(fromPack.fixed_stars).toEqual(fromCode.fixed_stars);
    expect(JSON.stringify(fromPack.fixed_stars)).toContain('"star":"regulus"');
  });

  it('a pack that gives fixed-stars.yaml in part keeps the built-in rows of the rest, and several packs coexist', () => {
    const setsOnly = {
      './fixed-stars.yaml': {
        source: 'Mine.',
        star_sets: [
          { id: 'mine', default: true, names: { en: 'Mine' }, stars: ['regulus', 'spica'] },
        ],
      },
    };
    expect(westernDataProblems(setsOnly)).toEqual([]);
    const t = parseWesternBlocks(setsOnly, parseWesternData(setsOnly), {
      fixed_stars: true,
    }).fixed_stars;
    expect(t?.star_sets.map((x) => x.id)).toEqual(['mine']);
    expect(t?.stars).toEqual(DEFAULT_WESTERN_STARS.stars); // the pack gave none
    expect(t?.star_orbs).toEqual(DEFAULT_WESTERN_STARS.star_orbs);
    expect(t?.source).toBe('Mine.');
    const none = { './orbs.yaml': three()['./orbs.yaml'] };
    expect(
      parseWesternBlocks(none, parseWesternData(none), { fixed_stars: true }).fixed_stars,
    ).toEqual(DEFAULT_WESTERN_STARS);
  });
});

const good = { id: 'x', lib: 'Xstar,alTau', v: 1, class: 1, names: { en: 'X' } };
const goodSet = { id: 's', default: true, names: { en: 'S' }, stars: ['x'] };
/** The problems of a `fixed-stars.yaml` made of a good one-star table with these keys laid over it. */
const problems = (over: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  westernDataProblems({
    './fixed-stars.yaml': { source: 'T.', stars: [good], star_sets: [goodSet], ...over },
    ...extra,
  });
const star = (over: Record<string, unknown>) => ({ ...good, ...over });

describe('hostile input: a bad table is refused by the loader, and a chart that reads it is CHART_DATA_INVALID', () => {
  it('accepts the good baseline and its edges: 64 stars, a name of 32 characters, a nomenclature of 2 and of 8 characters', () => {
    expect(problems({})).toEqual([]);
    const many = Array.from({ length: 64 }, (_, i) =>
      star({ id: `s${i}`, lib: `Star ${i},alTau` }),
    );
    expect(problems({ stars: many, star_sets: [{ ...goodSet, stars: ['s0'] }] })).toEqual([]);
    for (const lib of [
      'A,ab',
      `A${'b'.repeat(31)},alTau`,
      'Xstar,12345678',
      'Deneb Algedi,deCap',
      'Two  Spaces,alTau',
      'A1 2,Ab',
    ])
      expect(problems({ stars: [star({ lib })], star_sets: [goodSet] }), lib).toEqual([]);
  });

  it('refuses a library name string that is not a letter, up to 31 letters, digits or spaces, a comma and 2 to 8 letters or digits', () => {
    const refused = [
      '',
      ',',
      'Xstar',
      'Xstar,',
      ',alTau',
      'Xstar,a', // a nomenclature of 1
      'Xstar,abcdefghi', // 9
      'Xstar,al Tau', // a space in the nomenclature
      'Xstar,al-Tau',
      `A${'b'.repeat(32)},alTau`, // a name of 33
      '1star,alTau', // does not start with a letter
      ' Xstar,alTau',
      'Xstar,alTau,al', // two commas
      'Xstar,alTau\n',
      'Xstar\n,alTau',
      'Xstar;ls,alTau',
      'Xstar|x,alTau',
      'Xstar/../x,alTau',
      '../x,alTau',
      'X"star,alTau',
      "X'star,alTau",
      'X$(id),alTau',
      'Xstar\0,alTau',
      'Régulus,alLeo',
      'Xstar,alTäu',
      'X‮star,alTau', // a bidi override
    ];
    for (const lib of refused)
      expect(
        problems({ stars: [star({ lib })], star_sets: [goodSet] }),
        JSON.stringify(lib),
      ).not.toEqual([]);
    for (const lib of [7, null, undefined, {}, ['Xstar,alTau'], true])
      expect(problems({ stars: [star({ lib })], star_sets: [goodSet] }), String(lib)).not.toEqual(
        [],
      );
  });

  it('never hands a refused name to the library: the chart is refused before the star function is asked', () => {
    const calls: string[] = [];
    setEphemerisBackend({
      ...scripted({ lon: { sun: 10 } }),
      star: (q) => {
        calls.push(q.star);
        return { ok: false, reason: 'error' };
      },
    });
    const bad = {
      './fixed-stars.yaml': {
        source: 'T.',
        stars: [star({ lib: 'X;rm -rf,alTau' })],
        star_sets: [goodSet],
      },
    };
    expect(() =>
      westernFacts(chartInput(), {
        fixed_stars: true,
        chart_data: { ...bodiesPack(['sun']), ...bad },
      }),
    ).toThrow(expect.objectContaining({ code: 'CHART_DATA_INVALID' }));
    expect(calls).toEqual([]);
  });

  it('refuses more than 64 star rows, in one file or in all', () => {
    const rows = (n: number, from = 0) =>
      Array.from({ length: n }, (_, i) =>
        star({ id: `s${from + i}`, lib: `Star ${from + i},alTau` }),
      );
    const sets = [{ ...goodSet, stars: ['s0'] }];
    expect(problems({ stars: rows(65), star_sets: sets })).not.toEqual([]);
    expect(problems({ stars: rows(100_000), star_sets: sets })).not.toEqual([]);
    const two = {
      './a.yaml': { stars: rows(40) },
      './b.yaml': { stars: rows(40, 40), star_sets: sets, star_orbs: undefined },
    };
    expect(westernDataProblems(two)).not.toEqual([]);
    // the number of problems stays small (one line per kind per file), however large the table
    expect(problems({ stars: rows(100_000), star_sets: sets }).length).toBeLessThan(5);
  });

  it('refuses a reserved key anywhere in the file, and a chart that reads the pack is CHART_DATA_INVALID', () => {
    for (const key of ['__proto__', 'constructor', 'prototype']) {
      const files = {
        './fixed-stars.yaml': JSON.parse(
          `{"source":"T.","stars":[{"id":"x","lib":"Xstar,alTau","v":1,"class":1,"names":{"en":"X"},"${key}":{"a":1}}],"star_sets":[{"id":"s","default":true,"names":{"en":"S"},"stars":["x"]}]}`,
        ),
      };
      expect(westernDataProblems(files), key).not.toEqual([]);
      setEphemerisBackend(scripted({ lon: { sun: 10 } }));
      expect(
        () =>
          westernFacts(chartInput(), {
            fixed_stars: true,
            chart_data: { ...bodiesPack(['sun']), ...files },
          }),
        key,
      ).toThrow(expect.objectContaining({ code: 'CHART_DATA_INVALID' }));
    }
  });

  it('refuses a bad id, a repeated id or library name, a bad V magnitude, a bad class and bad names', () => {
    const refusedRows = [
      star({ id: 'Bad Id' }),
      star({ id: '1x' }),
      star({ id: '' }),
      star({ id: `a${'b'.repeat(32)}` }),
      star({ id: 7 }),
      star({ v: 'x' }),
      star({ v: Number.NaN }),
      star({ v: Number.POSITIVE_INFINITY }),
      star({ v: -5.01 }),
      star({ v: 25.01 }),
      star({ v: undefined }),
      star({ class: 0 }),
      star({ class: 10 }),
      star({ class: 1.5 }),
      star({ class: '1' }),
      star({ class: undefined }),
      star({ names: undefined }),
      star({ names: {} }),
      star({ names: { en: '' } }),
      star({ names: { en: 'a|b' } }),
      star({ names: { en: 'a\nb' } }),
      star({ names: { 'not a locale': 'X' } }),
      star({ names: { en: 'x'.repeat(201) } }),
      'not a row',
      null,
      [],
    ];
    for (const row of refusedRows)
      expect(problems({ stars: [row], star_sets: [goodSet] }), JSON.stringify(row)).not.toEqual([]);
    expect(problems({ stars: [good, star({ lib: 'Other,alTau' })] })).not.toEqual([]); // the same id twice
    expect(problems({ stars: [good, star({ id: 'y' })] })).not.toEqual([]); // the same library name twice
    expect(problems({ stars: 'x' })).not.toEqual([]);
    expect(problems({ stars: { x: good } })).not.toEqual([]);
  });

  it('refuses a bad orb row: a class key that is not 1 to 9, an orb outside 0 to 30, an empty row, a repeated id, two defaults', () => {
    const row = (over: Record<string, unknown>) => ({
      id: 'o',
      default: true,
      names: { en: 'O' },
      orbs: { 1: 5 },
      source: 'T.',
      ...over,
    });
    expect(problems({ star_orbs: [row({})] })).toEqual([]);
    for (const orbs of [
      {},
      { 0: 5 },
      { 10: 5 },
      { a: 5 },
      { 1: -1 },
      { 1: 30.01 },
      { 1: Number.NaN },
      { 1: '5' },
      { 1: null },
      'x',
      [5],
      null,
    ])
      expect(problems({ star_orbs: [row({ orbs })] }), JSON.stringify(orbs)).not.toEqual([]);
    for (const bad of [
      row({ id: 'Bad Id' }),
      row({ names: undefined }),
      row({ default: 'yes' }),
      row({ source: 'x'.repeat(601) }),
      row({ source: 'a\nb' }),
    ])
      expect(problems({ star_orbs: [bad] })).not.toEqual([]);
    expect(problems({ star_orbs: [row({}), row({ default: false })] })).not.toEqual([]); // the same id twice
    expect(problems({ star_orbs: [row({}), row({ id: 'p' })] })).not.toEqual([]); // two defaults
  });

  it('refuses an orb row that gives no orb for the magnitude class of a star, and a set that names a star the pack does not hold', () => {
    const only1 = { id: 'o', default: true, names: { en: 'O' }, orbs: { 1: 5 }, source: 'T.' };
    expect(problems({ stars: [star({ class: 2 })], star_orbs: [only1] })).not.toEqual([]);
    expect(problems({ stars: [star({ class: 1 })], star_orbs: [only1] })).toEqual([]);
    // the built-in orb row (classes 1 to 4) with a star of class 5 the pack's own orb row does not cover
    expect(problems({ stars: [star({ class: 5 })] })).not.toEqual([]);
    expect(problems({ star_sets: [{ ...goodSet, stars: ['x', 'ghost'] }] })).not.toEqual([]);
    // a pack that replaces the stars but not the sets: the built-in sets name stars the pack does not hold
    expect(westernDataProblems({ './fixed-stars.yaml': { stars: [good] } })).not.toEqual([]);
  });

  it('refuses a bad star set: no stars, a repeated star, a repeated id, two defaults, a non-list, more than 64 names', () => {
    const set = (over: Record<string, unknown>) => ({ ...goodSet, ...over });
    for (const bad of [
      set({ stars: [] }),
      set({ stars: ['x', 'x'] }),
      set({ stars: 'x' }),
      set({ stars: ['Bad Id'] }),
      set({ stars: Array.from({ length: 65 }, (_, i) => `s${i}`) }),
      set({ id: 'Bad Id' }),
      set({ names: {} }),
      set({ default: 1 }),
      set({ source: 'x'.repeat(601) }),
    ])
      expect(problems({ star_sets: [bad] }), JSON.stringify(bad)).not.toEqual([]);
    expect(problems({ star_sets: [goodSet, set({ stars: ['x'] })] })).not.toEqual([]); // the same id twice
    expect(problems({ star_sets: [goodSet, set({ id: 't' })] })).not.toEqual([]); // two defaults
  });

  it('keeps a bad table from failing a chart that has the block off, and refuses a chart that has it on', () => {
    const bad = {
      './fixed-stars.yaml': {
        source: 'T.',
        stars: [star({ lib: 'no comma' })],
        star_sets: [goodSet],
      },
    };
    expect(westernDataProblems(bad)).not.toEqual([]); // the loader refuses the pack
    setEphemerisBackend(scripted({ lon: { sun: 10 } }));
    const chart_data = { ...bodiesPack(['sun']), ...bad };
    expect(() => westernFacts(chartInput(), { chart_data })).not.toThrow();
    expect(() => westernFacts(chartInput(), { chart_data, fixed_stars: false })).not.toThrow();
    expect(() => westernFacts(chartInput(), { chart_data, fixed_stars: true })).toThrow(
      expect.objectContaining({ code: 'CHART_DATA_INVALID' }),
    );
  });
});

describe('docs/CHART-DATA-PACKS.md: the fixed-stars example is a real file', () => {
  const doc = readFileSync(join(REPO, 'docs/CHART-DATA-PACKS.md'), 'utf8');
  // Not the `# example-pack:` marker: the guide test of the other three blocks counts those blocks exactly.
  const m = /```yaml\n# example-fixed-stars: western \/ fixed-stars\.yaml\n([\s\S]*?)```/.exec(doc);
  it('is valid, and its two stars and its one orb row are what the chart reads', () => {
    expect(m).not.toBeNull();
    const files = { './fixed-stars.yaml': parse(m?.[1] ?? '') as Record<string, unknown> };
    expect(westernDataProblems(files)).toEqual([]);
    const t = parseWesternBlocks(files, parseWesternData(files), { fixed_stars: true }).fixed_stars;
    expect(t?.star_sets.map((x) => [x.id, x.stars])).toEqual([['mine', ['regulus', 'spica']]]);
    expect(t?.star_orbs[0]?.orbs).toEqual({ '1': 5, '2': 5, '3': 5 });
    // the example's row covers the classes 1 to 3, which are all the built-in stars use, so it also fits a pack that gives no `stars`
    expect(
      westernDataProblems({
        './fixed-stars.yaml': { ...files['./fixed-stars.yaml'], stars: undefined },
      }),
    ).toEqual([]);
  });
});
