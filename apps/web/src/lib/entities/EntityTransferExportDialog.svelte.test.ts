// Export for another instance (ET, ADR-0117): every connected entry starts as a placeholder named with its pseudonym, the person
// may bring one along or rename a stand-in, readings off drops what is only connected through them, the refusals show at their
// field, and the download is reported honestly (the count of names the scrub could not replace).
import { AppError, type TransferRelated } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { type Handlers, installFakeApi } from '../../test/fake-api.js';
import { i18n } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import EntityTransferExportDialog from './EntityTransferExportDialog.svelte';
import { eid } from './test-fixtures.js';

polyfillDialog();

const ROOT = eid(1);
const MEI = eid(2);
const LIGHTHOUSE = eid(3);
const SAM = eid(4);

const related = (): TransferRelated => ({
  entities: [
    {
      id: MEI,
      name: 'Mei Lin',
      type: 'person',
      is_client: false,
      trashed: false,
      pseudonym: 'Person B',
      why: ['querent', 'mentioned'],
    },
    {
      id: LIGHTHOUSE,
      name: 'Lighthouse',
      type: 'project',
      is_client: false,
      trashed: true,
      pseudonym: 'Project A',
      why: ['link'],
    },
    {
      id: SAM,
      name: 'Sam Subject',
      type: 'person',
      is_client: true,
      trashed: false,
      pseudonym: 'Person C',
      why: ['link', 'reader'],
    },
  ],
  readings: 3,
  attachments: 1,
  sessions_excluded: 0,
});

const zip = (skipped = '0') =>
  new Response(new Uint8Array([0x50, 0x4b, 3, 4]), {
    headers: {
      'content-type': 'application/zip',
      'content-disposition': 'attachment; filename="seshatlas-transfer-a1b2c3.zip"',
      'x-seshatlas-scrub-skipped': skipped,
    },
  });

function setup(handlers: Handlers = {}, props: { client?: boolean } = {}) {
  const fake = installFakeApi({
    'GET /api/entities/:id/transfer/related': () => related(),
    'POST /api/entities/:id/transfer/export': () => zip(),
    ...handlers,
  });
  render(EntityTransferExportDialog, { open: true, id: ROOT, name: 'Alex Tan', ...props });
  return fake;
}

const dialog = () => screen.getByRole('dialog', { name: 'Export for another instance' });
const sent = (fake: ReturnType<typeof installFakeApi>) =>
  fake
    .callsTo('POST /api/entities/:id/transfer/export')
    .map((c) => (c.input as { body: unknown }).body);

beforeEach(() => {
  i18n.locale = 'en';
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => 'blob:x'),
    configurable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});
afterEach(() => {
  i18n.locale = 'en';
});

