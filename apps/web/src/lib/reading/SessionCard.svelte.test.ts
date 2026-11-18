// The session as the reading page shows it (M9): its details, the fee for the owner, the summary labelled as shared with the
// client, and the way to a report. Both locales, and axe.
import type { SessionFields } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { i18n, loadArea } from '../i18n/index.svelte.js';
import SessionCard from './SessionCard.svelte';

vi.mock('$app/paths', () => ({
  resolve: (route: string, params: Record<string, string> = {}) =>
    route.replace(/\[(\w+)\]/g, (_, k: string) => params[k] ?? ''),
}));

const ID = '0192f3b2-7c1e-7a00-8000-000000000001';
const FULL: SessionFields = {
  duration_min: 45,
  mode: 'online',
  fee: 80.5,
  currency: 'EUR',
  booking_ref: 'https://cal.example/b/1',
  client_visible_summary: 'Be patient.\nSecond line.',
};

beforeAll(() => loadArea('professionalSession'));
afterEach(() => {
  i18n.locale = 'en';
});

describe('SessionCard', () => {
  it('shows length, how it was held, the fee, the booking link, the summary and the way to a report', async () => {
    const { container } = render(SessionCard, { readingId: ID, session: FULL });
    const card = screen.getByRole('region', { name: 'Session' });
    expect(within(card).getByText('45 minutes')).toBeVisible();
    expect(within(card).getByText('Online')).toBeVisible();
    expect(within(card).getByText('€80.50')).toBeVisible();
    expect(within(card).getByText(/Only you see this/)).toBeVisible();
    expect(within(card).getByRole('link', { name: 'https://cal.example/b/1' })).toHaveAttribute(
      'href',
      'https://cal.example/b/1',
    );
    expect(within(card).getByText('Shared with the client in reports')).toBeVisible();
    expect(within(card).getByText(/Be patient\./)).toHaveTextContent('Second line.');
    expect(within(card).getByRole('link', { name: 'Create a report' })).toHaveAttribute(
      'href',
      `/readings/${ID}/report`,
    );
    expect(await axeViolations(container)).toEqual([]);
  });

  it('shows a fee of 0 and leaves out what is not recorded', () => {
    render(SessionCard, {
      readingId: ID,
      session: {
        duration_min: null,
        mode: 'in_person',
        fee: 0,
        currency: null,
        booking_ref: null,
        client_visible_summary: null,
      },
    });
    const card = screen.getByRole('region', { name: 'Session' });
    expect(within(card).getByText('Fee')).toBeVisible();
    expect(within(card).getByText(/^0\b/)).toBeVisible();
    expect(within(card).getByText('In person')).toBeVisible();
    expect(within(card).queryByText('Length')).toBeNull();
    expect(within(card).queryByText('Booking reference')).toBeNull();
    expect(within(card).getByText('No summary written yet.')).toBeVisible();
  });

  it('keeps a booking reference that is not a web link as text, and never links another scheme', async () => {
    const { rerender } = render(SessionCard, {
      readingId: ID,
      session: { ...FULL, booking_ref: 'Table 4, Tuesday' },
    });
    expect(screen.getByText('Table 4, Tuesday')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Table 4, Tuesday' })).toBeNull();
    await rerender({ readingId: ID, session: { ...FULL, booking_ref: 'javascript:alert(1)' } });
    expect(screen.getByText('javascript:alert(1)')).toBeVisible();
    expect(screen.queryByRole('link', { name: /javascript/ })).toBeNull();
  });

  it('offers no report for a reading in the trash', () => {
    render(SessionCard, { readingId: ID, session: FULL, trashed: true });
    expect(screen.queryByRole('link', { name: 'Create a report' })).toBeNull();
  });

  it('reads the same in Chinese', async () => {
    i18n.locale = 'zh-CN';
    const { container } = render(SessionCard, { readingId: ID, session: FULL });
    const card = screen.getByRole('region', { name: '咨询' });
    expect(within(card).getByText('45 分钟')).toBeVisible();
    expect(within(card).getByText('线上')).toBeVisible();
    expect(within(card).getByText('报告中会与客户分享')).toBeVisible();
    expect(within(card).getByRole('link', { name: '生成报告' })).toBeVisible();
    expect(await axeViolations(container)).toEqual([]);
  });
});
