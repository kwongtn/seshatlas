// Normalisation and tokens for the horizon grammar. Chinese words become the same canonical tokens
// as their English counterparts so one parser reads both; Traditional characters fold to Simplified.

export type Tok =
  | { k: 'n'; v: number; digits: number } // digits is 0 for Chinese numerals
  | { k: 'r'; lo: number; hi: number } // adjacent Chinese numerals: 两三 = 2..3
  | { k: 'w'; w: string };

export const MAX_PHRASE = 100;

const FOLD = new Map(
  Object.entries({
    這: '这',
    個: '个',
    週: '周',
    禮: '礼',
    內: '内',
    後: '后',
    兩: '两',
    約: '约',
    幾: '几',
  }),
);
const TRAILING = new Set(['.', ',', ';', '!', '?', '。']);
const SPACE = /\s/;

/** NFKC, lower case, Simplified, trailing punctuation removed; undefined when empty or too long. */
export function normalise(phrase: string): string | undefined {
  const t = phrase.trim();
  if (!t || t.length > MAX_PHRASE) return undefined;
  let s = '';
  for (const ch of t.normalize('NFKC').toLowerCase()) s += FOLD.get(ch) ?? ch;
  let end = s.length;
  while (end > 0 && (TRAILING.has(s.charAt(end - 1)) || SPACE.test(s.charAt(end - 1)))) end--;
  return end > 0 ? s.slice(0, end) : undefined;
}

const ZH_DIGITS = new Map(
  Object.entries({ 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }),
);

/** Symbols and Chinese words, mapped to the canonical token the parser reads. */
const WORDS = new Map(
  Object.entries({
    '-': '-',
    '–': '-',
    '—': '-',
    '~': '~',
    个: 'zh-cl',
    天: 'day',
    日: 'zh-day',
    周: 'week',
    星期: 'week',
    礼拜: 'week',
    月: 'zh-month',
    季度: 'quarter',
    年: 'year',
    内: 'zh-in',
    之内: 'zh-in',
    以内: 'zh-in',
    后: 'zh-after',
    以后: 'zh-after',
    之后: 'zh-after',
    左右: 'zh-about',
    约: 'about',
    大约: 'about',
    大概: 'about',
    差不多: 'about',
    到: 'to',
    至: 'to',
    几: 'few',
    半: 'zh-half',
    在: 'zh-at',
  }),
);

const isDigit = (ch: string) => ch >= '0' && ch <= '9';
const isLetter = (ch: string) => ch >= 'a' && ch <= 'z';

/** 一..九十九 as a number; two adjacent digits (一两, 两三, 三四) as a range; anything else undefined. */
function zhNumeral(run: string): Tok | undefined {
  const [a = 0, b = 0, c = 0] = [...run].map((ch) => ZH_DIGITS.get(ch) ?? 0);
  const n = (v: number): Tok => ({ k: 'n', v, digits: 0 });
  if (run.length === 1) return n(a);
  // 两 is only ever a bare 2 or part of an adjacent pair, never inside 二十一.
  if (!run.includes('两')) {
    if (run.length === 2 && a === 10 && b < 10) return n(10 + b);
    if (run.length === 2 && b === 10 && a >= 2 && a < 10) return n(a * 10);
    if (run.length === 3 && b === 10 && a >= 2 && a < 10 && c < 10) return n(a * 10 + c);
  }
  if (run.length === 2 && a < 10 && b === a + 1) return { k: 'r', lo: a, hi: b };
  return undefined;
}

/** Linear scan; undefined on any character outside the grammar's alphabet. */
export function tokenize(s: string): Tok[] | undefined {
  const toks: Tok[] = [];
  for (let i = 0; i < s.length; ) {
    const ch = s.charAt(i);
    let j = i + 1;
    if (SPACE.test(ch)) {
      i = j;
      continue;
    }
    if (isDigit(ch)) {
      while (isDigit(s.charAt(j))) j++;
      if (j - i > 4) return undefined;
      toks.push({ k: 'n', v: Number(s.slice(i, j)), digits: j - i });
    } else if (isLetter(ch)) {
      while (isLetter(s.charAt(j))) j++;
      toks.push({ k: 'w', w: s.slice(i, j) });
    } else if (ZH_DIGITS.has(ch)) {
      while (ZH_DIGITS.has(s.charAt(j))) j++;
      const t = zhNumeral(s.slice(i, j));
      if (!t) return undefined;
      toks.push(t);
    } else {
      const word = [3, 2, 1].map((len) => s.slice(i, i + len)).find((w) => WORDS.has(w));
      const w = word && WORDS.get(word);
      if (!word || !w) return undefined;
      j = i + word.length;
      toks.push({ k: 'w', w });
    }
    i = j;
  }
  return toks;
}
