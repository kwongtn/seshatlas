// The outline vocabulary (ADR-0074): every character the chart pictures can print is in the committed data, or was asked of the
// font and is not in it. This is the guard for a new word in `export-strings`, a pack or a provider table: it fails until
// `corepack pnpm chart:outlines --fonts <dir>` is run again. The fonts are not needed to check.
import { describe, expect, test } from 'vitest';
import { SC_GLYPHS, SC_NOT_IN_FONT } from '../packages/core/src/chartviz/outlines/sc.generated.js';
import {
  TC_GLYPHS,
  TC_NOT_IN_FONT,
  TC_SAME_AS_SC,
} from '../packages/core/src/chartviz/outlines/tc.generated.js';
import { candidates, encode, literalStrings } from './build-chart-outlines.mjs';

describe('the outline vocabulary', () => {
  const { sc, tc } = candidates();

  test('is deterministic and sorted', () => {
    const again = candidates();
    expect(again.sc).toEqual(sc);
    expect(again.tc).toEqual(tc);
    expect(sc).toEqual([...sc].sort((a, b) => (a.codePointAt(0) ?? 0) - (b.codePointAt(0) ?? 0)));
  });

  test('has the Latin, the digits and the Han characters of the chart words', () => {
    for (const c of 'AZaz09 °·') expect(sc).toContain(c);
    for (const c of '紫微斗数命宫禄丑甲子') expect(sc).toContain(c);
    for (const c of '紫微斗數命宮祿丑甲子') expect(tc).toContain(c);
  });

  test('every asked-for character is in the committed data or was reported missing by the font', () => {
    const noSc = sc.filter((c) => !(c in SC_GLYPHS) && !SC_NOT_IN_FONT.includes(c));
    const noTc = tc.filter(
      (c) => !(c in TC_GLYPHS) && !TC_SAME_AS_SC.includes(c) && !TC_NOT_IN_FONT.includes(c),
    );
    expect({ noSc, noTc }).toEqual({ noSc: [], noTc: [] });
  });

  test('the data holds nothing that was not asked for', () => {
    expect(Object.keys(SC_GLYPHS).filter((c) => !sc.includes(c))).toEqual([]);
    expect([...Object.keys(TC_GLYPHS), ...TC_SAME_AS_SC].filter((c) => !tc.includes(c))).toEqual(
      [],
    );
    expect(Object.keys(SC_GLYPHS).length + Object.keys(TC_GLYPHS).length).toBeLessThan(1200);
  });
});

describe('the generator helpers', () => {
  test('literalStrings skips comments and ASCII-only strings', () => {
    const src = "// 注释\nconst a = '甲乙'; /* 块 */ const b = 'x'; const c = `丙`;";
    expect(literalStrings(src)).toEqual(['甲乙', '丙']);
  });

  test('encode writes compact relative path data with 1 decimal', () => {
    const d = encode([
      { type: 'M', x: 10, y: 20 },
      { type: 'L', x: 30, y: 20 },
      { type: 'L', x: 30, y: 40.04 },
      { type: 'C', x1: 31, y1: 41, x2: 32, y2: 42, x: 33.25, y: 43 },
      { type: 'Z' },
      { type: 'M', x: 1, y: 2 },
    ]);
    expect(d).toBe('m10 20h20v20c1 1 2 2 3.3 3zm-9-18'); // relative to the start of the subpath after z
  });
});
