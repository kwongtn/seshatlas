// Settings > Account (MU.5b): who sees it, the download link, and the deletion dialog.
import { AppError } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { loggedIn, loggedInAs, loggedOut } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { loadArea, setUiLocale } from '../i18n/index.svelte.js';
import { toasts } from '../toast.svelte.js';
import AccountSection from './AccountSection.svelte';

const BEA = '018f0000-0000-7000-8000-000000000002';

const people = (max: number, count = 1) => ({
  items: Array.from({ length: count }, (_, i) => ({
    id: `018f0000-0000-7000-8000-00000000000${i + 1}`,
    username: `u${i}name`,
    display_name: `U${i}`,
    role: 'admin' as const,
    status: 'active' as const,
    created_at: '2026-11-19T09:00:00+08:00',
    last_login_ms: null,
    sessions: 0,
    attachment_bytes: 0,
    quota_bytes: null,
    you: i === 0,
  })),
  max_users: max,
  open_invites: 0,
});

const member = () => {
  const s = loggedInAs('bea', 'member');
  return s.state === 'logged_in' ? { ...s, user: { ...s.user, id: BEA } } : s;
};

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
  session.set(member());
  localStorage.clear();
  await loadArea('account');
});
afterEach(async () => {
  session.reset();
  await setUiLocale('en');
});

const problem = (code: ConstructorParameters<typeof AppError>[0]) => {
  const e = new AppError(code);
  return new Response(JSON.stringify(e.toProblem()), {
    status: e.status,
    headers: { 'content-type': 'application/problem+json' },
  });
};

