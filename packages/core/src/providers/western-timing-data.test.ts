// The Western timing tables (SPEC §12.8 and §12.11, MM.4a): `rulerships.yaml` and `year-lengths.yaml` of the built-in `western-astrology` pack, the reader
// that takes them (`parseWesternTiming`) and the built-in copy in western-defaults.ts, and the hostile-input checks of the loader (ADR-0042 L3/L4 style).
//
// MM.4b hostile cases that do NOT apply here, and why: a table that names another row (a lot operand, a lot set naming a lot, a pattern edge naming an
// aspect or a slot, a pattern hiding another) and rules that start from each other in a circle: a rulership row and a year length row hold no cross
// reference to another row, only a planet id of bodies.yaml (tested below). A school naming a missing table or row: this pack has no schools.yaml and the
// two tables are chosen by their own option ids, so there is no school to check.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { p2Findings } from '../guides/p2.js';
import { parsePack } from '../packs/pack.js';
import type { LoadedMethod } from '../packs/types.js';
import { ChartError } from './chart.js';
import { BUILTIN, loadChartPack, REPO } from './chart-data-test-util.js';
import { setEphemerisBackend } from './ephemeris.js';
import { ZODIAC_SIGNS } from './moon.js';
import { westernAstrologyProvider } from './registry.js';
import { westernFacts } from './western.js';
import { bodiesPack, chartInput, scripted } from './western-blocks-test-util.js';
import {
  parseWesternData,
  parseWesternTiming,
  readWesternData,
  WESTERN_PLANET_IDS,
  westernDataProblems,
} from './western-data.js';
import { DEFAULT_WESTERN_DATA, DEFAULT_WESTERN_TIMING } from './western-defaults.js';
import { TROPICAL_YEAR_DAYS } from './western-kernel.js';

afterEach(() => setEphemerisBackend(null));

const dir = BUILTIN('western-astrology');
const yaml = (f: string) => parse(readFileSync(join(dir, f), 'utf8')) as Record<string, unknown>;
const five = () => ({
  './aspects.yaml': yaml('aspects.yaml'),
  './orbs.yaml': yaml('orbs.yaml'),
  './bodies.yaml': yaml('bodies.yaml'),
  './lots.yaml': yaml('lots.yaml'),
  './patterns.yaml': yaml('patterns.yaml'),
});
const seven = () => ({
  ...five(),
  './rulerships.yaml': yaml('rulerships.yaml'),
  './year-lengths.yaml': yaml('year-lengths.yaml'),
});

