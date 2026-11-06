import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { gridSpread, lenormandDeck, playingDeck, runesDeck } from '../../test/fixtures-m5.js';
import { i18n } from '../i18n/index.svelte.js';
import CardChooser from './CardChooser.svelte';
import CardFace from './CardFace.svelte';
import { cardHint, faceText, insetMark } from './card-text.js';
import { houseNamer, positionName } from './position-label.js';
import SpreadLayout, { type LaidCard } from './SpreadLayout.svelte';

afterEach(() => {
  i18n.locale = 'en';
});

const lenormand = lenormandDeck();
const card = (deck: typeof lenormand, key: string) => {
  const c = deck.cards.find((x) => x.key === key);
  if (!c) throw new Error(key);
  return c;
};

describe('text card faces', () => {
  it('shows the Lenormand number, name and playing-card inset', () => {
    expect(faceText(card(lenormand, '01'))).toMatchObject({
      kind: 'lenormand',
      corner: '1',
      name: 'Rider',
      foot: '9♥',
    });
    expect(insetMark('diamonds-k')).toBe('K♦');
    expect(insetMark('nonsense')).toBeNull();
    expect(cardHint(card(lenormand, '12'))).toBe('12 · 7♦');
  });

  it('shows a playing card as rank, suit symbol and the suit in words', () => {
    const f = faceText(card(playingDeck(), 'spades-q'));
    expect(f).toMatchObject({ kind: 'playing', corner: 'Q', glyph: '♠', foot: 'Spades' });
    expect(faceText(card(playingDeck(), 'joker-red'))).toMatchObject({
      kind: 'playing',
      glyph: '★',
    });
  });

  it('shows a rune glyph and its name', () => {
    expect(faceText(card(runesDeck(), 'fehu'))).toMatchObject({
      kind: 'rune',
      glyph: 'ᚠ',
      name: 'Fehu',
    });
    expect(cardHint(card(runesDeck(), 'fehu'))).toBe('ᚠ f');
  });

  it('renders the face as text with no image and follows the interface language', async () => {
    i18n.locale = 'zh-CN';
    const { container } = render(CardFace, {
      card: card(playingDeck(['zh-CN']), 'hearts-7'),
      width: 96,
    });
    expect(container.textContent).toContain('7');
    expect(container.textContent).toContain('♥');
    expect(container.textContent).toContain('红心');
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('position names', () => {
  it('names Grand Tableau cells as houses, with the Lenormand card of that number', () => {
    const spread = gridSpread('grand-tableau-9x4');
    const names = houseNamer(lenormand);
    const p12 = spread.positions.find((p) => p.house === 12);
    expect(p12 && positionName(p12, names)).toBe('House 12, Birds');
    expect(p12 && positionName(p12, undefined)).toBe('House 12');
  });

  it('names a listed position by its label and a bare grid cell by row and column', () => {
    const box = gridSpread('lenormand-box-9');
    expect(positionName(box.positions.find((p) => p.key === 'r2c2') as never)).toBe('Focus');
    expect(positionName(box.positions.find((p) => p.key === 'r1c3') as never)).toBe(
      'Row 1, column 3',
    );
  });
});

function laid(deck: typeof lenormand, refs: Record<string, string>): Record<string, LaidCard> {
  return Object.fromEntries(
    Object.entries(refs).map(([pos, key]) => {
      const c = card(deck, key);
      return [pos, { card: c, card_ref: c.card_ref, rotation_deg: 0, face_down: false }];
    }),
  );
}

describe('grid spreads', () => {
  it('draws the 3x3 box with the cards typed in, readable by a screen reader', async () => {
    const spread = gridSpread('lenormand-box-9');
    const { container } = render(SpreadLayout, {
      spread,
      cards: laid(lenormand, { r1c1: '03', r2c2: '01' }),
      next: 'r1c2',
      interactive: true,
      label: 'Box: positions',
    });
    expect(screen.getByRole('button', { name: /Ship/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Focus: Rider/ })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Row 1, column 2: empty, to fill next/ }),
    ).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('names Grand Tableau cells "House 12, Birds, empty" and "House 1, Rider, filled with Ship"', () => {
    const spread = gridSpread('grand-tableau-9x4');
    render(SpreadLayout, {
      spread,
      cards: laid(lenormand, { r1c1: '03' }),
      interactive: true,
      houseName: houseNamer(lenormand) as (n: number) => string | undefined,
    });
    expect(screen.getByRole('button', { name: 'House 1, Rider: Ship' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'House 12, Birds: empty' })).toBeInTheDocument();
  });

  it('paints a typeset face outside the button, so the name cannot disagree with visible text (WCAG 2.5.3)', () => {
    const { container } = render(SpreadLayout, {
      spread: gridSpread('lenormand-box-9'),
      cards: laid(lenormand, { r1c1: '03' }),
      interactive: true,
    });
    const button = screen.getByRole('button', { name: /Ship/ });
    expect(button.querySelector('text.name, text.corner, text.foot')).toBeNull();
    const face = container.querySelector('g.drawn');
    expect(face).toHaveAttribute('aria-hidden', 'true');
    expect(face).toHaveTextContent('Ship');
  });

  it('the chooser tiles are named by their visible caption, with the already-laid note for a laid card', () => {
    const deck = playingDeck();
    const first = deck.cards[0] as (typeof deck.cards)[number];
    render(CardChooser, { deck, label: 'Card', used: [first.card_ref], onchoose: () => {} });
    const tile = screen.getByRole('button', { name: `${first.name} (Already laid)` });
    expect(tile).not.toHaveAttribute('aria-label');
    expect(screen.getByRole('button', { name: deck.cards[1]?.name ?? '' })).not.toHaveAttribute(
      'aria-label',
    );
  });

  it('scrolls the 9x4 inside its own region, never the page, and keeps all 36 cells', () => {
    const spread = gridSpread('grand-tableau-9x4');
    const { container } = render(SpreadLayout, { spread, interactive: true });
    const region = screen.getByRole('region', { name: /scrolls sideways/ });
    expect(within(region).getAllByRole('button')).toHaveLength(36);
    expect(container.querySelector('svg')?.style.minWidth).toBeTruthy();
  });

  it('moves with the arrow keys along rows and columns, and Home/End in reading order', async () => {
    const spread = gridSpread('lenormand-box-9');
    render(SpreadLayout, { spread, interactive: true });
    const user = userEvent.setup({ delay: null });
    const first = screen.getAllByRole('button')[0] as HTMLElement;
    first.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getAllByRole('button')[1]).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getAllByRole('button')[4]).toHaveFocus();
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(screen.getAllByRole('button')[1]).toHaveFocus(); // the top edge stays put
    await user.keyboard('{End}');
    expect(screen.getAllByRole('button')[8]).toHaveFocus();
  });

  it('is axe clean in zh-CN', async () => {
    i18n.locale = 'zh-CN';
    const { container } = render(SpreadLayout, {
      spread: gridSpread('grand-tableau-9x4', { chain: ['zh-CN'] }),
      cards: laid(lenormandDeck(['zh-CN']), { r1c1: '03' }),
      interactive: true,
    });
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('chooser for decks without images', () => {
  it('takes a Lenormand number and tells the person the typed forms', async () => {
    const picked: string[] = [];
    render(CardChooser, {
      deck: lenormand,
      label: 'Card for Past',
      onchoose: (c: { name: string }) => picked.push(c.name),
    });
    const input = screen.getByRole('combobox', { name: 'Card for Past' });
    expect(input).toHaveAttribute('placeholder', expect.stringContaining('9h'));
    const user = userEvent.setup({ delay: null });
    await user.type(input, '12{Enter}');
    await user.type(input, '9h{Enter}');
    await user.type(input, '99{Enter}'); // unknown: nothing is picked for the person
    expect(picked).toEqual(['Birds', 'Rider']);
  });

  it('places a rune upright, and never reversed when it is symmetric', async () => {
    const picked: [string, boolean][] = [];
    render(CardChooser, {
      deck: runesDeck(),
      label: 'Rune',
      onchoose: (c: { name: string }, o: { reversed: boolean }) =>
        picked.push([c.name, o.reversed]),
    });
    const user = userEvent.setup({ delay: null });
    const input = screen.getByRole('combobox', { name: 'Rune' });
    await user.type(input, 'fehu{Shift>}{Enter}{/Shift}');
    await user.type(input, 'gebo{Shift>}{Enter}{/Shift}');
    expect(picked).toEqual([
      ['Fehu', true],
      ['Gebo', false],
    ]);
  });

  it('offers the runes by aett and the playing cards by suit in the grid, axe clean', async () => {
    const { container, unmount } = render(CardChooser, {
      deck: runesDeck(),
      label: 'Rune',
      onchoose: () => {},
    });
    const tabs = screen.getAllByRole('tab').map((t) => t.textContent ?? '');
    expect(tabs).toHaveLength(4);
    expect(tabs.slice(0, 3).map((x) => x.match(/Freyr|Hagal|Tyr/)?.[0])).toEqual([
      'Freyr',
      'Hagal',
      'Tyr',
    ]);
    expect(await axeViolations(container)).toEqual([]);
    unmount();
    const r = render(CardChooser, { deck: playingDeck(), label: 'Card', onchoose: () => {} });
    expect(screen.getAllByRole('tab').map((t) => t.textContent?.trim())).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Hearts'),
        expect.stringContaining('Jokers'),
      ]),
    );
    expect(await axeViolations(r.container)).toEqual([]);
  });
});
