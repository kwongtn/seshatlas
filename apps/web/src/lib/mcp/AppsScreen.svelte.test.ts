import type { ConnectedApp, GrantableScope, LocalTokenResult } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { i18n } from '../i18n/index.svelte.js';
import { polyfillDialog, stubClipboard } from '../llm/test-fixtures.svelte.js';
import { settings } from '../settings.svelte.js';
import { toasts } from '../toast.svelte.js';
import AppsScreen from './AppsScreen.svelte';
import { appNames } from './apps.svelte.js';
import { auditEvent, connectedApp, mcpStatus } from './test-fixtures.js';

vi.mock('$app/navigation', () => import('../llm/test-fixtures.svelte.js'));
polyfillDialog();

beforeEach(() => {
  i18n.locale = 'en';
  settings.reset();
  appNames.clear();
});
afterEach(() => toasts.clear());

type Handlers = Parameters<typeof installFakeApi>[0];
function setup(
  apps: ConnectedApp[] = [connectedApp()],
  extra: Handlers = {},
  status = mcpStatus(),
) {
  let rows = [...apps];
  const api = installFakeApi({
    'GET /api/mcp/status': () => status,
    'GET /api/connected-apps': () => rows,
    'GET /api/audit-events': () => ({ items: [auditEvent(1), auditEvent(2)], next_cursor: null }),
    'PATCH /api/connected-apps/:id': ({ params, body }) => {
      const next = Object.assign(
        {},
        rows.find((r) => r.id === params.id) as ConnectedApp,
        body as Partial<ConnectedApp>,
      );
      rows = rows.map((r) => (r.id === params.id ? next : r));
      return next;
    },
    'POST /api/connected-apps/:id/revoke': ({ params }) => {
      const next = {
        ...(rows.find((r) => r.id === params.id) as ConnectedApp),
        status: 'revoked' as const,
        revoked_at: '2026-10-31T19:00:00+08:00',
      };
      rows = rows.map((r) => (r.id === params.id ? next : r));
      return next;
    },
    'DELETE /api/connected-apps/:id': ({ params }) => {
      rows = rows.filter((r) => r.id !== params.id);
      return { id: params.id };
    },
    ...extra,
  });
  render(AppsScreen);
  return api;
}

const local = (over: Partial<ConnectedApp> = {}) =>
  connectedApp({
    id: 'mcp_local',
    kind: 'local',
    name: 'Claude Desktop',
    redirect_uris: [],
    redirect_hosts: [],
    token_expires_at: '2027-01-29T12:00:00+08:00',
    ...over,
  });

