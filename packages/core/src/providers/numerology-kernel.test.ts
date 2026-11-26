// The arithmetic of numerology (SPEC §12.15, MM.3c), hand-worked: every fixture has its steps written out in a comment. Labels in the
// test names: `published` is a worked example printed in L. Dow Balliett, The Philosophy of Numbers (1908, public domain); `MIT test
// vector` is a value in the tests or the documentation of amercans/pythagorean-numerology (MIT, (c) 2026 Ahmet Mercan; values only,
// no code copied); `computed, not a published value` is any other vector, worked by hand here. Nothing from a GPL or source-available
// repository is run (status 8.8).
import { beforeAll, describe, expect, it } from 'vitest';
import { parseNumerologyData } from './chart-data-numerology.js';
import {
  birthday as birthdayOf,
  bridge,
  chain,
  challenges,
  debtHit,
  digitSum,
  foldLatin,
  type LetterTable,
  lifePath,
  maturity,
  nameNumbers,
  numerologyCycles,
  oneDigit,
  parseCycleDate,
  pinnacles,
  reduce,
} from './numerology-kernel.js';
import { numerologyFiles } from './numerology-test-util.js';

const THREE = [11, 22, 33];
const TWO = [11, 22];
const RULES = { first_ends_at: 36, span: 9 };
let pyth: LetterTable;
let chal: LetterTable;
beforeAll(() => {
  const d = parseNumerologyData(numerologyFiles()).data;
  if (!d) throw new Error('the embedded pack does not parse');
  pyth = d.letters.pythagorean as LetterTable;
  chal = d.letters.chaldean as LetterTable;
});
const letters = (text: string) => {
  const f = foldLatin(text);
  if (!f.ok) throw new Error(`unreadable: ${text}`);
  return f.letters;
};
const names = (
  text: string,
  table: LetterTable,
  masters = THREE,
  y: 'consonant' | 'vowel' = 'consonant',
) => nameNumbers(letters(text), table, masters, y);
const date = (y: number, m: number, d: number) => ({ y, m, d });

describe('reduction (a master number stops it; a number under 10 is not reduced)', () => {
  it('29 gives 11 [MIT test vector, not a published value]: 2 + 9 = 11, a master, stop', () => {
    expect(reduce(29, THREE)).toBe(11);
  });
  it('38 gives 11 [published: Patterson 38 = 11; also an MIT test vector]: 3 + 8 = 11, stop', () => {
    expect(reduce(38, THREE)).toBe(11);
  });
  it('1993 gives 22 [MIT test vector, not a published value]: 1 + 9 + 9 + 3 = 22, stop', () => {
    expect(reduce(1993, THREE)).toBe(22);
  });
  it('44 is not a master [MIT test vector, not a published value]: 4 + 4 = 8', () => {
    expect(reduce(44, THREE)).toBe(8);
  });
  it('33 is a master at the start under three and not under two or none [published: Balliett, 33 = 6]: 3 + 3 = 6', () => {
    expect([reduce(33, THREE), reduce(33, TWO), reduce(33, [])]).toEqual([33, 6, 6]);
  });
  it('66 gives 3 [computed, not a published value]: 6 + 6 = 12, 1 + 2 = 3', () => {
    expect(reduce(66, THREE)).toBe(3);
  });
  it('58 gives 4 and 19 gives 1 [computed, not a published value]: 5 + 8 = 13, 1 + 3 = 4; 1 + 9 = 10, 1 + 0 = 1', () => {
    expect(reduce(58, THREE)).toBe(4);
    expect(reduce(19, THREE)).toBe(1);
    expect(chain(58)).toEqual([58, 13, 4]);
    expect(chain(19)).toEqual([19, 10, 1]);
    expect(chain(7)).toEqual([7]);
  });
  it('a number under 10 and 0 are not reduced, a master in the set is not reduced, and the digit sum is plain', () => {
    expect([0, 1, 9].map((n) => reduce(n, THREE))).toEqual([0, 1, 9]);
    expect(reduce(22, TWO)).toBe(22);
    expect(reduce(22, [])).toBe(4);
    expect(digitSum(1993)).toBe(22);
    expect(oneDigit(22)).toBe(4);
  });
});

