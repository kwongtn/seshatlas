// Delete forever (ADR-0024): the required choice of what replaces the person, the optional rewrite of
// your own words with its warnings, the dry-run counts, the typed confirmation and the result.
import {
  AppError,
  type EntityPurgePreview,
  type EntityPurgeResult,
  shortId,
} from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { type Handlers, installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { clearOfflineData } from '../offline.js';
import EntityPurgeDialog from './EntityPurgeDialog.svelte';
import { eid } from './test-fixtures.js';

vi.mock('../offline.js', () => ({ clearOfflineData: vi.fn(async () => {}) }));
polyfillDialog();

const ID = eid(1);
const CODE = shortId(ID);

const changes = (
  over: Partial<EntityPurgePreview['changes']> = {},
): EntityPurgePreview['changes'] => ({
  readings: 3,
  as_querent: 2,
  as_reader: 1,
  mentioned_in: 1,
  revisions: 4,
  interpretations: 0,
  predictions: 0,
  followups: 0,
  other_entities: 0,
  stories: 0,
  captions: 0,
  skipped_terms: 0,
  ...over,
});

function preview(over: Partial<EntityPurgePreview['changes']> = {}): EntityPurgePreview {
  return {
    id: ID,
    placeholder: 'a1b2c3d4',
    changes: changes(over),
    removed: { stories: 2, links: 1, consent_records: 0, snapshots: 2, attachments: 0 },
  };
}

function result(over: Partial<EntityPurgePreview['changes']> = {}): EntityPurgeResult {
  return {
    id: ID,
    replaced_with: 'a1b2c3d4',
    purged: {
      stories: 2,
      links: 1,
      consent_records: 0,
      snapshots: 2,
      readings_unlinked: 1,
      attachments: 0,
    },
    changed: changes(over),
  };
}

function setup(handlers: Handlers = {}, props: { client?: boolean } = {}) {
  const ongone = vi.fn();
  const onrestored = vi.fn();
  const fake = installFakeApi({
    'POST /api/entities/:id/purge-preview': ({ body }) =>
      preview(body.scrub.plain_names ? { readings: 9, revisions: 12, skipped_terms: 1 } : {}),
    'POST /api/entities/:id/purge': () => result(),
    ...handlers,
  });
  const view = render(EntityPurgeDialog, {
    open: true,
    id: ID,
    name: 'Alex Tan',
    ongone,
    onrestored,
    ...props,
  });
  return { fake, ongone, onrestored, ...view };
}

const dialog = () => screen.getByRole('dialog', { name: 'Delete forever' });

beforeEach(() => {
  i18n.locale = 'en';
});
afterEach(() => {
  i18n.locale = 'en';
  session.reset();
});

describe('EntityPurgeDialog', () => {
  it('shows the counts, makes the replacement a required choice and says what each one means', async () => {
    const user = userEvent.setup();
    const { fake } = setup();
    const d = within(dialog());
    expect(
      await d.findByText('This will change 3 readings and 4 earlier revisions.'),
    ).toBeInTheDocument();
    expect(d.getByText('2 readings have them as the querent.')).toBeInTheDocument();
    expect(d.getByText('1 reading has them as the reader.')).toBeInTheDocument();
    expect(fake.callsTo('POST /api/entities/:id/purge-preview')[0]?.input).toMatchObject({
      body: { scrub: { mentions: true, plain_names: false } },
    });

    // Nothing is decided by default: the button stays off until a choice and the id are there.
    const confirm = d.getByRole('button', { name: 'Delete forever' });
    await user.type(d.getByRole('textbox', { name: 'Short id' }), CODE);
    expect(d.getByText('Choose one to continue.')).toBeInTheDocument();
    expect(confirm).toBeDisabled();

    const placeholder = d.getByRole('radio', { name: 'A placeholder: a1b2c3d4' });
    const anonymous = d.getByRole('radio', { name: 'The word “anonymous”' });
    expect(placeholder).not.toBeChecked();
    expect(anonymous).not.toBeChecked();
    expect(placeholder).toHaveAccessibleDescription(
      /one anonymous participant.*pseudonymisation, not anonymity.*old backup or export.*secret/s,
    );
    expect(anonymous).toHaveAccessibleDescription(
      /Cannot be linked across readings.*continuity is lost.*stronger privacy choice/s,
    );
    await user.click(anonymous);
    expect(confirm).toBeEnabled();
  });

  it('offers the two scrub options with their warnings, mentions on and plain names off', async () => {
    const user = userEvent.setup();
    const { fake } = setup();
    const d = within(dialog());
    await d.findByText(/This will change/);
    const mentions = d.getByRole('checkbox', {
      name: 'Replace “@Alex Tan” and “@alias” in my text',
    });
    const plain = d.getByRole('checkbox', {
      name: /Also replace the name and aliases of Alex Tan written without/,
    });
    expect(mentions).toBeChecked();
    expect(plain).not.toBeChecked();
    expect(mentions).toHaveAccessibleDescription(
      /your questions, notes and card notes.*earlier revisions.*replies from a model/s,
    );
    expect(plain).toHaveAccessibleDescription(/“Will” or “Hope”.*ordinary words/s);
    expect(
      d.getByText(
        /rewrites history, earlier revisions included, and none of it can be undone.*Backups and mirror files/s,
      ),
    ).toBeInTheDocument();

    // The counts follow the options: the dry run is asked again.
    await user.click(plain);
    expect(
      await d.findByText('This will change 9 readings and 12 earlier revisions.'),
    ).toBeInTheDocument();
    expect(
      d.getByText('1 name or alias is also used by another entry and will not be rewritten.'),
    ).toBeInTheDocument();
    expect(fake.callsTo('POST /api/entities/:id/purge-preview').at(-1)?.input).toMatchObject({
      body: { scrub: { mentions: true, plain_names: true } },
    });

    await user.click(mentions);
    await user.click(plain);
    await waitFor(() => expect(d.queryByText(/rewrites history/)).not.toBeInTheDocument());
  });

  it('purges with exactly the chosen replacement and scrub, then reports what was done', async () => {
    const user = userEvent.setup();
    const { fake, ongone } = setup({
      'POST /api/entities/:id/purge': () => result({ readings: 3, revisions: 4 }),
    });
    const d = within(dialog());
    await d.findByText(/This will change/);
    await user.click(d.getByRole('radio', { name: 'A placeholder: a1b2c3d4' }));
    await user.click(d.getByRole('checkbox', { name: /Also replace the name and aliases/ }));
    await user.type(d.getByRole('textbox', { name: 'Short id' }), CODE);
    await waitFor(() => expect(d.getByRole('button', { name: 'Delete forever' })).toBeEnabled());
    await user.click(d.getByRole('button', { name: 'Delete forever' }));

    expect(fake.callsTo('POST /api/entities/:id/purge')[0]?.input).toMatchObject({
      params: { id: ID },
      body: {
        confirm: CODE,
        replace_with: 'placeholder',
        scrub: { mentions: true, plain_names: true },
      },
    });
    expect(await d.findByText('Deleted Alex Tan forever.')).toBeInTheDocument();
    expect(
      d.getByText('Where they were the querent or reader, your readings now show a1b2c3d4.'),
    ).toBeInTheDocument();
    expect(d.getByText('2 stories')).toBeInTheDocument();
    expect(d.getByText('1 reading no longer linked')).toBeInTheDocument();
    expect(d.getByText('3 readings rewritten')).toBeInTheDocument();
    expect(d.getByText('4 earlier revisions rewritten')).toBeInTheDocument();
    expect(
      d.getByText(/Backups, mirror files and exports you made earlier still contain/),
    ).toBeInTheDocument();
    expect(ongone).toHaveBeenCalledOnce();
    // The device's cached copies of the old text go too.
    expect(clearOfflineData).toHaveBeenCalledOnce();
    expect(d.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('has nothing to choose when the person is neither querent nor reader', async () => {
    const user = userEvent.setup();
    const { fake } = setup({
      'POST /api/entities/:id/purge-preview': () =>
        preview({ readings: 1, as_querent: 0, as_reader: 0, revisions: 0 }),
    });
    const d = within(dialog());
    expect(
      await d.findByText(
        'Alex Tan is not the querent or reader of any reading, so there is nothing to replace.',
      ),
    ).toBeInTheDocument();
    expect(d.queryByRole('radio')).not.toBeInTheDocument();
    await user.type(d.getByRole('textbox', { name: 'Short id' }), CODE);
    await user.click(await d.findByRole('button', { name: 'Delete forever' }));
    // The API still wants the field; with nobody to replace, the stricter one is sent.
    expect(fake.callsTo('POST /api/entities/:id/purge')[0]?.input).toMatchObject({
      body: { replace_with: 'anonymous' },
    });
  });

  it('says how many Reverse engineer cases are kept but detached, and that the scrub reaches them', async () => {
    const user = userEvent.setup();
    setup({
      'POST /api/entities/:id/purge-preview': () => ({
        ...preview(),
        removed: { ...preview().removed, cases_detached: 2 },
      }),
    });
    const d = within(dialog());
    expect(
      await d.findByText(/2 Reverse engineer cases are kept, but no longer linked to this person/),
    ).toBeInTheDocument();
    expect(
      d.getByText(/Their titles, notes and event notes are rewritten too/),
    ).toBeInTheDocument();
    await user.click(d.getByRole('checkbox', { name: /Replace “@Alex Tan”/ }));
    expect(d.queryByText(/Their titles, notes and event notes/)).not.toBeInTheDocument();
  });

  it('shows no row about cases when the field is absent or zero', async () => {
    setup();
    const d = within(dialog());
    await d.findByText(/This will change/);
    expect(d.queryByText(/Reverse engineer/)).not.toBeInTheDocument();
  });

  describe('M9: a client', () => {
    const withReports = (n: number | undefined) => ({
      'POST /api/entities/:id/purge-preview': () => ({
        ...preview(),
        removed: { ...preview().removed, ...(n === undefined ? {} : { reports: n }) },
      }),
    });

    it('says how many reports go, whatever the rewrite choice, and when a session text is rewritten', async () => {
      const user = userEvent.setup();
      setup(withReports(2), { client: true });
      const d = within(dialog());
      expect(
        await d.findByText(
          '2 reports made for this client are deleted, whatever you choose below. A report holds the client’s name.',
        ),
      ).toBeInTheDocument();
      expect(
        d.getByText(
          /A session’s summary and booking reference are rewritten only when a rewrite option below is on/,
        ),
      ).toBeInTheDocument();
      // Both rewrite options off changes nothing about the reports.
      await user.click(d.getByRole('checkbox', { name: /Replace “@Alex Tan”/ }));
      expect(d.getByText(/2 reports made for this client are deleted/)).toBeInTheDocument();
    });

    it('shows the report note for a person with reports even when the page did not say it is a client, and not otherwise', async () => {
      const first = setup(withReports(1));
      expect(
        await within(dialog()).findByText(/1 report made for this client is deleted/),
      ).toBeInTheDocument();
      first.unmount();
      setup(withReports(undefined));
      await within(dialog()).findByText(/This will change/);
      expect(within(dialog()).queryByText(/made for this client/)).not.toBeInTheDocument();
      expect(within(dialog()).queryByText(/booking reference/)).not.toBeInTheDocument();
    });

    it('counts the reports deleted in the result, in a line of its own', async () => {
      const user = userEvent.setup();
      setup(
        {
          ...withReports(3),
          'POST /api/entities/:id/purge': () => ({
            ...result(),
            purged: { ...result().purged, reports: 3 },
          }),
        },
        { client: true },
      );
      const d = within(dialog());
      await d.findByText(/This will change/);
      await user.click(d.getByRole('radio', { name: 'The word “anonymous”' }));
      await user.type(d.getByRole('textbox', { name: 'Short id' }), CODE);
      await user.click(d.getByRole('button', { name: 'Delete forever' }));
      expect(await d.findByText('3 reports deleted')).toBeInTheDocument();
    });

    it('reads in Simplified Chinese', async () => {
      i18n.locale = 'zh-CN';
      setup(withReports(2), { client: true });
      expect(
        await within(screen.getByRole('dialog')).findByText(
          '无论你在下面怎么选，为这位客户生成的 2 份报告都会被删除。报告里有客户的姓名。',
        ),
      ).toBeInTheDocument();
    });
  });

  it('shows a wrong id on the field and a restored entry as such', async () => {
    const user = userEvent.setup();
    let attempt = 0;
    const { onrestored } = setup({
      'POST /api/entities/:id/purge': () => {
        attempt += 1;
        throw new AppError(attempt === 1 ? 'PURGE_CONFIRMATION_MISMATCH' : 'ENTITY_NOT_DELETED');
      },
    });
    const d = within(dialog());
    await d.findByText(/This will change/);
    await user.click(d.getByRole('radio', { name: 'The word “anonymous”' }));
    await user.type(d.getByRole('textbox', { name: 'Short id' }), CODE);
    await user.click(d.getByRole('button', { name: 'Delete forever' }));
    expect(await d.findByText('This does not match the short id.')).toBeInTheDocument();
    await user.click(d.getByRole('button', { name: 'Delete forever' }));
    expect(await d.findByRole('alert')).toHaveTextContent('It is no longer in the trash');
    expect(onrestored).toHaveBeenCalled();
  });

  it('has no axe violations, in English and Chinese, as a form and as a result', async () => {
    const user = userEvent.setup();
    for (const locale of ['en', 'zh-CN'] as const) {
      i18n.locale = locale;
      const { unmount } = setup();
      await waitFor(() => expect(document.querySelectorAll('input[type="radio"]')).toHaveLength(2));
      expect(document.body).toHaveTextContent(locale === 'en' ? 'Delete forever' : '永久删除');
      expect(document.body).toHaveTextContent(locale === 'en' ? 'pseudonymisation' : '化名处理');
      expect(await axeViolations()).toEqual([]);
      const form = document.querySelector('form') as HTMLFormElement;
      await user.click(within(form).getAllByRole('radio')[1] as HTMLElement);
      await user.type(within(form).getByRole('textbox'), CODE);
      await waitFor(() =>
        expect(
          within(document.body)
            .getAllByRole('button')
            .some(
              (b) =>
                (b as HTMLButtonElement).type === 'submit' && !(b as HTMLButtonElement).disabled,
            ),
        ).toBe(true),
      );
      (document.querySelector('button[type="submit"]') as HTMLButtonElement).click();
      await waitFor(() => expect(document.querySelector('form')).toBeNull());
      expect(await axeViolations()).toEqual([]);
      unmount();
    }
    expect(i18n.locale).toBe('zh-CN');
  });
});

describe('where the diary is stored (M11.5)', () => {
  it('on PostgreSQL says what is removed and what is not, above the field where the short id is typed', async () => {
    session.set(fx.loggedInOnPostgres);
    setup();
    const d = within(dialog());
    expect(
      await d.findByRole('heading', { name: 'This diary is stored in PostgreSQL' }),
    ).toBeInTheDocument();
    expect(
      d.getByText(
        /removes the rows and their entries in the search index in one step, then rewrites the tables/,
      ),
    ).toBeInTheDocument();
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
      await within(screen.getByRole('dialog', { name: '永久删除' })).findByRole('heading', {
        name: '这份日记存放在 PostgreSQL 中',
      }),
    ).toBeInTheDocument();
  });

  it.each([
    ['an older server that says nothing', fx.loggedIn],
    ['a server on SQLite', fx.loggedInOnSqlite],
  ])('on %s the dialog is as it was: no word about PostgreSQL', async (_name, info) => {
    session.set(info);
    setup();
    const d = within(dialog());
    await d.findByText('This will change 3 readings and 4 earlier revisions.');
    expect(d.queryByText(/PostgreSQL|write-ahead/)).not.toBeInTheDocument();
    expect(d.queryByRole('region', { name: /PostgreSQL/ })).not.toBeInTheDocument();
  });
});
