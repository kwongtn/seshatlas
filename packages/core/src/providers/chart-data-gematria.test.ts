// The gematria chart-data parser (SPEC §12.8, §12.16, MM.3c): the built-in pack as the provider reads it (embedded here from the status file
// and, when the pack folder exists, the folder itself), the checks of status 7.10 on each table, the hostile input rules of every
// chart-data pack, and a user pack that adds a cipher and a school of its own (the tables are data, P4).
import { describe, expect, it } from 'vitest';
import {
  gematriaDataIssues,
  HEBREW_FINALS,
  HEBREW_LETTERS,
  hasGematriaData,
  parseGematriaData,
} from './chart-data-gematria.js';
import { BUILTIN, loadChartPack } from './chart-data-test-util.js';
import { gematriaFacts } from './gematria.js';
import { gematriaDir, gematriaFiles, readData } from './gematria-test-util.js';
import { numerologyFiles } from './numerology-test-util.js';

type Files = Record<string, Record<string, unknown>>;
/** The pack's key `then`, written through a variable: a property literally named `then` makes an object look like a promise to the linter. */
const THEN = 'then';
const files = (): Files => structuredClone(gematriaFiles()) as Files;
const file = (f: Files, n: string) => {
  const k = Object.keys(f).find((x) => x.endsWith(`${n}.yaml`));
  const v = k === undefined ? undefined : f[k];
  if (!v) throw new Error(`no ${n}`);
  return v;
};
const table = (f: Files, n: string, id: string) =>
  (file(f, n).tables as Record<string, Record<string, unknown>>)[id] as Record<string, unknown>;
const school = (f: Files, id = 'default') => {
  const x = (file(f, 'schools').schools as Record<string, Record<string, unknown>>)[id];
  if (!x) throw new Error(`no school ${id}`);
  return x;
};
const letterList = (f: Files) =>
  table(f, 'letters', 'default').letters as Record<string, unknown>[];
const problems = (f: Files) => parseGematriaData(f as never).problems.map((p) => p.message);
const data = () => {
  const d = parseGematriaData(gematriaFiles()).data;
  if (!d) throw new Error('the embedded pack does not parse');
  return d;
};
const IDS = [
  'aleph',
  'bet',
  'gimel',
  'dalet',
  'he',
  'vav',
  'zayin',
  'het',
  'tet',
  'yod',
  'kaf',
  'lamed',
  'mem',
  'nun',
  'samekh',
  'ayin',
  'pe',
  'tsadi',
  'qof',
  'resh',
  'shin',
  'tav',
];

