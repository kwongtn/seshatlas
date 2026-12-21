import { describe, expect, it } from 'vitest';
import {
  castComplete,
  castFromStored,
  emptyCast,
  hexagramInfo,
  isChanging,
  lineChoices,
  linesLeft,
  nameParts,
  toCastBody,
} from './iching.js';

const full = (technique: string | null = 'three-coin') => ({
  technique,
  lines: [7, 8, 9, 6, 7, 7] as const,
  note: '',
});

describe('cast draft', () => {
  it('starts with nothing chosen', () => {
    const c = emptyCast();
    expect(c).toEqual({ technique: null, lines: [null, null, null, null, null, null], note: '' });
    expect(linesLeft(c)).toBe(6);
    expect(castComplete(c)).toBe(false);
    expect(emptyCast('dice').technique).toBe('dice');
  });

  it('is complete only with a valid technique and six lines', () => {
    expect(castComplete({ ...full(), lines: [...full().lines] })).toBe(true);
    expect(castComplete({ ...full(null), lines: [...full().lines] })).toBe(false);
    expect(castComplete({ ...full('coin-toss'), lines: [...full().lines] })).toBe(false);
    const missing = { ...full(), lines: [7, 8, null, 6, 7, 7] as (7 | 8 | 6 | null)[] };
    expect(castComplete(missing)).toBe(false);
    expect(linesLeft(missing)).toBe(1);
  });

  it('builds the API body only when complete, with a trimmed note only when not blank', () => {
    expect(toCastBody(emptyCast('yarrow'))).toBeNull();
    expect(toCastBody({ ...full(), lines: [...full().lines], note: '   ' })).toEqual({
      technique: 'three-coin',
      lines: [7, 8, 9, 6, 7, 7],
    });
    expect(toCastBody({ ...full(), lines: [...full().lines], note: ' asked about work ' })).toEqual(
      {
        technique: 'three-coin',
        lines: [7, 8, 9, 6, 7, 7],
        note: 'asked about work',
      },
    );
  });

  it('reads a stored cast back, tolerating damage', () => {
    expect(castFromStored(null)).toBeNull();
    expect(castFromStored(undefined)).toBeNull();
    expect(castFromStored({ technique: 'dice', lines: [6, 7, 8, 9, 7, 7], note: 'n' })).toEqual({
      technique: 'dice',
      lines: [6, 7, 8, 9, 7, 7],
      note: 'n',
    });
    expect(castFromStored({ technique: 'tarot', lines: [6, 5, 'x'] })).toEqual({
      technique: null,
      lines: [6, null, null, null, null, null],
      note: '',
    });
    expect(castFromStored({ lines: 'nope' })?.lines).toEqual(emptyCast().lines);
  });

  it('knows the changing values', () => {
    expect([6, 7, 8, 9].map(isChanging)).toEqual([true, false, false, true]);
  });
});

describe('the choices of a line by what 6 to 9 mean to the person', () => {
  it('the usual way offers 6 to 9 as they are', () => {
    expect(lineChoices('usual')).toEqual([6, 7, 8, 9].map((n) => ({ stored: n, shown: n })));
  });

  it('the other way round numbers the choices as the person reads them and stores the usual values', () => {
    // typed 7 is the old yang 9, 8 the old yin 6, 6 the young yin 8 and 9 the young yang 7
    expect(lineChoices('reversed')).toEqual([
      { stored: 8, shown: 6 },
      { stored: 9, shown: 7 },
      { stored: 6, shown: 8 },
      { stored: 7, shown: 9 },
    ]);
  });

  it('with no line changing there are only yang (7) and yin (8), with no number', () => {
    expect(lineChoices('none')).toEqual([
      { stored: 7, shown: null },
      { stored: 8, shown: null },
    ]);
  });
});

describe('hexagram data', () => {
  const data = {
    hexagrams: [
      {
        number: 11,
        name: { zh: '泰', en: 'Flourishing' },
        pinyin: 'Tài',
        judgment_zh: '泰：小往大來，吉亨。',
        lines_zh: ['a', 'b', 'c', 'd', 'e', 'f'],
      },
      { number: 2, extra_line_zh: '用六：利永貞。' },
    ],
  };

  it('reads a row leniently and gives nulls for a missing one', () => {
    expect(hexagramInfo(data, 11)).toMatchObject({
      pinyin: 'Tài',
      judgment_zh: '泰：小往大來，吉亨。',
      lines_zh: ['a', 'b', 'c', 'd', 'e', 'f'],
      extra_line_zh: null,
      name: { zh: '泰', en: 'Flourishing' },
    });
    expect(hexagramInfo(data, 2)).toMatchObject({
      lines_zh: null,
      extra_line_zh: '用六：利永貞。',
    });
    expect(hexagramInfo(data, 40)).toEqual({
      pinyin: null,
      judgment_zh: null,
      lines_zh: null,
      extra_line_zh: null,
      name: null,
    });
    expect(hexagramInfo(null, 11).pinyin).toBeNull();
    expect(hexagramInfo({ hexagrams: 'x' }, 11).pinyin).toBeNull();
  });

  it('splits a name into Chinese and a gloss by the locale chain', () => {
    const name = { zh: '泰', en: 'Flourishing', ms: 'Makmur' };
    expect(nameParts(name, ['zh-CN', 'zh', 'en'])).toEqual({ zh: '泰', gloss: 'Flourishing' });
    expect(nameParts(name, ['ms', 'en'])).toEqual({ zh: '泰', gloss: 'Makmur' });
    expect(nameParts({ en: 'Peace' }, ['zh'])).toEqual({ zh: null, gloss: 'Peace' });
    expect(nameParts('Peace', ['en'])).toEqual({ zh: null, gloss: 'Peace' });
    expect(nameParts(null, ['en'])).toEqual({ zh: null, gloss: null });
  });
});
