import { describe, expect, it } from 'vitest';
import { hexagramNumber } from './iching-order.js';
import { castHexagrams, regroup } from './iching-regroup.js';

const run = (lines: number[], half?: 'lower' | 'upper') => {
  const r = regroup(lines, half ? { half } : {});
  if (!r.ok) throw new Error(r.reason);
  return { half: r.half, trigrams: r.trigrams, rows: r.rows.map((x) => x.number) };
};
const numbers = (lines: number[]) => {
  const c = castHexagrams(lines);
  return [c?.primary, c?.nuclear, c?.relating].map((b) => b && hexagramNumber('king-wen', b));
};
const ALL = Array.from({ length: 4096 }, (_, n) =>
  Array.from({ length: 6 }, (_, i) => 6 + (Math.floor(n / 4 ** i) % 4)),
);

describe('regroup', () => {
  it('matches the verified cases', () => {
    expect(numbers([7, 7, 8, 7, 7, 6])).toEqual([58, 37, 10]);
    expect(run([7, 7, 8, 7, 7, 6])).toEqual({
      half: 'upper',
      trigrams: ['dui', 'xun', 'qian'],
      rows: [28, 61, 43, 10, 9, 44],
    });
    expect(numbers([8, 7, 7, 8, 6, 7])).toEqual([18, 54, 57]);
    expect(run([8, 7, 7, 8, 6, 7])).toEqual({
      half: 'upper',
      trigrams: ['gen', 'zhen', 'xun'],
      rows: [27, 62, 18, 53, 32, 42],
    });
    expect(run([7, 9, 8, 7, 6, 8], 'lower')).toEqual({
      half: 'lower',
      trigrams: ['dui', 'li', 'zhen'],
      rows: [49, 38, 17, 54, 21, 55],
    });
    expect(regroup([7, 9, 8, 7, 6, 8])).toEqual({ ok: false, reason: 'both_halves' });
    expect(regroup([7, 8, 7, 8, 7, 7])).toEqual({ ok: false, reason: 'no_changing_line' });
    expect(regroup([1, 2, 3])).toEqual({ ok: false, reason: 'invalid_cast' });
  });

  it('holds over all 4096 casts', () => {
    for (const lines of ALL) {
      const r = regroup(lines);
      const changing = lines.flatMap((v, i) => (v === 6 || v === 9 ? [i + 1] : []));
      const both = changing.some((p) => p <= 3) && changing.some((p) => p > 3);
      if (!changing.length) {
        expect(r).toEqual({ ok: false, reason: 'no_changing_line' });
        continue;
      }
      if (both) expect(r).toEqual({ ok: false, reason: 'both_halves' });
      for (const half of both ? (['lower', 'upper'] as const) : [undefined]) {
        const { rows, trigrams } = run(lines, half);
        expect(rows).toHaveLength(6);
        expect(rows.every((n) => n >= 1 && n <= 64)).toBe(true);
        expect(trigrams[0]).not.toBe(trigrams[2]);
        expect(rows[2]).not.toBe(rows[3]);
      }
      if (!both) expect(regroup(lines, { half: 'lower' })).toEqual(r);
    }
  });
});
