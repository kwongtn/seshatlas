// The Feng Shui chart-data parser (SPEC §12.8, §12.14, MM.7): the built-in pack as the provider reads it, the shapes it refuses, the
// hostile input rules of every chart-data pack, and a user pack that adds a table and a school of its own (the tables are data, P4).
import { beforeAll, describe, expect, it } from 'vitest';
import { readPackDir } from '../node.js';
import { parsePack } from '../packs/pack.js';
import {
  COMPASS,
  fengShuiDataIssues,
  hasFengShuiData,
  parseFengShuiData,
} from './chart-data-feng-shui.js';
import { BUILTIN } from './chart-data-test-util.js';
import { fengShuiFacts } from './feng-shui.js';
import { kuaOf } from './feng-shui-kernel.js';
import {
  birthAt,
  type FengShuiPack,
  loadFengShuiPack,
  personInput,
} from './feng-shui-test-util.js';

type Files = Record<string, Record<string, unknown>>;
let pack: FengShuiPack;
beforeAll(async () => {
  pack = await loadFengShuiPack();
});
const files = (): Files => structuredClone(pack.data) as Files;
const file = (f: Files, n: string) => {
  const k = Object.keys(f).find((x) => x.endsWith(`${n}.yaml`));
  const v = k === undefined ? undefined : f[k];
  if (!v) throw new Error(`no ${n}`);
  return v;
};
const table = (f: Files, n: string, id = 'default') =>
  (file(f, n).tables as Record<string, Record<string, unknown>>)[id] as Record<string, unknown>;
const list = (v: unknown) => v as Record<string, unknown>[];
/** The default school of a pack's `schools.yaml`. */
const school = (f: Files, id = 'default') => {
  const x = (file(f, 'schools').schools as Record<string, Record<string, unknown>>)[id];
  if (!x) throw new Error(`no school ${id}`);
  return x;
};
/** The `i`th entry of a list in a table, or a failure of the test (no non-null assertion). */
const L = (v: unknown, i: number): Record<string, unknown> => {
  const x = list(v)[i];
  if (!x) throw new Error(`no entry ${i}`);
  return x;
};
const problems = (f: Files) => parseFengShuiData(f as never).problems.map((p) => p.message);

describe('the built-in pack', () => {
  it('parses with no problem and no warning, as a feng-shui pack with two schools', () => {
    const r = parseFengShuiData(pack.data);
    expect(r.problems).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.data?.kind).toBe('feng-shui');
    expect(r.data?.default_school).toBe('default');
    expect(r.data?.schools.map((s) => [s.id, s.conventions.year_boundary])).toEqual([
      ['default', 'lichun'],
      ['lunar-new-year', 'lunar_new_year'],
    ]);
    expect(fengShuiDataIssues(pack.data)).toEqual({ problems: [], warnings: [] });
  });

  it('holds eight trigrams, eight names, 24 mountains, nine palaces, nine periods and twelve branches', () => {
    const d = parseFengShuiData(pack.data).data;
    if (!d) throw new Error('data');
    expect(d.mansions.default?.trigrams).toHaveLength(8);
    expect(d.mansions.default?.names).toHaveLength(8);
    expect(d.mansions.default?.rows.map((r) => r.kua)).toEqual([1, 2, 3, 4, 6, 7, 8, 9]);
    expect(d.mountains.default?.mountains).toHaveLength(24);
    expect(d.stars.default?.palaces).toHaveLength(9);
    expect(d.stars.default?.flight).toEqual(['c', 'nw', 'w', 'ne', 's', 'n', 'sw', 'e', 'se']);
    expect(d.periods.default?.rows).toHaveLength(9);
    expect(d.killings.default?.branches).toHaveLength(12);
    expect(d.killings.default?.triads).toHaveLength(4);
    expect(COMPASS).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);
  });

  it('has a hash of 16 hex characters that does not depend on the order of keys in the files, and changes with any table', () => {
    const a = parseFengShuiData(pack.data).data?.hash;
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    const reordered = Object.fromEntries(
      Object.entries(files())
        .reverse()
        .map(([k, v]) => [k, Object.fromEntries(Object.entries(v).reverse())]),
    );
    expect(parseFengShuiData(reordered).data?.hash).toBe(a);
    const f = files();
    (table(f, 'periods').rows as { to: number }[])[8] = {
      number: 9,
      from: 2024,
      to: 2043,
    } as never;
    expect(parseFengShuiData(f).data?.hash).toBe(a); // the same values
    table(f, 'periods').source = 'a different note';
    expect(parseFengShuiData(f).data?.hash).not.toBe(a);
  });

  it("is told from another adapter's data by its table files (`schools` is shared)", () => {
    expect(hasFengShuiData(pack.data)).toBe(true);
    expect(hasFengShuiData({ 'schools.yaml': {} })).toBe(false);
    expect(hasFengShuiData({ 'ziwei/brightness.yaml': {}, 'schools.yaml': {} })).toBe(false);
    expect(hasFengShuiData({ 'x/mansions.yml': {} })).toBe(true);
    expect(hasFengShuiData({ 'killings.json': {} })).toBe(true);
  });

  it('passes the pack loader, and a table that is not valid is a SCHEMA error of the loader, not a pack that is half read', async () => {
    const folder = await readPackDir(BUILTIN('feng-shui-default'));
    expect(parsePack(folder).ok).toBe(true);
    const bad = new Map(folder);
    const name = [...bad.keys()].find((k) => k.endsWith('periods.yaml')) as string;
    bad.set(
      name,
      new TextEncoder().encode(
        `${new TextDecoder().decode(bad.get(name))}\n`.replace('count: 9', 'count: 8'),
      ),
    );
    const r = parsePack(bad);
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.errors.map((e) => `${e.code} ${e.message}`).join(' | ')).toMatch(
        /SCHEMA.*nine consecutive periods/,
      );
  });
});

