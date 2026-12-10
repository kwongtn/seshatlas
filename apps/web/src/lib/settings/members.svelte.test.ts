// A member of an instance with accounts sees no instance controls (MU.3, contract 3.7); an administrator, and a session
// with no role (a one-person diary), see them all. The server refuses a member with ADMIN_ONLY either way.
import { AppError } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import SettingsPage from '../../routes/settings/+page.svelte';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import ErrorState from '../components/ErrorState.svelte';
import { settings } from '../settings.svelte.js';
import Packs from './Packs.svelte';

afterEach(() => {
  settings.reset();
  session.reset();
});

const page = () => {
  installFakeApi({
    'GET /api/settings': () => fx.settings(),
    'GET /api/decks': () => [fx.rwsDeck()],
    'GET /api/spreads': () => [fx.spread('three-card')],
    'GET /api/prompts': () => ({ items: [], default_ref: null }) as never,
    'GET /api/backups': () => new Response('{}', { status: 501 }),
    'GET /api/settings/storage': () => ({ backend: 'sqlite', file_bytes: 2048 }),
  });
  render(SettingsPage);
};

const sections = () => ['storage', 'mirror', 'backups'].map((id) => document.getElementById(id));

describe('the settings page', () => {
  it('hides Storage, Backups, the nightly schedule and the mirror from a member, in the page and in its index', async () => {
    session.set(fx.loggedInAs('mei', 'member'));
    page();
    const index = await screen.findByRole('navigation', { name: 'Settings sections' });
    expect(await screen.findByRole('textbox', { name: 'Your name' })).toBeInTheDocument();
    expect(sections()).toEqual([null, null, null]);
    const links = within(index)
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'));
    expect(links).toContain('#passphrase');
    for (const id of ['#storage', '#mirror', '#backups', '#nightly'])
      expect(links).not.toContain(id);
  });

  for (const [label, info] of [
    ['an administrator', fx.loggedInAs('ada', 'admin')],
    ['a session with no role', fx.loggedIn],
  ] as const)
    it(`shows them to ${label}`, async () => {
      session.set(info);
      page();
      const index = await screen.findByRole('navigation', { name: 'Settings sections' });
      expect(await screen.findByRole('textbox', { name: 'Your name' })).toBeInTheDocument();
      expect(sections().map((s) => s?.tagName)).toEqual(['SECTION', 'SECTION', 'SECTION']);
      const links = within(index)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href'));
      for (const id of ['#storage', '#mirror', '#backups', '#nightly']) expect(links).toContain(id);
    });
});

describe('the packs page', () => {
  const packs = () =>
    installFakeApi({
      'GET /api/packs': () => [],
      'GET /api/guides': () => [] as never,
    });

  it('has no pack import for a member', async () => {
    session.set(fx.loggedInAs('mei', 'member'));
    packs();
    render(Packs);
    expect(await screen.findByRole('heading', { name: 'Installed packs' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Pack file (.zip)')).not.toBeInTheDocument();
  });

  it('has it for an administrator', async () => {
    session.set(fx.loggedInAs('ada', 'admin'));
    packs();
    render(Packs);
    expect(await screen.findByLabelText('Pack file (.zip)')).toBeInTheDocument();
  });
});

describe('a page for administrators, opened by a member', () => {
  it('says so calmly: no alert, no error code, no retry', () => {
    render(ErrorState, { error: new AppError('ADMIN_ONLY'), onretry: () => {} });
    expect(screen.getByText('Only an administrator can do this')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/ADMIN_ONLY/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('still shows other errors as errors', () => {
    render(ErrorState, { error: new AppError('NOT_FOUND') });
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
