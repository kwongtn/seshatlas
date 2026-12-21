// <Hint> (ADR-0078): draws nothing while Beginner mode is off or when a term is unknown, and otherwise is a toggletip.
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { createRawSnippet } from 'svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import { catalogs } from '../i18n/catalogs.js';
import { i18n } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import Hint from './Hint.svelte';
import { termTiers } from './resolve.js';

installPopover();

async function mode(on: boolean | undefined) {
  installFakeApi({
    'GET /api/settings': () => fx.settings(on === undefined ? {} : { beginner_mode: on }),
  });
  await settings.load(true);
}
const open = (name: RegExp | string) => screen.findByRole('button', { name });
const popover = (term: string) =>
  document.getElementById(
    (document.querySelector(`[data-hint="${term}"]`) as HTMLElement).getAttribute(
      'aria-controls',
    ) ?? '',
  ) as HTMLElement;

beforeEach(() => settings.reset());
afterEach(() => {
  cleanup();
  resetPopovers();
  i18n.locale = 'en';
});

// Runs first on purpose: the catalog area is a module-level cache, so "was never fetched" can only be seen before a test
// turns the mode on.
describe('with Beginner mode off', () => {
  it('draws nothing and does not fetch the texts, whether the setting is false or absent', async () => {
    for (const setting of [false, undefined]) {
      await mode(setting);
      const { container, unmount } = render(Hint, { term: 'app:bundle' });
      await new Promise((r) => setTimeout(r, 20));
      expect(container.querySelector('[data-hint]')).toBeNull();
      expect(container.querySelector('[role="status"]')).toBeNull();
      expect('help.app.bundle.short' in catalogs.en, 'the help area was not loaded').toBe(false);
      unmount();
    }
  });
});