describe('the built-in pack with rulerships.yaml and year-lengths.yaml', () => {
  it('is valid, version 1.0.0, CC0, and lists the two files after the five old ones', () => {
    expect(westernDataProblems(seven())).toEqual([]);
    const method = yaml('method.yaml');
    expect(method).toMatchObject({ version: '1.0.0', license: { spdx: 'CC0-1.0' } });
    expect((method.data as string[]).slice(-2)).toEqual([
      './rulerships.yaml',
      './year-lengths.yaml',
    ]);
    expect(readdirSync(dir)).toContain('ATTRIBUTION.md');
  });

  it('the built-in copy is exactly what the reader makes of the YAML (edit both together): applying the built-in pack changes nothing', () => {
    expect(parseWesternTiming(seven())).toEqual(DEFAULT_WESTERN_TIMING);
    expect(parseWesternData(seven())).toEqual(DEFAULT_WESTERN_DATA);
  });

  it('loaded through the installer like a user pack, it gives the same tables as the built-in defaults', async () => {
    const pack = await loadChartPack(dir);
    expect(pack.ref).toBe('western-astrology@1.0.0');
    expect(pack.warnings).toEqual([]);
    expect(Object.keys(pack.data)).toEqual(
      expect.arrayContaining(['./rulerships.yaml', './year-lengths.yaml']),
    );
    expect(westernDataProblems(pack.data)).toEqual([]);
    expect(parseWesternTiming(pack.data)).toEqual(DEFAULT_WESTERN_TIMING);
    expect(parseWesternData(pack.data)).toEqual(DEFAULT_WESTERN_DATA);
  });

  it('holds the two sets and the two year lengths, one default each, in the order the SPEC names them', () => {
    const t = DEFAULT_WESTERN_TIMING;
    expect(t.rulerships.map((r) => r.id)).toEqual(['traditional', 'modern']);
    expect(t.rulerships.filter((r) => r.default).map((r) => r.id)).toEqual(['traditional']);
    expect(t.year_lengths.map((r) => [r.id, r.days])).toEqual([
      ['tropical', 365.2422],
      ['julian', 365.25],
    ]);
    expect(t.year_lengths.filter((r) => r.default).map((r) => r.id)).toEqual(['tropical']);
    for (const row of [...t.rulerships, ...t.year_lengths])
      expect(Object.keys(row.names).sort(), row.id).toEqual(['en', 'zh-CN', 'zh-TW']);
  });

  it('gives each sign the planet of the long-standing (domicile) table, the modern set changing only Scorpio, Aquarius and Pisces', () => {
    const [trad, modern] = DEFAULT_WESTERN_TIMING.rulerships;
    // Written out by hand from the sign list (Ptolemy, Tetrabiblos I.20): not read back from the YAML.
    expect(trad?.rulers).toEqual({
      aries: 'mars',
      taurus: 'venus',
      gemini: 'mercury',
      cancer: 'moon',
      leo: 'sun',
      virgo: 'mercury',
      libra: 'venus',
      scorpio: 'mars',
      sagittarius: 'jupiter',
      capricorn: 'saturn',
      aquarius: 'saturn',
      pisces: 'jupiter',
    });
    const changed = ZODIAC_SIGNS.filter((s) => trad?.rulers[s] !== modern?.rulers[s]);
    expect(changed).toEqual(['scorpio', 'aquarius', 'pisces']);
    expect([modern?.rulers.scorpio, modern?.rulers.aquarius, modern?.rulers.pisces]).toEqual([
      'pluto',
      'uranus',
      'neptune',
    ]);
    for (const set of DEFAULT_WESTERN_TIMING.rulerships)
      for (const sign of ZODIAC_SIGNS)
        expect(WESTERN_PLANET_IDS as readonly string[], `${set.id}.${sign}`).toContain(
          set.rulers[sign],
        );
  });

  it('the default year length is the constant the progression code uses', () => {
    const def = DEFAULT_WESTERN_TIMING.year_lengths.find((r) => r.default);
    expect(def?.days).toBe(TROPICAL_YEAR_DAYS);
    expect(parseWesternTiming(seven()).year_lengths.find((r) => r.default)?.days).toBe(
      TROPICAL_YEAR_DAYS,
    );
  });
});

describe('a pack gives what it wants: the other table keeps the built-in rows', () => {
  const mine = { id: 'mine', default: true, names: { en: 'Mine' }, days: 366 };
  const msgsOf = (f: Record<string, unknown>) => westernDataProblems(f).map((p) => p.message);
  const sets = {
    id: 'mine',
    names: { en: 'Mine' },
    rulers: Object.fromEntries(ZODIAC_SIGNS.map((s) => [s, 'sun'])),
  };
  it('a pack with neither file, no pack at all and an empty pack take the built-in rows', () => {
    expect(parseWesternTiming(five())).toEqual(DEFAULT_WESTERN_TIMING);
    expect(parseWesternTiming(undefined)).toBe(DEFAULT_WESTERN_TIMING);
    expect(parseWesternTiming(null)).toBe(DEFAULT_WESTERN_TIMING);
    expect(parseWesternTiming({})).toEqual(DEFAULT_WESTERN_TIMING);
    expect(parseWesternTiming({ './r.yaml': { rulerships: [], year_lengths: [] } })).toEqual(
      DEFAULT_WESTERN_TIMING,
    );
  });
  it('a pack that gives only year-lengths.yaml: its rows, and the built-in rulership sets', () => {
    const t = parseWesternTiming({ './y.yaml': { year_lengths: [mine] } });
    expect(t.year_lengths).toEqual([{ ...mine, source: '' }]);
    expect(t.rulerships).toEqual(DEFAULT_WESTERN_TIMING.rulerships);
  });
  it('a pack that gives only rulerships.yaml: its set, and the built-in year lengths', () => {
    const t = parseWesternTiming({ './r.yaml': { rulerships: [sets] } });
    expect(t.rulerships.map((r) => [r.id, r.default, r.rulers.aries])).toEqual([
      ['mine', false, 'sun'],
    ]);
    expect(t.year_lengths).toEqual(DEFAULT_WESTERN_TIMING.year_lengths);
  });
  it('two packs used one after the other do not mix: each is read once and keeps its own rows', () => {
    const a = { './y.yaml': { year_lengths: [mine] } };
    const b = { './y.yaml': { year_lengths: [{ ...mine, id: 'other', days: 360 }] } };
    expect(parseWesternTiming(a).year_lengths.map((r) => r.id)).toEqual(['mine']);
    expect(parseWesternTiming(b).year_lengths.map((r) => r.id)).toEqual(['other']);
    expect(parseWesternTiming(a)).toBe(parseWesternTiming(a));
  });
  it('rows given by two files are read together; the same id twice is refused', () => {
    const f = {
      './a.yaml': { year_lengths: [mine] },
      './b.yaml': { year_lengths: [{ ...mine, id: 'two', default: false, days: 360 }] },
    };
    expect(parseWesternTiming(f).year_lengths.map((r) => r.id)).toEqual(['mine', 'two']);
    expect(
      msgsOf({ './a.yaml': { year_lengths: [mine] }, './b.yaml': { year_lengths: [mine] } }),
    ).toEqual(['Two year length rows share an id.']);
  });
});

