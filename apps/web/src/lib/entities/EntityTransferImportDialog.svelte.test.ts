// Import an entry from a transfer zip (ET, ADR-0117): the file is checked at once (a dry run), one card per incoming entry shows the
// server's default and the choices to change it, "Check again" sends them, and "Import" opens only for a check that is current,
// has nothing blocking and, for a file imported before, has the box ticked.
import { AppError, type TransferImportReport } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { type Handlers, installFakeApi } from '../../test/fake-api.js';
import { i18n } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import EntityTransferImportDialog from './EntityTransferImportDialog.svelte';
import { eid } from './test-fixtures.js';

polyfillDialog();

const ROOT = eid(1);
const STUB = eid(2);
const MEI = eid(3);
const ZED = eid(4);

type Entity = TransferImportReport['entities'][number];
const entity = (over: Partial<Entity> = {}): Entity => ({
  id: ROOT,
  role: 'root',
  name: 'Alex Tan',
  type: 'person',
  action: 'merge',
  merge_into: { id: ROOT, name: 'Alex Tan' },
  prefer: 'mine',
  candidates: [],
  diffs: [{ field: 'summary', mine: 'Works at the harbour', theirs: 'Works at the lighthouse' }],
  counts: { stories_added: 1, aliases_added: 0, links_added: 2, links_dropped: 0 },
  issues: [{ code: 'ID_EXISTS_HERE', severity: 'info' }],
  ...over,
});
const stub = (over: Partial<Entity> = {}): Entity => ({
  id: STUB,
  role: 'placeholder',
  name: 'Person B',
  type: 'person',
  action: 'create',
  candidates: [{ id: MEI, name: 'Mei Lin', type: 'person' }],
  diffs: [],
  counts: { stories_added: 0, aliases_added: 0, links_added: 0, links_dropped: 0 },
  issues: [{ code: 'PLACEHOLDER_STUB', severity: 'info' }],
  ...over,
});
const report = (over: Partial<TransferImportReport> = {}): TransferImportReport => ({
  dry_run: true,
  blocking: false,
  entities: [entity(), stub()],
  readings: { in_zip: 3, to_import: 2, already_here: 1, unresolved: 0 },
  attachments: { count: 1, bytes: 2048 },
  issues: [],
  ...over,
});
const committed = (over: Partial<TransferImportReport> = {}) =>
  report({
    dry_run: false,
    committed: {
      root_id: ROOT,
      entities_created: 1,
      entities_merged: 1,
      readings_imported: 2,
      attachments_added: 1,
    },
    ...over,
  });

const FILE = () =>
  new File([new Uint8Array([0x50, 0x4b, 3, 4])], 'entry.zip', { type: 'application/zip' });
const IMPORT = 'POST /api/entity-transfer/import' as const;

function setup(handlers: Handlers = {}) {
  const onimported = vi.fn();
  const fake = installFakeApi({
    [IMPORT]: ({ body }) => (body.dry_run === 'false' ? committed() : report()),
    'GET /api/entity-suggestions': () => [
      { id: MEI, type: 'person', name: 'Mei Lin', aliases: ['Mei'] },
      { id: ZED, type: 'pet', name: 'Zed', aliases: [] },
    ],
    ...handlers,
  });
  render(EntityTransferImportDialog, { open: true, onimported });
  return { fake, onimported };
}

const dialog = () => screen.getByRole('dialog', { name: 'Import an entry' });
const sent = (fake: ReturnType<typeof installFakeApi>) =>
  fake
    .callsTo(IMPORT)
    .map(
      (c) =>
        c.input as { body: { dry_run: string; options: { decisions: Record<string, unknown> } } },
    );

async function choose(user: ReturnType<typeof userEvent.setup>) {
  await user.upload(within(dialog()).getByLabelText('Transfer file (.zip)'), FILE());
  return within(dialog());
}
const card = (d: ReturnType<typeof within>, name: string) =>
  within(d.getByRole('heading', { level: 4, name }).closest('article') as HTMLElement);

beforeEach(() => {
  i18n.locale = 'en';
});
afterEach(() => {
  i18n.locale = 'en';
});

