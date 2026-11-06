// The generic interactive picture (ADR-0068): one tab stop with a roving tabindex, pin and clear, lit and dim through
// `links`, the live line, the tooltip, layer toggles that survive a blocked storage, zoom, the caller's navigator, the
// skip link, and axe in light and dark. Nothing is pinned until the person pins it.
import { fireEvent, render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import type { Direction } from './figure.js';
import { demo } from './figure-demo.js';
import SceneFigure from './SceneFigure.svelte';

beforeEach(async () => {
  localStorage.clear();
  document.body.innerHTML = '';
  await setUiLocale('en');
});
afterEach(() => vi.restoreAllMocks());

const MARKS = [
  { key: 'p.a', label: 'Cell A: first row' },
  { key: 'p.b', label: 'Cell B: second row' },
  { key: 'p.c', label: 'Cell C: third row' },
];
/** The demo navigator: Right and Left walk the cells in order, Home is the first. */
const ORDER = ['p.a', 'p.b', 'p.c'];
const walk = vi.fn((key: string, d: Direction) => {
  const i = ORDER.indexOf(key);
  if (d === 'Home') return 'p.a';
  if (d === 'Right') return ORDER[Math.min(i + 1, 2)] as string;
  if (d === 'Left') return ORDER[Math.max(i - 1, 0)] as string;
  return key;
});

function show(extra: Record<string, unknown> = {}) {
  walk.mockClear();
  document.body.insertAdjacentHTML(
    'beforeend',
    '<table id="twin"><caption>Twin</caption><tr><td>x</td></tr></table>',
  );
  return render(SceneFigure, {
    scene: demo(),
    caption: 'Demo picture: the same numbers as the table.',
    tableId: 'twin',
    marks: MARKS,
    navigate: walk,
    storageKey: 'demo',
    layers: [{ name: 'flying', label: 'Joining lines', on: true }],
    ...extra,
  });
}
const mark = (name: RegExp | string) => screen.getByRole('button', { name });
const marksOf = () => screen.getAllByRole('button', { name: /^Cell / });
const classOf = (key: string) =>
  document.querySelector(`[data-key="${key}"]`)?.getAttribute('class') ?? '';

describe('the figure', () => {
  it('has a visible caption, a skip link to the table and one tab stop over the marks', async () => {
    show();
    expect(screen.getByText('Demo picture: the same numbers as the table.').tagName).toBe(
      'FIGCAPTION',
    );
    const skip = screen.getByRole('link', { name: 'Skip to the table' });
    expect(skip).toHaveAttribute('href', '#twin');
    await userEvent.click(skip);
    expect(document.activeElement).toBe(document.getElementById('twin'));
    expect(marksOf()).toHaveLength(3);
    expect(marksOf().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(marksOf().map((m) => m.getAttribute('aria-label'))).toEqual(MARKS.map((m) => m.label));
  });

  it('enters on the first mark with Tab and moves the one tab stop with the arrows (the caller decides where)', async () => {
    show();
    await userEvent.tab(); // the skip link
    await userEvent.tab();
    // The zoom buttons come first, then the one tab stop of the picture.
    while (
      document.activeElement?.getAttribute('role') !== 'button' ||
      !marksOf().includes(document.activeElement as HTMLElement)
    )
      await userEvent.tab();
    expect(document.activeElement).toBe(mark(/^Cell A/));
    await userEvent.keyboard('{ArrowRight}');
    expect(walk).toHaveBeenLastCalledWith('p.a', 'Right');
    expect(document.activeElement).toBe(mark(/^Cell B/));
    expect(mark(/^Cell B/)).toHaveAttribute('tabindex', '0');
    expect(mark(/^Cell A/)).toHaveAttribute('tabindex', '-1');
    expect(marksOf().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    expect(document.activeElement).toBe(mark(/^Cell C/)); // the navigator returned the same key at the end: stay
    await userEvent.keyboard('{Home}');
    expect(walk).toHaveBeenLastCalledWith('p.c', 'Home');
    expect(document.activeElement).toBe(mark(/^Cell A/));
    await userEvent.keyboard('{End}{ArrowUp}{ArrowDown}');
    expect(walk.mock.calls.map((c) => c[1]).slice(-3)).toEqual(['End', 'Up', 'Down']);
    expect(document.activeElement).toBe(mark(/^Cell A/));
  });

  it('ignores a key with a modifier (Alt+Left is the browser back) and a key that is not an arrow', async () => {
    show();
    mark(/^Cell A/).focus();
    await userEvent.keyboard('{Alt>}{ArrowRight}{/Alt}a{PageDown}');
    expect(walk).not.toHaveBeenCalled();
  });

  it('does not follow a navigator that leads to a key it was not given', async () => {
    show({ navigate: () => 'p.zzz' });
    mark(/^Cell A/).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(mark(/^Cell A/));
  });

  it('pins nothing by default: no pressed mark, no lit, no dim, an empty live line', () => {
    show();
    for (const m of marksOf()) expect(m).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelectorAll('.lit, .dim')).toHaveLength(0);
    expect(screen.getByText('', { selector: '[aria-live="polite"]' })).toBeInTheDocument();
  });

  it('pins with Enter, lights the mark and what it links to, dims the rest, and says so in the live line', async () => {
    show();
    mark(/^Cell A/).focus();
    await userEvent.keyboard('{Enter}');
    expect(mark(/^Cell A/)).toHaveAttribute('aria-pressed', 'true');
    expect(mark(/^Cell B/)).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent(
      'Pinned: Cell A: first row',
    );
    for (const k of ['p.a', 'p.a.frame', 'p.a.name', 'p.b', 'p.b.frame', 's.one', 's.one.name'])
      expect(classOf(k), k).toContain('lit');
    for (const k of ['p.c', 'p.c.frame', 'p.c.name', 's.two', 'f.line'])
      expect(classOf(k), k).toContain('dim');
    expect(classOf('p.c')).not.toContain('lit');
  });

  it('Space pins and a second press unpins; Esc clears; a click on the background clears', async () => {
    show();
    mark(/^Cell B/).focus();
    await userEvent.keyboard(' ');
    expect(mark(/^Cell B/)).toHaveAttribute('aria-pressed', 'true');
    await userEvent.keyboard(' ');
    expect(mark(/^Cell B/)).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('Selection cleared.');

    await userEvent.keyboard('{Enter}');
    expect(mark(/^Cell B/)).toHaveAttribute('aria-pressed', 'true');
    await userEvent.keyboard('{Escape}');
    expect(marksOf().every((m) => m.getAttribute('aria-pressed') === 'false')).toBe(true);
    expect(document.querySelectorAll('.dim')).toHaveLength(0);

    await userEvent.click(mark(/^Cell C/));
    expect(mark(/^Cell C/)).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(document.querySelector('svg') as Element);
    expect(mark(/^Cell C/)).toHaveAttribute('aria-pressed', 'false');
  });

  it('previews on hover and on focus when nothing is pinned, and a pin is not overridden by either', async () => {
    show();
    await userEvent.hover(mark(/^Cell A/));
    expect(classOf('p.a')).toContain('lit');
    expect(classOf('p.c')).toContain('dim');
    expect(mark(/^Cell A/)).toHaveAttribute('aria-pressed', 'false');
    await userEvent.unhover(mark(/^Cell A/));
    expect(document.querySelectorAll('.lit, .dim')).toHaveLength(0); // the preview ends with the pointer

    await userEvent.click(mark(/^Cell C/)); // pinned C
    await userEvent.hover(mark(/^Cell A/));
    expect(classOf('p.c')).toContain('lit');
    expect(classOf('p.a')).toContain('dim');
    await userEvent.unhover(mark(/^Cell A/));
    expect(classOf('p.c')).toContain('lit');
  });

  it('shows the row text as a tooltip on hover and on focus, and Esc dismisses it', async () => {
    show();
    const tip = () => document.querySelector('.tip');
    expect(tip()).toBeNull();
    await userEvent.hover(mark(/^Cell B/));
    expect(tip()).toHaveTextContent('Cell B: second row');
    expect(tip()).toHaveAttribute('aria-hidden', 'true');
    await userEvent.unhover(mark(/^Cell B/));
    expect(tip()).toBeNull();
    mark(/^Cell C/).focus();
    await tick();
    expect(tip()).toHaveTextContent('Cell C: third row');
    await userEvent.keyboard('{Escape}');
    expect(tip()).toBeNull();
  });

  it('lights what the caller adds (also) when a mark is active', async () => {
    show({ also: (key: string) => (key === 'p.c' ? ['f.line'] : []) });
    await userEvent.click(mark(/^Cell C/));
    expect(classOf('f.line')).toContain('lit');
    expect(classOf('f.line.mark')).toContain('lit');
    expect(classOf('p.a')).toContain('dim');
  });

  it('starts with the pinned key it is given (the caller binds it to draw for it)', () => {
    show({ pinned: 'p.b' });
    expect(mark(/^Cell B/)).toHaveAttribute('aria-pressed', 'true');
    expect(classOf('p.b')).toContain('lit');
  });
});

describe('layers and zoom', () => {
  it('toggles a layer with a real labelled checkbox: hidden on the group, remembered on this device', async () => {
    const view = show();
    const box = screen.getByRole('checkbox', { name: 'Joining lines' });
    expect(box).toBeChecked();
    const layer = () => document.querySelector('[data-layer="flying"]') as Element;
    expect(layer()).not.toHaveAttribute('hidden');
    await userEvent.click(box);
    expect(layer()).toHaveAttribute('hidden');
    expect(layer()).toHaveAttribute('display', 'none');
    expect(JSON.parse(localStorage.getItem('seshatlas.charts.demo.layers') ?? '{}')).toEqual({
      flying: false,
    });
    view.unmount();
    show();
    expect(screen.getByRole('checkbox', { name: 'Joining lines' })).not.toBeChecked();
    expect(document.querySelector('[data-layer="flying"]')).toHaveAttribute('hidden');
  });

  it('a layer that starts off (on: false) starts hidden', () => {
    show({ layers: [{ name: 'flying', label: 'Joining lines', on: false }] });
    expect(screen.getByRole('checkbox', { name: 'Joining lines' })).not.toBeChecked();
    expect(document.querySelector('[data-layer="flying"]')).toHaveAttribute('hidden');
  });

  it('draws and toggles when storage is blocked, and ignores junk in it', async () => {
    localStorage.setItem('seshatlas.charts.demo.layers', '{"flying": "maybe", "x": 3');
    show();
    expect(screen.getByRole('checkbox', { name: 'Joining lines' })).toBeChecked();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    document.body.innerHTML = '';
    show();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Joining lines' }));
    expect(document.querySelector('[data-layer="flying"]')).toHaveAttribute('hidden');
  });

  it('has no layer box when there are no layers to switch', () => {
    show({ layers: [] });
    expect(screen.queryByRole('group', { name: 'Layers' })).toBeNull();
  });

  it('zooms between 1x and 2x with buttons; the container scrolls, nothing takes the wheel', async () => {
    show();
    const stage = document.querySelector('.stage') as Element;
    const one = screen.getByRole('button', { name: '1×' });
    const two = screen.getByRole('button', { name: '2×' });
    expect(one).toHaveAttribute('aria-pressed', 'true');
    expect(stage).toHaveClass('z1');
    await userEvent.click(two);
    expect(two).toHaveAttribute('aria-pressed', 'true');
    expect(one).toHaveAttribute('aria-pressed', 'false');
    expect(stage).toHaveClass('z2');
    expect(stage.closest('[role="region"]')).toHaveAttribute(
      'aria-label',
      expect.stringMatching(/Demo picture/),
    );
    const wheel = new WheelEvent('wheel', { deltaY: 100, cancelable: true, bubbles: true });
    stage.dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(false);
    await fireEvent.click(one);
    expect(stage).toHaveClass('z1');
  });
});

describe('words, the picture as a whole, and the pledges', () => {
  it('writes the keyboard help and the note, and no single-letter shortcut exists', async () => {
    show({ note: 'A calculation, not an interpretation.' });
    expect(screen.getByText(/Tab enters the picture/)).toBeInTheDocument();
    expect(screen.getByText('A calculation, not an interpretation.')).toBeInTheDocument();
    mark(/^Cell A/).focus();
    await userEvent.keyboard('pxzabc');
    expect(marksOf().every((m) => m.getAttribute('aria-pressed') === 'false')).toBe(true);
  });

  it('is a labelled group for assistive technology (the marks are inside), not an image', () => {
    show();
    const svg = document.querySelector('svg.scene') as Element;
    expect(svg).toHaveAttribute('role', 'group');
    expect(svg).not.toHaveAttribute('aria-hidden');
    expect(svg.getAttribute('aria-labelledby')).toBe(`${svg.querySelector('title')?.id}`);
    expect(svg.getAttribute('aria-describedby')).toBe(`${svg.querySelector('desc')?.id}`);
  });

  it('is written in Chinese in a Chinese interface', async () => {
    await setUiLocale('zh-CN');
    show();
    expect(screen.getByRole('link', { name: '跳到表格' })).toBeInTheDocument();
    mark(/^Cell A/).focus();
    await userEvent.keyboard('{Enter}');
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent(
      '已固定：Cell A: first row',
    );
  });

  it.each(['light', 'dark'])(
    'has no axe violations in %s, idle and with a mark pinned',
    async (theme) => {
      document.documentElement.dataset.theme = theme;
      try {
        show();
        expect(await axeViolations()).toEqual([]);
        await userEvent.click(mark(/^Cell A/));
        expect(await axeViolations()).toEqual([]);
      } finally {
        delete document.documentElement.dataset.theme;
      }
    },
  );
});