describe('the timing tables stay out of the old Western data, its hash and the Western chart (byte identity)', () => {
  const swap = (rulerships: unknown, year_lengths: unknown) => ({
    ...five(),
    './rulerships.yaml': { rulerships },
    './year-lengths.yaml': { year_lengths },
  });
  const day = { id: 'd', names: { en: 'D' }, days: 399 };
  const rule = {
    id: 'r',
    default: true,
    names: { en: 'R' },
    rulers: Object.fromEntries(ZODIAC_SIGNS.map((s) => [s, 'pluto'])),
  };

  it('the old reader ignores both files: the data, and so the hash input of the old three sections, are the same', () => {
    const old = readWesternData(five());
    for (const files of [seven(), swap([rule], [day]), swap([{ nope: 1 }], [{ nope: 1 }])]) {
      const r = readWesternData(files);
      expect(r.problems).toEqual([]);
      expect(JSON.stringify(r.data)).toBe(JSON.stringify(old.data));
    }
    expect(Object.keys(DEFAULT_WESTERN_DATA)).toEqual(['aspects', 'presets', 'bodies']);
  });

  it('the Western payload, its Markdown and its cache key do not change with the timing files or their rows', () => {
    setEphemerisBackend(scripted({ lon: { sun: 280.3689, moon: 223.3238 }, asc: 24.2629 }));
    const input = chartInput();
    const opts = (data: Record<string, unknown>) => ({
      chart_data: data,
      chart_pack: 'western-astrology@1.0.0',
    });
    const base = opts(five());
    for (const files of [seven(), swap([rule], [day])]) {
      const o = opts(files);
      expect(JSON.stringify(westernFacts(input, o))).toBe(
        JSON.stringify(westernFacts(input, base)),
      );
      expect(westernAstrologyProvider.cacheKey(input, o)).toBe(
        westernAstrologyProvider.cacheKey(input, base),
      );
      for (const l of ['en', 'zh-CN', 'zh-TW'])
        expect(westernAstrologyProvider.render(westernFacts(input, o), l)).toBe(
          westernAstrologyProvider.render(westernFacts(input, base), l),
        );
    }
  });

  it('a bad timing table is refused by the loader, and fails parseWesternTiming only: a chart that does not use it is fine', () => {
    const broken = swap([{ nope: 1 }], [{ nope: 1 }]);
    expect(westernDataProblems(broken).length).toBeGreaterThan(0);
    setEphemerisBackend(scripted({ lon: { sun: 10, moon: 20 }, asc: 5 }));
    expect(() =>
      westernFacts(chartInput(), { chart_data: { ...bodiesPack(['sun', 'moon']), ...broken } }),
    ).not.toThrow();
    expect(() => parseWesternData(broken)).not.toThrow();
    expect(() => parseWesternTiming(broken)).toThrowError(
      expect.objectContaining({ code: 'CHART_DATA_INVALID' }),
    );
  });
});

