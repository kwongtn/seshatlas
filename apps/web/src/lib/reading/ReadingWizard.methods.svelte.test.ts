// The wizard for the M5 methods: Lenormand (grid, significator), runes (reversals), playing cards and
// the I Ching cast. Tarot keeps its own tests in ReadingWizard.svelte.test.ts.
import type { DeckDetail, DeckSummary, SpreadDetail, SpreadSummary } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { readingDetail, readingSummary, rwsDeck, settings, spread } from '../../test/fixtures.js';
import {
  gridSpread,
  kipperMiniDeck,
  lenormandDeck,
  playingDeck,
  runesDeck,
} from '../../test/fixtures-m5.js';
import { i18n } from '../i18n/index.svelte.js';
import { resetMethodCache } from '../methods/api.js';
import { ichingData } from '../methods/iching-fixture.js';
import { settings as settingsStore } from '../settings.svelte.js';
import ReadingWizard from './ReadingWizard.svelte';

const goto = vi.hoisted(() => vi.fn());
vi.mock('$app/navigation', () => ({ goto }));
vi.mock('$app/paths', () => ({
  resolve: (route: string, params: Record<string, string> = {}) =>
    route.replace(/\[(\w+)\]/g, (_, k: string) => params[k] ?? ''),
}));

const summary = ({
  cards: _c,
  orientation_model: _o,
  orientation_labels: _l,
  suit_names: _s,
  default_locale: _d,
  reading_conventions: _r,
  ...rest
}: DeckDetail): DeckSummary => rest;
const spreadSummary = ({
  instructions: _i,
  layout: _l,
  positions: _p,
  ...rest
}: SpreadDetail): SpreadSummary => rest;

const decks = () => [rwsDeck(), lenormandDeck(), playingDeck(), runesDeck()];
const spreads = () => [
  spread('single-card'),
  spread('three-card'),
  gridSpread('lenormand-box-9'),
  gridSpread('grand-tableau-9x4'),
];

function api(overrides: Parameters<typeof installFakeApi>[0] = {}) {
  const all = decks();
  const sp = spreads();
  return installFakeApi({
    'GET /api/settings': () => settings({ default_spread_id: 'horseshoe-7' }),
    'GET /api/decks': () => all.map(summary),
    'GET /api/decks/:ref': ({ params }) =>
      all.find((d) => d.ref === params.ref || d.id === params.ref) ?? (all[0] as DeckDetail),
    'GET /api/spreads': () => sp.map(spreadSummary),
    'GET /api/spreads/:ref': ({ params }) =>
      sp.find((s) => s.ref === params.ref || s.id === params.ref) ?? (sp[0] as SpreadDetail),
    'GET /api/readings': () => ({ items: [], next_cursor: null }),
    'GET /api/methods': () => ({
      items: [
        {
          id: 'iching',
          name: 'I Ching',
          version: '1.0.0',
          ref: 'iching@1.0.0',
          adapter: 'iching',
          input_kind: 'cast' as const,
          source: 'builtin' as const,
        },
      ],
    }),
    'GET /api/methods/:ref/data': () => ({
      id: 'iching',
      name: 'I Ching',
      version: '1.0.0',
      ref: 'iching@1.0.0',
      adapter: 'iching',
      input_kind: 'cast' as const,
      source: 'builtin' as const,
      data: ichingData,
    }),
    'POST /api/readings': () => readingDetail(),
    ...overrides,
  });
}

/** The previous reading of a method, so a new one starts with its deck and spread (owner decision 5). */
const previousOf = (method: string, deck: DeckDetail, sp: SpreadDetail) => ({
  items: [
    {
      ...readingSummary(),
      method,
      deck: { ref: deck.ref, name: deck.name, installed: true },
      spread: { ref: sp.ref, name: sp.name, installed: true },
    },
  ],
  next_cursor: null,
});

type Body = Record<string, unknown> & {
  placements: {
    role: string;
    position_key: string | null;
    card_ref: string;
    rotation_deg: number;
  }[];
};
const posted = (fake: ReturnType<typeof api>): Body => {
  const call = fake.callsTo('POST /api/readings')[0];
  if (!call) throw new Error('nothing was posted');
  return (call.input as unknown as { body: Body }).body;
};

