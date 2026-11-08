// The group-term fallback of a chart picture (ADR-0085): a mark whose term no guide defines is explained by its group term, in the (i) and in
// the legend; the legend lists a group once however many marks use it; a term with neither text nor a group draws nothing.
import { makeScene, type Scene, type SceneNode, type TextNode } from '@seshatlas/core/chartviz';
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
const name = (key: string): TextNode => ({
  type: 'text',
  key: `${key}.name`,
  text: key,
  x: 0,
  y: 0,
  size: 10,
  tone: 'ink',
  anchor: 'start',
  script: 'latin',
});
const body = (key: string, term: string, label?: string): SceneNode => ({
  type: 'g',
  key,
  role: 'body',
  term,
  ...(label ? { label } : {}),
  children: [name(key)],
});

/** Sun has a text of its own; Mercury (with a short node label) and Venus (without) have only their group; Trine has neither. */
const scene = (): Scene =>
  makeScene({
    width: 400,
    height: 100,
    title: 'Demo',
    desc: 'Demo scene',
    density: 'labelled',
    layers: [
      {
        name: 'grid',
        nodes: [
          frame('b.sun', 0),
          frame('b.mercury', 100),
          frame('b.venus', 200),
          frame('b.trine', 300),
        ],
      },
      {
        name: 'bodies',
        nodes: [
          body('b.sun', 'planet:sun', 'Sun'),
          body('b.mercury', 'planet:mercury', 'Mercury'),
          body('b.venus', 'planet:venus'),
          body('b.trine', 'aspect:trine', 'Trine'),
        ],
      },
    ],
  });
const MARKS = [
  { key: 'b.sun', label: 'Sun row' },
  { key: 'b.mercury', label: 'Mercury row' },
  { key: 'b.venus', label: 'Venus row' },
  { key: 'b.trine', label: 'Trine row' },
];
const ORDER = MARKS.map((m) => m.key);
const navigate = (key: string, d: Direction) => {
  const i = ORDER.indexOf(key);
  if (d === 'Right') return ORDER[Math.min(i + 1, ORDER.length - 1)] as string;
  if (d === 'Left') return ORDER[Math.max(i - 1, 0)] as string;
  return key;
};

const from = { guide: 'wa', version: '1.0.0', name: 'Western terms', builtin: true, locale: 'en' };
const SUN = term('Sun', 'The star at the centre of the solar system.', { from });
const PLANET = term(
  'Planet (in a chart)',
  'One of the main bodies of a chart, such as the Sun, the Moon or Mercury.',
  { from },
);
const LIST = guideList([
  guide({
    id: 'wa',
    ref: 'wa@1.0.0',
    name: 'Western terms',
    scope: 'western-astrology',
    namespaces: ['planet', 'aspect', 'western-astrology'],
  }),
]);

/** `terms`: what the western scope answers. */
function server(terms: Record<string, ReturnType<typeof term>>, on = true) {
  return installFakeApi({
    'GET /api/settings': () => fx.settings({ beginner_mode: on }),
    'GET /api/guides': () => LIST,
    'GET /api/guides/scopes/:scope': () => scopeView('western-astrology', terms),
  });
}
const guideCalls = (api: ReturnType<typeof server>) =>
  api.calls.filter((c) => c.key.startsWith('GET /api/guides'));

function show() {
  document.body.insertAdjacentHTML(
    'beforeend',
    '<table id="twin"><caption>Twin</caption><tr><td>x</td></tr></table>',
  );
  return render(SceneFigure, {
    props: {
      scene: scene(),
      caption: 'Bodies',
      tableId: 'twin',
      marks: MARKS,
      navigate,
      storageKey: 'fallback-test',
    },
  });
}
const mark = (label: string) => screen.getByRole('button', { name: label });
const LEGEND = 'What do these symbols mean?';
const popoverOf = (button: HTMLElement) =>
  document.getElementById(button.getAttribute('aria-controls') ?? '') as HTMLElement;

beforeEach(() => {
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
  it('asks for no guide, group or not, and draws neither an (i) nor a legend', async () => {
    const api = server({ 'planet:sun': SUN, 'western-astrology:planet': PLANET }, false);
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    show();
    await user.click(mark('Mercury row'));
    await new Promise((r) => setTimeout(r, 30));
    expect(document.querySelector('[data-hint], [data-about], [data-chart-legend]')).toBeNull();
    expect(guideCalls(api)).toHaveLength(0);
  });
});