describe('EntityTransferExportDialog', () => {
  it('starts every connected entry as a placeholder named with its pseudonym, and sends exactly that', async () => {
    const user = userEvent.setup();
    const fake = setup();
    const d = within(dialog());
    expect(await d.findByText('Mei Lin')).toBeInTheDocument();
    expect(d.getByText('Asked a reading · Mentioned in a reading')).toBeInTheDocument();
    expect(d.getByText('In the trash')).toBeInTheDocument();
    expect(d.getByRole('textbox', { name: 'Placeholder name for Mei Lin' })).toHaveValue(
      'Person B',
    );
    expect(d.getByRole('textbox', { name: 'Placeholder name for Lighthouse' })).toHaveValue(
      'Project A',
    );
    expect(d.getAllByRole('radio', { name: 'Replace with a placeholder' })).toHaveLength(3);
    for (const radio of d.getAllByRole('radio', { name: 'Replace with a placeholder' }))
      expect(radio).toBeChecked();
    expect(d.getByText(/not anonymisation/)).toBeInTheDocument();
    expect(d.getByText(/3 readings name this entry, with 1 photo/)).toBeInTheDocument();

    await user.click(d.getByRole('button', { name: 'Make the file' }));
    expect(await d.findByRole('heading', { name: 'The file was made' })).toBeInTheDocument();
    expect(sent(fake)).toEqual([
      {
        include_readings: true,
        related: {
          [MEI]: { mode: 'placeholder', name: 'Person B' },
          [LIGHTHOUSE]: { mode: 'placeholder', name: 'Project A' },
          [SAM]: { mode: 'placeholder', name: 'Person C' },
        },
      },
    ]);
    expect(d.getByText(/saved seshatlas-transfer-a1b2c3\.zip/)).toBeInTheDocument();
    expect(d.queryByText(/could not be replaced/)).not.toBeInTheDocument();
    expect(document.activeElement?.id).toMatch(/^etx-result-/);
  });

  it('brings one along, renames another, and says what is skipped after the download', async () => {
    const user = userEvent.setup();
    const fake = setup({ 'POST /api/entities/:id/transfer/export': () => zip('2') });
    const d = within(dialog());
    await d.findByText('Mei Lin');
    const mei = d.getAllByRole('radio', { name: 'Bring along' })[0] as HTMLElement;
    await user.click(mei);
    expect(
      d.queryByRole('textbox', { name: 'Placeholder name for Mei Lin' }),
    ).not.toBeInTheDocument();
    const name = d.getByRole('textbox', { name: 'Placeholder name for Lighthouse' });
    await user.clear(name);
    await user.type(name, '  The tower ');
    await user.click(d.getByRole('button', { name: 'Make the file' }));
    expect(await d.findByText(/2 places in the file may still show a name/)).toBeInTheDocument();
    expect(sent(fake)[0]).toMatchObject({
      related: {
        [MEI]: { mode: 'bring' },
        [LIGHTHOUSE]: { mode: 'placeholder', name: 'The tower' },
        [SAM]: { mode: 'placeholder', name: 'Person C' },
      },
    });
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
  });

  it('says how many client sessions are not included, only while readings are', async () => {
    const user = userEvent.setup();
    setup({
      'GET /api/entities/:id/transfer/related': () => ({ ...related(), sessions_excluded: 2 }),
    });
    const d = within(dialog());
    expect(
      await d.findByText('2 client sessions that name this entry are not included in a transfer.'),
    ).toBeInTheDocument();
    await user.click(d.getByRole('checkbox', { name: 'Include readings and photos' }));
    expect(d.queryByText(/client sessions that name this entry/)).not.toBeInTheDocument();
  });

  it('with readings off shows and sends only the entries linked from this one', async () => {
    const user = userEvent.setup();
    const fake = setup();
    const d = within(dialog());
    await d.findByText('Mei Lin');
    await user.click(d.getByRole('checkbox', { name: 'Include readings and photos' }));
    expect(d.queryByText('Mei Lin')).not.toBeInTheDocument();
    expect(d.getByText('Lighthouse')).toBeInTheDocument();
    expect(
      d.getByText('Only the entry and the entries it links to are in the file.'),
    ).toBeInTheDocument();
    await user.click(d.getByRole('button', { name: 'Make the file' }));
    await d.findByRole('heading', { name: 'The file was made' });
    expect(sent(fake)[0]).toEqual({
      include_readings: false,
      related: {
        [LIGHTHOUSE]: { mode: 'placeholder', name: 'Project A' },
        [SAM]: { mode: 'placeholder', name: 'Person C' },
      },
    });
  });

  it('asks for a name, and warns when a client is brought along or is the entry itself', async () => {
    const user = userEvent.setup();
    const fake = setup();
    const d = within(dialog());
    await d.findByText('Mei Lin');
    expect(d.queryByText(/hold a client’s record/)).not.toBeInTheDocument();

    const empty = d.getByRole('textbox', { name: 'Placeholder name for Mei Lin' });
    await user.clear(empty);
    await user.click(d.getByRole('button', { name: 'Make the file' }));
    expect(d.getByText('Give the placeholder a name.')).toBeInTheDocument();
    expect(empty).toHaveAttribute('aria-invalid', 'true');
    expect(empty).toHaveFocus();
    expect(fake.callsTo('POST /api/entities/:id/transfer/export')).toHaveLength(0);

    await user.click(d.getAllByRole('radio', { name: 'Bring along' })[2] as HTMLElement);
    expect(d.getByText(/hold a client’s record/)).toBeInTheDocument();
  });

  it('says so when the entry itself is a client', async () => {
    setup({}, { client: true });
    expect(await within(dialog()).findByText(/hold a client’s record/)).toBeInTheDocument();
  });

  it('shows PLACEHOLDER_NAME_TAKEN at the field the server points at', async () => {
    const user = userEvent.setup();
    setup({
      'POST /api/entities/:id/transfer/export': () => {
        throw new AppError('PLACEHOLDER_NAME_TAKEN', {
          errors: [
            {
              code: 'PLACEHOLDER_NAME_TAKEN',
              detail: 'x',
              pointer: `/body/related/${LIGHTHOUSE}/name`,
            },
          ],
        });
      },
    });
    const d = within(dialog());
    await d.findByText('Mei Lin');
    await user.click(d.getByRole('button', { name: 'Make the file' }));
    const field = d.getByRole('textbox', { name: 'Placeholder name for Lighthouse' });
    await waitFor(() => expect(field).toHaveAttribute('aria-invalid', 'true'));
    expect(field).toHaveAccessibleDescription(/Another entry in this file already has this name/);
    expect(field).toHaveFocus();
    expect(d.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows another refusal as an alert and keeps the choices', async () => {
    const user = userEvent.setup();
    setup({
      'POST /api/entities/:id/transfer/export': () => {
        throw new AppError('REFERENCE_INVALID');
      },
    });
    const d = within(dialog());
    await d.findByText('Mei Lin');
    await user.click(d.getByRole('button', { name: 'Make the file' }));
    expect(await d.findByRole('alert')).toHaveTextContent(/no longer exists/);
    expect(d.getByRole('textbox', { name: 'Placeholder name for Mei Lin' })).toHaveValue(
      'Person B',
    );
  });

  it('says there is nothing to choose when nothing is connected, and offers a retry when the list fails', async () => {
    const user = userEvent.setup();
    let fail = true;
    setup({
      'GET /api/entities/:id/transfer/related': () => {
        if (fail) throw new AppError('INTERNAL');
        return { entities: [], readings: 0, attachments: 0, sessions_excluded: 0 };
      },
    });
    const d = within(dialog());
    expect(await d.findByRole('alert')).toBeInTheDocument();
    fail = false;
    await user.click(d.getByRole('button', { name: 'Try again' }));
    expect(await d.findByText(/nothing else needs a choice/)).toBeInTheDocument();
  });

  it('has no accessibility violations, in English and in Simplified Chinese', async () => {
    setup();
    await within(dialog()).findByText('Mei Lin');
    expect(await axeViolations(dialog())).toEqual([]);
    i18n.locale = 'zh-CN';
    expect(
      await within(screen.getByRole('dialog')).findByRole('button', { name: '生成文件' }),
    ).toBeInTheDocument();
    expect(screen.getByText('占位条目不等于匿名')).toBeInTheDocument();
    expect(await axeViolations(screen.getByRole('dialog'))).toEqual([]);
  });
});
