// The numerology chart-data parser (SPEC §12.8, §12.15, MM.3c): the built-in pack as the provider reads it (embedded here from the status
// file and, when the pack folder exists, the folder itself), the checks of status 7.10 on each table, the shapes it refuses, the hostile
// input rules of every chart-data pack, and a user pack that adds a table and a school of its own (the tables are data, P4).
import { describe, expect, it } from 'vitest';
import {
  hasNumerologyData,
  NUMEROLOGY_NUMBERS,
  numerologyDataIssues,
  parseNumerologyData,
} from './chart-data-numerology.js';
import { BUILTIN, loadChartPack } from './chart-data-test-util.js';
import { gematriaFiles } from './gematria-test-util.js';
import { numerologyFacts } from './numerology.js';
import { numerologyDir, numerologyFiles, readData } from './numerology-test-util.js';

type Files = Record<string, Record<string, unknown>>;
const files = (): Files => structuredClone(numerologyFiles()) as Files;
const file = (f: Files, n: string) => {
  const k = Object.keys(f).find((x) => x.endsWith(`${n}.yaml`));
  const v = k === undefined ? undefined : f[k];
  if (!v) throw new Error(`no ${n}`);
  return v;
};
const table = (f: Files, n: string, id: string) =>
  (file(f, n).tables as Record<string, Record<string, unknown>>)[id] as Record<string, unknown>;
const school = (f: Files, id = 'pythagorean') => {
  const x = (file(f, 'schools').schools as Record<string, Record<string, unknown>>)[id];
  if (!x) throw new Error(`no school ${id}`);
  return x;
};
const problems = (f: Files) => parseNumerologyData(f as never).problems.map((p) => p.message);
const data = () => {
  const d = parseNumerologyData(numerologyFiles()).data;
  if (!d) throw new Error('the embedded pack does not parse');
  return d;
};
const AZ = 'abcdefghijklmnopqrstuvwxyz';