describe('EntityTransferImportDialog', () => {
  it('checks the file at once, writes nothing, and shows one card per entry with the default and the issues', async () => {
    const user = userEvent.setup();
    const { fake } = setup();
    const d = within(dialog());
    expect(d.queryByRole('button', { name: 'Check again' })).not.toBeInTheDocument();
    await choose(user);
    expect(
      await d.findByText(
        /2 entries in the file\. This is what an import would do\. Nothing has been written yet\./,
      ),
    ).toBeInTheDocument();
    expect(sent(fake)).toHaveLength(1);
    expect(sent(fake)[0]?.body).toMatchObject({ dry_run: 'true', options: { decisions: {} } });

    const alex = card(d, 'Alex Tan');
    expect(alex.getByRole('combobox', { name: 'What to do with Alex Tan' })).toHaveValue('merge');
    expect(alex.getByText(/Note\./)).toBeInTheDocument();
    expect(alex.getByText(/already in your journal/)).toBeInTheDocument();
    expect(alex.getByText('Works at the harbour')).toBeInTheDocument();
    expect(alex.getByText('Works at the lighthouse')).toBeInTheDocument();
    expect(alex.getByText('Adds 1 story, 0 aliases and 2 links.')).toBeInTheDocument();
    expect(alex.getByRole('radio', { name: 'Keep mine' })).toBeChecked();

    const mei = card(d, 'Person B');
    expect(mei.getByText('Placeholder')).toBeInTheDocument();
    expect(mei.getByRole('combobox', { name: 'What to do with Person B' })).toHaveValue('create');
    expect(mei.getByText(/stand-in that the exporting side named/)).toBeInTheDocument();

    expect(d.getByText('2 readings will be imported.')).toBeInTheDocument();
    expect(d.getByText('1 reading is already here and is not imported again.')).toBeInTheDocument();
    expect(d.getByText('1 photo (2 kB) will be added.')).toBeInTheDocument();
    expect(d.getByRole('button', { name: 'Import' })).toBeEnabled();
    expect(document.activeElement?.textContent).toMatch(/2 entries in the file/);
    expect(document.activeElement?.closest('[aria-live="polite"]')).not.toBeNull();
  });

  it('a changed choice asks for a new check, sends it, and imports exactly what was checked', async () => {
    const user = userEvent.setup();
    const { fake, onimported } = setup({
      [IMPORT]: ({ body }) => {
        if (body.dry_run === 'false') return committed();
        const skipped = body.options.decisions[STUB];
        return report({ entities: [entity(), stub(skipped ? { action: 'skip' } : {})] });
      },
    });
    const d = await choose(user);
    await d.findByText(/2 entries in the file/);
    await user.selectOptions(
      card(d, 'Person B').getByRole('combobox', { name: 'What to do with Person B' }),
      'skip',
    );
    expect(d.getByText(/You changed a choice/)).toBeInTheDocument();
    expect(d.getByRole('button', { name: 'Import' })).toBeDisabled();

    await user.click(d.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(d.queryByText(/You changed a choice/)).not.toBeInTheDocument());
    expect(sent(fake)[1]?.body).toMatchObject({
      dry_run: 'true',
      options: { decisions: { [STUB]: { action: 'skip' } } },
    });
    await user.click(d.getByRole('button', { name: 'Import' }));
    expect(await d.findByRole('heading', { name: 'Import finished' })).toBeInTheDocument();
    expect(sent(fake)[2]?.body).toMatchObject({
      dry_run: 'false',
      options: { decisions: { [STUB]: { action: 'skip' } } },
    });
    expect(d.getByText('1 entry created')).toBeInTheDocument();
    expect(d.getByText('1 entry merged into one of yours')).toBeInTheDocument();
    expect(d.getByText('2 readings imported')).toBeInTheDocument();
    expect(d.getByRole('link', { name: 'Open the imported entry' })).toHaveAttribute(
      'href',
      `/entities/${ROOT}`,
    );
    expect(onimported).toHaveBeenCalledTimes(1);
    expect(document.activeElement?.textContent).toMatch(/Import finished/);
  });

  it('turns a candidate into a merge with one click, and keeps "keep mine" or "take theirs" with it', async () => {
    const user = userEvent.setup();
    const { fake } = setup();
    const d = await choose(user);
    const person = card(d, 'Person B');
    await user.click(await person.findByRole('button', { name: 'Merge into Mei Lin' }));
    expect(person.getByRole('combobox', { name: 'What to do with Person B' })).toHaveValue('merge');
    expect(person.getByText('Merges into Mei Lin.')).toBeInTheDocument();
    expect(person.queryByRole('button', { name: 'Merge into Mei Lin' })).not.toBeInTheDocument();
    expect(person.getByRole('combobox', { name: 'What to do with Person B' })).toHaveFocus();
    await user.click(person.getByRole('radio', { name: 'Take theirs' }));
    await user.click(d.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(sent(fake)).toHaveLength(2));
    expect(sent(fake)[1]?.body.options.decisions).toEqual({
      [STUB]: { action: 'merge', into: MEI, prefer: 'theirs' },
    });
  });

  it('picks the entry to merge into by keyboard, among live entries of the same kind, and waits for it', async () => {
    const user = userEvent.setup();
    const { fake } = setup();
    const d = await choose(user);
    const person = card(d, 'Person B');
    await user.selectOptions(
      person.getByRole('combobox', { name: 'What to do with Person B' }),
      'merge',
    );
    const picker = await person.findByRole('combobox', { name: 'Merge Person B into' });
    expect(picker).toHaveFocus();
    expect(person.getByText(/Choose an entry to merge into\./)).toBeInTheDocument();
    expect(
      d.getByText('Choose the entry to merge into before you check again.'),
    ).toBeInTheDocument();
    expect(d.getByRole('button', { name: 'Check again' })).toBeDisabled();
    expect(d.getByRole('button', { name: 'Import' })).toBeDisabled();

    await user.type(picker, 'Mei');
    await waitFor(() =>
      expect(fake.callsTo('GET /api/entity-suggestions').length).toBeGreaterThan(0),
    );
    expect(await screen.findByRole('option', { name: 'Mei Lin' })).toBeInTheDocument();
    // the pet is another kind: a merge into it would be refused, so it is not offered
    expect(screen.queryByRole('option', { name: 'Zed' })).not.toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(person.getByText('Merges into Mei Lin.')).toBeInTheDocument();
    expect(d.getByRole('button', { name: 'Check again' })).toBeEnabled();
  });

  it('holds Import while a point is blocking, offers the rename a pseudonym clash needs, and opens after a clean check', async () => {
    const user = userEvent.setup();
    const { fake } = setup({
      [IMPORT]: ({ body }) => {
        const named = (body.options.decisions[STUB] as { name?: string } | undefined)?.name;
        if (body.dry_run === 'false') return committed();
        return named
          ? report({ entities: [entity(), stub({ name: named, issues: [] })] })
          : report({
              blocking: true,
              entities: [
                entity(),
                stub({ issues: [{ code: 'NAME_IS_PSEUDONYM', severity: 'blocking' }] }),
              ],
            });
      },
    });
    const d = await choose(user);
    expect(await d.findByText(/Some points must be settled/)).toBeInTheDocument();
    const person = card(d, 'Person B');
    expect(person.getByText(/Must settle\./)).toBeInTheDocument();
    expect(d.getByRole('button', { name: 'Import' })).toBeDisabled();
    const name = person.getByRole('textbox', { name: 'New name for this entry' });
    expect(name).toHaveValue('Person B');
    await user.clear(name);
    await user.type(name, 'Mei from the harbour');
    await user.click(d.getByRole('button', { name: 'Check again' }));
    await waitFor(() =>
      expect(d.queryByText(/Some points must be settled/)).not.toBeInTheDocument(),
    );
    expect(sent(fake)[1]?.body.options.decisions).toEqual({
      [STUB]: { action: 'create', name: 'Mei from the harbour' },
    });
    expect(d.getByRole('button', { name: 'Import' })).toBeEnabled();
  });

  it('offers a rename only for a name that blocks, not for aliases that were left out of a new entry', async () => {
    const user = userEvent.setup();
    setup({
      [IMPORT]: () =>
        report({
          entities: [
            stub({
              issues: [{ code: 'NAME_IS_PSEUDONYM', severity: 'warning', params: { count: 1 } }],
            }),
          ],
        }),
    });
    const d = await choose(user);
    expect(
      await d.findByText(/1 alias was left out, because it is the pseudonym/),
    ).toBeInTheDocument();
    expect(d.queryByRole('textbox', { name: 'New name for this entry' })).not.toBeInTheDocument();
  });

  it('asks for a tick before a file that was imported before can be imported again', async () => {
    const user = userEvent.setup();
    setup({
      [IMPORT]: ({ body }) =>
        body.dry_run === 'false'
          ? committed()
          : (new Response(
              JSON.stringify(
                report({
                  issues: [
                    {
                      code: 'ALREADY_IMPORTED',
                      severity: 'warning',
                      params: { at: '2026-11-20T09:00:00+08:00' },
                    },
                  ],
                }),
              ),
              { headers: { 'content-type': 'application/json' } },
            ) as never),
    });
    const d = await choose(user);
    expect(
      await d.findByText(/This same file was imported before \(.*Nov 20, 2026.*\)/),
    ).toBeInTheDocument();
    expect(d.getByText(/Warning\./)).toBeInTheDocument();
    expect(d.getByRole('button', { name: 'Import' })).toBeDisabled();
    await user.click(d.getByRole('checkbox', { name: 'Import this file again anyway' }));
    expect(d.getByRole('button', { name: 'Import' })).toBeEnabled();
  });

  it('says what is wrong with a zip that is not a transfer file, in words, and keeps the file for another try', async () => {
    const user = userEvent.setup();
    setup({
      [IMPORT]: () => {
        throw new AppError('TRANSFER_INVALID', {
          errors: [{ code: 'NO_MANIFEST', detail: 'transfer.yaml is missing' }],
        });
      },
    });
    const d = await choose(user);
    expect(await d.findByRole('alert')).toHaveTextContent(
      /not made by “Export for another instance”/,
    );
    expect(d.queryByRole('heading', { name: 'Entries in the file' })).not.toBeInTheDocument();
    expect(d.getByRole('button', { name: 'Check again' })).toBeEnabled();
    expect(document.activeElement).toBe(d.getByRole('alert'));
  });

  it('words a refusal reason it does not know, and a busy server, in plain words', async () => {
    const user = userEvent.setup();
    let code: 'TRANSFER_INVALID' | 'IMPORT_BUSY' = 'TRANSFER_INVALID';
    setup({
      [IMPORT]: () => {
        throw new AppError(
          code,
          code === 'TRANSFER_INVALID' ? { errors: [{ code: 'FROM_THE_FUTURE', detail: 'x' }] } : {},
        );
      },
    });
    const d = await choose(user);
    expect(await d.findByRole('alert')).toHaveTextContent(
      'This file is not a valid transfer file, or it is too large.',
    );
    code = 'IMPORT_BUSY';
    await user.click(d.getByRole('button', { name: 'Check again' }));
    await waitFor(() =>
      expect(d.getByRole('alert')).toHaveTextContent(
        'Another import is running on this server. Try again in a minute.',
      ),
    );
  });

  it('says that taking theirs replaces the values on the left and cannot be undone', async () => {
    const user = userEvent.setup();
    setup();
    const d = await choose(user);
    const alex = card(d, 'Alex Tan');
    expect(alex.queryByText(/This cannot be undone/)).not.toBeInTheDocument();
    await user.click(alex.getByRole('radio', { name: 'Take theirs' }));
    expect(
      alex.getByText(
        'Taking theirs replaces your values, the ones marked “Mine”, with the file’s. This cannot be undone, except by editing them back by hand.',
      ),
    ).toBeInTheDocument();
  });

  it('when the commit is refused because things changed, says so and asks for a new check', async () => {
    const user = userEvent.setup();
    setup({
      [IMPORT]: ({ body }) => {
        if (body.dry_run === 'false') throw new AppError('TRANSFER_BLOCKED', { detail: 'changed' });
        return report();
      },
    });
    const d = await choose(user);
    await user.click(await d.findByRole('button', { name: 'Import' }));
    expect(await d.findByRole('alert')).toHaveTextContent(
      /Nothing was imported\. Check again, then import\./,
    );
    expect(d.getByRole('button', { name: 'Import' })).toBeDisabled();
    await user.click(d.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(d.getByRole('button', { name: 'Import' })).toBeEnabled());
  });

  it('says when the file holds no readings', async () => {
    const user = userEvent.setup();
    setup({
      [IMPORT]: () =>
        report({
          readings: { in_zip: 0, to_import: 0, already_here: 0, unresolved: 0 },
          attachments: { count: 0, bytes: 0 },
        }),
    });
    const d = await choose(user);
    expect(await d.findByText('The file holds no readings.')).toBeInTheDocument();
  });

  it('has no accessibility violations with a report open, in English and in Simplified Chinese', async () => {
    const user = userEvent.setup();
    setup();
    const d = await choose(user);
    await d.findByText(/2 entries in the file/);
    expect(await axeViolations(dialog())).toEqual([]);
    i18n.locale = 'zh-CN';
    expect(
      await within(screen.getByRole('dialog')).findByRole('button', { name: '重新检查' }),
    ).toBeInTheDocument();
    expect(screen.getByText('文件里的条目')).toBeInTheDocument();
    expect(await axeViolations(screen.getByRole('dialog'))).toEqual([]);
  });
});
