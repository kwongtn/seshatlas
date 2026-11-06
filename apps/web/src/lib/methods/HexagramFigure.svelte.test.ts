import { render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { i18n } from '../i18n/index.svelte.js';
import HexagramFigure from './HexagramFigure.svelte';

afterEach(() => {
  i18n.locale = 'en';
});

describe('HexagramFigure', () => {
  it('lists the lines top to bottom in words, changing ones marked, unset ones named', () => {
    render(HexagramFigure, { lines: [7, 8, 9, 6, null, 1] });
    expect(screen.getByRole('img')).toHaveAccessibleName(
      'Hexagram figure, top line to bottom: yang; not set; yin, changing; yang, changing; yin; yang',
    );
  });

  it('marks changing lines with a ring or a cross, not by colour alone', () => {
    const { container } = render(HexagramFigure, { lines: [9, 6, 7, 8, null, 1] });
    expect(container.querySelectorAll('circle.ring')).toHaveLength(1);
    expect(container.querySelectorAll('path.cross')).toHaveLength(1);
    expect(container.querySelectorAll('rect.unset')).toHaveLength(1);
  });

  it('draws the top line at the top', () => {
    const { container } = render(HexagramFigure, { lines: [7, 8, 8, 8, 8, 8] });
    // Line 1 (yang, one wide bar) is the lowest rect; the five yin lines above it are split in two.
    const ys = [...container.querySelectorAll('rect')].map((r) => Number(r.getAttribute('y')));
    const widest = container.querySelector('rect[width="120"]');
    expect(Number(widest?.getAttribute('y'))).toBe(Math.max(...ys));
  });

  it('can be decorative, take a custom name, and be read in Chinese', async () => {
    const { container, rerender } = render(HexagramFigure, { lines: [7, 8], decorative: true });
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('img')).toBeNull();
    await rerender({ lines: [7, 8], decorative: false, label: 'My figure' });
    expect(screen.getByRole('img', { name: 'My figure' })).toBeInTheDocument();
    await rerender({ lines: [9, 8], decorative: false, label: undefined });
    i18n.locale = 'zh-CN';
    expect(
      await screen.findByRole('img', { name: '卦象，由上爻到下爻：阴；阳（变）' }),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
