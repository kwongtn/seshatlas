import type { EntitySummary } from '@seshatlas/core';
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eid, entitySummary } from '#lib/entities/test-fixtures.js';
import { i18n, loadArea } from '#lib/i18n/index.svelte.js';
import { goto, polyfillDialog, setPage } from '#lib/llm/test-fixtures.svelte.js';
import { settings as appSettings } from '#lib/settings.svelte.js';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import Page from './+page.svelte';

vi.mock('$app/state', () => import('#lib/llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/llm/test-fixtures.svelte.js'));
polyfillDialog();

const ROWS: EntitySummary[] = [
  entitySummary(),
  entitySummary({
    id: eid(2),
    name: 'Clara Client',
    aliases: ['Clara'],
    relationship: null,
    is_client: true,
    consent_status: 'missing',
    story_count: 0,
    reading_count: 1,
  }),
  entitySummary({
    id: eid(3),
    name: 'Biscuit',
    type: 'pet',
    aliases: [],
    consent_status: 'refused',
    story_count: 1,
    reading_count: 0,
  }),
];

function setup(href = '/entities', items: EntitySummary[] = ROWS, locale: 'en' | 'zh-CN' = 'en') {
  appSettings.reset();
  const api = installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: locale }),
    'GET /api/entities': ({ query }) =>
      query.cursor
        ? { items: [entitySummary({ id: eid(4), name: 'Zed' })], next_cursor: null }
        : { items, next_cursor: items.length > 2 ? 'next' : null },
    'POST /api/entities/:id/restore': ({ params }) => ({ id: params.id, deleted_at: null }),
  });
  setPage(href);
  render(Page);
  return api;
}

beforeEach(() => {
  i18n.locale = 'en';
});
afterEach(() => {
  i18n.locale = 'en';
});

describe('People and things', () => {
  it('lists entries with type, aliases, consent and counts; Load more pages on', async () => {
    const user = userEvent.setup();
    const api = setup();
    expect(await screen.findByRole('link', { name: 'Alex Tan' })).toHaveAttribute(
      'href',
      `/entities/${eid(1)}`,
    );
    const rows = screen.getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Person · colleague');
    expect(rows[0]).toHaveTextContent('Also: Alex, 小亚');
    expect(rows[0]).toHaveTextContent('2 stories · 5 readings');
    expect(within(rows[1] as HTMLElement).getByText('No consent recorded')).toBeInTheDocument();
    expect(within(rows[2] as HTMLElement).getByText('Refused LLM export')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New person or thing' })).toHaveAttribute(
      'href',
      '/entities/new',
    );

    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByRole('link', { name: 'Zed' })).toBeInTheDocument();
    expect(api.callsTo('GET /api/entities')[1]?.input).toMatchObject({
      query: { cursor: 'next', deleted: 'exclude' },
    });
  });

  it('has an Import button that opens the transfer import dialog and gives the focus back', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByRole('link', { name: 'Alex Tan' });
    const button = screen.getByRole('button', { name: 'Import' });
    await user.click(button);
    const dialog = await screen.findByRole('dialog', { name: 'Import an entry' });
    expect(within(dialog).getByLabelText('Transfer file (.zip)')).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(button).toHaveFocus();
  });

  it('keeps the type, client and trash filters and the search in the URL', async () => {
    const user = userEvent.setup();
    const api = setup('/entities?type=person&is_client=true');
    await screen.findByRole('link', { name: 'Alex Tan' });
    expect(api.callsTo('GET /api/entities')[0]?.input).toMatchObject({
      query: { type: ['person'], is_client: true, deleted: 'exclude' },
    });
    expect(screen.getByRole('button', { name: 'People' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Pets' }));
    expect(goto).toHaveBeenLastCalledWith('/entities?type=person&type=pet&is_client=true', {
      replace: false,
      reset: false,
    });
    await user.click(screen.getByRole('button', { name: 'Clients only' }));
    expect(goto).toHaveBeenLastCalledWith('/entities?type=person&type=pet', {
      replace: false,
      reset: false,
    });

    await user.type(screen.getByRole('searchbox', { name: 'Search people and things' }), 'clara');
    await waitFor(() =>
      expect(goto).toHaveBeenLastCalledWith('/entities?q=clara&type=person&type=pet', {
        replace: true,
        reset: false,
      }),
    );
    await waitFor(() =>
      expect(api.callsTo('GET /api/entities').at(-1)?.input).toMatchObject({
        query: { q: 'clara', type: ['person', 'pet'] },
      }),
    );

    await user.click(screen.getByRole('radio', { name: 'Trash' }));
    expect(goto).toHaveBeenLastCalledWith('/entities?q=clara&type=person&type=pet&deleted=only', {
      replace: false,
      reset: false,
    });
  });

  it('restores from the trash', async () => {
    const user = userEvent.setup();
    const api = setup('/entities?deleted=only', [
      entitySummary({ deleted_at: '2026-10-30T10:00:00+08:00' }),
    ]);
    expect(
      await screen.findByText('Moved to the trash Oct 30, 2026, 10:00 AM'),
    ).toBeInTheDocument();
    expect(api.callsTo('GET /api/entities')[0]?.input).toMatchObject({
      query: { deleted: 'only' },
    });
    await user.click(screen.getByRole('button', { name: 'Restore Alex Tan' }));
    expect(await screen.findByText('The trash is empty')).toBeInTheDocument();
    expect(api.callsTo('POST /api/entities/:id/restore')[0]?.input).toMatchObject({
      params: { id: eid(1) },
    });
  });

  it('says what to do when there is nothing yet, and when nothing matches', async () => {
    const user = userEvent.setup();
    setup('/entities', []);
    expect(await screen.findByText('No people or things yet')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'New person or thing' })).toHaveLength(2);
    setPage('/entities?q=zz');
    expect(await screen.findByText('Nothing matches')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(goto).toHaveBeenLastCalledWith('/entities', { replace: false, reset: false });
  });

  it('has no axe violations, in English and Chinese', async () => {
    setup();
    await screen.findByRole('link', { name: 'Alex Tan' });
    expect(await axeViolations()).toEqual([]);
    cleanup();
    setup('/entities?deleted=only', ROWS, 'zh-CN');
    expect(await screen.findByRole('link', { name: '新建人物或事物' })).toBeInTheDocument();
    expect(await screen.findByText('未记录同意')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('People and things: the clients list (M9)', () => {
  beforeAll(() => loadArea('professional'));

  it('links the clients list only while Professional is on', async () => {
    appSettings.reset();
    installFakeApi({
      'GET /api/settings': () =>
        settings({ professional: { enabled: true, practitioner_name: null, disclaimers: [] } }),
      'GET /api/entities': () => ({ items: ROWS, next_cursor: null }),
    });
    setPage('/entities');
    const view = render(Page);
    expect(await screen.findByRole('link', { name: 'Clients' })).toHaveAttribute(
      'href',
      '/clients',
    );
    view.unmount();

    setup();
    await screen.findByRole('link', { name: 'Alex Tan' });
    expect(screen.queryByRole('link', { name: 'Clients' })).not.toBeInTheDocument();
  });
});
