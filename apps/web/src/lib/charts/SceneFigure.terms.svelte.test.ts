// A chart picture in Beginner mode (ADR-0083): the terms of the scene reach the (i) of a pinned or reached mark and the symbol legend
// through the guides store; the picture keeps ONE tab stop over its marks; with the mode off, or in the print view, nothing is asked
// for and nothing is drawn.
import { makeScene, type Scene } from '@seshatlas/core/chartviz';
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { guide, guideList, scopeView, term } from '../../test/fixtures-guides.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import { guides } from '../help/guides.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import type { Direction } from './figure.js';
import { PRINT_VIEW } from './print-view.js';
import SceneFigure from './SceneFigure.svelte';

installPopover();

const frame = (key: string, x: number) =>
  ({
    type: 'rect',
    key: `${key}.frame`,
    x,
    y: 0,
    w: 100,
    h: 100,
    tone: 'line',
    fill: 'face',
  }) as const;
const label = (key: string) =>
  ({
    type: 'text',
    key: `${key}.name`,
    text: key,
    x: 0,
    y: 0,
    size: 10,
    tone: 'ink',
    anchor: 'start',
    script: 'latin',
  }) as const;

/** Three palaces: a and b name a term, c does not (a mark without a term has no (i)). A star in a repeats a's palace term. */
const scene = (): Scene =>
  makeScene({
    width: 300,
    height: 100,
    title: 'Demo',
    desc: 'Demo scene',
    density: 'labelled',
    layers: [
      { name: 'grid', nodes: [frame('p.a', 0), frame('p.b', 100), frame('p.c', 200)] },
      {
        name: 'palaces',
        nodes: [
          {
            type: 'g',
            key: 'p.a',
            role: 'palace',
            term: 'ziwei-palace:命宫',
            children: [label('p.a')],
          },
          {
            type: 'g',
            key: 'p.b',
            role: 'palace',
            term: 'ziwei-palace:夫妻',
            children: [label('p.b')],
          },
          { type: 'g', key: 'p.c', role: 'palace', children: [label('p.c')] },
        ],
      },
      {
        name: 'stars',
        nodes: [
          {
            type: 'g',
            key: 's.one',
            role: 'star',
            term: 'ziwei-star:紫微',
            children: [label('s.one')],
          },
        ],
      },
    ],
  });

const MARKS = [
  { key: 'p.a', label: 'Palace A' },
  { key: 'p.b', label: 'Palace B' },
  { key: 'p.c', label: 'Palace C' },
];
const ORDER = ['p.a', 'p.b', 'p.c'];
const navigate = (key: string, d: Direction) => {
  const i = ORDER.indexOf(key);
  if (d === 'Right') return ORDER[Math.min(i + 1, 2)] as string;
  if (d === 'Left') return ORDER[Math.max(i - 1, 0)] as string;
  return key;
};

const from = { guide: 'zw', version: '1.0.0', name: 'Zi Wei terms', builtin: true, locale: 'en' };
const ZIWEI = scopeView('ziwei', {
  'ziwei-palace:命宫': term('命宫', 'The palace named 命宫, one of the twelve palace roles.', {
    from,
  }),
  'ziwei-palace:夫妻': term('夫妻', 'The palace role named 夫妻, literally “spouse”.', { from }),
  'ziwei-star:紫微': term('紫微', 'The star named 紫微, one of the fourteen 主星.', { from }),
});
const LIST = guideList([
  guide({
    id: 'zw',
    ref: 'zw@1.0.0',
    name: 'Zi Wei terms',
    scope: 'ziwei',
    namespaces: ['ziwei-palace', 'ziwei-star'],
  }),
]);

