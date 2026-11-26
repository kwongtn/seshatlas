// Structure of the built-in `gematria-default` pack (MM.3c, SPEC 12.16 and 12.8): the shape the parser reads and the checks of
// docs/handoffs/mm-3c-status.md 7.10 on every table: the 22 Hebrew letters with their five final forms, the five ciphers (standard,
// with final letters, ordinal, small, Atbash) and the school. The pack is data: the sums and the substitution are code. A small
// word function below reads the PARSED tables so that the tables, and not a copy of them, produce the totals. Every fixture is
// labelled: the total of אליעזר is printed in the 1906 Jewish Encyclopedia (public domain) and says so, and any other value is
// `computed, not a published value`. The totals captured from Chabad, Sefaria and Jewish Virtual Library pages were compared once in
// the evidence step and are NOT run here (status 8.8, contract 5.9). No meaning of any letter or number is stored anywhere in the
// pack, no word with a matching value is listed, and no Latin-to-Hebrew table is part of it (owner question 15, answer a).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { p2Findings, validatePack } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { methodsDir } from './index';

const dir = join(methodsDir, 'gematria-default');
type Obj = Record<string, unknown>;
const text = (f: string) => readFileSync(join(dir, f), 'utf8');
const load = (f: string) => parse(text(f)) as Obj;
const FILES = ['schools', 'letters', 'ciphers'] as const;
type File = (typeof FILES)[number];
const method = load('method.yaml');
const docs = Object.fromEntries(FILES.map((f) => [f, load(`${f}.yaml`)])) as Record<File, Obj>;

const ID = /^[a-z][a-z0-9-]{0,39}$/;
const tables = (doc: Obj) => doc.tables as Record<string, Obj>;
const rows = (v: unknown) => Object.entries(v as Record<string, Obj>);
const hasSource = (o: Obj) =>
  typeof o.source === 'string' && o.source.length > 0 && o.source.length <= 600;
const sortedStr = (a: Iterable<string>) => [...a].sort();
const sum = (a: Iterable<number>) => [...a].reduce((s, n) => s + n, 0);
const need = <T>(v: T | undefined, what: string): T => {
  if (v === undefined) throw new Error(`missing ${what}`);
  return v;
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
/** The five final forms in the Hebrew block: kaf, mem, nun, pe, tsadi (U+05DA, U+05DD, U+05DF, U+05E3, U+05E5). */
const FINAL_CODES = [0x05da, 0x05dd, 0x05df, 0x05e3, 0x05e5];
const FINAL_IDS = ['kaf', 'mem', 'nun', 'pe', 'tsadi'];
const CIPHER_IDS = ['standard', 'with-finals', 'ordinal', 'small', 'atbash'];
/** The standard values, the letter at index i of the alphabet. */
const STANDARD = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400,
];

type Letter = { id: string; glyph: string; final?: string };
type Values = {
  kind: 'values';
  finals: 'base' | Record<string, number>;
  values: Record<string, number>;
};
type Substitute = { kind: 'substitute'; then: string; pairs: Record<string, string> };
type Cipher = Values | Substitute;

const letters = (need(tables(docs.letters).default, 'table default').letters ?? []) as Letter[];
const ciphers = tables(docs.ciphers) as unknown as Record<string, Cipher>;
const schoolList = (docs.schools.schools ?? {}) as Record<string, Obj>;
const code = (g: string) => g.codePointAt(0) ?? -1;
const glyphOf = (id: string) =>
  need(
    letters.find((l) => l.id === id),
    `letter ${id}`,
  ).glyph;
const idOf = (glyph: string) =>
  need(
    letters.find((l) => l.glyph === glyph),
    `glyph ${glyph}`,
  ).id;
/** A final form to its base letter (the ids of the five letters that have one). */
const foldFinal = new Map(
  letters.filter((l) => l.final).map((l) => [need(l.final, 'final'), l.glyph]),
);
const valuesCipher = (id: string): Values => {
  const c = need(ciphers[id], `cipher ${id}`);
  if (c.kind !== 'values') throw new Error(`${id} is not a values cipher`);
  return c;
};

