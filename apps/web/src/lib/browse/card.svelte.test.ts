import {
  AppError,
  type CardPage,
  type CardView,
  type PersonalOverlay,
  type ResolvedMeaningView,
  type Settings,
} from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CardRoute from '../../routes/cards/[card]/+page.svelte';
import { axeViolations } from '../../test/axe.js';
import { type Handlers, installFakeApi } from '../../test/fake-api.js';
import {
  loggedIn,
  readingSummary,
  rwsDeck,
  settings as settingsFixture,
} from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import { toasts } from '../toast.svelte.js';
import { goto, lastGoto, setUrl } from './test-env.svelte.js';

vi.mock('$app/state', () => import('./test-env.svelte.js'));
vi.mock('$app/navigation', () => import('./test-env.svelte.js'));

const base = { kind: 'base', id: 'rws-1909', version: '1.0.0', locale: 'en' } as const;
const personal = { kind: 'personal', id: 'personal', version: '1' } as const;
const moon = rwsDeck().cards.find((c) => c.key === 'major-18') as CardView;

let overlay: PersonalOverlay;
let current: Settings;

/** The server's view: the base meaning, with the personal overlay laid over it. */
function cardPage(orientation = 'upright'): CardPage {
  const patch = overlay.cards['major-18'] ?? {};
  const sources: ResolvedMeaningView['sources'] = [
    { field: 'keywords', layer: base, op: 'set' },
    { field: 'text', layer: base, op: 'set' },
    {
      field: 'orientation_text',
      layer: { kind: 'deck', id: 'rws-1909', version: '1.0.0' },
      op: 'set',
    },
  ];
  if (patch.text) sources.push({ field: 'text', layer: personal, op: 'replace' });
  return {
    card: moon,
    deck: { ref: 'rws-1909@1.0.0', name: 'Rider–Waite–Smith', installed: true },
    meaning: {
      card_key: 'major-18',
      orientation_key: orientation,
      keywords: ['intuition', 'dreams'],
      text: patch.text ?? 'Illusion, intuition, the unseen.',
      orientation_text:
        orientation === 'reversed' ? 'Confusion clearing.' : 'Trust what is half seen.',
      correspondences: {},
      notes: [],
      sources,
    },
    orientations: [
      { key: 'upright', label: 'Upright', count: 2 },
      { key: 'reversed', label: 'Reversed', count: 1 },
    ],
    readings: { items: [readingSummary()], next_cursor: null },
    total: 1,
  };
}

function api(overrides: Handlers = {}) {
  return installFakeApi({
    'GET /api/settings': () => current,
    'GET /api/cards/:card': ({ query }) => cardPage(query.orientation),
    'GET /api/overlays/personal/:deck_id': () => overlay,
    'PUT /api/overlays/personal/:deck_id': ({ body }) => {
      overlay = { ...overlay, ...body, updated_at: '2026-10-31T18:00:00+08:00' };
      return overlay;
    },
    ...overrides,
  });
}

beforeEach(() => {
  overlay = {
    deck_id: 'rws-1909',
    locale: 'en',
    cards: { 'major-01': { notes: 'Keep me.' } },
    position_meanings: { 'three-card': { p1: { 'major-01': 'A start.' } } },
    updated_at: '2026-10-01T09:00:00+08:00',
  };
  current = settingsFixture();
  session.set(loggedIn);
  settings.reset();
  setUrl('/cards/tarot%3Amajor%3A18', { card: 'tarot:major:18' });
});

afterEach(() => {
  i18n.locale = 'en';
  toasts.clear();
});

