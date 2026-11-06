import { afterEach, describe, expect, it } from 'vitest';
import { rwsDeck } from '../../test/fixtures.js';
import { i18n } from '../i18n/index.svelte.js';
import {
  fillMonths,
  fillWeeks,
  heatLevel,
  lunarMonthName,
  namesFrom,
  niceMax,
  percent,
  pValue,
  weekMonday,
} from './format.js';

afterEach(() => {
  i18n.locale = 'en';
});

describe('stats formatting', () => {
  it('formats shares, decimals and p-values in the UI locale', () => {
    expect(percent(0.625)).toBe('63%');
    expect(percent(0.034)).toBe('3.4%');
    expect(percent(0)).toBe('0%');
    expect(pValue(0.0412)).toBe('0.041');
    expect(pValue(0.00002)).toBe('< 0.001');
    i18n.locale = 'zh-CN';
    expect(percent(0.5)).toBe('50%');
  });

  it('picks a clean axis top', () => {
    expect([0, 1, 3, 7, 10, 11, 23, 480].map(niceMax)).toEqual([1, 1, 5, 10, 10, 20, 50, 500]);
  });

  it('grades heat by the share of the maximum, never 0 for a count', () => {
    expect([0, 1, 5, 6, 10].map((v) => heatLevel(v, 10))).toEqual([0, 1, 2, 3, 4]);
    expect(heatLevel(3, 0)).toBe(0);
  });

  it('fills empty months and ISO weeks between the first and last period', () => {
    expect(
      fillMonths([
        { key: '2025-11', count: 2 },
        { key: '2026-02', count: 1 },
      ]),
    ).toEqual([
      { key: '2025-11', count: 2 },
      { key: '2025-12', count: 0 },
      { key: '2026-01', count: 0 },
      { key: '2026-02', count: 1 },
    ]);
    // 2026 has 53 ISO weeks; 2026-W53 starts on Monday 28 December.
    expect(weekMonday('2026-W53')).toBe('2026-12-28');
    expect(weekMonday('2026-W01')).toBe('2025-12-29');
    expect(
      fillWeeks([
        { key: '2026-W52', count: 1 },
        { key: '2027-W02', count: 3 },
      ]).map((p) => `${p.key}:${p.count}`),
    ).toEqual(['2026-W52:1', '2026-W53:0', '2027-W01:0', '2027-W02:3']);
    expect(fillMonths([])).toEqual([]);
  });

  it('names 农历 months the HKO way, leap months with 闰', () => {
    expect(lunarMonthName(6, true)).toBe('闰六月');
    expect(lunarMonthName(1, false)).toBe('正月');
    expect(lunarMonthName(12, false)).toBe('十二月');
  });

  it('names cards by canonical key or card ref, and falls back to the key', () => {
    const deck = rwsDeck();
    const names = namesFrom([deck], [deck, null]);
    expect(names.card('tarot:major:18')).toBe('The Moon');
    expect(names.card('rws-1909/major-18')).toBe('The Moon');
    expect(names.card('lenormand:01')).toBe('lenormand:01');
    expect(names.orientation('rws-1909', 'reversed')).toBe('Reversed');
    expect(names.deck('rws-1909')).toBe(deck.name);
    expect(names.deck('unknown-deck')).toBe('unknown-deck');
  });
});
