import { describe, expect, it } from 'vitest';
import {
  foldForSearch as fold,
  foldTokens,
  foldWithOffsets,
  likePattern,
  MAX_SEARCH_TOKENS,
  matchRanges,
  searchDocument,
  searchScore,
} from './fold.js';

const ALL_CODE_POINTS = Array.from({ length: 0x110000 }, (_, cp) => cp);
const hex = (cp: number) => cp.toString(16).toUpperCase().padStart(4, '0');

describe('foldForSearch', () => {
  it.each([
    // case and accents
    ['Café', 'cafe'],
    ['cafe\u0301', 'cafe'],
    ['NAÏVE résumé', 'naive resume'],
    ['Ñandú', 'nandu'],
    ['Việt Nam', 'viet nam'],
    // German: ß and ẞ fold to ss (full case folding)
    ['Straße', 'strasse'],
    ['STRASSE', 'strasse'],
    ['ẞ', 'ss'],
    // Turkish: I, i, İ and ı are all i (no locale)
    ['İstanbul', 'istanbul'],
    ['ILIK ılık', 'ilik ilik'],
    // Greek: accents dropped, final sigma is sigma
    ['ΟΔΟΣ', 'οδοσ'],
    ['οδός', 'οδοσ'],
    ['ΕΛΛΆΔΑ', 'ελλαδα'],
    ['ᾳ', 'α'],
    // Cyrillic: the breve and diaeresis are accents too
    ['ЁЛКА', 'елка'],
    ['Йод', 'иод'],
    ['ᲀ', 'в'],
    // letters NFKD keeps whole
    ['Søren ŁÓDŹ Đakovo Ħal Ŧ', 'soren lodz dakovo hal t'],
    ['Œuvre Ærø', 'oeuvre aero'],
    // compatibility forms
    ['ＡＢＣ１２３', 'abc123'],
    ['ﬁsh ﬂour', 'fish flour'],
    ['Ⅻ ℡ ㎒ x² ⑴', 'xii tel mhz x2 (1)'],
    ['ｶﾞｲﾄﾞ ﾊﾟｰﾃｨｰ', 'ガイド パーティー'],
    ['㍿', '株式会社'],
    // what stays as it is
    ['塔羅牌 塔罗牌', '塔羅牌 塔罗牌'],
    ['한국어', '한국어'],
    ['ガイド', 'ガイド'],
    ['हिंदी ภาษาไทย', 'हिंदी ภาษาไทย'],
    ['col:question 100%_done back\\slash', 'col:question 100%_done back\\slash'],
    ['a  b\n\tc', 'a  b\n\tc'],
    // Hebrew points and Arabic harakat are dropped
    ['שָׁלוֹם', 'שלום'],
    ['العَرَبِيَّة', 'العربية'],
    // invisible characters, controls, NUL and lone surrogates
    ['light\u200Bhouse soft\u00ADhyphen \uFEFFbom', 'lighthouse softhyphen bom'],
    ['a\u0000b\u0007c', 'abc'],
    ['\uD800x', '\uFFFDx'],
    // emoji keep their pictures; joiners and variation selectors go
    ['👨\u200D👩\u200D👧', '👨👩👧'],
    ['❤\uFE0F 👍🏽', '❤ 👍🏽'],
    // typographic apostrophes and dashes
    ['O’Brien Jean‑Luc 3−2 a–b', "o'brien jean-luc 3-2 a-b"],
  ])('%j folds to %j', (input, out) => {
    expect(fold(input)).toBe(out);
  });

  it('is idempotent, lower case, and free of NUL, controls and lone surrogates, for every code point', () => {
    const bad: string[] = [];
    for (const cp of ALL_CODE_POINTS) {
      const f = fold(String.fromCodePoint(cp));
      if (fold(f) !== f || f !== f.toLowerCase() || /\p{Cs}|(?!\p{White_Space})\p{Cc}/u.test(f))
        bad.push(hex(cp));
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('ignores case for every code point, except the Greek iota subscript', () => {
    // Upper-casing ᾳ spells the subscript as a capital iota (ΑΙ); folding drops it as an accent (α).
    const odd: number[] = [];
    for (const cp of ALL_CODE_POINTS) {
      if (cp >= 0xd800 && cp <= 0xdfff) continue;
      const c = String.fromCodePoint(cp);
      const [u, l] = [c.toUpperCase(), c.toLowerCase()];
      if (u === c && l === c) continue;
      if (fold(u) !== fold(c) || fold(l) !== fold(c)) odd.push(cp);
    }
    const iotaSubscript = (cp: number) =>
      String.fromCodePoint(cp).normalize('NFD').includes('\u0345');
    expect(odd.length).toBeGreaterThan(0);
    expect(odd.filter((cp) => !iotaSubscript(cp)).map(hex)).toEqual([]);
  }, 60_000);

  it('keeps every part of a concatenation, unless the second part starts with a joining mark', () => {
    const parts = [
      'a',
      'É',
      'ß',
      'ΟΣ',
      'ｶ',
      'ﾞ',
      'カ',
      '\u3099',
      'ᄒ',
      'ᅡ',
      '가',
      '\u0301',
      '塔',
      '\u200B',
      'x²',
    ];
    const exceptions: string[] = [];
    for (const a of parts)
      for (const b of parts) {
        const whole = fold(a + b);
        if (whole !== fold(a) + fold(b)) exceptions.push(a + b);
      }
    // A mark, a voicing mark or a Hangul vowel composes with the character before it (documented in ADR-0140).
    expect(exceptions).toEqual(['ｶﾞ', 'ｶ\u3099', 'カﾞ', 'カ\u3099', '\u1112\u1161']);
  });
});

describe('searchDocument', () => {
  it('folds each field onto its own line', () => {
    expect(searchDocument(['Café', '', 'ＴＡＲＯＴ'])).toBe('cafe\n\ntarot');
  });
});

describe('foldTokens', () => {
  it('splits on whitespace, folds, and drops what folds to nothing', () => {
    expect(foldTokens('  Café   ＴＡＲＯＴ\u3000塔罗 ')).toEqual(['cafe', 'tarot', '塔罗']);
    expect(foldTokens('abc\u0000d \u200B \u0301')).toEqual(['abcd']);
    expect(foldTokens('   ')).toEqual([]);
  });

  it('splits again where folding makes a space (a spacing accent)', () => {
    expect(fold('a¨b')).toBe('a b');
    expect(foldTokens('a¨b')).toEqual(['a', 'b']);
  });

  it('keeps the first 16 tokens before removing duplicates, as FTS5 search did', () => {
    const many = Array.from({ length: 20 }, (_, i) => `t${i}`).join(' ');
    expect(foldTokens(many)).toHaveLength(MAX_SEARCH_TOKENS);
    expect(foldTokens(`${'x '.repeat(16)}y`)).toEqual(['x']);
    expect(foldTokens('Tarot TAROT tarot')).toEqual(['tarot']);
  });
});

describe('likePattern', () => {
  it('escapes the LIKE wildcards and the escape character only', () => {
    expect(likePattern('100%_done')).toBe('100\\%\\_done');
    expect(likePattern('back\\slash')).toBe('back\\\\slash');
    expect(likePattern('it\'s "*" [x]')).toBe('it\'s "*" [x]');
    expect(likePattern('塔罗')).toBe('塔罗');
  });
});

describe('searchScore', () => {
  it('counts occurrences over the square root of the length', () => {
    expect(searchScore('tarot', ['tarot'])).toBeCloseTo(1 / Math.sqrt(5));
    expect(searchScore('aaaa', ['aa'])).toBeCloseTo(2 / 2);
    expect(searchScore('', ['x'])).toBe(0);
    const short = searchScore('the moon', ['moon']);
    const long = searchScore(`the moon${' and more'.repeat(40)}`, ['moon']);
    const twice = searchScore('the moon, the moon', ['moon']);
    expect(short).toBeGreaterThan(long);
    expect(twice).toBeGreaterThan(searchScore('the moon, the sun', ['moon']));
  });
});

// Code points whose fold can depend on a neighbour: decomposable, marks, jamo, ignorable, controls.
const TRICKY = ALL_CODE_POINTS.filter((cp) => {
  if (cp >= 0xd800 && cp <= 0xdfff) return false;
  const c = String.fromCodePoint(cp);
  return (
    c.normalize('NFKD') !== c || /[\p{M}\p{Cc}\p{Default_Ignorable_Code_Point}ᄀ-ᇿꥠ-꥿ힰ-퟿]/u.test(c)
  );
});

describe('foldWithOffsets', () => {
  it('folds exactly as foldForSearch, around every code point that can join a neighbour', () => {
    const before = ['', 'a', 'カ', 'ｶ', 'ᄀ', '가', '\u0B47', 'e\u0301', 'Σ', '\u200B'];
    const bad: string[] = [];
    for (const cp of TRICKY)
      for (const b of before) {
        const t = `${b}${String.fromCodePoint(cp)}x`;
        if (foldWithOffsets(t).text !== fold(t)) bad.push(`${b}+${hex(cp)}`);
      }
    expect(TRICKY.length).toBeGreaterThan(5000);
    expect(bad).toEqual([]);
  }, 60_000);

  it('folds exactly as foldForSearch for every string of three tricky characters', () => {
    const alphabet = [
      ...'aΣςßｶﾞﾟカハ가각\u0301\u0308\u0345\u3099\u200B\u200D\uFE0F\u0000ﬁİı①²\u0B47\u0B3E',
    ];
    for (const x of alphabet)
      for (const y of alphabet)
        for (const z of alphabet) {
          const t = x + y + z;
          expect(foldWithOffsets(t).text, JSON.stringify(t)).toBe(fold(t));
        }
  }, 60_000);

  it('maps every folded unit back to the run it came from', () => {
    const t = 'Straße ｶﾞｲﾄﾞ cafe\u0301 ﬁ 👍🏽 한';
    const f = foldWithOffsets(t);
    expect(f.text).toBe('strasse ガイド cafe fi 👍🏽 한');
    expect(f.from).toHaveLength(f.text.length);
    expect(f.to).toHaveLength(f.text.length);
    for (let i = 0; i < f.text.length; i++) {
      expect(f.from[i]).toBeLessThan(f.to[i] ?? 0);
      if (i) expect(f.from[i]).toBeGreaterThanOrEqual(f.from[i - 1] ?? 0);
    }
    const ss = f.text.indexOf('ss'); // both units come from ß
    expect([f.from[ss], f.to[ss], f.from[ss + 1], f.to[ss + 1]]).toEqual([4, 5, 4, 5]);
    const ga = f.text.indexOf('ガ');
    expect(t.slice(f.from[ga], f.to[ga])).toBe('ｶﾞ');
    const e = f.text.indexOf('cafe') + 3;
    expect(t.slice(f.from[e], f.to[e])).toBe('e\u0301');
  });
});

describe('matchRanges', () => {
  it('marks the original text a folded token matched', () => {
    const marked = (text: string, q: string) =>
      matchRanges(text, foldTokens(q)).map(([a, b]) => text.slice(a, b));
    expect(marked('Un Café, deux CAFÉS', 'cafe')).toEqual(['Café', 'CAFÉ']);
    expect(marked('Straße', 'ss')).toEqual(['ß']);
    expect(marked('Straße', 'strasse')).toEqual(['Straße']);
    expect(marked('ｶﾞｲﾄﾞを読む', 'ガイド')).toEqual(['ｶﾞｲﾄﾞ']);
    expect(marked('我想问塔罗关于新工作', '塔罗 工作')).toEqual(['塔罗', '工作']);
    expect(marked('aaa', 'aa a')).toEqual(['aaa']);
    expect(marked('nothing here', 'xyz')).toEqual([]);
  });
});
