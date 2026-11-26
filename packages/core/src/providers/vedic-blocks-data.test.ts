// The pack files of the Vedic blocks (MM.5b, MM.5d): `vargas.yaml`, `ashtakavarga.yaml` and `rules.yaml`, the reader that takes them and the
// hostile-input checks of the loader (ADR-0042 L3/L4 style). The drafts of docs/handoffs/mm-5b-status.md and mm-5d-status.md are embedded in
// `vedic-blocks-test-util.ts`; when the pack-writer's files exist (the env var MM5BD_HOLD names the root of their folder, else the built-in
// pack folder) a test compares them with the embedded drafts and runs the reader on them.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { p2Findings } from '../guides/p2.js';
import { contentHash } from './chart-data.js';
import { BUILTIN, REPO } from './chart-data-test-util.js';
import { parseVedicBlocks, VEDIC_BLOCK_FILES } from './vedic-blocks-data.js';
import {
  ASHTAKAVARGA_YAML,
  HELD_VARGAS_YAML,
  RULES_YAML,
  VARGAS_YAML,
} from './vedic-blocks-test-util.js';

// biome-ignore lint/suspicious/noExplicitAny: a test edits parsed YAML in place
type Doc = Record<string, any>;
const fresh = (yaml: string): Doc => parse(yaml) as Doc;
const FILES = {
  vargas: VARGAS_YAML,
  ashtakavarga: ASHTAKAVARGA_YAML,
  rules: RULES_YAML,
} as const;
const files = (docs: Partial<Record<keyof typeof FILES, unknown>>) =>
  Object.fromEntries(Object.entries(docs).map(([k, v]) => [`./${k}.yaml`, v]));
const all = () =>
  files({
    vargas: fresh(VARGAS_YAML),
    ashtakavarga: fresh(ASHTAKAVARGA_YAML),
    rules: fresh(RULES_YAML),
  });
const OK = parseVedicBlocks(all());

/** Refused: a problem is reported, no table is returned, and the message says what is wrong. */
function refused(
  which: keyof typeof FILES,
  edit: (d: Doc) => void,
  message: RegExp,
  only?: (typeof VEDIC_BLOCK_FILES)[number][],
) {
  const d = fresh(FILES[which]);
  edit(d);
  const r = parseVedicBlocks(files({ [which]: d }), only);
  expect(r.problems.length, 'a problem is reported').toBeGreaterThan(0);
  expect(r.problems.map((p) => p.message).join('\n')).toMatch(message);
  expect(r.data).toEqual({ vargas: null, ashtakavarga: null, rules: null });
}

