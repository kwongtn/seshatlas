// The client fields of the person form (M9, slice W1a): shown for a client while Professional is on, only the changed
// keys sent, a locked contact never sent, "This is a client" off clearing the details after a confirm, and the server's
// answers at their fields. With Professional off the form has no new field, and a client gets one quiet line.
import { AppError, type ClientView } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { type Handlers, installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { i18n, loadArea } from '../i18n/index.svelte.js';
import { goto, polyfillDialog, setPage } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import EntityForm from './EntityForm.svelte';
import { eid, entityView } from './test-fixtures.js';

vi.mock('$app/state', () => import('../llm/test-fixtures.svelte.js'));
vi.mock('$app/navigation', () => import('../llm/test-fixtures.svelte.js'));
polyfillDialog();

const PRO = { enabled: true, practitioner_name: null, disclaimers: [] };
const client = (over: Partial<ClientView> = {}): ClientView => ({
  contact: 'mei@example.org',
  contact_locked: false,
  preferred_language: 'zh-CN',
  intake_notes: 'Came about a move.',
  referral_source: 'A friend',
  purge_after_months: 24,
  ...over,
});
const clientEntity = (c: ClientView | null = client()) =>
  entityView({ is_client: true, client: c, birth: null, birth_lunar: null });

function api(opts: { professional?: boolean; patch?: Handlers['PATCH /api/entities/:id'] } = {}) {
  return installFakeApi({
    'GET /api/settings': () => settings(opts.professional === false ? {} : { professional: PRO }),
    'PATCH /api/entities/:id': opts.patch ?? (() => clientEntity()),
    'POST /api/entities': ({ body }) =>
      entityView({ ...body, id: eid(9), pseudonym: 'Person A', birth: null, birth_lunar: null }),
  });
}

beforeAll(() => loadArea('professional'));
beforeEach(() => {
  settingsStore.reset();
  setPage('/entities/new');
  goto.mockClear();
});
afterEach(() => {
  i18n.locale = 'en';
});

const box = (name: RegExp) => screen.getByRole('textbox', { name });
const patchBody = (fake: ReturnType<typeof api>) =>
  (fake.callsTo('PATCH /api/entities/:id')[0]?.input as { body: unknown } | undefined)?.body;

describe('EntityForm: client fields', () => {
  it('shows the fields for a client while Professional is on, filled from what is stored', async () => {
    api();
    render(EntityForm, { entity: clientEntity() });
    const card = await screen.findByRole('region', { name: 'Client details' });
    expect(within(card).getByRole('textbox', { name: /^Contact/ })).toHaveValue('mei@example.org');
    expect(within(card).getByRole('textbox', { name: /^Preferred language/ })).toHaveValue('zh-CN');
    expect(within(card).getByRole('textbox', { name: /^Intake notes/ })).toHaveValue(
      'Came about a move.',
    );
    expect(within(card).getByRole('textbox', { name: /^Referral source/ })).toHaveValue('A friend');
    const months = within(card).getByRole('spinbutton', { name: /^Review after \(months\)/ });
    expect(months).toHaveValue(24);
    // What the list does is said in words, and it never deletes.
    expect(months).toHaveAccessibleDescription(
      /only shows who is due; nothing is ever deleted for you/,
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('shows no new field to a person who is not a client, or while Professional is off', async () => {
    const user = userEvent.setup();
    const fake = api();
    const { unmount } = render(EntityForm, { entity: entityView() });
    await waitFor(() => expect(fake.callsTo('GET /api/settings')).toHaveLength(1));
    expect(screen.queryByRole('region', { name: 'Client details' })).not.toBeInTheDocument();
    // Turning the flag on while Professional is on shows them.
    await user.click(screen.getByRole('switch', { name: 'This is a client' }));
    expect(await screen.findByRole('region', { name: 'Client details' })).toBeInTheDocument();
    unmount();

    settingsStore.reset();
    api({ professional: false });
    render(EntityForm, { entity: clientEntity() });
    const link = await screen.findByRole('link', { name: 'Open Settings > Professional' });
    expect(link).toHaveAttribute('href', '/settings#professional');
    expect(screen.queryByRole('region', { name: 'Client details' })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /^Intake notes/ })).not.toBeInTheDocument();
  });

  it('a new client (from the clients list) starts with the flag on and sends only what was filled in', async () => {
    const user = userEvent.setup();
    setPage('/entities/new?client=1');
    const fake = api();
    render(EntityForm);
    expect(screen.getByRole('switch', { name: 'This is a client' })).toBeChecked();
    await screen.findByRole('region', { name: 'Client details' });
    await user.type(box(/^Name/), 'Mei Lin');
    await user.type(box(/^Referral source/), 'A friend');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fake.callsTo('POST /api/entities')).toHaveLength(1));
    expect(fake.callsTo('POST /api/entities')[0]?.input).toMatchObject({
      body: { name: 'Mei Lin', is_client: true, client: { referral_source: 'A friend' } },
    });
    expect(fake.callsTo('POST /api/entities')[0]?.input).not.toHaveProperty('body.client.contact');
  });

  it('sends only the client keys that changed, and an emptied box as null', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm, { entity: clientEntity() });
    await screen.findByRole('region', { name: 'Client details' });
    await user.clear(screen.getByRole('spinbutton', { name: /^Review after/ }));
    await user.clear(box(/^Referral source/));
    await user.type(box(/^Intake notes/), ' Then a call.');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(1));
    expect(patchBody(fake)).toEqual({
      client: {
        intake_notes: 'Came about a move. Then a call.',
        referral_source: null,
        purge_after_months: null,
      },
    });
    await waitFor(() => expect(goto).toHaveBeenCalledWith(`/entities/${eid(1)}`));
  });

  it('sends no client key when only the name changed, and none while Professional is off', async () => {
    const user = userEvent.setup();
    const fake = api();
    const first = render(EntityForm, { entity: clientEntity() });
    await screen.findByRole('region', { name: 'Client details' });
    await user.type(box(/^Name/), ' Jr');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(1));
    expect(patchBody(fake)).toEqual({ name: 'Alex Tan Jr' });
    first.unmount();

    // Professional off: the details are neither shown nor touched.
    settingsStore.reset();
    const off = api({ professional: false });
    render(EntityForm, { entity: clientEntity() });
    await screen.findByRole('link', { name: 'Open Settings > Professional' });
    await user.type(box(/^Name/), ' Sr');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(off.callsTo('PATCH /api/entities/:id')).toHaveLength(1));
    expect(patchBody(off)).toEqual({ name: 'Alex Tan Sr' });
  });

  it('shows a locked contact as locked and never sends it', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm, { entity: clientEntity(client({ contact: null, contact_locked: true })) });
    const card = await screen.findByRole('region', { name: 'Client details' });
    expect(
      within(card).getByText('Locked: this server has no usable SESHATLAS_FIELD_KEY'),
    ).toBeVisible();
    expect(within(card).getByText(/docs\/DEPLOY\.md/)).toBeVisible();
    expect(within(card).queryByRole('textbox', { name: /^Contact/ })).not.toBeInTheDocument();
    await user.type(box(/^Referral source/), ' of mine');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(1));
    expect(patchBody(fake)).toEqual({ client: { referral_source: 'A friend of mine' } });
  });

  it('puts FIELD_KEY_REQUIRED at the contact field, and says nothing was saved', async () => {
    const user = userEvent.setup();
    api({
      patch: () => {
        throw new AppError('FIELD_KEY_REQUIRED');
      },
    });
    render(EntityForm, { entity: clientEntity(client({ contact: null })) });
    await screen.findByRole('region', { name: 'Client details' });
    await user.type(box(/^Contact/), '+60 12 345 6789');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const field = await screen.findByRole('textbox', { name: /^Contact/ });
    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription(
      /To save a contact, the server needs SESHATLAS_FIELD_KEY.*Nothing was saved\. Empty this box to save the rest\./,
    );
    expect(goto).not.toHaveBeenCalled();
  });

  it('checks the client fields before sending anything', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm, { entity: clientEntity() });
    await screen.findByRole('region', { name: 'Client details' });
    const lang = box(/^Preferred language/);
    await user.clear(lang);
    await user.type(lang, 'English');
    await user.clear(screen.getByRole('spinbutton', { name: /^Review after/ }));
    await user.type(screen.getByRole('spinbutton', { name: /^Review after/ }), '300');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Use a language tag such as en or zh-CN.')).toBeVisible();
    expect(screen.getByText(/Enter a whole number of months from 1 to 240/)).toBeVisible();
    expect(lang).toHaveFocus();
    expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(0);
  });
});

