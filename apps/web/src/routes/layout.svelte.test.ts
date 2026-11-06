import { render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { createRawSnippet } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '#lib/api/client.svelte.js';
import { i18n } from '#lib/i18n/index.svelte.js';
import { settings as settingsStore } from '#lib/settings.svelte.js';
import { page } from '$app/state';
import { axeViolations } from '../test/axe.js';
import { installFakeApi } from '../test/fake-api.js';
import { loggedIn, settings } from '../test/fixtures.js';
import Layout from './+layout.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$app/paths', () => ({
  resolve: (route: string, params: Record<string, string> = {}) =>
    route.replace(/\[(\w+)\]/g, (_, k: string) => params[k] ?? ''),
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/'), params: {} } }));

const children = createRawSnippet(() => ({ render: () => '<p>the app</p>' }));
const PRE = 'pre-session-csrf-token-000000';

beforeEach(() => {
  session.reset();
  settingsStore.reset();
  localStorage.clear();
});
afterEach(() => {
  i18n.locale = 'en';
});

describe('auth gate', () => {
  it('first run: shows the disclaimer and setup, and logs in on submit with the CSRF token', async () => {
    const fake = installFakeApi({
      'GET /api/session': () => ({
        state: 'needs_setup',
        csrf_token: PRE,
        setup_code_required: true,
      }),
      'POST /api/setup': ({ body }) => {
        if (body.setup_code !== 'K7Q2-9XPM') {
          return new Response(
            JSON.stringify({
              type: 'about:blank',
              title: 'x',
              status: 401,
              code: 'SETUP_CODE_INVALID',
            }),
            { status: 401, headers: { 'content-type': 'application/problem+json' } },
          );
        }
        return loggedIn;
      },
      'GET /api/settings': () => settings(),
      'GET /api/readings': () => ({ items: [], next_cursor: null }),
    });
    render(Layout, { children });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Welcome to Seshatlas' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/does not draw cards or predict outcomes/)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);

    await userEvent.type(screen.getByLabelText('Your name'), 'Mei');
    await userEvent.type(screen.getByLabelText('Passphrase'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Create my diary' }));
    expect(screen.getByLabelText('Passphrase')).toHaveAccessibleDescription(
      /Use at least 12 characters \(5 so far\)/,
    );
    expect(fake.callsTo('POST /api/setup')).toHaveLength(0);

    await userEvent.type(screen.getByLabelText('Passphrase'), ' copper river morning');
    await userEvent.type(screen.getByLabelText('Type it again'), 'short copper river morning');
    await userEvent.type(screen.getByLabelText('Setup code'), 'WRONG');
    await userEvent.click(screen.getByRole('button', { name: 'Create my diary' }));
    expect(await screen.findByText(/That setup code was not accepted/)).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Setup code'));
    await userEvent.type(screen.getByLabelText('Setup code'), 'K7Q2-9XPM');
    await userEvent.click(screen.getByRole('button', { name: 'Create my diary' }));
    await waitFor(() => expect(fake.callsTo('POST /api/setup')).toHaveLength(2));
    expect(fake.callsTo('POST /api/setup')[1]?.headers.get('x-csrf-token')).toBe(PRE);
    expect(await screen.findByText('the app')).toBeInTheDocument();
    expect(screen.getAllByRole('navigation', { name: 'Main' }).length).toBeGreaterThan(0);
  });

  it('logged out: generic failure message, then the app after a correct passphrase', async () => {
    let attempts = 0;
    installFakeApi({
      'GET /api/session': () => ({ state: 'logged_out', csrf_token: PRE }),
      'POST /api/login': ({ body }) => {
        attempts++;
        if (body.passphrase !== 'lantern copper river morning') {
          return new Response(
            JSON.stringify({ type: 'about:blank', title: 'x', status: 401, code: 'AUTH_FAILED' }),
            { status: 401, headers: { 'content-type': 'application/problem+json' } },
          );
        }
        return loggedIn;
      },
      'GET /api/settings': () => settings(),
    });
    render(Layout, { children });
    const field = await screen.findByLabelText('Passphrase');
    await waitFor(() => expect(field).toHaveFocus());
    await userEvent.type(field, 'wrong one entirely{Enter}');
    expect(await screen.findByText('That passphrase did not work.')).toBeInTheDocument();
    expect(field).toHaveValue('');
    await userEvent.type(field, 'lantern copper river morning{Enter}');
    expect(await screen.findByText('the app')).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it('server unreachable: says so and retries', async () => {
    let up = false;
    installFakeApi({
      'GET /api/session': () => {
        if (!up) throw new TypeError('fetch failed');
        return { state: 'logged_out', csrf_token: PRE };
      },
    });
    // installFakeApi rethrows non-AppError failures; the client turns them into NETWORK_ERROR.
    render(Layout, { children });
    expect(await screen.findByText('The diary could not be opened.')).toBeInTheDocument();
    up = true;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('switches the UI to the user’s language after login', async () => {
    installFakeApi({
      'GET /api/session': () => ({ ...loggedIn, user: { name: 'Mei', ui_locale: 'zh-CN' } }),
      'GET /api/settings': () => settings({ ui_locale: 'zh-CN' }),
    });
    render(Layout, { children });
    expect(await screen.findByText('the app')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getAllByRole('link', { name: '时间线' }).length).toBeGreaterThan(0),
    );
    expect(document.documentElement.lang).toBe('zh-CN');
  });
});

describe('pending queue in the navigation', () => {
  const shell = (count?: number, locale: 'en' | 'zh-CN' = 'en') =>
    installFakeApi({
      'GET /api/session': () => ({
        ...loggedIn,
        user: { name: 'Mei', ui_locale: locale },
        ...(count === undefined ? {} : { pending_count: count }),
      }),
      'GET /api/settings': () => settings({ ui_locale: locale }),
      'GET /api/pending/count': () => ({ count: 0 }),
    });

  it('shows a Pending link with the number while interpretations wait, on the sidebar and the phone bar', async () => {
    shell(3);
    render(Layout, { children });
    expect(await screen.findByText('the app')).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: /Pending/ });
    expect(links).toHaveLength(2);
    for (const l of links) {
      expect(l).toHaveAttribute('href', '/pending');
      expect(l).toHaveTextContent('3');
    }
    expect(screen.getByRole('link', { name: 'Pending, 3 waiting' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('says nothing about it when nothing waits', async () => {
    shell(0);
    render(Layout, { children });
    expect(await screen.findByText('the app')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Pending/ })).not.toBeInTheDocument();
  });

  it('follows the count when it changes without a new login', async () => {
    shell(2);
    render(Layout, { children });
    await screen.findByText('the app');
    expect(screen.getAllByRole('link', { name: /Pending/ })).toHaveLength(2);
    await session.refreshPending();
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: /Pending/ })).not.toBeInTheDocument(),
    );
  });

  it('reads in Chinese', async () => {
    shell(4, 'zh-CN');
    render(Layout, { children });
    expect(await screen.findByText('the app')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('link', { name: '待确认，4 条等你确认' })).toBeInTheDocument(),
    );
  });
});

describe('apps asking for more access, in the navigation', () => {
  const shell = (pending: number, asking: number, locale: 'en' | 'zh-CN' = 'en') =>
    installFakeApi({
      'GET /api/session': () => ({
        ...loggedIn,
        user: { name: 'Mei', ui_locale: locale },
        pending_count: pending,
        permission_request_count: asking,
      }),
      'GET /api/settings': () => settings({ ui_locale: locale }),
      'GET /api/pending/count': () => ({ count: pending }),
      'GET /api/permission-requests/count': () => ({ count: asking }),
    });

  it('shows a second mark next to the Pending count, in the sidebar and the phone bar, linking to the proposals', async () => {
    shell(3, 2);
    render(Layout, { children });
    expect(await screen.findByText('the app')).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: /Pending/ });
    expect(links).toHaveLength(2);
    for (const l of links) {
      expect(l).toHaveAttribute('href', '/pending');
      expect(l).toHaveTextContent('3');
      expect(l).toHaveTextContent('2');
    }
    expect(
      screen.getByRole('link', { name: 'Pending, 3 waiting, 2 apps are asking for more access' }),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the link on its own when only a request waits, straight to the requests', async () => {
    shell(0, 1);
    render(Layout, { children });
    expect(await screen.findByText('the app')).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: /Pending/ });
    expect(links).toHaveLength(2);
    for (const l of links) expect(l).toHaveAttribute('href', '/pending?tab=requests');
    expect(
      screen.getByRole('link', { name: 'Pending, 1 app is asking for more access' }),
    ).toBeInTheDocument();
  });

  it('never opens a dialog or takes focus on its own', async () => {
    shell(0, 3);
    render(Layout, { children });
    expect(await screen.findByText('the app')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement === document.body || document.activeElement?.id === 'main').toBe(
      true,
    );
  });

  it('follows the request count without a new login', async () => {
    shell(0, 1);
    render(Layout, { children });
    await screen.findByText('the app');
    expect(screen.getAllByRole('link', { name: /Pending/ })).toHaveLength(2);
    installFakeApi({
      'GET /api/pending/count': () => ({ count: 0 }),
      'GET /api/permission-requests/count': () => ({ count: 0 }),
    });
    await session.refreshPending();
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: /Pending/ })).not.toBeInTheDocument(),
    );
  });

  it('reads in Chinese', async () => {
    shell(1, 2, 'zh-CN');
    render(Layout, { children });
    expect(await screen.findByText('the app')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole('link', { name: '待确认，1 条等你确认，2 个应用请求更多权限' }),
      ).toBeInTheDocument(),
    );
  });
});

describe('the print view of a chart', () => {
  it('is a bare page: the shell with its navigation is left out, and comes back on any other page', async () => {
    installFakeApi({
      'GET /api/session': () => loggedIn,
      'GET /api/settings': () => settings(),
      'GET /api/pending/count': () => ({ count: 0 }),
    });
    page.url = new URL(
      'http://localhost/entities/0192f3b2-7c1e-7e00-8000-000000000001/chart/print?kind=western',
    );
    const view = render(Layout, { children });
    expect(await screen.findByText('the app')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    view.unmount();
    page.url = new URL('http://localhost/entities/0192f3b2-7c1e-7e00-8000-000000000001');
    render(Layout, { children });
    expect(await screen.findByText('the app')).toBeInTheDocument();
    expect(screen.getAllByRole('navigation').length).toBeGreaterThan(0);
    page.url = new URL('http://localhost/');
  });
});
