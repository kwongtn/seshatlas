// Tradition hints on the screens (ADR-0084): where a glossary term's (i) goes in the shared pieces (the facts table headers, the cast panel,
// the pack author's note) and what it never does: sit in a cell, hide a heading's name, draw with the mode off, or ask for a guide.
import { cleanup, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { guide, guideList, scopeView, term } from '../../test/fixtures-guides.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import { i18n } from '../i18n/index.svelte.js';
import CastPanel from '../methods/CastPanel.svelte';
import { ichingData } from '../methods/iching-fixture.js';
import MethodFactsPanel from '../methods/MethodFactsPanel.svelte';
import { settings } from '../settings.svelte.js';
import { guides } from './guides.svelte.js';
import PackNote from './PackNote.svelte';
import { DECK_TERMS, SPREAD_TERMS, wordTerm } from './tradition.js';

installPopover();

const guideCalls = (api: ReturnType<typeof server>) =>
  api.calls.filter((c) => c.key.startsWith('GET /api/guides'));

/** The server with a guide per scope: each scope answers the terms it is given, as written by the built-in guide. */
function server(on: boolean, terms: Record<string, Record<string, ReturnType<typeof term>>> = {}) {
  const scopes = Object.keys(terms);
  return installFakeApi({
    'GET /api/settings': () => fx.settings({ beginner_mode: on }),
    'GET /api/guides': () =>
      guideList(
        scopes.map((scope) =>
          guide({
            id: `${scope}-glossary`,
            ref: `${scope}-glossary@1.0.0`,
            scope,
            namespaces: [scope],
          }),
        ),
      ),
    'GET /api/guides/scopes/:scope': ({ params }) =>
      scopeView(params.scope, terms[params.scope] ?? {}),
  });
}

beforeEach(() => {
  settings.reset();
  guides.reset();
});
afterEach(() => {
  cleanup();
  resetPopovers();
  i18n.locale = 'en';
});

describe('the closed tables', () => {
  it('give a deck term only where the pack’s own sentence uses the word', () => {
    const lead = DECK_TERMS.runes?.lead;
    expect(
      wordTerm(lead, 'The 24 Elder Futhark runes in their three aettir, plus a blank rune.'),
    ).toBe('runes:aett');
    expect(wordTerm(lead, '三个氏族（aett）的 24 个古弗萨克符文')).toBe('runes:aett');
    expect(wordTerm(lead, 'A deck of 25 stones.')).toBeUndefined(); // another description: the word is not there
    expect(wordTerm(lead, null)).toBeUndefined();
    expect(wordTerm(undefined, 'aett')).toBeUndefined();
  });

  it('name a spread by its pack id, and nothing for a spread no one wrote a term for', () => {
    expect(SPREAD_TERMS['celtic-cross-10']).toBe('spreads:celtic-cross');
    expect(SPREAD_TERMS['grand-tableau-9x4']).toBe(SPREAD_TERMS['grand-tableau-8x4-4']);
    expect(SPREAD_TERMS['iching-cast']).toBeUndefined();
    expect(SPREAD_TERMS['my-own-spread']).toBeUndefined();
  });
});

describe('the facts table of a Lenormand reading', () => {
  const facts = {
    adapter: 'lenormand',
    grid: { rows: 1, cols: 2 },
    cards: [
      { position: 'r1c1', card_ref: 'a', number: 1, name: { en: 'Rider' }, default_locale: 'en' },
      { position: 'r1c2', card_ref: 'b', number: 5, name: { en: 'Tree' }, default_locale: 'en' },
    ],
    houses: [
      { house: 1, position: 'r1c1', number: 1 },
      { house: 2, position: 'r1c2', number: 5 },
    ],
    own_house: ['r1c1'],
  };
  const lenormand = {
    'lenormand:house': term(
      'House',
      'A place in the Grand Tableau, named after the card of the same number.',
    ),
    'lenormand:own-house': term(
      'In its own house',
      'A card whose number equals the number of the house it lies in.',
    ),
  };

  it('puts the (i) in the two column heads that name the words, never in a cell', async () => {
    server(true, { lenormand });
    await settings.load(true);
    render(MethodFactsPanel, { facts });
    const table = (await screen.findByRole('table', { name: 'Houses' })) as HTMLTableElement;
    expect(await within(table).findByRole('button', { name: 'About House' })).toBeInTheDocument();
    expect(
      within(table).getByRole('button', { name: 'About In its own house' }),
    ).toBeInTheDocument();
    for (const button of table.querySelectorAll('[data-hint]'))
      expect(button.closest('th[scope="col"]')).not.toBeNull();
    expect(table.querySelectorAll('td [data-hint]')).toHaveLength(0);
    expect(await axeViolations()).toEqual([]);
  });

  it('draws nothing and asks for no guide with the mode off', async () => {
    const api = server(false, { lenormand });
    await settings.load(true);
    const { container } = render(MethodFactsPanel, { facts });
    await screen.findByRole('table', { name: 'Houses' });
    await new Promise((r) => setTimeout(r, 30));
    expect(container.querySelector('[data-hint]')).toBeNull();
    expect(guideCalls(api)).toHaveLength(0);
  });
});

describe('the cast panel of an I Ching reading', () => {
  const iching = {
    'iching:primary-hexagram': term(
      'Primary hexagram',
      'The hexagram drawn from the six cast values as they stand.',
    ),
    'iching:changing-line': term('Changing line', 'A line cast as 6 (old yin) or 9 (old yang).'),
  };
  const cast = { technique: 'three-coin', lines: [6, 7, 8, 9, 7, 7] };

  it('puts the (i) beside the title of the primary hexagram and the changing lines, leaving the group named by its title', async () => {
    server(true, { iching });
    await settings.load(true);
    render(CastPanel, { cast, methodData: ichingData });
    const primary = await screen.findByRole('group', { name: 'Primary hexagram' });
    expect(
      await within(primary).findByRole('button', { name: 'About Primary hexagram' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'About Changing line' }).closest('th[scope="row"]'),
    ).not.toBeNull();
    // Two, and only two: the reading page has room for no more on a phone (ADR-0084).
    expect(document.querySelectorAll('[data-hint]')).toHaveLength(2);
    expect(await axeViolations()).toEqual([]);
  });
});

describe('the pack author’s note', () => {
  const on = async () => {
    server(true);
    await settings.load(true);
  };

  it('is a closed disclosure that names the pack and shows its words as written', async () => {
    await on();
    render(PackNote, {
      kind: 'spread',
      name: 'Three cards',
      texts: ['Default labels are Past / Present / Future.', null, '  '],
    });
    const note = await screen.findByText('About this spread');
    const details = note.closest('details') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(details).toHaveTextContent('From the pack: Three cards');
    expect(details).toHaveTextContent('Default labels are Past / Present / Future.');
    expect(details).toHaveTextContent(
      'Written by the pack’s author and shown as written, not by Seshatlas.',
    );
    expect(details.querySelectorAll('p.text')).toHaveLength(1); // the empty ones are not drawn
    expect(await axeViolations()).toEqual([]);
  });

  it('says deck for a deck, and reads in Chinese', async () => {
    await on();
    i18n.locale = 'zh-CN';
    render(PackNote, { kind: 'deck', name: '符文', texts: ['九个符文对称。'] });
    expect(await screen.findByText('关于这个牌组')).toBeInTheDocument();
    expect(screen.getByText('来自卡包：符文')).toBeInTheDocument();
  });

  it('draws nothing with the mode off, or when the pack has nothing to say', async () => {
    server(false);
    await settings.load(true);
    const off = render(PackNote, { kind: 'spread', name: 'Three cards', texts: ['Anything.'] });
    await new Promise((r) => setTimeout(r, 30));
    expect(off.container.querySelector('[data-pack-note]')).toBeNull();
    off.unmount();
    await on();
    settings.reset();
    await settings.load(true);
    const empty = render(PackNote, { kind: 'deck', name: 'Deck', texts: [null, undefined, ''] });
    await new Promise((r) => setTimeout(r, 30));
    expect(empty.container.querySelector('[data-pack-note]')).toBeNull();
  });
});
