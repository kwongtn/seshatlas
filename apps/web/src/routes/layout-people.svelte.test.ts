// The link a person opens (MU.2): the layout reads `#invite=` or `#reset=` from the address bar, removes it before any request,
// and shows the matching screen instead of the login page.
import { render, screen, waitFor } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '#lib/api/client.svelte.js';
import { i18n } from '#lib/i18n/index.svelte.js';
import { settings as settingsStore } from '#lib/settings.svelte.js';
import { installFakeApi } from '../test/fake-api.js';
import { loggedOut } from '../test/fixtures.js';
import Layout from './+layout.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$app/paths', () => ({ resolve: (route: string) => route }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/'), params: {} } }));

const children = createRawSnippet(() => ({ render: () => '<p>the app</p>' }));

beforeEach(() => {
  session.reset();
  settingsStore.reset();
  localStorage.clear();
});
afterEach(() => {
  i18n.locale = 'en';
  history.replaceState(null, '', '/');
});

describe('a link in the address bar', () => {
  it('shows the invitation screen, with the fragment already gone from the address', async () => {
    const seen: string[] = [];
    installFakeApi({
      'GET /api/session': () => {
        seen.push(location.hash);
        return loggedOut(true);
      },
    });
    history.replaceState(null, '', '/#invite=secret-token');
    render(Layout, { children });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'You are invited to Seshatlas' }),
    ).toBeInTheDocument();
    expect(location.hash).toBe('');
    expect(seen).toEqual(['']); // gone before the first request
  });

  it('shows the reset screen for a reset link', async () => {
    installFakeApi({ 'GET /api/session': () => loggedOut() });
    history.replaceState(null, '', '/#reset=secret-token');
    render(Layout, { children });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Set a new passphrase' }),
    ).toBeInTheDocument();
    expect(location.hash).toBe('');
  });

  it('shows the ordinary login when there is no link', async () => {
    installFakeApi({ 'GET /api/session': () => loggedOut() });
    render(Layout, { children });
    await waitFor(() => expect(session.state).toBe('logged_out'));
    expect(screen.queryByRole('heading', { name: 'Set a new passphrase' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'You are invited to Seshatlas' }),
    ).not.toBeInTheDocument();
  });
});
