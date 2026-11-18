// The session block of the reading form (M9): a picker that offers clients only, an honest empty state with a way to add one,
// the fields, and what a refusal looks like. Both locales; axe at the width the form is used at.
import { AppError, type EntitySummary } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { eid, entitySummary } from '../entities/test-fixtures.js';
import { i18n, loadArea } from '../i18n/index.svelte.js';
import { entityNames } from '../mentions/names.svelte.js';
import { emptySession } from './draft.js';
import SessionFields from './SessionFields.svelte';

vi.mock('$app/paths', () => ({
  resolve: (route: string, params: Record<string, string> = {}) =>
    route.replace(/\[(\w+)\]/g, (_, k: string) => params[k] ?? ''),
}));

const client = (n: number, name: string, over: Partial<EntitySummary> = {}) =>
  entitySummary({ id: eid(n), name, aliases: [], is_client: true, ...over });
const MEI = client(1, 'Mei Lin');
const OMAR = client(2, 'Omar Haddad', { aliases: ['Om'] });

function setup(
  opts: {
    clients?: EntitySummary[] | 'fail';
    clientId?: string | null;
    errors?: Record<string, string>;
    anonymous?: string | null;
  } = {},
) {
  const onclient = vi.fn();
  const api = installFakeApi({
    'GET /api/entities': ({ query }) => {
      if (opts.clients === 'fail') throw new AppError('INTERNAL');
      const q = (query as { q?: string }).q?.toLowerCase();
      const all = opts.clients ?? [MEI, OMAR];
      return {
        items: q ? all.filter((c) => c.name.toLowerCase().includes(q)) : all,
        next_cursor: null,
      };
    },
    'GET /api/entity-names': () => [
      { id: MEI.id, type: 'person' as const, name: MEI.name, aliases: [], deleted: false },
    ],
  });
  const session = emptySession();
  const view = render(SessionFields, {
    session,
    clientId: opts.clientId ?? null,
    anonymous: opts.anonymous ?? null,
    onclient,
    errors: new Map(Object.entries(opts.errors ?? {})),
  });
  return { api, onclient, session, ...view };
}

// A label reads "Fee optional": the word is a separate span, so match the start.
const field = (name: string) => screen.getByLabelText(new RegExp(`^${name}`));

beforeAll(() => loadArea('professionalSession'));
beforeEach(() => entityNames.clear());
afterEach(() => {
  i18n.locale = 'en';
});