describe('the built-in pack', () => {
  it('parses with no problem and no warning, as a numerology pack with two schools', () => {
    const r = parseNumerologyData(numerologyFiles());
    expect(r.problems).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.data?.kind).toBe('numerology');
    expect(r.data?.default_school).toBe('pythagorean');
    expect(
      r.data?.schools.map((s) => [
        s.id,
        s.letters,
        s.masters,
        s.y_rule,
        s.life_path_method,
        s.debt_scope,
      ]),
    ).toEqual([
      ['pythagorean', 'pythagorean', 'three', 'consonant', 'reduce-parts', 'compound'],
      ['chaldean', 'chaldean', 'none', 'consonant', 'reduce-parts', 'compound'],
    ]);
    expect(numerologyDataIssues(numerologyFiles())).toEqual({ problems: [], warnings: [] });
  });

  it('tells its own files from the gematria pack that shares the names letters and schools', () => {
    expect(hasNumerologyData(numerologyFiles())).toBe(true);
    expect(hasNumerologyData(gematriaFiles())).toBe(false);
    expect(hasNumerologyData({})).toBe(false);
  });

  it('letters.yaml: 26 lower-case keys a to z, vowels a e i o u, the range of the values (status 7.10)', () => {
    const d = data();
    for (const t of Object.values(d.letters)) {
      expect(Object.keys(t.values)).toEqual([...AZ]);
      expect(t.vowels).toEqual([...'aeiou']);
      const v = Object.values(t.values);
      expect([Math.min(...v), Math.max(...v)]).toEqual([t.range.min, t.range.max]);
    }
  });
  it('the Pythagorean value of the letter at index i is (i mod 9) + 1, and the 26 values add to 126 [published: the grid of Balliett 1908, p.17]', () => {
    const t = data().letters.pythagorean;
    expect([...AZ].map((c, i) => [c, (i % 9) + 1])).toEqual(Object.entries(t?.values ?? {}));
    expect(Object.values(t?.values ?? {}).reduce((a, b) => a + b, 0)).toBe(126);
    expect(t?.values.y).toBe(7);
    expect(t?.range).toEqual({ min: 1, max: 9 });
  });
  it('the Chaldean values are 1 to 8 only, add to 103 and equal the list of the status file [computed, not a published value]', () => {
    const t = data().letters.chaldean;
    expect(Object.values(t?.values ?? {})).toEqual([
      1, 2, 3, 4, 5, 8, 3, 5, 1, 1, 2, 3, 4, 5, 7, 8, 1, 2, 3, 4, 6, 6, 6, 5, 1, 7,
    ]);
    expect(Object.values(t?.values ?? {}).reduce((a, b) => a + b, 0)).toBe(103);
    expect(Object.values(t?.values ?? {}).includes(9)).toBe(false);
    expect(t?.range).toEqual({ min: 1, max: 8 });
  });
  it('numbers.yaml: three sets of master numbers above 9, the debt numbers, the pinnacle constants and the bridge pairs', () => {
    const d = data();
    expect(Object.fromEntries(Object.values(d.master_sets).map((s) => [s.id, s.numbers]))).toEqual({
      three: [11, 22, 33],
      two: [11, 22],
      none: [],
    });
    expect(d.karmic_debt).toEqual({
      numbers: [13, 14, 16, 19],
      from: ['life_path', 'birthday', 'expression'],
      scopes: ['compound', 'any-step'],
    });
    expect(d.pinnacles).toEqual({ first_ends_at: 36, span: 9, count: 4 });
    expect(d.bridge_sets['lp-ex-su-pe']?.pairs).toEqual([
      ['life_path', 'expression'],
      ['soul_urge', 'personality'],
    ]);
    expect(d.bridge_sets['lp-ex-lp-birthday']?.pairs).toEqual([
      ['life_path', 'expression'],
      ['life_path', 'birthday'],
    ]);
    for (const b of Object.values(d.bridge_sets))
      for (const p of b.pairs) for (const k of p) expect(NUMEROLOGY_NUMBERS).toContain(k);
  });
  it('schools.yaml: the default exists and each school names rows the pack has', () => {
    const d = data();
    expect(d.schools.map((s) => s.id)).toContain(d.default_school);
    for (const s of d.schools) {
      expect(Object.keys(d.letters)).toContain(s.letters);
      expect(Object.keys(d.master_sets)).toContain(s.masters);
      expect(Object.keys(d.master_sets)).toContain(s.cycle_masters);
      expect(Object.keys(d.bridge_sets)).toContain(s.bridges);
      expect(d.karmic_debt.scopes).toContain(s.debt_scope);
    }
  });

  it('has a hash of 16 hex characters that does not depend on the order of keys in the files, and changes with any table', () => {
    const h = (f: Files) => parseNumerologyData(f as never).data?.hash;
    const a = files();
    expect(h(a)).toMatch(/^[0-9a-f]{16}$/);
    const b = files();
    const v = table(b, 'letters', 'pythagorean').values as Record<string, number>;
    table(b, 'letters', 'pythagorean').values = Object.fromEntries(Object.entries(v).reverse());
    expect(h(b)).toBe(h(a));
    const c = files();
    (table(c, 'letters', 'pythagorean').values as Record<string, number>).y = 8;
    expect(h(c)).not.toBe(h(a));
  });
});

describe('the pack folder', () => {
  /** The notes and the descriptions are text for a person; every number and id must be the embedded ones. */
  const bare = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(bare)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.entries(v)
              .filter(([k]) => k !== 'source' && k !== 'description')
              .map(([k, x]) => [k, bare(x)]),
          )
        : v;
  it('parses with no problem and holds the same tables as the embedded pack, apart from the notes and descriptions', () => {
    const dir = numerologyDir();
    const real = readData(dir);
    expect(parseNumerologyData(real).problems).toEqual([]);
    expect(bare(real)).toEqual(bare(numerologyFiles()));
    // a note is at most 600 characters (the shared parser refuses a longer one), a description at most 200
    const text = (v: unknown, key: string): string[] =>
      Array.isArray(v)
        ? v.flatMap((x) => text(x, key))
        : v && typeof v === 'object'
          ? Object.entries(v).flatMap(([k, x]) =>
              k === key && typeof x === 'string' ? [x] : text(x, key),
            )
          : [];
    for (const s of text(real, 'source')) expect(s.length).toBeLessThanOrEqual(600);
  });
});

