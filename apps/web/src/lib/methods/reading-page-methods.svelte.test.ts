// The reading page for the M5 methods: the I Ching cast with its classical text, and the derived
// facts of a card method. The page itself is shared with tarot (its other behaviour: e2e).
import type { ReadingDetail } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReadingRoute from '../../routes/readings/[id]/+page.svelte';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { ids, loggedIn, readingDetail } from '../../test/fixtures.js';
import { gridSpread, lenormandDeck } from '../../test/fixtures-m5.js';
import { session } from '../api/client.svelte.js';
import { goto, setUrl } from '../browse/test-env.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { resetMethodCache } from './api.js';
import { ichingData } from './iching-fixture.js';

vi.mock('$app/state', () => import('../browse/test-env.svelte.js'));
vi.mock('$app/navigation', () => import('../browse/test-env.svelte.js'));
vi.mock('$app/paths', () => ({
  resolve: (route: string, params: Record<string, string> = {}) =>
    route.replace(/\[(\w+)\]/g, (_, k: string) => params[k] ?? ''),
}));

function ichingReading(): ReadingDetail {
  const base = readingDetail([], { method: 'iching', deck_ref: null, spread_ref: null });
  return {
    ...base,
    reading: {
      ...base.reading,
      cast: {
        technique: 'three-coin',
        lines: [9, 7, 8, 8, 7, 6],
        note: 'Cast at the kitchen table',
      },
    },
    deck: null,
    spread: null,
    placements: [],
    facts: { adapter: 'iching' },
  };
}

function lenormandReading(): ReadingDetail {
  const deck = lenormandDeck();
  const spread = gridSpread('grand-tableau-9x4');
  const base = readingDetail([], { method: 'lenormand' });
  const pick = (key: string, pos: string, n: number) => {
    const card = deck.cards.find((c) => c.key === key) ?? null;
    return {
      id: ids.placement(n),
      role: 'position' as const,
      position_key: pos,
      clarifies: null,
      card_ref: `petit-lenormand-36/${key}`,
      deck_override: null,
      rotation_deg: 0,
      orientation_key: 'upright',
      sequence: n,
      face_down: false,
      note: null,
      deck_ref: deck.ref,
      card,
      orientation_label: null,
      position: spread.positions.find((p) => p.key === pos) ?? null,
    };
  };
  const placements = [pick('01', 'r1c1', 1), pick('12', 'r2c3', 2)];
  return {
    ...base,
    reading: {
      ...base.reading,
      deck_ref: deck.ref,
      spread_ref: spread.ref,
      placements: placements.map(
        ({ deck_ref: _d, card: _c, orientation_label: _o, position: _p, ...p }) => p,
      ),
    },
    deck: { ref: deck.ref, name: deck.name, installed: true },
    spread,
    placements,
    facts: {
      adapter: 'playing-cards',
      positions: 2,
      suits: [{ suit: 'hearts', count: 2 }],
      colours: [{ colour: 'red', count: 2 }],
      jokers: 0,
      courts: 0,
      repeated_ranks: [],
      unknown: 0,
      orientations: [],
    },
  };
}

function api(detail: ReadingDetail) {
  const deck = lenormandDeck();
  return installFakeApi({
    'GET /api/readings/:id': () => detail,
    'GET /api/decks/:ref': () => deck,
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
  });
}

beforeEach(() => {
  session.set(loggedIn);
  resetMethodCache();
  setUrl(`/readings/${ids.reading}`, { id: ids.reading });
  goto.mockClear();
});
afterEach(() => {
  i18n.locale = 'en';
});