describe('the built-in pack', () => {
  it('parses with no problem and no warning, as a gematria pack with one school of five ciphers', () => {
    const r = parseGematriaData(gematriaFiles());
    expect(r.problems).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.data?.kind).toBe('gematria');
    expect(r.data?.default_school).toBe('default');
    expect(r.data?.schools.map((s) => [s.id, s.letters, s.ciphers])).toEqual([
      ['default', 'default', ['standard', 'with-finals', 'ordinal', 'small', 'atbash']],
    ]);
    expect(gematriaDataIssues(gematriaFiles())).toEqual({ problems: [], warnings: [] });
  });

  it('tells its own files from the numerology pack that shares the names letters and schools', () => {
    expect(hasGematriaData(gematriaFiles())).toBe(true);
    expect(hasGematriaData(numerologyFiles())).toBe(false);
    expect(hasGematriaData({})).toBe(false);
  });

  it('letters.yaml: 22 letters with different ids and glyphs, in the order of the Unicode block, and five final forms (status 7.10)', () => {
    const t = data().letters.default;
    expect(t?.letters.map((l) => l.id)).toEqual(IDS);
    const glyphs = t?.letters.map((l) => l.glyph) ?? [];
    expect(new Set(glyphs).size).toBe(22);
    // the block U+05D0 to U+05EA holds 27 characters: the 22 letters and the five final forms U+05DA, U+05DD, U+05DF, U+05E3, U+05E5
    const block = Array.from({ length: 27 }, (_, i) => String.fromCodePoint(0x05d0 + i));
    const finalForms = [0x05da, 0x05dd, 0x05df, 0x05e3, 0x05e5].map((c) => String.fromCodePoint(c));
    expect(glyphs).toEqual(block.filter((c) => !finalForms.includes(c)));
    expect(glyphs.join('')).toBe(HEBREW_LETTERS);
    const withFinal = t?.letters.filter((l) => l.final) ?? [];
    expect(withFinal.map((l) => l.id)).toEqual(['kaf', 'mem', 'nun', 'pe', 'tsadi']);
    // each final form is the character just before its letter in the block
    for (const l of withFinal)
      expect((l.final ?? '').codePointAt(0)).toBe((l.glyph.codePointAt(0) ?? 0) - 1);
    expect(withFinal.map((l) => l.final)).toEqual(finalForms);
    expect(HEBREW_FINALS).toEqual({ כ: 'ך', מ: 'ם', נ: 'ן', פ: 'ף', צ: 'ץ' });
  });
  it('ciphers.yaml: the standard values 1 to 9, 10 to 90 and 100 to 400 add to 1,495; with-finals adds the five finals 500 to 900', () => {
    const d = data();
    const std = d.ciphers.standard;
    if (std?.kind !== 'values') throw new Error('standard');
    expect(Object.keys(std.values)).toEqual(IDS);
    expect(Object.values(std.values)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400,
    ]);
    expect(Object.values(std.values).reduce((a, b) => a + b, 0)).toBe(1495);
    expect(std.finals).toBe('base');
    const fin = d.ciphers['with-finals'];
    if (fin?.kind !== 'values') throw new Error('with-finals');
    expect(fin.values).toEqual(std.values);
    expect(fin.finals).toEqual({ kaf: 500, mem: 600, nun: 700, pe: 800, tsadi: 900 });
  });
  it('ciphers.yaml: ordinal is 1 to 22, small is the standard value with its trailing zeros removed, atbash pairs i with 23 - i and reads standard', () => {
    const d = data();
    const v = (id: string) => {
      const c = d.ciphers[id];
      if (c?.kind !== 'values') throw new Error(id);
      return c;
    };
    expect(Object.values(v('ordinal').values)).toEqual(Array.from({ length: 22 }, (_, i) => i + 1));
    for (const id of IDS)
      expect(v('small').values[id], id).toBe(
        Number(String(v('standard').values[id]).replace(/0+$/, '')),
      );
    expect([v('ordinal').finals, v('small').finals]).toEqual(['base', 'base']);
    const a = d.ciphers.atbash;
    if (a?.kind !== 'substitute') throw new Error('atbash');
    expect(a.read_with).toBe('standard');
    expect(Object.keys(a.pairs)).toEqual(IDS);
    for (const [i, id] of IDS.entries()) expect(a.pairs[id], id).toBe(IDS[21 - i]);
  });
  it('schools.yaml: the default exists and names a letter table and ciphers the pack has', () => {
    const d = data();
    expect(d.schools.map((s) => s.id)).toContain(d.default_school);
    for (const s of d.schools) {
      expect(Object.keys(d.letters)).toContain(s.letters);
      for (const c of s.ciphers) expect(Object.keys(d.ciphers)).toContain(c);
    }
  });

  it('has a hash of 16 hex characters that does not depend on the order of keys in the files, and changes with any table', () => {
    const h = (f: Files) => parseGematriaData(f as never).data?.hash;
    const a = files();
    expect(h(a)).toMatch(/^[0-9a-f]{16}$/);
    const b = files();
    const v = table(b, 'ciphers', 'ordinal').values as Record<string, number>;
    table(b, 'ciphers', 'ordinal').values = Object.fromEntries(Object.entries(v).reverse());
    expect(h(b)).toBe(h(a));
    const c = files();
    (table(c, 'ciphers', 'ordinal').values as Record<string, number>).tav = 21;
    expect(h(c)).not.toBe(h(a));
  });
});

describe('the pack folder', () => {
  /** The notes and the descriptions are text for a person; every number, id and glyph must be the embedded ones. */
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
    const real = readData(gematriaDir());
    expect(parseGematriaData(real).problems).toEqual([]);
    expect(bare(real)).toEqual(bare(gematriaFiles()));
    const notes = (v: unknown): string[] =>
      Array.isArray(v)
        ? v.flatMap(notes)
        : v && typeof v === 'object'
          ? Object.entries(v).flatMap(([k, x]) =>
              k === 'source' && typeof x === 'string' ? [x] : notes(x),
            )
          : [];
    for (const s of notes(real)) expect(s.length).toBeLessThanOrEqual(600);
  });
});

