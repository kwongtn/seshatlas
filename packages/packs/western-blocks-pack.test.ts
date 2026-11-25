// Structure of the extra-block files of the built-in `western-astrology` pack (MM.4b, SPEC 12.4 and 12.8): `lots.yaml` and
// `patterns.yaml`. The shape the reader takes, the closed lot formula, the pattern geometry (each pattern can be laid on a circle
// exactly), every table and row citing a source, the thresholds labelled as the pack's definitions and the secondary-only orb, only
// the confirmed lots, names only (no meaning), and the P2 word lists. The pack version stays 1.0.0. The last `describe` is `fixed-stars.yaml` (MM.4b fixed stars).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { p2Findings, validatePack } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { methodsDir } from './index';

const dir = join(methodsDir, 'western-astrology');
type Obj = Record<string, unknown>;
const raw = (f: string) => readFileSync(join(dir, f), 'utf8');
const load = (f: string) => parse(raw(f)) as Obj;
const method = load('method.yaml');
const aspectsDoc = load('aspects.yaml');
const bodiesDoc = load('bodies.yaml');
const lotsDoc = load('lots.yaml');
const patternsDoc = load('patterns.yaml');
const starsDoc = load('fixed-stars.yaml');

const ID = /^[a-z][a-z0-9-]{0,39}$/;
const MAX_ROWS = 64;
const hasSource = (o: Obj) =>
  typeof o.source === 'string' && o.source.length > 0 && o.source.length <= 600;
const keysOf = (o: Obj) => Object.keys(o).sort();

const aspects = aspectsDoc.aspects as { id: string; angle: number }[];
const aspectAngle = new Map(aspects.map((a) => [a.id, a.angle]));
const bodies = bodiesDoc.bodies as { id: string; group: string }[];
const bodyIds = new Set(bodies.map((b) => b.id));

type Rule = { id: string; names: Obj; source: string };
type Lot = {
  id: string;
  names: Obj;
  plus: string;
  add: string;
  subtract: string;
  reverse_at_night: boolean;
  source: string;
};
type LotSet = { id: string; default?: boolean; names: Obj; lots: string[]; source: string };
type Pattern = {
  id: string;
  names: Obj;
  nodes: string[];
  edges: [string, string, string][];
  suppresses?: string[];
  source: string;
};
type Cluster = { id: string; names: Obj; by: string; min_bodies: number; source: string };

const sect = lotsDoc.sect as { default: string; source: string; rules: Rule[] };
const lots = lotsDoc.lots as Lot[];
const lotSets = lotsDoc.lot_sets as LotSet[];
const patterns = patternsDoc.patterns as Pattern[];
const clusters = patternsDoc.clusters as Cluster[];
const parallels = patternsDoc.parallels as {
  source: string;
  orb: number;
  bodies: string[];
  out_of_bounds: { boundary: string; exclude: string[] };
};

/** The closed lot formula: lon = plus + add - subtract, mod 360; the arcs swap by night when the lot reverses. */
const lotLon = (lot: Lot, at: Record<string, number>, night: boolean) => {
  const [add, sub] =
    night && lot.reverse_at_night ? [lot.subtract, lot.add] : [lot.add, lot.subtract];
  return ((((at[lot.plus] ?? 0) + (at[add] ?? 0) - (at[sub] ?? 0)) % 360) + 360) % 360;
};
const sep = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

