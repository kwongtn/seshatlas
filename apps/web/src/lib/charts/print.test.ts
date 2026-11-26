// The address of the print view (ADR-0072) and its closed words: the kind, and for the Vedic picture the layout (MM.5f).
import { describe, expect, it } from 'vitest';
import { kindOf, PRINT_KIND, printHref, validLayout } from './print.js';

describe('the print address', () => {
  it('names the Vedic tab, and its layout only for it', () => {
    expect(PRINT_KIND.vedic).toBe('vedic');
    expect(kindOf('vedic')).toBe('vedic');
    expect(printHref('abc', 'vedic', '2026-11-05')).toMatch(/\?kind=vedic&as_of=2026-11-05$/);
    expect(printHref('abc', 'vedic', '2026-11-05', 'south')).toMatch(
      /\?kind=vedic&as_of=2026-11-05&layout=south$/,
    );
    expect(printHref('abc', 'vedic', undefined, 'north')).toMatch(/\?kind=vedic&layout=north$/);
    // The other pictures have no layout word, and a table-only chart has no print view.
    expect(printHref('abc', 'western-astrology', '2026-11-05', 'south')).toMatch(
      /\?kind=western&as_of=2026-11-05$/,
    );
    expect(printHref('abc', 'hebrew', undefined, 'south')).toBeNull();
  });

  it('reads the layout word from a closed list: any other word is North and is never kept', () => {
    expect(validLayout('south')).toBe('south');
    expect(validLayout('north')).toBe('north');
    for (const bad of [null, '', 'east', 'SOUTH', 'south ', '<b>x</b>', '__proto__', 'constructor'])
      expect(validLayout(bad), String(bad)).toBe('north');
  });
});