describe('hostile input (SPEC §12.8): each is refused with a problem, and the data is null', () => {
  const refused = (f: Files, re: RegExp) => {
    const r = parseFengShuiData(f as never);
    expect(r.data).toBeNull();
    expect(r.problems.map((p) => p.message).join(' | ')).toMatch(re);
  };
  it('a reserved key anywhere, in any file', () => {
    for (const k of ['__proto__', 'constructor', 'prototype'])
      for (const n of ['mansions', 'mountains', 'stars', 'periods', 'killings', 'schools']) {
        const f = files();
        Object.defineProperty(file(f, n), k, { value: 1, enumerable: true });
        refused(f, /reserved key/);
      }
  });
  it('more than 200,000 values, and more than 60 tables in a file', () => {
    const big = files();
    table(big, 'stars').extra = Array.from({ length: 200_001 }, (_, i) => i);
    refused(big, /too large/);
    const many = files();
    const t = file(many, 'periods').tables as Record<string, unknown>;
    for (let i = 0; i < 61; i++) t[`t${i}`] = t.default;
    refused(many, /more than 60 entries/);
  });
  it('an id that is not a valid id, a table that is missing and a file that is missing or twice', () => {
    const f = files();
    const t = file(f, 'mansions').tables as Record<string, unknown>;
    t['Bad Id'] = t.default;
    refused(f, /not a valid id/);
    const g = files();
    delete g[Object.keys(g).find((k) => k.endsWith('killings.yaml')) as string];
    refused(g, /no `killings.yaml`/);
    const h = files();
    h['extra/mansions.yaml'] = file(h, 'mansions');
    refused(h, /Two data files/);
    const i = files();
    (file(i, 'stars') as { tables: unknown }).tables = {};
    refused(i, /defines nothing/);
    const j = files();
    j[Object.keys(j).find((k) => k.endsWith('periods.yaml')) as string] = [] as never;
    refused(j, /must be a mapping/);
  });
  it('a school that names a table the pack lacks, a mountain in a palace the school lacks and a branch on a mountain it lacks', () => {
    const a = files();
    school(a).killings = 'nope';
    refused(a, /names `nope`/);
    const b = files();
    L(table(b, 'mountains').mountains, 4).palace = 'nowhere';
    refused(b, /threeEach|three mountains|exactly 24|palace/i);
    const c = files();
    L(table(c, 'killings').branches, 0).mountain = 'nowhere';
    refused(c, /stands on a mountain/);
    const d = files();
    school(d).conventions = { year_boundary: 'fixed' };
    refused(d, /year_boundary/);
    const e = files();
    (file(e, 'schools') as { default: string }).default = 'nope';
    refused(e, /`default` must name a school/);
    const f = files();
    (file(f, 'schools') as { schools: unknown }).schools = {};
    refused(f, /must name a school|defines no school/);
  });
});

