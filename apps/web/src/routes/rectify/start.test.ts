import { CaseSettings, type CaseSummary, type EntityName } from '@seshatlas/core';
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eid } from '#lib/entities/test-fixtures.js';
import { i18n, loadArea } from '#lib/i18n/index.svelte.js';
import { goto, setPage } from '#lib/llm/test-fixtures.svelte.js';
import { entityNames } from '#lib/mentions/names.svelte.js';
import { settings as appSettings } from '#lib/settings.svelte.js';
import { toasts } from '#lib/toast.svelte.js';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import Page from './+page.svelte';

vi.mock('$app/state', () => import('#lib/llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/llm/test-fixtures.svelte.js'));

const MIN = 60_000;
const cid = (n: number) => eid(n, 'c');
const AT = '2026-11-12T10:00:00+08:00';

function summary(overrides: Partial<CaseSummary> = {}): CaseSummary {
  return {
    id: cid(1),
    title: 'My grandmother',
    status: 'open',
    entity_id: null,
    answer_count: 3,
    summary: null,
    stale: ['no_summary'],
    created_at: AT,
    updated_at: AT,
    deleted_at: null,
    ...overrides,
  };
}

const COMPUTED: NonNullable<CaseSummary['summary']> = {
  input_hash: 'a'.repeat(64),
  engine_version: '1.0.0',
  stage: 'hard',
  runner: 'browser-worker',
  capabilities: ['kernel.pillars'],
  computed_at: '2026-11-12T09:30:00+08:00',
  measure: { total_ms: 54 * 3_600_000, windows: 2, days: 12, hours_per_day: 4.5 },
  best: [
    { start: 0, end: 38 * MIN },
    { start: 1_000_000_000, end: 1_000_000_000 + 95 * MIN },
  ],
  conflicts: 0,
};

const ROWS: CaseSummary[] = [
  summary({ summary: COMPUTED, stale: [], entity_id: eid(7) }),
  summary({
    id: cid(2),
    title: 'Old file',
    status: 'adopted',
    summary: { ...COMPUTED, runner: 'server', conflicts: 2 },
    stale: ['engine', 'pack'],
    answer_count: 1,
  }),
  summary({ id: cid(3), title: 'Archived one', status: 'archived' }),
];

function person(): EntityName {
  return { id: eid(7), type: 'person', name: 'Alex Tan', aliases: [], deleted: false };
}

function setup(href = '/rectify', items: CaseSummary[] = ROWS, locale: 'en' | 'zh-CN' = 'en') {
  appSettings.reset();
  const api = installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: locale }),
    'GET /api/rectify/cases': ({ query }) =>
      query.cursor
        ? { items: [summary({ id: cid(4), title: 'Second page' })], next_cursor: null }
        : { items, next_cursor: items.length > 2 ? 'next' : null },
    'GET /api/entity-names': () => [person()],
    'GET /api/entity-suggestions': () => [
      { id: eid(7), type: 'person', name: 'Alex Tan', aliases: [] },
    ],
    'POST /api/rectify/cases': ({ body }) => ({
      ...summary({ id: cid(9), title: body.title, entity_id: body.entity_id ?? null }),
      answers: {},
      settings: CaseSettings.parse({}),
      packs: { rectification: null },
      engine_version: '1.0.0',
      selection: null,
      notes: '',
      revision: 0,
      input_hash: null,
    }),
    'DELETE /api/rectify/cases/:id': ({ params }) => ({ id: params.id, deleted_at: AT }),
    'POST /api/rectify/cases/:id/restore': ({ params }) => ({ id: params.id, deleted_at: null }),
  });
  setPage(href);
  render(Page);
  return api;
}

beforeAll(async () => {
  await loadArea('rectify');
  await loadArea('rectifyStart');
});
beforeEach(() => {
  i18n.locale = 'en';
  entityNames.clear();
  toasts.clear();
});
afterEach(() => {
  i18n.locale = 'en';
});