describe('the built-in files as drafted', () => {
  it('are valid, and each of the three tables comes out with its hash', () => {
    expect(OK.problems).toEqual([]);
    expect(OK.warnings).toEqual([]);
    expect(OK.data.vargas?.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(OK.data.vargas?.hash).toBe(contentHash({ vargas: fresh(VARGAS_YAML) }));
    expect(
      new Set([OK.data.vargas?.hash, OK.data.ashtakavarga?.hash, OK.data.rules?.hash]).size,
    ).toBe(3);
  });
  it('the hash follows the content and not the key order or the formatting', () => {
    const d = fresh(VARGAS_YAML);
    const reordered = { tables: d.tables, sets: d.sets, names: d.names, schema: d.schema };
    expect(parseVedicBlocks(files({ vargas: reordered })).data.vargas?.hash).toBe(
      OK.data.vargas?.hash,
    );
    d.names[0].latin = 'Rasi';
    expect(parseVedicBlocks(files({ vargas: d })).data.vargas?.hash).not.toBe(OK.data.vargas?.hash);
  });
  it('vargas.yaml: sixteen names; the four lists of the tradition, each inside the next; one default set and one default table that holds the sixteen', () => {
    const v = OK.data.vargas;
    expect(Object.keys(v?.names ?? {}).map(Number)).toEqual([
      1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60,
    ]);
    expect(v?.sets.map((s) => [s.id, s.vargas.length, s.default])).toEqual([
      ['shodasavarga', 16, true],
      ['dashavarga', 10, false],
      ['saptavarga', 7, false],
      ['shadvarga', 6, false],
    ]);
    const by = (id: string) => v?.sets.find((s) => s.id === id)?.vargas ?? [];
    expect(by('shodasavarga')).toEqual([1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60]);
    expect(by('dashavarga')).toEqual([1, 2, 3, 7, 9, 10, 12, 16, 30, 60]);
    expect(by('saptavarga')).toEqual([1, 2, 3, 7, 9, 12, 30]);
    expect(by('shadvarga')).toEqual([1, 2, 3, 9, 12, 30]);
    expect(by('shadvarga').every((n) => by('saptavarga').includes(n))).toBe(true);
    expect(by('saptavarga').every((n) => by('dashavarga').includes(n))).toBe(true);
    expect(by('dashavarga').every((n) => by('shodasavarga').includes(n))).toBe(true);
    expect([v?.default_set, v?.default_table]).toEqual(['shodasavarga', 'bphs']);
    expect(v?.tables.map((t) => [t.id, t.rules.length, t.default])).toEqual([
      ['bphs', 16, true],
      ['d60-from-aries', 1, false],
      ['d2-parivritti', 1, false],
    ]);
  });
  it('ashtakavarga.yaml: pvr-form is the default and holds 64 rows, each pair of target and source once, every list strictly increasing; libraries-form is its four replaced lists, and the totals (computed, not a published value)', () => {
    const d = fresh(ASHTAKAVARGA_YAML);
    expect(d.default).toBe('pvr-form');
    const rows = d.tables['pvr-form'].rows as { target: string; from: string; houses: number[] }[];
    expect(rows).toHaveLength(64);
    expect(new Set(rows.map((r) => `${r.target}/${r.from}`)).size).toBe(64);
    for (const r of rows)
      expect(r.houses.every((h, i) => i === 0 || h > (r.houses[i - 1] as number))).toBe(true);
    expect(d.tables['libraries-form'].rows).toHaveLength(4);
    expect(OK.data.ashtakavarga?.tables.map((t) => [t.id, t.base, t.totals])).toEqual([
      ['pvr-form', undefined, [48, 49, 39, 54, 56, 52, 39, 49]],
      ['libraries-form', 'pvr-form', [48, 49, 39, 54, 56, 52, 39, 49]],
    ]);
  });
  it('rules.yaml: six rules of the two kinds in three sets; every house list strictly increasing; a cite of at most 80 characters; the default set is with-2', () => {
    const d = fresh(RULES_YAML);
    const r = OK.data.rules;
    expect(r?.default_set).toBe('with-2');
    expect(r?.rules.map((x) => x.id)).toEqual([
      'mars-core',
      'mars-with-2',
      'mars-wide',
      'seven-in-arc',
      'saturn-moon-3',
      'saturn-moon-5',
    ]);
    expect(r?.sets.map((s) => [s.id, s.rules])).toEqual([
      ['with-2', ['mars-with-2', 'seven-in-arc', 'saturn-moon-3']],
      ['core', ['mars-core', 'seven-in-arc', 'saturn-moon-3']],
      ['wide', ['mars-wide', 'seven-in-arc', 'saturn-moon-5']],
    ]);
    for (const t of Object.values(d.tables) as Doc[]) {
      expect(t.cite.length).toBeLessThanOrEqual(80);
      if (t.houses)
        expect(t.houses.every((h: number, i: number) => i === 0 || h > t.houses[i - 1])).toBe(true);
    }
    expect(
      r?.rules.filter((x) => x.kind === 'house-from' && x.instant === 'as-of').map((x) => x.id),
    ).toEqual(['saturn-moon-3', 'saturn-moon-5']);
  });
  it('every source note is at most 600 characters, and every table and set of the three files has one', () => {
    const notes = (n: unknown, out: string[] = []): string[] => {
      if (Array.isArray(n)) for (const x of n) notes(x, out);
      else if (n && typeof n === 'object')
        for (const [k, v] of Object.entries(n)) {
          if (k === 'source') out.push(v as string);
          else notes(v, out);
        }
      return out;
    };
    for (const y of Object.values(FILES))
      for (const s of notes(fresh(y))) expect(s.length).toBeLessThanOrEqual(600);
    const v = fresh(VARGAS_YAML);
    for (const x of [...v.sets, ...Object.values(v.tables)] as Doc[])
      expect(typeof x.source).toBe('string');
    for (const x of Object.values(fresh(ASHTAKAVARGA_YAML).tables) as Doc[])
      expect(typeof x.source).toBe('string');
    const r = fresh(RULES_YAML);
    for (const x of [...Object.values(r.tables), ...Object.values(r.sets)] as Doc[])
      expect(typeof x.source).toBe('string');
  });
  it('P2: outside the source notes the data holds no word of the P2 lists and nothing that reads as a verdict, and no character of the Chinese catalogs; no tradition name or Sanskrit word for a mark anywhere, notes and comments included', () => {
    const strings = (n: unknown, out: string[] = []): string[] => {
      if (typeof n === 'string') out.push(n);
      else if (Array.isArray(n)) for (const x of n) strings(x, out);
      else if (n && typeof n === 'object')
        for (const [k, v] of Object.entries(n)) {
          out.push(k);
          if (k !== 'source') strings(v, out);
        }
      return out;
    };
    const words =
      /auspicious|lucky|benefic|malefic|strong|weak|\bgood\b|\bbad\b|harm|danger|evil|severity|remedy|verdict|score/i;
    for (const y of Object.values(FILES)) {
      for (const s of strings(fresh(y))) {
        expect(s).not.toMatch(words);
        expect(p2Findings(s, 'en'), s).toEqual([]);
      }
      expect(y).not.toMatch(/[㐀-鿿]/);
    }
    // the names the sources give the three placements, and the two words for the mark, are kept out of the pack (the list lives here only)
    const names =
      /manglik|kuja|mangal|kala[ -]?sarpa|kaal[ -]?sarp|sade[ -]?sati|sadhe[ -]?sati|ashtama|ardhashtama|dhaiya|panoti|dosha|bindu|rekha|vargottama|shashtiamsa name/i;
    for (const y of [...Object.values(FILES), HELD_VARGAS_YAML]) expect(y).not.toMatch(names);
  });
});

describe('the pack files are optional and read by name', () => {
  it('a pack with none of the three files is valid and gives null for each (the block is then `not_in_pack`)', () => {
    const r = parseVedicBlocks({ './rashi.yaml': { schema: 'x', tables: {} } });
    expect(r).toEqual({
      data: { vargas: null, ashtakavarga: null, rules: null },
      problems: [],
      warnings: [],
    });
  });
  it('a file is found by its name in any folder and with .yaml, .yml or .json', () => {
    for (const path of ['vargas.yaml', 'data/vargas.yml', './x/vargas.json']) {
      const r = parseVedicBlocks({ [path]: fresh(VARGAS_YAML) });
      expect(r.problems).toEqual([]);
      expect(r.data.vargas?.default_table).toBe('bphs');
    }
  });
  it('a chart reads only the files of the blocks that are on: a bad file cannot fail a chart whose block is off, and the loader (all three) refuses it', () => {
    const bad = fresh(VARGAS_YAML);
    bad.sets[0].default = false;
    const pack = files({
      vargas: bad,
      ashtakavarga: fresh(ASHTAKAVARGA_YAML),
      rules: fresh(RULES_YAML),
    });
    const chart = parseVedicBlocks(pack, ['ashtakavarga', 'rules']);
    expect(chart.problems).toEqual([]);
    expect(chart.data.vargas).toBeNull();
    expect(chart.data.ashtakavarga?.default).toBe('pvr-form');
    const loader = parseVedicBlocks(pack);
    expect(loader.problems.length).toBeGreaterThan(0);
    expect(loader.data).toEqual({ vargas: null, ashtakavarga: null, rules: null });
  });
  it('two files of one name, or a file that is not a mapping, are refused', () => {
    const twice = parseVedicBlocks({
      './vargas.yaml': fresh(VARGAS_YAML),
      './other/vargas.yml': fresh(VARGAS_YAML),
    });
    expect(twice.problems.map((p) => p.message).join()).toMatch(
      /Two data files are named `vargas`/,
    );
    expect(
      parseVedicBlocks({ './rules.yaml': [] })
        .problems.map((p) => p.message)
        .join(),
    ).toMatch(/must be a mapping/);
  });
});

describe('hostile and malformed vargas.yaml is refused (the 29 variants of the evidence step, and more)', () => {
  const bphs = (d: Doc) => d.tables.bphs.rules as Doc[];
  const r = (d: Doc, n: number) => bphs(d).find((x) => x.varga === n) as Doc;
  const V = (name: string, edit: (d: Doc) => void, message: RegExp) =>
    it(name, () => refused('vargas', edit, message));
  V(
    'a reserved key (__proto__)',
    (d) =>
      Object.defineProperty(d.tables.bphs, '__proto__', {
        value: {},
        enumerable: true,
        configurable: true,
        writable: true,
      }),
    /reserved key/,
  );
  V('a reserved key (constructor)', (d) => (d.tables.bphs.constructor = {}), /reserved key/);
  V('a reserved key (prototype)', (d) => (d.names[0].prototype = 1), /reserved key/);
  V(
    'more than 200,000 values',
    (d) => (d.tables.bphs.pad = new Array(200_001).fill(0)),
    /too large/,
  );
  V(
    '61 tables',
    (d) => {
      for (let i = 0; i < 61; i++) d.tables[`t${i}`] = structuredClone(d.tables['d60-from-aries']);
    },
    /more than 60 entries/,
  );
  V(
    'a table id that is not a plain id',
    (d) => (d.tables.D60_X = d.tables['d60-from-aries']),
    /not a valid id/,
  );
  V('two default tables', (d) => (d.tables['d60-from-aries'].default = true), /Exactly one table/);
  V('no default table', (d) => delete d.tables.bphs.default, /Exactly one table/);
  V('no default set', (d) => delete d.sets[0].default, /Exactly one set/);
  V('two default sets', (d) => (d.sets[1].default = true), /Exactly one set/);
  V(
    'a set naming a number with no rule (and no name)',
    (d) => d.sets[0].vargas.push(5),
    /no name|no rule/,
  );
  V(
    'a set naming a number that has a name and no rule in the default table',
    (d) => {
      d.names.push({ varga: 5, latin: 'Panchamsa' });
      d.sets[0].vargas.push(5);
    },
    /no rule in the default table/,
  );
  V(
    'a non-default table with a number the default lacks',
    (d) => {
      d.names.push({ varga: 5, latin: 'Panchamsa' });
      d.tables['d60-from-aries'].rules.push({
        varga: 5,
        parts: 5,
        step: 1,
        by: 'all',
        start_sign: { all: 1 },
      });
    },
    /which the default table lacks/,
  );
  V('a missing class', (d) => delete r(d, 9).start_from_natal.dual, /class `dual` is missing/);
  V('an unknown class', (d) => (r(d, 9).start_from_natal.cardinal = 1), /not a class/);
  V('a start of 13', (d) => (r(d, 9).start_from_natal.dual = 13), /from 1 to 12/);
  V('a start of 0', (d) => (r(d, 16).start_sign.dual = 0), /from 1 to 12/);
  V('a step of 0', (d) => (r(d, 9).step = 0), /`step`/);
  V('a step of 12', (d) => (r(d, 9).step = 12), /`step`/);
  V('parts of 0', (d) => (r(d, 9).parts = 0), /`parts`/);
  V('parts of 61', (d) => (r(d, 9).parts = 61), /`parts`/);
  V(
    'both starts',
    (d) => (r(d, 9).start_sign = { movable: 1, fixed: 1, dual: 1 }),
    /exactly one of/,
  );
  V('neither start', (d) => delete r(d, 9).start_from_natal, /exactly one of/);
  V(
    'ranges that do not increase',
    (d) => (r(d, 30).ranges.odd[1] = { to: 4, sign: 11 }),
    /increase/,
  );
  V('ranges that do not end at 30', (d) => (r(d, 30).ranges.even.at(-1).to = 29), /end at 30/);
  V('a range with a to of 0', (d) => (r(d, 2).ranges.odd[0].to = 0), /increase/);
  V(
    'a key that refers to another rule (extends)',
    (d) => (r(d, 9).extends = 'd1'),
    /`extends` is not in the vocabulary/,
  );
  V(
    'a key that refers to another rule (from)',
    (d) => (r(d, 12).from = 'd9'),
    /`from` is not in the vocabulary/,
  );
  V(
    'a by: sign list of 11',
    (d) => d.tables['d2-parivritti'].rules[0].ranges.pop(),
    /list of twelve/,
  );
  V(
    'a by: sign list of 13',
    (d) => d.tables['d2-parivritti'].rules[0].ranges.push([{ to: 30, sign: 1 }]),
    /list of twelve/,
  );
  V(
    'a source of 601 characters',
    (d) => (d.tables.bphs.source = 'x'.repeat(601)),
    /600 characters/,
  );
  V('a rule source of 601 characters', (d) => (r(d, 9).source = 'x'.repeat(601)), /600 characters/);
  V('parts beside ranges', (d) => (r(d, 30).parts = 5), /no `parts`, `step` or start/);
  V('a sign of 13 in ranges', (d) => (r(d, 2).ranges.odd[0].sign = 13), /sign from 1 to 12/);
  V('a name that is not Latin', (d) => (d.names[0].latin = 'Rashi9'), /Latin spelling/);
  V('a number without a name', (d) => d.names.pop(), /has no name/);
  V('a name twice', (d) => d.names.push({ varga: 1, latin: 'Rashi' }), /named twice/);
  V('an unknown top key', (d) => (d.schools = {}), /not a key of vargas.yaml/);
  V(
    'a schema that is not this file’s',
    (d) => (d.schema = 'seshatlas/vedic-vargas/v2'),
    /`schema` must be/,
  );
  V('an unknown key in a table', (d) => (d.tables.bphs.extends = 'x'), /holds `name`, `default`/);
  V('an unknown key in a set', (d) => (d.sets[0].weight = 1), /A set must be/);
  V('a varga of 61 or 0', (d) => (r(d, 9).varga = 61), /`varga`/);
  V('a by that is not one of the five', (d) => (r(d, 9).by = 'cardinal'), /`by` must be one of/);
  V(
    'two rules for one varga in a table',
    (d) => bphs(d).push(structuredClone(r(d, 9))),
    /two rules for one varga/,
  );
  V('a set listing a number twice', (d) => d.sets[0].vargas.push(1), /A set must be/);
  V('a set id that is not a plain id', (d) => (d.sets[0].id = 'Shoda sa'), /A set must be/);
  V('no tables', (d) => (d.tables = {}), /defines nothing/);
  V(
    'a start list for by: sign that is not twelve long',
    (d) => {
      d.tables.bphs.rules.push({
        varga: 11,
        parts: 11,
        step: 1,
        by: 'sign',
        start_sign: [1, 2, 3],
      });
      d.names.push({ varga: 11, latin: 'Ekadashamsa' });
    },
    /list of twelve/,
  );
});

describe('hostile and malformed ashtakavarga.yaml is refused', () => {
  const rows = (d: Doc) => d.tables['pvr-form'].rows as [Doc, ...Doc[]];
  const A = (name: string, edit: (d: Doc) => void, message: RegExp) =>
    it(name, () => refused('ashtakavarga', edit, message));
  A(
    'a reserved key',
    (d) =>
      Object.defineProperty(d.tables['pvr-form'], '__proto__', {
        value: {},
        enumerable: true,
        configurable: true,
        writable: true,
      }),
    /reserved key/,
  );
  A(
    'more than 200,000 values',
    (d) => (d.tables['pvr-form'].pad = new Array(200_001).fill(0)),
    /too large/,
  );
  A(
    '61 tables',
    (d) => {
      for (let i = 0; i < 61; i++) d.tables[`t${i}`] = structuredClone(d.tables['libraries-form']);
    },
    /more than 60 entries/,
  );
  A(
    'a table id that is not a plain id',
    (d) => (d.tables.PVR_form = d.tables['libraries-form']),
    /not a valid id/,
  );
  A(
    'a row sum that differs from totals',
    (d) => (d.tables['pvr-form'].totals.sun = 47),
    /do not add to its `totals`/,
  );
  A(
    'a row repeated (another row gone)',
    (d) => (rows(d)[1] = structuredClone(rows(d)[0])),
    /listed twice/,
  );
  A('a 65th row', (d) => rows(d).push(structuredClone(rows(d)[0])), /list of 1 to 64 rows/);
  A('a row missing', (d) => rows(d).pop(), /needs all 64 rows/);
  A('a house of 0', (d) => (rows(d)[0].houses[0] = 0), /different whole numbers from 1 to 12/);
  A('a house of 13', (d) => (rows(d)[0].houses[0] = 13), /different whole numbers from 1 to 12/);
  A(
    'a house listed twice',
    (d) => (rows(d)[0].houses[1] = rows(d)[0].houses[0]),
    /different whole numbers from 1 to 12/,
  );
  A('a row with no houses', (d) => (rows(d)[0].houses = []), /different whole numbers/);
  A(
    'a target or a source that is not one of the eight',
    (d) => (rows(d)[0].from = 'rahu'),
    /one of sun, moon/,
  );
  A('a key a row does not know', (d) => (rows(d)[0].weight = 1), /\{ target, from, houses \}/);
  A(
    'a base that does not exist',
    (d) => (d.tables['libraries-form'].base = 'nope'),
    /which the file lacks/,
  );
  A(
    'a base that names a base itself',
    (d) => {
      d.tables.third = { ...structuredClone(d.tables['libraries-form']), base: 'libraries-form' };
    },
    /itself has a `base`/,
  );
  A(
    'a table that is its own base',
    (d) => (d.tables['libraries-form'].base = 'libraries-form'),
    /another table/,
  );
  A(
    'a default that names a missing table',
    (d) => (d.default = 'nope'),
    /`default` must name a table/,
  );
  A('no default', (d) => delete d.default, /`default` must name a table/);
  A(
    'totals that miss a target',
    (d) => delete d.tables['pvr-form'].totals.lagna,
    /totals` must give/,
  );
  A(
    'a table without a base and without totals',
    (d) => delete d.tables['pvr-form'].totals,
    /needs `totals`/,
  );
  A(
    'a source of 601 characters',
    (d) => (d.tables['pvr-form'].source = 'x'.repeat(601)),
    /600 characters/,
  );
  A('an unknown top key', (d) => (d.reductions = {}), /not a key of ashtakavarga.yaml/);
  A(
    'an unknown key in a table',
    (d) => (d.tables['pvr-form'].pinda = 1),
    /holds `name`, `source`, `totals`/,
  );
  A(
    'a replacing row that changes a total',
    (d) => d.tables['libraries-form'].rows[0].houses.pop(),
    /do not add to its `totals`/,
  );
  A(
    'a schema that is not this file’s',
    (d) => (d.schema = 'seshatlas/vedic-rules/v1'),
    /`schema` must be/,
  );
});

describe('hostile and malformed rules.yaml is refused', () => {
  const T = (d: Doc, id: string) => d.tables[id] as Doc;
  const R = (name: string, edit: (d: Doc) => void, message: RegExp) =>
    it(name, () => refused('rules', edit, message));
  R(
    'a reserved key',
    (d) =>
      Object.defineProperty(T(d, 'mars-core'), '__proto__', {
        value: {},
        enumerable: true,
        configurable: true,
        writable: true,
      }),
    /reserved key/,
  );
  R(
    'more than 200,000 values',
    (d) => (T(d, 'mars-core').pad = new Array(200_001).fill(0)),
    /too large/,
  );
  R(
    '61 rules',
    (d) => {
      for (let i = 0; i < 61; i++) d.tables[`r${i}`] = structuredClone(d.tables['mars-core']);
    },
    /more than 60 entries/,
  );
  R(
    'a rule id that is not a plain id',
    (d) => (d.tables.Mars_core = d.tables['mars-core']),
    /not a valid id/,
  );
  R(
    'a rule of a kind the code does not know',
    (d) => (T(d, 'mars-core').kind = 'house-to'),
    /kind` must be one of/,
  );
  R(
    'a reference that is not one of the three',
    (d) => (T(d, 'mars-core').references = ['lagna', 'mercury']),
    /references/,
  );
  R(
    'a subject that is not a graha',
    (d) => (T(d, 'mars-core').subject = 'pluto'),
    /graha `subject`/,
  );
  R('a house of 0', (d) => (T(d, 'mars-core').houses[0] = 0), /different `houses` from 1 to 12/);
  R('a house of 13', (d) => T(d, 'mars-core').houses.push(13), /different `houses` from 1 to 12/);
  R(
    'a house listed twice',
    (d) => (T(d, 'mars-core').houses[1] = T(d, 'mars-core').houses[0]),
    /different `houses`/,
  );
  R(
    'an instant that is not as-of',
    (d) => (T(d, 'saturn-moon-3').instant = 'birth'),
    /instant: as-of/,
  );
  R(
    'an instant on an arc rule',
    (d) => (T(d, 'seven-in-arc').instant = 'as-of'),
    /holds `subjects`, `arcs` and `signs` only/,
  );
  R('an arc of a count other than seven', (d) => (T(d, 'seven-in-arc').signs = 6), /signs: 7/);
  R(
    'an arc of a graha that is not a node',
    (d) => (T(d, 'seven-in-arc').arcs = ['rahu', 'sun']),
    /arcs/,
  );
  R(
    'an arc rule with a subject that is not a graha',
    (d) => (T(d, 'seven-in-arc').subjects = ['sun', 'pluto']),
    /subjects/,
  );
  R(
    'a cite of 81 characters',
    (d) => (T(d, 'mars-core').cite = 'x'.repeat(81)),
    /at most 80 characters/,
  );
  R(
    'a cite that could break a table cell',
    (d) => (T(d, 'mars-core').cite = 'a | b'),
    /plain line/,
  );
  R('no cite', (d) => delete T(d, 'mars-core').cite, /cite/);
  R(
    'a source of 601 characters',
    (d) => (T(d, 'mars-core').source = 'x'.repeat(601)),
    /600 characters/,
  );
  R(
    'a key a house-from rule does not know',
    (d) => (T(d, 'mars-core').severity = 1),
    /holds `subject`, `references`/,
  );
  R(
    'a set naming a rule the file lacks',
    (d) => d.sets.core.rules.push('nope'),
    /which the file lacks/,
  );
  R('a set naming a rule twice', (d) => d.sets.core.rules.push('mars-core'), /different rule ids/);
  R('an empty set', (d) => (d.sets.core.rules = []), /different rule ids/);
  R('a default that names a missing set', (d) => (d.default = 'nope'), /`default` must name a set/);
  R('no sets', (d) => (d.sets = {}), /defines nothing/);
  R('an unknown top key', (d) => (d.names = {}), /not a key of rules.yaml/);
  R('a schema that is not this file’s', (d) => (d.schema = 'x'), /`schema` must be/);
});

const hold = process.env.MM5BD_HOLD
  ? join(process.env.MM5BD_HOLD, 'packages/packs/methods/vedic-default')
  : BUILTIN('vedic-default');
const present = VEDIC_BLOCK_FILES.every((n) => existsSync(join(hold, `${n}.yaml`)));
describe.skipIf(!present)(
  'the pack-writer’s files (MM5BD_HOLD, else the built-in pack folder)',
  () => {
    const onDisk = (n: string) => parse(readFileSync(join(hold, `${n}.yaml`), 'utf8')) as unknown;
    it.each(VEDIC_BLOCK_FILES)('%s.yaml parses to exactly the draft of the status file', (n) => {
      expect(onDisk(n)).toEqual(fresh(FILES[n]));
    });
    it('the reader accepts the three files and reads the same tables as from the drafts, hashes included', () => {
      const r = parseVedicBlocks(
        files({
          vargas: onDisk('vargas'),
          ashtakavarga: onDisk('ashtakavarga'),
          rules: onDisk('rules'),
        }),
      );
      expect(r.problems).toEqual([]);
      expect(r.data).toEqual(OK.data);
    });
  },
);

describe('docs/CHART-DATA-PACKS.md: the two examples are real files', () => {
  const doc = readFileSync(join(REPO, 'docs/CHART-DATA-PACKS.md'), 'utf8');
  // Not the `# example-pack:` marker: the guide test of the other blocks counts those blocks exactly.
  const block = (tag: string) =>
    parse(
      new RegExp(`\`\`\`yaml\n# example-${tag}\n([\\s\\S]*?)\`\`\``).exec(doc)?.[1] ?? 'null',
    ) as Doc;
  it('the vargas example is valid and gives one set of two divisions from one table', () => {
    const r = parseVedicBlocks(files({ vargas: block('vargas: vedic / vargas\\.yaml') }));
    expect(r.problems).toEqual([]);
    expect(r.data.vargas?.sets.map((x) => [x.id, x.vargas])).toEqual([['mine', [1, 9]]]);
    expect(r.data.vargas?.tables.map((x) => [x.id, x.rules.map((y) => y.varga)])).toEqual([
      ['mine', [1, 9]],
    ]);
  });
  it('the rules example is valid and gives one rule of one set', () => {
    const r = parseVedicBlocks(files({ rules: block('rules: vedic / rules\\.yaml') }));
    expect(r.problems).toEqual([]);
    expect(r.data.rules?.sets.map((x) => [x.id, x.rules])).toEqual([['mine', ['mars-7']]]);
    expect(r.data.rules?.rules[0]).toMatchObject({
      kind: 'house-from',
      houses: [7],
      references: ['lagna', 'moon'],
    });
  });
});