function server(on: boolean, list = LIST) {
  return installFakeApi({
    'GET /api/settings': () => fx.settings({ beginner_mode: on }),
    'GET /api/guides': () => list,
    'GET /api/guides/scopes/:scope': ({ params }) => scopeView(params.scope, {}),
  });
}
/** The same server, with the 紫微 scope answering. */
function serverWithTerms(on = true) {
  return installFakeApi({
    'GET /api/settings': () => fx.settings({ beginner_mode: on }),
    'GET /api/guides': () => LIST,
    'GET /api/guides/scopes/:scope': () => ZIWEI,
  });
}
const guideCalls = (api: ReturnType<typeof server>) =>
  api.calls.filter((c) => c.key.startsWith('GET /api/guides'));

function show(context?: Map<unknown, unknown>) {
  document.body.insertAdjacentHTML(
    'beforeend',
    '<table id="twin"><caption>Twin</caption><tr><td>x</td></tr></table>',
  );
  return render(SceneFigure, {
    props: {
      scene: scene(),
      caption: 'Palaces',
      tableId: 'twin',
      marks: MARKS,
      navigate,
      storageKey: 'terms-test',
    },
    ...(context ? { context } : {}),
  });
}
const marksOf = () => screen.getAllByRole('button', { name: /^Palace / });
const legendButton = () => screen.queryByRole('button', { name: 'What do these symbols mean?' });
const popoverOf = (button: HTMLElement) =>
  document.getElementById(button.getAttribute('aria-controls') ?? '') as HTMLElement;

beforeEach(async () => {
  localStorage.clear();
  document.body.innerHTML = '';
  settings.reset();
  guides.reset();
  i18n.locale = 'en';
});
afterEach(() => {
  cleanup();
  resetPopovers();
});