describe('reading page: I Ching', () => {
  it('shows the cast, both hexagrams and the classical text of the changing lines, with no card list', async () => {
    api(ichingReading());
    const { container } = render(ReadingRoute);
    expect(await screen.findByRole('heading', { name: /Cast|I Ching/ })).toBeInTheDocument();
    // 9 7 8 8 7 6: lines 1 and 6 change.
    expect(await screen.findByText(/Classical text/i)).toBeInTheDocument();
    expect(screen.getByText('Cast at the kitchen table')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Cards' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Method facts' })).toBeNull();
    expect(container.querySelectorAll('[lang="zh-Hant"]').length).toBeGreaterThan(0);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('is axe clean in zh-CN', async () => {
    i18n.locale = 'zh-CN';
    api(ichingReading());
    const { container } = render(ReadingRoute);
    await screen.findByText(/经文（公有领域/);
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('reading page: card methods', () => {
  it('shows the derived facts under a plain label, and house names on the Grand Tableau', async () => {
    api(lenormandReading());
    const { container } = render(ReadingRoute);
    expect(await screen.findByRole('heading', { name: 'Method facts' })).toBeInTheDocument();
    expect(screen.getByText(/not an interpretation/i)).toBeInTheDocument();
    // The cards of the reading are named by their house and the card of that number once the deck is loaded.
    expect(await screen.findByText('House 12, Birds')).toBeInTheDocument();
    expect(within(container).getAllByText('Rider').length).toBeGreaterThan(0);
    expect(await axeViolations(container)).toEqual([]);
  });

  const warned = (): ReadingDetail => ({
    ...lenormandReading(),
    warnings: [
      {
        severity: 'warning',
        code: 'CARD_DUPLICATE',
        pointer: '/placements/1/card_ref',
        message: 'This card is already in the reading.',
      },
      {
        severity: 'warning',
        code: 'CARD_DUPLICATE',
        pointer: '/placements/2/card_ref',
        message: 'This card is already in the reading.',
      },
      {
        severity: 'warning',
        code: 'FUTURE_CODE',
        pointer: '/x',
        message: 'Something the server added later.',
      },
    ],
  });

  it('lists the server warnings once per kind, calmly, and names suits in the facts', async () => {
    api(warned());
    const { container } = render(ReadingRoute);
    const notes = await screen.findByRole('region', { name: 'Notes on this reading' });
    const items = within(notes).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual([
      'A card appears more than once. That can be right, so nothing was changed.',
      'Something the server added later.', // a code the page does not know keeps the server's text
    ]);
    expect(within(notes).queryByRole('button')).toBeNull();
    expect(await screen.findByRole('table', { name: 'Suits' })).toHaveTextContent('Hearts2');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('says the same in Chinese', async () => {
    i18n.locale = 'zh-CN';
    api(warned());
    const { container } = render(ReadingRoute);
    const notes = await screen.findByRole('region', { name: '关于这次占卜的提示' });
    expect(within(notes).getAllByRole('listitem')[0]).toHaveTextContent('有一张牌出现了不止一次');
    expect(await screen.findByRole('table', { name: '花色' })).toHaveTextContent('红心2');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('shows no notes section when there are no warnings', async () => {
    api(lenormandReading());
    render(ReadingRoute);
    await screen.findByRole('heading', { name: 'Method facts' });
    expect(screen.queryByRole('region', { name: 'Notes on this reading' })).toBeNull();
  });
});

describe('reading page: method packs (ADR-0045)', () => {
  const withPack = (method_pack: NonNullable<ReadingDetail['method_pack']>): ReadingDetail => ({
    ...ichingReading(),
    method_pack,
  });
  const dataRefs = (fake: ReturnType<typeof api>) =>
    fake
      .callsTo('GET /api/methods/:ref/data')
      .map((c) => (c.input as { params: { ref: string } }).params.ref);

  it('loads the tables of the pack the reading is shown with, and says nothing extra for the built-in', async () => {
    const fake = api(
      withPack({
        recorded: 'iching@1.0.0',
        shown: 'iching@1.0.0',
        shown_name: 'I Ching',
        substituted: false,
      }),
    );
    render(ReadingRoute);
    await screen.findByText(/Classical text/i);
    expect(dataRefs(fake)).toEqual(['iching@1.0.0']);
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('names another pack the names come from, calmly and in one line', async () => {
    const fake = api(
      withPack({
        recorded: 'kwongtn/iching-wilhelm@1.0.0',
        shown: 'kwongtn/iching-wilhelm@1.0.0',
        shown_name: 'I Ching (Wilhelm)',
        substituted: false,
      }),
    );
    render(ReadingRoute);
    expect(await screen.findByRole('note')).toHaveTextContent('Names from I Ching (Wilhelm).');
    expect(dataRefs(fake)).toEqual(['kwongtn/iching-wilhelm@1.0.0']);
  });

  it('says the recorded pack is not installed and which one stands in, in en and zh-CN', async () => {
    api(
      withPack({
        recorded: 'gone/iching@2.0.0',
        shown: 'iching@1.0.0',
        shown_name: 'I Ching',
        substituted: true,
      }),
    );
    const { container, unmount } = render(ReadingRoute);
    const note = await screen.findByRole('note');
    expect(note).toHaveTextContent('Recorded with gone/iching@2.0.0, showing I Ching.');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
    unmount();
    i18n.locale = 'zh-CN';
    render(ReadingRoute);
    expect(await screen.findByRole('note')).toHaveTextContent(
      '保存时使用 gone/iching@2.0.0，现显示 I Ching。',
    );
  });

  it('falls back to the built-in tables for a payload without a pack', async () => {
    const fake = api(ichingReading());
    render(ReadingRoute);
    await screen.findByText(/Classical text/i);
    expect(dataRefs(fake)).toEqual(['iching']);
    expect(screen.queryByRole('note')).toBeNull();
  });
});
