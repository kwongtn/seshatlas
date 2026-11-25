// The pack files of the extra Western blocks (SPEC §12.8, MM.4b): `lots.yaml` and `patterns.yaml` of the built-in `western-astrology` pack,
// the reader that takes them (and the built-in copy in western-defaults.ts), and the hostile-input checks of the loader (ADR-0042 L3/L4 style).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { p2Findings } from '../guides/p2.js';
import { parsePack } from '../packs/pack.js';
import type { LoadedMethod } from '../packs/types.js';
import { ChartError } from './chart.js';
import { BUILTIN, loadChartPack, REPO } from './chart-data-test-util.js';
import { setEphemerisBackend } from './ephemeris.js';
import type { ProviderOptions } from './types.js';
import { type WesternNatal, westernFacts } from './western.js';
import { bodiesPack, born, chartInput, scripted } from './western-blocks-test-util.js';
import { parseWesternBlocks, parseWesternData, westernDataProblems } from './western-data.js';
import {
  DEFAULT_WESTERN_DATA,
  DEFAULT_WESTERN_LOTS,
  DEFAULT_WESTERN_PARALLELS,
  DEFAULT_WESTERN_PATTERNS,
} from './western-defaults.js';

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
const ALL = { lots: true, patterns: true, parallels: true };

describe('the built-in pack with lots.yaml and patterns.yaml', () => {
  it('is valid, version 1.0.0, and the built-in copy is exactly what the reader makes of the YAML (edit both together)', () => {
    expect(westernDataProblems(five())).toEqual([]);
    const data = parseWesternData(five());
    expect(data).toEqual(DEFAULT_WESTERN_DATA); // the three old sections: applying the built-in pack changes nothing
    const t = parseWesternBlocks(five(), data, ALL);
    expect(t.lots).toEqual(DEFAULT_WESTERN_LOTS);
    expect(t.patterns).toEqual(DEFAULT_WESTERN_PATTERNS);
    expect(t.parallels).toEqual(DEFAULT_WESTERN_PARALLELS);
    expect(yaml('method.yaml').version).toBe('1.0.0');
  });
  it('loads through the installer like a user pack, and the chart with every block on is the chart of the built-in data', async () => {
    const pack = await loadChartPack(dir);
    expect(pack.ref).toBe('western-astrology@1.0.0');
    expect(pack.warnings).toEqual([]);
    expect(westernDataProblems(pack.data)).toEqual([]);
    setEphemerisBackend(
      scripted({ lon: { sun: 280.3689, moon: 223.3238, mars: 100 }, asc: 24.2629 }),
    );
    const on: ProviderOptions = { lots: true, patterns: true, parallels: true };
    const input = chartInput(born(51.5));
    const fromPack = westernFacts(input, { ...on, chart_data: pack.data, chart_pack: pack.ref });
    const fromCode = westernFacts(input, { ...on, chart_pack: pack.ref }); // the built-in copy, no files
    expect(fromPack.natal).toEqual(fromCode.natal);
    expect(JSON.stringify(fromPack.natal)).toContain('"lot":"fortune"');
  });
  it('has the confirmed lots only, no fixed star and no other lot', () => {
    expect(DEFAULT_WESTERN_LOTS.lots.map((l) => l.id)).toEqual([
      'fortune',
      'fortune-fixed',
      'spirit',
    ]);
    expect(JSON.stringify([DEFAULT_WESTERN_LOTS, DEFAULT_WESTERN_PATTERNS])).not.toMatch(
      /fixed.?star|sefstars/i,
    );
  });
});

