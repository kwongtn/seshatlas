// Structure of the built-in `numerology-default` pack (MM.3c, SPEC 12.15 and 12.8): the shape the parser reads and the checks of
// docs/handoffs/mm-3c-status.md 7.10 on every table: the 26 letters of the Pythagorean and Chaldean tables, the sets of master
// numbers, the karmic debt numbers, the pinnacle constants, the bridge pairs and the schools. The pack is data: the arithmetic is
// code. A small reduction, a life path, a name total, a debt, a pinnacle and a cycle function below read the PARSED tables so that
// the tables, and not a copy of them, produce the numbers. Every fixture is labelled: a value printed in a public-domain book says
// so (Balliett 1908), a test vector of amercans/pythagorean-numerology (MIT, (c) 2026 Ahmet Mercan; values only, no code copied) says
// so, and any other value is `computed, not a published value`. The values captured from gr8monk3ys/numerology (GPL-3.0) and from
// web pages are NOT run here (status 8.8, contract 5.9). No meaning of any number is stored anywhere in the pack.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { p2Findings, validatePack } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { methodsDir } from './index';

const dir = join(methodsDir, 'numerology-default');
type Obj = Record<string, unknown>;
const text = (f: string) => readFileSync(join(dir, f), 'utf8');
const load = (f: string) => parse(text(f)) as Obj;
const FILES = ['schools', 'letters', 'numbers'] as const;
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

const AZ = [...'abcdefghijklmnopqrstuvwxyz'];
/** The numbers a payload holds (status 9.3): a debt or a bridge may name no other. */
const PAYLOAD_NUMBERS = [
  'life_path',
  'birthday',
  'expression',
  'soul_urge',
  'personality',
  'maturity',
];

type LetterTable = {
  range: { min: number; max: number };
  vowels: string[];
  values: Record<string, number>;
};
type NumbersDoc = {
  'master-sets': { sets: { id: string; numbers: number[] }[] };
  'karmic-debt': { numbers: number[]; from: string[]; scopes: string[] };
  pinnacles: { first_ends_at: number; span: number; count: number };
  'bridge-sets': { sets: { id: string; pairs: string[][] }[] };
};
type School = {
  letters: string;
  masters: string;
  y_rule: string;
  life_path_method: string;
  debt_scope: string;
  cycle_masters: string;
  bridges: string;
};

const letterTables = tables(docs.letters) as unknown as Record<string, LetterTable>;
const numbers = tables(docs.numbers) as unknown as NumbersDoc;
const schoolList = (docs.schools.schools ?? {}) as Record<string, School & Obj>;
const pythagorean = need(letterTables.pythagorean, 'table pythagorean');
const chaldean = need(letterTables.chaldean, 'table chaldean');
const masterSets = numbers['master-sets'].sets;
const bridgeSets = numbers['bridge-sets'].sets;
const debtNumbers = numbers['karmic-debt'].numbers;

// ---- the arithmetic of the tables, from the parsed pack (status 4.1) ----
const masters = (id: string): number[] =>
  need(
    masterSets.find((s) => s.id === id),
    `master set ${id}`,
  ).numbers;
const digitSum = (n: number) => [...String(n)].reduce((s, d) => s + Number(d), 0);
/** The totals from `n` down to the single digit (a master is not a stop: this is the chain of a debt check). */
const chain = (n: number): number[] => {
  const c = [n];
  for (let x = n; x > 9; ) {
    x = digitSum(x);
    c.push(x);
  }
  return c;
};
/** Add the digits again until one digit is left, stopping at a master number at any step (also at the start). */
const reduce = (n: number, set: readonly number[]): number => {
  let x = n;
  while (x >= 10 && !set.includes(x)) x = digitSum(x);
  return x;
};
const reduced = (n: number, set: readonly number[]) => ({ compound: n, number: reduce(n, set) });
const lifePath = (y: number, m: number, d: number, set: readonly number[], how: string) =>
  reduced(
    how === 'reduce-parts'
      ? reduce(d, set) + reduce(m, set) + reduce(y, set)
      : digitSum(y * 10000 + m * 100 + d),
    set,
  );