describe('western-astrology pack: the extra-block files', () => {
  it('lists the new files in method.yaml, keeps version 1.0.0 and CC0, and holds the fixed-star file apart from lots and patterns', () => {
    expect(method).toMatchObject({
      id: 'western-astrology',
      version: '1.0.0',
      publisher: 'builtin',
      adapter: 'western-astrology',
      license: { spdx: 'CC0-1.0' },
    });
    expect(method.data).toEqual([
      './aspects.yaml',
      './orbs.yaml',
      './bodies.yaml',
      './lots.yaml',
      './patterns.yaml',
      './fixed-stars.yaml', // MM.4b fixed stars (the timing files stay the last two)
      './rulerships.yaml', // MM.4a (Western timing): the rulership sets and the year lengths
      './year-lengths.yaml',
    ]);
    expect(readdirSync(dir).sort()).toEqual([
      'ATTRIBUTION.md',
      'aspects.yaml',
      'bodies.yaml',
      'fixed-stars.yaml',
      'lots.yaml',
      'method.yaml',
      'orbs.yaml',
      'patterns.yaml',
      'rulerships.yaml',
      'year-lengths.yaml',
    ]);
    for (const f of ['lots.yaml', 'patterns.yaml'])
      expect(raw(f), f).not.toMatch(/fixed.?star|sefstars/i);
  });

  it('has the section keys the reader looks for and no other top-level key', () => {
    expect(keysOf(lotsDoc)).toEqual(['lot_sets', 'lots', 'sect', 'source']);
    expect(keysOf(patternsDoc)).toEqual([
      'clusters',
      'include_angles',
      'parallels',
      'patterns',
      'source',
    ]);
    // None of the old section keys is reused: the three old sections are hashed and read as before.
    for (const doc of [lotsDoc, patternsDoc])
      for (const k of ['aspects', 'presets', 'bodies'])
        expect(Object.hasOwn(doc, k), k).toBe(false);
  });

  it('declares the two sect rules, the sun-house rule the default', () => {
    expect(sect.default).toBe('sun-house');
    expect(sect.rules.map((r) => r.id)).toEqual(['sun-house', 'sun-horizon']);
    for (const r of sect.rules) expect(keysOf(r), r.id).toEqual(['id', 'names', 'source']);
  });

  it('declares only the confirmed lots: Fortune (two schools) and Spirit (Valens)', () => {
    expect(lots.map((l) => l.id)).toEqual(['fortune', 'fortune-fixed', 'spirit']);
    const left = 'eros necessity courage victory nemesis marriage death'.split(' ');
    for (const l of lots) expect(left, l.id).not.toContain(l.id);
    const [fortune, fixed, spirit] = lots as [Lot, Lot, Lot];
    expect(fortune).toMatchObject({
      plus: 'asc',
      add: 'moon',
      subtract: 'sun',
      reverse_at_night: true,
    });
    expect(fixed).toMatchObject({
      plus: 'asc',
      add: 'moon',
      subtract: 'sun',
      reverse_at_night: false,
    });
    expect(spirit).toMatchObject({
      plus: 'asc',
      add: 'sun',
      subtract: 'moon',
      reverse_at_night: true,
    });
    expect(fortune.source).toContain('Firmicus');
    expect(fixed.source).toContain('Ptolemy');
    expect(spirit.source).toContain('Valens');
  });

  it('uses only the closed formula shape: operands are known bodies or a lot listed earlier', () => {
    expect(lots.length).toBeLessThanOrEqual(MAX_ROWS);
    const earlier = new Set<string>();
    for (const l of lots) {
      expect(keysOf(l), l.id).toEqual(
        ['add', 'id', 'names', 'plus', 'reverse_at_night', 'source', 'subtract'].sort(),
      );
      expect(l.id).toMatch(ID);
      expect(typeof l.reverse_at_night, l.id).toBe('boolean');
      for (const op of [l.plus, l.add, l.subtract])
        expect(bodyIds.has(op) || earlier.has(op), `${l.id}: ${op}`).toBe(true);
      expect(earlier.has(l.id), `${l.id} is listed twice`).toBe(false);
      earlier.add(l.id);
    }
  });

  it('works Lilly (1647) pp. 143-144 by the pack formula: Asc 23 Leo 27, Moon 21 Virgo 18, Sun 4 Aries 18 gives 10 Aquarius 27', () => {
    const at = { asc: 143.45, moon: 171.3, sun: 4.3 };
    const fortune = lots.find((l) => l.id === 'fortune') as Lot;
    const fixed = lots.find((l) => l.id === 'fortune-fixed') as Lot;
    expect(lotLon(fortune, at, false)).toBeCloseTo(310.45, 6);
    expect(lotLon(fixed, at, false)).toBeCloseTo(310.45, 6);
  });

  it('swaps the arcs by night only for a lot that reverses (fixture LB: 2000-01-01 00:00 UT, Greenwich, computed)', () => {
    const at = { asc: 187.0283, moon: 217.2933, sun: 279.8592 };
    const byId = (id: string) => lots.find((l) => l.id === id) as Lot;
    expect(lotLon(byId('fortune'), at, true)).toBeCloseTo(249.5942, 3);
    expect(lotLon(byId('fortune-fixed'), at, true)).toBeCloseTo(124.4624, 3);
    expect(lotLon(byId('spirit'), at, true)).toBeCloseTo(124.4624, 3);
    expect(lotLon(byId('spirit'), at, false)).not.toBeCloseTo(124.4624, 3);
  });

  it('has the two lot sets, reversed the default, each naming lots the file declares', () => {
    expect(lotSets.map((s) => s.id)).toEqual(['reversed', 'ptolemy-lilly']);
    expect(lotSets.filter((s) => s.default === true).map((s) => s.id)).toEqual(['reversed']);
    expect(lotSets[0]?.lots).toEqual(['fortune', 'spirit']);
    expect(lotSets[1]?.lots).toEqual(['fortune-fixed']);
    const ids = new Set(lots.map((l) => l.id));
    for (const s of lotSets) {
      expect(s.id).toMatch(ID);
      for (const l of s.lots) expect(ids.has(l), `${s.id}.${l}`).toBe(true);
    }
  });

  it('declares the six patterns, each a complete graph of aspects the pack holds, with the smaller patterns it hides', () => {
    expect(patterns.map((p) => p.id)).toEqual([
      'grand-trine',
      't-square',
      'grand-cross',
      'yod',
      'kite',
      'mystic-rectangle',
    ]);
    expect(patterns.length).toBeLessThanOrEqual(MAX_ROWS);
    const ids = new Set(patterns.map((p) => p.id));
    for (const p of patterns) {
      expect(p.id).toMatch(ID);
      expect(p.nodes.length === 3 || p.nodes.length === 4, p.id).toBe(true);
      expect(new Set(p.nodes).size, p.id).toBe(p.nodes.length);
      const pairs = new Set<string>();
      for (const [x, y, asp] of p.edges) {
        expect(p.nodes, `${p.id} ${x}`).toContain(x);
        expect(p.nodes, `${p.id} ${y}`).toContain(y);
        expect(x, p.id).not.toBe(y);
        expect(aspectAngle.has(asp), `${p.id}: ${asp}`).toBe(true);
        pairs.add([x, y].sort().join(''));
      }
      expect(pairs.size, `${p.id}: every pair of members has exactly one aspect`).toBe(
        p.edges.length,
      );
      expect(p.edges.length, p.id).toBe((p.nodes.length * (p.nodes.length - 1)) / 2);
      for (const s of p.suppresses ?? []) {
        expect(ids.has(s), `${p.id} suppresses ${s}`).toBe(true);
        const smaller = patterns.find((q) => q.id === s) as Pattern;
        expect(smaller.nodes.length, `${p.id} suppresses ${s}`).toBeLessThan(p.nodes.length);
      }
    }
    expect(Object.fromEntries(patterns.map((p) => [p.id, p.suppresses ?? []]))).toMatchObject({
      'grand-cross': ['t-square'],
      kite: ['grand-trine'],
    });
  });

  it('can lay each pattern on a circle so that every edge is exactly its aspect angle (no typo in the geometry)', () => {
    for (const p of patterns) {
      const [first, ...rest] = p.nodes as [string, ...string[]];
      const edge = (x: string, y: string) =>
        p.edges.find(([a, b]) => (a === x && b === y) || (a === y && b === x)) as [
          string,
          string,
          string,
        ];
      const angle = (x: string, y: string) => aspectAngle.get(edge(x, y)[2]) as number;
      let found = false;
      for (let mask = 0; mask < 2 ** rest.length && !found; mask++) {
        const at: Record<string, number> = { [first]: 0 };
        rest.forEach((n, i) => {
          at[n] = (mask >> i) & 1 ? -angle(first, n) : angle(first, n);
        });
        found = p.edges.every(
          ([x, y, asp]) =>
            Math.abs(sep(at[x] ?? 0, at[y] ?? 0) - (aspectAngle.get(asp) as number)) < 1e-9,
        );
      }
      expect(found, p.id).toBe(true);
    }
  });

  it('declares the stellium by sign (three or more bodies in one sign) and keeps the angles out of the patterns', () => {
    expect(patternsDoc.include_angles).toBe(false);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]).toMatchObject({ id: 'stellium', by: 'sign', min_bodies: 3 });
    expect(keysOf(clusters[0] as Obj)).toEqual(['by', 'id', 'min_bodies', 'names', 'source']);
  });

  it('holds the parallels data: orb 1 degree (secondary only), the ten planets, out of bounds by the mean obliquity without the Sun', () => {
    expect(keysOf(parallels)).toEqual(['bodies', 'orb', 'out_of_bounds', 'source']);
    expect(parallels.orb).toBe(1);
    expect(parallels.bodies).toEqual(bodies.filter((b) => b.group === 'planet').map((b) => b.id));
    expect(parallels.out_of_bounds).toEqual({ boundary: 'mean-obliquity', exclude: ['sun'] });
    for (const b of [...parallels.bodies, ...parallels.out_of_bounds.exclude])
      expect(bodyIds.has(b), b).toBe(true);
    expect(parallels.source).toContain('secondary sources only');
    expect(parallels.source).toMatch(/IAU 2006/);
  });

  it("has a source note on every table and every row, and the thresholds labelled as the pack's own definitions", () => {
    for (const doc of [lotsDoc, patternsDoc]) expect(hasSource(doc), 'file').toBe(true);
    expect(hasSource(sect as unknown as Obj)).toBe(true);
    expect(hasSource(parallels as unknown as Obj)).toBe(true);
    for (const row of [...sect.rules, ...lots, ...lotSets, ...patterns, ...clusters])
      expect(hasSource(row as unknown as Obj), row.id).toBe(true);
    expect(patternsDoc.source as string).toMatch(/this pack's definitions/);
    expect(patternsDoc.source as string).toMatch(/secondary/);
    for (const p of patterns) expect(p.source, p.id).toMatch(/^Definition of this pack/);
    expect(clusters[0]?.source).toMatch(/^Definition of this pack/);
    expect(sect.source).toMatch(/not by a primary text/);
    for (const id of [...sect.rules, ...lotSets, ...clusters].map((r) => r.id))
      expect(id).toMatch(ID);
  });

  it('stores names only: an English name per row, no meaning, no gloss, no zh string (the native reader settles those)', () => {
    for (const row of [...sect.rules, ...lots, ...lotSets, ...patterns, ...clusters]) {
      expect(keysOf(row.names), row.id).toEqual(['en']);
      expect(typeof row.names.en, row.id).toBe('string');
    }
    const allowedKeys =
      /^(id|names|source|plus|add|subtract|reverse_at_night|default|lots|nodes|edges|suppresses|by|min_bodies)$/;
    for (const row of [...lots, ...lotSets, ...patterns, ...clusters])
      for (const k of Object.keys(row)) expect(k, `${row.id}.${k}`).toMatch(allowedKeys);
  });

  it('passes the P2 word lists in every string (no second person, no prediction, no judgement)', () => {
    const found: string[] = [];
    const walk = (node: unknown, where: string): void => {
      if (typeof node === 'string') {
        for (const f of p2Findings(node, 'en')) found.push(`${where}: ${f.category} "${f.word}"`);
      }
      if (typeof node !== 'object' || node === null) return;
      for (const [k, v] of Object.entries(node)) walk(v, `${where}.${k}`);
    };
    walk(lotsDoc, 'lots.yaml');
    walk(patternsDoc, 'patterns.yaml');
    expect(found).toEqual([]);
  });

  it('validates as a folder with zero errors and zero warnings (the engine validator)', async () => {
    const result = validatePack(await readPackDir(dir));
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });
});

