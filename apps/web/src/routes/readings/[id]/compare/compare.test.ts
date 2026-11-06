import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { interpretation, prediction, setPage, uid } from '#lib/llm/test-fixtures.svelte.js';
import { axeViolations } from '../../../../test/axe.js';
import { installFakeApi } from '../../../../test/fake-api.js';
import { ids, readingDetail } from '../../../../test/fixtures.js';
import Page from './+page.svelte';

vi.mock('$app/state', () => import('#lib/llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/llm/test-fixtures.svelte.js'));

describe('Compare screen', () => {
  it('shows the latest interpretations side by side and patches a rating', async () => {
    const detail = readingDetail();
    const a = interpretation({
      id: uid('c', 1),
      created_at: '2026-10-31T18:00:00+08:00',
      body_markdown: 'First take.',
    });
    const b = interpretation({
      id: uid('c', 2),
      created_at: '2026-10-31T19:00:00+08:00',
      author: { type: 'human', name: 'Mei' },
      channel: 'manual',
      body_markdown: 'My own take.',
    });
    const c = interpretation({
      id: uid('c', 3),
      created_at: '2026-10-31T20:00:00+08:00',
      author: { type: 'llm', name: 'gpt-x', provider: 'openai', model: 'gpt-x', client_id: null },
      body_markdown: 'Third take.',
    });
    const old = interpretation({
      id: uid('c', 4),
      created_at: '2026-10-31T17:50:00+08:00',
      body_markdown: 'Oldest.',
    });
    detail.interpretations = [a, b, c, old];
    detail.predictions = [prediction({ interpretation_id: c.id, text: 'Ready by the 21st.' })];
    const api = installFakeApi({
      'GET /api/readings/:id': () => detail,
      'PATCH /api/interpretations/:id': ({ params, body }) => ({
        ...(detail.interpretations.find((i) => i.id === params.id) ?? c),
        rating: body.rating ?? null,
      }),
    });
    setPage(`/readings/${ids.reading}/compare`, { id: ids.reading });
    render(Page);

    const region = await screen.findByRole('region', { name: 'Interpretations side by side' });
    const columns = within(region).getAllByRole('article');
    expect(
      columns.map((col) => within(col).getByRole('heading', { level: 2 }).textContent?.trim()),
    ).toEqual([
      'Written by Claude (anthropic/claude-fable-5-1)',
      'Written by you',
      'Written by openai/gpt-x',
    ]);
    expect(within(region).queryByText('Oldest.')).toBeNull();
    expect(within(columns[2] as HTMLElement).getByText('Ready by the 21st.').tagName).toBe('MARK');
    // Three chosen: a fourth cannot be added until one is removed.
    expect(
      screen.getByRole('checkbox', { name: /Written by Claude.*Oct 31, 2026/, checked: false }),
    ).toBeDisabled();
    expect(await axeViolations()).toEqual([]);

    const third = columns[2] as HTMLElement;
    expect(within(third).getByText('Your own judgement')).toBeInTheDocument();
    await userEvent.click(within(third).getByRole('button', { name: '3 of 5' }));
    await waitFor(() =>
      expect(within(third).getByRole('button', { name: '3 of 5' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    expect(api.callsTo('PATCH /api/interpretations/:id')[0]?.input).toEqual({
      params: { id: c.id },
      body: { rating: 3 },
    });
    await userEvent.click(within(third).getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(api.callsTo('PATCH /api/interpretations/:id')).toHaveLength(2));
    expect(api.callsTo('PATCH /api/interpretations/:id')[1]?.input).toEqual({
      params: { id: c.id },
      body: { rating: null },
    });
  });

  it('explains when there is not enough to compare', async () => {
    const detail = readingDetail();
    detail.interpretations = [interpretation()];
    installFakeApi({ 'GET /api/readings/:id': () => detail });
    setPage(`/readings/${ids.reading}/compare`, { id: ids.reading });
    render(Page);
    expect(await screen.findByText('Nothing to compare yet')).toBeInTheDocument();
  });
});