describe('life path and birthday (the civil date; the parts are day, month, year)', () => {
  it('1993-01-29, three, reduce-parts: a master inside a sum [MIT test vector, not a published value]', () => {
    // day 29: 2 + 9 = 11 (a master); month 1; year 1993: 1 + 9 + 9 + 3 = 22 (a master)
    // the sum 11 + 1 + 22 = 34 (masters inside the sum); 3 + 4 = 7
    expect(lifePath(date(1993, 1, 29), THREE, 'reduce-parts')).toEqual({ number: 7, compound: 34 });
  });
  it('1993-01-29, three, sum-digits: the two methods agree here [computed, not a published value]', () => {
    // 1 + 9 + 9 + 3 + 0 + 1 + 2 + 9 = 34; 3 + 4 = 7
    expect(lifePath(date(1993, 1, 29), THREE, 'sum-digits')).toEqual({ number: 7, compound: 34 });
  });
  it('1988-11-03, three, reduce-parts gives 22 [MIT test vector, not a published value]', () => {
    // day 3; month 11 (a master); year 1988: 1 + 9 + 8 + 8 = 26, 2 + 6 = 8; 3 + 11 + 8 = 22, a master
    expect(lifePath(date(1988, 11, 3), THREE, 'reduce-parts')).toEqual({
      number: 22,
      compound: 22,
    });
  });
  it('1988-11-03, three, sum-digits gives 4: the difference case [MIT test vector, not a published value: its METHODOLOGY works the same figures]', () => {
    // 0 + 3 + 1 + 1 + 1 + 9 + 8 + 8 = 31; 3 + 1 = 4 (22 against 4)
    expect(lifePath(date(1988, 11, 3), THREE, 'sum-digits')).toEqual({ number: 4, compound: 31 });
  });
  it('1988-11-03, none, reduce-parts gives 4, and its compound 13 is a debt number [computed, not a published value]', () => {
    // day 3; month 1 + 1 = 2; year 8; 3 + 2 + 8 = 13; 1 + 3 = 4
    expect(lifePath(date(1988, 11, 3), [], 'reduce-parts')).toEqual({ number: 4, compound: 13 });
  });
  it('2009-11-11, three, reduce-parts gives 33 [MIT test vector, not a published value]', () => {
    // day 11; month 11; year 2 + 0 + 0 + 9 = 11; 11 + 11 + 11 = 33, a master
    expect(lifePath(date(2009, 11, 11), THREE, 'reduce-parts')).toEqual({
      number: 33,
      compound: 33,
    });
  });
  it('2009-11-11: two reduces 33 to 6, and sum-digits gives 15 and 6 [computed, not a published value]', () => {
    // two: 33 is not a master, 3 + 3 = 6; sum-digits: 2 + 0 + 0 + 9 + 1 + 1 + 1 + 1 = 15, 1 + 5 = 6
    expect(lifePath(date(2009, 11, 11), TWO, 'reduce-parts')).toEqual({ number: 6, compound: 33 });
    expect(lifePath(date(2009, 11, 11), THREE, 'sum-digits')).toEqual({ number: 6, compound: 15 });
  });
  it('1990-07-15, three: life path 14 gives 5, birthday 15 gives 6 [MIT test vector, not a published value]', () => {
    // day 1 + 5 = 6; month 7; year 1 + 9 + 9 + 0 = 19, 1 + 9 = 10, 1 + 0 = 1; 6 + 7 + 1 = 14; 1 + 4 = 5
    // birthday: the day 15, 1 + 5 = 6
    expect(lifePath(date(1990, 7, 15), THREE, 'reduce-parts')).toEqual({ number: 5, compound: 14 });
    expect(birthdayOf(date(1990, 7, 15), THREE)).toEqual({ number: 6, compound: 15 });
  });
  it("1872-01-17, two: Balliett's Henry Elder, birth number 18 gives 9, birthday 17 gives 8 [published]", () => {
    // day 1 + 7 = 8; month 1; year 1 + 8 + 7 + 2 = 18, 1 + 8 = 9; 8 + 1 + 9 = 18, 1 + 8 = 9
    expect(lifePath(date(1872, 1, 17), TWO, 'reduce-parts')).toEqual({ number: 9, compound: 18 });
    expect(birthdayOf(date(1872, 1, 17), TWO)).toEqual({ number: 8, compound: 17 });
  });
  it('the birthday keeps a master: 29 gives 11 with the compound 29; 22 stays 22 [computed, not a published value]', () => {
    expect(birthdayOf(date(1993, 1, 29), THREE)).toEqual({ number: 11, compound: 29 });
    expect(birthdayOf(date(1993, 1, 22), THREE)).toEqual({ number: 22, compound: 22 });
    expect(birthdayOf(date(1993, 1, 22), [])).toEqual({ number: 4, compound: 22 });
  });
  it('the maturity is the life path plus the expression, both reduced [MIT test vectors, not a published value: 5 + 3 gives 8, 4 + 7 gives 11, 22 + 9 gives 4]', () => {
    expect(maturity(5, 3, THREE)).toEqual({ number: 8, compound: 8 });
    expect(maturity(4, 7, THREE)).toEqual({ number: 11, compound: 11 });
    // 22 + 9 = 31, 3 + 1 = 4
    expect(maturity(22, 9, THREE)).toEqual({ number: 4, compound: 31 });
  });

  it('over every date 1900-01-01 to 2099-12-31 the two methods differ on 10,374 of 73,049 dates, always with a master on one side [computed, not a published value]', () => {
    // The counts are the status file's (3.4), reproduced here by this code and by an independent Python implementation.
    const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const leap = (y: number) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
    let total = 0;
    let diff = 0;
    const byPair = new Map<string, number>();
    for (let y = 1900; y <= 2099; y++)
      for (let m = 1; m <= 12; m++)
        for (let d = 1; d <= (m === 2 && leap(y) ? 29 : (days[m - 1] as number)); d++) {
          total++;
          const a = lifePath({ y, m, d }, THREE, 'reduce-parts').number;
          const b = lifePath({ y, m, d }, THREE, 'sum-digits').number;
          expect(lifePath({ y, m, d }, [], 'reduce-parts').number).toBe(
            lifePath({ y, m, d }, [], 'sum-digits').number,
          );
          if (a !== b) {
            diff++;
            expect(THREE.includes(a) || THREE.includes(b)).toBe(true);
            byPair.set(`${a}/${b}`, (byPair.get(`${a}/${b}`) ?? 0) + 1);
          }
        }
    expect(total).toBe(73_049);
    expect(diff).toBe(10_374);
    expect(Object.fromEntries([...byPair].sort())).toEqual({
      '11/2': 1919,
      '22/4': 1375,
      '33/6': 163,
      '2/11': 2267,
      '4/22': 2694,
      '6/33': 1956,
    });
  });
});

