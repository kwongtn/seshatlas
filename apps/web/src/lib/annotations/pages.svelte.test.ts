// The panel and the badges where the pages use them: the card page, a deck and a spread.
import type { AnnotationView, CardPage, CardView } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CardRoute from '../../routes/cards/[card]/+page.svelte';
import DeckRoute from '../../routes/library/decks/[ref]/+page.svelte';
import SpreadRoute from '../../routes/library/spreads/[ref]/+page.svelte';
import { type Handlers, installFakeApi } from '../../test/fake-api.js';
import { loggedIn, rwsDeck, settings as settingsFixture, spread } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { setUrl } from '../browse/test-env.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';

vi.mock('$app/state', () => import('../browse/test-env.svelte.js'));
vi.mock('$app/navigation', () => import('../browse/test-env.svelte.js'));

const NOW = '2026-11-05T10:00:00+08:00';
const fool = rwsDeck().cards.find((c) => c.key === 'major-00') as CardView;

const flag = (kind: AnnotationView['kind'], packId: string, ref: string): AnnotationView => ({
  id: '0190a000-0000-7000-8000-000000000001',
  kind,
  pack_id: packId,
  ref,
  locale: 'en',
  name: null,
  note: null,
  review: 'needs_review',
  review_note: null,
  label: null,
  created_at: NOW,
  updated_at: NOW,
  deleted_at: null,
});

function api(flags: AnnotationView[], extra: Handlers = {}) {
  return installFakeApi({
    'GET /api/settings': () => settingsFixture(),
    'GET /api/annotations': ({ query }) => ({
      items: flags.filter((a) => a.pack_id === query.pack_id && a.review === query.review),
    }),
    ...extra,
  });
}

beforeEach(() => {
  session.set(loggedIn);
  settings.reset();
});
afterEach(() => {
  i18n.locale = 'en';
});

describe('Annotations on the pages', () => {
  it('card page: a badge beside the title when flagged, and a collapsed panel that loads on demand', async () => {
    setUrl('/cards/rws-1909%2Fmajor-00', { card: 'rws-1909/major-00' });
    const page: CardPage = {
      card: fool,
      deck: { ref: 'rws-1909@1.0.0', name: 'Rider–Waite–Smith', installed: true },
      meaning: {
        card_key: 'major-00',
        orientation_key: 'upright',
        keywords: [],
        correspondences: {},
        notes: [],
        sources: [],
      },
      orientations: [{ key: 'upright', label: 'Upright', count: 0 }],
      readings: { items: [], next_cursor: null },
      total: 0,
    };
    const fake = api([flag('card', 'rws-1909', 'major-00')], {
      'GET /api/cards/:card': () => page,
    });
    render(CardRoute);
    const heading = await screen.findByRole('heading', { level: 1, name: fool.name });
    expect(await screen.findByText('Needs review')).toBeInTheDocument();
    expect(heading.closest('header')).toContainElement(screen.getByText('Needs review'));
    const toggle = screen.getByRole('button', {
      name: 'Edit wording, add a note or flag for review',
    });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // Only the flags (review=needs_review) were asked for until the panel is opened.
    expect(
      fake
        .callsTo('GET /api/annotations')
        .every((c) => (c.input as { query: { review?: string } }).query.review),
    ).toBe(true);
    await userEvent.click(toggle);
    expect(await screen.findByRole('textbox', { name: 'Your wording' })).toBeInTheDocument();
  });

  it('deck page: badges on flagged cards and a deck panel', async () => {
    setUrl('/library/decks/rws-1909%401.0.0', { ref: 'rws-1909@1.0.0' });
    api([flag('card', 'rws-1909', 'major-00')], { 'GET /api/decks/:ref': () => rwsDeck() });
    render(DeckRoute);
    const link = await screen.findByRole('link', {
      name: new RegExp(`${fool.name}.*Needs review`),
    });
    expect(within(link).getByText('Needs review')).toBeInTheDocument();
    expect(screen.getAllByText('Needs review')).toHaveLength(1);
    expect(
      screen.getByRole('button', { name: 'Edit wording, add a note or flag for review' }),
    ).toBeInTheDocument();
  });

  it('spread page: a badge on a flagged position and a compact panel per position', async () => {
    setUrl('/library/spreads/three-card', { ref: 'three-card' });
    const s = spread('three-card');
    const first = s.positions[0];
    expect(first).toBeDefined();
    api([flag('position', 'three-card', first?.key ?? '')], { 'GET /api/spreads/:ref': () => s });
    render(SpreadRoute);
    const row = (
      await screen.findByRole('rowheader', { name: new RegExp(first?.label ?? '') })
    ).closest('tr') as HTMLElement;
    expect(await within(row).findByText('Needs review')).toBeInTheDocument();
    expect(
      within(row).getByRole('button', { name: `Edit wording or flag for review: ${first?.label}` }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Needs review')).toHaveLength(1);
  });
});