beforeEach(() => {
  localStorage.clear();
  settingsStore.reset();
  resetMethodCache();
  goto.mockReset();
});
afterEach(() => {
  i18n.locale = 'en';
});

describe('ReadingWizard: method choice', () => {
  it('offers every installed method and the I Ching, tarot first', async () => {
    api();
    render(ReadingWizard, { mode: 'new' });
    const select = await screen.findByRole('combobox', { name: 'Method' });
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Tarot', 'Lenormand', 'Playing cards', 'Runes', 'I Ching']);
    // Nothing is chosen for the person beyond the previous reading's method (tarot here).
    expect(select).toHaveValue('tarot');
  });

  it('starts with the method the last reading used', async () => {
    localStorage.setItem('seshatlas:recent:method', JSON.stringify('lenormand'));
    const fake = api();
    render(ReadingWizard, { mode: 'new' });
    await screen.findByRole('combobox', { name: 'Method' });
    await waitFor(() =>
      expect(fake.callsTo('GET /api/readings')[0]?.input).toMatchObject({
        query: { method: 'lenormand' },
      }),
    );
    expect(await screen.findByRole('combobox', { name: 'Deck' })).toHaveValue(
      'petit-lenormand-36@1.0.0',
    );
  });
});

describe('ReadingWizard: Lenormand', () => {
  it('records a 3x3 box by number from the keyboard and names a significator', async () => {
    localStorage.setItem('seshatlas:recent:method', JSON.stringify('lenormand'));
    const box = gridSpread('lenormand-box-9');
    const fake = api({
      'GET /api/readings': () => previousOf('lenormand', lenormandDeck(), box),
    });
    render(ReadingWizard, { mode: 'new' });
    const user = userEvent.setup({ delay: null });
    const chooser = await screen.findByRole('combobox', {
      name: 'Card for Row 1, column 1 (1 of 9)',
    });
    await waitFor(() => expect(chooser).toHaveFocus());
    await user.keyboard(
      '1{Enter}2{Enter}3{Enter}4{Enter}5{Enter}6{Enter}7{Enter}8{Enter}9h{Enter}',
    );
    // Lenormand cards have no orientation: no flip control anywhere.
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.queryByText(/Reversed/)).toBeNull();

    await user.click(screen.getByRole('button', { name: /^Significator/ })); // an optional step, closed until opened
    await user.click(screen.getByRole('button', { name: 'Name the significator' }));
    await user.keyboard('28{Enter}');
    await user.click(screen.getByRole('textbox', { name: 'The question you asked' }));
    await user.keyboard('What about the house?');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(fake.callsTo('POST /api/readings')).toHaveLength(1));
    const body = posted(fake);
    expect(body).toMatchObject({
      method: 'lenormand',
      status: 'complete',
      deck_ref: 'petit-lenormand-36@1.0.0',
      spread_ref: 'lenormand-box-9@1.0.0',
      cast: null,
    });
    const laid = body.placements.filter((p) => p.role === 'position');
    expect(laid.map((p) => [p.position_key, p.card_ref, p.rotation_deg])).toEqual([
      ['r1c1', 'petit-lenormand-36/01', 0],
      ['r1c2', 'petit-lenormand-36/02', 0],
      ['r1c3', 'petit-lenormand-36/03', 0],
      ['r2c1', 'petit-lenormand-36/04', 0],
      ['r2c2', 'petit-lenormand-36/05', 0],
      ['r2c3', 'petit-lenormand-36/06', 0],
      ['r3c1', 'petit-lenormand-36/07', 0],
      ['r3c2', 'petit-lenormand-36/08', 0],
      ['r3c3', 'petit-lenormand-36/01', 0], // "9h" is the Rider's inset
    ]);
    const sig = body.placements.filter((p) => p.role === 'significator');
    expect(sig).toEqual([
      expect.objectContaining({ position_key: null, card_ref: 'petit-lenormand-36/28' }),
    ]);
  });

  it('has no significator until the person names one, and naming another replaces it', async () => {
    localStorage.setItem('seshatlas:recent:method', JSON.stringify('lenormand'));
    const fake = api({
      'GET /api/readings': () => previousOf('lenormand', lenormandDeck(), spread('three-card')),
    });
    render(ReadingWizard, { mode: 'new' });
    const user = userEvent.setup({ delay: null });
    await screen.findByRole('combobox', { name: /Card for Past/ });
    await user.click(screen.getByRole('button', { name: /^Significator/ })); // open the step
    expect(screen.getByText('None')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Name the significator' }));
    await user.keyboard('28{Enter}');
    await user.click(screen.getByRole('button', { name: 'Change' }));
    await user.keyboard('29{Enter}');
    await user.click(screen.getByRole('textbox', { name: 'The question you asked' }));
    await user.keyboard('Q');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.callsTo('POST /api/readings')).toHaveLength(1));
    const sig = posted(fake).placements.filter((p) => p.role === 'significator');
    expect(sig.map((p) => p.card_ref)).toEqual(['petit-lenormand-36/29']);
  });

  it('is axe clean in en and zh-CN', async () => {
    localStorage.setItem('seshatlas:recent:method', JSON.stringify('lenormand'));
    api({
      'GET /api/readings': () =>
        previousOf('lenormand', lenormandDeck(), gridSpread('grand-tableau-9x4')),
    });
    const { container } = render(ReadingWizard, { mode: 'new' });
    await screen.findByRole('combobox', { name: /Card for House 1, Rider/ });
    expect(await axeViolations(container)).toEqual([]);
    i18n.locale = 'zh-CN';
    await screen.findByRole('combobox', { name: /第 1 宫/ });
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('ReadingWizard: runes and playing cards', () => {
  it('reverses a rune only when the person asks, and never a symmetric one', async () => {
    localStorage.setItem('seshatlas:recent:method', JSON.stringify('runes'));
    const fake = api({
      'GET /api/readings': () => previousOf('runes', runesDeck(), spread('three-card')),
    });
    render(ReadingWizard, { mode: 'new' });
    const user = userEvent.setup({ delay: null });
    const chooser = await screen.findByRole('combobox', { name: /Card for Past/ });
    await waitFor(() => expect(chooser).toHaveFocus());
    await user.keyboard('fehu{Shift>}{Enter}{/Shift}');
    expect((await screen.findAllByText('Merkstave')).length).toBeGreaterThan(0);
    await user.keyboard('gebo{Shift>}{Enter}{/Shift}');
    // Gebo looks the same upside down: the screen says why there is nothing to flip.
    expect(await screen.findByTestId('not-reversible')).toHaveTextContent(
      /Gebo.*no reversed position/,
    );
    await user.keyboard('othala{Enter}');
    await user.click(screen.getByRole('textbox', { name: 'The question you asked' }));
    await user.keyboard('Q');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.callsTo('POST /api/readings')).toHaveLength(1));
    expect(posted(fake).placements.map((p) => [p.card_ref, p.rotation_deg])).toEqual([
      ['elder-futhark/fehu', 180],
      ['elder-futhark/gebo', 0],
      ['elder-futhark/othala', 0],
    ]);
  });

  it('records playing cards by rank and suit with no orientation', async () => {
    localStorage.setItem('seshatlas:recent:method', JSON.stringify('playing-cards'));
    const fake = api({
      'GET /api/readings': () => previousOf('playing-cards', playingDeck(), spread('three-card')),
    });
    render(ReadingWizard, { mode: 'new' });
    const user = userEvent.setup({ delay: null });
    await screen.findByRole('combobox', { name: /Card for Past/ });
    await user.keyboard('7h{Enter}qs{Enter}10c{Enter}');
    expect(screen.queryByRole('slider')).toBeNull();
    await user.click(screen.getByRole('textbox', { name: 'The question you asked' }));
    await user.keyboard('Q');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.callsTo('POST /api/readings')).toHaveLength(1));
    expect(posted(fake)).toMatchObject({
      method: 'playing-cards',
      deck_ref: 'playing-cards-52@1.0.0',
    });
    expect(posted(fake).placements.map((p) => p.card_ref)).toEqual([
      'playing-cards-52/hearts-7',
      'playing-cards-52/spades-q',
      'playing-cards-52/clubs-10',
    ]);
  });
});