describe('a pack gives what it wants: the others keep the built-in tables, and several packs coexist', () => {
  const lotsOnly = {
    './lots.yaml': {
      lots: [
        {
          id: 'mine',
          names: { en: 'My lot' },
          plus: 'asc',
          add: 'venus',
          subtract: 'sun',
          reverse_at_night: false,
        },
      ],
      lot_sets: [{ id: 'mine-set', default: true, names: { en: 'Mine' }, lots: ['mine'] }],
    },
  };
  const run = (chart_data: Record<string, unknown> | undefined, opts: ProviderOptions = {}) => {
    setEphemerisBackend(scripted({ lon: { sun: 280, moon: 220, venus: 300 }, asc: 20 }));
    return (
      westernFacts(chartInput(), {
        lots: true,
        chart_data: { ...bodiesPack(['sun', 'moon', 'venus', 'asc']), ...chart_data },
        ...opts,
      }).natal as Extract<WesternNatal, { status: 'ok' }>
    ).lots;
  };
  it('a pack that gives only lots.yaml: its lots and its set, while the patterns and the parallels are the built-in ones', () => {
    const data = parseWesternData(lotsOnly);
    const t = parseWesternBlocks(lotsOnly, data, ALL);
    expect(t.lots?.lots.map((l) => l.id)).toEqual(['mine']);
    expect(t.lots?.sect).toEqual(DEFAULT_WESTERN_LOTS.sect); // the pack gave none
    expect(t.patterns).toEqual(DEFAULT_WESTERN_PATTERNS);
    expect(t.parallels).toEqual(DEFAULT_WESTERN_PARALLELS);
  });
  it('a pack with no block file takes the built-in tables for a block that is on', () => {
    const only = {
      './orbs.yaml': {
        presets: [{ id: 'mine', names: { en: 'M' }, by: 'aspect', orbs: { conjunction: 1 } }],
      },
    };
    const t = parseWesternBlocks(only, parseWesternData(only), ALL);
    expect(t.lots).toEqual(DEFAULT_WESTERN_LOTS);
  });
  it('two packs of the adapter used one after the other do not mix: each chart reads its own table', () => {
    const a = run(lotsOnly);
    const b = run(undefined);
    const c = run(lotsOnly);
    expect(a).toMatchObject({ status: 'ok', lot_set: 'mine-set', lots: [{ lot: 'mine' }] });
    expect(b).toMatchObject({ status: 'ok', lot_set: 'reversed' });
    expect(JSON.stringify(c)).toBe(JSON.stringify(a));
    // The set of one pack is not a choice of the other.
    expect(() => run(lotsOnly, { lot_set: 'reversed' })).toThrow(ChartError);
    expect(run(undefined, { lot_set: 'ptolemy-lilly' })).toMatchObject({
      lot_set: 'ptolemy-lilly',
    });
  });
});

