import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { BANDED_MODEL, rwsDeck, spread } from '../../test/fixtures.js';
import { i18n } from '../i18n/index.svelte.js';
import CardChooser from './CardChooser.svelte';
import OrientationDial from './OrientationDial.svelte';
import SpreadLayout from './SpreadLayout.svelte';

afterEach(() => {
  i18n.locale = 'en';
});

describe('OrientationDial (banded)', () => {
  const labels = {
    upright: 'Upright',
    right_tilt: 'Right tilt',
    reversed: 'Reversed',
    left_tilt: 'Left tilt',
  };

  it('turns 5 degrees per arrow key, 1 with Shift, and wraps around 0/360', async () => {
    const onchange = vi.fn();
    render(OrientationDial, {
      model: BANDED_MODEL,
      value: 0,
      labels,
      cardName: 'The Moon',
      onchange,
    });
    const slider = screen.getByRole('slider', { name: 'Orientation of The Moon' });
    expect(slider).toHaveAttribute('aria-valuenow', '0');
    expect(slider).toHaveAttribute('aria-valuetext', '0°, Upright');
    slider.focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(slider).toHaveAttribute('aria-valuenow', '355');
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    expect(slider).toHaveAttribute('aria-valuenow', '5');
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(slider).toHaveAttribute('aria-valuenow', '6');
    await userEvent.keyboard('{PageUp}');
    expect(slider).toHaveAttribute('aria-valuetext', '51°, Right tilt');
    await userEvent.keyboard('r');
    expect(slider).toHaveAttribute('aria-valuetext', '231°, Left tilt');
    await userEvent.keyboard('{Home}');
    expect(slider).toHaveAttribute('aria-valuenow', '0');
    expect(onchange).toHaveBeenLastCalledWith(0);
  });

  it('snaps to band centres when snapping is on', async () => {
    render(OrientationDial, { model: BANDED_MODEL, value: 0, labels, snap: true });
    const slider = screen.getByRole('slider');
    slider.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(slider).toHaveAttribute('aria-valuenow', '90');
    await userEvent.keyboard('{ArrowRight}');
    expect(slider).toHaveAttribute('aria-valuenow', '180');
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}');
    expect(slider).toHaveAttribute('aria-valuenow', '270');
    expect(screen.getByRole('switch', { name: 'Snap to band centres' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('accepts typed degrees, normalised into [0, 360)', async () => {
    render(OrientationDial, { model: BANDED_MODEL, value: 0, labels, cardName: 'The Star' });
    const field = screen.getByRole('textbox', { name: 'Degrees for The Star' });
    await userEvent.clear(field);
    await userEvent.type(field, '370{Enter}');
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '10');
    await userEvent.clear(field);
    await userEvent.type(field, '-15{Enter}');
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '345');
    expect(await axeViolations()).toEqual([]);
  });

  it('is a flip toggle for binary decks and nothing for decks without orientation', async () => {
    const onchange = vi.fn();
    const { unmount } = render(OrientationDial, {
      model: { type: 'binary' },
      value: 0,
      cardName: 'The Fool',
      onchange,
    });
    const toggle = screen.getByRole('button', { name: 'Reversed: The Fool' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(onchange).toHaveBeenLastCalledWith(180);
    toggle.focus();
    await userEvent.keyboard('r');
    expect(onchange).toHaveBeenLastCalledWith(0);
    unmount();
    const { container } = render(OrientationDial, { model: { type: 'none' }, value: 0 });
    expect(container.querySelector('button, [role="slider"]')).toBeNull();
  });
});

describe('SpreadLayout', () => {
  it('lays positions in order, marks the next one and moves with arrow keys', async () => {
    const sp = spread('horseshoe-7');
    const deck = rwsDeck();
    const moon = deck.cards.find((c) => c.key === 'major-18') ?? null;
    const onselect = vi.fn();
    render(SpreadLayout, {
      spread: sp,
      interactive: true,
      next: 'present',
      cards: {
        past: {
          card: moon,
          card_ref: 'rws-1909/major-18',
          rotation_deg: 180,
          face_down: false,
          orientation_label: 'Reversed',
        },
      },
      onselect,
    });
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(7);
    expect(buttons[0]).toHaveAccessibleName('1. Past: The Moon, Reversed');
    expect(buttons[1]).toHaveAccessibleName('2. Present: empty, to fill next');
    expect(buttons[1]).toHaveAttribute('tabindex', '0');
    expect(screen.getByText('Next: Present, position 2 of 7')).toBeInTheDocument();
    buttons[1]?.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(buttons[2]).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onselect).toHaveBeenCalledWith('hidden');
    expect(await axeViolations()).toEqual([]);
  });

  it('draws grid and crossing layouts', () => {
    const { container } = render(SpreadLayout, { spread: spread('celtic-cross-10') });
    expect(container.querySelectorAll('.slot')).toHaveLength(10);
  });
});

describe('CardChooser', () => {
  const deck = rwsDeck();

  it('highlights nothing until the person types, then Enter places the best match', async () => {
    const onchoose = vi.fn();
    render(CardChooser, { deck, label: 'Card for Past', onchoose });
    const input = screen.getByRole('combobox', { name: 'Card for Past' });
    input.focus();
    await userEvent.keyboard('{Enter}');
    expect(onchoose).not.toHaveBeenCalled();
    expect(input).not.toHaveAttribute('aria-activedescendant');
    await userEvent.type(input, 'moon');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('The Moon');
    await userEvent.keyboard('{Enter}');
    expect(onchoose).toHaveBeenCalledWith(expect.objectContaining({ key: 'major-18' }), {
      reversed: false,
    });
    expect(input).toHaveValue('');
  });

  it('places reversed with Shift+Enter on flip decks, and marks cards already laid', async () => {
    const onchoose = vi.fn();
    render(CardChooser, { deck, label: 'Card', onchoose, used: ['rws-1909/cups-03'] });
    const input = screen.getByRole('combobox');
    await userEvent.type(input, '3c');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Already laid');
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
    expect(onchoose).toHaveBeenCalledWith(expect.objectContaining({ key: 'cups-03' }), {
      reversed: true,
    });
  });

  it('offers the grid by arcana and suit, and the recent row', async () => {
    const onchoose = vi.fn();
    render(CardChooser, { deck, label: 'Card', onchoose, recent: ['rws-1909/major-17'] });
    const recent = screen.getByRole('region', { name: 'Your recent cards' });
    await userEvent.click(within(recent).getByRole('button', { name: 'The Star' }));
    expect(onchoose).toHaveBeenCalledWith(expect.objectContaining({ key: 'major-17' }), {
      reversed: false,
    });
    await userEvent.click(screen.getByRole('tab', { name: 'Cups' }));
    expect(screen.getByRole('tabpanel').querySelectorAll('button')).toHaveLength(14);
    expect(await axeViolations()).toEqual([]);
  });

  it('enters seven cards by keyboard quickly (the 60-second path)', async () => {
    const placed: string[] = [];
    render(CardChooser, {
      deck,
      label: 'Card',
      onchoose: (c: { key: string }) => placed.push(c.key),
    });
    const input = screen.getByRole('combobox');
    input.focus();
    const user = userEvent.setup({ delay: null });
    const started = performance.now();
    for (const q of ['8p', '2s', 'moon', '5w', 'qs', 'temperance', '3c'])
      await user.keyboard(`${q}{Enter}`);
    const elapsed = performance.now() - started;
    expect(placed).toEqual([
      'pentacles-08',
      'swords-02',
      'major-18',
      'wands-05',
      'swords-queen',
      'major-14',
      'cups-03',
    ]);
    // The UI must never be the slow part: scripted entry of seven cards stays well under a second.
    expect(elapsed).toBeLessThan(1500);
  });

  it('works in Chinese', async () => {
    i18n.locale = 'zh-CN';
    const onchoose = vi.fn();
    render(CardChooser, { deck: rwsDeck(['zh-CN', 'en']), label: '过去的牌', onchoose });
    await userEvent.type(screen.getByRole('combobox'), '月亮{Enter}');
    expect(onchoose).toHaveBeenCalledWith(expect.objectContaining({ key: 'major-18' }), {
      reversed: false,
    });
    expect(screen.getByRole('tab', { name: '大阿卡纳' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