describe('with Beginner mode on', () => {
  beforeEach(() => mode(true));

  it('draws nothing for a term nobody knows, even once the texts have arrived', async () => {
    const unknown = render(Hint, { term: 'app:no-such-term' });
    const elsewhere = render(Hint, { term: 'tarot:arcana' }); // another scope: no tier knows it yet
    render(Hint, { term: 'app:bundle' }); // this one brings the texts
    await open('About Bundle');
    expect(unknown.container.querySelector('[data-hint]')).toBeNull();
    expect(elsewhere.container.querySelector('[data-hint]')).toBeNull();
    expect(document.querySelectorAll('[data-hint]')).toHaveLength(1);
  });

  it('is a button named "About {term}" that opens on click and closes on a second click', async () => {
    const user = userEvent.setup({ delay: null });
    render(Hint, { term: 'app:bundle' });
    const button = await open('About Bundle');
    expect(button).toHaveAttribute('data-hint', 'app:bundle');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveAttribute('aria-controls', popover('app:bundle').id);
    expect(button).not.toHaveAttribute('title'); // no HTML title

    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const pop = popover('app:bundle');
    expect(pop).toHaveAttribute('popover', 'auto');
    expect(pop).toHaveAttribute('data-popover-open');
    expect(pop).toHaveTextContent(/The text Seshatlas puts together from a reading/);
    expect(pop).toHaveTextContent('From the app. Explains a term, not a reading of your cards.');
    expect(button, 'focus stays on the button').toHaveFocus();

    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(pop).not.toHaveAttribute('data-popover-open');
  });

  it('is not opened by hover or by focus', async () => {
    const user = userEvent.setup({ delay: null });
    render(Hint, { term: 'app:scope' });
    const button = await open('About Permission (scope)');
    await user.hover(button);
    await user.tab();
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(popover('app:scope')).not.toHaveAttribute('data-popover-open');
  });

  it('opens with Enter and with Space, and closes with Esc while focus stays on the button', async () => {
    const user = userEvent.setup({ delay: null });
    render(Hint, { term: 'app:pending' });
    const button = await open('About Pending');
    await user.tab();
    expect(button).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
    await user.keyboard(' ');
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
  });

  it('closes on a click outside', async () => {
    const user = userEvent.setup({ delay: null });
    render(Hint, { term: 'app:pending' });
    const button = await open('About Pending');
    await user.click(button);
    await user.click(document.body);
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps one popover open at a time', async () => {
    const user = userEvent.setup({ delay: null });
    render(Hint, { term: 'app:bundle' });
    render(Hint, { term: 'app:redaction' });
    const first = await open('About Bundle');
    const second = await open('About Redaction');
    await user.click(first);
    expect(first).toHaveAttribute('aria-expanded', 'true');
    await user.click(second);
    expect(second).toHaveAttribute('aria-expanded', 'true');
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(document.querySelectorAll('[aria-expanded="true"][data-hint]')).toHaveLength(1);
  });

  it('writes the text to a status region when it opens, and empties it when it closes', async () => {
    const user = userEvent.setup({ delay: null });
    const { container } = render(Hint, { term: 'app:export-record' });
    const button = await open('About Export record');
    const status = container.querySelector('[role="status"]') as HTMLElement;
    expect(status).toHaveClass('visually-hidden');
    expect(status.textContent).toBe('');
    await user.click(button);
    expect(status).toHaveTextContent(
      /^Export record\. A note the app keeps each time a bundle leaves/,
    );
    await user.keyboard('{Escape}');
    expect(status.textContent).toBe('');
  });

  it('shows the short text first and the body under "More", as elements, never as HTML', async () => {
    const user = userEvent.setup({ delay: null });
    render(Hint, { term: 'app:bundle' });
    const button = await open('About Bundle');
    await user.click(button);
    const pop = popover('app:bundle');
    expect(pop.querySelector('strong')).toBeNull();
    const more = await screen.findByRole('button', { name: 'More' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    await user.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    expect(more).toHaveAccessibleName('Less');
    expect(more.textContent?.trim()).toBe(''); // open, it is a divider with no visible text
    const body = screen.getByRole('region', { name: 'More about Bundle' });
    expect(body).toHaveAttribute('tabindex', '0'); // a region that scrolls is reachable by keyboard
    // The Markdown reader is fetched when a body is first opened.
    await waitFor(() =>
      expect(body.querySelector('strong')).toHaveTextContent('each export is recorded'),
    );
    expect(button).toHaveAttribute('aria-expanded', 'true'); // still open
    await user.click(screen.getByRole('button', { name: 'Less' }));
    expect(more).toHaveAccessibleName('More');
    expect(screen.queryByRole('region', { name: 'More about Bundle' })).toBeNull();
  });

  it('the Close button hides it', async () => {
    const user = userEvent.setup({ delay: null });
    render(Hint, { term: 'app:bundle' });
    const button = await open('About Bundle');
    await user.click(button);
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('names the button after `label` when the words beside it differ', async () => {
    render(Hint, { term: 'app:redaction', label: 'Names in exports' });
    expect(await open('About Names in exports')).toHaveAttribute('data-hint', 'app:redaction');
  });

  it('reads in Chinese when the interface is Chinese', async () => {
    i18n.locale = 'zh-CN';
    const user = userEvent.setup({ delay: null });
    render(Hint, { term: 'app:redaction' });
    const button = await open('关于“脱敏”');
    await user.click(button);
    const pop = popover('app:redaction');
    expect(pop).toHaveTextContent('导出内容离开应用之前');
    expect(pop.querySelector('[lang]'), 'the interface language needs no lang').toBeNull();
  });

  it('marks the language of text that is not the interface language', async () => {
    const user = userEvent.setup({ delay: null });
    const tier = (id: string) =>
      id === 'test:ziwei'
        ? { term: '紫微', short: '一颗主星。', from: 'a guide', lang: 'zh-Hans' }
        : undefined;
    termTiers.unshift(tier); // a guide tier goes in front of the catalog (the M8.1 seam)
    try {
      render(Hint, { term: 'test:ziwei' });
      const button = await open('About 紫微');
      await user.click(button);
      const pop = popover('test:ziwei');
      expect(pop.querySelector('.title')).toHaveAttribute('lang', 'zh-Hans');
      expect(pop.querySelector('.short')).toHaveAttribute('lang', 'zh-Hans');
      expect(pop).toHaveTextContent('From a guide.');
    } finally {
      termTiers.splice(termTiers.indexOf(tier), 1);
    }
  });

  it('has no axe violations, closed or open', async () => {
    const user = userEvent.setup({ delay: null });
    render(Hint, { term: 'app:bundle' });
    const button = await open('About Bundle');
    expect(await axeViolations()).toEqual([]);
    await user.click(button);
    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(await axeViolations()).toEqual([]);
  });

  it('disappears when the mode is switched off while it is open', async () => {
    const user = userEvent.setup({ delay: null });
    const { container } = render(Hint, { term: 'app:bundle' });
    await user.click(await open('About Bundle'));
    await mode(false);
    await waitFor(() => expect(container.querySelector('[data-hint]')).toBeNull());
  });
});

describe('placement', () => {
  beforeEach(() => mode(true));

  /** jsdom has no layout: give the button and the popover a size, then read where the popover was put. */
  async function placed(button: Partial<DOMRect>, size = { w: 352, h: 200 }) {
    Object.defineProperty(document.documentElement, 'clientWidth', {
      configurable: true,
      value: 1024,
    });
    const w = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
    const h = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get: () => size.w,
    });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get: () => size.h,
    });
    try {
      render(Hint, { term: 'app:bundle' });
      const el = await open('About Bundle');
      el.getBoundingClientRect = () =>
        ({ top: 0, bottom: 24, left: 0, right: 24, width: 24, height: 24, ...button }) as DOMRect;
      await userEvent.setup({ delay: null }).click(el);
      const pop = popover('app:bundle');
      return {
        top: pop.style.getPropertyValue('--hint-y'),
        left: pop.style.getPropertyValue('--hint-x'),
        shown: pop.hasAttribute('data-placed'),
      };
    } finally {
      if (w) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', w);
      if (h) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', h);
    }
  }

  it('sits below its button when there is room, and is shown only once placed', async () => {
    const at = await placed({ top: 100, bottom: 124, left: 400, right: 424 });
    expect(at).toEqual({ top: '132px', left: '236px', shown: true }); // 124 + 8; centred: 412 - 176
  });

  it('flips above when the bottom of the viewport is too close', async () => {
    const bottom = window.innerHeight;
    const at = await placed({ top: bottom - 30, bottom: bottom - 6, left: 400, right: 424 });
    expect(at.top).toBe(`${bottom - 30 - 8 - 200}px`);
  });

  it('stays inside the viewport on the left edge', async () => {
    const at = await placed({ top: 100, bottom: 124, left: 2, right: 26 });
    expect(at.left).toBe('8px');
  });
});

// The same toggletip around a screen's own words: drawn in every mode, no glossary, no `data-hint`, nothing fetched.
describe('with its own words (children and a name)', () => {
  const words = createRawSnippet(() => ({ render: () => '<p>Type it in one of three ways.</p>' }));

  it('is drawn with Beginner mode off, opens and closes by click, and is named by `name`', async () => {
    await mode(false);
    const user = userEvent.setup({ delay: null });
    render(Hint, { name: 'How to type', children: words });
    const button = screen.getByRole('button', { name: 'How to type' });
    expect(button).toHaveAttribute('data-toggletip');
    expect(button).not.toHaveAttribute('data-hint');
    expect(screen.queryByText('Type it in one of three ways.')).not.toBeVisible();
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const box = screen.getByRole('group', { name: 'How to type' });
    expect(box).toHaveTextContent('Type it in one of three ways.');
    expect(box).not.toHaveTextContent('Explains a term'); // no glossary footer
    expect(screen.getByRole('status')).toHaveTextContent('How to type');
    await user.click(within(box).getByRole('button', { name: 'Close' }));
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });
});
