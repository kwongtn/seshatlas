import { AppError, type GrantableScope, type PermissionRequestView } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { session } from '../api/client.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { goto, polyfillDialog, uid } from '../llm/test-fixtures.svelte.js';
import { toasts } from '../toast.svelte.js';
import PermissionRequests from './PermissionRequests.svelte';
import { connectedApp, mcpStatus, permissionRequest } from './test-fixtures.js';

vi.mock('$app/navigation', () => import('../llm/test-fixtures.svelte.js'));
polyfillDialog();

beforeEach(() => {
  i18n.locale = 'en';
  session.set({
    state: 'logged_in',
    csrf_token: 't',
    user: { name: 'Ada', ui_locale: 'en' },
    pending_count: 0,
    permission_request_count: 1,
  });
});
afterEach(() => toasts.clear());

type Handlers = Parameters<typeof installFakeApi>[0];
function setup(items: PermissionRequestView[] = [permissionRequest()], extra: Handlers = {}) {
  let rows = [...items];
  const api = installFakeApi({
    'GET /api/permission-requests': ({ query }) => ({
      items: rows.filter((r) => query.status === 'all' || r.status === 'pending'),
    }),
    'GET /api/permission-requests/count': () => ({
      count: rows.filter((r) => r.status === 'pending').length,
    }),
    'GET /api/mcp/status': () => mcpStatus(),
    'POST /api/permission-requests/:id/grant': ({ params, body }) => {
      const r = rows.find((x) => x.id === params.id) as PermissionRequestView;
      const done = { ...r, status: 'granted' as const };
      rows = rows.map((x) => (x.id === r.id ? done : x));
      return {
        request: done,
        app: connectedApp({ scopes: [...r.current_scopes, ...(body.scopes ?? r.scopes)] }),
      };
    },
    'POST /api/permission-requests/:id/deny': ({ params, body }) => {
      const r = rows.find((x) => x.id === params.id) as PermissionRequestView;
      const done = {
        ...r,
        status: 'denied' as const,
        muted_until: body.mute_24h ? '2026-11-05T18:30:00+08:00' : null,
      };
      rows = rows.map((x) => (x.id === r.id ? done : x));
      return done;
    },
    ...extra,
  });
  const view = render(PermissionRequests);
  return { api, ...view };
}
const body = (api: ReturnType<typeof installFakeApi>, key: 'grant' | 'deny') => {
  const calls = api.callsTo(`POST /api/permission-requests/:id/${key}` as never);
  return (calls[0] as { input: { body: Record<string, unknown> } }).input.body;
};

async function openDialog(name = 'Claude') {
  await userEvent.click(
    await screen.findByRole('button', { name: `Review the request from ${name}` }),
  );
  return screen.findByRole('dialog', { name: /is asking for more access$/ });
}

