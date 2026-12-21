// Typed entry of an I Ching cast (SPEC §7.7). Pure. The person types what they already have into one field, in one of three
// shapes, and this turns it into the six line values a cast stores, bottom line first. The shape is told from the structure
// of what is typed (`castFromTyped`). It only reads (P1): a trigram number is 1 to 8 as typed and is never reduced with a
// remainder, nothing is filled in, and what cannot be read is reported with the shape it looked like, never guessed.
import { TRIGRAM_BITS } from './iching-data.js';
import { type HexagramOrder, hexagramBits } from './iching-order.js';

export type CastLine = 6 | 7 | 8 | 9;
/**
 * What the numbers 6 to 9 mean to the person who types them. `usual`: 6 and 9 are the lines that change. `reversed`: 7 and 8 are.
 * `none`: no line changes, and each number is only yin (6, 8) or yang (7, 9). A saved cast always holds the usual values, so the
 * number a person gives is translated once, when it is entered (`storedLine`).
 */
export const CHANGING_LINES = ['usual', 'reversed', 'none'] as const;
export type ChangingLines = (typeof CHANGING_LINES)[number];
export const ENTRY_FROM = ['bottom', 'top'] as const;
/** The line a person starts with when they give six lines in a row. */
export type EntryFrom = (typeof ENTRY_FROM)[number];
/** How a person reads and numbers what they type; each key left out is the usual way. */
export interface TypedOptions {
  /** The numbering of a typed hexagram. */
  order?: HexagramOrder | undefined;
  /** The meaning of 6 to 9 in six typed values. */
  changing?: ChangingLines | undefined;
  /** The first of six typed values is this line. */
  from?: EntryFrom | undefined;
}
/** The field of the typed entry that could not be read. `none`: it carries a changing line, which the person's setting says never happens. */
export type TypedField = 'values' | 'upper' | 'lower' | 'moving' | 'hexagram' | 'changing' | 'none';
export type TypedCast = { ok: true; lines: CastLine[] } | { ok: false; field: TypedField };
/** The shape the single field was read as. */
export type TypedKind = 'values' | 'trigrams' | 'hexagram';
/**
 * What `castFromTyped` made of the text. `parts` says what was read, for the person to check: the six values; upper trigram,
 * lower trigram and moving line (numbers 1 to 8, 1 to 8, 1 to 6); or the hexagram number and its changing lines.
 * `kind` is null when no shape fits (`field` is then `shape`).
 */
export type TypedRead =
  | { ok: true; kind: TypedKind; lines: CastLine[]; parts: number[] }
  | { ok: false; kind: TypedKind | null; field: TypedField | 'shape' };

/**
 * What may be typed for each trigram, in the order of `TRIGRAM_BITS`, which is the number order of the Early Heaven
 * (先天) numbers: 乾一 兑二 离三 震四 巽五 坎六 艮七 坤八. The number is the position here, never read from a pack, so
 * a pack that lists its trigrams in another order cannot change what a typed 3 means.
 */
const TRIGRAM_WORDS = [
  ['乾', 'qian', '☰'],
  ['兑', '兌', 'dui', '☱'],
  ['离', '離', 'li', '☲'],
  ['震', 'zhen', '☳'],
  ['巽', 'xun', '☴'],
  ['坎', 'kan', '☵'],
  ['艮', 'gen', '☶'],
  ['坤', 'kun', '☷'],
] as const;

const NUMERALS = '零一二三四五六七八九';
/** Full-width digits and commas become plain ones, and 一 to 九 become 1 to 9 (六七八九 is a natural way to type a cast). */
const plain = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[一二三四五六七八九]/gu, (c) => String(NUMERALS.indexOf(c)));
/** Words split at spaces and commas; a run of digits is split into single digits (`789867` is six values). */
const digits = (s: string) =>
  plain(s)
    .split(/[\s,;、]+/u)
    .filter(Boolean)
    .flatMap((w) => (/^\d+$/u.test(w) ? [...w] : [w]));
/** NaN for anything that is not plain digits (`Number('0x7')` is 7). */
const int = (w: string) => (/^\d+$/u.test(w) ? Number(w) : Number.NaN);
const within = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
const bad = (field: TypedField): TypedCast => ({ ok: false, field });

function trigramIndex(text: string): number | null {
  const w = plain(text).trim();
  if (/^[1-8]$/u.test(w)) return Number(w) - 1;
  const i = TRIGRAM_WORDS.findIndex((words) => (words as readonly string[]).includes(w));
  return i < 0 ? null : i;
}

/** Yang/yin bits bottom to top, with the 1-based changing lines, as the cast values 6 to 9. */
const toValues = (bits: string, changing: readonly number[]): CastLine[] =>
  [...bits].map((b, i) => {
    const moves = changing.includes(i + 1);
    return b === '1' ? (moves ? 9 : 7) : moves ? 6 : 8;
  });