describe('the pack through the pack loader (the user-pack path)', () => {
  it('installs as a method pack of the adapter `numerology` with no warning, and the provider computes from the loaded data', async () => {
    const pack = await loadChartPack(BUILTIN('numerology-default'));
    expect(pack.ref).toBe('numerology-default@1.0.0');
    expect(pack.warnings).toEqual([]);
    const p = numerologyFacts(
      {
        occurred_at: '2026-11-26T12:00:00+08:00',
        tz: 'UTC',
        birth: { datetime: '1993-01-29T12:00:00+00:00', tz: 'UTC', time_known: 'date_only' },
        spelling: { latin: 'Tobias Lindqvist' },
      },
      { chart_data: pack.data, chart_pack: pack.ref },
    );
    // 1993-01-29: day 11, month 1, year 22; 34, 7. Tobias Lindqvist: 66, 3
    expect(p.life_path).toEqual({ number: 7, compound: 34 });
    expect(p.expression).toEqual({ number: 3, compound: 66 });
    expect(p.pack).toEqual({
      pack: 'numerology-default@1.0.0',
      hash: parseNumerologyData(readData(numerologyDir())).data?.hash,
      school: 'pythagorean',
    });
  });
});

describe('shapes it refuses', () => {
  it('a letter table that lacks a letter, has an upper-case key, a value out of its range, a bad range or a vowel y or w', () => {
    const a = files();
    delete (table(a, 'letters', 'pythagorean').values as Record<string, number>).z;
    expect(problems(a).join(' | ')).toMatch(/pythagorean`.values must give each of the 26/);
    const b = files();
    const v = table(b, 'letters', 'pythagorean').values as Record<string, number>;
    delete v.a;
    v.A = 1;
    expect(problems(b).join(' | ')).toMatch(/values must give each of the 26 lower-case letters/);
    const c = files();
    (table(c, 'letters', 'chaldean').values as Record<string, number>).a = 9;
    expect(problems(c).join(' | ')).toMatch(/chaldean`.values must give/);
    const d = files();
    table(d, 'letters', 'chaldean').range = { min: 3, max: 1 };
    expect(problems(d).join(' | ')).toMatch(/range must be/);
    const e = files();
    table(e, 'letters', 'chaldean').vowels = ['a', 'e', 'i', 'o', 'u', 'y'];
    expect(problems(e).join(' | ')).toMatch(/vowels must list/);
    const f = files();
    table(f, 'letters', 'chaldean').vowels = ['a', 'a'];
    expect(problems(f).join(' | ')).toMatch(/vowels must list/);
    const g = files();
    (table(g, 'letters', 'chaldean').values as Record<string, unknown>).b = 2.5;
    expect(problems(g).join(' | ')).toMatch(/values must give/);
  });
  it('a master number under 10, a repeated one, a repeated set id and a set that is not a list', () => {
    const a = files();
    (table(a, 'numbers', 'master-sets').sets as { numbers: number[] }[])[0]?.numbers.push(9);
    expect(problems(a).join(' | ')).toMatch(/master-sets.sets/);
    const b = files();
    (table(b, 'numbers', 'master-sets').sets as { numbers: number[] }[])[0]?.numbers.push(11);
    expect(problems(b).join(' | ')).toMatch(/master-sets.sets/);
    const c = files();
    (table(c, 'numbers', 'master-sets').sets as { id: string }[])[1] = { id: 'three' };
    expect(problems(c).join(' | ')).toMatch(/master-sets.sets/);
    const d = files();
    table(d, 'numbers', 'master-sets').sets = 'three';
    expect(problems(d).join(' | ')).toMatch(/must be a list of one to 60 sets of master numbers/);
  });
  it('a debt table with a number the payload lacks, an unknown scope or an empty list; pinnacle constants out of range; a bridge pair that names a stranger', () => {
    const a = files();
    (table(a, 'numbers', 'karmic-debt').from as string[]).push('destiny');
    expect(problems(a).join(' | ')).toMatch(/karmic-debt` must hold/);
    const b = files();
    table(b, 'numbers', 'karmic-debt').scopes = ['compound', 'whole-name'];
    expect(problems(b).join(' | ')).toMatch(/karmic-debt` must hold/);
    const c = files();
    table(c, 'numbers', 'karmic-debt').numbers = [];
    expect(problems(c).join(' | ')).toMatch(/karmic-debt` must hold/);
    const d = files();
    table(d, 'numbers', 'pinnacles').count = 5;
    expect(problems(d).join(' | ')).toMatch(/pinnacles` must give/);
    const e = files();
    table(e, 'numbers', 'pinnacles').span = 0;
    expect(problems(e).join(' | ')).toMatch(/pinnacles` must give/);
    const f = files();
    (table(f, 'numbers', 'bridge-sets').sets as { pairs: string[][] }[])[0]?.pairs.push([
      'life_path',
      'destiny',
    ]);
    expect(problems(f).join(' | ')).toMatch(/bridge-sets.sets/);
    const g = files();
    (table(g, 'numbers', 'bridge-sets').sets as { pairs: string[][] }[])[0]?.pairs.push([
      'life_path',
      'life_path',
    ]);
    expect(problems(g).join(' | ')).toMatch(/bridge-sets.sets/);
  });
  it('a table of numbers.yaml that is missing or that the format does not know', () => {
    const a = files();
    delete (file(a, 'numbers').tables as Record<string, unknown>)['karmic-debt'];
    expect(problems(a).join(' | ')).toMatch(/has no table `karmic-debt`/);
    const b = files();
    (file(b, 'numbers').tables as Record<string, unknown>).extra = {};
    expect(problems(b).join(' | ')).toMatch(/`extra` is not a table of this format/);
  });
  it('a school with a convention the code does not know, a debt scope the pack lacks, or a missing key', () => {
    for (const [k, v, re] of [
      ['y_rule', 'position', /y_rule` must be one of/],
      ['life_path_method', 'all', /life_path_method` must be one of/],
      ['debt_scope', 'whole-name', /debt_scope` must be one of/],
      ['letters', undefined, /letters` must name a table/],
    ] as const) {
      const f = files();
      if (v === undefined) delete school(f)[k];
      else school(f)[k] = v;
      expect(problems(f).join(' | '), k).toMatch(re);
    }
    const g = files();
    table(g, 'numbers', 'karmic-debt').scopes = ['any-step'];
    expect(problems(g).join(' | ')).toMatch(/not one of the scopes of the table/);
  });
  it('a note of more than 600 characters or a name that is not text', () => {
    const a = files();
    table(a, 'letters', 'pythagorean').source = 'x'.repeat(601);
    expect(problems(a).join(' | ')).toMatch(/source` must be plain text of at most 600/);
    const b = files();
    table(b, 'letters', 'pythagorean').name = 7;
    expect(problems(b).join(' | ')).toMatch(/`name` must be short text/);
  });
});

