// Settings > Help and learning (ADR-0078): the Beginner mode switch saves at once and stays in step with the header toggle.
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import ToastHost from '../components/ToastHost.svelte';
import { beginner } from '../help/beginner.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import { toasts } from '../toast.svelte.js';
import HelpSection from './HelpSection.svelte';

installPopover();

async function withSettings(initial = fx.settings(), failPut = false) {
  let stored = initial;
  const api = installFakeApi({
    'GET /api/settings': () => stored,
    'PUT /api/settings': ({ body }) => {
      if (failPut) return new Response('no', { status: 500 });
      stored = { ...stored, ...body, updated_at: '2026-10-31T17:48:00+08:00' };
      return stored;
    },
  });
  await settings.load(true);
  return api;
}

beforeEach(() => settings.reset());
afterEach(() => {
  resetPopovers();
  toasts.clear();
  i18n.locale = 'en';
});

describe('HelpSection', () => {
  it('is off by default, saves with the whole document when switched on, and says so', async () => {
    const api = await withSettings();
    render(HelpSection);
    render(ToastHost);
    const user = userEvent.setup({ delay: null });
    const region = within(screen.getByRole('region', { name: 'Help and learning' }));
    const toggle = region.getByRole('switch', { name: 'Beginner mode' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(region.queryByRole('button', { name: /^About/ }), 'no (i) while it is off').toBeNull();

    await user.click(toggle);
    await waitFor(() => expect(settings.current?.beginner_mode).toBe(true));
    expect(api.callsTo('PUT /api/settings').at(-1)?.input).toMatchObject({
      body: { beginner_mode: true, name: 'Mei', tz: fx.settings().tz },
    });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(await screen.findByText('Beginner mode on')).toBeInTheDocument();
    expect(await region.findByRole('button', { name: 'About Export record' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);

    await user.click(toggle);
    await waitFor(() => expect(settings.current?.beginner_mode).toBe(false));
    expect(await screen.findByText('Beginner mode off')).toBeInTheDocument();
    expect(region.queryByRole('button', { name: /^About/ })).toBeNull();
  });

  it('follows the header toggle, which calls the same function', async () => {
    await withSettings();
    render(HelpSection);
    const toggle = screen.getByRole('switch', { name: 'Beginner mode' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await beginner.set(true);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));
    await beginner.set(false);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
  });

  it('shows what is stored when it opens', async () => {
    await withSettings(fx.settings({ beginner_mode: true }));
    render(HelpSection);
    expect(screen.getByRole('switch', { name: 'Beginner mode' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('goes back and says so when the save fails', async () => {
    await withSettings(fx.settings(), true);
    render(HelpSection);
    render(ToastHost);
    const toggle = screen.getByRole('switch', { name: 'Beginner mode' });
    await userEvent.click(toggle);
    expect(await screen.findByText(/That did not work/)).toBeInTheDocument();
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
    expect(settings.current?.beginner_mode).toBeUndefined();
  });

  it('reads in Chinese', async () => {
    await withSettings(fx.settings({ ui_locale: 'zh-CN' }));
    render(HelpSection);
    expect(screen.getByRole('region', { name: '帮助与学习' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: '新手模式' })).toBeInTheDocument();
  });
});