describe('ReadingWizard: I Ching', () => {
  async function chooseIChing() {
    const user = userEvent.setup({ delay: null });
    const select = await screen.findByRole('combobox', { name: 'Method' });
    await user.selectOptions(select, 'iching');
    return user;
  }

  it('has no deck, spread or card step, and nothing is filled in', async () => {
    api();
    render(ReadingWizard, { mode: 'new' });
    await chooseIChing();
    expect(screen.getByRole('button', { name: /The cast/ })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Deck' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Spread/ })).toBeNull();
    expect(screen.queryByRole('combobox', { name: /Card for/ })).toBeNull();
    // Not one technique and not one line is preselected.
    expect(document.querySelectorAll('input[name^="tech-"]').length).toBe(5);
    expect(
      document.querySelectorAll('input[name^="tech-"]:checked, input[name^="line-"]:checked'),
    ).toHaveLength(0);
  });

  it('keeps Save disabled, with the reason, until the technique and all six lines are set', async () => {
    const fake = api();
    render(ReadingWizard, { mode: 'new' });
    const user = await chooseIChing();
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    expect(save).toHaveAccessibleDescription(/Choose how you cast/);
    await user.click(screen.getByRole('radio', { name: /Three coins/ }));
    expect(save).toBeDisabled();
    expect(save).toHaveAccessibleDescription(/6 more lines/);
    await user.click(screen.getByRole('textbox', { name: 'The question you asked' }));
    await user.keyboard('What now?');
    await user.click(
      within(screen.getByRole('group', { name: /Line 1/ })).getAllByRole('radio')[1] as HTMLElement,
    );
    expect(save).toBeDisabled();
    expect(fake.callsTo('POST /api/readings')).toHaveLength(0);
  });

  it('records a cast with changing lines and saves the technique, the lines and no cards', async () => {
    const fake = api();
    render(ReadingWizard, { mode: 'new' });
    const user = await chooseIChing();
    await user.click(screen.getByRole('radio', { name: /Three coins/ }));
    await user.click(screen.getByRole('textbox', { name: 'The question you asked' }));
    await user.keyboard('What now?');
    // Line 1 holds focus after Tab from the technique group; the digits set it and move up.
    (
      within(screen.getByRole('group', { name: /Line 1/ })).getAllByRole('radio')[0] as HTMLElement
    ).focus();
    await user.keyboard('9788');
    await user.keyboard('76');
    const save = screen.getByRole('button', { name: 'Save' });
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);
    await waitFor(() => expect(fake.callsTo('POST /api/readings')).toHaveLength(1));
    const body = posted(fake);
    expect(body).toMatchObject({
      method: 'iching',
      deck_ref: null,
      spread_ref: null,
      placements: [],
      cast: { technique: 'three-coin', lines: [9, 7, 8, 8, 7, 6] },
    });
    expect(localStorage.getItem('seshatlas:recent:cast-technique')).toContain('three-coin');
  });

  it("shows a server finding at the cast, in the person's language", async () => {
    api({
      'POST /api/readings': () =>
        new Response(
          JSON.stringify({
            type: 'about:blank',
            title: 'The reading does not fit its method.',
            status: 422,
            code: 'READING_INVALID',
            errors: [
              {
                code: 'CAST_LINE_VALUE',
                detail: 'A line is 6, 7, 8 or 9.',
                pointer: '/body/cast/lines/2',
              },
            ],
          }),
          { status: 422, headers: { 'content-type': 'application/problem+json' } },
        ),
    });
    render(ReadingWizard, { mode: 'new' });
    const user = await chooseIChing();
    await user.click(screen.getByRole('radio', { name: /Three coins/ }));
    await user.click(screen.getByRole('textbox', { name: 'The question you asked' }));
    await user.keyboard('Q');
    (
      within(screen.getByRole('group', { name: /Line 1/ })).getAllByRole('radio')[0] as HTMLElement
    ).focus();
    await user.keyboard('787878');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findAllByText('A line is 6, 7, 8 or 9.')).not.toHaveLength(0);
  });

  it('is axe clean in en and zh-CN', async () => {
    api();
    const { container } = render(ReadingWizard, { mode: 'new' });
    await chooseIChing();
    expect(await axeViolations(container)).toEqual([]);
    i18n.locale = 'zh-CN';
    await waitFor(() => expect(screen.getByRole('button', { name: /起卦/ })).toBeInTheDocument());
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('ReadingWizard: method packs (ADR-0045)', () => {
  const wilhelm = 'kwongtn/iching-wilhelm@1.0.0';
  const packs = () => ({
    items: [
      {
        id: 'iching',
        name: 'I Ching',
        version: '1.0.0',
        ref: 'iching@1.0.0',
        adapter: 'iching',
        input_kind: 'cast' as const,
        source: 'builtin' as const,
        default: true,
      },
      {
        id: 'kwongtn/iching-wilhelm',
        name: 'I Ching (Wilhelm)',
        version: '1.0.0',
        ref: wilhelm,
        adapter: 'iching',
        input_kind: 'cast' as const,
        source: 'import' as const,
        active: true,
      },
    ],
  });
  // The data endpoint answers for whichever ref it is asked for, as the server does.
  const dataFor = ({ params }: { params: { ref: string } }) => {
    const [id = '', version = ''] = params.ref.split('@');
    return {
      id,
      name: id,
      version,
      ref: params.ref,
      adapter: 'iching',
      input_kind: 'cast' as const,
      source: 'builtin' as const,
      data: ichingData,
    };
  };
  const requested = (fake: ReturnType<typeof api>) =>
    fake
      .callsTo('GET /api/methods/:ref/data')
      .map((c) => (c.input as { params: { ref: string } }).params.ref);

  it('loads the active pack for a new cast and records the pack it showed', async () => {
    const fake = api({ 'GET /api/methods': packs, 'GET /api/methods/:ref/data': dataFor });
    render(ReadingWizard, { mode: 'new' });
    const user = userEvent.setup({ delay: null });
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Method' }), 'iching');
    await user.click(screen.getByRole('radio', { name: /Three coins/ }));
    await user.click(screen.getByRole('textbox', { name: 'The question you asked' }));
    await user.keyboard('What now?');
    (
      within(screen.getByRole('group', { name: /Line 1/ })).getAllByRole('radio')[0] as HTMLElement
    ).focus();
    await user.keyboard('978876');
    await waitFor(() => expect(requested(fake)).toEqual([wilhelm]));
    const save = screen.getByRole('button', { name: 'Save' });
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);
    await waitFor(() => expect(fake.callsTo('POST /api/readings')).toHaveLength(1));
    expect(posted(fake).method_pack).toBe(wilhelm);
  });

  it('shows an edited cast with the pack it is shown with, and keeps a missing recorded pack as it was', async () => {
    const existing = readingDetail([], { method: 'iching', deck_ref: null, spread_ref: null });
    existing.reading.cast = { technique: 'three-coin', lines: [9, 7, 8, 8, 7, 6] };
    existing.reading.method_pack = 'gone/iching@2.0.0';
    existing.method_pack = {
      recorded: 'gone/iching@2.0.0',
      shown: 'iching@1.0.0',
      shown_name: 'I Ching',
      substituted: true,
    };
    const fake = api({
      'GET /api/methods': packs,
      'GET /api/methods/:ref/data': dataFor,
      'PATCH /api/readings/:id': () => existing,
    });
    render(ReadingWizard, { mode: 'edit', existing });
    await waitFor(() => expect(requested(fake)).toEqual(['iching@1.0.0']));
    await userEvent.click(await screen.findByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/readings/:id')).toHaveLength(1));
    const sent = fake.callsTo('PATCH /api/readings/:id')[0]?.input as {
      body: Record<string, unknown>;
    };
    expect('method_pack' in sent.body).toBe(false);
  });

  it('lists two decks of one system and lets the person pick either', async () => {
    localStorage.setItem('seshatlas:recent:method', JSON.stringify('lenormand'));
    const all = [rwsDeck(), lenormandDeck(), kipperMiniDeck()];
    api({
      'GET /api/decks': () => all.map(summary),
      'GET /api/decks/:ref': ({ params }) =>
        all.find((d) => d.ref === params.ref || d.id === params.ref) ?? (all[0] as DeckDetail),
    });
    render(ReadingWizard, { mode: 'new' });
    const deck = await screen.findByRole('combobox', { name: 'Deck' });
    expect(
      within(deck)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Petit Lenormand (36) · 1.0.0', 'Kipper Mini · 1.0.0']);
    await userEvent.selectOptions(deck, 'fixture/kipper-mini@1.0.0');
    expect(deck).toHaveValue('fixture/kipper-mini@1.0.0');
    await userEvent.selectOptions(deck, 'petit-lenormand-36@1.0.0');
    expect(deck).toHaveValue('petit-lenormand-36@1.0.0');
  });
});