describe('Card page', () => {
  it('shows the meaning with where each part came from, and the readings with the card', async () => {
    const fake = api();
    render(CardRoute);
    expect(await screen.findByRole('heading', { level: 1, name: 'The Moon' })).toBeInTheDocument();
    expect(fake.fetch.mock.calls.find(([u]) => String(u).includes('/api/cards/'))?.[0]).toContain(
      '/api/cards/tarot%3Amajor%3A18',
    );
    const meaning = screen.getByRole('region', { name: 'Meaning' });
    expect(within(meaning).getAllByText('Base meanings · en')).toHaveLength(2);
    expect(within(meaning).getByText('Deck')).toBeInTheDocument();
    expect(within(meaning).getByText('Trust what is half seen.')).toBeInTheDocument();
    expect(screen.queryByText(/built-in Chinese meanings are empty/)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '1 reading with this card' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'When will the Lighthouse beta be ready?' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All cards in Rider–Waite–Smith' })).toHaveAttribute(
      'href',
      '/library/decks/rws-1909%401.0.0',
    );

    await userEvent.click(screen.getByRole('radio', { name: 'Reversed (recorded once)' }));
    expect(lastGoto()).toBe('/cards/tarot%3Amajor%3A18?orientation=reversed');
    expect(goto.mock.calls.at(-1)?.[1]).toEqual({ replace: true, reset: false });
    expect(await screen.findByText('Confusion clearing.')).toBeInTheDocument();
    expect(fake.callsTo('GET /api/cards/:card').at(-1)?.input).toMatchObject({
      query: { orientation: 'reversed' },
    });
  });

  it('takes a card ref as one encoded path segment', async () => {
    setUrl('/cards/rws-1909%2Fmajor-18', { card: 'rws-1909/major-18' });
    const fake = api();
    render(CardRoute);
    await screen.findByRole('heading', { level: 1, name: 'The Moon' });
    expect(fake.callsTo('GET /api/cards/:card')[0]?.input).toMatchObject({
      params: { card: 'rws-1909/major-18' },
    });
    expect(fake.fetch.mock.calls.map(([u]) => String(u))).toContain(
      '/api/cards/rws-1909%2Fmajor-18',
    );
  });

  it('hints that the Chinese meanings are empty when English text is shown to a Chinese-first reader', async () => {
    current = settingsFixture({ card_language: 'zh-CN' });
    api();
    render(CardRoute);
    expect(await screen.findByRole('note')).toHaveTextContent(
      'The built-in Chinese meanings are empty',
    );
  });

  it('saves this card’s patch into the whole personal overlay and refreshes the provenance', async () => {
    const fake = api();
    render(CardRoute);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit your meaning' }));
    const editor = await screen.findByRole('textbox', { name: /^In general/ });
    await userEvent.type(editor, 'My moon: the tide.');
    await userEvent.type(screen.getByRole('textbox', { name: 'Add a keyword' }), 'tide{Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'dreams', pressed: false }));
    await userEvent.type(
      screen.getByRole('textbox', { name: /^Reversed: your meaning/ }),
      'Fog lifting.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(fake.callsTo('PUT /api/overlays/personal/:deck_id')).toHaveLength(1),
    );
    expect(fake.callsTo('PUT /api/overlays/personal/:deck_id')[0]?.input).toEqual({
      params: { deck_id: 'rws-1909' },
      query: undefined,
      body: {
        locale: 'en',
        cards: {
          'major-01': { notes: 'Keep me.' },
          'major-18': {
            keywords_add: ['tide'],
            keywords_remove: ['dreams'],
            text: 'My moon: the tide.',
            by_orientation: { reversed: 'Fog lifting.' },
          },
        },
        position_meanings: { 'three-card': { p1: { 'major-01': 'A start.' } } },
      },
    });
    await waitFor(() => expect(fake.callsTo('GET /api/cards/:card')).toHaveLength(2));
    const meaning = screen.getByRole('region', { name: 'Meaning' });
    expect(await within(meaning).findByText('Your notes')).toBeInTheDocument();
    expect(within(meaning).getByText('My moon: the tide.')).toBeInTheDocument();
    expect(toasts.items.at(-1)?.message).toBe('Your meaning is saved.');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Edit your meaning' })).toHaveFocus(),
    );
  });

  it('shows a validation error at its field', async () => {
    api({
      'PUT /api/overlays/personal/:deck_id': () => {
        throw new AppError('VALIDATION_FAILED', {
          errors: [
            {
              code: 'TOO_BIG',
              detail: 'Too long: at most 20000 characters.',
              pointer: '/body/cards/major-18/text',
            },
          ],
        });
      },
    });
    render(CardRoute);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit your meaning' }));
    await userEvent.type(await screen.findByRole('textbox', { name: /^In general/ }), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const field = screen.getByRole('textbox', { name: /^In general/ });
    await waitFor(() => expect(field).toHaveAttribute('aria-invalid', 'true'));
    expect(field).toHaveAccessibleDescription(/Too long: at most 20000 characters\./);
  });

  it('has no axe violations in English or Chinese', async () => {
    api();
    const first = render(CardRoute);
    await screen.findByRole('heading', { level: 1, name: 'The Moon' });
    await userEvent.click(screen.getByRole('button', { name: 'Edit your meaning' }));
    await screen.findByRole('textbox', { name: /^In general/ });
    expect(await axeViolations()).toEqual([]);
    first.unmount();

    current = settingsFixture({ ui_locale: 'zh-CN' });
    settings.reset();
    render(CardRoute);
    expect(await screen.findByRole('heading', { level: 2, name: '含义' })).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent('内置的中文含义暂时是空的');
    expect(await axeViolations()).toEqual([]);
  });
});
