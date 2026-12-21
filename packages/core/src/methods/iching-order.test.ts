import { describe, expect, it } from 'vitest';
import { kingWenLines } from './iching-data.js';
import {
  HEXAGRAM_ORDERS,
  type HexagramOrder,
  hexagramBits,
  hexagramNumber,
} from './iching-order.js';

/** The number of King Wen hexagram `kw` in `order`. */
const num = (order: HexagramOrder, kw: number) => hexagramNumber(order, kingWenLines(kw));

describe('hexagram orders', () => {
  it.each(HEXAGRAM_ORDERS)(
    '%s numbers the 64 hexagrams 1 to 64, each once, and reads back',
    (order) => {
      const seen = Array.from({ length: 64 }, (_, i) => num(order, i + 1));
      expect([...seen].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
        Array.from({ length: 64 }, (_, i) => i + 1),
      );
      for (let kw = 1; kw <= 64; kw++)
        expect(hexagramBits(order, num(order, kw) ?? 0)).toBe(kingWenLines(kw));
    },
  );

  it('King Wen is the traditional number', () => {
    expect([1, 2, 11, 63, 64].map((kw) => num('king-wen', kw))).toEqual([1, 2, 11, 63, 64]);
  });

  it('Fu Xi (Shao Yong) runs from 乾 to 坤: 乾 夬 大有 大壮 小畜 需 大畜 泰 ... 剥 坤', () => {
    // King Wen numbers: 乾1 夬43 大有14 大壮34 小畜9 需5 大畜26 泰11; then 否12 ... 剥23 坤2 at the end.
    expect([1, 43, 14, 34, 9, 5, 26, 11].map((kw) => num('fu-xi', kw))).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);
    expect([2, 23, 12, 24].map((kw) => num('fu-xi', kw))).toEqual([64, 63, 57, 32]);
  });

  it('Mawangdui: the 乾 palace, the 艮 palace and the last hexagram 益', () => {
    // 乾 否12 遁33 履10 讼6 同人13 无妄25 姤44, then 艮52 大畜26 剥23 损41 蒙4 贲22 颐27 蛊18, and 益42 is last.
    const first16 = [1, 12, 33, 10, 6, 13, 25, 44, 52, 26, 23, 41, 4, 22, 27, 18];
    expect(first16.map((kw) => num('mawangdui', kw))).toEqual(first16.map((_, i) => i + 1));
    expect(num('mawangdui', 42)).toBe(64);
  });

  it('refuses what is not six lines or not a number 1 to 64', () => {
    expect(hexagramNumber('fu-xi', '11111')).toBeNull();
    expect(hexagramNumber('fu-xi', [1, 1, 1, 1, 1, 2])).toBeNull();
    expect(hexagramBits('fu-xi', 0)).toBeNull();
    expect(hexagramBits('fu-xi', 65)).toBeNull();
    expect(hexagramBits('fu-xi', 1.5)).toBeNull();
  });
});