/** NFD, marks removed, lower case; a character that is not a to z, a space, a hyphen, an apostrophe or a full stop is unsupported. */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function nameNumbers(spelling: string, table: string, set: readonly number[], yVowel = false) {
  const t = need(letterTables[table], `table ${table}`);
  const text = fold(spelling);
  const letters = [...text].filter((c) => /[a-z]/.test(c));
  const vowels = new Set([...t.vowels, ...(yVowel ? ['y'] : [])]);
  const total = sum(letters.map((c) => need(t.values[c], `value of ${c}`)));
  const vowelSum = sum(letters.filter((c) => vowels.has(c)).map((c) => need(t.values[c], c)));
  const used = new Set(letters.map((c) => t.values[c]));
  const range = Array.from({ length: t.range.max - t.range.min + 1 }, (_, i) => t.range.min + i);
  return {
    unsupported: [...text].some((c) => !/[a-z \-'.]/.test(c)),
    expression: reduced(total, set),
    soul_urge: reduced(vowelSum, set),
    personality: reduced(total - vowelSum, set),
    lessons: range.filter((k) => !used.has(k)),
  };
}
/** The rule `compound` or `any-step` of the pack's scope, applied to one compound. */
const debtHit = (compound: number, scope: string) =>
  scope === 'any-step'
    ? chain(compound).some((n) => debtNumbers.includes(n))
    : debtNumbers.includes(compound);
/** Pinnacles, challenges and the ages from the pack's constants (status 4.1 step 7). */
function cycles(y: number, m: number, d: number, set: readonly number[], lifePathNumber: number) {
  const mm = reduce(m, set);
  const dd = reduce(d, set);
  const yy = reduce(y, set);
  const p1 = reduce(mm + dd, set);
  const p2 = reduce(dd + yy, set);
  const p3 = reduce(p1 + p2, set);
  const p4 = reduce(mm + yy, set);
  const { first_ends_at: ends, span, count } = numbers.pinnacles;
  const one = reduce(lifePathNumber, []);
  const firstEnd = ends - one;
  const ages = Array.from({ length: count }, (_, k) => {
    if (k === 0) return { first: 0, last: firstEnd };
    const first = firstEnd + 1 + (k - 1) * span;
    return { first, last: k === count - 1 ? null : first + span - 1 };
  });
  const cm = reduce(m, []);
  const cd = reduce(d, []);
  const cy = reduce(y, []);
  const c1 = Math.abs(cm - cd);
  const c2 = Math.abs(cd - cy);
  return {
    pinnacles: [p1, p2, p3, p4],
    compounds: [mm + dd, dd + yy, p1 + p2, mm + yy],
    ages,
    challenges: [c1, c2, Math.abs(c1 - c2), Math.abs(cm - cy)],
  };
}
/** Personal year, month and day (the tab computes them in the browser; the pack holds the master convention only). */
function personal(
  birthMonth: number,
  birthDay: number,
  year: number,
  month: number,
  day: number,
  set: readonly number[],
) {
  const year1 = reduce(reduce(birthMonth, []) + reduce(birthDay, []) + reduce(year, []), set);
  const month1 = reduce(year1 + reduce(month, []), set);
  return { year: year1, month: month1, day: reduce(month1 + reduce(day, []), set) };
}

describe('numerology-default pack', () => {
  it('is a built-in chart method for the numerology adapter, CC0, with its three data files and nothing else', () => {
    expect(method).toMatchObject({
      id: 'numerology-default',
      version: '1.0.0',
      publisher: 'builtin',
      adapter: 'numerology',
      input_kind: 'chart',
      license: { spdx: 'CC0-1.0' },
    });
    expect(sortedStr(method.data as string[])).toEqual(sortedStr(FILES.map((f) => `./${f}.yaml`)));
    expect(sortedStr(readdirSync(dir))).toEqual(
      sortedStr(['ATTRIBUTION.md', 'method.yaml', ...FILES.map((f) => `${f}.yaml`)]),
    );
  });

  it('has a table of valid id and a source note of at most 600 characters in every table file and school', () => {
    for (const f of ['letters', 'numbers'] as const)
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
    it('has the two tables pythagorean and chaldean, each with exactly the 26 keys a to z in order', () => {
      expect(Object.keys(letterTables)).toEqual(['pythagorean', 'chaldean']);
      for (const [id, t] of Object.entries(letterTables)) {
        expect(Object.keys(t.values), id).toEqual(AZ);
        for (const v of Object.values(t.values)) expect(Number.isInteger(v), id).toBe(true);
      }
    });

    it('takes the vowels a, e, i, o, u in both tables (Y is added by the option and W is never a vowel) and a range that matches the values', () => {
      for (const [id, t] of Object.entries(letterTables)) {
        expect(t.vowels, id).toEqual(['a', 'e', 'i', 'o', 'u']);
        expect(t.range, id).toEqual({
          min: Math.min(...Object.values(t.values)),
          max: Math.max(...Object.values(t.values)),
        });
      }
      expect(pythagorean.range).toEqual({ min: 1, max: 9 });
      expect(chaldean.range).toEqual({ min: 1, max: 8 });
    });

    it('gives the Pythagorean letter at index i, counted from 0, the value (i mod 9) + 1, and the 26 values add to 126', () => {
      AZ.forEach((c, i) => {
        expect(pythagorean.values[c], c).toBe((i % 9) + 1);
      });
      expect(sum(Object.values(pythagorean.values))).toBe(126);
    });

    it('reproduces the grid printed on p.17 of Balliett, The Philosophy of Numbers (1908, public domain: 123456789 over abcdefghi, jklmnopqr, stuvwxyz) and gives Y the value 7', () => {
      const grid = ['abcdefghi', 'jklmnopqr', 'stuvwxyz'];
      for (const row of grid)
        [...row].forEach((c, k) => {
          expect(pythagorean.values[c], c).toBe(k + 1);
        });
      expect(grid.join('')).toBe(AZ.join(''));
      expect(pythagorean.values.y).toBe(7);
    });

    it('gives the Chaldean letters the values 1 to 8 only (no letter is 9), adding to 103, as the list of status 3.2 (values from calculators that agree; computed, not a published value)', () => {
      expect(AZ.map((c) => chaldean.values[c])).toEqual([
        1, 2, 3, 4, 5, 8, 3, 5, 1, 1, 2, 3, 4, 5, 7, 8, 1, 2, 3, 4, 6, 6, 6, 5, 1, 7,
      ]);
      expect(Object.values(chaldean.values).every((v) => v >= 1 && v <= 8)).toBe(true);
      expect(Object.values(chaldean.values)).not.toContain(9);
      expect(sum(Object.values(chaldean.values))).toBe(103);
    });
  });

  describe('numbers.yaml', () => {
    it('has the master sets three (11, 22, 33), two (11, 22) and none, each master above 9', () => {
      expect(masterSets.map((s) => s.id)).toEqual(['three', 'two', 'none']);
      expect(Object.fromEntries(masterSets.map((s) => [s.id, s.numbers]))).toEqual({
        three: [11, 22, 33],
        two: [11, 22],
        none: [],
      });
      for (const s of masterSets) {
        expect(s.id).toMatch(ID);
        for (const n of s.numbers) expect(n, s.id).toBeGreaterThan(9);
      }
    });

    it('lists the karmic debt numbers 13, 14, 16 and 19, three numbers to check that the payload has (not the soul urge or the personality) and the two scopes the code knows', () => {
      const debt = numbers['karmic-debt'];
      expect(debt.numbers).toEqual([13, 14, 16, 19]);
      expect(debt.from).toEqual(['life_path', 'birthday', 'expression']);
      for (const n of debt.from) expect(PAYLOAD_NUMBERS, n).toContain(n);
      expect(debt.scopes).toEqual(['compound', 'any-step']);
    });

    it('has the pinnacle constants 36, 9 and 4', () => {
      expect(numbers.pinnacles).toMatchObject({ first_ends_at: 36, span: 9, count: 4 });
    });

    it('has the two bridge sets, every pair naming two numbers of the payload', () => {
      expect(Object.fromEntries(bridgeSets.map((s) => [s.id, s.pairs]))).toEqual({
        'lp-ex-su-pe': [
          ['life_path', 'expression'],
          ['soul_urge', 'personality'],
        ],
        'lp-ex-lp-birthday': [
          ['life_path', 'expression'],
          ['life_path', 'birthday'],
        ],
      });
      for (const s of bridgeSets) {
        expect(s.id).toMatch(ID);
        for (const p of s.pairs) {
          expect(p, s.id).toHaveLength(2);
          for (const n of p) expect(PAYLOAD_NUMBERS, `${s.id}.${n}`).toContain(n);
        }
      }
    });
  });

  describe('schools.yaml', () => {
    const KNOWN = {
      y_rule: ['consonant', 'vowel'],
      life_path_method: ['reduce-parts', 'sum-digits'],
    };

    it('has pythagorean (the default) and chaldean, each naming rows that exist and conventions the code knows', () => {
      expect(docs.schools.default).toBe('pythagorean');
      expect(Object.keys(schoolList)).toEqual(['pythagorean', 'chaldean']);
      for (const [id, s] of Object.entries(schoolList)) {
        expect(Object.hasOwn(letterTables, s.letters), `${id}.letters`).toBe(true);
        expect(
          masterSets.map((x) => x.id),
          `${id}.masters`,
        ).toContain(s.masters);
        expect(
          masterSets.map((x) => x.id),
          `${id}.cycle_masters`,
        ).toContain(s.cycle_masters);
        expect(
          bridgeSets.map((x) => x.id),
          `${id}.bridges`,
        ).toContain(s.bridges);
        expect(KNOWN.y_rule, `${id}.y_rule`).toContain(s.y_rule);
        expect(KNOWN.life_path_method, `${id}.life_path_method`).toContain(s.life_path_method);
        expect(numbers['karmic-debt'].scopes, `${id}.debt_scope`).toContain(s.debt_scope);
      }
    });

    it('presets the conventions of status 12 (answers as recommended): 11, 22 and 33 for Pythagorean, none for Chaldean, the life path from the reduced parts, a debt counted from the compound, cycles of one digit and the bridges of the life path with the expression and the soul urge with the personality', () => {
      expect(schoolList.pythagorean).toMatchObject({
        letters: 'pythagorean',
        masters: 'three',
        y_rule: 'consonant',
        life_path_method: 'reduce-parts',
        debt_scope: 'compound',
        cycle_masters: 'none',
        bridges: 'lp-ex-su-pe',
      });
      expect(schoolList.chaldean).toMatchObject({
        letters: 'chaldean',
        masters: 'none',
        y_rule: 'consonant',
        life_path_method: 'reduce-parts',
        debt_scope: 'compound',
        cycle_masters: 'none',
        bridges: 'lp-ex-su-pe',
      });
    });
  });

  describe('the reduction read from the parsed master sets', () => {
    const three = masters('three');
    const two = masters('two');
    const none = masters('none');

    it('stops at a master number at any step and reduces 44 to 8 (MIT test vectors of amercans/pythagorean-numerology, computed, not a published value)', () => {
      // 29: 2 + 9 = 11, a master: stop. 38: 3 + 8 = 11: stop. 1993: 1 + 9 + 9 + 3 = 22: stop. 44 is not a master: 4 + 4 = 8.
      expect([29, 38, 1993, 44].map((n) => reduce(n, three))).toEqual([11, 11, 22, 8]);
    });

    it('keeps 33 only in the set three and reduces it to 6 otherwise, and chains 58 and 19 (computed, not a published value)', () => {
      // 33: a master at the start in three; in two and none 3 + 3 = 6. 66: 6 + 6 = 12, 1 + 2 = 3.
      expect([reduce(33, three), reduce(33, two), reduce(33, none), reduce(66, three)]).toEqual([
        33, 6, 6, 3,
      ]);
      // 58: 5 + 8 = 13, 1 + 3 = 4 (the chain is 58, 13, 4). 19: 1 + 9 = 10, 1 + 0 = 1 (the chain is 19, 10, 1).
      expect([reduce(58, three), chain(58), reduce(19, three), chain(19)]).toEqual([
        4,
        [58, 13, 4],
        1,
        [19, 10, 1],
      ]);
    });

    it('reproduces the life path of 1993-01-29 with a master inside the sum, by both methods (MIT test vector, computed, not a published value)', () => {
      // day 29: 2 + 9 = 11 (a master); month 1; year 1993: 1 + 9 + 9 + 3 = 22 (a master); the sum 11 + 1 + 22 = 34 (masters inside the sum); 3 + 4 = 7.
      expect(lifePath(1993, 1, 29, three, 'reduce-parts')).toEqual({ compound: 34, number: 7 });
      // sum all the digits: 1 + 9 + 9 + 3 + 0 + 1 + 2 + 9 = 34; 3 + 4 = 7 (the two methods agree here).
      expect(lifePath(1993, 1, 29, three, 'sum-digits')).toEqual({ compound: 34, number: 7 });
    });

    it('reproduces the difference case of 1988-11-03: 22 from the reduced parts and 4 from all the digits (MIT test vector and documentation, computed, not a published value)', () => {
      // day 3; month 11 (a master); year 1988: 1 + 9 + 8 + 8 = 26, 2 + 6 = 8; 3 + 11 + 8 = 22, a master.
      expect(lifePath(1988, 11, 3, three, 'reduce-parts')).toEqual({ compound: 22, number: 22 });
      // 0 + 3 + 1 + 1 + 1 + 9 + 8 + 8 = 31; 3 + 1 = 4.
      expect(lifePath(1988, 11, 3, three, 'sum-digits')).toEqual({ compound: 31, number: 4 });
      // with the set none: day 3; month 1 + 1 = 2; year 8; 3 + 2 + 8 = 13; 1 + 3 = 4 (the compound is a debt number).
      expect(lifePath(1988, 11, 3, none, 'reduce-parts')).toEqual({ compound: 13, number: 4 });
    });

    it('reproduces 2009-11-11, where three masters add to 33 (MIT test vector for three, computed, not a published value for two and sum-digits)', () => {
      // day 11; month 11; year 2 + 0 + 0 + 9 = 11; 11 + 11 + 11 = 33, a master in the set three.
      expect(lifePath(2009, 11, 11, three, 'reduce-parts')).toEqual({ compound: 33, number: 33 });
      // two: 33 is not a master, 3 + 3 = 6. All the digits: 2 + 0 + 0 + 9 + 1 + 1 + 1 + 1 = 15, 1 + 5 = 6.
      expect(lifePath(2009, 11, 11, two, 'reduce-parts')).toEqual({ compound: 33, number: 6 });
      expect(lifePath(2009, 11, 11, three, 'sum-digits')).toEqual({ compound: 15, number: 6 });
    });

    it('reproduces the life path and the birthday of 1990-07-15 (MIT documentation and test, computed, not a published value)', () => {
      // day 1 + 5 = 6; month 7; year 1 + 9 + 9 + 0 = 19, 1 + 9 = 10, 1 + 0 = 1; 6 + 7 + 1 = 14; 1 + 4 = 5.
      expect(lifePath(1990, 7, 15, three, 'reduce-parts')).toEqual({ compound: 14, number: 5 });
      // The birthday is the day: compound 15, number 1 + 5 = 6.
      expect(reduced(15, three)).toEqual({ compound: 15, number: 6 });
    });

    it('reproduces the birth number of Henry Elder, born 17 January 1872 (published: Balliett, The Philosophy of Numbers, 1908, public domain)', () => {
      // month 1; day 1 + 7 = 8; year 1 + 8 + 7 + 2 = 18, 1 + 8 = 9; 8 + 1 + 9 = 18, 1 + 8 = 9. Balliett keeps 11 and 22: the set two.
      expect(lifePath(1872, 1, 17, two, 'reduce-parts')).toEqual({ compound: 18, number: 9 });
      expect(reduce(17, two)).toBe(8);
    });

    it('differs between the two life path methods on 10,374 of the 73,049 dates from 1900 to 2099 (14.20 percent), always where a master survives on one side, and never with the set none (computed, not a published value)', () => {
      let dates = 0;
      let differ = 0;
      let withoutMaster = 0;
      let withNone = 0;
      for (let y = 1900; y <= 2099; y++)
        for (let m = 1; m <= 12; m++) {
          const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
          for (let d = 1; d <= days; d++) {
            dates++;
            const a = lifePath(y, m, d, three, 'reduce-parts').number;
            const b = lifePath(y, m, d, three, 'sum-digits').number;
            if (a !== b) {
              differ++;
              if (!three.includes(a) && !three.includes(b)) withoutMaster++;
            }
            if (
              lifePath(y, m, d, none, 'reduce-parts').number !==
              lifePath(y, m, d, none, 'sum-digits').number
            )
              withNone++;
          }
        }
      expect([dates, differ, withoutMaster, withNone]).toEqual([73049, 10374, 0, 0]);
    });
  });

  describe('the name numbers read from the parsed letter tables', () => {
    const three = masters('three');
    const two = masters('two');
    const none = masters('none');

    it('gives Tobias Lindqvist the expression 66 and 3, the soul urge 34 and 7, the personality 32 and 5 and the lesson 7 (MIT test vector, computed, not a published value)', () => {
      // T2 O6 B2 I9 A1 S1, L3 I9 N5 D4 Q8 V4 I9 S1 T2 (15 letters): all letters 66, 6 + 6 = 12, 1 + 2 = 3.
      // Vowels O6 I9 A1 I9 I9 = 34, 3 + 4 = 7. The rest 66 - 34 = 32, 3 + 2 = 5. The value 7 is missing.
      expect(nameNumbers('Tobias Lindqvist', 'pythagorean', three)).toMatchObject({
        expression: { compound: 66, number: 3 },
        soul_urge: { compound: 34, number: 7 },
        personality: { compound: 32, number: 5 },
        lessons: [7],
      });
    });

    it('keeps a master inside two sums for Tobias Hale: the expression 38 and 11, the soul urge 22 and 22, the personality 16 and 7 and the lessons 4 and 7 (MIT test vector, computed, not a published value)', () => {
      // All letters 38, 3 + 8 = 11 (a master); vowels O6 I9 A1 A1 E5 = 22 (a master); the rest T2 B2 S1 H8 L3 = 16, 1 + 6 = 7.
      expect(nameNumbers('Tobias Hale', 'pythagorean', three)).toMatchObject({
        expression: { compound: 38, number: 11 },
        soul_urge: { compound: 22, number: 22 },
        personality: { compound: 16, number: 7 },
        lessons: [4, 7],
      });
    });

    it('gives the eight words printed in Balliett, The Philosophy of Numbers (1908, public domain) their letter sums and reduced numbers (published)', () => {
      // Henry 34 = 7, Elder 26 = 8, Mary 21 = 3, Patterson 38 = 11, the colour words CANARY 26 = 8, CREAM 22, WHITE 29 = 11, RED 18 = 9.
      const printed: [string, number, number][] = [
        ['Henry', 34, 7],
        ['Elder', 26, 8],
        ['Mary', 21, 3],
        ['Patterson', 38, 11],
        ['CANARY', 26, 8],
        ['CREAM', 22, 22],
        ['WHITE', 29, 11],
        ['RED', 18, 9],
      ];
      for (const [word, total, number] of printed)
        expect(nameNumbers(word, 'pythagorean', two).expression, word).toEqual({
          compound: total,
          number,
        });
    });

    it('gives a name with no vowel a vowel sum of 0 under a consonant Y and 7 under a vowel Y, and moves the Y of Bryan (computed, not a published value; the code shows such a part as unavailable, never 0)', () => {
      // Lynn: L3 Y7 N5 N5; no vowel, so the vowel sum is 0 (the provider says `no_letters`); with Y a vowel the vowels are Y7 = 7.
      expect(nameNumbers('Lynn', 'pythagorean', three).soul_urge.compound).toBe(0);
      expect(nameNumbers('Lynn', 'pythagorean', three, true).soul_urge).toEqual({
        compound: 7,
        number: 7,
      });
      // Bryan: A1 = 1 with Y a consonant, then Y7 A1 = 8 with Y a vowel.
      expect(nameNumbers('Bryan', 'pythagorean', three).soul_urge.compound).toBe(1);
      expect(nameNumbers('Bryan', 'pythagorean', three, true).soul_urge.compound).toBe(8);
    });

    it('folds accents to the base letter and flags a letter with no base letter (computed, not a published value)', () => {
      // NFD and the removal of the marks give JOSE MULLER: J1 O6 S1 E5 M4 U3 L3 L3 E5 R9 = 40, 4. ZOE NINO: Z8 O6 E5 N5 I9 N5 O6 = 44, 8.
      expect(nameNumbers('José Müller', 'pythagorean', three)).toMatchObject({
        unsupported: false,
        expression: { compound: 40, number: 4 },
      });
      expect(nameNumbers('Zoë Niño', 'pythagorean', three)).toMatchObject({
        unsupported: false,
        expression: { compound: 44, number: 8 },
      });
      // Ł has no base letter: the name parts are unavailable with `spelling_unsupported`.
      expect(nameNumbers('Łukasz', 'pythagorean', three).unsupported).toBe(true);
    });

    it('reads the Chaldean table with the range 1 to 8 for the lessons and the set none (computed, not a published value)', () => {
      // T4 O7 B2 I1 A1 S3, H5 A1 L3 E5: all letters 18 + 14 = 32, 3 + 2 = 5. Vowels O7 I1 A1 A1 E5 = 15, 1 + 5 = 6. The rest 32 - 15 = 17, 1 + 7 = 8.
      // The values present are 1, 2, 3, 4, 5 and 7, so 6 and 8 are missing.
      expect(nameNumbers('Tobias Hale', 'chaldean', none)).toMatchObject({
        expression: { compound: 32, number: 5 },
        soul_urge: { compound: 15, number: 6 },
        personality: { compound: 17, number: 8 },
        lessons: [6, 8],
      });
    });
  });

  describe('the karmic debt, the pinnacles, the challenges, the bridges and the personal cycles read from the pack', () => {
    const three = masters('three');
    const two = masters('two');
    const none = masters('none');
    const scopes = numbers['karmic-debt'].scopes;

    it('flags the life path of 1990-07-15 (compound 14) under both scopes (MIT documentation, computed, not a published value)', () => {
      expect(debtHit(lifePath(1990, 7, 15, three, 'reduce-parts').compound, 'compound')).toBe(true);
      expect(debtHit(14, 'any-step')).toBe(true);
    });

    it('flags Katja Falk (compound 19) under both scopes and Henrik Bauer (58, then 13, then 4) under any-step only (MIT documentation, computed, not a published value)', () => {
      // Katja Falk: K2 A1 T2 J1 A1 = 7; F6 A1 L3 K2 = 12; compound 19, the chain 19, 10, 1 holds 19.
      expect(nameNumbers('Katja Falk', 'pythagorean', three).expression.compound).toBe(19);
      expect(scopes.map((s) => debtHit(19, s))).toEqual([true, true]);
      // Henrik Bauer: H8 E5 N5 R9 I9 K2 = 38; B2 A1 U3 E5 R9 = 20; compound 58, the chain 58, 13, 4 holds 13.
      expect(nameNumbers('Henrik Bauer', 'pythagorean', three).expression.compound).toBe(58);
      expect(chain(58)).toEqual([58, 13, 4]);
      expect(scopes.map((s) => debtHit(58, s))).toEqual([false, true]);
    });

    it('flags the life path of 1988-11-03 under the set none (compound 13; computed, not a published value)', () => {
      expect(lifePath(1988, 11, 3, none, 'reduce-parts').compound).toBe(13);
      expect(scopes.map((s) => debtHit(13, s))).toEqual([true, true]);
    });

    it('gives the pinnacles of 1993-01-29 with the set three: 3, 33, 9, 5 from the compounds 12, 33, 36, 23, and the ages 0 to 29, 30 to 38, 39 to 47 and 48 on (computed, not a published value)', () => {
      // m = 1; d = 29 gives 11; y = 1993 gives 22. P1 = 1 + 11 = 12, 1 + 2 = 3; P2 = 11 + 22 = 33, a master; P3 = 3 + 33 = 36, 3 + 6 = 9; P4 = 1 + 22 = 23, 2 + 3 = 5.
      // The life path is 7, L = 7: the first ends at 36 - 7 = 29, then two spans of 9 years, the fourth has no end.
      expect(cycles(1993, 1, 29, three, 7)).toMatchObject({
        pinnacles: [3, 33, 9, 5],
        compounds: [12, 33, 36, 23],
        ages: [
          { first: 0, last: 29 },
          { first: 30, last: 38 },
          { first: 39, last: 47 },
          { first: 48, last: null },
        ],
      });
    });

    it('gives 33 as 6 in the pinnacles of 1993-01-29 with the set two (computed, not a published value)', () => {
      // P2 = 11 + 22 = 33, not a master in two: 3 + 3 = 6; P3 = 3 + 6 = 9.
      expect(cycles(1993, 1, 29, two, 7).pinnacles).toEqual([3, 6, 9, 5]);
    });

    it('gives the pinnacles of 1990-07-15 with the set three: 4, 7, 11, 8 and the ages 0 to 31, 32 to 40, 41 to 49 and 50 on (computed, not a published value)', () => {
      // m = 7; d = 15 gives 6; y = 1990 gives 1. P1 = 7 + 6 = 13, 4; P2 = 6 + 1 = 7; P3 = 4 + 7 = 11, a master; P4 = 7 + 1 = 8. L = 5: the first ends at 31.
      expect(cycles(1990, 7, 15, three, 5)).toMatchObject({
        pinnacles: [4, 7, 11, 8],
        compounds: [13, 7, 11, 8],
        ages: [
          { first: 0, last: 31 },
          { first: 32, last: 40 },
          { first: 41, last: 49 },
          { first: 50, last: null },
        ],
      });
    });

    it('reduces the master numbers of a challenge to one digit and keeps a zero as 0 (computed, not a published value)', () => {
      // 1993-01-29: m = 1; d = 29 gives 11 gives 2 (a master reduced); y = 22 gives 4. C1 = |1 - 2| = 1; C2 = |2 - 4| = 2; C3 = |1 - 2| = 1; C4 = |1 - 4| = 3.
      expect(cycles(1993, 1, 29, three, 7).challenges).toEqual([1, 2, 1, 3]);
      // 2000-01-01: m = 1; d = 1; y = 2. C1 = 0; C2 = |1 - 2| = 1; C3 = |0 - 1| = 1; C4 = |1 - 2| = 1.
      expect(cycles(2000, 1, 1, three, 7).challenges).toEqual([0, 1, 1, 1]);
    });

    it('gives the bridges of 1990-07-15 and Tobias Lindqvist: 2 and 2 for the first set and 2 and 1 for the second (MIT test vector for the four numbers, the bridges computed, not a published value)', () => {
      // Life path 5 (status above), expression 3, soul urge 7, personality 5 (Tobias Lindqvist), birthday 15 gives 6.
      const n = nameNumbers('Tobias Lindqvist', 'pythagorean', three);
      const value: Record<string, number> = {
        life_path: lifePath(1990, 7, 15, three, 'reduce-parts').number,
        birthday: reduce(15, three),
        expression: n.expression.number,
        soul_urge: n.soul_urge.number,
        personality: n.personality.number,
      };
      const bridge = (id: string) =>
        need(
          bridgeSets.find((s) => s.id === id),
          id,
        ).pairs.map(([a, b]) =>
          Math.abs(
            reduce(need(value[need(a, 'a')], 'a'), []) - reduce(need(value[need(b, 'b')], 'b'), []),
          ),
        );
      expect(value).toMatchObject({ life_path: 5, expression: 3, soul_urge: 7, personality: 5 });
      expect(bridge('lp-ex-su-pe')).toEqual([2, 2]);
      expect(bridge('lp-ex-lp-birthday')).toEqual([2, 1]);
    });

    it('reduces the personal year to one digit under the school convention and keeps 11 under the row two (MIT test vector for 11/3, computed, not a published value for the rest)', () => {
      const keep = need(schoolList.pythagorean, 'pythagorean').cycle_masters;
      expect(masters(keep)).toEqual([]);
      // Birth 11/3, year 2026: month 1 + 1 = 2; day 3; year 2 + 0 + 2 + 6 = 10, 1; 2 + 3 + 1 = 6.
      expect(personal(11, 3, 2026, 1, 1, masters(keep)).year).toBe(6);
      // Birth 9/1, year 2026: 9 + 1 + 1 = 11, then 1 + 1 = 2 under none and 11 under two.
      expect(personal(9, 1, 2026, 1, 1, none).year).toBe(2);
      expect(personal(9, 1, 2026, 1, 1, two).year).toBe(11);
    });

    it('gives the personal year, month and day for birth 3/8 and the date 2027-04-12 (computed, not a published value)', () => {
      // month 3; day 8; year 2 + 0 + 2 + 7 = 11, 1 + 1 = 2; PY = 3 + 8 + 2 = 13, 1 + 3 = 4. PM = 4 + 4 = 8. Day 12: 1 + 2 = 3; PD = 8 + 3 = 11, 1 + 1 = 2.
      expect(personal(3, 8, 2027, 4, 12, none)).toEqual({ year: 4, month: 8, day: 2 });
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
          /^\s*(gloss|meaning|label|class|grade|score|luck|auspicious|advice|verdict):/m,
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

    it('stores numbers and ids in the master sets and the bridge pairs and no text beside them', () => {
      for (const s of masterSets) expect(Object.keys(s).sort()).toEqual(['id', 'name', 'numbers']);
      for (const s of bridgeSets) expect(Object.keys(s).sort()).toEqual(['id', 'pairs']);
    });
  });

  it('validates as a folder with zero warnings (the engine validator; the adapter must be registered by the core)', async () => {
    const result = validatePack(await readPackDir(dir));
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });
});
