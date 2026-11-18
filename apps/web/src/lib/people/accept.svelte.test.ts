// The screens a link opens (MU.2): an invitation and a reset link, plus the notice a member sees after a reset.
import { render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { loggedOut } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { i18n, loadArea, setUiLocale } from '../i18n/index.svelte.js';
import InviteAccept from './InviteAccept.svelte';
import ResetAccept from './ResetAccept.svelte';
import ResetNotice from './ResetNotice.svelte';

const PASS = 'river lantern morning copper';
const problem = (status: number, code: string) =>
  new Response(JSON.stringify({ type: 'about:blank', title: 'x', status, code }), {
    status,
    headers: { 'content-type': 'application/problem+json' },
  });
const member = {
  state: 'logged_in' as const,
  csrf_token: 'csrf-test-token-0123456789',
  user: {
    id: '018f0000-0000-7000-8000-000000000002',
    name: 'Bea',
    ui_locale: 'en' as const,
    username: 'bea',
    role: 'member' as const,
  },
};

beforeEach(async () => {
  session.set(loggedOut());
  await loadArea('people');
});
afterEach(async () => {
  await setUiLocale('en');
  vi.unstubAllGlobals();
});

describe('InviteAccept', () => {
  async function fill(username = 'bea') {
    await userEvent.type(screen.getByLabelText('Username'), username);
    await userEvent.type(screen.getByLabelText('Your name'), 'Bea');
    await userEvent.type(screen.getByLabelText('Passphrase'), PASS);
    await userEvent.type(screen.getByLabelText('Type it again'), PASS);
  }

  it('creates the account with the rules of setup and loads the app as that member', async () => {
    const ondone = vi.fn();
    const fake = installFakeApi({ 'POST /api/invites/accept': () => member });
    render(InviteAccept, { token: 'tok-1', ondone });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'You are invited to Seshatlas' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/can technically read the files/)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);

    await userEvent.type(screen.getByLabelText('Passphrase'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(screen.getByLabelText('Passphrase')).toHaveAccessibleDescription(
      /Use at least 12 characters \(5 so far\)/,
    );
    expect(fake.callsTo('POST /api/invites/accept')).toHaveLength(0);
    await userEvent.clear(screen.getByLabelText('Passphrase'));

    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));
    await waitFor(() => expect(ondone).toHaveBeenCalled());
    expect(fake.callsTo('POST /api/invites/accept').at(-1)?.input).toMatchObject({
      body: {
        token: 'tok-1',
        username: 'bea',
        display_name: 'Bea',
        passphrase: PASS,
        ui_locale: 'en',
      },
    });
    expect(session.user?.username).toBe('bea');
  });

  it('says only "This link is not valid" when the server says INVITE_INVALID', async () => {
    const ondone = vi.fn();
    installFakeApi({ 'POST /api/invites/accept': () => problem(404, 'INVITE_INVALID') });
    render(InviteAccept, { token: 'dead', ondone });
    await screen.findByLabelText('Username');
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'This link is not valid' }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Username')).not.toBeInTheDocument();
    expect(screen.queryByText(/expired|used|withdrawn/i)).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(ondone).toHaveBeenCalled();
  });

  it('keeps the form and names the problem when the username is taken', async () => {
    installFakeApi({ 'POST /api/invites/accept': () => problem(409, 'USERNAME_TAKEN') });
    render(InviteAccept, { token: 'tok-2', ondone: vi.fn() });
    await screen.findByLabelText('Username');
    await fill('ada');
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(
      await screen.findByText(/Another account already uses this username/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toHaveValue('ada');
  });

  it('is clean for axe in Chinese too, and warns a browser that is signed in as someone else', async () => {
    session.set(member);
    render(InviteAccept, { token: 'tok-3', ondone: vi.fn() });
    expect(
      await screen.findByText(/This browser is signed in as someone else/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: '简体中文' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: '你受邀加入 Seshatlas' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/已登录了另一个账号/)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('ResetAccept', () => {
  it('sets the new passphrase and signs in', async () => {
    const ondone = vi.fn();
    const fake = installFakeApi({
      'POST /api/reset/accept': () => ({
        ...member,
        reset_notice: { at: '2026-11-19T10:00:00+08:00' },
      }),
    });
    render(ResetAccept, { token: 'rst-1', ondone });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Set a new passphrase' }),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    await userEvent.type(screen.getByLabelText('Passphrase'), PASS);
    await userEvent.type(screen.getByLabelText('Type it again'), `${PASS}x`);
    await userEvent.click(screen.getByRole('button', { name: 'Save the passphrase' }));
    expect(screen.getByText('The two passphrases differ.')).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Type it again'));
    await userEvent.type(screen.getByLabelText('Type it again'), PASS);
    await userEvent.click(screen.getByRole('button', { name: 'Save the passphrase' }));
    await waitFor(() => expect(ondone).toHaveBeenCalled());
    expect(fake.callsTo('POST /api/reset/accept').at(-1)?.input).toMatchObject({
      body: { token: 'rst-1', passphrase: PASS },
    });
  });

  it('answers any bad link with the same calm page, in Chinese as in English', async () => {
    installFakeApi({ 'POST /api/reset/accept': () => problem(404, 'INVITE_INVALID') });
    await setUiLocale('zh-CN');
    render(ResetAccept, { token: 'dead', ondone: vi.fn() });
    await screen.findByRole('heading', { level: 1, name: '设置新口令' });
    await userEvent.type(screen.getByLabelText('口令'), PASS);
    await userEvent.type(screen.getByLabelText('再输入一次'), PASS);
    await userEvent.click(screen.getByRole('button', { name: '保存口令' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: '这个链接无效' }),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('ResetNotice', () => {
  it('shows after a reset until it is dismissed, then asks the server and goes away', async () => {
    session.set({ ...member, reset_notice: { at: '2026-11-19T10:00:00+08:00' } });
    const fake = installFakeApi({
      'POST /api/reset/dismiss': () => ({ dismissed: true as const }),
      'GET /api/session': () => member,
    });
    render(ResetNotice);
    expect(
      await screen.findByRole('heading', { name: 'An administrator reset your passphrase' }),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    i18n.locale = 'zh-CN';
    expect(
      await screen.findByRole('heading', { name: '管理员重置了你的口令' }),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: '关闭通知' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: '管理员重置了你的口令' }),
      ).not.toBeInTheDocument(),
    );
    expect(fake.callsTo('POST /api/reset/dismiss')).toHaveLength(1);
  });

  it('shows nothing without a notice', async () => {
    session.set(member);
    const { container } = render(ResetNotice);
    await waitFor(() => expect(container.querySelector('aside')).toBeNull());
  });
});
