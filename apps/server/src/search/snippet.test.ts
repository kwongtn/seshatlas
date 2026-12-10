// The excerpt and the match marks of a search hit (search/fts.ts `snippet`, ADR-0140 decision 8), a pure function that runs the same
// on both backends: its ranges are the FOLDED tokens' ranges in the original text, whichever database found the row.
import { describe, expect, it } from 'vitest';
import { snippet } from './fts.js';

const one = (q: string, text: string, width?: number) =>
  snippet(q, [['question', text]], width)?.highlights;

describe('snippet: the match marks come from the fold', () => {
  it('marks an accented word for its plain spelling, and ß for ss', () => {
    expect(one('cafe', 'Café au lait')).toEqual([[0, 4]]);
    expect(one('CAFÉ', 'a cafe')).toEqual([[2, 6]]);
    expect(one('ss', 'Straße')).toEqual([[4, 5]]);
    expect(one('strasse', 'Hauptstraße')).toEqual([[5, 11]]);
  });

  it('marks full-width, half-width kana and ligature forms as the text spells them', () => {
    expect(one('abc', 'ＡＢＣ and more')).toEqual([[0, 3]]);
    expect(one('ガイド', 'ｶﾞｲﾄﾞ')).toEqual([[0, 5]]); // five code units fold to three letters
    expect(one('office', 'the oﬃce')).toEqual([[4, 8]]); // one ligature, ffi
  });

  it('marks Chinese words of one, two and three or more characters', () => {
    expect(one('塔', '我想问塔罗')).toEqual([[3, 4]]);
    expect(one('塔罗', '我想问塔罗')).toEqual([[3, 5]]);
    expect(one('新工作', '我想要新工作')).toEqual([[3, 6]]);
  });

  it('marks every token, case-insensitively, and merges the ranges that overlap', () => {
    expect(one('moon LIGHT', 'The Moon and the lighthouse')).toEqual([
      [4, 8],
      [17, 22],
    ]);
    expect(one('工作 新工作', '我想要新工作')).toEqual([[3, 6]]);
  });

  it('takes the first field, in the order given, that mentions a token', () => {
    const fields = [
      ['question', 'plain words'],
      ['context_notes', 'zephyr winds'],
      ['tags', 'zephyr'],
    ] as const;
    expect(snippet('zephyr', fields)).toEqual({
      field: 'context_notes',
      text: 'zephyr winds',
      highlights: [[0, 6]],
    });
  });

  it('is null for no token and for no match', () => {
    expect(snippet('   ', [['question', 'anything']])).toBeNull();
    expect(snippet('absent', [['question', 'anything']])).toBeNull();
  });

  it('keeps markup inert: the text is plain and the marks are offsets', () => {
    expect(snippet('<b>x</b>', [['question', 'a <b>x</b> b']])).toEqual({
      field: 'question',
      text: 'a <b>x</b> b',
      highlights: [[2, 10]],
    });
  });
});

describe('snippet: the window', () => {
  it('cuts a third of the width before the first match, marks the ellipses, and shifts the marks past the lead', () => {
    const text = `${'x'.repeat(300)}needle${'y'.repeat(300)}`;
    const s = snippet('needle', [['question', text]]);
    expect(s?.text).toBe(`…${text.slice(247, 407)}…`);
    expect(s?.highlights).toEqual([[54, 60]]);
    expect(s?.text.slice(54, 60)).toBe('needle');
  });

  it('has no lead at the start of the field and no tail at its end', () => {
    expect(snippet('abc', [['question', 'abc def']])).toEqual({
      field: 'question',
      text: 'abc def',
      highlights: [[0, 3]],
    });
  });

  it('marks only a match that lies wholly inside the excerpt', () => {
    const text = `abc${'x'.repeat(17)}abc`; // the second abc is [20, 23); a width of 21 ends inside it
    const s = snippet('abc', [['question', text]], 21);
    expect(s?.text).toBe(`abc${'x'.repeat(17)}a…`);
    expect(s?.highlights).toEqual([[0, 3]]);
  });
});

describe('snippet: a surrogate pair', () => {
  const pair = '😀'; // two UTF-16 units
  const loneSurrogate = (text = '') => /\p{Cs}/u.test(text); // with the u flag, only an unpaired one is Cs

  it('is never cut by the start of the window: the excerpt takes the whole character', () => {
    // the window starts 53 units before the match, at index 61: the pair sits at 60 and 61
    const text = `${'x'.repeat(60)}${pair}${'y'.repeat(52)}needle${'z'.repeat(300)}`;
    const s = snippet('needle', [['question', text]]);
    expect(loneSurrogate(s?.text)).toBe(false);
    expect(s?.text.startsWith(`…${pair}`)).toBe(true);
    const [a, b] = s?.highlights[0] ?? [0, 0];
    expect(s?.text.slice(a, b)).toBe('needle');
  });

  it('is never cut by the end of the window: the excerpt stops before the character', () => {
    // the window starts at 47 and ends at 207: the pair sits at 206 and 207
    const text = `${'x'.repeat(100)}needle${'y'.repeat(100)}${pair}${'z'.repeat(100)}`;
    const s = snippet('needle', [['question', text]]);
    expect(loneSurrogate(s?.text)).toBe(false);
    expect(s?.text.endsWith('y…')).toBe(true);
    const [a, b] = s?.highlights[0] ?? [0, 0];
    expect(s?.text.slice(a, b)).toBe('needle');
  });

  it('leaves a pair alone when the window does not cut it', () => {
    const s = snippet('needle', [['question', `a${pair}b needle ${pair}`]]);
    expect(s?.text).toBe(`a${pair}b needle ${pair}`);
  });
});