describe('the shapes the pack must hold (each of the SPEC 12.8 refusals)', () => {
  it('a mansion row that is not a permutation of the eight compass points, a Kua number twice, a row with the wrong trigram or group, a name twice', () => {
    const a = files();
    (L(table(a, 'mansions').rows, 0).directions as Record<string, string>)['fu-wei'] = 'SW';
    expect(problems(a).join()).toMatch(/permutation/);
    const b = files();
    L(table(b, 'mansions').rows, 1).kua = 1;
    expect(problems(b).join()).toMatch(/one for each Kua number/);
    const c = files();
    L(table(c, 'mansions').rows, 0).group = 'west';
    expect(problems(c).join()).toMatch(/group that holds it/);
    const d = files();
    L(table(d, 'mansions').names, 1).id = 'fu-wei';
    expect(problems(d).join()).toMatch(/different ids/);
    const e = files();
    (table(e, 'mansions').five as { male: number }).male = 5;
    expect(problems(e).join()).toMatch(/five/);
    const f = files();
    L(table(f, 'mansions').groups, 0).kuas = [1, 3, 4];
    expect(problems(f).join()).toMatch(/each Kua number/);
  });
  it('a gloss, a class or a grade key on a trigram, a name, a row or a mountain (names and numbers only)', () => {
    for (const [n, k, i] of [
      ['mansions', 'trigrams', 0],
      ['mansions', 'names', 0],
      ['mansions', 'rows', 0],
      ['mountains', 'mountains', 0],
    ] as const) {
      for (const key of ['gloss', 'class', 'meaning']) {
        const f = files();
        L(table(f, n)[k], i)[key] = 'x';
        expect(problems(f).length, `${n}.${k} ${key}`).toBeGreaterThan(0);
      }
    }
  });
  it('spans that overlap, leave a gap, are not 15 degrees wide or do not start at 352.5, and a palace without three mountains', () => {
    for (const mutate of [
      (m: Record<string, unknown>[]) => (L(m, 3).from = 36),
      (m: Record<string, unknown>[]) => (L(m, 3).to = 54),
      (m: Record<string, unknown>[]) => (L(m, 0).from = 355),
      (m: Record<string, unknown>[]) => (L(m, 23).to = 8),
      (m: Record<string, unknown>[]) => (L(m, 4).palace = 'n'),
      (m: Record<string, unknown>[]) => (L(m, 4).position = 1),
      (m: Record<string, unknown>[]) => m.pop(),
      (m: Record<string, unknown>[]) => (L(m, 1).id = 'zi'),
      (m: Record<string, unknown>[]) => (L(m, 1).polarity = 'both'),
    ]) {
      const f = files();
      mutate(list(table(f, 'mountains').mountains));
      expect(problems(f).length).toBeGreaterThan(0);
    }
    const w = files();
    table(w, 'mountains').width = 30;
    expect(problems(w).join()).toMatch(/width must be 15/);
  });
  it('palaces that are not nine numbered 1 to 9 with the centre as 5, a flight that does not start at the centre or repeats a palace, a grid that does not hold each once', () => {
    for (const mutate of [
      (t: Record<string, unknown>) => (L(t.palaces, 4).number = 6),
      (t: Record<string, unknown>) => (L(t.palaces, 4).compass = 'N'),
      (t: Record<string, unknown>) => ((t.flight as string[])[0] = 'n'),
      (t: Record<string, unknown>) => ((t.flight as string[])[8] = 'c'),
      (t: Record<string, unknown>) => ((t.grid as string[])[0] = 'c'),
      (t: Record<string, unknown>) => list(t.stars).pop(),
      (t: Record<string, unknown>) => ((t.annual as Record<string, unknown>).step = 0),
      (t: Record<string, unknown>) => ((t.annual as Record<string, unknown>).anchor_star = 10),
      (t: Record<string, unknown>) => ((t.months as { order: string[] }).order[0] = 'mao'),
      (t: Record<string, unknown>) => ((t.months as { step: number }).step = 2),
      (t: Record<string, unknown>) =>
        (L((t.months as { groups: unknown }).groups, 0).branches = ['zi']),
      (t: Record<string, unknown>) => (L((t.months as { groups: unknown }).groups, 0).first = 0),
    ]) {
      const f = files();
      mutate(table(f, 'stars'));
      expect(problems(f).length).toBeGreaterThan(0);
    }
  });
  it('periods that are not nine consecutive blocks, a count that is not nine, and a year that is not a whole number', () => {
    for (const mutate of [
      (t: Record<string, unknown>) => (L(t.rows, 2).to = 1925),
      (t: Record<string, unknown>) => (L(t.rows, 2).number = 4),
      (t: Record<string, unknown>) => (t.count = 8),
      (t: Record<string, unknown>) => (t.first_year = 1864.5),
      (t: Record<string, unknown>) => (t.years = 0),
      (t: Record<string, unknown>) => list(t.rows).pop(),
    ]) {
      const f = files();
      mutate(table(f, 'periods'));
      expect(problems(f).length).toBeGreaterThan(0);
    }
  });
  it('triads that do not partition the twelve branches, a position that is no branch, branches out of order and a missing killing', () => {
    for (const mutate of [
      (t: Record<string, unknown>) => (L(t.triads, 0).branches = ['zi', 'zi', 'chen']),
      (t: Record<string, unknown>) => (L(t.triads, 0)['jie-sha'] = 'nowhere'),
      (t: Record<string, unknown>) => delete L(t.triads, 0)['sui-sha'],
      (t: Record<string, unknown>) => list(t.triads).pop(),
      (t: Record<string, unknown>) => (L(t.branches, 0).id = 'chou'),
      (t: Record<string, unknown>) => list(t.killings).pop(),
    ]) {
      const f = files();
      mutate(table(f, 'killings'));
      expect(problems(f).length).toBeGreaterThan(0);
    }
  });
  it('says nothing about a value (a name, an id) that it refuses: the messages hold no pack text', () => {
    const f = files();
    L(table(f, 'mansions').rows, 0).trigram = 'SECRET-TEXT';
    const text = problems(f).join(' ');
    expect(text.length).toBeGreaterThan(0);
    expect(text).not.toContain('SECRET-TEXT');
  });
});