/** The letters of a word as typed: a space has no value (the input holds only letters and single spaces). */
const glyphs = (word: string) => [...word].filter((c) => c !== ' ');
/** The substituted letters of a word, by the pairs of an `atbash` cipher (a final form is folded first). The result is never stored or shown by the product. */
const substitute = (word: string, id: string) => {
  const c = need(ciphers[id], `cipher ${id}`);
  if (c.kind !== 'substitute') throw new Error(`${id} is not a substitute cipher`);
  return glyphs(word)
    .map((g) => glyphOf(need(c.pairs[idOf(foldFinal.get(g) ?? g)], `pair of ${g}`)))
    .join('');
};
/** The total of a word under a cipher: a final form as typed counts its own value when the cipher lists one, else its base letter's. */
function total(word: string, id: string): number {
  const c = need(ciphers[id], `cipher ${id}`);
  if (c.kind === 'substitute') return total(substitute(word, id), c.then);
  return sum(
    glyphs(word).map((g) => {
      const base = foldFinal.get(g);
      const letter = idOf(base ?? g);
      return base !== undefined && c.finals !== 'base'
        ? need(c.finals[letter], `final of ${letter}`)
        : need(c.values[letter], `value of ${letter}`);
    }),
  );
}

describe('gematria-default pack', () => {
  it('is a built-in chart method for the gematria adapter, CC0, with its three data files and nothing else (no transliteration table)', () => {
    expect(method).toMatchObject({
      id: 'gematria-default',
      version: '1.0.0',
      publisher: 'builtin',
      adapter: 'gematria',
      input_kind: 'chart',
      license: { spdx: 'CC0-1.0' },
    });
    expect(sortedStr(method.data as string[])).toEqual(sortedStr(FILES.map((f) => `./${f}.yaml`)));
    expect(sortedStr(readdirSync(dir))).toEqual(
      sortedStr(['ATTRIBUTION.md', 'method.yaml', ...FILES.map((f) => `${f}.yaml`)]),
    );
  });

  it('has a table of valid id and a source note of at most 600 characters in every table file and school', () => {
    for (const f of ['letters', 'ciphers'] as const)
      for (const [id, t] of rows(tables(docs[f]))) {
        expect(id).toMatch(ID);
        expect(hasSource(t), `${f}.${id}`).toBe(true);
      }
    for (const [id, s] of Object.entries(schoolList)) {
      expect(id).toMatch(ID);
      expect(hasSource(s), `schools.${id}`).toBe(true);
    }
  });

  it('keeps every name and description of a table or school at 200 characters or fewer in each locale (the parser reads them as short text)', () => {
    const long: string[] = [];
    const walk = (node: unknown, where: string): void => {
      if (typeof node !== 'object' || node === null) return;
      for (const [k, v] of Object.entries(node)) {
        if ((k === 'name' || k === 'description') && typeof v === 'object' && v !== null) {
          for (const [loc, t] of Object.entries(v))
            if (String(t).length > 200) long.push(`${where}.${k}.${loc}`);
        } else walk(v, `${where}.${k}`);
      }
    };
    for (const f of FILES) walk(docs[f], f);
    expect(long).toEqual([]);
  });

  describe('letters.yaml', () => {
    it('has the 22 letters in alphabet order with unique ids and glyphs', () => {
      expect(Object.keys(tables(docs.letters))).toEqual(['default']);
      expect(letters.map((l) => l.id)).toEqual(IDS);
      expect(new Set(letters.map((l) => l.glyph)).size).toBe(22);
      for (const l of letters) expect(l.id).toMatch(ID);
    });

    it('gives every glyph a code in U+05D0 to U+05EA, in the order of the Unicode block less the five final forms', () => {
      const block = Array.from({ length: 0x05ea - 0x05d0 + 1 }, (_, i) => 0x05d0 + i).filter(
        (c) => !FINAL_CODES.includes(c),
      );
      expect(letters.map((l) => code(l.glyph))).toEqual(block);
      for (const l of letters) expect([...l.glyph], l.id).toHaveLength(1);
    });

    it('gives five letters a final form, the glyphs U+05DA, U+05DD, U+05DF, U+05E3 and U+05E5, each on the letter that follows it in the block', () => {
      const withFinal = letters.filter((l) => l.final !== undefined);
      expect(withFinal.map((l) => l.id)).toEqual(FINAL_IDS);
      expect(withFinal.map((l) => code(need(l.final, 'final')))).toEqual(FINAL_CODES);
      for (const l of withFinal) expect(code(need(l.final, 'final')), l.id).toBe(code(l.glyph) - 1);
    });

    it('holds only an id, a glyph and a final form in a row: no name and no gloss of a letter', () => {
      for (const l of letters)
        expect(Object.keys(l).sort(), l.id).toEqual(
          l.final ? ['final', 'glyph', 'id'] : ['glyph', 'id'],
        );
    });
  });

  describe('ciphers.yaml', () => {
    it('has exactly the five ciphers, in order: no kidmi, no perati, no reduced small value, no English or Greek cipher', () => {
      expect(Object.keys(ciphers)).toEqual(CIPHER_IDS);
      expect(Object.values(ciphers).map((c) => c.kind)).toEqual([
        'values',
        'values',
        'values',
        'values',
        'substitute',
      ]);
    });

    it('gives the standard cipher the values 1 to 9, 10 to 90 and 100 to 400, adding to 1,495, and a final form its base letter', () => {
      const standard = valuesCipher('standard');
      expect(Object.keys(standard.values)).toEqual(IDS);
      expect(IDS.map((i) => standard.values[i])).toEqual(STANDARD);
      expect(sum(Object.values(standard.values))).toBe(1495);
      expect(standard.finals).toBe('base');
    });

    it('gives the cipher with final letters the same 22 values and the five finals 500, 600, 700, 800 and 900', () => {
      const withFinals = valuesCipher('with-finals');
      expect(IDS.map((i) => withFinals.values[i])).toEqual(STANDARD);
      expect(withFinals.finals).toEqual({ kaf: 500, mem: 600, nun: 700, pe: 800, tsadi: 900 });
      expect(Object.keys(withFinals.finals)).toEqual(FINAL_IDS);
    });

    it('gives the ordinal cipher the places 1 to 22, a final form taking the place of its base letter', () => {
      const ordinal = valuesCipher('ordinal');
      expect(IDS.map((i) => ordinal.values[i])).toEqual(
        Array.from({ length: 22 }, (_, i) => i + 1),
      );
      expect(ordinal.finals).toBe('base');
    });

    it('gives the small cipher the standard value with its trailing zeros removed, for every letter', () => {
      const small = valuesCipher('small');
      expect(Object.keys(small.values)).toEqual(IDS);
      for (const [i, id] of IDS.entries())
        expect(small.values[id], id).toBe(Number(String(STANDARD[i]).replace(/0+$/, '')));
      expect(small.finals).toBe('base');
    });

    it('gives Atbash a map of 22 letters that is its own inverse, has no fixed point and pairs letter i with letter 23 - i (counted from 1)', () => {
      const atbash = need(ciphers.atbash, 'atbash');
      if (atbash.kind !== 'substitute') throw new Error('atbash is not a substitute cipher');
      expect(Object.keys(atbash.pairs)).toEqual(IDS);
      for (const [i, id] of IDS.entries()) {
        const partner = need(atbash.pairs[id], `pair of ${id}`);
        expect(partner, id).not.toBe(id);
        expect(atbash.pairs[partner], id).toBe(id);
        expect(IDS.indexOf(partner), id).toBe(IDS.length - 1 - i);
      }
    });

    it('names a values cipher that exists in the `then` of Atbash, never a circle back to a substitution', () => {
      const atbash = need(ciphers.atbash, 'atbash');
      if (atbash.kind !== 'substitute') throw new Error('atbash is not a substitute cipher');
      expect(atbash.then).toBe('standard');
      expect(atbash.then).not.toBe('atbash');
      expect(need(ciphers[atbash.then], 'then').kind).toBe('values');
    });
  });

  describe('schools.yaml', () => {
    it('has default, naming a letter table that exists and the five ciphers in order, each of which exists', () => {
      expect(docs.schools.default).toBe('default');
      expect(Object.keys(schoolList)).toEqual(['default']);
      const school = need(schoolList.default, 'school default');
      expect(Object.hasOwn(tables(docs.letters), school.letters as string)).toBe(true);
      expect(school.ciphers).toEqual(CIPHER_IDS);
      for (const c of school.ciphers as string[]) expect(Object.hasOwn(ciphers, c), c).toBe(true);
    });
  });

  describe('the totals read from the parsed tables', () => {
    it('gives the total of אליעזר 318 (published: the 1906 Jewish Encyclopedia, Gematria, Genesis 14:14, public domain)', () => {
      expect(total('אליעזר', 'standard')).toBe(318);
    });

    it('counts a final form as its base letter, and as 500 to 900 only in the cipher with final letters (computed, not a published value)', () => {
      // שלום: ש300 ל30 ו6 ם: the standard cipher counts the final mem 40, the cipher with finals 600.
      expect(total('שלום', 'standard')).toBe(376);
      expect(total('שלום', 'with-finals')).toBe(936);
      // The form as typed decides, not the position: a final mem inside a word counts as typed (no source says otherwise).
      expect([total('םא', 'standard'), total('םא', 'with-finals')]).toEqual([41, 601]);
    });

    it('gives each cipher a total for the words of status 8.7 (computed, not a published value)', () => {
      // Each row: standard, with final letters, ordinal, small, Atbash. The steps of the first, שלום: standard 300 + 30 + 6 + 40 = 376;
      // with finals 300 + 30 + 6 + 600 = 936; ordinal 21 + 12 + 6 + 13 = 52; small 3 + 3 + 6 + 4 = 16; Atbash ש to ב, ל to כ, ו to פ, ם (as מ) to י:
      // 2 + 20 + 80 + 10 = 112.
      const expected: Record<string, [number, number, number, number, number]> = {
        שלום: [376, 936, 52, 16, 112],
        תורה: [611, 611, 53, 17, 174],
        חי: [18, 18, 18, 9, 100],
        יהוה: [26, 26, 26, 17, 300],
        אדם: [45, 605, 18, 9, 510],
        אמן: [91, 741, 28, 10, 419],
        משה: [345, 345, 39, 12, 102],
        חסד: [72, 72, 27, 18, 168],
        גבורה: [216, 216, 36, 18, 673],
        דוד: [14, 14, 14, 14, 280],
        אב: [3, 3, 3, 3, 700],
        עמלק: [240, 240, 60, 15, 41],
        ספק: [240, 240, 51, 15, 18],
        יהיה: [30, 30, 30, 12, 260],
        בהמה: [52, 52, 25, 16, 490],
        אלה: [36, 36, 18, 9, 510],
        בבל: [34, 34, 16, 7, 620],
      };
      for (const [word, row] of Object.entries(expected))
        expect(
          CIPHER_IDS.map((c) => total(word, c)),
          word,
        ).toEqual(row);
    });

    it('gives the small value of חסד as 18 letter by letter (8 + 6 + 4, the form that reduces the total of 72 to 9 is not in the pack) and of משה as 12 (computed, not a published value)', () => {
      expect(total('חסד', 'small')).toBe(18);
      expect(total('משה', 'small')).toBe(12);
    });

    it('reads the Atbash of בבל as the letters ששכ and then the standard cipher gives 620; the substituted word is a test value only (computed, not a published value)', () => {
      expect(substitute('בבל', 'atbash')).toBe('ששכ');
      expect(total('בבל', 'atbash')).toBe(620);
    });

    it('folds a final form before the Atbash substitution (computed, not a published value)', () => {
      // ך folds to כ, whose partner is ל: 30; the same as the plain kaf.
      expect(total('ך', 'atbash')).toBe(total('כ', 'atbash'));
      expect(total('ך', 'atbash')).toBe(30);
    });

    it('gives a word with spaces the total of its letters, a space having no value (computed, not a published value)', () => {
      expect(total('אב גד', 'standard')).toBe(10);
    });
  });

  describe('names and numbers only', () => {
    const bad =
      /\b(auspicious|inauspicious|lucky|unlucky|favourable|favorable|unfavourable|unfavorable|fortunate|unfortunate|ominous|good|bad|harm|danger|evil|beneficial|harmful)\b|会|會/i;
    /** The data of every file with the comment lines and the `source` notes taken out. */
    const dataOf = (f: string) =>
      text(f)
        .split('\n')
        .filter((l) => !l.trimStart().startsWith('#') && !l.trimStart().startsWith('source:'))
        .join('\n');
    const strings = (n: unknown): string[] =>
      typeof n === 'string'
        ? [n]
        : typeof n === 'object' && n !== null
          ? Object.entries(n).flatMap(([k, v]) => [k, ...strings(v)])
          : [];

    it('holds no 会 and no luck character in any pack file or in ATTRIBUTION.md', () => {
      for (const f of ['method.yaml', ...FILES.map((x) => `${x}.yaml`), 'ATTRIBUTION.md']) {
        expect(text(f), f).not.toMatch(/[吉凶兇]/);
        expect(text(f), f).not.toMatch(/[会會]/);
      }
    });

    it('holds no good or bad label outside the source notes (P2), no meaning key and no gloss key, and none anywhere in ATTRIBUTION.md', () => {
      for (const f of ['method', ...FILES]) {
        expect(dataOf(`${f}.yaml`).match(bad), f).toBeNull();
        expect(dataOf(`${f}.yaml`), f).not.toMatch(
          /^\s*(gloss|meaning|label|class|grade|score|luck|auspicious|advice|verdict|words|matches):/m,
        );
      }
      expect(text('ATTRIBUTION.md').match(bad)).toBeNull();
    });

    it('holds no second-person, future-tense or luck word in any name, description, note or source (the English P2 words)', () => {
      const words =
        /\b(you|your|yours|yourself|will|shall|should|ought to|going to|lucky|unlucky|favou?rable|unfavou?rable|auspicious|inauspicious|fortunate|unfortunate|ominous)\b/i;
      for (const f of ['method', ...FILES])
        for (const s of strings(load(`${f}.yaml`)))
          expect(s.match(words), `${f}: ${s.slice(0, 40)}`).toBeNull();
    });

    it('passes the P2 word lists in every name and description', () => {
      const found: string[] = [];
      const scan = (t: string, locale: string, where: string) => {
        for (const f of p2Findings(t, locale)) found.push(`${where}: ${f.category} "${f.word}"`);
      };
      const walkNode = (node: unknown, where: string): void => {
        if (typeof node !== 'object' || node === null) return;
        for (const [k, v] of Object.entries(node)) {
          const here = `${where}.${k}`;
          if (
            (k === 'name' || k === 'names' || k === 'description') &&
            typeof v === 'object' &&
            v !== null
          )
            for (const [loc, t] of Object.entries(v)) scan(String(t), loc, `${here}.${loc}`);
          else walkNode(v, here);
        }
      };
      walkNode(method, 'method');
      for (const f of FILES) walkNode(docs[f], f);
      expect(found).toEqual([]);
    });
  });

  it('validates as a folder with zero warnings (the engine validator; the adapter must be registered by the core)', async () => {
    const result = validatePack(await readPackDir(dir));
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });
});