describe('the spelling is read as letters a to z (NFD, combining marks removed; the rest ignored or refused)', () => {
  it('folds accents to the base letter and ignores spaces, hyphens, apostrophes and full stops', () => {
    expect(foldLatin('José Müller')).toEqual({ ok: true, letters: [...'josemuller'] });
    expect(foldLatin("Anne-Marie O'Neil Jr.")).toEqual({
      ok: true,
      letters: [...'annemarieoneiljr'],
    });
    expect(foldLatin('D’Arcy')).toEqual({ ok: true, letters: [...'darcy'] });
    expect(foldLatin('ÀÉÎÕÜçñ')).toEqual({ ok: true, letters: [...'aeioucn'] });
    expect(foldLatin('...')).toEqual({ ok: true, letters: [] });
  });
  it('refuses a letter with no base letter, a digit and a letter of another script', () => {
    for (const bad of ['Łukasz', 'Søren', 'Straße', 'Æon', 'R2D2', '李明', 'Zoë 1', 'ı', 'ſ'])
      expect(foldLatin(bad), bad).toEqual({ ok: false });
  });
});

describe('name numbers (the Pythagorean table unless said; each step adds the values of the letters)', () => {
  it('Tobias Lindqvist, three [MIT test vector, not a published value]', () => {
    // T2 O6 B2 I9 A1 S1 | L3 I9 N5 D4 Q8 V4 I9 S1 T2: all letters 21 + 45 = 66, 6 + 6 = 12, 1 + 2 = 3
    // vowels O6 I9 A1 I9 I9 = 34, 3 + 4 = 7; the rest 66 - 34 = 32, 3 + 2 = 5; the value 7 is missing
    expect(names('Tobias Lindqvist', pyth)).toEqual({
      expression: { number: 3, compound: 66 },
      soul_urge: { number: 7, compound: 34 },
      personality: { number: 5, compound: 32 },
      lessons: [7],
    });
  });
  it('Tobias Hale, three: a master inside each of two sums [MIT test vector, not a published value]', () => {
    // T2 O6 B2 I9 A1 S1 | H8 A1 L3 E5: all letters 21 + 17 = 38, 3 + 8 = 11 (a master)
    // vowels O6 I9 A1 A1 E5 = 22 (a master); the rest T2 B2 S1 H8 L3 = 16, 1 + 6 = 7; the values 4 and 7 are missing
    expect(names('Tobias Hale', pyth)).toEqual({
      expression: { number: 11, compound: 38 },
      soul_urge: { number: 22, compound: 22 },
      personality: { number: 7, compound: 16 },
      lessons: [4, 7],
    });
  });
  it('the words of Balliett 1908 [published]: Henry 34 = 7, Elder 26 = 8, Mary 21 = 3, Patterson 38 = 11, CANARY 26 = 8, CREAM 22, WHITE 29 = 11, RED 18 = 9', () => {
    // Henry H8 E5 N5 R9 Y7 = 34; Elder E5 L3 D4 E5 R9 = 26; Mary M4 A1 R9 Y7 = 21; Patterson P7 A1 T2 T2 E5 R9 S1 O6 N5 = 38
    // CANARY C3 A1 N5 A1 R9 Y7 = 26; CREAM C3 R9 E5 A1 M4 = 22 (a master); WHITE W5 H8 I9 T2 E5 = 29; RED R9 E5 D4 = 18
    const sums: [string, number, number][] = [
      ['Henry', 34, 7],
      ['Elder', 26, 8],
      ['Mary', 21, 3],
      ['Patterson', 38, 11],
      ['CANARY', 26, 8],
      ['CREAM', 22, 22],
      ['WHITE', 29, 11],
      ['RED', 18, 9],
    ];
    for (const [word, compound, number] of sums)
      expect(names(word, pyth).expression, word).toEqual({ number, compound });
  });
  it('Y is a consonant or a vowel by the option, never by its place [computed, not a published value]', () => {
    // Tony Ryan: T2 O6 N5 Y7 R9 Y7 A1 N5 = 42, 4 + 2 = 6 (Y does not change the expression)
    // Y a consonant: vowels O6 A1 = 7; the rest 42 - 7 = 35, 3 + 5 = 8
    // Y a vowel: vowels O6 Y7 Y7 A1 = 21, 2 + 1 = 3; the rest T2 N5 R9 N5 = 21, 3
    const c = names('Tony Ryan', pyth, THREE, 'consonant');
    const v = names('Tony Ryan', pyth, THREE, 'vowel');
    expect(c.expression).toEqual({ number: 6, compound: 42 });
    expect(v.expression).toEqual({ number: 6, compound: 42 });
    expect([c.soul_urge, c.personality]).toEqual([
      { number: 7, compound: 7 },
      { number: 8, compound: 35 },
    ]);
    expect([v.soul_urge, v.personality]).toEqual([
      { number: 3, compound: 21 },
      { number: 3, compound: 21 },
    ]);
  });
  it('a name with no vowel has no soul urge, not 0 [computed, not a published value]', () => {
    // Lynn: L3 Y7 N5 N5; Y a consonant: no vowel, so the soul urge is null; the expression is 20, 2 + 0 = 2
    // Y a vowel: vowels Y7 = 7; the rest L3 N5 N5 = 13, 1 + 3 = 4
    const c = names('Lynn', pyth, THREE, 'consonant');
    expect(c.soul_urge).toBeNull();
    expect(c.expression).toEqual({ number: 2, compound: 20 });
    expect(c.personality).toEqual({ number: 2, compound: 20 });
    const v = names('Lynn', pyth, THREE, 'vowel');
    expect([v.soul_urge, v.personality]).toEqual([
      { number: 7, compound: 7 },
      { number: 4, compound: 13 },
    ]);
    // a name of vowels only has no personality
    expect(names('Eau', pyth).personality).toBeNull();
    // a spelling with no letter has nothing at all
    expect(names('', pyth)).toEqual({
      expression: null,
      soul_urge: null,
      personality: null,
      lessons: null,
    });
  });
  it('accents fold before the sum: José Müller 40 gives 4, Zoë Niño 44 gives 8 [computed, not a published value]', () => {
    // JOSE MULLER: J1 O6 S1 E5 | M4 U3 L3 L3 E5 R9 = 13 + 27 = 40, 4 + 0 = 4
    // ZOE NINO: Z8 O6 E5 | N5 I9 N5 O6 = 19 + 25 = 44, 4 + 4 = 8 (44 is not a master)
    expect(names('José Müller', pyth).expression).toEqual({ number: 4, compound: 40 });
    expect(names('Zoë Niño', pyth).expression).toEqual({ number: 8, compound: 44 });
  });
  it('the Chaldean table has no 9, and its lessons use 1 to 8 [computed, not a published value]', () => {
    // Nora Vale (masters none): N5 O7 R2 A1 | V6 A1 L3 E5 = 15 + 15 = 30, 3 + 0 = 3
    // vowels O7 A1 A1 E5 = 14, 1 + 4 = 5; the rest N5 R2 V6 L3 = 16, 1 + 6 = 7
    // the values present: 5, 7, 2, 1, 6, 3 (and 5): the missing ones are 4 and 8
    expect(names('Nora Vale', chal, []).expression).toEqual({ number: 3, compound: 30 });
    expect(names('Nora Vale', chal, []).soul_urge).toEqual({ number: 5, compound: 14 });
    expect(names('Nora Vale', chal, []).personality).toEqual({ number: 7, compound: 16 });
    expect(names('Nora Vale', chal, []).lessons).toEqual([4, 8]);
    // under three a total of 11 stays 11, under none it is reduced: Ola O7 L3 A1 = 11, 1 + 1 = 2
    expect(names('Ola', chal, THREE).expression).toEqual({ number: 11, compound: 11 });
    expect(names('Ola', chal, []).expression).toEqual({ number: 2, compound: 11 });
    expect(Object.values(chal.values).includes(9)).toBe(false);
  });
});

