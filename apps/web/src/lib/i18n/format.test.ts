import { describe, expect, it } from 'vitest';
import { formatMessage, messageArgs, parseMessage } from './format.js';

describe('formatMessage', () => {
  it('interpolates named arguments and leaves unknown ones visible', () => {
    expect(formatMessage('Hello {name}', { name: 'Ann' })).toBe('Hello Ann');
    expect(formatMessage('Hello {name}')).toBe('Hello {name}');
  });

  it('formats numbers in the locale', () => {
    expect(formatMessage('{n, number} words', { n: 12345 }, 'en')).toBe('12,345 words');
    expect(formatMessage('{n} words', { n: 1000 }, 'en')).toBe('1,000 words');
  });

  it('selects plural branches, exact matches first, with #', () => {
    const msg = '{count, plural, =0 {No cards} one {# card} other {# cards}}';
    expect(formatMessage(msg, { count: 0 })).toBe('No cards');
    expect(formatMessage(msg, { count: 1 })).toBe('1 card');
    expect(formatMessage(msg, { count: 7 })).toBe('7 cards');
    expect(formatMessage('{count, plural, other {# 张牌}}', { count: 3 }, 'zh-CN')).toBe('3 张牌');
  });

  it('selects by value and nests', () => {
    const msg =
      '{who, select, self {You} other {{name}}} drew {n, plural, one {a card} other {# cards}}';
    expect(formatMessage(msg, { who: 'self', n: 1 })).toBe('You drew a card');
    expect(formatMessage(msg, { who: 'x', name: 'Mei', n: 2 })).toBe('Mei drew 2 cards');
  });

  it('quotes literal braces with apostrophes', () => {
    expect(formatMessage("Use '{'braces'}' and ''quotes''")).toBe("Use {braces} and 'quotes'");
  });

  it('rejects malformed messages', () => {
    expect(() => parseMessage('{a, plural, one {x}}')).toThrow(/other/);
    expect(() => parseMessage('{a')).toThrow();
    expect(() => parseMessage('a}')).toThrow();
  });

  it('lists argument names', () => {
    expect(messageArgs('{b} {a, plural, other {{c} #}}')).toEqual(['a', 'b', 'c']);
  });
});