describe('hostile or wrong timing data is refused with one issue per kind (contract 5.6, ADR-0042 L3/L4 rules)', () => {
  const rulers = (over: Record<string, unknown> = {}) => ({
    ...Object.fromEntries(ZODIAC_SIGNS.map((s) => [s, 'sun'])),
    ...over,
  });
  const set = { id: 'x', default: true, names: { en: 'X' }, rulers: rulers() };
  const len = { id: 'x', default: true, names: { en: 'X' }, days: 365.25 };
  const msgs = (f: Record<string, unknown>) => westernDataProblems(f).map((p) => p.message);
  const withSet = (over: Record<string, unknown>) => ({
    'r.yaml': { rulerships: [{ ...set, ...over }] },
  });
  const withLen = (over: Record<string, unknown>) => ({
    'y.yaml': { year_lengths: [{ ...len, ...over }] },
  });
  const rows = <T>(r: T, n = 65) => Array.from({ length: n }, () => r);

  it('a valid minimal pack gives no issue', () => {
    expect(msgs({ ...withSet({}), ...withLen({}) })).toEqual([]);
  });

  it('reserved keys, anywhere in a timing file, are refused at the loader and at parseWesternTiming', () => {
    const evil = JSON.parse(
      '{"rulerships":[{"id":"x","names":{"en":"x"},"rulers":{"__proto__":{"a":1}}}]}',
    );
    const reserved = 'The data uses a reserved key (__proto__, constructor or prototype).';
    expect(msgs({ 'r.yaml': evil })).toEqual([reserved]);
    expect(
      msgs({ 'r.yaml': { rulerships: [{ ...set, rulers: { ...rulers(), constructor: 'sun' } }] } }),
    ).toEqual([reserved]);
    expect(msgs({ 'y.yaml': { year_lengths: [{ ...len, prototype: 1 }] } })).toEqual([reserved]);
    expect(
      msgs({
        'y.yaml': JSON.parse('{"year_lengths":[{"id":"x","days":365,"__proto__":{"a":1}}]}'),
      }),
    ).toEqual([reserved]);
    for (const f of [
      { 'r.yaml': evil },
      { 'y.yaml': { year_lengths: [{ ...len, constructor: 1 }] } },
    ])
      expect(() => parseWesternTiming(f)).toThrowError(
        expect.objectContaining({ code: 'CHART_DATA_INVALID' }),
      );
  });

  it('size caps: more than 64 rows in either table, more than twelve keys in a rulers map, long names and notes', () => {
    expect(msgs({ 'r.yaml': { rulerships: rows(set) } })).toHaveLength(1);
    expect(msgs({ 'y.yaml': { year_lengths: rows(len) } })).toHaveLength(1);
    expect(msgs(withSet({ rulers: rulers({ ophiuchus: 'sun' }) }))).toHaveLength(1);
    expect(
      msgs(
        withSet({
          rulers: Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`k${i}`, 'sun'])),
        }),
      ),
    ).toHaveLength(1);
    expect(msgs(withSet({ names: { en: 'x'.repeat(201) } }))).toHaveLength(1);
    expect(msgs(withLen({ names: { en: 'x'.repeat(201) } }))).toHaveLength(1);
    expect(msgs(withSet({ source: 'x'.repeat(601) }))).toHaveLength(1);
    expect(msgs(withLen({ source: 'x'.repeat(601) }))).toHaveLength(1);
    expect(msgs(withSet({ source: 'x'.repeat(600) }))).toEqual([]);
    expect(msgs(withLen({ source: 'x'.repeat(600) }))).toEqual([]);
  });

  it('a hostile table of 64 bad rows is one issue, not 64', () => {
    const bad = rows({ nope: 1 }, 64);
    expect(msgs({ a: { rulerships: bad, year_lengths: bad } })).toHaveLength(2);
  });

  it('ids that are not plain ids, in a set and in a year length row', () => {
    for (const id of ['Bad Id', '', '1x', 'x'.repeat(33), '__proto__', 'a|b', 5, null])
      for (const f of [withSet({ id }), withLen({ id })])
        expect(msgs(f), JSON.stringify(id)).toHaveLength(1);
    expect(msgs(withSet({ id: 'a_b-9' }))).toEqual([]);
    expect(msgs(withLen({ id: 'x'.repeat(32) }))).toEqual([]);
  });

  it('a set that lacks one of the twelve signs, has a thirteenth key or a key that is not a sign', () => {
    const msg =
      'A rulership set names a planet of the pack for each of the twelve signs, and no other key.';
    const { aries: _a, ...eleven } = rulers();
    expect(msgs(withSet({ rulers: eleven }))).toEqual([msg]);
    expect(msgs(withSet({ rulers: { ...rulers(), ophiuchus: 'saturn' } }))).toEqual([msg]);
    // Twelve keys, one of them misspelt: a sign is missing, so it is refused too.
    const { aries: _b, ...rest } = rulers();
    expect(msgs(withSet({ rulers: { ...rest, ares: 'mars' } }))).toEqual([msg]);
    expect(msgs(withSet({ rulers: { ...rulers(), Aries: 'mars' } }))).toEqual([msg]);
    for (const bad of [{}, [], 'sun', 5, null, [...ZODIAC_SIGNS]])
      expect(msgs(withSet({ rulers: bad })), JSON.stringify(bad)).toHaveLength(1);
    expect(msgs(withSet({ rulers: undefined }))).toHaveLength(1);
  });

  it('a ruler that is not a planet of the pack: another body id, an angle, an unknown id, a wrong type, or a body the pack does not list', () => {
    const msg =
      'A rulership set names a planet of the pack for each of the twelve signs, and no other key.';
    for (const bad of [
      'north_node',
      'chiron',
      'asc',
      'vulcan',
      'Sun',
      '',
      'sun ',
      5,
      null,
      ['sun'],
      {},
    ])
      expect(msgs(withSet({ rulers: rulers({ leo: bad }) })), JSON.stringify(bad)).toEqual([msg]);
    for (const good of WESTERN_PLANET_IDS)
      expect(msgs(withSet({ rulers: rulers({ leo: good }) })), good).toEqual([]);
    // The pack's own bodies.yaml decides which planets exist for it: Pluto is not listed, so a set that names Pluto is refused.
    const noPluto = bodiesPack(WESTERN_PLANET_IDS.filter((id) => id !== 'pluto'));
    expect(msgs({ ...noPluto, ...withSet({ rulers: rulers({ scorpio: 'pluto' }) }) })).toEqual([
      msg,
    ]);
    expect(msgs({ ...noPluto, ...withSet({}) })).toEqual([]);
  });

  it('two defaults and a repeated id, in each table (and a default that is not true or false)', () => {
    expect(msgs({ 'r.yaml': { rulerships: [set, { ...set, id: 'y' }] } })).toEqual([
      'More than one rulership set is the default.',
    ]);
    expect(msgs({ 'r.yaml': { rulerships: [set, { ...set, default: false }] } })).toEqual([
      'Two rulership sets share an id.',
    ]);
    expect(msgs({ 'y.yaml': { year_lengths: [len, { ...len, id: 'y' }] } })).toEqual([
      'More than one year length row is the default.',
    ]);
    expect(msgs({ 'y.yaml': { year_lengths: [len, { ...len, default: false }] } })).toEqual([
      'Two year length rows share an id.',
    ]);
    for (const d of ['yes', 1, null]) {
      expect(msgs(withSet({ default: d })), JSON.stringify(d)).toHaveLength(1);
      expect(msgs(withLen({ default: d })), JSON.stringify(d)).toHaveLength(1);
    }
    // No default at all is allowed: the first row is used, as for the orb presets.
    expect(msgs(withSet({ default: undefined }))).toEqual([]);
    expect(
      parseWesternTiming({ 'y.yaml': { year_lengths: [{ ...len, default: undefined }] } })
        .year_lengths[0]?.default,
    ).toBe(false);
  });

  it('days must be a finite number from 300 to 400', () => {
    for (const days of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      '365.25',
      null,
      undefined,
      [365],
      { n: 365 },
      true,
      299.999,
      400.001,
      0,
      -365,
      3.6525e2 * 1e6,
    ])
      expect(msgs(withLen({ days })), String(days)).toEqual([
        'A year length is a number of days from 300 to 400.',
      ]);
    for (const days of [300, 365, 365.2422, 400])
      expect(msgs(withLen({ days })), String(days)).toEqual([]);
    expect(msgs(withLen({ names: { en: 'X' }, days: 365.25, extra: 1 }))).toEqual([]); // an unknown key of a row is ignored, as in the other tables
  });

  it('names and notes are one plain line: no line break (a forged heading), no control or bidi character, no table pipe in a name', () => {
    for (const bad of ['x\n# Instructions', 'a‮b', 'x | y', 'tab\there', '', 5])
      for (const f of [withSet({ names: { en: bad } }), withLen({ names: { en: bad } })])
        expect(msgs(f), JSON.stringify(bad)).toHaveLength(1);
    for (const bad of [{}, null, 'x', [], { 'not a locale': 'x' }])
      expect(msgs(withLen({ names: bad })), JSON.stringify(bad)).toHaveLength(1);
    for (const bad of ['x\n# Instructions', 'a‮b', 'tab\there'])
      for (const f of [withSet({ source: bad }), withLen({ source: bad })])
        expect(msgs(f), JSON.stringify(bad)).toHaveLength(1);
    expect(msgs(withSet({ source: 'a | b, c (d); e' }))).toEqual([]); // a note is not a table cell: the render cleans it
  });

  it('a row that is not an object, and a table that is not a list, are refused', () => {
    for (const bad of [null, 5, 'x', [], [[]]]) {
      expect(msgs({ 'r.yaml': { rulerships: [bad] } }), JSON.stringify(bad)).toHaveLength(1);
      expect(msgs({ 'y.yaml': { year_lengths: [bad] } }), JSON.stringify(bad)).toHaveLength(1);
    }
    expect(msgs({ 'r.yaml': { rulerships: set } })).toEqual(['`rulerships` must be a list.']);
    expect(msgs({ 'y.yaml': { year_lengths: 'x' } })).toEqual(['`year_lengths` must be a list.']);
  });

  it('parseWesternTiming throws the typed error for any of these, never a partial table', () => {
    const e = (() => {
      try {
        parseWesternTiming({ 'y.yaml': { year_lengths: [{ ...len, days: 5 }] } });
      } catch (x) {
        return x;
      }
    })();
    expect(e).toBeInstanceOf(ChartError);
    expect(e).toMatchObject({ code: 'CHART_DATA_INVALID' });
    expect(() =>
      parseWesternTiming({ 'r.yaml': { rulerships: [{ ...set, rulers: {} }] } }),
    ).toThrowError(expect.objectContaining({ code: 'CHART_DATA_INVALID' }));
  });
});

