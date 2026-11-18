// The clients list (M9, slice W1a): the person's clients with consent and whether the consent text changed since,
// an empty state, "New client" opening the person form with the flag on, and a quiet note while Professional is off.
import type { EntityConsentState, EntitySummary } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eid, entityDetail, entitySummary, entityView } from '#lib/entities/test-fixtures.js';
import { i18n, loadArea } from '#lib/i18n/index.svelte.js';
import { setPage } from '#lib/llm/test-fixtures.svelte.js';
import { settings as appSettings } from '#lib/settings.svelte.js';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import Page from './+page.svelte';

vi.mock('$app/state', () => import('#lib/llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/llm/test-fixtures.svelte.js'));

const PRO = { enabled: true, practitioner_name: null, disclaimers: [] };
const client = (n: number, over: Partial<EntitySummary> = {}) =>
  entitySummary({
    id: eid(n),
    name: `Client ${n}`,
    aliases: [],
    relationship: null,
    is_client: true,
    consent_status: 'granted',
    ...over,
  });
const ROWS = [
  client(1),
  client(2, { consent_status: 'missing' }),
  client(3, { consent_status: 'refused' }),
];

function setup(opts: { pro?: boolean; items?: EntitySummary[]; locale?: 'en' | 'zh-CN' } = {}) {
  appSettings.reset();
  const changedId = eid(1);
  const api = installFakeApi({
    'GET /api/settings': () =>
      settings({
        ui_locale: opts.locale ?? 'en',
        ...(opts.pro === false ? {} : { professional: PRO }),
      }),
    'GET /api/entities': () => ({ items: opts.items ?? ROWS, next_cursor: null }),
    'GET /api/entities/:id': ({ params }) => {
      const e = entityView({ id: params.id, is_client: true });
      const d = entityDetail(e);
      const consent: EntityConsentState = {
        ...d.consent,
        current_text_version: 4,
        text_changed: params.id === changedId,
        history: [
          {
            id: eid(7, 'b'),
            llm_export: true,
            redaction_min: 'pseudonymize',
            recorded_at: '2026-10-31T17:48:00+08:00',
            note: null,
            text_version: 2,
            text_hash: 'a'.repeat(64),
            channel: 'online',
            created_at: '2026-10-31T17:48:00+08:00',
          },
        ],
      };
      return { ...d, consent };
    },
  });
  setPage('/clients');
  render(Page);
  return api;
}

beforeAll(() => Promise.all([loadArea('entities'), loadArea('professional')]));
beforeEach(() => {
  i18n.locale = 'en';
});
afterEach(() => {
  i18n.locale = 'en';
});

describe('Clients', () => {
  it('lists the clients with their consent, and marks the one whose consent text changed', async () => {
    const api = setup();
    expect(await screen.findByRole('link', { name: 'Client 1' })).toHaveAttribute(
      'href',
      `/entities/${eid(1)}`,
    );
    expect(api.callsTo('GET /api/entities')[0]?.input).toMatchObject({
      query: { is_client: true, deleted: 'exclude' },
    });
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(within(rows[0] as HTMLElement).getByText('Agreed to LLM export')).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText('No consent recorded')).toBeInTheDocument();
    expect(within(rows[2] as HTMLElement).getByText('Refused LLM export')).toBeInTheDocument();
    // Only a client who agreed is asked about (a refusal or no consent cites no text); one quiet note, on the changed one.
    await waitFor(() => expect(rows[0]).toHaveTextContent('Consent text changed'));
    expect(rows[0]).toHaveTextContent('Accepted version 2; the latest is version 4.');
    expect(rows[1]).not.toHaveTextContent('Consent text changed');
    expect(api.callsTo('GET /api/entities/:id')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'New client' })).toHaveAttribute(
      'href',
      '/entities/new?client=1',
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('says there are no clients yet and offers to add one', async () => {
    setup({ items: [] });
    expect(await screen.findByText('No clients yet')).toBeVisible();
    expect(screen.getAllByRole('link', { name: 'New client' }).length).toBeGreaterThan(0);
  });

  it('with Professional off lists nothing and says where to turn it on', async () => {
    setup({ pro: false });
    expect(await screen.findByText('Professional is off')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open Settings > Professional' })).toHaveAttribute(
      'href',
      '/settings#professional',
    );
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New client' })).not.toBeInTheDocument();
  });

  it('reads in Chinese', async () => {
    setup({ locale: 'zh-CN' });
    expect(await screen.findByRole('heading', { level: 1, name: '客户' })).toBeVisible();
    expect(await screen.findByRole('link', { name: '新建客户' })).toBeVisible();
    await waitFor(() => expect(screen.getByText('同意文本已更新')).toBeVisible());
    expect(await axeViolations()).toEqual([]);
  });
});