// Runs first on purpose: the stores are module state, so "never asked" can only be seen before a test turns the mode on.
describe('with Beginner mode off', () => {
  it('draws no (i) and no legend, asks for no guide, and keeps the one tab stop', async () => {
    const api = server(false);
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    show();
    await user.click(marksOf()[0] as HTMLElement); // pins palace A
    await new Promise((r) => setTimeout(r, 30));
    expect(document.querySelector('[data-hint], [data-about], [data-chart-legend]')).toBeNull();
    expect(legendButton()).toBeNull();
    expect(guideCalls(api)).toHaveLength(0);
    expect(marksOf().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
  });
});

describe('with Beginner mode on and a guide that serves the namespaces', () => {
  it('asks once for the list and once for the scope, whatever the number of terms', async () => {
    const api = serverWithTerms();
    await settings.load(true);
    show();
    await screen.findByRole('button', { name: 'What do these symbols mean?' });
    expect(
      guideCalls(api).map(
        (c) => (c.input as { params?: { scope: string } }).params?.scope ?? 'list',
      ),
    ).toEqual(['list', 'ziwei']);
  });

  it('lists the terms the picture uses, grouped, as real text with a deep link, and opens and closes by keyboard', async () => {
    serverWithTerms();
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    show();
    const button = await screen.findByRole('button', { name: 'What do these symbols mean?' });
    const panel = popoverOf(button);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(panel).toHaveAttribute('hidden');
    button.focus();
    await user.keyboard('{Enter}');
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(panel).not.toHaveAttribute('hidden');
    // Groups by kind, in the order of the closed list; terms in the order of the picture; the palace of no term is absent.
    const groups = within(panel).getAllByRole('group');
    expect(groups.map((g) => within(g).getByText(/^(Palaces|Stars)$/).textContent)).toEqual([
      'Palaces',
      'Stars',
    ]);
    expect(
      within(panel)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['命宫', '夫妻', '紫微']);
    expect(within(panel).getByRole('link', { name: '命宫' })).toHaveAttribute(
      'href',
      '/library/glossary#ziwei-palace:命宫',
    );
    expect(panel).toHaveTextContent('The palace role named 夫妻, literally “spouse”.');
    expect(panel).toHaveTextContent(
      'From the guide: Zi Wei terms. Explains a term, not a reading of your chart.',
    );
    await user.keyboard(' ');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(panel).toHaveAttribute('hidden');
  });

  it('shows the (i) of a pinned mark with a term, the guide footer and a Glossary link; none for a mark without one', async () => {
    serverWithTerms();
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    show();
    await screen.findByRole('button', { name: 'What do these symbols mean?' });
    expect(document.querySelector('[data-hint]')).toBeNull(); // nothing is pinned or reached yet
    await user.click(marksOf()[0] as HTMLElement);
    const about = await screen.findByRole('button', { name: 'About 命宫' });
    await user.click(about);
    const pop = popoverOf(about);
    expect(pop).toHaveTextContent('The palace named 命宫, one of the twelve palace roles.');
    expect(pop).toHaveTextContent(
      'From the guide: Zi Wei terms. Explains a term, not a reading of your chart.',
    );
    expect(within(pop).getByRole('link', { name: 'Glossary' })).toHaveAttribute(
      'href',
      '/library/glossary#ziwei-palace:命宫',
    );
    // Pinning another mark moves the (i) to it; a mark with no term leaves none.
    await user.click(marksOf()[1] as HTMLElement);
    expect(await screen.findByRole('button', { name: 'About 夫妻' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'About 命宫' })).toBeNull();
    await user.click(marksOf()[2] as HTMLElement);
    await waitFor(() => expect(document.querySelector('[data-hint]')).toBeNull());
    // Esc clears the pin and the (i) with it.
    await user.click(marksOf()[0] as HTMLElement);
    await screen.findByRole('button', { name: 'About 命宫' });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(document.querySelector('[data-hint]')).toBeNull());
  });

  it('keeps ONE tab stop over the marks; the (i) is the next stop after the picture, reached by Tab from the mark', async () => {
    serverWithTerms();
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    show();
    await screen.findByRole('button', { name: 'What do these symbols mean?' });
    expect(marksOf().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    marksOf()[0]?.focus(); // reached, not pinned
    const about = await screen.findByRole('button', { name: 'About 命宫' });
    expect(marksOf().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    // Tab leaves the mark for the (i); the (i) must not disappear under the focus.
    await user.tab();
    expect(document.activeElement).toBe(about);
    expect(screen.getByRole('button', { name: 'About 命宫' })).toBe(about);
    // Focus leaves the figure: the (i) goes (nothing is pinned).
    document.body.insertAdjacentHTML('beforeend', '<button id="elsewhere">Elsewhere</button>');
    document.getElementById('elsewhere')?.focus();
    await waitFor(() => expect(document.querySelector('[data-hint]')).toBeNull());
  });

  it('is off inside the print view: no (i), no legend and, if it were the only picture, no request', async () => {
    const api = serverWithTerms();
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    show(new Map([[PRINT_VIEW, true]]));
    await user.click(marksOf()[0] as HTMLElement);
    await new Promise((r) => setTimeout(r, 30));
    expect(legendButton()).toBeNull();
    expect(document.querySelector('[data-hint]')).toBeNull();
    expect(guideCalls(api)).toHaveLength(0);
  });

  it('has no axe violation with the legend open and an (i) open', async () => {
    serverWithTerms();
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    const { container } = show();
    const button = await screen.findByRole('button', { name: 'What do these symbols mean?' });
    await user.click(button);
    await user.click(marksOf()[0] as HTMLElement);
    await user.click(await screen.findByRole('button', { name: 'About 命宫' }));
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('with Beginner mode on and no guide for the namespace', () => {
  it('draws nothing: no legend, no (i), and no scope is asked for', async () => {
    const api = server(true, guideList([guide()])); // a tarot guide: it lists the namespace `tarot` only
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    show();
    await user.click(marksOf()[0] as HTMLElement);
    await waitFor(() => expect(guideCalls(api)).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(legendButton()).toBeNull();
    expect(document.querySelector('[data-hint]')).toBeNull();
    expect(guideCalls(api).map((c) => c.key)).toEqual(['GET /api/guides']);
  });
});
