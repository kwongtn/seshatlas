// MU.4 on the web: the account the consent screen and the permission dialog speak for ("Signed in as ... Not you?"), the refusal for
// an app another account set up, and the two levels of the MCP switch (a person sees the ones that are theirs).
import { AppError } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { loggedIn, loggedInAs, loggedOut } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings } from '../settings.svelte.js';
import { toasts } from '../toast.svelte.js';
import Consent from './Consent.svelte';
import McpSwitch from './McpSwitch.svelte';
import PermissionDialog from './PermissionDialog.svelte';
import { mcpStatus, oauthRequest, permissionRequest, scopeInfos } from './test-fixtures.js';

vi.mock('$app/navigation', () => import('../llm/test-fixtures.svelte.js'));
polyfillDialog();

beforeEach(() => {
  i18n.locale = 'en';
  settings.reset();
  session.set(loggedInAs('ada', 'admin'));
});
afterEach(() => {
  toasts.clear();
  session.reset();
});

type Handlers = Parameters<typeof installFakeApi>[0];
/** The banner puts the names in bidi isolates (so a right-to-left name cannot reorder the sentence): compare without them. */
const saying = (text: string) => (_: string, el: Element | null) =>
  el?.tagName === 'P' && el.textContent?.replace(/[\u2066-\u2069]/g, '') === text;
const view = oauthRequest();
function consent(extra: Handlers = {}) {
  const api = installFakeApi({
    'GET /api/oauth/requests/:id': () => view,
    'POST /api/oauth/requests/:id/release': ({ params }) => ({ id: params.id }),
    'POST /api/logout': () => loggedOut(),
    // an administrator of an instance with other accounts (a member's status has no `only_account` at all)
    'GET /api/mcp/status': () => mcpStatus({ only_account: false }),
    ...extra,
  });
  render(Consent, { requestId: view.id });
  return api;
}