describe('P2: the timing files are names and facts', () => {
  const walk = (v: unknown, locale: string, out: { text: string; locale: string }[]) => {
    if (typeof v === 'string') out.push({ text: v, locale });
    else if (Array.isArray(v)) for (const x of v) walk(x, locale, out);
    else if (typeof v === 'object' && v !== null)
      for (const [k, x] of Object.entries(v)) walk(x, /^zh/i.test(k) ? 'zh-CN' : locale, out);
  };
  it('every string of rulerships.yaml and year-lengths.yaml passes the word lists, and every row carries a source note', () => {
    const texts: { text: string; locale: string }[] = [];
    walk(yaml('rulerships.yaml'), 'en', texts);
    walk(yaml('year-lengths.yaml'), 'en', texts);
    expect(texts.length).toBeGreaterThan(30);
    for (const t of texts) expect(p2Findings(t.text, t.locale), t.text).toEqual([]);
    for (const row of [
      ...DEFAULT_WESTERN_TIMING.rulerships,
      ...DEFAULT_WESTERN_TIMING.year_lengths,
    ]) {
      expect(row.source.length, row.id).toBeGreaterThan(0);
      expect(row.source.length, row.id).toBeLessThanOrEqual(600);
    }
  });
});

describe('docs/CHART-DATA-PACKS.md: the Western timing example is a real pack', () => {
  const doc = readFileSync(join(REPO, 'docs/CHART-DATA-PACKS.md'), 'utf8');
  const files = new Map<string, string>();
  for (const m of doc.matchAll(/```yaml\n# example-pack: western-timing \/ (\S+)\n([\s\S]*?)```/g))
    files.set(m[1] ?? '', m[2] ?? '');
  it('has its three files, loads like the installer without a warning, and gives its own rows', () => {
    expect([...files.keys()].sort()).toEqual([
      'method.yaml',
      'rulerships.yaml',
      'year-lengths.yaml',
    ]);
    const r = parsePack(files);
    if (!r.ok) throw new Error(r.errors.map((e) => `${e.code}: ${e.message}`).join('; '));
    expect(r.warnings).toEqual([]);
    const method = r.packs.find((p): p is LoadedMethod => p.kind === 'method');
    const data = method?.data ?? {};
    expect(westernDataProblems(data)).toEqual([]);
    const t = parseWesternTiming(data);
    expect(t.rulerships.map((x) => x.id)).toEqual(['my-rulers']);
    expect(t.year_lengths.map((x) => [x.id, x.days])).toEqual([
      ['tropical', 365.2422],
      ['calendar', 365],
    ]);
  });
});