describe("a pack of the person's own (the tables are data: a table of the same kind under another id, and a school that names it)", () => {
  it('reads a second mansions table and a school that names it, and the Kua number follows the table (a woman 2 for a raw 5; computed, not a published value)', () => {
    const f = files();
    const mansions = file(f, 'mansions').tables as Record<string, Record<string, unknown>>;
    mansions.mine = { ...structuredClone(mansions.default), five: { male: 2, female: 2 } } as never;
    (file(f, 'schools').schools as Record<string, unknown>).mine = {
      name: { en: 'Mine' },
      mansions: 'mine',
      mountains: 'default',
      stars: 'default',
      periods: 'default',
      killings: 'default',
      conventions: { year_boundary: 'lunar_new_year' },
    };
    const r = parseFengShuiData(f as never);
    expect(r.problems).toEqual([]);
    const mine = r.data?.mansions.mine;
    if (!mine || !r.data) throw new Error('mine');
    expect(kuaOf(mine, 1990, 'female')).toMatchObject({ raw: 5, number: 2, converted: true });
    expect(kuaOf(r.data.mansions.default as never, 1990, 'female')).toMatchObject({ number: 8 });
    // through the provider: the school decides the table and the boundary
    const p = fengShuiFacts(personInput(birthAt('1990-07-01T12:00:00+08:00'), 'female'), {
      chart_data: f as never,
      school: 'mine',
    });
    expect(p.kua).toMatchObject({ number: 2, trigram: 'kun', year_boundary: 'lunar_new_year' });
    expect(p.options.school).toBe('mine');
  });
});