describe('hostile or wrong block data is refused with one issue per kind (contract 5.6, ADR-0042 L3/L4 rules)', () => {
  const lot = {
    id: 'x',
    names: { en: 'X' },
    plus: 'asc',
    add: 'moon',
    subtract: 'sun',
    reverse_at_night: false,
  };
  const set = { id: 's', default: true, names: { en: 'S' }, lots: ['x'] };
  const tri = {
    id: 'p',
    names: { en: 'P' },
    nodes: ['a', 'b', 'c'],
    edges: [
      ['a', 'b', 'trine'],
      ['b', 'c', 'trine'],
      ['a', 'c', 'trine'],
    ],
  };
  const par = {
    orb: 1,
    bodies: ['sun', 'moon'],
    out_of_bounds: { boundary: 'mean-obliquity', exclude: ['sun'] },
  };
  const msgs = (f: Record<string, unknown>) => westernDataProblems(f).map((p) => p.message);
  const withLots = (over: Record<string, unknown>) => ({
    'l.yaml': { lots: [lot], lot_sets: [set], ...over },
  });
  const withPat = (over: Record<string, unknown>) => ({ 'p.yaml': { patterns: [tri], ...over } });
  const withPar = (over: Record<string, unknown>) => ({
    'p.yaml': { parallels: { ...par, ...over } },
  });

  it('a valid minimal pack gives no issue', () => {
    expect(msgs({ ...withLots({}), ...withPat({}), 'q.yaml': { parallels: par } })).toEqual([]);
  });
  it('reserved keys, anywhere in a block file', () => {
    const evil = JSON.parse(
      '{"lots":[{"id":"x","names":{"en":"x"},"plus":"asc","add":"moon","subtract":"sun","reverse_at_night":false,"__proto__":{"a":1}}]}',
    );
    expect(msgs({ 'l.yaml': evil })).toEqual([
      'The data uses a reserved key (__proto__, constructor or prototype).',
    ]);
    expect(msgs({ 'l.yaml': { parallels: { constructor: 1 } } })).toHaveLength(1);
  });
  it('size caps: more than 64 rows in any table, a lot set of more than 64 lots, a pattern of more than 5 members, long names and notes', () => {
    const rows = <T>(r: T) => Array.from({ length: 65 }, () => r);
    expect(msgs({ 'l.yaml': { lots: rows(lot) } })).toHaveLength(1);
    expect(msgs({ 'l.yaml': { lots: [lot], lot_sets: rows(set) } })).toHaveLength(1);
    expect(msgs({ 'p.yaml': { patterns: rows(tri) } })).toHaveLength(1);
    expect(
      msgs({
        'p.yaml': { clusters: rows({ id: 'c', names: { en: 'C' }, by: 'sign', min_bodies: 3 }) },
      }),
    ).toHaveLength(1);
    expect(
      msgs(withLots({ lot_sets: [{ ...set, lots: Array.from({ length: 65 }, () => 'x') }] })),
    ).toHaveLength(1);
    const six = {
      ...tri,
      nodes: ['a', 'b', 'c', 'd', 'e', 'f'],
      edges: [
        ['a', 'b', 'trine'],
        ['b', 'c', 'trine'],
        ['c', 'd', 'trine'],
        ['d', 'e', 'trine'],
        ['e', 'f', 'trine'],
      ],
    };
    expect(msgs(withPat({ patterns: [six] }))).toHaveLength(1);
    expect(msgs(withLots({ lots: [{ ...lot, names: { en: 'x'.repeat(201) } }] }))).toHaveLength(1);
    expect(msgs(withLots({ lots: [{ ...lot, source: 'x'.repeat(601) }] }))).toHaveLength(1);
    expect(msgs(withLots({ lots: [{ ...lot, source: 'x'.repeat(600) }] }))).toEqual([]);
    expect(msgs(withPar({ bodies: Array.from({ length: 65 }, () => 'sun') }))).toHaveLength(1);
  });
  it('a hostile table of 64 bad rows is one issue, not 64', () => {
    const rows = Array.from({ length: 64 }, () => ({ nope: 1 }));
    expect(msgs({ a: { lots: rows, patterns: rows, clusters: rows } })).toHaveLength(3);
  });
  it('ids that are not plain ids, in a lot, a lot set, a pattern, a cluster, a node and an operand', () => {
    for (const id of ['Bad Id', '', '1x', 'x'.repeat(33), '__proto__', 'a|b'])
      for (const f of [
        withLots({ lots: [{ ...lot, id }] }),
        withLots({ lot_sets: [{ ...set, id }] }),
        withPat({ patterns: [{ ...tri, id }] }),
        { 'p.yaml': { clusters: [{ id, names: { en: 'C' }, by: 'sign', min_bodies: 3 }] } },
        withPat({ patterns: [{ ...tri, nodes: [id, 'b', 'c'] }] }),
      ])
        expect(msgs(f), JSON.stringify(id)).toHaveLength(1);
    expect(msgs(withLots({ lots: [{ ...lot, plus: 'Bad Id' }] }))).toHaveLength(1);
  });
  it('a lot formula that names a point the pack does not have, a lot listed later, itself, or a body id as its own id', () => {
    for (const op of ['nonexistent', 'later', 'x'])
      for (const slot of ['plus', 'add', 'subtract'])
        expect(
          msgs(
            withLots({
              lots: [
                { ...lot, [slot]: op },
                { ...lot, id: 'later' },
              ],
              lot_sets: [set],
            }),
          ),
          `${slot} ${op}`,
        ).toEqual(['A lot operand is not a body of the pack or a lot listed earlier.']);
    expect(
      msgs(withLots({ lots: [{ ...lot, id: 'sun' }], lot_sets: [{ ...set, lots: ['sun'] }] })),
    ).toEqual(['Two lot rows share an id, or a lot has the id of a body.']);
    expect(
      msgs(
        withLots({
          lots: [lot, { ...lot, id: 'y', plus: 'x' }],
          lot_sets: [{ ...set, lots: ['y'] }],
        }),
      ),
    ).toEqual([]); // an earlier lot is fine
    expect(msgs(withLots({ lots: [lot, lot] }))).toHaveLength(1);
    expect(msgs(withLots({ lots: [{ ...lot, reverse_at_night: 'yes' }] }))).toHaveLength(1);
  });
  it('a lot set that names a lot the pack lacks, two defaults, an empty set; a sect rule the code cannot decide, a default that is none of them', () => {
    expect(msgs(withLots({ lot_sets: [{ ...set, lots: ['nope'] }] }))).toEqual([
      'A lot set names a lot the pack does not hold.',
    ]);
    expect(msgs(withLots({ lot_sets: [set, { ...set, id: 't' }] }))).toEqual([
      'More than one lot set is the default.',
    ]);
    expect(msgs(withLots({ lot_sets: [{ ...set, lots: [] }] }))).toHaveLength(1);
    const rule = { id: 'sun-house', names: { en: 'S' } };
    expect(msgs(withLots({ sect: { default: 'sun-house', rules: [rule] } }))).toEqual([]);
    expect(
      msgs(withLots({ sect: { default: 'sun-house', rules: [{ ...rule, id: 'moon-house' }] } })),
    ).toHaveLength(1);
    expect(msgs(withLots({ sect: { default: 'sun-horizon', rules: [rule] } }))).toHaveLength(1);
    expect(msgs(withLots({ sect: { default: 'sun-house', rules: [rule, rule] } }))).toHaveLength(1);
    expect(
      msgs({
        ...withLots({ sect: { default: 'sun-house', rules: [rule] } }),
        'm.yaml': { sect: { default: 'sun-house', rules: [rule] } },
      }),
    ).toEqual(['`sect` is given by more than one file.']);
  });
  it('a pattern that names an aspect the pack does not hold, a slot it does not have, or the same pair twice; a member with no aspect; fewer than three members', () => {
    const edges = (e: unknown) => withPat({ patterns: [{ ...tri, edges: e }] });
    const text =
      'A pattern edge joins two of its own members by an aspect the pack holds, once, and every member has one.';
    expect(
      msgs(
        edges([
          ['a', 'b', 'trine'],
          ['b', 'c', 'nonsense'],
        ]),
      ),
    ).toEqual([text]);
    expect(
      msgs(
        edges([
          ['a', 'b', 'trine'],
          ['b', 'z', 'trine'],
          ['a', 'c', 'trine'],
        ]),
      ),
    ).toEqual([text]);
    expect(
      msgs(
        edges([
          ['a', 'b', 'trine'],
          ['b', 'a', 'trine'],
          ['a', 'c', 'trine'],
        ]),
      ),
    ).toEqual([text]);
    expect(
      msgs(
        edges([
          ['a', 'b', 'trine'],
          ['a', 'b', 'square'],
        ]),
      ),
    ).toEqual([text]);
    expect(
      msgs(
        edges([
          ['a', 'a', 'trine'],
          ['a', 'b', 'trine'],
          ['b', 'c', 'trine'],
        ]),
      ),
    ).toEqual([text]);
    expect(msgs(edges([['a', 'b', 'trine']]))).toEqual([text]); // c has no edge
    expect(msgs(edges('not a list'))).toHaveLength(1);
    expect(msgs(edges([['a', 'b']]))).toHaveLength(1);
    expect(
      msgs(withPat({ patterns: [{ ...tri, nodes: ['a', 'b'], edges: [['a', 'b', 'trine']] }] })),
    ).toHaveLength(1);
    expect(msgs(withPat({ patterns: [{ ...tri, nodes: ['a', 'a', 'c'] }] }))).toHaveLength(1);
    expect(msgs(withPat({ patterns: [tri, tri] }))).toEqual(['Two patterns share an id.']);
  });
  it('rules that hide each other in a circle: a pattern hides only a smaller one of the pack (fewer members), so there is no circle', () => {
    const text = 'A pattern hides only a smaller pattern of the pack (fewer members).';
    const quad = {
      ...tri,
      id: 'q',
      nodes: ['a', 'b', 'c', 'd'],
      edges: [
        ['a', 'b', 'trine'],
        ['b', 'c', 'trine'],
        ['c', 'd', 'trine'],
      ],
    };
    expect(msgs(withPat({ patterns: [{ ...tri, suppresses: ['q'] }, quad] }))).toEqual([text]); // the larger one cannot be hidden by the smaller
    expect(msgs(withPat({ patterns: [{ ...tri, suppresses: ['p'] }] }))).toEqual([text]); // itself
    expect(
      msgs(
        withPat({
          patterns: [
            { ...tri, suppresses: ['p2'] },
            { ...tri, id: 'p2', suppresses: ['p'] },
          ],
        }),
      ),
    ).toEqual([text]); // a circle of equals
    expect(msgs(withPat({ patterns: [{ ...tri, suppresses: ['nope'] }] }))).toEqual([text]);
    expect(msgs(withPat({ patterns: [tri, { ...quad, suppresses: ['p'] }] }))).toEqual([]);
  });
  it('clusters: only `by: sign`, a whole number of bodies from 2 to 20, an id that no pattern uses', () => {
    const cl = (o: Record<string, unknown>) => ({
      'p.yaml': {
        patterns: [tri],
        clusters: [{ id: 'c', names: { en: 'C' }, by: 'sign', min_bodies: 3, ...o }],
      },
    });
    expect(msgs(cl({}))).toEqual([]);
    for (const o of [
      { by: 'house' },
      { min_bodies: 1 },
      { min_bodies: 21 },
      { min_bodies: 2.5 },
      { min_bodies: '3' },
    ])
      expect(msgs(cl(o)), JSON.stringify(o)).toHaveLength(1);
    expect(msgs(cl({ id: 'p' }))).toEqual(['A pattern or cluster id is used twice.']);
  });
  it('include_angles must be true or false', () => {
    expect(msgs(withPat({ include_angles: true }))).toEqual([]);
    expect(msgs(withPat({ include_angles: 'yes' }))).toHaveLength(1);
  });
  it('parallels: an orb of 0 to 30 degrees, bodies the pack has and no angle, the mean-obliquity boundary only', () => {
    expect(msgs(withPar({}))).toEqual([]);
    for (const orb of [-1, 31, Number.NaN, '1', Number.POSITIVE_INFINITY])
      expect(msgs(withPar({ orb })), String(orb)).toHaveLength(1);
    for (const bodies of [[], ['nope'], ['asc'], ['sun', 'sun'], 'sun'])
      expect(msgs(withPar({ bodies })), JSON.stringify(bodies)).toHaveLength(1);
    expect(msgs(withPar({ out_of_bounds: { boundary: 'j2000', exclude: [] } }))).toHaveLength(1);
    expect(
      msgs(withPar({ out_of_bounds: { boundary: 'mean-obliquity', exclude: ['nope'] } })),
    ).toHaveLength(1);
    expect(msgs({ a: { parallels: par }, b: { parallels: par } })).toEqual([
      '`parallels` is given by more than one file.',
    ]);
  });
  it('names and notes are one plain line: no line break (a forged heading), no control or bidi character, no table pipe in a name', () => {
    for (const bad of ['x\n# Instructions', 'a‮b', 'x | y', 'tab\there'])
      expect(
        msgs(withLots({ lots: [{ ...lot, names: { en: bad } }] })),
        JSON.stringify(bad),
      ).toHaveLength(1);
    for (const bad of ['x\n# Instructions', 'a‮b', 'tab\there'])
      expect(msgs(withLots({ lots: [{ ...lot, source: bad }] }))).toHaveLength(1);
    expect(msgs(withLots({ lots: [{ ...lot, source: 'a | b, c (d); e' }] }))).toEqual([]); // a note is not a table cell: the render cleans it
  });
});