describe('karmic debt (the scope of the rule: the compound itself, or any total on the way)', () => {
  const DEBTS = [13, 14, 16, 19];
  it('the life path of 1990-07-15 has the compound 14: a hit in both scopes [MIT test vector, not a published value]', () => {
    // 6 + 7 + 1 = 14
    expect(debtHit(14, DEBTS, 'compound')).toBe(14);
    expect(debtHit(14, DEBTS, 'any-step')).toBe(14);
  });
  it('Katja Falk has the compound 19: a hit in both scopes [MIT test vector, not a published value]', () => {
    // K2 A1 T2 J1 A1 = 7; F6 A1 L3 K2 = 12; 7 + 12 = 19; the chain 19, 10, 1 holds 19
    const n = names('Katja Falk', pyth);
    expect(n.expression?.compound).toBe(19);
    expect(debtHit(19, DEBTS, 'compound')).toBe(19);
    expect(debtHit(19, DEBTS, 'any-step')).toBe(19);
  });
  it('Henrik Bauer has the compound 58: no hit by the compound, a hit on 13 on the way [MIT test vector, not a published value: the scope question]', () => {
    // H8 E5 N5 R9 I9 K2 = 38; B2 A1 U3 E5 R9 = 20; 38 + 20 = 58; the chain 58, 13, 4
    const n = names('Henrik Bauer', pyth);
    expect(n.expression).toEqual({ number: 4, compound: 58 });
    expect(debtHit(58, DEBTS, 'compound')).toBeNull();
    expect(debtHit(58, DEBTS, 'any-step')).toBe(13);
  });
  it('the life path of 1988-11-03 with the set none has the compound 13: a hit in both scopes [computed, not a published value]', () => {
    expect(
      debtHit(lifePath(date(1988, 11, 3), [], 'reduce-parts').compound, DEBTS, 'compound'),
    ).toBe(13);
  });
  it('the birthday counts its day: the 13th, 14th, 16th and 19th hit; the 15th does not [computed, not a published value]', () => {
    for (const d of [13, 14, 16, 19])
      expect(
        debtHit(birthdayOf(date(2000, 5, d), THREE).compound, DEBTS, 'compound'),
        String(d),
      ).toBe(d);
    expect(debtHit(birthdayOf(date(2000, 5, 15), THREE).compound, DEBTS, 'compound')).toBeNull();
    // any-step also takes a total on the way: 49 gives 4 + 9 = 13, a debt number
    expect(debtHit(49, DEBTS, 'any-step')).toBe(13);
  });
});

