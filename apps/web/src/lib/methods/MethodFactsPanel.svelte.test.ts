import { adapters } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { i18n } from '../i18n/index.svelte.js';
import MethodFactsPanel from './MethodFactsPanel.svelte';

afterEach(() => {
  i18n.locale = 'en';
});

type Facts = { adapter: string } & Record<string, unknown>;
const names = ['Rider', 'Clover', 'Ship', 'House'];

/** Lenormand facts as the server sends them, derived by the real adapter: a 3 x 4 layout, card 5 marked. */
function realLenormand(designate = true): Facts {
  const placements = Array.from({ length: 12 }, (_, i) => ({
    role: 'position',
    position_key: `r${Math.floor(i / 4) + 1}c${(i % 4) + 1}`,
    card_ref: `len/${i + 1}`,
    sequence: i + 1,
    card: {
      number: i + 1,
      name: { en: names[i] ?? `Card ${i + 1}`, 'zh-CN': `牌${i + 1}` },
      default_locale: 'en',
    },
    orientation_model: { type: 'none' },
  }));
  if (designate)
    placements.push({
      role: 'significator',
      position_key: null as never,
      card_ref: 'len/5',
      sequence: 20,
      card: { number: 5, name: { en: 'Card 5' }, default_locale: 'en' } as never,
      orientation_model: { type: 'none' },
    });
  const spread = Array.from({ length: 12 }, (_, i) => ({
    key: `r${Math.floor(i / 4) + 1}c${(i % 4) + 1}`,
    order: i + 1,
    row: Math.floor(i / 4) + 1,
    col: (i % 4) + 1,
    house: i + 1,
  }));
  const f = adapters.lenormand.derive({ placements, spread, cast: null, method: null } as never);
  return { adapter: 'lenormand', ...f };
}

const small: Facts = {
  adapter: 'lenormand',
  grid: { rows: 2, cols: 2 },
  cards: [
    {
      position: 'r1c1',
      card_ref: 'a',
      number: 1,
      name: { en: 'Rider' },
      default_locale: 'en',
      row: 1,
      col: 1,
      house: 1,
    },
    {
      position: 'r1c2',
      card_ref: 'b',
      number: 2,
      name: { en: 'Clover' },
      default_locale: 'en',
      row: 1,
      col: 2,
      house: 2,
    },
    {
      position: 'r2c1',
      card_ref: 'c',
      number: 5,
      name: 'Tree',
      default_locale: null,
      row: 2,
      col: 1,
      house: 3,
    },
  ],
  significator: { card_ref: 'c', name: 'Tree', default_locale: null, position: 'r2c1' },
  adjacent: [
    ['r1c1', 'r1c2'],
    ['r1c1', 'r2c1'],
  ],
  diagonal: [['r1c2', 'r2c1']],
  knight: [],
  mirror: {
    centre: { row: 1.5, col: 1.5, source: 'grid_centre' },
    centre_position: null,
    pairs: [['r1c1', 'r2c2']],
  },
  houses: [
    { position: 'r1c1', house: 1, card_ref: 'a', number: 1 },
    { position: 'r2c1', house: 3, card_ref: 'c', number: 5 },
  ],
  own_house: ['r1c1'],
  distances: [{ position: 'r1c1', chebyshev: 1, manhattan: 1 }],
};

const playing: Facts = {
  adapter: 'playing-cards',
  positions: 5,
  suits: [
    { suit: 'hearts', count: 3 },
    { suit: 'spades', count: 1 },
  ],
  colours: [
    { colour: 'red', count: 3 },
    { colour: 'black', count: 1 },
  ],
  jokers: 1,
  courts: 2,
  repeated_ranks: [{ rank: 'k', count: 2, kind: 'pair', suits: ['hearts', 'spades'] }],
  unknown: 0,
  orientations: [],
};
const runes: Facts = {
  adapter: 'runes',
  positions: 3,
  aetts: [
    { aett: 'freyr', count: 2 },
    { aett: 'none', count: 1 },
  ],
  non_reversible: ['elder-futhark/gebo'],
  orientations: [{ key: 'reversed', count: 1 }],
  face_down: 0,
  unknown: 0,
};
const oracle: Facts = {
  adapter: 'oracle',
  positions: 4,
  themes: [{ theme: 'courage', count: 2 }],
  elements: [{ element: 'fire', count: 1 }],
  unknown: 1,
  orientations: [],
};

