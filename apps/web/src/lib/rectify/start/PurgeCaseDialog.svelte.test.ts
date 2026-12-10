// Delete a trashed case for good (MRE.3 U1b): what is removed, the typed short id, the result, and the trash view that opens it.
import { AppError, type CaseSummary, shortId } from '@seshatlas/core';
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eid } from '#lib/entities/test-fixtures.js';
import { i18n, loadArea } from '#lib/i18n/index.svelte.js';
import { polyfillDialog, setPage } from '#lib/llm/test-fixtures.svelte.js';
import { entityNames } from '#lib/mentions/names.svelte.js';
import { settings as appSettings } from '#lib/settings.svelte.js';
import Trash from '../../../routes/rectify/+page.svelte';
import { axeViolations } from '../../../test/axe.js';
import { type Handlers, installFakeApi } from '../../../test/fake-api.js';
import * as fx from '../../../test/fixtures.js';
import { settings } from '../../../test/fixtures.js';
import { session } from '../../api/client.svelte.js';
import PurgeCaseDialog from './PurgeCaseDialog.svelte';

vi.mock('$app/state', () => import('#lib/llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/llm/test-fixtures.svelte.js'));
polyfillDialog();

const ID = eid(1, 'c');
const CODE = shortId(ID);
const AT = '2026-11-12T10:00:00+08:00';

function item(over: Partial<CaseSummary> = {}): CaseSummary {
  return {
    id: ID,
    title: 'My grandmother',
    status: 'open',
    entity_id: null,
    answer_count: 3,
    summary: null,
    stale: ['no_summary'],
    created_at: AT,
    updated_at: AT,
    deleted_at: '2026-11-11T10:00:00+08:00',
    ...over,
  };
}

const version = (revision: number) => ({
  revision,
  reason: 'leave' as const,
  engine_version: '1.0.0',
  answer_count: 2,
  created_at: AT,
});

const base: Handlers = {
  'GET /api/rectify/cases/:id/revisions': () => ({ items: [version(2), version(1)] }),
  'POST /api/rectify/cases/:id/purge': ({ params }) => ({
    id: params.id,
    purged: { revisions: 2 },
  }),
};

function setup(over: Handlers = {}, row: CaseSummary = item()) {
  const ongone = vi.fn();
  const onrestored = vi.fn();
  const api = installFakeApi({ ...base, ...over });
  render(PurgeCaseDialog, { item: row, ongone, onrestored });
  return { api, ongone, onrestored };
}

const dialog = () => screen.getByRole('dialog', { name: 'Delete permanently' });

beforeAll(async () => {
  await loadArea('rectify');
  await loadArea('rectifyStart');
});
beforeEach(() => {
  i18n.locale = 'en';
  entityNames.clear();
});
afterEach(() => {
  i18n.locale = 'en';
  session.reset();
});