describe('pinnacles, challenges and bridges (one lineage of sources; the pack says so)', () => {
  it('1993-01-29, three: pinnacles 3, 33, 9, 5 with the ages 0 to 29, 30 to 38, 39 to 47, 48 on [computed, not a published value]', () => {
    // m = 1; d = 29, 2 + 9 = 11; y = 1993, 22. P1 = 1 + 11 = 12, 1 + 2 = 3; P2 = 11 + 22 = 33, a master; P3 = 3 + 33 = 36, 3 + 6 = 9;
    // P4 = 1 + 22 = 23, 2 + 3 = 5. The life path is 7: L = 7, the first pinnacle ends at 36 - 7 = 29, the next two last nine years each.
    expect(pinnacles(date(1993, 1, 29), 7, THREE, RULES)).toEqual([
      { number: 3, compound: 12, first_age: 0, last_age: 29 },
      { number: 33, compound: 33, first_age: 30, last_age: 38 },
      { number: 9, compound: 36, first_age: 39, last_age: 47 },
      { number: 5, compound: 23, first_age: 48, last_age: null },
    ]);
  });
  it('the same date under two: P2 = 33 is not a master, 3 + 3 = 6, and P3 = 3 + 6 = 9 [computed, not a published value]', () => {
    expect(pinnacles(date(1993, 1, 29), 7, TWO, RULES).map((p) => p.number)).toEqual([3, 6, 9, 5]);
  });
  it('1990-07-15, three: pinnacles 4, 7, 11, 8 with the ages 0 to 31, 32 to 40, 41 to 49, 50 on [computed, not a published value]', () => {
    // m = 7; d = 15, 6; y = 1990, 1 + 9 + 9 + 0 = 19, 10, 1. P1 = 7 + 6 = 13, 4; P2 = 6 + 1 = 7; P3 = 4 + 7 = 11, a master; P4 = 7 + 1 = 8.
    // The life path is 14, 5: L = 5, the first pinnacle ends at 36 - 5 = 31.
    expect(pinnacles(date(1990, 7, 15), 5, THREE, RULES)).toEqual([
      { number: 4, compound: 13, first_age: 0, last_age: 31 },
      { number: 7, compound: 7, first_age: 32, last_age: 40 },
      { number: 11, compound: 11, first_age: 41, last_age: 49 },
      { number: 8, compound: 8, first_age: 50, last_age: null },
    ]);
  });
  it('a life path of 22 or 11 ends the first pinnacle at the age of its one digit: L = 4 or 2 [computed, not a published value]', () => {
    expect(pinnacles(date(1988, 11, 3), 22, THREE, RULES)[0]?.last_age).toBe(32);
    expect(pinnacles(date(1988, 11, 3), 11, THREE, RULES)[0]?.last_age).toBe(34);
    expect(pinnacles(date(1988, 11, 3), 33, THREE, RULES)[0]?.last_age).toBe(30);
  });
  it('challenges of 3 July 1962 are 4, 6, 2, 2 [computed, not a published value; the same figures as a web page worked example]', () => {
    // m = 7; d = 3; y = 1962, 1 + 9 + 6 + 2 = 18, 1 + 8 = 9. C1 = |7 - 3| = 4; C2 = |3 - 9| = 6; C3 = |4 - 6| = 2; C4 = |7 - 9| = 2
    expect(challenges(date(1962, 7, 3))).toEqual([4, 6, 2, 2]);
  });
  it('challenges of 1993-01-29 reduce a master to one digit: 1, 2, 1, 3 [computed, not a published value]', () => {
    // m = 1; d = 29, 11, 2 (a master is reduced here); y = 1993, 22, 4. C1 = |1 - 2| = 1; C2 = |2 - 4| = 2; C3 = |1 - 2| = 1; C4 = |1 - 4| = 3
    expect(challenges(date(1993, 1, 29))).toEqual([1, 2, 1, 3]);
  });
  it('a zero challenge stays 0: 2000-01-01 gives 0, 1, 1, 1 [computed, not a published value]', () => {
    // m = 1; d = 1; y = 2000, 2. C1 = |1 - 1| = 0; C2 = |1 - 2| = 1; C3 = |0 - 1| = 1; C4 = |1 - 2| = 1
    expect(challenges(date(2000, 1, 1))).toEqual([0, 1, 1, 1]);
  });
  it('bridges are the difference of two one-digit numbers: 1990-07-15 with Tobias Lindqvist gives 2 and 2 [the four numbers are MIT test vectors, not published values; the bridges are computed, not a published value]', () => {
    // life path 5, expression 3, soul urge 7, personality 5: |5 - 3| = 2; |7 - 5| = 2
    expect(bridge(5, 3)).toBe(2);
    expect(bridge(7, 5)).toBe(2);
    // a master is reduced to one digit first: |22 - 3| is |4 - 3|
    expect(bridge(22, 3)).toBe(1);
    expect(bridge(11, 11)).toBe(0);
  });
});