describe('SessionFields: the client', () => {
  it('asks for clients only, offers no Myself or Anonymous, and hands back the one chosen', async () => {
    const user = userEvent.setup();
    const { api, onclient } = setup();
    await user.click(screen.getByRole('combobox', { name: 'Find a client' }));
    await user.click(await screen.findByRole('option', { name: /Mei Lin/ }));
    expect(onclient).toHaveBeenCalledWith(MEI.id);

    const calls = api.callsTo('GET /api/entities');
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(c.input).toMatchObject({ query: { is_client: true } });
    // An empty search sends no `q` at all (its schema refuses an empty one).
    expect(calls[0]?.input).toHaveProperty('query.is_client', true);
    expect(calls[0]?.input).not.toHaveProperty('query.q');
    expect(api.callsTo('GET /api/entity-suggestions')).toHaveLength(0);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByText('Myself')).toBeNull();
    expect(screen.queryByText('Anonymous')).toBeNull();
  });

  it('searches clients by what is typed', async () => {
    const user = userEvent.setup();
    const { api } = setup();
    await user.type(screen.getByRole('combobox', { name: 'Find a client' }), 'omar');
    expect(await screen.findByRole('option', { name: /Omar Haddad/ })).toBeVisible();
    await waitFor(() =>
      expect(api.callsTo('GET /api/entities').at(-1)?.input).toMatchObject({
        query: { is_client: true, q: 'omar' },
      }),
    );
    expect(screen.queryByRole('option', { name: /Mei Lin/ })).toBeNull();
  });

  it('says there is no client yet, and links to adding one, only after an empty answer', async () => {
    setup({ clients: [] });
    expect(await screen.findByText(/You have not added a client yet/)).toBeVisible();
    const add = screen.getByRole('link', { name: 'Add a client' });
    expect(add).toHaveAttribute('href', '/entities/new?client=1');
    expect(screen.getByText(/kept on this device/)).toBeVisible();
    expect(screen.queryByRole('combobox', { name: 'Find a client' })).toBeNull();
  });

  it('does not claim there is no client when the list could not be read', async () => {
    const { api } = setup({ clients: 'fail' });
    await waitFor(() => expect(api.callsTo('GET /api/entities').length).toBeGreaterThan(0));
    expect(screen.queryByText(/You have not added a client yet/)).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Find a client' })).toBeVisible();
  });

  it('shows the chosen client, and Change brings the picker back with focus', async () => {
    const user = userEvent.setup();
    setup({ clientId: MEI.id });
    const group = screen.getByRole('group', { name: 'Client' });
    expect(await within(group).findByText('Mei Lin')).toBeVisible();
    expect(within(group).queryByRole('combobox')).toBeNull();
    const change = within(group).getByRole('button', { name: 'Change client' });
    expect(change).toHaveAttribute('aria-expanded', 'false');
    await user.click(change);
    expect(within(group).getByRole('combobox', { name: 'Find a client' })).toHaveFocus();
  });

  it('a refusal reopens the picker and puts the message on its field', async () => {
    setup({ clientId: MEI.id, errors: { querent: 'This person is not marked as a client.' } });
    const box = await screen.findByRole('combobox', { name: 'Find a client' });
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveAccessibleDescription(/not marked as a client/);
  });

  it('says so when the client was purged and left an anonymous querent', () => {
    setup({ anonymous: 'anonymous' });
    expect(screen.getByText('For anonymous')).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Find a client' })).toBeVisible();
  });
});

describe('SessionFields: the fields', () => {
  it('has a label on every field, the four modes, and notes that it is the person’s own words', async () => {
    setup({ clientId: MEI.id });
    for (const name of [
      'Length in minutes',
      'How it was held',
      'Fee',
      'Currency',
      'Booking reference or link',
      'Summary for the client',
    ])
      expect(field(name)).toBeVisible();
    const mode = field('How it was held');
    expect(
      within(mode)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['In person', 'Online', 'By email', 'Recorded']);
    expect(screen.getByText(/Seshatlas never writes or changes it/)).toBeVisible();
    expect(screen.getByRole('group', { name: 'Session details' })).toBeVisible();
  });

  it('writes what is typed into the session', async () => {
    const user = userEvent.setup();
    const { session } = setup({ clientId: MEI.id });
    await user.type(field('Length in minutes'), '45');
    await user.type(field('Fee'), '80.50');
    await user.type(field('Currency'), 'eur');
    await user.selectOptions(field('How it was held'), 'Online');
    await user.type(field('Summary for the client'), 'Be patient.');
    expect(session).toMatchObject({
      duration_min: '45',
      fee: '80.50',
      currency: 'eur',
      mode: 'online',
      client_visible_summary: 'Be patient.',
    });
  });

  it('shows each finding on its field', async () => {
    setup({
      clientId: MEI.id,
      errors: {
        'session/fee': 'Enter an amount of 0 or more with at most two decimals, or leave it empty.',
        'session/duration_min': 'Enter whole minutes from 1 to 1440, or leave it empty.',
      },
    });
    expect(field('Fee')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Fee')).toHaveAccessibleDescription(/at most two decimals/);
    expect(field('Length in minutes')).toHaveAttribute('aria-invalid', 'true');
  });

  it('has no axe violations in English or Chinese, with a client and without', async () => {
    const first = setup({ clientId: MEI.id });
    await screen.findByText('Mei Lin');
    expect(await axeViolations()).toEqual([]);
    first.unmount();
    i18n.locale = 'zh-CN';
    setup({ clients: [] });
    expect(await screen.findByText(/你还没有添加客户/)).toBeVisible();
    expect(screen.getByRole('link', { name: '添加客户' })).toBeVisible();
    expect(screen.getByRole('group', { name: '咨询详情' })).toBeVisible();
    expect(await axeViolations()).toEqual([]);
  });
});
