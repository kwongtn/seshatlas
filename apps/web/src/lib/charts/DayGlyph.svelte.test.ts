// One day-sign picture: decoration beside the sign's name, a fixed square, hidden when it does not load, inverted in the dark theme
// only for a one-colour set.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import DayGlyph from './DayGlyph.svelte';
import { BUILTIN_GLYPH_SET, type GlyphChoice, glyphChoice } from './glyph-sets.svelte.js';

const builtin = glyphChoice(null, null) as GlyphChoice;
const coloured: GlyphChoice = {
  ...BUILTIN_GLYPH_SET,
  monochrome: false,
  attribution: null,
  src: builtin.src,
};
const img = () => document.querySelector('img') as HTMLImageElement;

describe('DayGlyph', () => {
  it('is an image with no alt text, hidden from assistive technology, in a fixed square that loads lazily', async () => {
    render(DayGlyph, { set: builtin, glyph: 'tzolkin-ajaw' });
    const i = img();
    expect(i).toHaveAttribute('src', '/glyphs/mesoamerican-daysign/tzolkin-ajaw.svg');
    expect(i).toHaveAttribute('alt', '');
    expect(i).toHaveAttribute('aria-hidden', 'true');
    expect(i).toHaveAttribute('loading', 'lazy');
    expect(i).toHaveAttribute('decoding', 'async');
    expect(i).toHaveAttribute('width', '32');
    expect(i).toHaveAttribute('height', '32');
    expect(screen.queryByRole('img')).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it('marks a one-colour set (the dark theme inverts it) and leaves a coloured one alone', () => {
    const a = render(DayGlyph, { set: builtin, glyph: 'tzolkin-imix' });
    expect(img()).toHaveClass('mono');
    a.unmount();
    render(DayGlyph, { set: coloured, glyph: 'tzolkin-imix' });
    expect(img()).not.toHaveClass('mono');
  });

  it('inverts a one-colour set in the dark theme, whether the theme is automatic or chosen, and never in the light one', () => {
    // jsdom evaluates no media query: the rules are read from the source, so a change to them fails here.
    const css = readFileSync(join(import.meta.dirname, 'DayGlyph.svelte'), 'utf8');
    expect(css).toMatch(
      /@media \(prefers-color-scheme: dark\) \{\s*:global\(:root:not\(\[data-theme='light'\]\)\) \.mono \{\s*filter: invert\(1\);/,
    );
    expect(css).toMatch(/:global\(:root\[data-theme='dark'\]\) \.mono \{\s*filter: invert\(1\);/);
    expect(css).not.toMatch(/data-theme='light'\]\) \.mono/);
  });

  it('hides itself when the picture does not load, and draws again for another picture', async () => {
    const { rerender } = render(DayGlyph, { set: builtin, glyph: 'tzolkin-kan' });
    await fireEvent.error(img());
    expect(document.querySelector('img')).toBeNull();
    await rerender({ set: builtin, glyph: 'tzolkin-kib' });
    expect(img()).toHaveAttribute('src', '/glyphs/mesoamerican-daysign/tzolkin-kib.svg');
  });

  it('draws nothing for a key that is not a plain key', () => {
    render(DayGlyph, { set: builtin, glyph: '../../api/settings' });
    expect(document.querySelector('img')).toBeNull();
  });
});