describe('EntityForm: "This is a client" off', () => {
  it('asks first, says what is removed, and sends client: null with the flag in one PATCH', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm, { entity: clientEntity(client({ preferred_language: null })) });
    await screen.findByRole('region', { name: 'Client details' });
    await user.click(screen.getByRole('switch', { name: 'This is a client' }));
    expect(screen.queryByRole('region', { name: 'Client details' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove the client details?' });
    expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(0);
    expect(dialog).toHaveTextContent('Alex Tan will no longer be a client.');
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['The contact', 'The intake notes', 'The referral source', 'The retention policy']);
    expect(dialog).toHaveTextContent('This cannot be undone.');
    // The safe choice is where focus starts.
    expect(within(dialog).getByRole('button', { name: 'Go back' })).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Remove the details and save' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(1));
    expect(patchBody(fake)).toEqual({ is_client: false, client: null });
  });

  it('going back sends nothing and returns focus to the switch', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm, { entity: clientEntity() });
    await screen.findByRole('region', { name: 'Client details' });
    const flag = screen.getByRole('switch', { name: 'This is a client' });
    await user.click(flag);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await user.click(await screen.findByRole('button', { name: 'Go back' }));
    await waitFor(() => expect(flag).toHaveFocus());
    expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(0);
  });

  it('counts a locked contact as kept, and works with Professional off', async () => {
    const user = userEvent.setup();
    const fake = api({ professional: false });
    render(EntityForm, {
      entity: clientEntity(
        client({
          contact: null,
          contact_locked: true,
          preferred_language: null,
          intake_notes: null,
          referral_source: null,
          purge_after_months: null,
        }),
      ),
    });
    await screen.findByRole('link', { name: 'Open Settings > Professional' });
    await user.click(screen.getByRole('switch', { name: 'This is a client' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove the client details?' });
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['The contact']);
    await user.click(within(dialog).getByRole('button', { name: 'Remove the details and save' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(1));
    expect(patchBody(fake)).toEqual({ is_client: false, client: null });
  });

  it('clears an empty client record without asking, because the server still refuses the flag off', async () => {
    const user = userEvent.setup();
    const fake = api();
    const empty = client({
      contact: null,
      preferred_language: null,
      intake_notes: null,
      referral_source: null,
      purge_after_months: null,
    });
    render(EntityForm, { entity: clientEntity(empty) });
    await screen.findByRole('region', { name: 'Client details' });
    await user.click(screen.getByRole('switch', { name: 'This is a client' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(patchBody(fake)).toEqual({ is_client: false, client: null });
  });

  it('sends no client key when a person who never had details stops being a client', async () => {
    const user = userEvent.setup();
    const fake = api();
    render(EntityForm, { entity: clientEntity(null) });
    await screen.findByRole('region', { name: 'Client details' });
    await user.click(screen.getByRole('switch', { name: 'This is a client' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/entities/:id')).toHaveLength(1));
    expect(patchBody(fake)).toEqual({ is_client: false });
  });
});

describe('EntityForm: client fields in Chinese', () => {
  it('renders in zh-CN with no axe violations', async () => {
    i18n.locale = 'zh-CN';
    installFakeApi({
      'GET /api/settings': () => settings({ ui_locale: 'zh-CN', professional: PRO }),
    });
    render(EntityForm, { entity: clientEntity(client({ contact: null, contact_locked: true })) });
    const card = await screen.findByRole('region', { name: '客户资料' });
    expect(
      within(card).getByText('已锁定：这台服务器没有可用的 SESHATLAS_FIELD_KEY'),
    ).toBeVisible();
    expect(within(card).getByRole('textbox', { name: /^初访记录/ })).toBeVisible();
    expect(await axeViolations()).toEqual([]);
  });
});
