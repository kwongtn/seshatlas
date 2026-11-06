import { AppError, type ReadingSummary, type Settings } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Timeline from '../../routes/timeline/+page.svelte';
import { axeViolations } from '../../test/axe.js';
import { type Handlers, installFakeApi } from '../../test/fake-api.js';
import {
  loggedIn,
  readingSummary,
  rwsDeck,
  settings as settingsFixture,
  spread,
} from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import { toasts } from '../toast.svelte.js';
import { dayRange } from './filters.js';
import { goto, lastGoto, setUrl } from './test-env.svelte.js';

vi.mock('$app/state', () => import('./test-env.svelte.js'));
vi.mock('$app/navigation', () => import('./test-env.svelte.js'));

const TZ = 'Asia/Kuala_Lumpur';
const id = (n: number) => `0192f3b2-7c1e-7a00-8000-${String(n).padStart(12, '0')}`;
const summary = (
  n: number,
  occurred_at: string,
  extra: Partial<ReadingSummary> = {},
): ReadingSummary => ({
  ...readingSummary(),
  id: id(n),
  occurred_at,
  question: `Question ${n}`,
  ...extra,
});

let current: Settings;
const active = () => screen.findByRole('region', { name: 'Showing' });

function api(overrides: Handlers = {}) {
  return installFakeApi({
    'GET /api/settings': () => current,
    'PUT /api/settings': ({ body }) => {
      current = { ...current, ...body, saved_filters: body.saved_filters };
      return current;
    },
    'GET /api/readings': ({ query }) =>
      query.cursor === 'page-2'
        ? { items: [summary(3, '2026-09-02T10:00:00+08:00')], next_cursor: null }
        : {
            items: [
              summary(1, '2026-10-30T09:00:00+08:00'),
              summary(2, '2026-10-02T09:00:00+08:00'),
            ],
            next_cursor: 'page-2',
          },
    'GET /api/decks': () => [rwsDeck()],
    'GET /api/spreads': () => [spread('horseshoe-7')],
    'GET /api/tags': () => {
      throw new AppError('SERVICE_UNAVAILABLE');
    },
    'GET /api/decks/:ref': () => rwsDeck(),
    'GET /api/calendar': ({ query }) => ({
      days: query.kind
        ? ['2026-10-29', '2026-10-30', '2026-10-31'].map((date) => ({ date, count: 1 }))
        : [
            { date: '2026-10-12', count: 3 },
            { date: '2026-10-30', count: 1 },
          ],
    }),
    ...overrides,
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-31T04:00:00Z')); // noon in Kuala Lumpur
  current = settingsFixture();
  session.set(loggedIn);
  settings.reset();
  setUrl('/timeline');
});

afterEach(() => {
  vi.useRealTimers();
  i18n.locale = 'en';
  toasts.clear();
});

describe('Timeline', () => {
  it('groups readings by month and loads the next page with the cursor', async () => {
    const fake = api();
    render(Timeline);
    expect(
      await screen.findByRole('heading', { level: 3, name: 'October 2026' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Question 1' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Question 2' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(
      await screen.findByRole('heading', { level: 4, name: 'Question 3' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'September 2026' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    expect(screen.getByText('1 more reading loaded')).toBeInTheDocument();
    const reads = fake.callsTo('GET /api/readings');
    expect(reads).toHaveLength(2);
    expect(reads[1]?.input).toMatchObject({ query: { cursor: 'page-2', sort: 'occurred_desc' } });
  });

  it('reads filters from the URL, shows them as chips and removes one with a navigation', async () => {
    setUrl('/timeline?tags=work&canonical=tarot:major:18&has_photo=true');
    const fake = api();
    render(Timeline);
    expect(await within(await active()).findByText('Card: The Moon')).toBeInTheDocument();
    expect(within(await active()).getByText('Tag: work')).toBeInTheDocument();
    expect(within(await active()).getByText('With a photo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters (3)' })).toBeInTheDocument();
    expect(fake.callsTo('GET /api/readings')[0]?.input).toMatchObject({
      query: { tags: ['work'], canonical: ['tarot:major:18'], has_photo: true },
    });

    await userEvent.click(screen.getByRole('button', { name: 'Remove Tag: work' }));
    expect(lastGoto()).toBe('/timeline?canonical=tarot%3Amajor%3A18&has_photo=true');
    expect(goto.mock.calls.at(-1)?.[1]).toEqual({ reset: false });
    await waitFor(() => expect(fake.callsTo('GET /api/readings')).toHaveLength(2));
    expect(fake.callsTo('GET /api/readings')[1]?.input).not.toMatchObject({
      query: { tags: ['work'] },
    });
    expect(screen.queryByText('Tag: work')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Filters (2)' })).toHaveFocus());
  });

  it('applies the filter panel as one navigation, and takes typed tags while tag suggestions are down', async () => {
    api();
    render(Timeline);
    await screen.findByRole('heading', { level: 4, name: 'Question 1' });
    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const sheet = screen.getByRole('dialog', { name: 'Filter readings' });
    await userEvent.selectOptions(within(sheet).getByLabelText('Kind'), 'daily_draw');
    expect(
      within(sheet).getByText(/Tag suggestions are not available right now/),
    ).toBeInTheDocument();
    await userEvent.type(within(sheet).getByRole('combobox', { name: 'Tags' }), 'Work{Enter}');
    expect(within(sheet).getByText('work')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Show readings' }));
    expect(lastGoto()).toBe('/timeline?kind=daily_draw&tags=work');
    expect(within(await active()).getByText('Daily cards')).toBeInTheDocument();
  });

  it('saves the current filter into settings and removes it with undo', async () => {
    setUrl('/timeline?tags=work');
    const fake = api();
    render(Timeline);
    await userEvent.click(await screen.findByRole('button', { name: 'Save filter' }));
    await userEvent.type(screen.getByLabelText('Name'), 'Work');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.callsTo('PUT /api/settings')).toHaveLength(1));
    expect(fake.callsTo('PUT /api/settings')[0]?.input).toMatchObject({
      body: { saved_filters: [{ name: 'Work', filter: { tags: ['work'] } }] },
    });
    const link = await screen.findByRole('link', { name: 'Work' });
    expect(link).toHaveAttribute('href', '/timeline?tags=work');

    await userEvent.click(screen.getByRole('button', { name: 'Remove saved filter Work' }));
    await waitFor(() => expect(fake.callsTo('PUT /api/settings')).toHaveLength(2));
    expect(fake.callsTo('PUT /api/settings')[1]?.input).toMatchObject({
      body: { saved_filters: [] },
    });
    expect(toasts.items.at(-1)?.message).toBe('Removed “Work”.');
    await toasts.items.at(-1)?.action?.run();
    expect(fake.callsTo('PUT /api/settings')[2]?.input).toMatchObject({
      body: { saved_filters: [{ name: 'Work' }] },
    });
  });

  it('labels every day of the calendar and moves through it with the keyboard', async () => {
    const fake = api();
    render(Timeline);
    const grid = await screen.findByRole('grid', { name: 'Readings per day over the past year' });
    expect(fake.callsTo('GET /api/calendar')[0]?.input).toMatchObject({
      query: { from: '2025-10-27', to: '2026-11-01' },
    });
    expect(within(grid).getByRole('button', { name: '3 readings, Oct 12, 2026' })).toHaveAttribute(
      'tabindex',
      '-1',
    );
    expect(
      within(grid).getByRole('button', { name: '1 reading, Oct 30, 2026' }),
    ).toBeInTheDocument();
    const today = within(grid).getByRole('button', { name: 'No readings, Oct 31, 2026' });
    expect(today).toHaveAttribute('tabindex', '0');
    expect(
      within(grid)
        .getAllByRole('button')
        .filter((b) => b.tabIndex === 0),
    ).toHaveLength(1);

    today.focus();
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowDown}{ArrowDown}');
    const day = within(grid).getByRole('button', { name: '3 readings, Oct 12, 2026' });
    expect(day).toHaveFocus();
    expect(day).toHaveAttribute('tabindex', '0');
    await userEvent.keyboard('{Enter}');
    const range = dayRange('2026-10-12', TZ);
    expect(lastGoto()).toBe(`/timeline?${new URLSearchParams(range)}`);
    await waitFor(() => expect(day).toHaveAttribute('aria-pressed', 'true'));
    expect(within(await active()).getByText('Oct 12, 2026')).toBeInTheDocument();
    expect(fake.callsTo('GET /api/readings').at(-1)?.input).toMatchObject({ query: range });
  });

  it('hides the streak by default and counts the run of daily cards when turned on', async () => {
    api();
    const first = render(Timeline);
    await screen.findByRole('grid');
    expect(screen.queryByText(/in a row/)).not.toBeInTheDocument();
    first.unmount();

    current = settingsFixture({ show_streaks: true });
    settings.reset();
    api();
    render(Timeline);
    expect(await screen.findByText('3 days in a row with a daily card')).toBeInTheDocument();
  });

  it('says what to do when there is nothing, and retries after an error', async () => {
    let fail = true;
    const fake = api({
      'GET /api/readings': () => {
        if (fail) throw new AppError('INTERNAL');
        return { items: [], next_cursor: null };
      },
    });
    render(Timeline);
    expect(await screen.findByRole('alert')).toHaveTextContent('The server had a problem');
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Your timeline is empty')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New reading' })).toHaveAttribute(
      'href',
      '/readings/new',
    );
    expect(fake.callsTo('GET /api/readings')).toHaveLength(2);
  });

  it('has no axe violations in English or Chinese', async () => {
    setUrl('/timeline?tags=work');
    api();
    const first = render(Timeline);
    await screen.findByRole('heading', { level: 4, name: 'Question 1' });
    await screen.findByRole('grid');
    expect(await axeViolations()).toEqual([]);
    first.unmount();

    current = settingsFixture({ ui_locale: 'zh-CN' });
    settings.reset();
    api();
    render(Timeline);
    expect(await screen.findByRole('heading', { level: 1, name: '时间线' })).toBeInTheDocument();
    await screen.findByRole('heading', { level: 4, name: 'Question 1' });
    await screen.findByRole('grid', { name: '过去一年每天的占卜次数' });
    expect(
      within(screen.getByRole('region', { name: '当前条件' })).getByText('标签：work'),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