const REVERSED: Record<number, CastLine> = { 6: 8, 7: 9, 8: 6, 9: 7 };
/** The value a cast stores (6 to 9) for the number a person gives a line, 6 to 9, by what those numbers mean to them; null for any other number. */
export function storedLine(n: number, changing: ChangingLines = 'usual'): CastLine | null {
  if (!within(n, 6, 9)) return null;
  if (changing === 'reversed') return REVERSED[n] ?? null;
  return changing === 'none' ? (n % 2 ? 7 : 8) : (n as CastLine);
}

/**
 * Six values from 6, 7, 8 and 9: `789867`, `7 8 9 8 6 7` or `七八九八六七`, the bottom line first unless `from` is `top`, and
 * each number as the person means it (`changing`).
 */
export function castFromValues(
  text: string,
  { changing, from }: Pick<TypedOptions, 'changing' | 'from'> = {},
): TypedCast {
  const v = digits(text).map(int);
  if (v.length !== 6 || !v.every((n) => within(n, 6, 9))) return bad('values');
  const lines = v.map((n) => storedLine(n, changing) as CastLine);
  return { ok: true, lines: from === 'top' ? lines.reverse() : lines };
}

/**
 * The upper and the lower trigram, each as a number 1 to 8 (乾一 兑二 离三 震四 巽五 坎六 艮七 坤八), a name (乾,
 * 兑 or 兌, qian ...) or a symbol (☰), and the moving line counted from the bottom, 1 to 6. A moving line left empty
 * means that no line changes. With one moving line this is the way a Meihua (梅花易数) cast is written down.
 */
export function castFromTrigrams(upper: string, lower: string, moving: string): TypedCast {
  const u = trigramIndex(upper);
  if (u === null) return bad('upper');
  const l = trigramIndex(lower);
  if (l === null) return bad('lower');
  const m = digits(moving).map(int);
  if (m.length > 1 || !m.every((n) => within(n, 1, 6))) return bad('moving');
  return { ok: true, lines: toValues((TRIGRAM_BITS[l] ?? '') + (TRIGRAM_BITS[u] ?? ''), m) };
}

/** A hexagram by its number, 1 to 64 (King Wen's unless `order` says another), and its changing lines counted from the bottom (`2 5` or `25`; none when empty). */
export function castFromHexagram(
  number: string,
  changing: string,
  order: HexagramOrder = 'king-wen',
): TypedCast {
  const bits = hexagramBits(order, int(plain(number).trim()));
  if (!bits) return bad('hexagram');
  const c = digits(changing).map(int);
  if (!c.every((x) => within(x, 1, 6)) || new Set(c).size !== c.length) return bad('changing');
  return { ok: true, lines: toValues(bits, c) };
}

/**
 * One field, three shapes, told by the structure of what is typed and never by whether it reads: six digits in all that are
 * six values (`789867`, `7 8 9 8 6 7`, `78 98 67`; digits that are not 6 to 9 count only when typed bare or one by one);
 * else any three words (`3 5 2`, `离 巽 2`) that are upper trigram, lower trigram and moving line, so `9 5 2` is a trigram pair
 * with an upper trigram that does not exist, never a hexagram; else a number first, alone or with one more word
 * (`11`, `11 25`, `12 3456`), that is a hexagram and its changing lines. What fits no shape is `shape`. Null when nothing
 * is typed. `options` is how this person reads what they type: the numbering of a hexagram, the meaning of 6 to 9, and which line
 * comes first in six values. When no line ever changes (`changing: none`) a moving or changing line is not read but refused (`none`).
 */
export function castFromTyped(text: string, options: TypedOptions = {}): TypedRead | null {
  const words = plain(text)
    .split(/[\s,;、]+/u)
    .filter(Boolean);
  if (!words.length) return null;
  const [a = '', b = '', c = ''] = words;
  const isInt = (w: string) => /^\d+$/u.test(w);
  const all = words.join('');
  const read = (kind: TypedKind, r: TypedCast, parts: () => number[], moves = false): TypedRead =>
    !r.ok
      ? { ok: false, kind, field: r.field }
      : moves && options.changing === 'none'
        ? { ok: false, kind, field: 'none' }
        : { ok: true, kind, lines: r.lines, parts: parts() };

  if (
    words.every(isInt) &&
    all.length === 6 &&
    (/^[6-9]+$/u.test(all) || words.length === 1 || words.every((w) => w.length === 1))
  )
    return read('values', castFromValues(text, options), () => [...all].map(Number));
  if (words.length === 3)
    return read(
      'trigrams',
      castFromTrigrams(a, b, c),
      () => [(trigramIndex(a) ?? -1) + 1, (trigramIndex(b) ?? -1) + 1, Number(c)],
      true,
    );
  if (!isInt(a) || words.length > 2) return { ok: false, kind: null, field: 'shape' };
  return read(
    'hexagram',
    castFromHexagram(a, b, options.order),
    () => [Number(a), ...digits(b).map(Number)],
    digits(b).length > 0,
  );
}