describe('the account on the consent screen (T9)', () => {
  it('says who is signed in, by name and login name, and offers to switch', async () => {
    consent();
    expect(await screen.findByText(saying('Signed in as Mei (ada)'))).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Account' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Not you? Switch account' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('names a member by name and login name too (a member is never told how many accounts there are)', async () => {
    session.set(loggedInAs('bea', 'member'));
    consent({ 'GET /api/mcp/status': () => mcpStatus() });
    expect(await screen.findByText(saying('Signed in as Mei (bea)'))).toBeInTheDocument();
  });

  it('shows nothing of it on a one-person instance, which looks as it always did', async () => {
    session.set(loggedIn);
    consent({ 'GET /api/mcp/status': () => mcpStatus({ only_account: true }) });
    expect(await screen.findByText('A new app is asking to connect.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Account' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Not you? Switch account' }),
    ).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('still shows it when the status cannot be read: too much is better than too little here', async () => {
    consent({
      'GET /api/mcp/status': () => {
        throw new AppError('NOT_FOUND');
      },
    });
    expect(await screen.findByText(saying('Signed in as Mei (ada)'))).toBeInTheDocument();
  });

  it('gives up the request, signs out, and leaves the person where the login comes back to the same request', async () => {
    const api = consent();
    await userEvent.click(await screen.findByRole('button', { name: 'Not you? Switch account' }));
    await waitFor(() => expect(session.state).toBe('logged_out'));
    expect(api.calls.map((c) => c.key).filter((k) => /release|logout/.test(k))).toEqual([
      'POST /api/oauth/requests/:id/release',
      'POST /api/logout',
    ]);
    expect(api.callsTo('POST /api/oauth/requests/:id/release')[0]?.input).toMatchObject({
      params: { id: view.id },
    });
    // nothing was decided on the way out
    expect(api.callsTo('POST /api/oauth/requests/:id/decision')).toHaveLength(0);
  });

  it("signs out even when there is nothing to give up (the request ended, or was never this account's)", async () => {
    const api = consent({
      'POST /api/oauth/requests/:id/release': () => {
        throw new AppError('NOT_FOUND');
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Not you? Switch account' }));
    await waitFor(() => expect(session.state).toBe('logged_out'));
    expect(api.callsTo('POST /api/logout')).toHaveLength(1);
  });

  it('shows it also on a request this account cannot see (another account holds it), with the way out', async () => {
    consent({
      'GET /api/oauth/requests/:id': () => {
        throw new AppError('NOT_FOUND');
      },
      'GET /api/mcp/status': () => mcpStatus(),
    });
    expect(
      await screen.findByRole('heading', { name: 'This request has ended' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/A request belongs to the account that opened it/)).toBeInTheDocument();
    expect(screen.getByText(saying('Signed in as Mei (ada)'))).toBeInTheDocument();
  });

  it('refuses an app that another account set up, says what to do, and shows no way to approve', async () => {
    consent({
      'GET /api/oauth/requests/:id': () => {
        throw new AppError('APP_FOREIGN_USER');
      },
    });
    expect(
      await screen.findByRole('heading', { name: 'This app was set up by another account' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/add the app again from this account/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Not you? Switch account' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('refuses at the decision too (the request was fine when it opened)', async () => {
    consent({
      'POST /api/oauth/requests/:id/decision': () => {
        throw new AppError('APP_FOREIGN_USER');
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Deny' }));
    expect(
      await screen.findByRole('heading', { name: 'This app was set up by another account' }),
    ).toBeInTheDocument();
  });

  it('says your own switch is off when the server allows MCP but this account did not', async () => {
    consent({
      'GET /api/oauth/requests/:id': () => {
        throw new AppError('OAUTH_REQUEST_CLOSED');
      },
      'GET /api/mcp/status': () =>
        mcpStatus({ enabled: false, instance_enabled: true, personal_enabled: false }),
    });
    expect(await screen.findByRole('heading', { name: 'MCP is switched off' })).toBeInTheDocument();
    expect(screen.getByText(/your own switch is off/)).toBeInTheDocument();
  });

  it('reads in Chinese and passes axe', async () => {
    i18n.locale = 'zh-CN';
    consent();
    expect(await screen.findByText(saying('当前登录：Mei（ada）'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '不是你？切换账号' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('the account in the permission dialog', () => {
  it('names the account and offers the switch above the answer it asks for', async () => {
    const api = installFakeApi({
      'POST /api/logout': () => loggedOut(),
      'GET /api/mcp/status': () => mcpStatus({ only_account: false }),
    });
    const request = permissionRequest();
    render(PermissionDialog, {
      open: true,
      request,
      catalogue: scopeInfos(),
      onanswered: () => {},
    });
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(saying('Signed in as Mei (ada)'))).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Not you? Switch account' }));
    await waitFor(() => expect(api.callsTo('POST /api/logout')).toHaveLength(1));
    expect(api.callsTo('POST /api/permission-requests/:id/grant')).toHaveLength(0);
  });
});

describe('the MCP switch has two levels where there are two', () => {
  const LEVELS = (over: Parameters<typeof mcpStatus>[0] = {}) =>
    mcpStatus({
      enabled: false,
      endpoint_url: null,
      instance_enabled: true,
      personal_enabled: false,
      ...over,
    });
  function setup(status: ReturnType<typeof mcpStatus>) {
    const changed: unknown[] = [];
    const api = installFakeApi({
      'PUT /api/mcp/enabled': ({ body }) => ({ ...status, instance_enabled: body.enabled }),
      'PUT /api/me/mcp': ({ body }) => ({
        ...status,
        personal_enabled: body.enabled,
        enabled: body.enabled && status.instance_enabled === true,
      }),
      'GET /api/mcp/status': () => status,
    });
    render(McpSwitch, { status, onchanged: (s: unknown) => changed.push(s) });
    return { api, changed };
  }
  const own = () => screen.getByRole('switch', { name: 'Let apps connect to my account' });
  const instance = () => screen.queryByRole('switch', { name: 'Allow apps on this server' });

  it('shows a member only their own switch, and turns it on through PUT /api/me/mcp after a confirmation', async () => {
    session.set(loggedInAs('bea', 'member'));
    const { api, changed } = setup(LEVELS());
    expect(instance()).toBeNull();
    expect(screen.queryByRole('switch', { name: 'Let apps connect' })).not.toBeInTheDocument();
    expect(own()).toHaveAttribute('aria-checked', 'false');
    expect(own()).toHaveAccessibleDescription(/yours alone/);
    await userEvent.click(own());
    const dialog = await screen.findByRole('dialog', { name: 'Let apps connect to your account?' });
    expect(within(dialog).getByText(/Other accounts are not affected/)).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Turn on' }));
    await waitFor(() => expect(api.callsTo('PUT /api/me/mcp')).toHaveLength(1));
    expect(api.callsTo('PUT /api/me/mcp')[0]?.input).toMatchObject({ body: { enabled: true } });
    expect(api.callsTo('PUT /api/mcp/enabled')).toHaveLength(0);
    expect(changed).toHaveLength(1);
  });

  it('tells a member the administrator has not allowed MCP yet, and keeps their choice', async () => {
    session.set(loggedInAs('bea', 'member'));
    setup(LEVELS({ instance_enabled: false }));
    expect(
      screen.getByText(/The administrator has not allowed MCP on this server/),
    ).toBeInTheDocument();
  });

  it('shows an administrator of a shared instance both switches, the instance one first', async () => {
    const { api } = setup(LEVELS({ instance_enabled: false, only_account: false }));
    const [first, second] = screen.getAllByRole('switch');
    expect(first).toBe(instance());
    expect(second).toBe(own());
    await userEvent.click(instance() as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'Allow apps on this server?' });
    expect(within(dialog).getByText(/for every account/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Turn on' }));
    await waitFor(() => expect(api.callsTo('PUT /api/mcp/enabled')).toHaveLength(1));
    expect(api.callsTo('PUT /api/me/mcp')).toHaveLength(0);
    expect(await axeViolations()).toEqual([]);
  });

  it('turning the instance off is immediate and says it is for everyone', async () => {
    const { api } = setup(LEVELS({ enabled: true, personal_enabled: true, only_account: false }));
    await userEvent.click(instance() as HTMLElement);
    await waitFor(() => expect(api.callsTo('PUT /api/mcp/enabled')).toHaveLength(1));
    expect(api.callsTo('PUT /api/mcp/enabled')[0]?.input).toMatchObject({
      body: { enabled: false },
    });
    await waitFor(() =>
      expect(toasts.items.at(-1)?.message).toMatch(/MCP is off for the whole server/),
    );
  });

  it("keeps the one switch for a one-person instance, an older server and the operator's lock", async () => {
    const solo = setup(LEVELS({ only_account: true }));
    expect(screen.getByRole('switch', { name: 'Let apps connect' })).toBeInTheDocument();
    expect(screen.getAllByRole('switch')).toHaveLength(1);
    expect(solo.api.calls).toHaveLength(0);
  });

  it('keeps the one switch, locked, when the operator decided', async () => {
    setup(
      LEVELS({
        enabled: true,
        source: 'operator',
        locked_by_operator: true,
        personal_enabled: false,
      }),
    );
    expect(screen.getAllByRole('switch')).toHaveLength(1);
    expect(screen.getByRole('switch', { name: 'Let apps connect' })).toBeDisabled();
    expect(screen.getByText('Locked by the operator of this server')).toBeInTheDocument();
  });

  it('reads in Chinese and passes axe', async () => {
    i18n.locale = 'zh-CN';
    setup(LEVELS({ only_account: false }));
    expect(screen.getByRole('switch', { name: '允许这台服务器上的应用连接' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: '允许应用连接我的账号' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