describe('permission requests on the Pending page', () => {
  it('lists the request in plain words and opens nothing by itself', async () => {
    setup();
    const card = await screen.findByRole('article', { name: 'Claude' });
    expect(within(card).getByText('App')).toBeInTheDocument();
    expect(within(card).getAllByText('Medium risk')).toHaveLength(2); // the request, and the permission
    expect(
      within(card).getByText('Refused when it tried to search your readings.'),
    ).toBeInTheDocument();
    expect(within(card).getByText(/Seen 3 times, last/)).toBeInTheDocument();
    expect(within(card).getByText('Your readings')).toBeInTheDocument();
    // what it can use now comes from the request, in words
    expect(within(card).getByText('Calendar and sky facts')).toBeInTheDocument();
    expect(screen.getByText('1 app is asking for more access.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('shows a hostile app name and tool as plain text', async () => {
    const hostile = '<img src=x onerror=alert(1)><script>x</script>';
    setup([
      permissionRequest({
        client: { id: 'mcp_h', name: hostile, kind: 'oauth', status: 'approved' },
        tool: 'x<b>y</b>',
      }),
    ]);
    const card = await screen.findByRole('article');
    expect(card.querySelector('img, script, b')).toBeNull();
    expect(within(card).getByRole('heading').textContent).toBe(hostile);
    expect(within(card).getByText(/tried to use “x<b>y<\/b>”/)).toBeInTheDocument();
    const dialog = await openDialog(hostile);
    expect(dialog.querySelector('img, script, b')).toBeNull();
    expect(within(dialog).getByRole('heading', { level: 2 }).textContent).toContain(hostile);
    expect(await axeViolations()).toEqual([]);
  });

  it('opens the permission dialog on Review: who, what it tried, what it needs, what Allow does', async () => {
    setup();
    const dialog = await openDialog();
    expect(
      within(dialog).getByText(/tried to search your readings and was refused/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/It can already use: Calendar and sky facts\./),
    ).toBeInTheDocument();
    const need = within(dialog).getByRole('checkbox', { name: 'Your readings' });
    expect(need).toBeChecked();
    expect(need).toHaveAccessibleDescription(/Medium risk/);
    expect(within(dialog).getByText('Allow will give it 1 permission.')).toBeInTheDocument();
    expect(
      within(dialog).getByText(/on its very next call, with no new sign-in/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/take it back at any time in Settings, under Permissions/),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('Allow gives exactly the permissions it needed, then says it works on the next call and can be taken back', async () => {
    const { api } = setup();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Allow' }));
    await waitFor(() =>
      expect(api.callsTo('POST /api/permission-requests/:id/grant')).toHaveLength(1),
    );
    expect(body(api, 'grant')).toEqual({ scopes: permissionRequest().scopes });
    const toast = toasts.items.at(-1);
    expect(toast?.message).toMatch(
      /can now use Your readings\. It works on its very next call, with no new sign-in/,
    );
    expect(toast?.message).toMatch(/take it back at any time in Settings, under Permissions/);
    expect(toast?.action?.label).toBe('See permissions');
    await toast?.action?.run();
    expect(goto).toHaveBeenCalledWith('/settings/permissions');
    expect(await screen.findByText('No app is asking for more access.')).toBeInTheDocument();
    await waitFor(() => expect(session.requestCount).toBe(0)); // the badge follows
  });

  it('lets the owner allow fewer than it needed', async () => {
    const two: GrantableScope[] = ['readings:read', 'stats:read'];
    const { api } = setup([permissionRequest({ scopes: two })]);
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Statistics' }));
    expect(within(dialog).getByText('Allow will give it 1 permission.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Allow' }));
    await waitFor(() =>
      expect(api.callsTo('POST /api/permission-requests/:id/grant')).toHaveLength(1),
    );
    expect(body(api, 'grant')).toEqual({ scopes: ['readings:read'] });
  });

  it('lets the owner give more than it asked for; the extras start unticked', async () => {
    const { api } = setup();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByText('Also give it (it did not ask for these)'));
    const more = within(dialog).getByRole('group', {
      name: 'Also give it (it did not ask for these)',
    });
    // what it asked for and what it already holds are not repeated here
    expect(within(more).queryByRole('checkbox', { name: 'Your readings' })).not.toBeInTheDocument();
    expect(
      within(more).queryByRole('checkbox', { name: 'Calendar and sky facts' }),
    ).not.toBeInTheDocument();
    for (const box of within(more).getAllByRole('checkbox')) expect(box).not.toBeChecked();
    await userEvent.click(within(more).getByRole('checkbox', { name: 'Statistics' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Allow' }));
    await waitFor(() =>
      expect(api.callsTo('POST /api/permission-requests/:id/grant')).toHaveLength(1),
    );
    expect((body(api, 'grant').scopes as string[]).sort()).toEqual(['readings:read', 'stats:read']);
  });

  it('starts a powerful permission unticked, says why, and warns once the owner ticks it on purpose', async () => {
    const { api } = setup([
      permissionRequest({
        scopes: ['entities:read_sensitive'],
        risk: 'high',
        tool: 'get_entity_chart',
      }),
    ]);
    const dialog = await openDialog();
    const box = within(dialog).getByRole('checkbox', { name: 'Private details of people' });
    // unticked although the app needed it, with the risk and the plain-language line
    expect(box).not.toBeChecked();
    expect(box).toHaveAccessibleDescription(/High risk/);
    expect(box).toHaveAccessibleDescription(
      /The app asked for this\. It is powerful: tick it only if you mean to\./,
    );
    // nothing ticked: Allow is off and the dialog says why; Deny stays
    const allow = within(dialog).getByRole('button', { name: 'Allow' });
    expect(allow).toBeDisabled();
    expect(allow).toHaveAccessibleDescription(
      'Allow is off because nothing is ticked. Tick what you are willing to give, or choose Deny.',
    );
    expect(within(dialog).getByText('Nothing is ticked.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Deny' })).toBeEnabled();
    expect(
      within(dialog).queryByText(/You are about to allow high-risk access/),
    ).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    // ticking it on purpose warns, and enables Allow
    await userEvent.click(box);
    expect(
      within(dialog).getByText(
        'You are about to allow high-risk access: Private details of people. Allow it only if you trust this app with that.',
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Allow' })).toBeEnabled();
    expect(within(dialog).queryByText(/Allow is off because/)).not.toBeInTheDocument();
    // Allow asks a second time (ADR-0053): it names the app and the permission, and starts on Go back
    const allowBtn = within(dialog).getByRole('button', { name: 'Allow' });
    await userEvent.click(allowBtn);
    const sure = await screen.findByRole('dialog', { name: /^Give .* powerful access\?$/ });
    expect(
      within(sure).getByText(/would be able to use this high-risk permission:$/),
    ).toBeInTheDocument();
    expect(within(sure).getByText('Private details of people')).toBeInTheDocument();
    expect(within(sure).getByRole('button', { name: 'Go back' })).toHaveFocus();
    expect(api.callsTo('POST /api/permission-requests/:id/grant')).toHaveLength(0);
    // Go back (Escape does the same in a browser; e2e covers it): nothing sent, the choice and the focus are kept
    await userEvent.click(within(sure).getByRole('button', { name: 'Go back' }));
    await waitFor(() => expect(sure).not.toHaveAttribute('open'));
    expect(api.callsTo('POST /api/permission-requests/:id/grant')).toHaveLength(0);
    expect(box).toBeChecked();
    expect(allowBtn).toHaveFocus();
    await userEvent.click(allowBtn);
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: /powerful access/ })).getByRole('button', {
        name: 'Yes, give it this',
      }),
    );
    await waitFor(() =>
      expect(api.callsTo('POST /api/permission-requests/:id/grant')).toHaveLength(1),
    );
    expect(body(api, 'grant')).toEqual({ scopes: ['entities:read_sensitive'] });
  });

  it('with an ordinary and a powerful permission, Allow gives only the ordinary one until the owner ticks the rest', async () => {
    const { api } = setup([
      permissionRequest({
        scopes: ['readings:read', 'entities:read_sensitive'],
        risk: 'high',
        tool: 'get_entity_chart',
      }),
    ]);
    const dialog = await openDialog();
    expect(within(dialog).getByRole('checkbox', { name: 'Your readings' })).toBeChecked();
    expect(
      within(dialog).getByRole('checkbox', { name: 'Private details of people' }),
    ).not.toBeChecked();
    // only the powerful row carries the "asked for this" line
    expect(
      within(dialog).getByRole('checkbox', { name: 'Your readings' }),
    ).not.toHaveAccessibleDescription(/It is powerful/);
    expect(within(dialog).getByText('Allow will give it 1 permission.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Allow' }));
    await waitFor(() =>
      expect(api.callsTo('POST /api/permission-requests/:id/grant')).toHaveLength(1),
    );
    expect(body(api, 'grant')).toEqual({ scopes: ['readings:read'] });
  });

  it('lets the owner untick the last permission, which turns Allow off again, and tick a powerful extra on purpose', async () => {
    setup();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Your readings' }));
    expect(within(dialog).getByRole('button', { name: 'Allow' })).toBeDisabled();
    await userEvent.click(within(dialog).getByText('Also give it (it did not ask for these)'));
    await userEvent.click(
      within(dialog).getByRole('checkbox', { name: 'Propose interpretations' }),
    );
    expect(
      within(dialog).getByText(/high-risk access: Propose interpretations/),
    ).toBeInTheDocument();
    // an extra the app did not ask for does not claim that it did
    expect(
      within(dialog).getByRole('checkbox', { name: 'Propose interpretations' }),
    ).not.toHaveAccessibleDescription(/The app asked for this/);
    expect(within(dialog).getByRole('button', { name: 'Allow' })).toBeEnabled();
  });

  it('works from the keyboard: Tab to the powerful box, Space ticks it', async () => {
    setup([permissionRequest({ scopes: ['interpretations:write'], risk: 'high' })]);
    const dialog = await openDialog();
    const box = within(dialog).getByRole('checkbox', { name: 'Propose interpretations' });
    box.focus();
    await userEvent.keyboard(' ');
    expect(box).toBeChecked();
    expect(within(dialog).getByRole('button', { name: 'Allow' })).toBeEnabled();
  });

  it('shows where the app came from and when, with the host it sends the owner back to', async () => {
    setup();
    const dialog = await openDialog();
    const region = within(dialog).getByRole('heading', { name: 'Where this app came from' })
      .parentElement as HTMLElement;
    expect(within(region).getByText('Registered')).toBeInTheDocument();
    expect(within(region).getByText('First approved')).toBeInTheDocument();
    expect(within(region).getAllByText('Oct 31, 2026, 5:48 PM')).toHaveLength(2); // registered, approved
    expect(within(region).getByText('Oct 31, 2026, 6:30 PM')).toBeInTheDocument(); // last used
    expect(within(region).getByText('Network 203.0.113.0/24')).toBeInTheDocument();
    expect(within(region).getByText('Sends you back to')).toBeInTheDocument();
    expect(within(region).getByText('claude.ai')).toBeInTheDocument();
    expect(within(region).getByText(/a hint, not proof of who the app is/)).toBeInTheDocument();
  });

  it('says "unknown" for an app registered before the network was recorded', async () => {
    setup([
      permissionRequest({
        provenance: {
          registered_at: '2026-10-31T17:48:00+08:00',
          approved_at: '2026-10-31T17:48:00+08:00',
          last_used_at: null,
          registered_from: null,
          redirect_hosts: ['claude.ai'],
        },
      }),
    ]);
    const dialog = await openDialog();
    expect(within(dialog).getByText('Unknown (not recorded)')).toBeInTheDocument();
  });

  it('reads in Chinese', async () => {
    i18n.locale = 'zh-CN';
    setup([permissionRequest({ scopes: ['entities:read_sensitive'], risk: 'high' })]);
    await userEvent.click(await screen.findByRole('button', { name: /^查看 .* 的请求$/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('这个应用从哪里来')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: '允许' })).toBeDisabled();
    expect(within(dialog).getByText(/“允许”不可用，因为没有勾选任何权限/)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('Deny keeps it refused and sends no mute', async () => {
    const { api } = setup();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deny' }));
    await waitFor(() =>
      expect(api.callsTo('POST /api/permission-requests/:id/deny')).toHaveLength(1),
    );
    expect(body(api, 'deny')).toEqual({ mute_24h: false });
    expect(api.callsTo('POST /api/permission-requests/:id/grant')).toHaveLength(0);
    expect(toasts.items.at(-1)?.message).toBe('Denied. ⁨Claude⁩ stays refused.');
    expect(await screen.findByText('No app is asking for more access.')).toBeInTheDocument();
  });

  it('"Deny and don’t ask again for 24 hours" sends the mute', async () => {
    const { api } = setup();
    const dialog = await openDialog();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Deny and don’t ask again for 24 hours' }),
    );
    await waitFor(() =>
      expect(api.callsTo('POST /api/permission-requests/:id/deny')).toHaveLength(1),
    );
    expect(body(api, 'deny')).toEqual({ mute_24h: true });
    expect(toasts.items.at(-1)?.message).toMatch(/not queued again for 24 hours/);
  });

  it('closing the dialog decides nothing', async () => {
    const { api } = setup();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close dialog' }));
    expect(api.calls.filter((c) => c.key.startsWith('POST'))).toHaveLength(0);
    expect(screen.getByRole('article', { name: 'Claude' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review the request from Claude' })).toHaveFocus();
  });

  it('says so and refreshes when the request was answered elsewhere', async () => {
    const { api } = setup([permissionRequest()], {
      'POST /api/permission-requests/:id/grant': () => {
        throw new AppError('PERMISSION_REQUEST_CLOSED');
      },
    });
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Allow' }));
    await waitFor(() =>
      expect(toasts.items.at(-1)?.message).toBe(
        'This request was already answered. The list has been refreshed.',
      ),
    );
    await waitFor(() =>
      expect(api.callsTo('GET /api/permission-requests').length).toBeGreaterThan(1),
    );
  });

  it('keeps the dialog open and shows the problem when the answer fails', async () => {
    setup([permissionRequest()], {
      'POST /api/permission-requests/:id/grant': () => {
        throw new AppError('SERVICE_UNAVAILABLE');
      },
    });
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Allow' }));
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('moves focus to the next request after one is answered', async () => {
    const second = permissionRequest({
      id: uid('7', 2),
      client: { id: 'mcp_b', name: 'Second app', kind: 'local', status: 'approved' },
    });
    setup([permissionRequest(), second]);
    const dialog = await openDialog('Claude');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deny' }));
    await waitFor(() =>
      expect(screen.queryByRole('article', { name: 'Claude' })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Second app' })).toHaveFocus());
  });

  it('has a calm empty state that names the starting set from the server, not from the UI', async () => {
    setup([], {
      'GET /api/mcp/status': () => mcpStatus({ default_scopes: ['stats:read', 'packs:read'] }),
    });
    expect(await screen.findByText('No app is asking for more access.')).toBeInTheDocument();
    expect(
      screen.getByText(/New apps start with only Statistics . Decks, spreads and card meanings\./),
    ).toBeInTheDocument();
  });

  it('shows an error with a retry', async () => {
    let fail = true;
    setup([permissionRequest()], {
      'GET /api/permission-requests': () => {
        if (fail) throw new AppError('SERVICE_UNAVAILABLE');
        return { items: [permissionRequest()] };
      },
    });
    expect(
      await screen.findByText('The permission requests could not be loaded'),
    ).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: /Try again|Retry/ }));
    expect(await screen.findByRole('article', { name: 'Claude' })).toBeInTheDocument();
  });

  it('can also show requests already answered, and an answered one can still be allowed', async () => {
    const denied = permissionRequest({
      status: 'denied',
      muted_until: '2026-11-05T18:30:00+08:00',
    });
    const { api } = setup([denied]);
    expect(await screen.findByText('No app is asking for more access.')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Also show requests I already answered' }),
    );
    const card = await screen.findByRole('article', { name: 'Claude' });
    expect(within(card).getByText('Denied')).toBeInTheDocument();
    expect(within(card).getByText(/You asked not to be asked again until/)).toBeInTheDocument();
    expect(
      api
        .callsTo('GET /api/permission-requests')
        .some((c) => (c.input as { query: { status: string } }).query.status === 'all'),
    ).toBe(true);
    await userEvent.click(
      within(card).getByRole('button', { name: 'Review the request from Claude' }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Allow' }));
    await waitFor(() =>
      expect(api.callsTo('POST /api/permission-requests/:id/grant')).toHaveLength(1),
    );
    expect(await screen.findByText('Allowed')).toBeInTheDocument();
  });

  it('reads in Chinese and passes axe, dialog included', async () => {
    i18n.locale = 'zh-CN';
    setup();
    const card = await screen.findByRole('article', { name: 'Claude' });
    expect(within(card).getByText('它尝试搜索你的占卜时被拒绝了。')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    await userEvent.click(within(card).getByRole('button', { name: '查看 Claude 的请求' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('button', { name: '拒绝，且 24 小时内不再询问' }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('“允许”会给它 1 项权限。')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