describe('Reverse engineer: Start', () => {
  it('says what the tool can and cannot do before anything else', async () => {
    setup();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Reverse engineer');
    const intro = screen.getByText(/Birth-time rectification works backwards/);
    expect(intro).toHaveTextContent('It cannot find where someone was born');
    expect(intro).toHaveTextContent('It cannot give one certain minute either');
    await screen.findByRole('link', { name: 'My grandmother' });
  });

  it('lists each case with its status, summary, origin and stale mark', async () => {
    setup();
    const first = (await screen.findByRole('link', { name: 'My grandmother' })).closest('li');
    expect(first).toHaveTextContent('2 windows, 12 days, 4.5 h a day, narrowest 38 min.');
    expect(first).toHaveTextContent('in a browser');
    expect(first).toHaveTextContent('3 answers');
    expect(first).not.toHaveTextContent('Out of date');
    await waitFor(() => expect(first).toHaveTextContent('For Alex Tan'));

    const second = screen.getByRole('link', { name: 'Old file' }).closest('li') as HTMLElement;
    expect(within(second).getByText('Adopted')).toBeInTheDocument();
    expect(within(second).getByText('Out of date')).toBeInTheDocument();
    expect(second).toHaveTextContent('The search engine was updated after this was computed.');
    expect(second).toHaveTextContent('The question pack changed after this was computed.');
    expect(second).toHaveTextContent('2 conflicts between answers.');
    expect(second).toHaveTextContent('on the server');
    expect(second).toHaveTextContent('1 answer');

    const third = screen.getByRole('link', { name: 'Archived one' }).closest('li') as HTMLElement;
    expect(within(third).getByText('Archived')).toBeInTheDocument();
    expect(third).toHaveTextContent('Not computed yet.');
    expect(third).not.toHaveTextContent('Out of date');
    expect(screen.getByRole('link', { name: 'My grandmother' })).toHaveAttribute(
      'href',
      `/rectify/${cid(1)}`,
    );
  });

  it('words a window under a minute up, an empty result and a wide window honestly', async () => {
    setup('/rectify', [
      summary({
        summary: { ...COMPUTED, best: [{ start: 0, end: 20_000 }] },
        stale: [],
      }),
      summary({
        id: cid(2),
        title: 'Nothing fits',
        summary: {
          ...COMPUTED,
          measure: { total_ms: 0, windows: 0, days: 0, hours_per_day: 0 },
          best: [],
        },
        stale: [],
      }),
      summary({
        id: cid(3),
        title: 'Wide',
        summary: { ...COMPUTED, best: [{ start: 0, end: 5 * 24 * 3_600_000 }] },
        stale: [],
      }),
    ]);
    const rows = await screen.findAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('narrowest 1 min');
    expect(rows[1]).toHaveTextContent('No time fits all the answers.');
    expect(rows[2]).toHaveTextContent('narrowest 5 days');
  });

  it('creates a case from a title alone and opens it', async () => {
    const user = userEvent.setup();
    const api = setup('/rectify', []);
    await user.click(screen.getByRole('button', { name: 'Create case' }));
    expect(await screen.findByText('Give the case a title.')).toBeInTheDocument();
    expect(api.callsTo('POST /api/rectify/cases')).toHaveLength(0);

    await user.type(screen.getByRole('textbox', { name: /Title/ }), '  Uncle Chen ');
    await user.click(screen.getByRole('button', { name: 'Create case' }));
    await waitFor(() => expect(goto).toHaveBeenCalledWith(`/rectify/${cid(9)}`));
    expect(api.callsTo('POST /api/rectify/cases')[0]?.input).toMatchObject({
      body: { title: 'Uncle Chen' },
    });
    expect(api.callsTo('POST /api/rectify/cases')[0]?.input).not.toHaveProperty('body.entity_id');
  });

  it('links a person when one is chosen, and the link can be removed', async () => {
    const user = userEvent.setup();
    const api = setup('/rectify', []);
    await user.type(screen.getByRole('textbox', { name: /Title/ }), 'Alex');
    await user.click(screen.getByRole('combobox', { name: /Person/ }));
    await user.click(await screen.findByRole('option', { name: /Alex Tan/ }));
    expect(screen.getByRole('list', { name: 'Linked person' })).toHaveTextContent('Alex Tan');

    await user.click(screen.getByRole('button', { name: /Remove/ }));
    expect(screen.queryByRole('list', { name: 'Linked person' })).toBeNull();

    await user.click(screen.getByRole('combobox', { name: /Person/ }));
    await user.click(await screen.findByRole('option', { name: /Alex Tan/ }));
    await user.click(screen.getByRole('button', { name: 'Create case' }));
    await waitFor(() => expect(goto).toHaveBeenCalledWith(`/rectify/${cid(9)}`));
    expect(api.callsTo('POST /api/rectify/cases')[0]?.input).toMatchObject({
      body: { title: 'Alex', entity_id: eid(7) },
    });
  });

  it('moves a case to the trash, and Undo puts it back', async () => {
    const user = userEvent.setup();
    const api = setup('/rectify', [summary(), summary({ id: cid(2), title: 'Other' })]);
    await screen.findByRole('link', { name: 'My grandmother' });
    await user.click(screen.getByRole('button', { name: 'Move My grandmother to the trash' }));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'My grandmother' })).toBeNull());
    expect(api.callsTo('DELETE /api/rectify/cases/:id')[0]?.input).toMatchObject({
      params: { id: cid(1) },
    });
    expect(screen.getByRole('link', { name: 'Other' })).toBeInTheDocument();
    const toast = toasts.items.at(-1);
    expect(toast?.message).toBe('Case moved to the trash');
    await toast?.action?.run();
    expect(await screen.findByRole('link', { name: 'My grandmother' })).toBeInTheDocument();
    expect(api.callsTo('POST /api/rectify/cases/:id/restore')[0]?.input).toMatchObject({
      params: { id: cid(1) },
    });
  });

  it('shows the trash with when it was moved there, and restores from it', async () => {
    const user = userEvent.setup();
    const api = setup('/rectify?deleted=only', [
      summary({ deleted_at: '2026-11-11T10:00:00+08:00' }),
    ]);
    expect(
      await screen.findByText('Moved to the trash Nov 11, 2026, 10:00 AM'),
    ).toBeInTheDocument();
    expect(api.callsTo('GET /api/rectify/cases')[0]?.input).toMatchObject({
      query: { deleted: 'only' },
    });
    expect(screen.getByText('A case in the trash can be restored.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Restore My grandmother' }));
    expect(await screen.findByText('The trash is empty')).toBeInTheDocument();
    expect(api.callsTo('POST /api/rectify/cases/:id/restore')[0]?.input).toMatchObject({
      params: { id: cid(1) },
    });
  });

  it('switches between the cases and the trash through the address', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByRole('link', { name: 'My grandmother' });
    await user.click(screen.getByRole('radio', { name: 'Trash' }));
    expect(goto).toHaveBeenLastCalledWith('/rectify?deleted=only', {
      replace: false,
      reset: false,
    });
  });

  it('pages on with Load more and says what to do when there are no cases', async () => {
    const user = userEvent.setup();
    const api = setup();
    await screen.findByRole('link', { name: 'My grandmother' });
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByRole('link', { name: 'Second page' })).toBeInTheDocument();
    expect(api.callsTo('GET /api/rectify/cases')[1]?.input).toMatchObject({
      query: { cursor: 'next', deleted: 'exclude' },
    });
    cleanup();
    setup('/rectify', []);
    expect(await screen.findByText('No cases yet')).toBeInTheDocument();
  });

  it('has no axe violations, in English and Chinese', async () => {
    setup();
    await screen.findByRole('link', { name: 'Old file' });
    expect(await axeViolations()).toEqual([]);
    cleanup();
    i18n.locale = 'zh-CN';
    await loadArea('rectifyStart');
    setup('/rectify?deleted=only', ROWS, 'zh-CN');
    expect(await screen.findByText('回收站里的案例可以还原。')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '新建案例' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
