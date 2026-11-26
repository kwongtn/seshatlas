// The arithmetic of gematria (SPEC §12.16, MM.3c). Labels in the test names: `published` is a total printed in the 1906 Jewish
// Encyclopedia or quoted in an article or a source sheet (the standard cipher only); `computed, not a published value` is every other
// vector. The values of the other ciphers are computed on two paths: the code with the pack's tables, and the table worked by hand
// below (the letters in the order of the alphabet, the value of each by arithmetic, the Atbash partner by position).
import { beforeAll, describe, expect, it } from 'vitest';
import { type GematriaChartData, parseGematriaData } from './chart-data-gematria.js';
import { cipherValue, readHebrew, stripPoints } from './gematria-kernel.js';
import { gematriaFiles } from './gematria-test-util.js';

let d: GematriaChartData;
beforeAll(() => {
  const r = parseGematriaData(gematriaFiles()).data;
  if (!r) throw new Error('the embedded pack does not parse');
  d = r;
});
const alphabet = () => (d.letters.default as NonNullable<(typeof d.letters)['default']>).letters;
const value = (cipher: string, text: string) =>
  cipherValue(
    d.ciphers[cipher] as NonNullable<(typeof d.ciphers)[string]>,
    readHebrew(text, alphabet()),
    d.ciphers,
  );
const all = (text: string) =>
  ['standard', 'with-finals', 'ordinal', 'small', 'atbash'].map((c) => value(c, text));

// ---- the table worked by hand ----
// The alphabet in order, and the standard value of the letter at index i: 1 to 9 for the first nine, 10 to 90 for the next nine, 100 to 400.
const ABC = 'אבגדהוזחטיכלמנסעפצקרשת';
const standard = (i: number) => (i < 9 ? i + 1 : i < 18 ? (i - 8) * 10 : (i - 17) * 100);
// The small value removes the zeros of the standard value (10 is 1, 90 is 9, 100 is 1, 400 is 4).
const small = (i: number) => Number(String(standard(i)).replace(/0+$/, ''));
// A final form: the base letter's index, and the value of the form in the cipher with finals.
const FINALS: Record<string, [number, number]> = {
  ך: [10, 500],
  ם: [12, 600],
  ן: [13, 700],
  ף: [16, 800],
  ץ: [17, 900],
};
function byHand(text: string) {
  let std = 0;
  let fin = 0;
  let ord = 0;
  let sml = 0;
  let atb = 0;
  for (const c of text) {
    const f = FINALS[c];
    const i = f ? f[0] : ABC.indexOf(c);
    if (i < 0) continue;
    std += standard(i);
    fin += f ? f[1] : standard(i);
    ord += i + 1;
    sml += small(i);
    atb += standard(21 - i); // Atbash: the partner of the letter at index i is the one at index 21 - i (aleph with tav, bet with shin, ...)
  }
  return [std, fin, ord, sml, atb];
}

describe('the points and the marks of a spelling', () => {
  it('a pointed שָׁלוֹם is read as שלום and gives 376 [computed, not a published value]', () => {
    // shin + shin dot + qamats, lamed, vav + holam, final mem: the marks U+05C1, U+05B8 and U+05B9 have no value
    const pointed = 'שָׁלוֹם';
    expect(stripPoints(pointed)).toBe('שלום');
    expect(value('standard', pointed)).toBe(376);
    expect(all(pointed)).toEqual(all('שלום'));
  });
  it('the presentation form U+FB2A becomes the letter and its dot, and then the letter alone', () => {
    // U+FB2A is shin with a shin dot: NFC gives U+05E9 U+05C1, and the dot is removed
    expect(stripPoints('שׁלום')).toBe('שלום');
    expect(value('standard', 'שׁלום')).toBe(376);
  });
  it('cantillation marks and the direction marks U+200E and U+200F are removed; a presentation letter or ligature that is not a letter has no value', () => {
    expect(stripPoints('‏שלום‎֑')).toBe('שלום');
    expect(readHebrew('ﬠﭏ', alphabet())).toEqual([]);
  });
  it('a space, a digit, a punctuation mark, a maqaf or a Latin letter has no value and is ignored', () => {
    expect(value('standard', 'שלום עליכם')).toBe(
      value('standard', 'שלום') + value('standard', 'עליכם'),
    );
    expect(value('standard', ' שלום 123, abc. ־')).toBe(376);
    expect(readHebrew('shalom 18', alphabet())).toEqual([]);
  });
});

