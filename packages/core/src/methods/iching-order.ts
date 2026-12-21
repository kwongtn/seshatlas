// The numbering of the 64 hexagrams (SPEC §7.7). A cast stores its six lines and never a hexagram number, so the number a person
// sees or types is a choice of order made at the screen: King Wen (the traditional 乾 1, 坤 2 ... 未济 64, which the packs
// carry), Fu Xi (Shao Yong's binary order, 乾 1 to 坤 64) and the order of the Mawangdui silk manuscript (乾 否 遁 履 ...). Pure;
// it reads only the trigram table, so a pack that lists its hexagrams in another order cannot change what a number means.
import { kingWenLines, TRIGRAM_BITS } from './iching-data.js';

export const HEXAGRAM_ORDERS = ['king-wen', 'fu-xi', 'mawangdui'] as const;
export type HexagramOrder = (typeof HEXAGRAM_ORDERS)[number];

// Mawangdui, by the trigram indices of `TRIGRAM_BITS` (0 乾, 1 兑, 2 离, 3 震, 4 巽, 5 坎, 6 艮, 7 坤): eight palaces by the upper
// trigram in this order (乾 艮 坎 震 坤 兑 离 巽); in a palace the pure hexagram comes first, then the others by the lower trigram
// in the second order (乾 坤 艮 兑 坎 离 震 巽).
// shortcut: only the 乾 and 艮 palaces and the last hexagram (益, 64) were checked against a source, the other palaces follow the
// published rule (李尚信); check them against the manuscript's own list when one is at hand.
const MAWANGDUI_UPPER = [0, 6, 5, 3, 7, 1, 2, 4];
const MAWANGDUI_LOWER = [0, 7, 6, 1, 5, 2, 3, 4];

/** The six line bits (bottom to top) of King Wen hexagram 1 to 64, in King Wen order. */
const KING_WEN = Array.from({ length: 64 }, (_, i) => kingWenLines(i + 1));

function numberIn(order: HexagramOrder, bits: string): number {
  if (order === 'king-wen') return KING_WEN.indexOf(bits) + 1;
  // The bottom line is the high bit, yang is 1, and 乾 (111111) is first: 64 minus the value.
  if (order === 'fu-xi') return 64 - Number.parseInt(bits, 2);
  const lower = TRIGRAM_BITS.indexOf(bits.slice(0, 3));
  const upper = TRIGRAM_BITS.indexOf(bits.slice(3));
  const inPalace =
    lower === upper ? 0 : 1 + MAWANGDUI_LOWER.filter((x) => x !== upper).indexOf(lower);
  return MAWANGDUI_UPPER.indexOf(upper) * 8 + inPalace + 1;
}

const BY_NUMBER = new Map<HexagramOrder, string[]>();
function bitsByNumber(order: HexagramOrder): string[] {
  let table = BY_NUMBER.get(order);
  if (!table) {
    table = Array<string>(64).fill('');
    for (const bits of KING_WEN) table[numberIn(order, bits) - 1] = bits;
    BY_NUMBER.set(order, table);
  }
  return table;
}

/** The number, 1 to 64, of the hexagram with these six lines (bottom to top, 1 yang and 0 yin) in `order`; null when they are not six lines. */
export function hexagramNumber(
  order: HexagramOrder,
  lines: string | readonly number[],
): number | null {
  const bits = typeof lines === 'string' ? lines : lines.join('');
  return /^[01]{6}$/u.test(bits) ? numberIn(order, bits) : null;
}

/** The six line bits (bottom to top) of hexagram `number` in `order`; null outside 1 to 64. */
export function hexagramBits(order: HexagramOrder, number: number): string | null {
  return Number.isInteger(number) && number >= 1 && number <= 64
    ? (bitsByNumber(order)[number - 1] ?? null)
    : null;
}