describe('western-astrology pack: fixed-stars.yaml (MM.4b fixed stars)', () => {
  type Star = { id: string; lib: string; v: number; class: number; names: Obj };
  type StarSetRow = { id: string; default?: boolean; names: Obj; stars: string[]; source: string };
  type OrbRow = {
    id: string;
    default?: boolean;
    names: Obj;
    orbs: Record<string, number>;
    source: string;
  };
  const stars = starsDoc.stars as Star[];
  const sets = starsDoc.star_sets as StarSetRow[];
  const orbRows = starsDoc.star_orbs as OrbRow[];
  const LIB = /^[A-Za-z][A-Za-z0-9 ]{0,31},[A-Za-z0-9]{2,8}$/;

  it('has the section keys the reader looks for and no other, and none of the old section keys', () => {
    expect(keysOf(starsDoc)).toEqual(['source', 'star_orbs', 'star_sets', 'stars']);
    for (const k of ['aspects', 'presets', 'bodies', 'lots', 'patterns', 'parallels'])
      expect(Object.hasOwn(starsDoc, k), k).toBe(false);
  });

  it('holds the sixteen stars: a library name string of the allowed shape, the file V magnitude, a class that is V rounded (at least 1), names in three languages', () => {
    expect(stars.map((s) => s.id)).toEqual([
      'aldebaran',
      'regulus',
      'antares',
      'fomalhaut',
      'algol',
      'alcyone',
      'capella',
      'sirius',
      'procyon',
      'alkaid',
      'algorab',
      'spica',
      'arcturus',
      'alphecca',
      'vega',
      'deneb-algedi',
    ]);
    expect(stars.length).toBeLessThanOrEqual(MAX_ROWS);
    expect(new Set(stars.map((s) => s.lib)).size).toBe(stars.length);
    for (const s of stars) {
      expect(keysOf(s as unknown as Obj), s.id).toEqual(['class', 'id', 'lib', 'names', 'v']);
      expect(s.id).toMatch(ID);
      expect(s.lib, s.id).toMatch(LIB);
      expect(s.class, s.id).toBe(Math.max(1, Math.round(s.v)));
      expect(keysOf(s.names), s.id).toEqual(['en', 'zh-CN', 'zh-TW']);
    }
  });

  it('holds the orb row robson-1923 (7.5, 5.5, 3.6667 and 1.5 degrees for the classes 1 to 4, the default) and gives every class in use an orb', () => {
    expect(orbRows.map((r) => r.id)).toEqual(['robson-1923']);
    expect(orbRows[0]).toMatchObject({
      default: true,
      orbs: { 1: 7.5, 2: 5.5, 3: 3.6667, 4: 1.5 },
    });
    expect(orbRows[0]?.source).toMatch(/Robson/);
    for (const s of stars) expect(orbRows[0]?.orbs, s.id).toHaveProperty(String(s.class));
  });

  it('holds the royal set (the four Robson names, the default) and the behenian set (the fifteen of Agrippa, with the secondary-source note)', () => {
    expect(sets.map((x) => x.id)).toEqual(['royal', 'behenian']);
    expect(sets.filter((x) => x.default).map((x) => x.id)).toEqual(['royal']);
    expect(sets[0]?.stars).toEqual(['aldebaran', 'regulus', 'antares', 'fomalhaut']);
    expect(sets[1]?.stars).toHaveLength(15);
    expect(new Set(sets[1]?.stars).size).toBe(15);
    expect(sets[1]?.source).toMatch(/secondary source/);
    const ids = new Set(stars.map((s) => s.id));
    for (const x of sets) for (const id of x.stars) expect(ids.has(id), `${x.id}.${id}`).toBe(true);
  });

  it('has a source note on the table and on every orb row and set, and no star row says what a star means', () => {
    expect(hasSource(starsDoc)).toBe(true);
    for (const row of [...orbRows, ...sets])
      expect(hasSource(row as unknown as Obj), row.id).toBe(true);
    expect(starsDoc.source as string).toMatch(/not part of this pack/);
    for (const row of [...orbRows, ...sets])
      expect(keysOf(row.names), row.id).toEqual(['en', 'zh-CN', 'zh-TW']);
    const allowed = /^(id|names|lib|v|class)$/;
    for (const s of stars)
      for (const k of Object.keys(s)) expect(k, `${s.id}.${k}`).toMatch(allowed);
  });

  it('passes the P2 word lists in every string, in English and in Chinese (the Chinese lint matches 会 anywhere)', () => {
    const found: string[] = [];
    const walk = (node: unknown, where: string): void => {
      if (typeof node === 'string') {
        for (const lang of ['en', 'zh-CN', 'zh-TW'])
          for (const f of p2Findings(node, lang))
            found.push(`${where}: ${lang} ${f.category} "${f.word}"`);
        if (node.includes('会')) found.push(`${where}: 会`);
      }
      if (typeof node !== 'object' || node === null) return;
      for (const [k, v] of Object.entries(node)) walk(v, `${where}.${k}`);
    };
    walk(starsDoc, 'fixed-stars.yaml');
    expect(found).toEqual([]);
  });
});
