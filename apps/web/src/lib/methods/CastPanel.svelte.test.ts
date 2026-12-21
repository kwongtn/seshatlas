import { render, screen, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { withIching } from '../../test/iching-settings.js';
import { i18n } from '../i18n/index.svelte.js';
import CastPanel from './CastPanel.svelte';
import { ichingData } from './iching-fixture.js';

afterEach(() => {
  i18n.locale = 'en';
  vi.restoreAllMocks();
});

const cast = { technique: 'three-coin', lines: [6, 7, 8, 9, 7, 7], note: 'About the <b>move</b>' };

describe('CastPanel', () => {
  it("shows the figure, the person's own note as plain text, both hexagrams and the facts", () => {
    const { container } = render(CastPanel, { cast, methodData: ichingData });
    expect(screen.getByRole('heading', { level: 2, name: 'I Ching cast' })).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /^Hexagram figure, top line to bottom: yang; yang;/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('Three coins')).toBeInTheDocument();
    expect(screen.getByText('6, 7, 8, 9, 7, 7')).toBeInTheDocument();
    expect(screen.getByText('About the <b>move</b>')).toBeInTheDocument();
    expect(container.querySelector('b')).toBeNull();

    const primary = screen.getByRole('group', { name: 'Primary hexagram' });
    expect(primary).toHaveTextContent('Hexagram 6');
    expect(primary).toHaveTextContent('讼');
    expect(primary).toHaveTextContent('Sòng');
    expect(primary).toHaveTextContent('Dispute');
    const relating = screen.getByRole('group', { name: 'Relating hexagram' });
    expect(relating).toHaveTextContent('Hexagram 61');
    expect(relating).toHaveTextContent('中孚');

    const derived = screen.getByRole('region', { name: 'Derived facts (not an interpretation)' });
    expect(
      within(derived).getByRole('row', { name: /Lower trigram.*坎.*Water/ }),
    ).toBeInTheDocument();
    expect(
      within(derived).getByRole('row', { name: /Upper trigram.*乾.*Heaven/ }),
    ).toBeInTheDocument();
    expect(within(derived).getByRole('row', { name: /Changing lines 1, 4/ })).toBeInTheDocument();
    const nuclear = screen.getByRole('group', { name: 'Nuclear hexagram' });
    expect(nuclear).toHaveTextContent('Hexagram 37');
  });

  it('shows the three hexagrams in the order the person chose, the relating one only when a line changes', async () => {
    withIching({ hexagram_sequence: ['nuclear', 'relating', 'primary'] });
    const { rerender } = render(CastPanel, { cast, methodData: ichingData });
    const names = () =>
      screen
        .getAllByRole('group')
        .map((g) => document.getElementById(g.getAttribute('aria-labelledby') ?? '')?.textContent)
        .filter(Boolean);
    expect(names()).toEqual(['Nuclear hexagram', 'Relating hexagram', 'Primary hexagram']);
    await rerender({ cast: { ...cast, lines: [7, 7, 8, 8, 7, 7] }, methodData: ichingData });
    expect(names()).toEqual(['Nuclear hexagram', 'Primary hexagram']);
  });

  it('is stacked by default and side by side when the person asks', () => {
    const { container, unmount } = render(CastPanel, { cast, methodData: ichingData });
    expect(container.querySelector('.hexes')).not.toHaveClass('row');
    unmount();
    withIching({ hexagram_flow: 'row' });
    const again = render(CastPanel, { cast, methodData: ichingData });
    expect(again.container.querySelector('.hexes')).toHaveClass('row');
  });

  it('numbers the hexagrams in the order the person chose and says which', () => {
    withIching({ hexagram_order: 'fu-xi' });
    render(CastPanel, { cast, methodData: ichingData });
    // 讼 is King Wen 6; in Shao Yong's Fu Xi order (乾 1 ... 讼 41 ... 坤 64) it is 41
    expect(screen.getByRole('group', { name: 'Primary hexagram' })).toHaveTextContent(
      'Hexagram 41 (Fu Xi order)',
    );
  });

  it('quotes the judgment and the changing lines as labelled traditional-Chinese source text', () => {
    render(CastPanel, { cast, methodData: ichingData });
    const classical = screen.getByRole('region', {
      name: 'Classical text (public domain, from the method pack; not written by Seshatlas)',
    });
    const texts = [...classical.querySelectorAll('p')];
    expect(texts.map((p) => p.getAttribute('lang'))).toEqual(['zh-Hant', 'zh-Hant', 'zh-Hant']);
    expect(texts[0]).toHaveTextContent('訟：有孚');
    expect(texts[1]).toHaveTextContent('初六：不永所事');
    expect(texts[2]).toHaveTextContent('九四：不克訟');
    expect(within(classical).getByText('Changing line 4 (爻辞)')).toBeInTheDocument();
  });

  it('adds the extra line text when all six lines of hexagram 1 change', () => {
    render(CastPanel, {
      cast: { technique: 'dice', lines: [9, 9, 9, 9, 9, 9] },
      methodData: ichingData,
    });
    expect(screen.getByRole('group', { name: 'Primary hexagram' })).toHaveTextContent('Hexagram 1');
    expect(screen.getByText('All six lines changing (用九 / 用六)')).toBeInTheDocument();
    expect(screen.getByText(/^用九/)).toHaveAttribute('lang', 'zh-Hant');
  });

  it('has no relating hexagram or line texts when nothing changes', () => {
    render(CastPanel, {
      cast: { technique: 'dice', lines: [7, 8, 7, 8, 7, 8] },
      methodData: ichingData,
    });
    expect(screen.queryByRole('group', { name: 'Relating hexagram' })).toBeNull();
    expect(screen.getByRole('row', { name: /Changing lines none/ })).toBeInTheDocument();
    const classical = screen.getByRole('region', { name: /^Classical text/ });
    expect(classical.querySelectorAll('p')).toHaveLength(1);
  });

  it('shows only the figure and the raw values when the table is not available', () => {
    render(CastPanel, { cast, methodData: null });
    expect(screen.getByRole('img')).toBeInTheDocument();
    expect(screen.getByText('6, 7, 8, 9, 7, 7')).toBeInTheDocument();
    expect(screen.getByText(/hexagram table is not available/)).toBeInTheDocument();
    expect(screen.queryByText(/^Hexagram \d/)).toBeNull();
    expect(screen.queryByRole('region', { name: /Classical text/ })).toBeNull();
  });

  it('renders nothing for a missing or unusable cast', () => {
    for (const bad of [null, {}, { lines: [6, 7, 8] }, { lines: [6, 7, 8, 9, 7, 5] }]) {
      const { container, unmount } = render(CastPanel, { cast: bad, methodData: ichingData });
      expect(container.querySelector('section')).toBeNull();
      expect(screen.queryByRole('heading')).toBeNull();
      unmount();
    }
  });

  it('is accessible in English and in Chinese', async () => {
    const { unmount } = render(CastPanel, { cast, methodData: ichingData });
    expect(await axeViolations()).toEqual([]);
    unmount();
    i18n.locale = 'zh-CN';
    render(CastPanel, { cast, methodData: ichingData });
    expect(await axeViolations()).toEqual([]);
    expect(screen.getByRole('heading', { level: 2, name: '易经起卦' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '推导出的事实（不是解读）' })).toBeInTheDocument();
    expect(screen.getByText('三枚铜钱')).toBeInTheDocument();
  });
});
