// The retention banner (M9 W3, D11): it lists, it never deletes, and it draws nothing when nobody is due.
import type { RetentionRow } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { installFakeApi } from '../../../test/fake-api.js';
import { loadArea, setUiLocale } from '../../i18n/index.svelte.js';
import { uid } from '../../llm/test-fixtures.svelte.js';
import RetentionBanner from './RetentionBanner.svelte';

beforeAll(() => loadArea('professionalReport'));
afterEach(() => setUiLocale('en'));

const row = (n: number, over: Partial<RetentionRow> = {}): RetentionRow => ({
  entity_id: uid('d', n),
  name: `Client ${n}`,
  purge_after_months: 24,
  reference_at: '2024-10-01T10:00:00+08:00',
  due_on: '2026-10-01',
  ...over,
});

describe('RetentionBanner', () => {
  it('draws nothing while both lists are empty', async () => {
    const api = installFakeApi({ 'GET /api/clients/retention': () => ({ due: [], upcoming: [] }) });
    const { container } = render(RetentionBanner);
    await waitFor(() => expect(api.callsTo('GET /api/clients/retention')).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(container.querySelector('section')).toBeNull();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('draws nothing, quietly, when the list cannot be had', async () => {
    const api = installFakeApi({});
    const { container } = render(RetentionBanner);
    await waitFor(() => expect(api.fetch).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(container.querySelector('section')).toBeNull();
  });

  it('lists the due and the upcoming clients with their date and a Review link, and says it only lists', async () => {
    const api = installFakeApi({
      'GET /api/clients/retention': () => ({
        due: [row(1), row(2, { purge_after_months: 1 })],
        upcoming: [row(3, { due_on: '2026-12-01' })],
      }),
    });
    render(RetentionBanner);
    const region = within(await screen.findByRole('region', { name: 'Clients to review' }));
    expect(region.getByText(/Seshatlas never deletes anything by itself/)).toBeVisible();
    expect(region.getByRole('heading', { name: 'Due now' })).toBeVisible();
    expect(region.getByRole('heading', { name: 'Due within 60 days' })).toBeVisible();
    expect(region.getByText('Client 1')).toBeVisible();
    expect(region.getAllByText(/Review by Oct 1, 2026/)).toHaveLength(2);
    expect(region.getByText(/Review by Dec 1, 2026/)).toBeVisible();
    expect(region.getAllByText(/24 months after the last contact/)).toHaveLength(2);
    expect(region.getByText(/1 month after the last contact/)).toBeVisible();
    expect(region.getByRole('link', { name: 'Review Client 1' })).toHaveAttribute(
      'href',
      `/entities/${uid('d', 1)}`,
    );
    expect(region.getByRole('link', { name: 'Review Client 3' })).toHaveAttribute(
      'href',
      `/entities/${uid('d', 3)}`,
    );
    expect(region.queryByRole('button')).toBeNull();
    // Reading the list is the only request it ever makes.
    expect(api.calls.map((c) => c.key)).toEqual(['GET /api/clients/retention']);
    expect(await axeViolations()).toEqual([]);
  });

  it('shows only the heading that has rows, in Simplified Chinese too', async () => {
    installFakeApi({ 'GET /api/clients/retention': () => ({ due: [], upcoming: [row(4)] }) });
    render(RetentionBanner);
    const region = await screen.findByRole('region', { name: 'Clients to review' });
    expect(within(region).queryByRole('heading', { name: 'Due now' })).toBeNull();
    await setUiLocale('zh-CN');
    expect(await screen.findByRole('region', { name: '待复核的客户' })).toBeVisible();
    expect(screen.getByRole('link', { name: '复核Client 4' })).toBeVisible();
    expect(await axeViolations()).toEqual([]);
  });
});