describe('personal year, month and day (computed on the page from the birth month and day and a date the person types)', () => {
  it('birth 5/15 on 2026-06-21 gives 3, 9, 3 [computed, not a published value]', () => {
    // month 5; day 1 + 5 = 6; year 2 + 0 + 2 + 6 = 10, 1; PY = 5 + 6 + 1 = 12, 1 + 2 = 3
    // PM = 3 + 6 (June) = 9; the day 21: 2 + 1 = 3; PD = 9 + 3 = 12, 1 + 2 = 3
    expect(numerologyCycles(5, 15, date(2026, 6, 21))).toEqual({ year: 3, month: 9, day: 3 });
  });
  it('birth 11/3 in 2026 gives a personal year of 6 [MIT test vector, not a published value]', () => {
    // month 1 + 1 = 2; day 3; year 2 + 0 + 2 + 6 = 10, 1; 2 + 3 + 1 = 6
    expect(numerologyCycles(11, 3, date(2026, 1, 1)).year).toBe(6);
  });
  it('birth 9/1 in 2026 gives 2 reduced to one digit, and 11 when the school keeps 11 and 22 [computed, not a published value]', () => {
    // month 9; day 1; year 1; 9 + 1 + 1 = 11; to one digit 1 + 1 = 2
    expect(numerologyCycles(9, 1, date(2026, 3, 4)).year).toBe(2);
    expect(numerologyCycles(9, 1, date(2026, 3, 4), TWO).year).toBe(11);
  });
  it('the typed date is parsed as a real date of the calendar, and nothing else (there is no default)', () => {
    expect(parseCycleDate('2026-06-21')).toEqual(date(2026, 6, 21));
    expect(parseCycleDate(' 2024-02-29 ')).toEqual(date(2024, 2, 29));
    for (const bad of [
      '',
      '2026-02-29',
      '2026-13-01',
      '2026-6-21',
      '21/06/2026',
      '0000-01-01',
      'today',
      '2026-04-31',
    ])
      expect(parseCycleDate(bad), bad).toBeNull();
    expect(parseCycleDate('1900-02-29')).toBeNull();
    expect(parseCycleDate('2000-02-29')).toEqual(date(2000, 2, 29));
  });
});