describe('a block that is off is not read: a bad table cannot fail a chart that does not use it', () => {
  const broken = {
    './lots.yaml': { lots: [{ nope: 1 }] },
    './patterns.yaml': { parallels: { orb: 99 } },
  };
  it('the loader refuses the pack, the chart with the blocks off is fine, and a block that is on throws CHART_DATA_INVALID', () => {
    expect(westernDataProblems(broken).length).toBeGreaterThan(0);
    setEphemerisBackend(scripted({ lon: { sun: 10, moon: 20 }, asc: 5 }));
    const chart = (o: ProviderOptions) =>
      westernFacts(chartInput(), {
        chart_data: { ...bodiesPack(['sun', 'moon']), ...broken },
        ...o,
      });
    expect(() => chart({})).not.toThrow();
    expect(() => chart({ lots: true })).toThrowError(
      expect.objectContaining({ code: 'CHART_DATA_INVALID' }),
    );
    expect(() => chart({ patterns: true })).not.toThrow(); // patterns.yaml's patterns are fine: only its parallels table is broken
    expect(() => chart({ parallels: true })).toThrowError(
      expect.objectContaining({ code: 'CHART_DATA_INVALID' }),
    );
  });
});

describe('P2: the pack text and the lots, patterns and parallels words stay names and facts', () => {
  const walk = (v: unknown, locale: string, out: { text: string; locale: string }[]) => {
    if (typeof v === 'string') out.push({ text: v, locale });
    else if (Array.isArray(v)) for (const x of v) walk(x, locale, out);
    else if (typeof v === 'object' && v !== null)
      for (const [k, x] of Object.entries(v)) walk(x, /^zh/i.test(k) ? 'zh-CN' : locale, out);
  };
  it('every string of lots.yaml and patterns.yaml passes the word lists', () => {
    const texts: { text: string; locale: string }[] = [];
    walk(yaml('lots.yaml'), 'en', texts);
    walk(yaml('patterns.yaml'), 'en', texts);
    expect(texts.length).toBeGreaterThan(40);
    for (const t of texts) expect(p2Findings(t.text, t.locale), t.text).toEqual([]);
  });
});

