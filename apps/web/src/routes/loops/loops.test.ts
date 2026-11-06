import { toOffsetTimestamp } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '#lib/i18n/index.svelte.js';
import {
  followUp,
  openLoop,
  polyfillDialog,
  prediction,
  setPage,
  stubClipboard,
} from '#lib/llm/test-fixtures.svelte.js';
import { settings as appSettings } from '#lib/settings.svelte.js';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { ids, settings } from '../../test/fixtures.js';
import Page from './+page.svelte';

vi.mock('$app/state', () => import('#lib/llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/llm/test-fixtures.svelte.js'));
polyfillDialog();

const TZ = 'Asia/Kuala_Lumpur';
const inDays = (d: number) => toOffsetTimestamp(Date.now() + d * 86_400_000, TZ);
const FEED = 'https://diary.example/api/feeds/checkins.ics?token=abc';

function setup(
  items = [
    openLoop(1, inDays(3)),
    openLoop(2, inDays(-10)),
    openLoop(3, inDays(1)),
    openLoop(4, inDays(-2)),
  ],
  locale: 'en' | 'zh-CN' = 'en',
  feed: string | null = FEED,
) {
  appSettings.reset();
  const api = installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: locale, ics_feed_url: feed }),
    'GET /api/open-loops': () => ({ items, next_cursor: null }),
    'POST /api/readings/:id/followups': () => ({
      followup: followUp(),
      prediction: prediction({ status: 'confirmed' }),
    }),
  });
  setPage('/loops');
  render(Page);
  return api;
}

beforeEach(() => {
  i18n.locale = 'en';
});

describe('Open loops', () => {
  it('lists overdue check-ins first, oldest first, then the ones due soon', async () => {
    setup();
    const overdue = await screen.findByRole('region', { name: 'Overdue · 2' });
    const soon = screen.getByRole('region', { name: 'Coming up · 2' });
    expect(
      within(overdue)
        .getAllByText(/^Prediction \d$/)
        .map((p) => p.textContent),
    ).toEqual(['Prediction 2', 'Prediction 4']);
    expect(
      within(soon)
        .getAllByText(/^Prediction \d$/)
        .map((p) => p.textContent),
    ).toEqual(['Prediction 3', 'Prediction 1']);
    expect(overdue.compareDocumentPosition(soon) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(overdue).getByText('Due 10 days ago')).toBeInTheDocument();
    expect(within(soon).getByText('Due tomorrow')).toBeInTheDocument();
    expect(
      within(overdue).getAllByText('Written by Claude (anthropic/claude-fable-5-1)'),
    ).toHaveLength(2);
    expect(within(overdue).getByRole('link', { name: 'Question 2' })).toHaveAttribute(
      'href',
      `/readings/${ids.reading}`,
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('records what happened inline and takes the item off the list', async () => {
    const api = setup([openLoop(1, inDays(-1))]);
    await userEvent.click(await screen.findByRole('button', { name: 'Record what happened' }));
    const dialog = await screen.findByRole('dialog', { name: 'What happened?' });
    await userEvent.click(within(dialog).getByRole('radio', { name: 'It happened' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Nothing is waiting.')).toBeInTheDocument();
    expect(api.callsTo('POST /api/readings/:id/followups')[0]?.input).toMatchObject({
      params: { id: ids.reading },
      body: { prediction_id: openLoop(1, inDays(-1)).prediction.id, outcome: 'happened' },
    });
  });

  it('shows the calendar feed with Copy, or the way to turn it on', async () => {
    const writeText = stubClipboard();
    setup([]);
    expect(await screen.findByText('Nothing is waiting.')).toBeInTheDocument();
    expect(await screen.findByRole('textbox', { name: 'Calendar feed address' })).toHaveValue(FEED);
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(FEED));
  });

  it('links to Settings when the feed is off', async () => {
    setup([], 'en', null);
    expect(await screen.findByRole('link', { name: 'Open Settings' })).toHaveAttribute(
      'href',
      '/settings',
    );
  });

  it('has no axe violations in Chinese', async () => {
    i18n.locale = 'zh-CN';
    setup(undefined, 'zh-CN');
    expect(await screen.findByRole('region', { name: '已逾期 · 2' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