describe('hostile input (SPEC §12.8): each is refused with a problem, and the data is null', () => {
  const refused = (f: Files, re: RegExp) => {
    const r = parseNumerologyData(f as never);
    expect(r.data).toBeNull();
    expect(r.problems.map((p) => p.message).join(' | ')).toMatch(re);
  };
  it('a reserved key anywhere, in any file', () => {
    for (const k of ['__proto__', 'constructor', 'prototype'])
      for (const n of ['letters', 'numbers', 'schools']) {
        const f = files();
        Object.defineProperty(file(f, n), k, { value: 1, enumerable: true });
        refused(f, /reserved key/);
      }
  });
  it('more than 200,000 values, and more than 60 tables in a file', () => {
    const big = files();
    table(big, 'letters', 'pythagorean').extra = Array.from({ length: 200_001 }, (_, i) => i);
    refused(big, /too large/);
    const many = files();
    const t = file(many, 'letters').tables as Record<string, unknown>;
    for (let i = 0; i < 61; i++) t[`t${i}`] = t.pythagorean;
    refused(many, /more than 60 entries/);
  });
  it('an id that is not a valid id, a file that is missing or twice, and a file that is not a mapping', () => {
    const f = files();
    (file(f, 'letters').tables as Record<string, unknown>)['Bad Id'] = table(
      f,
      'letters',
      'chaldean',
    );
    refused(f, /not a valid id/);
    const g = files();
    delete g[Object.keys(g).find((k) => k.endsWith('numbers.yaml')) as string];
    refused(g, /no `numbers.yaml`/);
    const h = files();
    h['extra/letters.yaml'] = file(h, 'letters');
    refused(h, /Two data files/);
    const i = files();
    (file(i, 'letters') as { tables: unknown }).tables = {};
    refused(i, /defines nothing/);
    const j = files();
    j[Object.keys(j).find((k) => k.endsWith('numbers.yaml')) as string] = [] as never;
    refused(j, /must be a mapping/);
  });
  it('a school that names a letter table, a set of master numbers or a bridge set the pack lacks, and a default that is no school', () => {
    const a = files();
    school(a).letters = 'nope';
    refused(a, /letters` names `nope`/);
    const b = files();
    school(b).masters = 'nope';
    refused(b, /masters` names `nope`/);
    const c = files();
    school(c).bridges = 'nope';
    refused(c, /bridges` names `nope`/);
    const d = files();
    school(d).cycle_masters = 'nope';
    refused(d, /cycle_masters` names `nope`/);
    const e = files();
    (file(e, 'schools') as { default: string }).default = 'nope';
    refused(e, /`default` must name a school/);
    const f = files();
    (file(f, 'schools') as { schools: unknown }).schools = {};
    refused(f, /`default` must name a school/);
    const g = files();
    school(g).masters = 'constructor';
    refused(g, /masters` names `constructor`/);
  });
});

describe('a user pack that adds a letter table, a set of master numbers and a school of its own (the tables are data, P4)', () => {
  it('computes with them and records them in the payload', () => {
    const f = files();
    const letters = file(f, 'letters').tables as Record<string, Record<string, unknown>>;
    const mine = structuredClone(letters.pythagorean) as Record<string, unknown>;
    (mine.values as Record<string, number>).q = 9;
    letters.mine = mine;
    (
      table(f, 'numbers', 'master-sets').sets as unknown[] as { id: string; numbers: number[] }[]
    ).push({
      id: 'only-eleven',
      numbers: [11],
    });
    (file(f, 'schools').schools as Record<string, unknown>).mine = {
      ...school(f),
      name: { en: 'Mine', 'zh-CN': '我的' },
      letters: 'mine',
      masters: 'only-eleven',
      y_rule: 'vowel',
      life_path_method: 'sum-digits',
      bridges: 'lp-ex-lp-birthday',
    };
    expect(problems(f)).toEqual([]);
    const p = numerologyFacts(
      {
        occurred_at: '2026-11-26T12:00:00+08:00',
        tz: 'UTC',
        birth: { datetime: '1988-11-03T12:00:00+00:00', tz: 'UTC', time_known: 'date_only' },
        spelling: { latin: 'Tobias Lindqvist' },
      },
      { chart_data: f, chart_pack: 'user-pack@1.0.0', school: 'mine' },
    );
    // the life path by sum-digits is 4 (31), the bridges are the pairs of the set, the Q of the name is worth 9
    expect(p.life_path).toEqual({ number: 4, compound: 31 });
    expect(p.options).toMatchObject({
      school: 'mine',
      master_numbers: 'only-eleven',
      master_list: [11],
      y_rule: 'vowel',
      bridges: 'lp-ex-lp-birthday',
    });
    expect(p.bridges.map((b) => b.between)).toEqual([
      ['life_path', 'expression'],
      ['life_path', 'birthday'],
    ]);
    expect(p.labels.school).toEqual({ en: 'Mine', 'zh-CN': '我的' });
    // Q9 instead of Q8: the expression of the status file's Tobias Lindqvist is 66, and is 67 here
    expect(p.expression).toEqual({ number: 4, compound: 67 });
  });
});
