import { AppError, type McpStatus } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { i18n } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { toasts } from '../toast.svelte.js';
import AppsScreen from './AppsScreen.svelte';
import { appNames } from './apps.svelte.js';
import McpSwitch from './McpSwitch.svelte';
import { connectedApp, mcpStatus } from './test-fixtures.js';

vi.mock('$app/navigation', () => import('../llm/test-fixtures.svelte.js'));
polyfillDialog();

beforeEach(() => {
  i18n.locale = 'en';
  appNames.clear();
});
afterEach(() => toasts.clear());

const OFF = () =>
  mcpStatus({
    enabled: false,
    endpoint_url: null,
    oauth_enabled: false,
    oauth_disabled_reason: 'mcp_disabled',
  });
const ON = () => mcpStatus({ enabled: true });
const LOCKED = (enabled: boolean) =>
  mcpStatus({
    enabled,
    source: 'operator',
    locked_by_operator: true,
    ...(enabled ? {} : { endpoint_url: null, oauth_disabled_reason: 'mcp_disabled' as const }),
  });

type Handlers = Parameters<typeof installFakeApi>[0];
function setup(status: McpStatus, extra: Handlers = {}) {
  const changed: McpStatus[] = [];
  const api = installFakeApi({
    'PUT /api/mcp/enabled': ({ body }) => ({
      ...status,
      enabled: body.enabled,
      endpoint_url: body.enabled ? 'http://127.0.0.1:8731/mcp' : null,
    }),
    'GET /api/mcp/status': () => status,
    ...extra,
  });
  render(McpSwitch, { status, onchanged: (s: McpStatus) => changed.push(s) });
  return { api, changed };
}
const toggle = () => screen.getByRole('switch', { name: 'Let apps connect' });

