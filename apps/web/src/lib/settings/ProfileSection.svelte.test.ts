import { render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { isAdmin, session, usernameOf } from '../api/client.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import ProfileSection from './ProfileSection.svelte';

beforeEach(async () => {
  installFakeApi({ 'GET /api/settings': () => fx.settings() });
  await settings.load(true);
});
afterEach(() => {
  settings.reset();
  session.reset();
  i18n.locale = 'en';
});

const NOTE = 'You sign in with this username. Ask the person who runs this server to change it.';

describe('Profile: the login name (MU.1b)', () => {
  it('shows the username read only, with one honest line, when the session has one', async () => {
    session.set(fx.loggedInAs('mei.lin'));
    render(ProfileSection);
    const field = screen.getByRole('textbox', { name: 'Username' });
    expect(field).toHaveValue('mei.lin');
    expect(field).toHaveAttribute('readonly');
    expect(field).toHaveAccessibleDescription(NOTE);
    expect(await axeViolations()).toEqual([]);
  });

  it('shows nothing new when the session has no username (a one-person diary)', () => {
    session.set(fx.loggedIn);
    render(ProfileSection);
    expect(screen.queryByText('Username')).not.toBeInTheDocument();
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Your name' })).toBeInTheDocument();
  });

  it('in zh-CN, with no English left over', async () => {
    i18n.locale = 'zh-CN';
    session.set(fx.loggedInAs('mei.lin'));
    render(ProfileSection);
    expect(screen.getByRole('textbox', { name: '用户名' })).toHaveValue('mei.lin');
    expect(
      screen.getByText('你用这个用户名登录。如需更改，请联系运行这台服务器的人。'),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('the session user: role and username', () => {
  it('reads both from the session', () => {
    session.set(fx.loggedInAs('mei.lin', 'member'));
    expect(session.user).toMatchObject({ username: 'mei.lin', role: 'member' });
    expect([isAdmin(), usernameOf()]).toEqual([false, 'mei.lin']);
    session.set(fx.loggedInAs('root', 'admin'));
    expect([isAdmin(), usernameOf()]).toEqual([true, 'root']);
  });

  it('a session without a role counts as an administrator (the UI only hides what the server refuses); a logged-out one is nobody', () => {
    session.set(fx.loggedIn);
    expect([isAdmin(), usernameOf()]).toEqual([true, undefined]);
    session.set(fx.loggedOut());
    expect([isAdmin(), usernameOf()]).toEqual([false, undefined]);
  });
});