describe('PurgeCaseDialog', () => {
  it('says what is removed, with the saved versions counted by the server, and that birth data stays', async () => {
    setup();
    const d = within(dialog());
    expect(d.getByText('My grandmother')).toBeInTheDocument();
    expect(d.getByText('The case itself: its title, notes and settings.')).toBeInTheDocument();
    expect(d.getByText('Its 3 answers.')).toBeInTheDocument();
    expect(await d.findByText('Its 2 saved versions.')).toBeInTheDocument();
    expect(
      d.getByText(/The birth data of a person, linked or not, is not touched/),
    ).toBeInTheDocument();
    expect(d.queryByText(/adopted a time/)).toBeNull();
  });

  it('warns that deleting an adopted case ends the undo of its adoption', async () => {
    setup({}, item({ status: 'adopted' }));
    expect(
      await within(dialog()).findByText(/undoing that adoption is no longer possible/),
    ).toBeInTheDocument();
  });

  it('keeps the button off until the short id is typed, ignoring case and spaces', async () => {
    const user = userEvent.setup();
    const { api } = setup();
    const d = within(dialog());
    await d.findByText('Its 2 saved versions.');
    const confirm = d.getByRole('button', { name: 'Delete permanently' });
    const input = d.getByRole('textbox', { name: 'Short id' });
    expect(d.getByText(CODE)).toBeInTheDocument();
    expect(confirm).toBeDisabled();
    await user.type(input, CODE.slice(0, -1));
    expect(confirm).toBeDisabled();
    await user.clear(input);
    await user.type(input, `  ${CODE.toUpperCase()} `);
    expect(confirm).toBeEnabled();
    expect(api.callsTo('POST /api/rectify/cases/:id/purge')).toHaveLength(0);
  });

  it('purges with the typed id and reports how many saved versions went', async () => {
    const user = userEvent.setup();
    const { api, ongone } = setup();
    const d = within(dialog());
    await d.findByText('Its 2 saved versions.');
    await user.type(d.getByRole('textbox', { name: 'Short id' }), CODE);
    await user.click(d.getByRole('button', { name: 'Delete permanently' }));
    expect(await d.findByText('The case was deleted permanently.')).toBeInTheDocument();
    expect(d.getByText('2 saved versions were removed with it.')).toBeInTheDocument();
    expect(api.callsTo('POST /api/rectify/cases/:id/purge')[0]?.input).toMatchObject({
      params: { id: ID },
      body: { confirm: CODE },
    });
    expect(ongone).toHaveBeenCalledOnce();
    expect(d.getByRole('button', { name: 'Close' })).toHaveFocus();
  });

  it('tells when the case is no longer in the trash and lets the page reload', async () => {
    const user = userEvent.setup();
    const { onrestored } = setup({
      'POST /api/rectify/cases/:id/purge': () => {
        throw new AppError('VALIDATION_FAILED', {
          errors: [{ code: 'CASE_NOT_DELETED', detail: 'x', pointer: '/params/id' }],
        });
      },
    });
    const d = within(dialog());
    await d.findByText('Its 2 saved versions.');
    await user.type(d.getByRole('textbox', { name: 'Short id' }), CODE);
    await user.click(d.getByRole('button', { name: 'Delete permanently' }));
    expect(await d.findByText(/no longer in the trash/)).toBeInTheDocument();
    expect(onrestored).toHaveBeenCalledOnce();
    expect(d.queryByRole('button', { name: 'Delete permanently' })).toBeNull();
  });

  it('cannot be confirmed while the versions are not counted, and says why', async () => {
    const user = userEvent.setup();
    setup({
      'GET /api/rectify/cases/:id/revisions': () => {
        throw new AppError('INTERNAL');
      },
    });
    const d = within(dialog());
    expect(await d.findByRole('alert')).toBeInTheDocument();
    await user.type(d.getByRole('textbox', { name: 'Short id' }), CODE);
    expect(d.getByRole('button', { name: 'Delete permanently' })).toBeDisabled();
  });

  it('has no axe violations, in English and Chinese', async () => {
    setup();
    await within(dialog()).findByText('Its 2 saved versions.');
    expect(await axeViolations()).toEqual([]);
    cleanup();
    i18n.locale = 'zh-CN';
    await loadArea('rectifyStart');
    setup({}, item({ status: 'adopted' }));
    expect(await screen.findByText('它的 2 个已保存版本。')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: '短 ID' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('the trash view', () => {
  function trashPage() {
    appSettings.reset();
    const api = installFakeApi({
      ...base,
      'GET /api/settings': () => settings({}),
      'GET /api/rectify/cases': () => ({
        items: [item(), item({ id: eid(2, 'c'), title: 'Other' })],
        next_cursor: null,
      }),
      'GET /api/entity-names': () => [],
    });
    setPage('/rectify?deleted=only');
    render(Trash);
    return api;
  }

  it('offers Restore and Delete permanently for each case, and only in the trash', async () => {
    trashPage();
    const row = (await screen.findByRole('link', { name: 'My grandmother' })).closest(
      'li',
    ) as HTMLElement;
    expect(
      within(row).getByRole('button', { name: 'Restore: My grandmother' }),
    ).toBeInTheDocument();
    expect(
      within(row).getByRole('button', { name: 'Delete permanently: My grandmother' }),
    ).toBeInTheDocument();
    cleanup();
    appSettings.reset();
    installFakeApi({
      'GET /api/settings': () => settings({}),
      'GET /api/rectify/cases': () => ({ items: [item({ deleted_at: null })], next_cursor: null }),
      'GET /api/entity-names': () => [],
    });
    setPage('/rectify');
    render(Trash);
    await screen.findByRole('link', { name: 'My grandmother' });
    expect(screen.queryByRole('button', { name: /permanently/ })).toBeNull();
  });

  it('opens the dialog for that case, deletes it and drops the row', async () => {
    const user = userEvent.setup();
    const api = trashPage();
    await user.click(
      await screen.findByRole('button', { name: 'Delete permanently: My grandmother' }),
    );
    const d = within(dialog());
    expect(api.callsTo('GET /api/rectify/cases/:id/revisions')[0]?.input).toMatchObject({
      params: { id: ID },
    });
    await d.findByText('Its 2 saved versions.');
    await user.type(d.getByRole('textbox', { name: 'Short id' }), CODE);
    await user.click(d.getByRole('button', { name: 'Delete permanently' }));
    await d.findByText('The case was deleted permanently.');
    await waitFor(() => expect(screen.queryByRole('link', { name: 'My grandmother' })).toBeNull());
    expect(screen.getByRole('link', { name: 'Other' })).toBeInTheDocument();
    await user.click(d.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('link', { name: 'Other' })).toBeInTheDocument();
  });

  it('leaves the case alone when the dialog is cancelled', async () => {
    const user = userEvent.setup();
    const api = trashPage();
    await user.click(
      await screen.findByRole('button', { name: 'Delete permanently: My grandmother' }),
    );
    await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    expect(api.callsTo('POST /api/rectify/cases/:id/purge')).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'My grandmother' })).toBeInTheDocument();
  });
});

describe('PurgeCaseDialog: where the diary is stored (M11.5)', () => {
  it('on PostgreSQL says what is removed and what is not, and mentions no search index (a case has none)', async () => {
    session.set(fx.loggedInOnPostgres);
    setup();
    const d = within(dialog());
    expect(
      await d.findByRole('heading', { name: 'This diary is stored in PostgreSQL' }),
    ).toBeInTheDocument();
    expect(
      d.getByText(/Deleting removes the rows in one step, then rewrites the tables that held them/),
    ).toBeInTheDocument();
    expect(d.queryByText(/search index/)).not.toBeInTheDocument();
    for (const kept of [
      /it is tried again only at the next deletion on this server/,
      /A restart forgets a rewrite that is still waiting/,
      /The write-ahead log/,
      /Replicas, log archives/,
      /database server’s own log/,
      /storage medium/,
      /query-planner statistics/,
    ])
      expect(d.getByText(kept)).toBeInTheDocument();
    const note = d.getByRole('region', { name: 'This diary is stored in PostgreSQL' });
    expect(
      note.compareDocumentPosition(d.getByRole('textbox', { name: 'Short id' })) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(await axeViolations()).toEqual([]);
  });

  it('in Simplified Chinese too', async () => {
    i18n.locale = 'zh-CN';
    session.set(fx.loggedInOnPostgres);
    setup();
    expect(
      await screen.findByRole('heading', { name: '这份日记存放在 PostgreSQL 中' }),
    ).toBeInTheDocument();
  });

  it.each([
    ['an older server that says nothing', fx.loggedIn],
    ['a server on SQLite', fx.loggedInOnSqlite],
  ])('on %s the dialog is as it was: no word about PostgreSQL', async (_name, info) => {
    session.set(info);
    setup();
    const d = within(dialog());
    await d.findByText('Its 2 saved versions.');
    expect(d.queryByText(/PostgreSQL|write-ahead/)).not.toBeInTheDocument();
  });
});