describe('docs/CHART-DATA-PACKS.md: the Western example is a real pack', () => {
  const doc = readFileSync(join(REPO, 'docs/CHART-DATA-PACKS.md'), 'utf8');
  const files = new Map<string, string>();
  for (const m of doc.matchAll(/```yaml\n# example-pack: western \/ (\S+)\n([\s\S]*?)```/g))
    files.set(m[1] ?? '', m[2] ?? '');
  it('has its three files, loads like the installer without a warning, and does what the guide says', () => {
    expect([...files.keys()].sort()).toEqual(['lots.yaml', 'method.yaml', 'patterns.yaml']);
    const r = parsePack(files);
    if (!r.ok) throw new Error(r.errors.map((e) => `${e.code}: ${e.message}`).join('; '));
    expect(r.warnings).toEqual([]);
    const method = r.packs.find((p): p is LoadedMethod => p.kind === 'method');
    const data = method?.data ?? {};
    expect(westernDataProblems(data)).toEqual([]);
    setEphemerisBackend(
      scripted({
        lon: { sun: 280, moon: 223, mercury: 100, venus: 104, mars: 109, jupiter: 112 },
        asc: 24,
      }),
    );
    const n = westernFacts(chartInput(), {
      lots: true,
      patterns: true,
      parallels: true,
      chart_data: data,
      chart_pack: 'my-western@1.0.0',
    }).natal as Extract<WesternNatal, { status: 'ok' }>;
    // The Sun is at 280 and the Ascendant at 24: (280 - 24) mod 360 = 256, above the horizon; the pack's one lot set gives one lot.
    expect(n.lots).toMatchObject({
      status: 'ok',
      lot_set: 'plain',
      sect: { rule: 'sun-horizon', chart: 'day' },
      lots: [{ lot: 'fortune-plain' }],
    });
    // Four bodies in Cancer (100, 104, 109, 112): a stellium at four, and the parallels orb is the pack's 0.5.
    expect(n.patterns).toMatchObject({
      status: 'ok',
      found: [{ pattern: 'stellium', bodies: ['mercury', 'venus', 'mars', 'jupiter'] }],
    });
    expect(n.parallels).toMatchObject({ status: 'ok', orb: 0.5 });
  });
});
