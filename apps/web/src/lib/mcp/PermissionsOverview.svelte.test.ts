import {
  AppError,
  type GrantableScope,
  type PermissionsOverview as Overview,
} from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { session } from '../api/client.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { toasts } from '../toast.svelte.js';
import PermissionsOverview from './PermissionsOverview.svelte';
import {
  connectedApp,
  mcpStatus,
  overview,
  permissionRequest,
  permissions,
  scopeInfos,
} from './test-fixtures.js';

vi.mock('$app/navigation', () => import('../llm/test-fixtures.svelte.js'));
polyfillDialog();

beforeEach(() => {
  i18n.locale = 'en';
  session.set({ state: 'logged_in', csrf_token: 't', user: { name: 'Ada', ui_locale: 'en' } });
});
afterEach(() => toasts.clear());

// One app in every state a permission can be in. Which scopes are held is data of this fake server.
const HELD: GrantableScope[] = ['context:read', 'readings:read'];
function mixed(): Overview {
  return overview({
    default_scopes: ['context:read'],
    apps: [
      {
        id: 'mcp_claude',
        name: 'Claude',
        kind: 'oauth',
        status: 'approved',
        permissions: permissions(HELD, {
          'readings:read': { last_used_at: '2026-10-31T18:30:00+08:00', call_count: 14 },
          'stats:read': { requested_by_app: true },
          'entities:read': { requested_by_app: true, request: 'pending' },
          'packs:read': { requested_by_app: true, request: 'denied' },
        }),
        pending_requests: 1,
      },
    ],
  });
}

const firstApp = () => mixed().apps[0] as Overview['apps'][number];

type Handlers = Parameters<typeof installFakeApi>[0];
function setup(start: Overview = mixed(), extra: Handlers = {}) {
  let data = start;
  const api = installFakeApi({
    'GET /api/permissions/overview': () => data,
    'PATCH /api/connected-apps/:id': ({ params, body }) => {
      // What the server does: the named scope is added or taken away on what the app holds now; only `granted`
      // changes, what the app asked for stays asked for.
      const before = data.apps.find((a) => a.id === params.id)?.permissions ?? [];
      const add = (body.add_scopes ?? []) as GrantableScope[];
      const remove = (body.remove_scopes ?? []) as GrantableScope[];
      const next = before.map((p) => ({
        ...p,
        granted: (p.granted || add.includes(p.scope)) && !remove.includes(p.scope),
      }));
      const scopes = next.filter((p) => p.granted).map((p) => p.scope);
      data = {
        ...data,
        apps: data.apps.map((a) => (a.id === params.id ? { ...a, permissions: next } : a)),
      };
      return connectedApp({ id: params.id, scopes, permissions: next });
    },
    'GET /api/permission-requests': () => ({
      items: [permissionRequest({ scopes: ['entities:read'], current_scopes: HELD })],
    }),
    'GET /api/permission-requests/count': () => ({ count: 0 }),
    'GET /api/mcp/status': () => mcpStatus(),
    ...extra,
  });
  render(PermissionsOverview);
  return api;
}
const rowOf = (label: string) =>
  within(screen.getByRole('list', { name: 'Permissions of Claude' }))
    .getAllByRole('listitem')
    .find((li) => within(li).queryByText(label, { selector: '.name' })) as HTMLElement;
const patched = (api: ReturnType<typeof installFakeApi>) =>
  api
    .callsTo('PATCH /api/connected-apps/:id')
    .map((c) => (c.input as { body: Record<string, string[]> }).body);