describe('the pack through the pack loader (the user-pack path)', () => {
  it('installs as a method pack of the adapter `gematria` with no warning, and the provider computes from the loaded data', async () => {
    const pack = await loadChartPack(BUILTIN('gematria-default'));
    expect(pack.ref).toBe('gematria-default@1.0.0');
    expect(pack.warnings).toEqual([]);
    const p = gematriaFacts(
      { occurred_at: '2026-11-26T12:00:00+08:00', tz: 'UTC', spelling: { hebrew: 'שלום' } },
      { chart_data: pack.data, chart_pack: pack.ref },
    );
    expect(p.values).toEqual({
      standard: 376,
      'with-finals': 936,
      ordinal: 52,
      small: 16,
      atbash: 112,
    });
    expect(p.pack.hash).toBe(parseGematriaData(readData(gematriaDir())).data?.hash);
  });
});

describe('shapes it refuses', () => {
  it('a letter table that is not the alphabet: a glyph out of order, twice, a Latin one, a missing one, a wrong final form', () => {
    const swap = files();
    const l = letterList(swap);
    [l[0], l[1]] = [l[1] as Record<string, unknown>, l[0] as Record<string, unknown>];
    expect(problems(swap).join(' | ')).toMatch(/must list the 22 Hebrew letters/);
    const twice = files();
    (letterList(twice)[1] as Record<string, unknown>).glyph = 'א';
    expect(problems(twice).join(' | ')).toMatch(/must list the 22 Hebrew letters/);
    const latin = files();
    (letterList(latin)[0] as Record<string, unknown>).glyph = 'a';
    expect(problems(latin).join(' | ')).toMatch(/must list the 22 Hebrew letters/);
    const short = files();
    letterList(short).pop();
    expect(problems(short).join(' | ')).toMatch(/must list the 22 Hebrew letters/);
    const wrong = files();
    (letterList(wrong)[10] as Record<string, unknown>).final = 'ם';
    expect(problems(wrong).join(' | ')).toMatch(/must list the 22 Hebrew letters/);
    const none = files();
    delete (letterList(none)[10] as Record<string, unknown>).final;
    expect(problems(none).join(' | ')).toMatch(/must list the 22 Hebrew letters/);
    const extra = files();
    (letterList(extra)[0] as Record<string, unknown>).final = 'ך';
    expect(problems(extra).join(' | ')).toMatch(/must list the 22 Hebrew letters/);
    const dup = files();
    (letterList(dup)[1] as Record<string, unknown>).id = 'aleph';
    expect(problems(dup).join(' | ')).toMatch(/must list the 22 Hebrew letters/);
    const key = files();
    (letterList(key)[1] as Record<string, unknown>).id = 'Bet';
    expect(problems(key).join(' | ')).toMatch(/must list the 22 Hebrew letters/);
    const unknown = files();
    (letterList(unknown)[1] as Record<string, unknown>).meaning = 'house';
    expect(problems(unknown).join(' | ')).toMatch(/must list the 22 Hebrew letters/);
  });
  it('a cipher with a kind the code does not know, a value that is not a whole number, or a final value for a letter that has none', () => {
    const a = files();
    table(a, 'ciphers', 'standard').kind = 'sum';
    expect(problems(a).join(' | ')).toMatch(/kind must be `values` or `substitute`/);
    const b = files();
    (table(b, 'ciphers', 'standard').values as Record<string, unknown>).aleph = 1.5;
    expect(problems(b).join(' | ')).toMatch(/a `values` cipher needs/);
    const c = files();
    (table(c, 'ciphers', 'standard').values as Record<string, unknown>).aleph = -1;
    expect(problems(c).join(' | ')).toMatch(/a `values` cipher needs/);
    const d = files();
    table(d, 'ciphers', 'with-finals').finals = { bet: 500 };
    expect(problems(d).join(' | ')).toMatch(/final value to a letter that has no final form/);
    const e = files();
    table(e, 'ciphers', 'standard').finals = 'position';
    expect(problems(e).join(' | ')).toMatch(/a `values` cipher needs/);
  });
  it('a values map that lacks a letter or names a letter the table lacks, and an Atbash map that is not a map of the letters', () => {
    const a = files();
    delete (table(a, 'ciphers', 'ordinal').values as Record<string, number>).tav;
    expect(problems(a).join(' | ')).toMatch(
      /cipher `ordinal` must give a value to each of the 22 letter ids/,
    );
    const b = files();
    (table(b, 'ciphers', 'ordinal').values as Record<string, number>).omega = 23;
    expect(problems(b).join(' | ')).toMatch(/cipher `ordinal` must give a value to each/);
    const c = files();
    (table(c, 'ciphers', 'atbash').pairs as Record<string, string>).aleph = 'omega';
    expect(problems(c).join(' | ')).toMatch(
      /cipher `atbash` must replace each of the 22 letter ids/,
    );
    const d = files();
    delete (table(d, 'ciphers', 'atbash').pairs as Record<string, string>).aleph;
    expect(problems(d).join(' | ')).toMatch(/cipher `atbash` must replace each/);
  });
  it('a substitution whose `then` leads back to itself, to another substitution, or to a cipher the file lacks', () => {
    const a = files();
    table(a, 'ciphers', 'atbash')[THEN] = 'atbash';
    expect(problems(a).join(' | ')).toMatch(/which is not a `values` cipher/);
    const b = files();
    (file(b, 'ciphers').tables as Record<string, unknown>).second = {
      kind: 'substitute',
      [THEN]: 'atbash',
      pairs: table(b, 'ciphers', 'atbash').pairs,
    };
    expect(problems(b).join(' | ')).toMatch(/which is not a `values` cipher/);
    const c = files();
    table(c, 'ciphers', 'atbash')[THEN] = 'nope';
    expect(problems(c).join(' | ')).toMatch(
      /`atbash.then` names `nope`, which the file does not define/,
    );
    const d = files();
    delete table(d, 'ciphers', 'atbash')[THEN];
    expect(problems(d).join(' | ')).toMatch(/a `substitute` cipher needs `then`/);
    // two substitutions that name each other: both are refused, and checking a school that lists them ends
    const e = files();
    const t = file(e, 'ciphers').tables as Record<string, Record<string, unknown>>;
    t.ping = { kind: 'substitute', [THEN]: 'pong', pairs: table(e, 'ciphers', 'atbash').pairs };
    t.pong = { kind: 'substitute', [THEN]: 'ping', pairs: table(e, 'ciphers', 'atbash').pairs };
    school(e).ciphers = ['ping'];
    expect(problems(e).join(' | ')).toMatch(/which is not a `values` cipher/);
  });
  it('a school that lists no cipher, one twice, one the pack lacks, or a letter table the pack lacks', () => {
    const a = files();
    school(a).ciphers = [];
    expect(problems(a).join(' | ')).toMatch(
      /ciphers` must list the ids of one or more different ciphers/,
    );
    const b = files();
    school(b).ciphers = ['standard', 'standard'];
    expect(problems(b).join(' | ')).toMatch(
      /ciphers` must list the ids of one or more different ciphers/,
    );
    const c = files();
    school(c).ciphers = ['standard', 'nope'];
    expect(problems(c).join(' | ')).toMatch(/ciphers` names `nope`/);
    const d = files();
    school(d).letters = 'nope';
    expect(problems(d).join(' | ')).toMatch(/letters` names `nope`/);
    const e = files();
    delete school(e).letters;
    expect(problems(e).join(' | ')).toMatch(/letters` must name a table/);
  });
});

describe('hostile input (SPEC §12.8): each is refused with a problem, and the data is null', () => {
  const refused = (f: Files, re: RegExp) => {
    const r = parseGematriaData(f as never);
    expect(r.data).toBeNull();
    expect(r.problems.map((p) => p.message).join(' | ')).toMatch(re);
  };
  it('a reserved key anywhere, in any file', () => {
    for (const k of ['__proto__', 'constructor', 'prototype'])
      for (const n of ['letters', 'ciphers', 'schools']) {
        const f = files();
        Object.defineProperty(file(f, n), k, { value: 1, enumerable: true });
        refused(f, /reserved key/);
      }
  });
  it('more than 200,000 values, more than 60 tables in a file and more than 60 entries in a map', () => {
    const big = files();
    table(big, 'ciphers', 'standard').extra = Array.from({ length: 200_001 }, (_, i) => i);
    refused(big, /too large/);
    const many = files();
    const t = file(many, 'ciphers').tables as Record<string, unknown>;
    for (let i = 0; i < 61; i++) t[`t${i}`] = t.standard;
    refused(many, /more than 60 entries/);
    const wide = files();
    const v = table(wide, 'ciphers', 'standard').values as Record<string, number>;
    for (let i = 0; i < 61; i++) v[`l${i}`] = i;
    refused(wide, /a `values` cipher needs/);
  });
  it('an id that is not a valid id, a Hebrew key, a file that is missing or twice, and a file that is not a mapping', () => {
    const f = files();
    (file(f, 'ciphers').tables as Record<string, unknown>)['Bad Id'] = table(
      f,
      'ciphers',
      'standard',
    );
    refused(f, /not a valid id/);
    const h = files();
    Object.assign(table(h, 'ciphers', 'standard').values as object, { א: 1 });
    refused(h, /a `values` cipher needs/);
    const g = files();
    delete g[Object.keys(g).find((k) => k.endsWith('ciphers.yaml')) as string];
    refused(g, /no `ciphers.yaml`/);
    const i = files();
    i['extra/letters.yaml'] = file(i, 'letters');
    refused(i, /Two data files/);
    const j = files();
    (file(j, 'letters') as { tables: unknown }).tables = {};
    refused(j, /defines nothing/);
    const k = files();
    k[Object.keys(k).find((x) => x.endsWith('ciphers.yaml')) as string] = [] as never;
    refused(k, /must be a mapping/);
  });
  it('a default that is no school, and a school defined as nothing', () => {
    const a = files();
    (file(a, 'schools') as { default: string }).default = 'nope';
    refused(a, /`default` must name a school/);
    const b = files();
    (file(b, 'schools') as { schools: unknown }).schools = {};
    refused(b, /`default` must name a school/);
  });
});

describe('a user pack that adds a cipher, a substitution and a school of its own (the tables are data, P4)', () => {
  it('computes with them in the order of its school and records them in the payload', () => {
    const f = files();
    const ciphers = file(f, 'ciphers').tables as Record<string, Record<string, unknown>>;
    // the alphabet backwards: aleph is 22 ... tav is 1
    ciphers.reverse = {
      kind: 'values',
      name: { en: 'Reverse', 'zh-CN': '倒序' },
      finals: 'base',
      values: Object.fromEntries(IDS.map((id, i) => [id, 22 - i])),
    };
    // Albam: the first half of the alphabet exchanged with the second: aleph with lamed, bet with mem, ...
    ciphers.albam = {
      kind: 'substitute',
      [THEN]: 'standard',
      pairs: Object.fromEntries(IDS.map((id, i) => [id, IDS[(i + 11) % 22]])),
    };
    (file(f, 'schools').schools as Record<string, unknown>).mine = {
      name: { en: 'Mine' },
      letters: 'default',
      ciphers: ['albam', 'reverse', 'standard'],
    };
    expect(problems(f)).toEqual([]);
    const p = gematriaFacts(
      { occurred_at: '2026-11-26T12:00:00+08:00', tz: 'UTC', spelling: { hebrew: 'שלום' } },
      { chart_data: f, chart_pack: 'user-pack@1.0.0', school: 'mine' },
    );
    // reverse: shin (index 20) 2, lamed (11) 11, vav (5) 17, mem (12) 10 = 40
    // albam: shin (index 20) is replaced by index 31 - 22 = 9, yod, 10; lamed (11) by index 0, aleph, 1; vav (5) by 16, pe, 80; mem (12) by 1, bet, 2: 93
    expect(p.values).toEqual({ albam: 93, reverse: 40, standard: 376 });
    expect(Object.keys(p.values)).toEqual(['albam', 'reverse', 'standard']);
    expect(p.options).toEqual({ school: 'mine' });
    expect(p.pack.pack).toBe('user-pack@1.0.0');
    expect(p.labels.school).toEqual({ en: 'Mine' });
    expect(p.labels.ciphers.reverse).toEqual({ en: 'Reverse', 'zh-CN': '倒序' });
    expect(p.labels.ciphers.albam).toEqual({ en: 'albam' });
  });
});