describe('the five ciphers of a spelling (standard, with final letters, ordinal, small, Atbash)', () => {
  // [spelling, [standard, with finals, ordinal, small, Atbash], published total or null]
  const words: [string, number[], number | null][] = [
    ['שלום', [376, 936, 52, 16, 112], null],
    ['תורה', [611, 611, 53, 17, 174], 611],
    ['חי', [18, 18, 18, 9, 100], 18],
    ['יהוה', [26, 26, 26, 17, 300], 26],
    ['אדם', [45, 605, 18, 9, 510], 45],
    ['אמן', [91, 741, 28, 10, 419], 91],
    ['משה', [345, 345, 39, 12, 102], null],
    ['חסד', [72, 72, 27, 18, 168], 72],
    ['גבורה', [216, 216, 36, 18, 673], 216],
    ['דוד', [14, 14, 14, 14, 280], 14],
    ['אליעזר', [318, 318, 66, 21, 540], 318],
    ['אב', [3, 3, 3, 3, 700], 3],
    ['עמלק', [240, 240, 60, 15, 41], 240],
    ['ספק', [240, 240, 51, 15, 18], 240],
    ['יהיה', [30, 30, 30, 12, 260], 30],
    ['בהמה', [52, 52, 25, 16, 490], 52],
    ['אלה', [36, 36, 18, 9, 510], 36],
    ['בבל', [34, 34, 16, 7, 620], null],
  ];
  it('every spelling, in every cipher, on the two paths: the pack and the table worked by hand', () => {
    for (const [w, want] of words) {
      expect(all(w), w).toEqual(want);
      expect(byHand(w), w).toEqual(want);
    }
  });
  it('the standard totals that are published are those of the table: Eliezer 318 [published: 1906 Jewish Encyclopedia, Genesis 14:14]', () => {
    // alef 1 + lamed 30 + yod 10 + ayin 70 + zayin 7 + resh 200 = 318
    expect(value('standard', 'אליעזר')).toBe(318);
  });
  it('Torah 611, chai 18, the Name 26, Adam 45, hesed 72, David 14 and amen 91 [published: an article or a source sheet that quotes the tradition]', () => {
    // Torah: tav 400 + vav 6 + resh 200 + he 5 = 611; chai: het 8 + yod 10 = 18; the Name: yod 10 + he 5 + vav 6 + he 5 = 26
    // Adam: alef 1 + dalet 4 + final mem 40 = 45; hesed: het 8 + samekh 60 + dalet 4 = 72; David: dalet 4 + vav 6 + dalet 4 = 14
    // amen: alef 1 + mem 40 + final nun 50 = 91
    for (const [w, n] of [
      ['תורה', 611],
      ['חי', 18],
      ['יהוה', 26],
      ['אדם', 45],
      ['חסד', 72],
      ['דוד', 14],
      ['אמן', 91],
    ] as const)
      expect(value('standard', w), w).toBe(n);
  });
  it('shalom with the final mem is 376 in the standard cipher and 936 in the one with final letters [computed, not a published value]', () => {
    // standard: shin 300 + lamed 30 + vav 6 + mem 40 = 376; with finals the mem is the final mem, 600: 300 + 30 + 6 + 600 = 936
    // ordinal: 21 + 12 + 6 + 13 = 52; small: 3 + 3 + 6 + 4 = 16; Atbash: shin-bet 2, lamed-kaf 20, vav-pe 80, mem-yod 10 = 112
    expect(all('שלום')).toEqual([376, 936, 52, 16, 112]);
  });
  it('the small value is per letter: hesed is 8 + 6 + 4 = 18, not the reduced 9 of its total 72 [computed, not a published value]', () => {
    expect(value('small', 'חסד')).toBe(18);
    expect(value('small', 'משה')).toBe(12); // Moshe 3 + 4 + 5, as a source sheet gives
  });
  it('a final form counts as typed, never by its place: a final mem in the middle is 40 and 600, a plain mem at the end is 40 in both', () => {
    // מם: mem 40 + final mem 40 = 80 standard; 40 + 600 = 640 with finals
    expect([value('standard', 'מם'), value('with-finals', 'מם')]).toEqual([80, 640]);
    // םמ: the final first: 40 + 40 = 80 standard; 600 + 40 = 640
    expect([value('standard', 'םמ'), value('with-finals', 'םמ')]).toEqual([80, 640]);
    // שלומ: a plain mem at the end of the word is 40 in both ciphers (376), the final form is 600
    expect([value('standard', 'שלומ'), value('with-finals', 'שלומ')]).toEqual([376, 376]);
    // the ordinal and the small value of a final form are those of its base letter
    expect([value('ordinal', 'ם'), value('small', 'ם')]).toEqual([13, 4]);
  });
  it('all five final forms in the cipher with final letters: 500, 600, 700, 800 and 900 [computed, not a published value]', () => {
    expect([...'ךםןףץ'].map((c) => value('with-finals', c))).toEqual([500, 600, 700, 800, 900]);
    expect([...'ךםןףץ'].map((c) => value('standard', c))).toEqual([20, 40, 50, 80, 90]);
    expect([...'ךםןףץ'].map((c) => value('ordinal', c))).toEqual([11, 13, 14, 17, 18]);
  });
  it('the 22 letters add to 1,495 in the standard cipher, 253 in the ordinal and 100 in the small value [computed, not a published value]', () => {
    // 1 to 9 is 45, 10 to 90 is 450, 100 to 400 is 1,000: 1,495. Ordinal 1 + ... + 22 = 253. Small: 45 + 45 + (1 + 2 + 3 + 4) = 100.
    expect([value('standard', ABC), value('ordinal', ABC), value('small', ABC)]).toEqual([
      1495, 253, 100,
    ]);
    expect(value('with-finals', ABC)).toBe(1495);
  });
  it('every value of the table is the one worked by hand, letter by letter', () => {
    for (const [i, c] of [...ABC].entries())
      expect(
        [value('standard', c), value('ordinal', c), value('small', c), value('atbash', c)],
        c,
      ).toEqual([standard(i), i + 1, small(i), standard(21 - i)]);
  });
});