describe('a mark whose term no guide defines but whose group a guide does', () => {
  const WITH_GROUP = { 'planet:sun': SUN, 'western-astrology:planet': PLANET };

  it('shows the group text in the (i), names the mark and the group, and asks for the list and the scope once', async () => {
    const api = server(WITH_GROUP);
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    show();
    await screen.findByRole('button', { name: LEGEND });
    await user.click(mark('Mercury row'));
    const about = await screen.findByRole('button', {
      name: 'About Mercury (see Planet (in a chart))',
    });
    expect(about).toHaveAttribute('data-hint', 'western-astrology:planet');
    // The row beside the (i) names the mark, not the group.
    expect(document.querySelector('[data-about="b.mercury"]')).toHaveTextContent(/^Mercury/);
    await user.click(about);
    const pop = popoverOf(about);
    expect(within(pop).getByText('Planet (in a chart)')).toBeInTheDocument(); // the title says what is explained
    expect(pop).toHaveTextContent(
      'One of the main bodies of a chart, such as the Sun, the Moon or Mercury.',
    );
    expect(pop).toHaveTextContent(
      'From the guide: Western terms. Explains a term, not a reading of your chart.',
    );
    expect(within(pop).getByRole('link', { name: 'Glossary' })).toHaveAttribute(
      'href',
      '/library/glossary#western-astrology:planet',
    );
    expect(
      guideCalls(api).map(
        (c) => (c.input as { params?: { scope: string } }).params?.scope ?? 'list',
      ),
    ).toEqual(['list', 'western-astrology']);
  });

  it('falls back to the table row for a mark whose node has no short name', async () => {
    server(WITH_GROUP);
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    show();
    await user.click(mark('Venus row'));
    expect(
      await screen.findByRole('button', { name: 'About Venus row (see Planet (in a chart))' }),
    ).toBeInTheDocument();
  });

  it('keeps the text of its own when a guide has one: the group is only a fallback', async () => {
    server(WITH_GROUP);
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    show();
    await user.click(mark('Sun row'));
    const about = await screen.findByRole('button', { name: 'About Sun' });
    expect(about).toHaveAttribute('data-hint', 'planet:sun');
    await user.click(about);
    expect(popoverOf(about)).toHaveTextContent('The star at the centre of the solar system.');
  });

  it('moves the (i) with the pin, closing the group popover of the mark before', async () => {
    server(WITH_GROUP);
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    show();
    await user.click(mark('Mercury row'));
    await user.click(await screen.findByRole('button', { name: /^About Mercury/ }));
    await user.click(mark('Venus row'));
    expect(await screen.findByRole('button', { name: /^About Venus row/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.queryByRole('button', { name: /^About Mercury/ })).toBeNull();
  });

  it('lists the group once in the legend, under the kind of the first mark that uses it, beside the term with text of its own', async () => {
    server(WITH_GROUP);
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    show();
    await user.click(await screen.findByRole('button', { name: LEGEND }));
    const panel = popoverOf(screen.getByRole('button', { name: LEGEND }));
    // Mercury and Venus share one entry; the Sun has its own; the trine has no text and no group, so it is not listed.
    expect(
      within(panel)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Sun', 'Planet (in a chart)']);
    const groups = within(panel).getAllByRole('group');
    expect(groups).toHaveLength(1);
    expect(
      within(groups[0] as HTMLElement).getByText('Planets and luminaries'),
    ).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'Planet (in a chart)' })).toHaveAttribute(
      'href',
      '/library/glossary#western-astrology:planet',
    );
  });

  it('has no axe violation with the legend and the group (i) open', async () => {
    server(WITH_GROUP);
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    const { container } = show();
    await user.click(await screen.findByRole('button', { name: LEGEND }));
    await user.click(mark('Mercury row'));
    await user.click(await screen.findByRole('button', { name: /^About Mercury/ }));
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('a mark with neither text of its own nor a group text', () => {
  it('draws no (i) and no legend entry for it; the marks a guide does define still do', async () => {
    server({ 'planet:sun': SUN }); // the guide has the Sun, not the Planet entry
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    show();
    await user.click(await screen.findByRole('button', { name: LEGEND }));
    const panel = popoverOf(screen.getByRole('button', { name: LEGEND }));
    expect(
      within(panel)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Sun']);
    for (const label of ['Mercury row', 'Venus row', 'Trine row']) {
      await user.click(mark(label));
      await waitFor(() => expect(document.querySelector('[data-hint]')).toBeNull());
    }
    await user.click(mark('Sun row'));
    expect(await screen.findByRole('button', { name: 'About Sun' })).toBeInTheDocument();
  });

  it('draws nothing at all when the guide has neither', async () => {
    server({});
    await settings.load(true);
    const user = userEvent.setup({ delay: null });
    show();
    await user.click(mark('Mercury row'));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole('button', { name: LEGEND })).toBeNull();
    expect(document.querySelector('[data-hint]')).toBeNull();
  });
});
