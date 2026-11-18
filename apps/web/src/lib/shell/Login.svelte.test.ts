import { AppError } from '@seshatlas/core';
import { render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { loggedIn, loggedOut } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import Login from './Login.svelte';

const PASS = 'lantern copper river morning';
const refused = (code: 'AUTH_FAILED' | 'RATE_LIMITED') => {
  throw new AppError(code);
};

/** What the page put on the wire, as the server will read it. */
const sentBody = (fake: ReturnType<typeof installFakeApi>) =>
  JSON.parse(String(fake.fetch.mock.calls.at(-1)?.[1]?.body));

beforeEach(() => session.reset());
afterEach(() => {
  i18n.locale = 'en';
});

describe('Login, one account (nothing new for a one-person diary)', () => {
  it.each([
    ['username_required false', loggedOut(false)],
    ['no username_required', loggedOut()],
  ])(
    '%s: the passphrase alone, no username field, the body is the passphrase only',
    async (_, state) => {
      session.set(state);
      const fake = installFakeApi({ 'POST /api/login': () => loggedIn });
      render(Login);
      expect(screen.queryByLabelText('Username')).not.toBeInTheDocument();
      expect(screen.getByText('Enter your passphrase to open your diary.')).toBeInTheDocument();
      await userEvent.type(screen.getByLabelText('Passphrase'), PASS);
      await userEvent.click(screen.getByRole('button', { name: 'Open diary' }));
      await waitFor(() => expect(session.state).toBe('logged_in'));
      expect(sentBody(fake)).toEqual({ passphrase: PASS });
    },
  );

  it('a wrong passphrase says so, keeps the field usable and focused', async () => {
    session.set(loggedOut(false));
    installFakeApi({ 'POST /api/login': () => refused('AUTH_FAILED') });
    render(Login);
    await userEvent.type(screen.getByLabelText('Passphrase'), 'not it');
    await userEvent.click(screen.getByRole('button', { name: 'Open diary' }));
    expect(await screen.findByText('That passphrase did not work.')).toBeInTheDocument();
    expect(screen.getByLabelText('Passphrase')).toHaveValue('');
    expect(screen.getByLabelText('Passphrase')).toHaveFocus();
  });
});

describe('Login, two or more accounts', () => {
  it('asks for the username first and sends it folded: trimmed and in lower case', async () => {
    session.set(loggedOut(true));
    const fake = installFakeApi({ 'POST /api/login': () => loggedIn });
    render(Login);
    const name = screen.getByLabelText('Username');
    expect(name).toHaveAttribute('autocomplete', 'username');
    await waitFor(() => expect(name).toHaveFocus());
    expect(
      screen.getByText('Enter your username and passphrase to open your diary.'),
    ).toBeInTheDocument();
    await userEvent.type(name, '  Mei.Lin ');
    await userEvent.type(screen.getByLabelText('Passphrase'), PASS);
    await userEvent.click(screen.getByRole('button', { name: 'Open diary' }));
    await waitFor(() => expect(session.state).toBe('logged_in'));
    expect(sentBody(fake)).toEqual({ username: 'mei.lin', passphrase: PASS });
  });

  it('sends nothing without a username, and puts the cursor there', async () => {
    session.set(loggedOut(true));
    const fake = installFakeApi({ 'POST /api/login': () => loggedIn });
    render(Login);
    await userEvent.type(screen.getByLabelText('Passphrase'), PASS);
    await userEvent.click(screen.getByRole('button', { name: 'Open diary' }));
    expect(fake.callsTo('POST /api/login')).toHaveLength(0);
    expect(screen.getByLabelText('Username')).toHaveFocus();
  });

  it('a wrong username and a wrong passphrase look the same: one text, never which part', async () => {
    session.set(loggedOut(true));
    installFakeApi({
      'POST /api/login': ({ body }) =>
        body.username === 'mei' && body.passphrase === PASS ? loggedIn : refused('AUTH_FAILED'),
    });
    render(Login);
    const texts: string[] = [];
    for (const [username, passphrase] of [
      ['nobody', PASS],
      ['mei', 'wrong passphrase here'],
    ]) {
      await userEvent.clear(screen.getByLabelText('Username'));
      await userEvent.type(screen.getByLabelText('Username'), username as string);
      await userEvent.type(screen.getByLabelText('Passphrase'), passphrase as string);
      await userEvent.click(screen.getByRole('button', { name: 'Open diary' }));
      texts.push((await screen.findByText(/did not work/)).textContent ?? '');
      await waitFor(() => expect(screen.getByLabelText('Passphrase')).toHaveValue(''));
    }
    expect(texts).toEqual([
      'That username or passphrase did not work.',
      'That username or passphrase did not work.',
    ]);
    expect(screen.getByLabelText('Username')).toHaveValue('mei');
    expect(screen.getByLabelText('Passphrase')).toHaveFocus();
  });

  it('the throttle message stays', async () => {
    session.set(loggedOut(true));
    installFakeApi({ 'POST /api/login': () => refused('RATE_LIMITED') });
    render(Login);
    await userEvent.type(screen.getByLabelText('Username'), 'mei');
    await userEvent.type(screen.getByLabelText('Passphrase'), PASS);
    await userEvent.click(screen.getByRole('button', { name: 'Open diary' }));
    expect(
      await screen.findByText('Too many attempts. Wait a moment and try again.'),
    ).toBeInTheDocument();
  });
});

describe('Login is accessible', () => {
  it.each([
    ['en', 'Username', loggedOut(true)],
    ['zh-CN', '用户名', loggedOut(true)],
    ['en', 'Passphrase', loggedOut(false)],
    ['zh-CN', '口令', loggedOut(false)],
  ] as const)('axe: %s, field %s', async (locale, label, state) => {
    i18n.locale = locale;
    session.set(state);
    render(Login);
    expect(screen.getByLabelText(label)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