describe('the MCP switch', () => {
  it('starts off, explains what that means, and sends nothing by itself', async () => {
    const { api } = setup(OFF());
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    expect(toggle()).toBeEnabled();
    expect(toggle()).toHaveAccessibleDescription(/nothing outside this server can connect/);
    expect(toggle()).toHaveAccessibleDescription(
      /kept but cannot be used, and turning this on again brings them back as they were/,
    );
    expect(
      screen.getByText('Switch MCP on to create a token or approve an app.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Locked by the operator/)).not.toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
    expect(await axeViolations()).toEqual([]);
  });

  it('asks before turning on, says what becomes reachable, and does nothing on Cancel', async () => {
    const { api, changed } = setup(OFF());
    await userEvent.click(toggle());
    const dialog = await screen.findByRole('dialog', { name: 'Let apps connect?' });
    expect(
      within(dialog).getByText(/opens two doors on this server: the MCP address/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Nothing is shared by turning it on/)).toBeInTheDocument();
    expect(
      within(dialog).getByText(/anyone who can reach this server may register an app/),
    ).toBeInTheDocument();
    // it still looks off, and nothing was sent
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    expect(api.callsTo('PUT /api/mcp/enabled')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(api.callsTo('PUT /api/mcp/enabled')).toHaveLength(0);
    expect(changed).toEqual([]);
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    await waitFor(() => expect(toggle()).toHaveFocus());
  });

  it('names the starting set from the server in the confirmation', async () => {
    setup({ ...OFF(), default_scopes: ['stats:read', 'readings:read'] });
    await userEvent.click(toggle());
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(/it starts with only Statistics . Your readings\./),
    ).toBeInTheDocument();
  });

  it('warns when no public https address is set, because hosted apps cannot reach it', async () => {
    setup({ ...OFF(), oauth_possible: false });
    await userEvent.click(toggle());
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('No public https address is set')).toBeInTheDocument();
    expect(
      within(dialog).getByText(/cannot reach this server without one \(SESHATLAS_PUBLIC_URL\)/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Programs on this computer can, with a local token/),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('does not raise that warning when the address is set', async () => {
    setup({ ...OFF(), oauth_possible: true });
    await userEvent.click(toggle());
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByText('No public https address is set')).not.toBeInTheDocument();
  });

  it('turns on only after Turn on, with PUT /api/mcp/enabled', async () => {
    const { api, changed } = setup(OFF());
    await userEvent.click(toggle());
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Turn on' }));
    await waitFor(() => expect(api.callsTo('PUT /api/mcp/enabled')).toHaveLength(1));
    expect(api.callsTo('PUT /api/mcp/enabled')[0]?.input).toMatchObject({
      body: { enabled: true },
    });
    await waitFor(() => expect(changed).toHaveLength(1));
    expect(changed[0]?.enabled).toBe(true);
    expect(toasts.items.at(-1)?.message).toMatch(
      /MCP is on\. Apps can ask to connect; none can read anything until you approve it/,
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('turns off at once, without a dialog, and says nothing is lost', async () => {
    const { api, changed } = setup(ON());
    expect(toggle()).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(toggle());
    await waitFor(() => expect(api.callsTo('PUT /api/mcp/enabled')).toHaveLength(1));
    expect(api.callsTo('PUT /api/mcp/enabled')[0]?.input).toMatchObject({
      body: { enabled: false },
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(changed[0]?.enabled).toBe(false));
    expect(toasts.items.at(-1)?.message).toMatch(
      /Your apps and tokens are kept, but nothing can use them until you switch it on again/,
    );
  });

  it('keeps the switch where it was and says why when turning off fails', async () => {
    const { api } = setup(ON(), {
      'PUT /api/mcp/enabled': () => {
        throw new AppError('SERVICE_UNAVAILABLE');
      },
    });
    await userEvent.click(toggle());
    await waitFor(() => expect(api.callsTo('PUT /api/mcp/enabled')).toHaveLength(1));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(toggle()).toHaveAttribute('aria-checked', 'true');
  });

  it('shows a failed turn-on inside the dialog, which stays open, and the switch stays off', async () => {
    setup(OFF(), {
      'PUT /api/mcp/enabled': () => {
        throw new AppError('SERVICE_UNAVAILABLE');
      },
    });
    await userEvent.click(toggle());
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Turn on' }));
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
  });

  it.each([
    [
      true,
      /SESHATLAS_MCP_ENABLED is set to true in the server’s environment, so MCP is on whatever this switch says/,
    ],
    [
      false,
      /SESHATLAS_MCP_ENABLED is set to false in the server’s environment, so MCP cannot be switched on from here/,
    ],
  ])(
    'is locked and says so when the operator set the variable (enabled: %s)',
    async (enabled, words) => {
      const { api } = setup(LOCKED(enabled));
      expect(toggle()).toBeDisabled();
      expect(toggle()).toHaveAttribute('aria-checked', String(enabled));
      expect(screen.getByText('Locked by the operator of this server')).toBeInTheDocument();
      expect(screen.getByText(words)).toBeInTheDocument();
      expect(
        screen.getByText(/remove the variable \(or leave it empty\) and restart the server/),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Switch MCP on to create a token or approve an app.'),
      ).not.toBeInTheDocument();
      await userEvent.click(toggle());
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(api.callsTo('PUT /api/mcp/enabled')).toHaveLength(0);
      expect(await axeViolations()).toEqual([]);
    },
  );

  it('reads the lock again when the server answers 409 MCP_LOCKED_BY_OPERATOR to a stale page', async () => {
    const { changed } = setup(OFF(), {
      'PUT /api/mcp/enabled': () => {
        throw new AppError('MCP_LOCKED_BY_OPERATOR');
      },
      'GET /api/mcp/status': () => LOCKED(false),
    });
    await userEvent.click(toggle());
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Turn on' }),
    );
    await waitFor(() => expect(changed.at(-1)?.locked_by_operator).toBe(true));
    expect(toasts.items.at(-1)?.message).toMatch(/fixed the MCP switch with SESHATLAS_MCP_ENABLED/);
  });

  it('reads in Chinese and passes axe with the confirmation open', async () => {
    i18n.locale = 'zh-CN';
    setup({ ...OFF(), oauth_possible: false });
    const sw = screen.getByRole('switch', { name: '允许应用连接' });
    await userEvent.click(sw);
    const dialog = await screen.findByRole('dialog', { name: '允许应用连接吗？' });
    expect(within(dialog).getByText('还没有设置公开的 https 地址')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('Connected apps while MCP is off', () => {
  function screenWith(status: McpStatus) {
    installFakeApi({
      'GET /api/mcp/status': () => status,
      'GET /api/connected-apps': () => [connectedApp()],
      'GET /api/audit-events': () => ({ items: [], next_cursor: null }),
    });
    render(AppsScreen);
  }

  it('stays readable but will not create a token, and says what to do', async () => {
    screenWith(OFF());
    expect(await screen.findByRole('article', { name: 'Claude' })).toBeInTheDocument();
    for (const b of screen.getAllByRole('button', { name: 'Create a local token' }))
      expect(b).toBeDisabled();
    expect(
      screen.getByText('Switch MCP on to create a token or approve an app.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Claude' })).toBeEnabled();
    expect(
      screen.queryByRole('textbox', { name: 'Address for connectors' }),
    ).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('leads with the switch, and blames the operator only when it was the operator', async () => {
    screenWith(LOCKED(false));
    expect(
      await screen.findByText(
        /switched off by the operator of this server \(SESHATLAS_MCP_ENABLED=false\)/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Let apps connect' })).toBeDisabled();
  });

  it('shows the address and allows tokens once it is on', async () => {
    screenWith(ON());
    expect(
      await screen.findByRole('textbox', { name: 'Address for connectors' }),
    ).toBeInTheDocument();
    await waitFor(() => {
      for (const b of screen.getAllByRole('button', { name: 'Create a local token' }))
        expect(b).toBeEnabled();
    });
  });
});
