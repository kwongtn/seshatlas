import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Library from '../../routes/library/+page.svelte';
import DeckRoute from '../../routes/library/decks/[ref]/+page.svelte';
import SpreadRoute from '../../routes/library/spreads/[ref]/+page.svelte';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { BANDED_MODEL, rwsDeck, spread } from '../../test/fixtures.js';
import { i18n } from '../i18n/index.svelte.js';
import { goto, setUrl } from './test-env.svelte.js';

vi.mock('$app/state', () => import('./test-env.svelte.js'));
vi.mock('$app/navigation', () => import('./test-env.svelte.js'));

function api() {
  return installFakeApi({
    'GET /api/decks': () => [rwsDeck()],
    'GET /api/spreads': () => [spread('three-card'), spread('horseshoe-7')],
    'GET /api/decks/:ref': () => rwsDeck(),
    'GET /api/spreads/:ref': ({ params }) =>
      spread(params.ref.startsWith('horseshoe') ? 'horseshoe-7' : 'three-card'),
  });
}

afterEach(() => {
  i18n.locale = 'en';
});

describe('Library', () => {
  beforeEach(() => setUrl('/library'));

  it('lists decks and spreads in tabs kept in the URL', async () => {
    api();
    render(Library);
    expect(await screen.findByRole('link', { name: 'Rider–Waite–Smith (1909)' })).toHaveAttribute(
      'href',
      '/library/decks/rws-1909%401.0.0',
    );
    await userEvent.click(screen.getByRole('tab', { name: /Spreads/ }));
    expect(goto).toHaveBeenCalledWith('/library?tab=spreads', { replace: true, reset: false });
    const panel = await screen.findByRole('tabpanel');
    expect(within(panel).getByRole('link', { name: /Horseshoe/ })).toHaveAttribute(
      'href',
      '/library/spreads/horseshoe-7%401.0.0',
    );
    expect(within(panel).queryByText(/nconfirmed/)).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('Deck detail', () => {
  beforeEach(() => setUrl('/library/decks/rws-1909%401.0.0', { ref: 'rws-1909@1.0.0' }));

  it('groups the cards by arcana and suit, each linking to its card page', async () => {
    const fake = api();
    render(DeckRoute);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Rider–Waite–Smith (1909)' }),
    ).toBeInTheDocument();
    expect(fake.callsTo('GET /api/decks/:ref')[0]?.input).toMatchObject({
      params: { ref: 'rws-1909@1.0.0' },
    });
    const groups = screen
      .getAllByRole('heading', { level: 2 })
      .map((h) => h.textContent?.replace(/\s+/g, ' ').trim());
    expect(groups).toEqual(['Major arcana 22', 'Wands 14', 'Cups 14', 'Swords 14', 'Pentacles 14']);
    const cups = screen.getByRole('region', { name: /Cups/ });
    expect(within(cups).getAllByRole('link')).toHaveLength(14);
    expect(within(cups).getByRole('link', { name: 'Three of Cups' })).toHaveAttribute(
      'href',
      '/cards/rws-1909%2Fcups-03?deck=rws-1909%401.0.0',
    );
    expect(screen.getByText('CC0-1.0 AND MIT')).toBeInTheDocument();
    expect(screen.getByText('Upright or reversed')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('lists the bands of a banded deck with their angles', async () => {
    installFakeApi({
      'GET /api/decks/:ref': () => ({
        ...rwsDeck(),
        orientation_type: 'banded' as const,
        orientation_model: BANDED_MODEL,
        orientation_labels: {
          upright: 'Upright',
          right_tilt: 'Right tilt',
          reversed: 'Reversed',
          left_tilt: 'Left tilt',
        },
      }),
    });
    render(DeckRoute);
    const bands = await screen.findByRole('region', { name: 'Orientation bands' });
    expect(
      within(bands).getByRole('row', { name: 'Right tilt 22.5° to 157.5°' }),
    ).toBeInTheDocument();
    expect(within(bands).getAllByRole('row')).toHaveLength(5);
  });

  it('has no axe violations in Chinese', async () => {
    i18n.locale = 'zh-CN';
    installFakeApi({ 'GET /api/decks/:ref': () => rwsDeck(['zh-CN', 'en']) });
    render(DeckRoute);
    expect(await screen.findByRole('heading', { level: 2, name: /圣杯/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /大阿卡纳/ })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('Spread detail', () => {
  beforeEach(() => setUrl('/library/spreads/horseshoe-7%401.0.0', { ref: 'horseshoe-7@1.0.0' }));

  it('previews the layout and lists every position, with no "unconfirmed" note (horseshoe-7 is a plain built-in)', async () => {
    api();
    render(SpreadRoute);
    expect(await screen.findByRole('table', { name: 'Positions' })).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Positions' });
    expect(within(table).getAllByRole('row')).toHaveLength(8);
    expect(within(table).getByRole('rowheader', { name: 'Past' })).toBeInTheDocument();
    expect(document.querySelectorAll('.slot')).toHaveLength(7);
    expect(await axeViolations()).toEqual([]);
  });

  it('has no axe violations in Chinese', async () => {
    i18n.locale = 'zh-CN';
    api();
    render(SpreadRoute);
    expect(await screen.findByRole('table', { name: '牌位' })).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
