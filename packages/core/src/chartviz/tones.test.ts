// The file palette: literal colours for each theme, the plan's contrast rules (docs/ideas/m7-chart-svgs.md 5.3), the
// match with the app tokens, and the rule that colour is never the only cue between aspects.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEMES, TONE_PALETTE, TONE_VAR, TONES, type Tone } from './tones.js';
import { ASPECT_STYLE } from './western.js';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe('tone palette', () => {
  it('gives every tone a literal #rrggbb colour for light, dark and print', () => {
    expect(Object.keys(TONE_PALETTE).sort()).toEqual([...TONES].sort());
    for (const t of TONES)
      for (const th of THEMES) expect(TONE_PALETTE[t][th], `${t} ${th}`).toMatch(/^#[0-9a-f]{6}$/);
  });

  // The 四化 marks and the element characters are text, so they need the text ratio.
  const ELEMENTS: Tone[] = [
    'element.wood',
    'element.fire',
    'element.earth',
    'element.metal',
    'element.water',
  ];
  const TEXT: Tone[] = [
    'ink',
    'muted',
    'mutagen.lu',
    'mutagen.quan',
    'mutagen.ke',
    'mutagen.ji',
    'transit',
    ...ELEMENTS,
  ];
  const LINES: Tone[] = [
    'ink',
    'faint',
    'line.strong',
    'aspect.conjunction',
    'aspect.sextile',
    'aspect.square',
    'aspect.trine',
    'aspect.opposition',
    'aspect.minor',
    'mutagen.lu',
    'mutagen.quan',
    'mutagen.ke',
    'mutagen.ji',
    'transit',
    ...ELEMENTS,
  ];
  for (const theme of THEMES) {
    it(`keeps text at 4.5:1 and lines that carry meaning at 3:1 against the paper (${theme})`, () => {
      const c = (t: Tone) => TONE_PALETTE[t][theme];
      for (const ground of ['paper', 'face'] as Tone[]) {
        for (const t of TEXT)
          expect(contrast(c(t), c(ground)), `${t} on ${ground}`).toBeGreaterThanOrEqual(4.5);
        for (const t of LINES)
          expect(contrast(c(t), c(ground)), `${t} on ${ground}`).toBeGreaterThanOrEqual(3);
      }
      expect(
        contrast(c('ink'), c('fill.sign.alt')),
        'ink on the alternate sign sector',
      ).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c('line.strong'), c('fill.sign.alt'))).toBeGreaterThanOrEqual(3);
      // The aspect grid tints a cell with an aspect in this tone (ADR-0066): its glyph (a line) and orb text sit on it.
      for (const t of LINES.filter((x) => x.startsWith('aspect.') || x === 'transit'))
        expect(contrast(c(t), c('fill.sign.alt')), `${t} on the grid tint`).toBeGreaterThanOrEqual(
          3,
        );
      expect(
        contrast(c('muted'), c('fill.sign.alt')),
        'orb text on the grid tint',
      ).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('matches the app tokens in the light and dark themes', () => {
    const css = readFileSync(
      new URL('../../../../apps/web/src/lib/styles/tokens.css', import.meta.url),
      'utf8',
    );
    const token = new Map<string, [string, string]>();
    for (const m of css.matchAll(
      /--c-([a-z-]+):\s*light-dark\(\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)/g,
    ))
      token.set(m[1] as string, [m[2] as string, m[3] as string]);
    // `--c-wood: var(--c-success)`: an alias is followed to the token it names.
    const alias = new Map<string, string>();
    for (const m of css.matchAll(/--c-([a-z-]+):\s*var\(--c-([a-z-]+)\)\s*;/g))
      alias.set(m[1] as string, m[2] as string);
    for (const t of TONES) {
      const name = TONE_VAR[t].replace('--c-', '');
      const [light, dark] = token.get(alias.get(name) ?? name) ?? [];
      expect(TONE_PALETTE[t].light, `${t} light`).toBe(light);
      expect(TONE_PALETTE[t].dark, `${t} dark`).toBe(dark);
    }
  });

  it('tells the six aspect styles apart without colour: shape, width or dash', () => {
    const sig = Object.values(ASPECT_STYLE).map(
      (s) => `${s.shape}|${s.width}|${(s.dash ?? []).join(',')}`,
    );
    expect(new Set(sig).size).toBe(sig.length);
    // Every pair that shares a line width differs by dash, and the solid ones by width.
    const tones = Object.values(ASPECT_STYLE).map((s) => s.tone);
    expect(new Set(tones).size).toBe(tones.length);
    // On the print palette hues are gone, so the cue has to carry the whole difference.
    const print = new Set(tones.map((t) => TONE_PALETTE[t].print));
    expect(print.size).toBeLessThan(tones.length);
  });
});