describe('Atbash, both ways', () => {
  const pairs = () => (d.ciphers.atbash as { pairs: Record<string, string> }).pairs;
  it('pairs the letter at index i with the letter at index 21 - i: aleph and tav, bet and shin, ..., kaf and lamed', () => {
    const ids = alphabet().map((l) => l.id);
    expect(ids).toHaveLength(22);
    for (const [i, id] of ids.entries()) expect(pairs()[id], id).toBe(ids[21 - i]);
    expect(pairs().aleph).toBe('tav');
    expect(pairs().tav).toBe('aleph');
    expect(pairs().kaf).toBe('lamed');
    expect(pairs().lamed).toBe('kaf');
  });
  it('is its own inverse and has no fixed letter', () => {
    for (const [a, b] of Object.entries(pairs())) {
      expect(b).not.toBe(a);
      expect(pairs()[b]).toBe(a);
    }
  });
  it('reads a spelling and its replacement the same way round: אב is תש and תש is אב [computed, not a published value]', () => {
    // אב: aleph to tav 400, bet to shin 300 = 700; תש: tav to aleph 1, shin to bet 2 = 3
    expect([value('atbash', 'אב'), value('atbash', 'תש')]).toEqual([700, 3]);
    // the value of the replacement is the standard value of the spelling that replaces it, never stored: the sum of both is 703
    expect(value('atbash', 'אב') + value('atbash', 'תש')).toBe(703);
  });
  it('a final form is replaced by the partner of its base letter, so a final mem and a mem are the same', () => {
    expect(value('atbash', 'שלום')).toBe(value('atbash', 'שלומ'));
    // the partner of mem is yod, 10, and the replaced letter is never a final form: even a final nun gives tet, 9
    expect([value('atbash', 'ם'), value('atbash', 'ן')]).toEqual([10, 9]);
  });
  it('is a substitution that is read with the cipher named by `then` (the pack key): a cipher that is not of values is refused', () => {
    const atbash = d.ciphers.atbash as NonNullable<(typeof d.ciphers)[string]>;
    const circle = {
      ...d.ciphers,
      atbash: { ...atbash, read_with: 'atbash' },
    } as GematriaChartData['ciphers'];
    expect(() => cipherValue(circle.atbash as never, readHebrew('א', alphabet()), circle)).toThrow(
      RangeError,
    );
  });
});