describe('MethodFactsPanel', () => {
  it('shows small Lenormand facts as captioned tables with row headers', () => {
    render(MethodFactsPanel, { facts: small });
    expect(screen.getByRole('heading', { level: 2, name: 'Method facts' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Derived from the cards you recorded. These are facts about where cards lie, not an interpretation.',
      ),
    ).toBeInTheDocument();
    const adj = screen.getByRole('table', { name: /^Adjacent pairs/ });
    expect(
      within(adj)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['First card', 'Second card']);
    const row = within(adj).getAllByRole('row')[1];
    expect(within(row as HTMLElement).getByRole('rowheader')).toHaveTextContent('r1c1 · Rider');
    expect(row).toHaveTextContent('r1c2 · Clover');
    expect(screen.getByRole('table', { name: /^Significator/ })).toHaveTextContent('Tree');
    // Yes / no in words, not colour; the house table says which card is in its own house.
    const houses = screen.getByRole('table', { name: 'Houses' });
    expect(within(houses).getAllByRole('row')[1]).toHaveTextContent('Yes');
    expect(within(houses).getAllByRole('row')[2]).toHaveTextContent('No');
    expect(screen.getByRole('table', { name: /^Distance/ })).toHaveTextContent('r1c1 · Rider11');
    // Empty lists get no table; the grid-centre note comes with the mirror pairs.
    expect(screen.queryByRole('table', { name: /^Knight/ })).toBeNull();
    expect(
      screen.getByText('Centre: the middle of the grid, at row 1.5, column 1.5.'),
    ).toBeInTheDocument();
    // No table here is long enough to fold.
    expect(document.querySelector('details')).toBeNull();
  });

  it('says so when no significator is designated', () => {
    render(MethodFactsPanel, { facts: { ...small, significator: null, distances: [] } });
    expect(screen.getByText('No significator designated.')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: /^Significator/ })).toBeNull();
  });

  it('folds long pair lists into closed details with the row count', async () => {
    render(MethodFactsPanel, { facts: realLenormand() });
    const folded = [...document.querySelectorAll('details')];
    expect(folded.length).toBeGreaterThan(0);
    expect(folded.every((d) => !d.open)).toBe(true);
    const adjacent = screen.getByText(/^Adjacent pairs .* \(17 rows\)$/);
    expect(adjacent.tagName).toBe('SUMMARY');
    // 12 houses is not more than 12: shown, not folded.
    expect(screen.getByRole('table', { name: 'Houses' }).closest('details')).toBeNull();
    // Card names follow the facts; the table is in the DOM and opens with the summary.
    expect(adjacent.closest('details')).toHaveTextContent('r1c1 · Rider');
    await userEvent.click(adjacent);
    expect(adjacent.closest('details')?.open).toBe(true);
    // The significator was marked, never chosen: its distances are listed.
    expect(screen.getByRole('table', { name: /^Distance/ })).toHaveTextContent('r1c1 · Rider');
  });

  it('shows playing cards, runes and oracle facts', () => {
    const { unmount } = render(MethodFactsPanel, { facts: playing });
    expect(screen.getByRole('table', { name: 'Counts' })).toHaveTextContent('Jokers1');
    expect(screen.getByRole('table', { name: 'Red and black' })).toHaveTextContent('Red3');
    expect(screen.getByRole('table', { name: 'Ranks laid more than once' })).toHaveTextContent(
      'kPair2Hearts, Spades',
    );
    expect(screen.queryByRole('table', { name: 'Orientations' })).toBeNull();
    unmount();

    render(MethodFactsPanel, { facts: runes });
    expect(screen.getByRole('table', { name: 'Aettir' })).toHaveTextContent(
      'No aett (blank rune)1',
    );
    expect(screen.getByRole('table', { name: 'Runes that cannot be reversed' })).toHaveTextContent(
      'elder-futhark/gebo',
    );
    expect(screen.getByRole('table', { name: 'Orientations' })).toHaveTextContent('Reversed1');
  });

  it('names suits, aetts, orientations and runes instead of their keys (deck data first, catalog second, key last)', () => {
    const deck = {
      cards: [{ card_ref: 'elder-futhark/gebo', name: 'Gebo' }],
      suit_names: { hearts: 'Hearts', spades: 'Spades' },
      orientation_labels: { reversed: 'Merkstave' },
    } as never;
    const { unmount } = render(MethodFactsPanel, { facts: playing, deck });
    expect(screen.getByRole('table', { name: 'Suits' })).toHaveTextContent('Hearts3');
    expect(screen.getByRole('table', { name: 'Suits' })).not.toHaveTextContent('hearts');
    unmount();

    render(MethodFactsPanel, {
      facts: {
        ...runes,
        orientations: [
          { key: 'reversed', count: 1 },
          { key: 'odd', count: 1 },
        ],
      },
      deck,
    });
    expect(screen.getByRole('table', { name: 'Aettir' })).toHaveTextContent('Freyr’s aett2');
    expect(screen.getByRole('table', { name: 'Runes that cannot be reversed' })).toHaveTextContent(
      'Gebo',
    );
    expect(
      screen.getByRole('table', { name: 'Runes that cannot be reversed' }),
    ).not.toHaveTextContent('futhark');
    expect(screen.getByRole('table', { name: 'Orientations' })).toHaveTextContent('Merkstave1');
    expect(screen.getByRole('table', { name: 'Orientations' })).toHaveTextContent('odd1'); // unknown key stays
  });

  it('names the same things in Chinese, with and without the deck', () => {
    i18n.locale = 'zh-CN';
    const { unmount } = render(MethodFactsPanel, { facts: playing });
    expect(screen.getByRole('table', { name: '花色' })).toHaveTextContent('红心3');
    expect(screen.getByRole('table', { name: '出现不止一次的点数' })).toHaveTextContent(
      '红心、黑桃'.replace('、', ', '),
    );
    unmount();

    const deck = {
      cards: [{ card_ref: 'elder-futhark/gebo', name: '吉波' }],
      suit_names: {},
      orientation_labels: {},
    } as never;
    render(MethodFactsPanel, { facts: runes, deck });
    expect(screen.getByRole('table', { name: '各组符文（aett）' })).toHaveTextContent(
      '弗雷尔氏族（Freyr）2',
    );
    expect(screen.getByRole('table', { name: '无法逆位的符文' })).toHaveTextContent('吉波');
    expect(screen.getByRole('table', { name: '方向' })).toHaveTextContent('逆位');
  });

  it('shows oracle themes and elements', () => {
    render(MethodFactsPanel, { facts: oracle });
    expect(screen.getByRole('table', { name: 'Themes' })).toHaveTextContent('courage2');
    expect(screen.getByRole('table', { name: 'Elements' })).toHaveTextContent('fire1');
    expect(screen.getByRole('table', { name: 'Counts' })).toHaveTextContent(
      'Not found in the deck data1',
    );
  });

  it.each([
    ['iching', { adapter: 'iching', primary: { number: 1 } }],
    ['tarot', { adapter: 'tarot', suits: [] }],
    ['an unknown adapter', { adapter: 'geomancy', x: 1 }],
    ['no adapter', {}],
    ['null', null],
    ['undefined', undefined],
  ])('renders nothing for %s', (_n, facts) => {
    const { container } = render(MethodFactsPanel, { facts: facts as never });
    expect(container.querySelector('section, table, p, h2')).toBeNull();
  });

  it('survives damaged facts from the server without throwing', () => {
    const { container } = render(MethodFactsPanel, {
      facts: {
        adapter: 'lenormand',
        grid: 'big',
        cards: 3,
        significator: { card_ref: 7 },
        adjacent: [1, ['a'], ['a', 2], ['r1c1', 'r1c2']],
        mirror: { centre: {}, pairs: 'no' },
        houses: [{ house: 'x' }, null, { house: 4, position: 9 }],
        distances: [{ position: 'r1c1' }],
      } as never,
    });
    expect(container.querySelectorAll('table').length).toBeGreaterThan(0);
    render(MethodFactsPanel, {
      facts: {
        adapter: 'runes',
        aetts: [null, 3, { aett: 'x' }],
        non_reversible: [1, null],
      } as never,
    });
    render(MethodFactsPanel, {
      facts: { adapter: 'playing-cards', repeated_ranks: 'x', suits: {} } as never,
    });
    render(MethodFactsPanel, {
      facts: { adapter: 'oracle', themes: [{ theme: 'a', count: 'two' }] } as never,
    });
  });

  it.each(['en', 'zh-CN'] as const)('has no axe violations in %s', async (locale) => {
    i18n.locale = locale;
    for (const facts of [realLenormand(), small, playing, runes, oracle]) {
      const { unmount } = render(MethodFactsPanel, { facts });
      expect(await axeViolations()).toEqual([]);
      unmount();
    }
  });

  it('speaks Chinese: Lenormand terms and card names in the interface language', () => {
    i18n.locale = 'zh-CN';
    render(MethodFactsPanel, { facts: small });
    expect(screen.getByRole('heading', { level: 2, name: '方法事实' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /^相邻牌对/ })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /^镜像牌对/ })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: '宫位' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /^代表牌/ })).toHaveTextContent('Tree');
  });
});
