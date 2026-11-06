// AGPL section 13 on the About page: the licence and a source link (or an honest note that there is none).
import type { AboutInfo } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { i18n, setUiLocale } from '#lib/i18n/index.svelte.js';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import About from './+page.svelte';

vi.mock('$app/paths', () => ({ resolve: (route: string) => route }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/about'), params: {} } }));

afterEach(() => {
  i18n.locale = 'en';
});

const info = (over: Partial<AboutInfo> = {}): AboutInfo => ({
  license: 'AGPL-3.0-or-later',
  license_path: '/LICENSE',
  source_url: null,
  version: '1.2.3',
  commit: null,
  ...over,
});

describe('About: licence and source code', () => {
  it('links the licence text and the source URL the operator set', async () => {
    installFakeApi({
      'GET /api/about': () =>
        info({ source_url: 'https://git.example.org/me/seshatlas', commit: 'abc123def456' }),
    });
    render(About);
    expect(screen.getByRole('link', { name: 'Read the licence text' })).toHaveAttribute(
      'href',
      '/LICENSE',
    );
    const source = await screen.findByRole('link', { name: 'Source code of this server' });
    expect(source).toHaveAttribute('href', 'https://git.example.org/me/seshatlas');
    expect(source).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText(/Version 1\.2\.3/)).toHaveTextContent('Commit abc123def456');
    expect(screen.queryByText(/has not published a link/)).not.toBeInTheDocument();
  });

  it('says plainly that the operator owes the source when no URL is set', async () => {
    installFakeApi({ 'GET /api/about': () => info() });
    render(About);
    expect(await screen.findByText(/has not published a link to its source code/)).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Source code of this server' })).toBeNull();
    expect(screen.getByText(/Version 1\.2\.3/)).not.toHaveTextContent('Commit');
  });

  it('keeps the licence link when the details cannot be loaded', async () => {
    installFakeApi({});
    render(About);
    expect(await screen.findByText(/could not be loaded/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Read the licence text' })).toBeVisible();
  });

  it.each(['en', 'zh-CN', 'zh-TW'] as const)(
    'has no axe violations in %s, with and without a link',
    async (locale) => {
      for (const source_url of [null, 'https://git.example.org/me/seshatlas']) {
        installFakeApi({ 'GET /api/about': () => info({ source_url }) });
        await setUiLocale(locale);
        const { unmount } = render(About);
        await screen.findByRole('heading', { level: 2, name: /^(Source code|源代码|原始碼)$/ });
        await vi.waitFor(() => expect(document.body.textContent).toMatch(/1\.2\.3/));
        expect(await axeViolations()).toEqual([]);
        unmount();
      }
    },
  );
});

describe('About: works by others', () => {
  const credits = [
    {
      id: 'swiss-ephemeris',
      name: 'Swiss Ephemeris',
      holder: 'Astrodienst AG',
      url: 'https://www.astro.com/swisseph/',
      license: 'AGPL-3.0',
    },
  ];

  it('credits each third-party work with its holder, licence and a link', async () => {
    installFakeApi({ 'GET /api/about': () => info({ credits }) });
    render(About);
    const section = within(await screen.findByRole('region', { name: 'Works by others' }));
    const link = section.getByRole('link', { name: 'Swiss Ephemeris' });
    expect(link).toHaveAttribute('href', 'https://www.astro.com/swisseph/');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(section.getByRole('listitem')).toHaveTextContent('Astrodienst AG. Licence: AGPL-3.0.');
  });

  it('has no such section when the server lists none (an older copy)', async () => {
    installFakeApi({ 'GET /api/about': () => info() });
    render(About);
    await screen.findByText(/Version 1\.2\.3/);
    expect(screen.queryByRole('heading', { name: 'Works by others' })).toBeNull();
  });

  it('makes a link only of a web address', async () => {
    installFakeApi({
      'GET /api/about': () =>
        info({ credits: [{ ...credits[0], url: 'ftp://example.org/x' } as never] }),
    });
    render(About);
    const section = within(await screen.findByRole('region', { name: 'Works by others' }));
    expect(section.queryByRole('link')).toBeNull();
    expect(section.getByRole('listitem')).toHaveTextContent('Swiss Ephemeris');
  });

  it.each(['en', 'zh-CN', 'zh-TW'] as const)('has no axe violations in %s', async (locale) => {
    installFakeApi({ 'GET /api/about': () => info({ credits }) });
    await setUiLocale(locale);
    render(About);
    await screen.findByRole('link', { name: 'Swiss Ephemeris' });
    expect(await axeViolations()).toEqual([]);
    const heading = screen.getByRole('heading', {
      level: 2,
      name: /^(Works by others|他人的作品|他人的作品)$/,
    });
    expect(heading).toBeInTheDocument();
  });
});