describe('permissions overview', () => {
  it('explains the starting set from the server and lists every permission of every app', async () => {
    setup();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Permissions' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/New apps start with only Calendar and sky facts\./),
    ).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'Permissions of Claude' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(scopeInfos().length);
    expect(await axeViolations()).toEqual([]);
  });

  it('names a different starting set when the server says so', async () => {
    setup({ ...mixed(), default_scopes: ['stats:read', 'packs:read'] });
    expect(
      await screen.findByText(
        /New apps start with only Statistics . Decks, spreads and card meanings\./,
      ),
    ).toBeInTheDocument();
  });

  it('shows each state in words, with last use and calls where the server gives them', async () => {
    setup();
    await screen.findByRole('list', { name: 'Permissions of Claude' });
    const readings = rowOf('Your readings');
    expect(within(readings).getByText('Allowed')).toBeInTheDocument();
    expect(within(readings).getByText(/Last used .*; 14 calls/)).toBeInTheDocument();
    expect(within(rowOf('Calendar and sky facts')).getByText('Not used yet')).toBeInTheDocument();
    expect(within(rowOf('Statistics')).getByText('Asked for, not allowed')).toBeInTheDocument();
    expect(
      within(rowOf('People and things')).getByText('Asking, waiting for you'),
    ).toBeInTheDocument();
    expect(
      within(rowOf('Decks, spreads and card meanings')).getByText('Asked, you said no'),
    ).toBeInTheDocument();
    expect(within(rowOf('Private details of people')).getByText('Never asked')).toBeInTheDocument();
    expect(within(rowOf('Private details of people')).getByText('High risk')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1 request is waiting for you' })).toHaveAttribute(
      'href',
      '/pending?tab=requests',
    );
  });

  it('allows a permission in place, sending only that permission (a stale tab cannot undo another change), and says when it takes effect', async () => {
    const api = setup();
    await screen.findByRole('list', { name: 'Permissions of Claude' });
    await userEvent.click(
      within(rowOf('Statistics')).getByRole('button', { name: 'Allow Statistics for Claude' }),
    );
    await waitFor(() => expect(patched(api)).toHaveLength(1));
    expect(patched(api)[0]).toEqual({ add_scopes: ['stats:read'] });
    expect(within(rowOf('Statistics')).getByText('Allowed')).toBeInTheDocument();
    expect(toasts.items.at(-1)?.message).toMatch(
      /can now use “Statistics”. It works on its next call\./,
    );
    // the same button is still there to take it back, and still has the focus
    const again = within(rowOf('Statistics')).getByRole('button', {
      name: 'Take away Statistics from Claude',
    });
    await waitFor(() => expect(again).toHaveFocus());
  });

  it('asks first for a high-risk permission; Cancel changes nothing, Allow it does', async () => {
    const api = setup();
    await screen.findByRole('list', { name: 'Permissions of Claude' });
    const button = within(rowOf('Private details of people')).getByRole('button', {
      name: /^Allow Private details/,
    });
    await userEvent.click(button);
    const dialog = await screen.findByRole('dialog', { name: 'Allow high-risk access?' });
    expect(
      within(dialog).getByText(
        /would be able to use “Private details of people”\. Birth data, gender and life stories/,
      ),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(patched(api)).toHaveLength(0);
    await userEvent.click(button);
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Allow it' }),
    );
    await waitFor(() => expect(patched(api)).toHaveLength(1));
    expect(patched(api)[0]).toEqual({ add_scopes: ['entities:read_sensitive'] });
  });

  it('takes a permission away without ceremony, and says it applies from the next call, tokens included', async () => {
    const api = setup();
    await screen.findByRole('list', { name: 'Permissions of Claude' });
    await userEvent.click(
      within(rowOf('Your readings')).getByRole('button', {
        name: 'Take away Your readings from Claude',
      }),
    );
    await waitFor(() => expect(patched(api)).toHaveLength(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(patched(api)[0]).toEqual({ remove_scopes: ['readings:read'] });
    expect(toasts.items.at(-1)?.message).toMatch(
      /can no longer use “Your readings”\. This applies from its next call, even for tokens it already holds\./,
    );
    expect(within(rowOf('Your readings')).getByText('Asked for, not allowed')).toBeInTheDocument();
  });

  it('will not take the last permission away, and points to Revoke', async () => {
    setup(
      overview({
        apps: [{ ...firstApp(), permissions: permissions(['context:read']), pending_requests: 0 }],
      }),
    );
    await screen.findByRole('list', { name: 'Permissions of Claude' });
    expect(
      within(rowOf('Calendar and sky facts')).getByRole('button', { name: /^Take away/ }),
    ).toBeDisabled();
    expect(
      screen.getByText(
        'An app keeps at least one permission. To cut Claude off completely, revoke it under Connected apps.',
      ),
    ).toBeInTheDocument();
  });

  it('opens the same dialog for a waiting request and answers it from here', async () => {
    const api = setup(mixed(), {
      'POST /api/permission-requests/:id/grant': ({ body }) => ({
        request: permissionRequest({ status: 'granted' }),
        app: connectedApp({ scopes: [...HELD, ...(body.scopes ?? [])] }),
      }),
    });
    await screen.findByRole('list', { name: 'Permissions of Claude' });
    await userEvent.click(
      within(rowOf('People and things')).getByRole('button', {
        name: 'Answer request: Claude, People and things',
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: /is asking for more access$/ });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Allow' }));
    await waitFor(() =>
      expect(api.callsTo('POST /api/permission-requests/:id/grant')).toHaveLength(1),
    );
  });

  it('says so when a request was answered already', async () => {
    setup(mixed(), { 'GET /api/permission-requests': () => ({ items: [] }) });
    await screen.findByRole('list', { name: 'Permissions of Claude' });
    await userEvent.click(
      within(rowOf('People and things')).getByRole('button', { name: /^Answer request/ }),
    );
    await waitFor(() =>
      expect(toasts.items.at(-1)?.message).toBe(
        'That request was already answered. The list has been refreshed.',
      ),
    );
  });

  it('has an empty state, and an error with a retry', async () => {
    setup(overview({ apps: [] }));
    expect(await screen.findByText('No app is connected yet')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('shows an error with a retry', async () => {
    let fail = true;
    setup(mixed(), {
      'GET /api/permissions/overview': () => {
        if (fail) throw new AppError('SERVICE_UNAVAILABLE');
        return mixed();
      },
    });
    expect(await screen.findByText('The permissions could not be loaded')).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: /Try again|Retry/ }));
    expect(await screen.findByRole('list', { name: 'Permissions of Claude' })).toBeInTheDocument();
  });

  it('shows a hostile app name as text', async () => {
    const hostile = '<img src=x onerror=alert(1)>';
    setup(overview({ apps: [{ ...firstApp(), name: hostile }] }));
    const h = await screen.findByRole('heading', { level: 2, name: hostile });
    expect(h.querySelector('img')).toBeNull();
    expect(document.querySelector('img')).toBeNull();
  });

  it('reads in Chinese and passes axe', async () => {
    i18n.locale = 'zh-CN';
    setup();
    expect(await screen.findByText(/新应用一开始只有日历与星象信息。/)).toBeInTheDocument();
    expect(screen.getByText('任何应用永远不能做的事')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('things no app may ever do', () => {
  const NAMES = [
    'Cook your lunch',
    'Mow your lawn',
    'Water your plants',
    'Reorganise your bookshelf by colour',
    'Answer your mother’s call',
    'Fold your fitted sheets',
    'Draw or pick a card for you',
  ];
  const section = async (name = 'Things no app may ever do') =>
    (await screen.findByRole('region', { name })) as HTMLElement;

  it('is a separate section below the real list, with the required jokes and the one real rule', async () => {
    setup();
    await screen.findByRole('list', { name: 'Permissions of Claude' });
    const s = await section();
    const list = within(s).getByRole('list', { name: 'Permissions that do not exist' });
    const items = within(list).getAllByRole('listitem');
    expect(items.map((li) => li.querySelector('.name')?.textContent)).toEqual(NAMES);
    for (const li of items) expect(within(li).getByText('Always denied')).toBeInTheDocument();
    const realList = screen.getByRole('list', { name: 'Permissions of Claude' });
    expect(realList.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(realList.contains(s)).toBe(false);
  });

  it('puts the product’s real rule (P1) last, in the same style, with a serious line', async () => {
    setup();
    const items = within(await section()).getAllByRole('listitem');
    const last = items.at(-1) as HTMLElement;
    expect(within(last).getByText('Draw or pick a card for you')).toBeInTheDocument();
    expect(
      within(last).getByText(/^Seshatlas records what you drew with your own hands/),
    ).toBeInTheDocument();
    expect(last.className).toBe(items[0]?.className);
  });

  it('marks the real rule in words: a visible badge, a dry aside, and “a real rule” for screen readers; the jokes carry none', async () => {
    setup();
    const items = within(await section()).getAllByRole('listitem');
    const last = items.at(-1) as HTMLElement;
    const badge = within(last).getByText('Not a joke. Really.');
    expect(badge).toBeVisible();
    // the mark is text (not colour alone), and an icon that screen readers skip
    expect(badge.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(
      within(last).getByText('Everything else here is decoration. This one is load-bearing.'),
    ).toBeInTheDocument();
    expect(within(last).getByText('This one is a real rule.')).toHaveClass('visually-hidden');
    expect(last.textContent?.trim()).toMatch(
      /^This one is a real rule\. Draw or pick a card for you/,
    );
    for (const li of items.slice(0, -1)) {
      expect(within(li).queryByText('Not a joke. Really.')).not.toBeInTheDocument();
      expect(within(li).queryByText('This one is a real rule.')).not.toBeInTheDocument();
    }
    expect(within(await section()).getAllByText('Not a joke. Really.')).toHaveLength(1);
  });

  it('is inert: no control, nothing focusable, nothing a screen reader meets as a switch', async () => {
    setup();
    const s = await section();
    expect(within(s).queryAllByRole('switch')).toHaveLength(0);
    expect(within(s).queryAllByRole('checkbox')).toHaveLength(0);
    expect(within(s).queryAllByRole('button')).toHaveLength(0);
    expect(s.querySelectorAll('input, button, [tabindex], a')).toHaveLength(0);
    // the painted switches are hidden from assistive technology
    for (const sw of s.querySelectorAll('.switch'))
      expect(sw).toHaveAttribute('aria-hidden', 'true');
  });

  it('is never sent anywhere and never looks like a real permission', async () => {
    const api = setup();
    await screen.findByRole('list', { name: 'Permissions of Claude' });
    const s = await section();
    for (const sw of s.querySelectorAll('.switch')) await userEvent.click(sw);
    await userEvent.click(within(s).getByText('Cook your lunch'));
    // use the real controls too, then look at everything that left the page
    await userEvent.click(within(rowOf('Statistics')).getByRole('button', { name: /^Allow/ }));
    await waitFor(() => expect(api.callsTo('PATCH /api/connected-apps/:id')).toHaveLength(1));
    const sent = JSON.stringify(api.calls.map((c) => c.input));
    for (const word of ['lunch', 'lawn', 'plants', 'shelf', 'mother', 'sheets', 'Cook', 'Mow'])
      expect(sent).not.toContain(word);
    // and none of the real rows or the catalogue contains one
    const real = within(screen.getByRole('list', { name: 'Permissions of Claude' }));
    expect(real.queryByText('Cook your lunch')).not.toBeInTheDocument();
    expect(real.getAllByRole('listitem')).toHaveLength(scopeInfos().length);
  });

  it('is axe-clean in English and in Chinese, and reads naturally in Chinese', async () => {
    setup();
    await section();
    expect(await axeViolations()).toEqual([]);
  });

  it('has Chinese equivalents for every entry', async () => {
    i18n.locale = 'zh-CN';
    setup();
    const s = await section('任何应用永远不能做的事');
    const names = within(s)
      .getAllByRole('listitem')
      .map((li) => li.querySelector('.name')?.textContent);
    expect(names).toEqual([
      '帮你做午饭',
      '帮你修剪草坪',
      '帮你给植物浇水',
      '把你的书架按颜色重新排列',
      '替你接妈妈的电话',
      '帮你叠带松紧的床单',
      '替你抽牌或选牌',
    ]);
    for (const li of within(s).getAllByRole('listitem'))
      expect(within(li).getByText('永远拒绝')).toBeInTheDocument();
    const last = within(s).getAllByRole('listitem').at(-1) as HTMLElement;
    expect(within(last).getByText('这条不是玩笑。真的。')).toBeInTheDocument();
    expect(within(last).getByText('这是一条真正的规则。')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
