// A session on the reading page (M9): the Session badge, the card with its details and the way to a report; an ordinary
// reading shows neither. Both locales.
import { render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import ReadingRoute from '../../routes/readings/[id]/+page.svelte';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { ids, loggedIn, readingDetail } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { setUrl } from '../browse/test-env.svelte.js';
import { i18n, loadArea } from '../i18n/index.svelte.js';

vi.mock('$app/state', () => import('../browse/test-env.svelte.js'));
vi.mock('$app/navigation', () => import('../browse/test-env.svelte.js'));
vi.mock('$app/paths', () => ({
  resolve: (route: string, params: Record<string, string> = {}) =>
    route.replace(/\[(\w+)\]/g, (_, k: string) => params[k] ?? ''),
}));

const STORED = {
  duration_min: 90,
  mode: 'in_person' as const,
  fee: 150,
  currency: 'MYR',
  booking_ref: 'Booked by phone',
  client_visible_summary: 'Take the offer slowly.',
};
const sessionDetail = () =>
  readingDetail(undefined, {
    kind: 'session',
    querent: { type: 'entity', id: '0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b' },
    session: STORED,
  });

beforeAll(() => loadArea('professionalSession'));
beforeEach(() => {
  session.set(loggedIn);
  setUrl(`/readings/${ids.reading}`, { id: ids.reading });
});
afterEach(() => {
  i18n.locale = 'en';
});

describe('reading page: a session', () => {
  it('shows the badge, the card and the way to a report', async () => {
    installFakeApi({ 'GET /api/readings/:id': () => sessionDetail() });
    const { container } = render(ReadingRoute);
    const card = await screen.findByRole('region', { name: 'Session' });
    expect(within(card).getByText('90 minutes')).toBeVisible();
    expect(within(card).getByText('In person')).toBeVisible();
    expect(within(card).getByText('Booked by phone')).toBeVisible();
    expect(within(card).getByText('Shared with the client in reports')).toBeVisible();
    expect(within(card).getByText('Take the offer slowly.')).toBeVisible();
    expect(within(card).getByRole('link', { name: 'Create a report' })).toHaveAttribute(
      'href',
      `/readings/${ids.reading}/report`,
    );
    const badges = container.querySelector('.badges');
    expect(within(badges as HTMLElement).getByText('Session')).toBeVisible();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('an ordinary reading has neither', async () => {
    installFakeApi({ 'GET /api/readings/:id': () => readingDetail() });
    render(ReadingRoute);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('region', { name: 'Session' })).toBeNull();
    expect(screen.queryByText('Session')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Create a report' })).toBeNull();
  });

  it('says it in Chinese', async () => {
    i18n.locale = 'zh-CN';
    installFakeApi({ 'GET /api/readings/:id': () => sessionDetail() });
    const { container } = render(ReadingRoute);
    const card = await screen.findByRole('region', { name: '咨询' });
    expect(within(card).getByText('90 分钟')).toBeVisible();
    expect(within(card).getByText('当面')).toBeVisible();
    expect(within(card).getByRole('link', { name: '生成报告' })).toBeVisible();
    expect(await axeViolations(container)).toEqual([]);
  });
});
