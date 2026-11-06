import { AppError } from '@seshatlas/core';
import { render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastHost from '#lib/components/ToastHost.svelte';
import { i18n } from '#lib/i18n/index.svelte.js';
import {
  bundleRender,
  exportRecord,
  promptCatalog,
  setPage,
  stubClipboard,
} from '#lib/llm/test-fixtures.svelte.js';
import { settings as appSettings } from '#lib/settings.svelte.js';
import { toasts } from '#lib/toast.svelte.js';
import { axeViolations } from '../../../../test/axe.js';
import { installFakeApi } from '../../../../test/fake-api.js';
import { ids, readingDetail, settings } from '../../../../test/fixtures.js';
import Page from './+page.svelte';

vi.mock('$app/state', () => import('#lib/llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/llm/test-fixtures.svelte.js'));

const EXPORTED = '# Reading — exactly what the server recorded\n';

function setup(locale: 'en' | 'zh-CN' = 'en') {
  appSettings.reset();
  const api = installFakeApi({
    'GET /api/settings': () =>
      settings({
        ui_locale: locale,
        bundle_defaults: { template_id: 'tpl.concise-tarot', max_tokens: 6000 },
      }),
    'GET /api/readings/:id': () => readingDetail(),
    'GET /api/prompts': () => promptCatalog(),
    'GET /api/prompts/personal': () => ({ blocks: [], templates: [] }),
    'GET /api/readings/:id/exports': () => [exportRecord()],
    'POST /api/readings/:id/bundle-preview': ({ body }) =>
      bundleRender(`# Preview (${body.variant})\n\n## Question\n\nBeta?`, {
        token_estimate: 9000,
        token_budget: 6000,
        trimmed: ['history'],
        warnings: ['⟨missing: querent.name⟩'],
        redaction_profile: 'pseudonymize',
      }),
    'POST /api/readings/:id/exports': ({ body }) => ({
      export_record: exportRecord({ destination: body.destination }),
      content: EXPORTED,
      content_type: body.format === 'json' ? 'application/json' : 'text/markdown',
      filename: body.format === 'json' ? 'reading.json' : 'reading.md',
      bundle_hash: exportRecord().bundle_hash,
    }),
  });
  setPage(`/readings/${ids.reading}/export`, { id: ids.reading });
  render(ToastHost);
  render(Page);
  return api;
}

beforeEach(() => {
  i18n.locale = 'en';
});
afterEach(() => toasts.clear());

describe('Export screen', () => {
  it('previews with the settings template and its default toggles', async () => {
    const api = setup();
    expect(await screen.findByText(/# Preview \(full\)/)).toBeInTheDocument();
    const [preview] = api.callsTo('POST /api/readings/:id/bundle-preview');
    expect(preview?.input).toMatchObject({
      params: { id: ids.reading },
      body: {
        variant: 'full',
        template_id: 'tpl.concise-tarot',
        max_tokens: 6000,
        redaction_profile: 'none',
        toggles: { entities: false, history: 0, deck_meanings: true, astro: false },
      },
    });
    expect(screen.getByText('About 9,000 tokens (budget 6,000)')).toBeInTheDocument();
    expect(screen.getByText('Over budget')).toBeInTheDocument();
    expect(screen.getByText('Shortened to fit the budget: history.')).toBeInTheDocument();
    expect(screen.getByText('⟨missing: querent.name⟩')).toBeInTheDocument();
    expect(screen.getByText('Redaction used: Pseudonyms for people')).toBeInTheDocument();
    expect(screen.getByText('Copied')).toBeInTheDocument(); // export history
    expect(await axeViolations()).toEqual([]);
  });

  it('copies exactly the recorded export content, never the preview', async () => {
    const writeText = stubClipboard();
    const api = setup();
    await screen.findByText(/# Preview/);
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(EXPORTED));
    const [exp] = api.callsTo('POST /api/readings/:id/exports');
    expect(exp?.input).toMatchObject({
      body: { destination: 'clipboard', format: 'markdown', template_id: 'tpl.concise-tarot' },
    });
    expect(await screen.findByText('Copied. The export is recorded.')).toBeInTheDocument();
    // The history reloads after an export.
    await waitFor(() => expect(api.callsTo('GET /api/readings/:id/exports')).toHaveLength(2));

    await userEvent.click(screen.getByRole('button', { name: 'Copy with JSON' }));
    await waitFor(() => expect(api.callsTo('POST /api/readings/:id/exports')).toHaveLength(2));
    expect(api.callsTo('POST /api/readings/:id/exports')[1]?.input).toMatchObject({
      body: { format: 'markdown_json' },
    });
  });

  it('shows the recorded text to copy by hand when the clipboard fails', async () => {
    stubClipboard(true);
    setup();
    await screen.findByText(/# Preview/);
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }));
    const box = await screen.findByRole('textbox', { name: 'The exported text' });
    expect(box).toHaveValue(EXPORTED);
    expect(box).toHaveFocus();
  });

  it('downloads through the exports route with the returned filename', async () => {
    const create = vi.fn(() => 'blob:test');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const clicks: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicks.push(this);
    });
    const api = setup();
    await screen.findByText(/# Preview/);
    await userEvent.click(screen.getByRole('button', { name: 'Download .json' }));
    await waitFor(() => expect(clicks).toHaveLength(1));
    expect(clicks[0]?.download).toBe('reading.json');
    expect(api.callsTo('POST /api/readings/:id/exports')[0]?.input).toMatchObject({
      body: { destination: 'file', format: 'json' },
    });
    expect(await screen.findByText('Downloaded. The export is recorded.')).toBeInTheDocument();
  });

  it('needs a question for a follow-up bundle', async () => {
    const api = setup();
    await screen.findByText(/# Preview/);
    await userEvent.click(screen.getByRole('radio', { name: 'Follow-up' }));
    expect(
      screen.getByText('Write the follow-up question to see the preview.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
    await userEvent.type(
      screen.getByRole('textbox', { name: /Your follow-up question/ }),
      'And after launch?',
    );
    expect(await screen.findByText(/# Preview \(continue\)/)).toBeInTheDocument();
    expect(api.callsTo('POST /api/readings/:id/bundle-preview').at(-1)?.input).toMatchObject({
      body: { variant: 'continue', question: 'And after launch?' },
    });
  });

  it('has no axe violations in Chinese', async () => {
    i18n.locale = 'zh-CN';
    setup('zh-CN');
    expect(await screen.findByText(/# Preview/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: '导出给模型' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('Export screen: consent gate (SPEC §9)', () => {
  const CLARA = '0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b';
  const NOW = '2026-10-31T17:48:00+08:00';
  const clara = (consent: { status: 'missing' | 'granted'; min: 'pseudonymize' | 'none' }) => ({
    entity: {
      id: CLARA,
      type: 'person' as const,
      name: 'Clara Client',
      aliases: ['Clara'],
      relationship: 'client',
      summary: '',
      pseudonym: 'Person B',
      privacy_class: 'client' as const,
      is_client: true,
      consent: consent.status === 'granted' ? { llm_export: true } : null,
      gender: null,
      birth: null,
      birth_lunar: null,
      links: [],
      created_at: NOW,
      updated_at: NOW,
      deleted_at: null,
    },
    consent: {
      status: consent.status,
      export_allowed: consent.status === 'granted',
      redaction_min: consent.min,
      history: [],
    },
    stories: [],
    readings: { items: [], next_cursor: null },
    reading_count: 0,
    related: [],
    derived_charts: [],
    chart_states: [],
    left_system: { exports: [], entity_exports: [] },
  });

  function gate(status: 'missing' | 'granted') {
    appSettings.reset();
    const api = installFakeApi({
      'GET /api/settings': () => settings(),
      'GET /api/readings/:id': () =>
        readingDetail(undefined, { querent: { type: 'entity', id: CLARA }, mentions: [CLARA] }),
      'GET /api/prompts': () => promptCatalog(),
      'GET /api/readings/:id/exports': () => [],
      'GET /api/entities/:id': () => clara({ status, min: 'pseudonymize' }),
      'POST /api/readings/:id/bundle-preview': () => {
        if (status === 'missing')
          throw new AppError('CONSENT_REQUIRED', {
            detail: 'Consent to LLM export is missing for an entity in this bundle',
            errors: [{ code: 'CONSENT_REQUIRED', detail: CLARA }],
          });
        return bundleRender('# Preview\n\nPerson B asks.', { redaction_profile: 'pseudonymize' });
      },
    });
    setPage(`/readings/${ids.reading}/export`, { id: ids.reading });
    render(Page);
    return api;
  }

  it('explains who blocks the bundle, links to their consent form and exports nothing', async () => {
    const api = gate('missing');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Nothing was exported');
    expect(alert).toHaveTextContent('no export was recorded');
    await waitFor(() =>
      expect(alert).toHaveTextContent('Clara Client is a client and has not agreed to LLM export.'),
    );
    expect(screen.getByRole('link', { name: 'Record Clara Client’s consent' })).toHaveAttribute(
      'href',
      `/entities/${CLARA}#consent`,
    );
    expect(screen.getByText('Client: no consent yet')).toBeInTheDocument();
    for (const name of ['Copy', 'Copy with JSON', 'Download .md', 'Download .json'])
      expect(screen.getByRole('button', { name })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /anyway/i })).toBeNull();
    expect(api.callsTo('POST /api/readings/:id/exports')).toHaveLength(0);
    expect(await axeViolations()).toEqual([]);
  });

  it('with consent: says why redaction is pseudonymize and how the person appears', async () => {
    gate('granted');
    expect(await screen.findByText(/Raised because Clara Client is a client/)).toBeInTheDocument();
    expect(screen.getByText('appears as “Person B”')).toBeInTheDocument();
    expect(screen.getByText('Consented to export')).toBeInTheDocument();
    expect(screen.getByText('the querent')).toBeInTheDocument();
  });
});