describe('connected apps', () => {
  it('lists an app with what it may do, how people appear, last use and calls', async () => {
    setup([
      connectedApp({
        pending_interpretations: 3,
        can_see_clients: true,
        redaction_profile: 'strip',
        rate_limit_per_min: 30,
      }),
    ]);
    const card = await screen.findByRole('article', { name: 'Claude' });
    expect(within(card).getByText('Active')).toBeInTheDocument();
    expect(within(card).getByText('App')).toBeInTheDocument();
    expect(within(card).getByText(/Your readings/)).toBeInTheDocument();
    expect(within(card).getByText('People removed')).toBeInTheDocument();
    expect(within(card).getByText('Can see them')).toBeInTheDocument();
    expect(within(card).getByText('30 a minute')).toBeInTheDocument();
    expect(within(card).getByText('claude.ai')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: '3 interpretations waiting' })).toHaveAttribute(
      'href',
      '/pending?client=mcp_claude',
    );
    expect(await within(card).findByText('2 calls')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Activity of Claude' })).toHaveAttribute(
      'href',
      '/settings/audit?actor=mcp%3Amcp_claude',
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('says where each app registered from, as a rough network, or that it is unknown (decision 19)', async () => {
    setup([
      connectedApp(),
      connectedApp({ id: 'mcp_old', name: 'Old app', registered_from: null }),
      connectedApp({ id: 'mcp_home', name: 'Home app', registered_from: '127.0.0.0/24' }),
      local(),
    ]);
    const claude = await screen.findByRole('article', { name: 'Claude' });
    expect(within(claude).getByText('Registered from')).toBeInTheDocument();
    expect(within(claude).getByText('Network 203.0.113.0/24')).toBeInTheDocument();
    const old = screen.getByRole('article', { name: 'Old app' });
    expect(within(old).getByText('Unknown (not recorded)')).toBeInTheDocument();
    const home = screen.getByRole('article', { name: 'Home app' });
    expect(within(home).getByText('This computer (127.0.0.0/24)')).toBeInTheDocument();
    // a token you made here has no network to report
    const token = screen.getByRole('article', { name: 'Claude Desktop' });
    expect(within(token).queryByText('Registered from')).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('shows a hostile app name as text', async () => {
    setup([connectedApp({ name: '<img src=x onerror=alert(1)>' })]);
    const card = await screen.findByRole('article');
    expect(card.querySelector('img')).toBeNull();
    expect(within(card).getByRole('heading').textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('says hosted connectors cannot reach a server without an https address, and that local tokens work', async () => {
    setup();
    expect(
      await screen.findByText('Hosted connectors cannot reach this server yet'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/need a public https address, set with SESHATLAS_PUBLIC_URL/),
    ).toBeInTheDocument();
    expect(screen.getByText(/create a local token below/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Address for connectors' })).toHaveValue(
      'http://127.0.0.1:8731/mcp',
    );
  });

  it('shows the hosted state when sign-in is on, and the off state when MCP is off', async () => {
    setup(
      [],
      {},
      mcpStatus({
        oauth_enabled: true,
        oauth_disabled_reason: null,
        oauth_issuer: 'https://j.example',
        endpoint_url: 'https://j.example/mcp',
        pending_clients: 2,
      }),
    );
    expect(
      await screen.findByText(
        /Hosted connectors \(claude\.ai, ChatGPT, the Gemini app\) can sign in/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/2 apps are waiting for your approval/)).toBeInTheDocument();
    expect(screen.getByText('No app is connected')).toBeInTheDocument();
  });

  it('says so when MCP is switched off', async () => {
    setup(
      [],
      {},
      mcpStatus({ enabled: false, endpoint_url: null, oauth_disabled_reason: 'mcp_disabled' }),
    );
    expect(
      await screen.findByText(/MCP is switched off, so no app can connect/),
    ).toBeInTheDocument();
    expect(screen.getByText(/nothing can use them until you switch it on/)).toBeInTheDocument();
    // not the operator's doing, so nothing about an environment variable
    expect(screen.queryByText(/SESHATLAS_MCP_ENABLED/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('textbox', { name: 'Address for connectors' }),
    ).not.toBeInTheDocument();
  });

  it('marks an app that is waiting for approval and a revoked one', async () => {
    setup([
      connectedApp({
        id: 'mcp_wait',
        name: 'Newcomer',
        status: 'pending',
        approved_at: null,
        scopes: [],
        pending_expires_at: '2026-11-01T10:00:00+08:00',
      }),
      connectedApp({
        id: 'mcp_old',
        name: 'Old',
        status: 'revoked',
        revoked_at: '2026-10-30T10:00:00+08:00',
      }),
    ]);
    const wait = await screen.findByRole('article', { name: 'Newcomer' });
    expect(within(wait).getByText('Waiting for approval')).toBeInTheDocument();
    expect(within(wait).getByText(/It cannot read anything yet/)).toBeInTheDocument();
    expect(within(wait).queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
    const old = screen.getByRole('article', { name: 'Old' });
    expect(within(old).getByText('Revoked')).toBeInTheDocument();
    expect(within(old).queryByRole('button', { name: /^Revoke/ })).not.toBeInTheDocument();
    expect(within(old).getByRole('button', { name: 'Delete Old' })).toBeInTheDocument();
  });

  it('edits permissions, profile, visibility and rate limit, and sends only what changed', async () => {
    const api = setup();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Claude' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Claude' });
    await userEvent.click(
      within(dialog).getByRole('checkbox', { name: 'Private details of people' }),
    );
    await userEvent.click(within(dialog).getByRole('radio', { name: 'No redaction' }));
    expect(within(dialog).getByText(/will leave this server for this app/)).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('switch', { name: 'Let this app see your clients' }),
    );
    const rate = within(dialog).getByRole('spinbutton', { name: 'Calls a minute' });
    await userEvent.clear(rate);
    await userEvent.type(rate, '15');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.callsTo('PATCH /api/connected-apps/:id')).toHaveLength(1));
    expect(api.callsTo('PATCH /api/connected-apps/:id')[0]?.input).toMatchObject({
      params: { id: 'mcp_claude' },
      body: {
        scopes: [
          'packs:read',
          'readings:read',
          'entities:read',
          'context:read',
          'stats:read',
          'interpretations:write',
        ],
        redaction_profile: 'none',
        can_see_clients: true,
        rate_limit_per_min: 15,
      },
    });
    const card = await screen.findByRole('article', { name: 'Claude' });
    expect(await within(card).findByText('15 a minute')).toBeInTheDocument();
  });

  it('warns when permissions are added, and refuses a bad rate or no permission', async () => {
    setup([connectedApp({ scopes: ['readings:read'] })]);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Claude' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('checkbox', { name: 'Private details of people' }),
    );
    expect(
      within(dialog).getByText(/Permissions you add work from the app’s next call/),
    ).toBeInTheDocument();
    const rate = within(dialog).getByRole('spinbutton');
    await userEvent.clear(rate);
    await userEvent.type(rate, '9000');
    expect(within(dialog).getByText('Use a whole number from 1 to 6,000.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('revokes only after saying that access stops at once', async () => {
    const api = setup();
    await userEvent.click(await screen.findByRole('button', { name: 'Revoke Claude' }));
    const dialog = await screen.findByRole('dialog', { name: 'Revoke Claude?' });
    expect(within(dialog).getByText(/Its access stops at once/)).toBeInTheDocument();
    expect(api.callsTo('POST /api/connected-apps/:id/revoke')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revoke it' }));
    await waitFor(() => expect(api.callsTo('POST /api/connected-apps/:id/revoke')).toHaveLength(1));
    const card = await screen.findByRole('article', { name: 'Claude' });
    expect(await within(card).findByText('Revoked')).toBeInTheDocument();
    expect(toasts.items.at(-1)?.message).toBe('Claude was revoked. Its tokens no longer work.');
  });

  it('deletes after saying what stays', async () => {
    const api = setup([connectedApp(), local()]);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Claude Desktop' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete Claude Desktop?' });
    expect(
      within(dialog).getByText(/The audit log and the record of what it received stay/),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete it' }));
    await waitFor(() =>
      expect(screen.queryByRole('article', { name: 'Claude Desktop' })).not.toBeInTheDocument(),
    );
    expect(api.callsTo('DELETE /api/connected-apps/:id')).toHaveLength(1);
    expect(screen.getByRole('article', { name: 'Claude' })).toBeInTheDocument();
  });
});

// The button waits for the server to say MCP is on (it is disabled while it is off or not known yet).
async function openTokenDialog() {
  const button = (
    await screen.findAllByRole('button', { name: 'Create a local token' })
  )[0] as HTMLElement;
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
}

describe('local token', () => {
  const made = (over: Partial<ConnectedApp> = {}): LocalTokenResult => ({
    app: local(over),
    token: 'slp_secret-token-value',
  });

  it('creates a token with careful defaults and shows it once with ready-to-paste snippets', async () => {
    const copied = stubClipboard();
    const api = setup([connectedApp()], { 'POST /api/connected-apps/local-tokens': () => made() });
    await openTokenDialog();
    const form = await screen.findByRole('dialog', { name: 'Create a local token' });
    expect(within(form).getByRole('textbox', { name: 'Name' })).toHaveValue('Local stdio');
    expect(within(form).getByRole('radio', { name: 'Pseudonyms' })).toBeChecked();
    expect(
      within(form).getByRole('switch', { name: 'Let this app see your clients' }),
    ).toHaveAttribute('aria-checked', 'false');
    await userEvent.clear(within(form).getByRole('textbox', { name: 'Name' }));
    await userEvent.type(within(form).getByRole('textbox', { name: 'Name' }), 'Claude Desktop');
    await userEvent.click(within(form).getByRole('button', { name: 'Create token' }));

    const reveal = await screen.findByRole('dialog', { name: 'Your token' });
    expect(api.callsTo('POST /api/connected-apps/local-tokens')[0]?.input).toMatchObject({
      body: {
        name: 'Claude Desktop',
        redaction_profile: 'pseudonymize',
        can_see_clients: false,
        expires_in_days: 90,
      },
    });
    expect(
      within(reveal).getByText(/shown only this once and kept only as a hash/),
    ).toBeInTheDocument();
    expect(within(reveal).getByRole('textbox', { name: 'Token' })).toHaveValue(
      'slp_secret-token-value',
    );
    const desktop = within(reveal).getByRole('textbox', {
      name: 'Claude Desktop',
    }) as HTMLTextAreaElement;
    expect(JSON.parse(desktop.value).mcpServers.seshatlas.env).toEqual({
      SESHATLAS_URL: 'http://127.0.0.1:8731',
      SESHATLAS_TOKEN: 'slp_secret-token-value',
    });
    expect(
      (within(reveal).getByRole('textbox', { name: 'Claude Code' }) as HTMLTextAreaElement).value,
    ).toContain('claude mcp add --transport stdio');
    expect(await axeViolations()).toEqual([]);

    await userEvent.click(within(reveal).getByRole('button', { name: 'Copy token' }));
    expect(copied).toHaveBeenCalledWith('slp_secret-token-value');

    // The token lives only in the open dialog: closing it removes it from the page.
    await userEvent.click(within(reveal).getByRole('button', { name: 'I have copied it' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Your token' })).not.toBeInTheDocument(),
    );
    expect(document.body.textContent).not.toContain('slp_secret-token-value');
    const values = [...document.querySelectorAll<HTMLInputElement>('input, textarea')]
      .map((e) => e.value)
      .join(' ');
    expect(values).not.toContain('slp_secret-token-value');
    expect(toasts.items.map((t) => t.message)).not.toContain(
      expect.stringContaining('was not copied'),
    );
    // and the list now has the new token
    expect(await screen.findByRole('article', { name: 'Claude Desktop' })).toBeInTheDocument();
  });

  it('ticks only the server’s default permissions and keeps the rest one click away, with their risk', async () => {
    // Not the real default: the dialog has to read the starting set from the server, not know it.
    const defaults: GrantableScope[] = ['stats:read', 'packs:read'];
    const api = setup(
      [],
      { 'POST /api/connected-apps/local-tokens': () => made() },
      mcpStatus({ default_scopes: defaults }),
    );
    await openTokenDialog();
    const form = await screen.findByRole('dialog', { name: 'Create a local token' });
    expect(
      within(form).getByText(
        /A new token starts with only Statistics . Decks, spreads and card meanings\./,
      ),
    ).toBeInTheDocument();
    const ticked = within(form)
      .getAllByRole('checkbox', { hidden: true })
      .filter((b) => (b as HTMLInputElement).checked)
      .map((b) => b.getAttribute('id'));
    expect(ticked).toHaveLength(defaults.length);
    expect(within(form).getByRole('checkbox', { name: 'Statistics' })).toBeChecked();
    expect(
      within(form).getByRole('checkbox', { name: 'Decks, spreads and card meanings' }),
    ).toBeChecked();

    // everything else is there, folded away, unticked, each with its risk
    await userEvent.click(within(form).getByText('More permissions (not ticked)'));
    const sensitive = within(form).getByRole('checkbox', { name: 'Private details of people' });
    expect(sensitive).not.toBeChecked();
    expect(sensitive).toHaveAccessibleDescription(/High risk/);
    expect(
      within(form).getByRole('checkbox', { name: 'Your readings' }),
    ).toHaveAccessibleDescription(/Medium risk/);
    expect(
      within(form).getByRole('checkbox', { name: 'Calendar and sky facts' }),
    ).not.toBeChecked();
    expect(await axeViolations()).toEqual([]);

    await userEvent.click(within(form).getByRole('checkbox', { name: 'Your readings' }));
    await userEvent.click(within(form).getByRole('button', { name: 'Create token' }));
    await screen.findByRole('dialog', { name: 'Your token' });
    const input = api.callsTo('POST /api/connected-apps/local-tokens')[0]?.input as {
      body: { scopes: string[] };
    };
    const sent = input.body.scopes;
    expect([...sent].sort()).toEqual([...defaults, 'readings:read'].sort());
  });

  it('sends exactly the defaults when nothing is changed', async () => {
    const api = setup(
      [],
      { 'POST /api/connected-apps/local-tokens': () => made() },
      mcpStatus({ default_scopes: ['readings:read'] }),
    );
    await openTokenDialog();
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Create token' }),
    );
    await screen.findByRole('dialog', { name: 'Your token' });
    expect(api.callsTo('POST /api/connected-apps/local-tokens')[0]?.input).toMatchObject({
      body: { scopes: ['readings:read'] },
    });
  });

  it('warns when the token dialog is closed without copying', async () => {
    stubClipboard();
    setup([], { 'POST /api/connected-apps/local-tokens': () => made() });
    await openTokenDialog();
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Create token' }),
    );
    const reveal = await screen.findByRole('dialog', { name: 'Your token' });
    await userEvent.click(within(reveal).getByRole('button', { name: 'Close dialog' }));
    expect(toasts.items.at(-1)?.message).toMatch(/was not copied and cannot be shown again/);
    expect(document.body.textContent).not.toContain('slp_secret-token-value');
  });

  it('checks the name and the days before sending', async () => {
    const api = setup([], { 'POST /api/connected-apps/local-tokens': () => made() });
    await openTokenDialog();
    const form = await screen.findByRole('dialog');
    await userEvent.clear(within(form).getByRole('textbox', { name: 'Name' }));
    const days = within(form).getByRole('spinbutton', { name: 'Works for (days)' });
    await userEvent.clear(days);
    await userEvent.type(days, '999');
    await userEvent.click(within(form).getByRole('button', { name: 'Create token' }));
    expect(
      within(form).getByText('Give the token a name (up to 80 characters).'),
    ).toBeInTheDocument();
    expect(within(form).getByText('Use a whole number from 1 to 365.')).toBeInTheDocument();
    expect(api.callsTo('POST /api/connected-apps/local-tokens')).toHaveLength(0);
  });
});

describe('in Chinese', () => {
  it('reads in 简体中文 and passes axe, with a dialog open', async () => {
    i18n.locale = 'zh-CN';
    setup([connectedApp(), local()]);
    expect(await screen.findByRole('article', { name: 'Claude' })).toBeInTheDocument();
    expect(screen.getByText('托管的连接器目前还无法访问这台服务器')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: '编辑 Claude' }));
    expect(await screen.findByRole('dialog', { name: '编辑 Claude' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
