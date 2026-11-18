// The client details on the person page, read only (M9, slice W1a): shown to a client while Professional is on, a locked
// contact as locked, one quiet line while it is off, nothing for anyone else. The person page carries it.
import type { ClientView, EntityDetail as Detail, EntityView } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { i18n, loadArea } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import ClientFacts from './ClientFacts.svelte';
import EntityDetail from './EntityDetail.svelte';
import { entityDetail, entityView } from './test-fixtures.js';

vi.mock('$app/state', () => import('../llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('../llm/test-fixtures.svelte.js'));
polyfillDialog();

const PRO = { enabled: true, practitioner_name: null, disclaimers: [] };
const client = (over: Partial<ClientView> = {}): ClientView => ({
  contact: 'mei@example.org',
  contact_locked: false,
  preferred_language: 'zh-CN',
  intake_notes: 'Came about a move.\nSecond line.',
  referral_source: 'A friend',
  purge_after_months: 24,
  ...over,
});
const clientEntity = (c: ClientView | null = client()): EntityView =>
  entityView({ is_client: true, client: c });

async function setup(pro: boolean, entity: EntityView) {
  installFakeApi({
    'GET /api/settings': () =>
      settings({ ui_locale: i18n.locale as 'en', ...(pro ? { professional: PRO } : {}) }),
  });
  await settingsStore.load();
  return render(ClientFacts, { entity });
}

beforeAll(() => loadArea('professional'));
beforeEach(() => settingsStore.reset());
afterEach(() => {
  i18n.locale = 'en';
});

describe('ClientFacts', () => {
  it('shows what is kept for a client, as written', async () => {
    await setup(true, clientEntity());
    const card = screen.getByRole('region', { name: 'Client details' });
    expect(within(card).getByText('mei@example.org')).toBeVisible();
    expect(within(card).getByText('zh-CN')).toBeVisible();
    expect(within(card).getByText('A friend')).toBeVisible();
    expect(within(card).getByText('24 months after the last contact')).toBeVisible();
    expect(within(card).getByText(/Came about a move\./)).toHaveTextContent('Second line.');
    expect(await axeViolations()).toEqual([]);
  });

  it('a locked contact reads as locked and never as its text', async () => {
    await setup(true, clientEntity(client({ contact: null, contact_locked: true })));
    expect(screen.getByText('Locked (no usable SESHATLAS_FIELD_KEY)')).toBeVisible();
  });

  it('says so when nothing is recorded', async () => {
    await setup(true, clientEntity(null));
    expect(screen.getByText('Nothing is recorded yet. Add details with Edit.')).toBeVisible();
  });

  it('while Professional is off: one quiet line and no details; for a non-client nothing at all', async () => {
    const { unmount } = await setup(false, clientEntity());
    expect(screen.getByRole('link', { name: 'Open Settings > Professional' })).toHaveAttribute(
      'href',
      '/settings#professional',
    );
    expect(screen.queryByRole('region', { name: 'Client details' })).not.toBeInTheDocument();
    expect(screen.queryByText('mei@example.org')).not.toBeInTheDocument();
    unmount();
    const { container } = await setup(true, entityView());
    expect(container.textContent).toBe('');
  });

  it('reads in Chinese', async () => {
    i18n.locale = 'zh-CN';
    await setup(true, clientEntity());
    const card = screen.getByRole('region', { name: '客户资料' });
    expect(within(card).getByText('最后一次联系后 24 个月')).toBeVisible();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('the person page', () => {
  it('carries the client details of a client', async () => {
    const detail: Detail = entityDetail(clientEntity());
    installFakeApi({
      'GET /api/settings': () => settings({ professional: PRO }),
      'GET /api/entities/:id': () => detail,
    });
    render(EntityDetail, { id: detail.entity.id });
    expect(await screen.findByRole('region', { name: 'Client details' })).toBeVisible();
    await waitFor(() => expect(screen.getByText('mei@example.org')).toBeVisible());
  });
});
