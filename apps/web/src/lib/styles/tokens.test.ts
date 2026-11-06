// WCAG 2.2 contrast for every text/background token pair, in both themes (tokens.css).
// `corepack pnpm --filter @seshatlas/web contrast` prints the table.
// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

type Theme = 'light' | 'dark';
const tokens: Record<Theme, Map<string, string>> = { light: new Map(), dark: new Map() };
for (const m of css.matchAll(
  /--c-([a-z-]+):\s*light-dark\(\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)/g,
)) {
  const [, name, light, dark] = m as unknown as [string, string, string, string];
  tokens.light.set(name, light);
  tokens.dark.set(name, dark);
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const SURFACES = ['paper', 'paper-raised', 'paper-sunken'];
const TEXT = ['ink', 'ink-muted', 'accent', 'accent-strong', 'danger', 'success', 'warning'];

/** [foreground, background, minimum]. 4.5 for text, 3 for control boundaries and focus rings. */
const PAIRS: [string, string, number][] = [
  ...TEXT.flatMap((fg) => SURFACES.map((bg): [string, string, number] => [fg, bg, 4.5])),
  ...['ink', 'ink-muted', 'accent'].map((fg): [string, string, number] => [fg, 'accent-soft', 4.5]),
  ['ink', 'danger-soft', 4.5],
  ['danger', 'danger-soft', 4.5],
  ['ink', 'success-soft', 4.5],
  ['success', 'success-soft', 4.5],
  ['ink', 'warning-soft', 4.5],
  ['warning', 'warning-soft', 4.5],
  ['on-accent', 'accent', 4.5],
  ['on-accent', 'accent-strong', 4.5],
  ['ink', 'felt', 4.5],
  ['ink-muted', 'felt', 4.5],
  ['ink', 'card-stock', 4.5],
  ['ink-muted', 'card-stock', 4.5],
  ...[...SURFACES, 'felt'].map((bg): [string, string, number] => ['line-strong', bg, 3]),
  ...[...SURFACES, 'felt', 'accent-soft'].map((bg): [string, string, number] => ['accent', bg, 3]),
];

describe('design tokens', () => {
  it('parses every colour token in both themes', () => {
    expect(tokens.light.size).toBeGreaterThanOrEqual(20);
    expect([...tokens.light.keys()]).toEqual([...tokens.dark.keys()]);
  });

  for (const theme of ['light', 'dark'] as const) {
    it(`meets WCAG AA contrast in the ${theme} theme`, () => {
      const failures: string[] = [];
      const rows: string[] = [];
      for (const [fg, bg, min] of PAIRS) {
        const a = tokens[theme].get(fg);
        const b = tokens[theme].get(bg);
        if (!a || !b) throw new Error(`unknown token ${a ? bg : fg}`);
        const ratio = contrast(a, b);
        rows.push(
          `${theme.padEnd(5)} ${fg.padEnd(13)} on ${bg.padEnd(12)} ${ratio.toFixed(2)} (min ${min})`,
        );
        if (ratio < min) failures.push(rows.at(-1) as string);
      }
      if (process.env.CONTRAST_REPORT) console.log(rows.join('\n'));
      expect(failures).toEqual([]);
    });
  }
});
