// Settings > People (MU.2): the list, the invitation dialog, and each action with its confirmation.
import type { InviteView, PeopleList, Person } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { loggedInAs } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { loadArea, setUiLocale } from '../i18n/index.svelte.js';
import PeopleScreen from './PeopleScreen.svelte';

const ADA = '018f0000-0000-7000-8000-000000000001';
const BEA = '018f0000-0000-7000-8000-000000000002';
const CAL = '018f0000-0000-7000-8000-000000000003';
const person = (over: Partial<Person>): Person => ({
  id: ADA,
  username: 'ada',
  display_name: 'Ada',
  role: 'admin',
  status: 'active',
  created_at: '2026-11-19T09:00:00+08:00',
  last_login_ms: Date.parse('2026-11-19T01:00:00Z'),
  sessions: 1,
  attachment_bytes: 0,
  quota_bytes: null,
  you: false,
  ...over,
});
const OPEN: InviteView = {
  id: '018f0000-0000-7000-8000-0000000000a1',
  role: 'member',
  created_at: '2026-11-19T09:00:00+08:00',
  expires_at: '2026-11-22T09:00:00+08:00',
  status: 'open',
};
let people: Person[];
let invites: InviteView[];
let max = 5;
const list = (): PeopleList => ({ items: people, max_users: max, open_invites: invites.length });
const problem = (status: number, code: string) =>
  new Response(JSON.stringify({ type: 'about:blank', title: 'x', status, code }), {
    status,
    headers: { 'content-type': 'application/problem+json' },
  });