describe('who sees Settings > Account', () => {
  it('a member always does, and asks nothing about the people', async () => {
    const fake = installFakeApi({ 'GET /api/people': () => people(10) });
    render(AccountSection);
    expect(await screen.findByRole('heading', { name: 'Your account' })).toBeInTheDocument();
    expect(fake.callsTo('GET /api/people')).toHaveLength(0);
  });

  it('an administrator of a one-person diary sees nothing', async () => {
    session.set(loggedIn);
    const fake = installFakeApi({ 'GET /api/people': () => people(1) });
    const { container } = render(AccountSection);
    await waitFor(() => expect(fake.callsTo('GET /api/people')).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(container.querySelector('section')).toBeNull();
  });

  it('an administrator of a shared server sees it, even when the limit is one but two accounts exist', async () => {
    session.set(loggedInAs('ada', 'admin'));
    installFakeApi({ 'GET /api/people': () => people(10) });
    render(AccountSection);
    expect(await screen.findByRole('heading', { name: 'Your account' })).toBeInTheDocument();
  });

  it('shows nothing when the list cannot be read', async () => {
    session.set(loggedInAs('ada', 'admin'));
    installFakeApi({});
    const { container } = render(AccountSection);
    await new Promise((r) => setTimeout(r, 30));
    expect(container.querySelector('section')).toBeNull();
  });
});

describe('Download my data', () => {
  it('is a plain download link to the export, with the size note', async () => {
    installFakeApi({});
    render(AccountSection);
    const link = await screen.findByRole('link', { name: 'Download my data' });
    expect(link).toHaveAttribute('href', '/api/me/export');
    expect(link).toHaveAttribute('download');
    expect(screen.getByText(/512 MiB/)).toBeInTheDocument();
    expect(screen.getByText(/seshatctl/)).toBeInTheDocument();
  });
});

describe('Delete my account', () => {
  const openDialog = async () => {
    await userEvent.click(await screen.findByRole('button', { name: 'Delete my account' }));
    return screen.findByRole('dialog', { name: 'Delete your account?' });
  };

  it('says exactly what is erased and what stays', async () => {
    installFakeApi({});
    render(AccountSection);
    const dlg = await openDialog();
    for (const text of [
      /right now and for good/,
      /readings, people and things, photos, reports/,
      /connected apps and every session on every device/,
      /cannot be restored/,
      /keep a copy until newer backups replace them \(the last 7 are kept by default\)/,
      /may still have copies outside the app/,
      /another account on this server also holds stays there/,
      /last administrator cannot delete their own account/,
    ])
      expect(within(dlg).getByText(text)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('needs the typed username and the passphrase before it can be sent', async () => {
    installFakeApi({});
    render(AccountSection);
    const dlg = await openDialog();
    const go = within(dlg).getByRole('button', { name: 'Delete my account' });
    expect(go).toBeDisabled();
    await userEvent.type(within(dlg).getByLabelText('Your passphrase'), 'right passphrase here');
    expect(go).toBeDisabled();
    await userEvent.type(within(dlg).getByLabelText(/Type your username bea to confirm/), 'bee');
    expect(go).toBeDisabled();
    await userEvent.clear(within(dlg).getByLabelText(/Type your username bea to confirm/));
    await userEvent.type(within(dlg).getByLabelText(/Type your username bea to confirm/), 'bea');
    expect(go).toBeEnabled();
  });

  const fill = async (dlg: HTMLElement, passphrase = 'right passphrase here') => {
    await userEvent.type(within(dlg).getByLabelText(/Type your username bea/), 'bea');
    await userEvent.type(within(dlg).getByLabelText('Your passphrase'), passphrase);
    await userEvent.click(within(dlg).getByRole('button', { name: 'Delete my account' }));
  };

  it('shows the last-administrator answer calmly and deletes nothing in the browser', async () => {
    const fake = installFakeApi({ 'DELETE /api/me': () => problem('LAST_ADMIN') });
    localStorage.setItem(`seshatlas:u:${BEA}:draft:new`, '{"q":"unsent"}');
    render(AccountSection);
    const dlg = await openDialog();
    await fill(dlg);
    expect(
      await within(dlg).findByText(/There must always be one active administrator/),
    ).toBeInTheDocument();
    expect(fake.callsTo('DELETE /api/me')[0]?.input).toMatchObject({
      body: { passphrase: 'right passphrase here', confirm: 'bea' },
    });
    expect(session.state).toBe('logged_in');
    expect(localStorage.getItem(`seshatlas:u:${BEA}:draft:new`)).not.toBeNull();
  });

  it('says a wrong passphrase on its own field and empties it', async () => {
    installFakeApi({ 'DELETE /api/me': () => problem('AUTH_FAILED') });
    render(AccountSection);
    const dlg = await openDialog();
    await fill(dlg, 'wrong passphrase here');
    expect(await within(dlg).findByText('That is not the current passphrase.')).toBeInTheDocument();
    expect(within(dlg).getByLabelText('Your passphrase')).toHaveValue('');
  });

  it('logs out, forgets this device and shows the login after a successful delete', async () => {
    const fake = installFakeApi({
      'DELETE /api/me': () => ({ id: BEA }),
      'GET /api/session': () => loggedOut(true) as never,
    });
    localStorage.setItem(`seshatlas:u:${BEA}:draft:new`, '{"q":"unsent"}');
    localStorage.setItem(`seshatlas:u:${BEA}:offline:warmed`, '1');
    render(AccountSection);
    const dlg = await openDialog();
    await fill(dlg);
    await waitFor(() => expect(session.state).toBe('logged_out'));
    expect(fake.callsTo('DELETE /api/me')).toHaveLength(1);
    expect(localStorage.getItem(`seshatlas:u:${BEA}:draft:new`)).toBeNull();
    expect(localStorage.getItem(`seshatlas:u:${BEA}:offline:warmed`)).toBeNull();
    expect(toasts.items.map((x) => x.message)).toContain(
      'Your account was deleted from this server.',
    );
  });

  describe('where the diary is stored (M11.5)', () => {
    /** The signed-in member as the server reports them: `storage` is absent on an older server. */
    const stored = (storage?: 'sqlite' | 'postgres') => {
      const s = member();
      return s.state === 'logged_in' ? { ...s, ...(storage ? { storage } : {}) } : s;
    };

    it('on PostgreSQL says what the delete removes and what it does not reach, before the fields are asked for', async () => {
      session.set(stored('postgres'));
      installFakeApi({});
      render(AccountSection);
      const dlg = await openDialog();
      expect(
        within(dlg).getByRole('heading', { name: 'This diary is stored in PostgreSQL' }),
      ).toBeInTheDocument();
      expect(
        within(dlg).getByText(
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
        expect(within(dlg).getByText(kept)).toBeInTheDocument();
      // what the dialog said before is still said
      expect(
        within(dlg).getByText(/keep a copy until newer backups replace them/),
      ).toBeInTheDocument();
      const note = within(dlg).getByRole('region', { name: 'This diary is stored in PostgreSQL' });
      expect(
        note.compareDocumentPosition(within(dlg).getByLabelText(/Type your username/)) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(await axeViolations()).toEqual([]);
    });

    it.each([
      ['an older server that says nothing', undefined],
      ['a server on SQLite', 'sqlite' as const],
    ])('on %s the dialog is as it was: no word about PostgreSQL', async (_name, storage) => {
      session.set(stored(storage));
      installFakeApi({});
      render(AccountSection);
      const dlg = await openDialog();
      expect(within(dlg).getByText(/may still have copies outside the app/)).toBeInTheDocument();
      expect(within(dlg).queryByText(/PostgreSQL|write-ahead/)).not.toBeInTheDocument();
      expect(
        within(dlg).queryByRole('region', { name: 'This diary is stored in PostgreSQL' }),
      ).not.toBeInTheDocument();
    });
  });
});

describe('in Chinese', () => {
  it('is clean for axe, section and dialog', async () => {
    await setUiLocale('zh-CN');
    installFakeApi({});
    render(AccountSection);
    expect(await screen.findByRole('heading', { name: '你的账户' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: '删除我的账户' }));
    const dlg = await screen.findByRole('dialog', { name: '删除你的账户？' });
    expect(within(dlg).getByText(/默认保留最近 7 份/)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('the PostgreSQL note of the deletion reads in Chinese too', async () => {
    await setUiLocale('zh-CN');
    const s = member();
    session.set(s.state === 'logged_in' ? { ...s, storage: 'postgres' } : s);
    installFakeApi({});
    render(AccountSection);
    await userEvent.click(await screen.findByRole('button', { name: '删除我的账户' }));
    const dlg = await screen.findByRole('dialog', { name: '删除你的账户？' });
    expect(
      within(dlg).getByRole('heading', { name: '这份日记存放在 PostgreSQL 中' }),
    ).toBeInTheDocument();
    expect(within(dlg).getByText(/预写日志（WAL）/)).toBeInTheDocument();
    expect(within(dlg).getByText(/查询规划器统计信息/)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
