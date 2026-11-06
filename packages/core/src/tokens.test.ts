import { describe, expect, it } from 'vitest';
import { estimateTokens } from './tokens.js';

describe('estimateTokens (latin / 4 + cjk / 1.5, rounded up)', () => {
  it.each([
    ['', 0],
    ['abcd', 1],
    ['abcde', 2],
    ['    ', 1], // spaces count as latin characters
    ['星币八', 2],
    ['星币', 2], // 1.33 -> 2
    ['正位 (upright)', 4], // 2 cjk (1.33) + 10 latin (2.5) = 3.83 -> 4
    ['。，！', 2], // CJK punctuation counts as CJK
    ['ＡＢＣ', 2], // full-width forms count as CJK
    ['ひらがなカタカナ', 6],
    ['한국어', 2],
    ['😀😀😀😀', 1], // astral code points count once each
  ])('%j -> %i', (text, tokens) => {
    expect(estimateTokens(text)).toBe(tokens);
  });

  it('is additive up to rounding', () => {
    const a = 'The Draw section is authoritative. ';
    const b = '过去 (Past) 星币八 (Eight of Pentacles)';
    expect(
      Math.abs(estimateTokens(a + b) - estimateTokens(a) - estimateTokens(b)),
    ).toBeLessThanOrEqual(1);
  });

  it('handles a large bundle quickly', () => {
    const big = 'card meaning 牌义 '.repeat(20_000);
    const t0 = performance.now();
    expect(estimateTokens(big)).toBe(Math.ceil((14 * 20_000) / 4 + (2 * 20_000) / 1.5));
    expect(performance.now() - t0).toBeLessThan(200);
  });
});