beforeAll(() => {
  // jsdom has no modal dialogs.
  const proto = HTMLDialogElement.prototype;
  if (!proto.showModal) {
    proto.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    proto.close = function (this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return;
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  }
});

beforeEach(async () => {
  session.set(loggedInAs('ada', 'admin'));
  people = [
    person({ you: true }),
    person({
      id: BEA,
      username: 'bea',
      display_name: 'Bea',
      role: 'member',
      attachment_bytes: 2_500_000,
      quota_bytes: 10_000_000,
      sessions: 2,
    }),
    person({
      id: CAL,
      username: 'cal',
      display_name: 'Cal',
      role: 'member',
      status: 'disabled',
      last_login_ms: null,
      sessions: 0,
    }),
  ];
  invites = [OPEN];
  max = 5;
  await loadArea('people');
});
afterEach(async () => {
  await setUiLocale('en');
  vi.unstubAllGlobals();
});

const base = () => ({
  'GET /api/people': list,
  'GET /api/people/invites': () => ({ items: invites }),
});

describe('PeopleScreen', () => {
  it('lists metadata, says the honest sentence and has no actions on your own row', async () => {
    installFakeApi(base());
    render(PeopleScreen);
    expect(await screen.findByRole('heading', { name: 'Bea' })).toBeInTheDocument();
    expect(screen.getAllByText(/can technically read the files/).length).toBeGreaterThan(0);
    const bea = screen.getByRole('heading', { name: 'Bea' }).closest('li') as HTMLElement;
    expect(within(bea).getByText('bea')).toBeInTheDocument();
    expect(within(bea).getByText('2 devices')).toBeInTheDocument();
    expect(within(bea).getByText(/2\.4\s?MB/)).toBeInTheDocument();
    const cal = screen.getByRole('heading', { name: 'Cal' }).closest('li') as HTMLElement;
    expect(within(cal).getByText('Never')).toBeInTheDocument();
    expect(within(cal).getByText('Disabled')).toBeInTheDocument();
    const ada = screen.getByRole('heading', { name: 'Ada' }).closest('li') as HTMLElement;
    expect(within(ada).queryByRole('button')).not.toBeInTheDocument();
    // Remove only for a disabled account, Disable only for an active one.
    expect(within(cal).getByRole('button', { name: /Remove: Cal/ })).toBeInTheDocument();
    expect(within(bea).queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument();
    expect(within(cal).queryByRole('button', { name: /Disable/ })).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('is clean for axe in Chinese', async () => {
    installFakeApi(base());
    await setUiLocale('zh-CN');
    render(PeopleScreen);
    expect(await screen.findByRole('heading', { name: 'Bea' })).toBeInTheDocument();
    expect(screen.getAllByText(/在技术上可以读取文件/).length).toBeGreaterThan(0);
    expect(await axeViolations()).toEqual([]);
  });

  it('disables an account only after saying what happens', async () => {
    const fake = installFakeApi({
      ...base(),
      'PATCH /api/people/:id': ({ params, body }) => {
        const p = people.find((x) => x.id === params.id) as Person;
        Object.assign(p, { status: body.status, sessions: 0 });
        return p;
      },
    });
    render(PeopleScreen);
    await userEvent.click(await screen.findByRole('button', { name: /Disable: Bea/ }));
    const dlg = await screen.findByRole('dialog', { name: 'Disable Bea?' });
    expect(within(dlg).getByText(/signed out on every device right now/)).toBeInTheDocument();
    expect(within(dlg).getByText(/stay exactly as they are/)).toBeInTheDocument();
    expect(fake.callsTo('PATCH /api/people/:id')).toHaveLength(0);
    await userEvent.click(within(dlg).getByRole('button', { name: 'Disable the account' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/people/:id')).toHaveLength(1));
    expect(fake.callsTo('PATCH /api/people/:id')[0]?.input).toMatchObject({
      params: { id: BEA },
      body: { status: 'disabled' },
    });
    await waitFor(() => expect(screen.getAllByText('Disabled').length).toBe(2));
  });

  it('asks for the passphrase before a role change, and shows a wrong one on the field', async () => {
    const fake = installFakeApi({
      ...base(),
      'PATCH /api/people/:id': ({ params, body }) => {
        if (body.passphrase !== 'right passphrase here') return problem(401, 'AUTH_FAILED');
        const p = people.find((x) => x.id === params.id) as Person;
        p.role = body.role ?? p.role;
        return p;
      },
    });
    render(PeopleScreen);
    await userEvent.click(await screen.findByRole('button', { name: /Change role: Bea/ }));
    const dlg = await screen.findByRole('dialog', { name: 'Change the role of Bea?' });
    expect(within(dlg).getByText(/becomes an administrator/)).toBeInTheDocument();
    const confirm = within(dlg).getByRole('button', { name: 'Change the role' });
    expect(confirm).toBeDisabled();
    await userEvent.type(within(dlg).getByLabelText('Your passphrase'), 'wrong wrong wrong');
    await userEvent.click(confirm);
    expect(await within(dlg).findByText('That is not the current passphrase.')).toBeInTheDocument();
    await userEvent.type(within(dlg).getByLabelText('Your passphrase'), 'right passphrase here');
    await userEvent.click(within(dlg).getByRole('button', { name: 'Change the role' }));
    await waitFor(() => expect(fake.callsTo('PATCH /api/people/:id')).toHaveLength(2));
    expect(fake.callsTo('PATCH /api/people/:id')[1]?.input).toMatchObject({
      body: { role: 'admin', passphrase: 'right passphrase here' },
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('issues a reset link, states the takeover limit first, and shows the link once', async () => {
    const fake = installFakeApi({
      ...base(),
      'POST /api/people/:id/reset-link': () => ({
        token: 'RESETTOKEN',
        link: 'http://localhost/#reset=RESETTOKEN',
        expires_at: '2026-11-20T09:00:00+08:00',
      }),
    });
    render(PeopleScreen);
    await userEvent.click(await screen.findByRole('button', { name: /Reset link: Bea/ }));
    const dlg = await screen.findByRole('dialog', { name: 'Make a reset link for Bea?' });
    expect(
      within(dlg).getByText(
        /Whoever opens it can set a new passphrase for this account, and that includes you/,
      ),
    ).toBeInTheDocument();
    expect(within(dlg).getByText(/can technically read the files/)).toBeInTheDocument();
    // a reset link is a way into the account, so it asks for the administrator's passphrase (MU.6b)
    expect(within(dlg).getByRole('button', { name: 'Create the link' })).toBeDisabled();
    await userEvent.type(within(dlg).getByLabelText('Your passphrase'), 'right passphrase here');
    await userEvent.click(within(dlg).getByRole('button', { name: 'Create the link' }));
    const linked = await screen.findByRole('dialog', { name: 'Reset link for Bea' });
    expect(within(linked).getByLabelText('Reset link')).toHaveValue(
      'http://localhost/#reset=RESETTOKEN',
    );
    expect(within(linked).getByText(/shown only now/)).toBeInTheDocument();
    expect(fake.callsTo('POST /api/people/:id/reset-link')).toHaveLength(1);
    expect(fake.callsTo('POST /api/people/:id/reset-link')[0]?.input).toMatchObject({
      body: { passphrase: 'right passphrase here' },
    });
    expect(await axeViolations()).toEqual([]);
    await userEvent.click(within(linked).getByRole('button', { name: 'Done' }));
    await userEvent.click(await screen.findByRole('button', { name: /Reset link: Bea/ }));
    // Opened again, the dialog asks again: the old link is gone from the screen.
    expect(
      screen.queryByDisplayValue('http://localhost/#reset=RESETTOKEN'),
    ).not.toBeInTheDocument();
  });

  it('removes a disabled account only with the passphrase and the typed username', async () => {
    const fake = installFakeApi({
      ...base(),
      'DELETE /api/people/:id': () => problem(501, 'NOT_IMPLEMENTED'),
    });
    render(PeopleScreen);
    await userEvent.click(await screen.findByRole('button', { name: /Remove: Cal/ }));
    const dlg = await screen.findByRole('dialog', { name: 'Remove Cal for good?' });
    expect(within(dlg).getByText(/cannot be undone/)).toBeInTheDocument();
    const confirm = within(dlg).getByRole('button', { name: 'Remove for good' });
    expect(confirm).toBeDisabled();
    await userEvent.type(within(dlg).getByLabelText(/Type the username cal to confirm/), 'cal');
    expect(confirm).toBeDisabled();
    await userEvent.type(within(dlg).getByLabelText('Your passphrase'), 'right passphrase here');
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);
    expect(await within(dlg).findByText('This is not available yet.')).toBeInTheDocument();
    expect(fake.callsTo('DELETE /api/people/:id')[0]?.input).toMatchObject({
      params: { id: CAL },
      body: { passphrase: 'right passphrase here', confirm: 'cal' },
    });
  });

  it('invites: an administrator invitation needs the passphrase; the link is shown once with Copy', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    const fake = installFakeApi({
      ...base(),
      'POST /api/people/invites': ({ body }) => ({
        ...OPEN,
        role: body.role,
        token: 'INVITETOKEN',
        link: 'http://localhost/#invite=INVITETOKEN',
      }),
    });
    render(PeopleScreen);
    await userEvent.click(await screen.findByRole('button', { name: 'Invite someone' }));
    const dlg = await screen.findByRole('dialog', { name: 'Invite someone' });
    expect(within(dlg).getByText(/can technically read the files/)).toBeInTheDocument();
    await userEvent.click(within(dlg).getByRole('radio', { name: 'Administrator' }));
    const create = within(dlg).getByRole('button', { name: 'Create the link' });
    expect(create).toBeDisabled();
    await userEvent.type(within(dlg).getByLabelText('Your passphrase'), 'right passphrase here');
    await userEvent.click(create);
    expect(await within(dlg).findByLabelText('Invitation link')).toHaveValue(
      'http://localhost/#invite=INVITETOKEN',
    );
    expect(fake.callsTo('POST /api/people/invites')[0]?.input).toMatchObject({
      body: { role: 'admin', passphrase: 'right passphrase here' },
    });
    await userEvent.click(within(dlg).getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith('http://localhost/#invite=INVITETOKEN');
    expect(await within(dlg).findAllByText('Copied')).not.toHaveLength(0);
    await userEvent.click(within(dlg).getByRole('button', { name: 'Done' }));
    await userEvent.click(screen.getByRole('button', { name: 'Invite someone' }));
    expect(
      screen.queryByDisplayValue('http://localhost/#invite=INVITETOKEN'),
    ).not.toBeInTheDocument();
  });

  it('cannot invite when accounts and open invitations fill the limit; withdrawing one makes room', async () => {
    max = 3; // Ada and Bea are active, one invitation is open
    const fake = installFakeApi({
      ...base(),
      'DELETE /api/people/invites/:id': ({ params }) => {
        invites = [];
        return { id: params.id };
      },
    });
    render(PeopleScreen);
    const invite = await screen.findByRole('button', { name: 'Invite someone' });
    expect(invite).toBeDisabled();
    expect(screen.getByText(/There is no room for another person/)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: /Withdraw the invitation for a Member/ }),
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Invite someone' })).toBeEnabled(),
    );
    expect(fake.callsTo('DELETE /api/people/invites/:id')[0]?.input).toMatchObject({
      params: { id: OPEN.id },
    });
    expect(screen.getByText('No invitation is open.')).toBeInTheDocument();
  });

  it('cannot invite while ten invitations are open', async () => {
    invites = Array.from({ length: 10 }, (_, n) => ({
      ...OPEN,
      id: `018f0000-0000-7000-8000-0000000001${String(n).padStart(2, '0')}`,
    }));
    installFakeApi(base());
    render(PeopleScreen);
    expect(await screen.findByRole('button', { name: 'Invite someone' })).toBeDisabled();
    expect(
      screen.getByText('Ten invitations are already open. Withdraw one first.'),
    ).toBeInTheDocument();
  });
});
