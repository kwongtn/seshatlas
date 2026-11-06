import type { AnnotationView } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReviewRoute from '../../routes/library/review/+page.svelte';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { loggedIn } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import ReviewBadge from './ReviewBadge.svelte';

vi.mock('$app/state', () => import('../browse/test-env.svelte.js'));
vi.mock('$app/navigation', () => import('../browse/test-env.svelte.js'));

const NOW = '2026-11-05T10:00:00+08:00';
let store: AnnotationView[];

function view(n: number, o: Partial<AnnotationView>): AnnotationView {
  return {
    id: `0190a000-0000-7000-8000-${String(n).padStart(12, '0')}`,
    kind: 'card',
    pack_id: 'rws-1909',
    ref: 'major-00',
    locale: 'zh-CN',
    name: null,
    note: null,
    review: 'needs_review',
    review_note: null,
    label: 'The Fool',
    created_at: NOW,
    updated_at: NOW,
    deleted_at: null,
    ...o,
  };
}

function api() {
  return installFakeApi({
    'GET /api/annotations': ({ query }) => ({
      items: store.filter((a) => !query.review || a.review === query.review),
    }),
    'PUT /api/annotations': ({ body }) => {
      const a = store.find(
        (x) =>
          x.kind === body.kind &&
          x.pack_id === body.pack_id &&
          x.ref === body.ref &&
          x.locale === body.locale,
      ) as AnnotationView;
      Object.assign(a, body);
      return a;
    },
  });
}

beforeEach(() => {
  session.set(loggedIn);
  store = [
    view(1, { name: '傻瓜', review_note: 'Too literal?', note: 'n'.repeat(300) }),
    view(2, {
      kind: 'deck',
      pack_id: 'rws-1909',
      ref: '-',
      locale: null,
      label: 'Rider–Waite–Smith',
    }),
    view(3, { kind: 'position', pack_id: 'three-card', ref: 'past', locale: 'en', label: 'Past' }),
    view(4, { kind: 'hexagram', pack_id: 'gone-pack', ref: '1', locale: 'en', label: null }),
  ];
});
afterEach(() => {
  i18n.locale = 'en';
});

describe('ReviewBadge', () => {
  it('says it in words, with an icon that is only decoration', async () => {
    const { container } = render(ReviewBadge);
    expect(screen.getByText('Needs review')).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(await axeViolations()).toEqual([]);
  });
});

describe('Items I flagged for review', () => {
  it('lists them with the target, language, wording, notes and a link to the item', async () => {
    const fake = api();
    render(ReviewRoute);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Items I flagged for review' }),
    ).toBeInTheDocument();
    expect(fake.callsTo('GET /api/annotations')[0]?.input).toMatchObject({
      query: { review: 'needs_review' },
    });
    const rows = await screen.findAllByRole('listitem');
    expect(rows).toHaveLength(4);

    const fool = within(rows[0] as HTMLElement);
    expect(fool.getByRole('link', { name: 'The Fool' })).toHaveAttribute(
      'href',
      '/cards/rws-1909%2Fmajor-00',
    );
    expect(fool.getByText('Your wording: 傻瓜')).toHaveAttribute('lang', 'zh-CN');
    expect(fool.getByText('Review note: Too literal?')).toBeInTheDocument();
    expect(fool.getByText(/^Note: n{160}…$/)).toBeInTheDocument();
    expect(
      within(rows[1] as HTMLElement).getByRole('link', { name: 'Rider–Waite–Smith' }),
    ).toHaveAttribute('href', '/library/decks/rws-1909');
    expect(within(rows[1] as HTMLElement).getByText('All languages')).toBeInTheDocument();
    expect(within(rows[2] as HTMLElement).getByRole('link', { name: 'Past' })).toHaveAttribute(
      'href',
      '/library/spreads/three-card',
    );
    // A pack that is no longer installed has nothing to open.
    expect(within(rows[3] as HTMLElement).queryByRole('link')).not.toBeInTheDocument();
    expect(
      within(rows[3] as HTMLElement).getByText('gone-pack/1 (pack not installed)'),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('filters by pack and by language (an item for every language fits each language)', async () => {
    api();
    render(ReviewRoute);
    const pack = await screen.findByRole('combobox', { name: 'Pack' });
    expect([...(pack as HTMLSelectElement).options].map((o) => o.value)).toEqual([
      '',
      'gone-pack',
      'rws-1909',
      'three-card',
    ]);
    await userEvent.selectOptions(pack, 'rws-1909');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    await userEvent.selectOptions(pack, '');

    const language = screen.getByRole('combobox', { name: 'Language' });
    await userEvent.selectOptions(language, 'en');
    // Past and the hexagram are English; the deck is for every language.
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('3 items')).toBeInTheDocument();
    await userEvent.selectOptions(language, 'zh-CN');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);

    await userEvent.selectOptions(pack, 'three-card');
    expect(screen.getByText('Nothing matches these filters.')).toBeInTheDocument();
  });

  it('marks one approved with the same wording and note, and it leaves the list', async () => {
    const fake = api();
    render(ReviewRoute);
    await userEvent.click(await screen.findByRole('button', { name: 'Mark approved: The Fool' }));
    await waitFor(() => expect(fake.callsTo('PUT /api/annotations')).toHaveLength(1));
    expect(fake.callsTo('PUT /api/annotations')[0]?.input).toMatchObject({
      body: {
        kind: 'card',
        pack_id: 'rws-1909',
        ref: 'major-00',
        locale: 'zh-CN',
        name: '傻瓜',
        note: 'n'.repeat(300),
        review: 'approved',
        review_note: 'Too literal?',
      },
    });
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(3));
    expect(screen.queryByRole('link', { name: 'The Fool' })).not.toBeInTheDocument();
    expect(screen.getByText('Marked approved. It leaves this list.')).toBeInTheDocument();
  });

  it('says so when nothing is flagged', async () => {
    store = [];
    api();
    render(ReviewRoute);
    expect(await screen.findByText('Nothing is flagged for review')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('speaks Chinese', async () => {
    i18n.locale = 'zh-CN';
    api();
    render(ReviewRoute);
    expect(
      await screen.findByRole('heading', { level: 1, name: '我标记为待复核的项目' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: '标记为已确认：The Fool' }),
    ).toBeInTheDocument();
  });
});
