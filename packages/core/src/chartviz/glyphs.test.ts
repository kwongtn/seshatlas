import { describe, expect, it } from 'vitest';
import { ZODIAC_SIGNS } from '../providers/moon.js';
import { WESTERN_POINT_IDS } from '../providers/western-data.js';
import { DEFAULT_WESTERN_DATA } from '../providers/western-defaults.js';
import { GLYPH_DATA } from './glyph-data.js';
import { GLYPH_KEYS, glyphPath, glyphStroke, hasGlyph } from './glyphs.js';
import {
  MAX_PATH_BYTES,
  MAX_PATH_SEGMENTS,
  parsePathData,
  pathDataProblem,
  transformPathData,
} from './path-data.js';

const BODIES = WESTERN_POINT_IDS.filter((id) => !['asc', 'mc', 'dsc', 'ic', 'vertex'].includes(id));

describe('the glyph set', () => {
  it('has every sign, body, aspect and the retrograde mark the Western provider can emit', () => {
    const want = [
      ...ZODIAC_SIGNS.map((s) => `sign.${s}`),
      ...BODIES.map((b) => `body.${b}`),
      ...DEFAULT_WESTERN_DATA.aspects.map((a) => `aspect.${a.id}`),
      'mark.retrograde',
    ];
    expect(want.length).toBe(12 + 18 + 11 + 1);
    for (const k of want) expect(hasGlyph(k), k).toBe(true);
    expect([...GLYPH_KEYS].sort()).toEqual([...want].sort());
  });

  it('keeps every path inside the closed grammar and the 24 x 24 box', () => {
    for (const [k, d] of Object.entries(GLYPH_DATA)) {
      expect(pathDataProblem(d), k).toBeNull();
      expect(new TextEncoder().encode(d).length, k).toBeLessThanOrEqual(MAX_PATH_BYTES);
      // Every number is a coordinate, a radius or an arc flag: none is outside the box.
      for (const n of d.match(/-?\d*\.?\d+/g) ?? []) expect(Number(n), k).toBeLessThanOrEqual(24);
      for (const n of d.match(/-?\d*\.?\d+/g) ?? []) expect(Number(n), k).toBeGreaterThanOrEqual(0);
    }
  });

  it('are CC0 and say so', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('./glyph-data.ts', import.meta.url), 'utf8');
    expect(src.startsWith('// CC0, drawn for Seshatlas')).toBe(true);
  });

  it('places a glyph by scaling and moving its path, rounded to 2 decimals', () => {
    expect(glyphPath('aspect.square', 12, 12, 24)).toBe('M5 5H19V19H5Z');
    expect(glyphPath('aspect.square', 100, 50, 48)).toBe('M86 36H114V64H86Z');
    expect(glyphPath('aspect.square', 0, 0, 12)).toBe('M-3.5 -3.5H3.5V3.5H-3.5Z');
    expect(() => glyphPath('sign.nope', 0, 0, 10)).toThrow();
    expect(() => glyphPath('constructor', 0, 0, 10)).toThrow();
    expect(glyphStroke(24)).toBe(1.8);
    expect(glyphStroke(14)).toBe(1.05);
  });
});

describe('path data grammar', () => {
  it('accepts the commands M L H V C S Q T A Z, absolute and relative, with plain numbers', () => {
    for (const d of [
      'M0 0L10 10',
      'M0 0H5V5h-5v-5Z',
      'M1 1C2 2 3 3 4 4S5 5 6 6Q7 7 8 8T9 9',
      'M1 1c.5.5 1 1 2 2s1 1 2 2q1 1 2 2t1 1z'.replace('z', 'Z'),
      'M5 5A3 3 0 1 0 11 5A3 3 0 1 0 5 5Z',
      'M0,0 L-1.5,2.25',
    ])
      expect(pathDataProblem(d), d).toBeNull();
  });

  it('refuses anything else', () => {
    const bad = [
      '',
      'L1 1',
      'm1 1',
      'M0 0 L1',
      'M0 0 X1 1',
      'M0 0 L1e3 2',
      'M0 0 L+1 2',
      'M0 0 L1 1 url(#x)',
      'M0 0 A1 1 0 2 0 5 5',
      'M0 0 A1 1 0 1 0 5',
      'M0 0 Z1',
      'M0 0 L1 1;',
      'M0 0 L1 1 <script>',
      'M0 0 L1 1,',
      'M0 0 L1 1 L',
    ];
    for (const d of bad) expect(pathDataProblem(d), JSON.stringify(d)).not.toBeNull();
  });

  it('enforces 400 segments and 4 KB', () => {
    const ok = `M0 0${'L1 1'.repeat(MAX_PATH_SEGMENTS - 1)}`;
    expect(pathDataProblem(ok)).toBeNull();
    expect(pathDataProblem(`${ok}L1 1`)).toMatch(/400 segments/);
    // Implicit repeats count as segments too.
    expect(pathDataProblem(`M0 0L${'1 1 '.repeat(MAX_PATH_SEGMENTS)}`)).toMatch(/400 segments/);
    expect(pathDataProblem(`M0 0${' '.repeat(MAX_PATH_BYTES)}L1 1`)).toMatch(/4 KB/);
  });

  it('parses into one group per command and transforms absolute and relative parts differently', () => {
    const r = parsePathData('M1 2L3 4 5 6');
    expect('groups' in r && r.groups).toEqual([
      { cmd: 'M', args: [1, 2] },
      { cmd: 'L', args: [3, 4, 5, 6] },
    ]);
    expect(transformPathData('M1 2l3 4A2 2 0 1 0 5 5a2 2 0 0 1 1 1', 2, 10, 20)).toBe(
      'M12 24l6 8A4 4 0 1 0 20 30a4 4 0 0 1 2 2',
    );
    expect(transformPathData('M1 1H2V3', 10, 1, 2)).toBe('M11 12H21V32');
  });
});
