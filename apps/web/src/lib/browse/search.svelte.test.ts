import { AppError, type SearchResult } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Search from '../../routes/search/+page.svelte';
import { axeViolations } from '../../test/axe.js';
import { type Handlers, installFakeApi } from '../../test/fake-api.js';
import { readingSummary } from '../../test/fixtures.js';
import { i18n } from '../i18n/index.svelte.js';
import { goto, setUrl } from './test-env.svelte.js';

vi.mock('$app/state', () => import('./test-env.svelte.js'));
vi.mock('$app/navigation', () => import('./test-env.svelte.js'));

function result(q: string): SearchResult {
  const text = `Drew the ${q} after the planning call.`;
  const at = text.indexOf(q);
  return {
    readings: {
      items: [
        {
          ...readingSummary(),
          question: `About ${q}`,
          snippet: { field: 'context_notes', text, highlights: [[at, at + q.length]] },
        },
      ],
      next_cursor: null,
    },
    cards: [
      {
        card_ref: 'rws-1909/major-18',
        canonical: 'tarot:major:18',
        name: 'The Moon',
        deck: { ref: 'rws-1909@1.0.0', name: 'Rider–Waite–Smith', installed: true },
        thumb_url: null,
      },
    ],
    tags: [{ name: 'night', color: null, description: null, count: 4 }],
  };
}

function api(overrides: Handlers = {}) {
  return installFakeApi({ 'GET /api/search': ({ query }) => result(query.q), ...overrides });
}

beforeEach(() => setUrl('/search'));
afterEach(() => {
  i18n.locale = 'en';
});

describe('Search', () => {
  it('focuses the field, debounces typing into one request and keeps ?q= in the URL', async () => {
    const fake = api();
    render(Search);
    const box = screen.getByRole('searchbox', { name: 'Search your diary' });
    await waitFor(() => expect(box).toHaveFocus());
    expect(screen.getByText('What are you looking for?')).toBeInTheDocument();

    await userEvent.type(box, 'moon');
    await waitFor(() => expect(fake.callsTo('GET /api/search')).toHaveLength(1));
    expect(fake.callsTo('GET /api/search')[0]?.input).toMatchObject({ query: { q: 'moon' } });
    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith('/search?q=moon', { replace: true, reset: false });

    const readings = await screen.findByRole('region', { name: 'Readings' });
    expect(within(readings).getByText('moon', { selector: 'mark' })).toBeInTheDocument();
    expect(
      within(readings).getByRole('link', { name: 'All matching readings in the timeline' }),
    ).toHaveAttribute('href', '/timeline?q=moon&sort=relevance');
    expect(screen.getByRole('link', { name: /The Moon/ })).toHaveAttribute(
      'href',
      '/cards/tarot%3Amajor%3A18?deck=rws-1909%401.0.0',
    );
    expect(screen.getByRole('link', { name: 'night · 4' })).toHaveAttribute(
      'href',
      '/timeline?tags=night',
    );
    expect(screen.getByRole('status')).toHaveTextContent('1 reading, 1 card, 1 tag');
    expect(box).toHaveFocus();
  });

  it('aborts the request for an older query', async () => {
    let release: (() => void) | undefined;
    const fake = api({
      'GET /api/search': async ({ query }) => {
        if (query.q === 'sun') await new Promise<void>((r) => (release = r));
        return result(query.q);
      },
    });
    setUrl('/search?q=sun');
    render(Search);
    const box = screen.getByRole('searchbox');
    expect(box).toHaveValue('sun');
    await waitFor(() => expect(fake.callsTo('GET /api/search')).toHaveLength(1));
    await userEvent.type(box, ' card');
    await waitFor(() => expect(fake.callsTo('GET /api/search')).toHaveLength(2));
    const first = fake.fetch.mock.calls[0]?.[1] as RequestInit;
    expect(first.signal?.aborted).toBe(true);
    release?.();
    expect(await screen.findByRole('heading', { name: 'About sun card' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'About sun' })).not.toBeInTheDocument();
  });

  it('follows the URL back to an earlier query', async () => {
    api();
    setUrl('/search?q=moon');
    render(Search);
    expect(await screen.findByRole('heading', { name: 'About moon' })).toBeInTheDocument();
    setUrl('/search?q=star');
    await waitFor(() => expect(screen.getByRole('searchbox')).toHaveValue('star'));
    expect(await screen.findByRole('heading', { name: 'About star' })).toBeInTheDocument();
  });

  it('says when nothing matches, and offers a retry while the server is not ready', async () => {
    let ready = false;
    const fake = api({
      'GET /api/search': () => {
        if (!ready) throw new AppError('SERVICE_UNAVAILABLE');
        return { readings: { items: [], next_cursor: null }, cards: [], tags: [] };
      },
    });
    setUrl('/search?q=月亮');
    render(Search);
    expect(await screen.findByRole('alert')).toHaveTextContent('The server is not ready yet');
    ready = true;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Nothing found for “月亮”')).toBeInTheDocument();
    expect(fake.callsTo('GET /api/search')).toHaveLength(2);
  });

  it('has no axe violations in English or Chinese', async () => {
    api();
    setUrl('/search?q=moon');
    const first = render(Search);
    await screen.findByRole('heading', { name: 'About moon' });
    expect(await axeViolations()).toEqual([]);
    first.unmount();

    i18n.locale = 'zh-CN';
    render(Search);
    expect(screen.getByRole('searchbox', { name: '搜索你的日记' })).toBeInTheDocument();
    await screen.findByRole('heading', { name: 'About moon' });
    expect(screen.getByRole('link', { name: '在时间线中查看全部匹配的占卜' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
