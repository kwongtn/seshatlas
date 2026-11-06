// Where an arrow key leads on the 八字 pictures (pure): along a row, between the pillars and the 大运 strip, and the text of a mark.
import { describe, expect, it } from 'vitest';
import { alongRow, pillarsNavigate, rowText, skyNavigate } from './bazi-figure.js';

const P = ['p0', 'p1', 'p2', 'p3'];
const C = Array.from({ length: 10 }, (_, i) => `c${i}`);
// Pillars over x = 164, 300, 436, 572; cycles over 74, 200, 326, 452, 578 (two rows of five), as the scene draws them.
const X: Record<string, number> = {
  p0: 164,
  p1: 300,
  p2: 436,
  p3: 572,
  ...Object.fromEntries(C.map((k, i) => [k, [74, 200, 326, 452, 578][i % 5]])),
};
const go = pillarsNavigate(P, C, (k) => X[k] ?? 0);

describe('pillarsNavigate', () => {
  it('goes along a row and stays at its ends', () => {
    expect(go('p1', 'Right')).toBe('p2');
    expect(go('p3', 'Right')).toBe('p3');
    expect(go('p0', 'Left')).toBe('p0');
    expect(go('p2', 'Home')).toBe('p0');
    expect(go('p1', 'End')).toBe('p3');
    expect(go('c4', 'Right')).toBe('c5');
    expect(go('c0', 'End')).toBe('c9');
  });

  it('goes down from a pillar to the nearest cycle of the first row, and up from the first row to the nearest pillar', () => {
    expect([0, 1, 2, 3].map((i) => go(`p${i}`, 'Down'))).toEqual(['c1', 'c2', 'c3', 'c4']);
    expect(go('c0', 'Up')).toBe('p0');
    expect(go('c4', 'Up')).toBe('p3');
    expect(go('p2', 'Up')).toBe('p2');
  });

  it('moves between the two rows of the strip and stays at its bottom edge', () => {
    expect(go('c2', 'Down')).toBe('c7');
    expect(go('c7', 'Up')).toBe('c2');
    expect(go('c7', 'Down')).toBe('c7');
  });

  it('follows the order it is given (right to left) and ignores what it does not know', () => {
    const rtl = pillarsNavigate([...P].reverse(), C, (k) => X[k] ?? 0);
    expect(rtl('p3', 'Right')).toBe('p2');
    expect(rtl('p3', 'Home')).toBe('p3');
    expect(rtl('x', 'Right')).toBe('x');
    expect(rtl('x', 'Down')).toBe('x');
  });

  it('has nowhere to go down without cycles', () => {
    expect(pillarsNavigate(P, [], () => 0)('p1', 'Down')).toBe('p1');
  });
});

describe('skyNavigate and alongRow', () => {
  it('follows the given order; Up and Down stay', () => {
    const go = skyNavigate(['a', 'b', 'c']);
    expect(go('a', 'Right')).toBe('b');
    expect(go('b', 'Up')).toBe('b');
    expect(go('c', 'Right')).toBe('c');
    expect(go('b', 'End')).toBe('c');
    expect(alongRow(['a'], 'z', 'Left')).toBeNull();
  });
});

describe('rowText', () => {
  it('writes a row as the blocks on a phone do', () => {
    expect(
      rowText({
        title: '年柱',
        side: '庚辰',
        rows: [
          ['十神', '比肩'],
          ['藏干', '戊'],
        ],
      }),
    ).toBe('年柱 庚辰: 十神 比肩; 藏干 戊');
    expect(rowText({ title: '辛巳', rows: [] })).toBe('辛巳');
  });
});
