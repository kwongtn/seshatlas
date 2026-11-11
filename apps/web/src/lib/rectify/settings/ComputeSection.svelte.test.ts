// Settings > Heavy searches (MRE U8): the switch saves at once with the whole document and then re-reads what the server offers; the
// operator's lock says the choice has no effect while the server forbids it; a failed save keeps the choice on screen with Try again.
import { RECTIFY_ENGINE_VERSION, type RectifyCapabilities, type Settings } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { installFakeApi } from '../../../test/fake-api.js';
import * as fx from '../../../test/fixtures.js';
import { i18n } from '../../i18n/index.svelte.js';
import { settings } from '../../settings.svelte.js';
import ComputeSection from './ComputeSection.svelte';

// Mirrors `GET /api/rectify/capabilities` (S4): the limits are numbers only while the server can run.
function capabilities(operator: boolean, person: boolean): RectifyCapabilities {
  const available = operator && person;
  return {
    engine_version: RECTIFY_ENGINE_VERSION,
    compute: {
      server: {
        available,
        operator_enabled: operator,
        person_enabled: person,
        max_job_seconds: available ? 60 : null,
        per_user_concurrent: available ? 1 : null,
        jobs_per_day: available ? 50 : null,
      },
    },
    runners: { 'browser-worker': [] },
    active_pack: null,
  };
}

async function withServer(operator = true, initial: Settings = fx.settings(), failPuts = 0) {
  let stored = initial;
  let failures = failPuts;
  const api = installFakeApi({
    'GET /api/settings': () => stored,
    'PUT /api/settings': ({ body }) => {
      if (failures > 0) {
        failures--;
        return new Response('no', { status: 500 });
      }
      stored = { ...stored, ...body, updated_at: '2026-10-31T17:48:00+08:00' };
      return stored;
    },
    'GET /api/rectify/capabilities': () => capabilities(operator, stored.compute?.server ?? true),
  });
  await settings.load(true);
  return api;
}

const SWITCH = 'Run heavy searches on the server';

beforeEach(() => settings.reset());
afterEach(() => {
  i18n.locale = 'en';
});

describe('ComputeSection', () => {
  it('is on by default, and says the limits while the server can run', async () => {
    await withServer();
    const { container } = render(ComputeSection);
    expect(await screen.findByRole('switch', { name: SWITCH })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(await screen.findByText('Server compute is available.')).toBeInTheDocument();
    expect(
      screen.getByText('Each search may run up to 60 seconds on the server.'),
    ).toBeInTheDocument();
    expect(screen.getByText('At most 1 search at once.')).toBeInTheDocument();
    expect(screen.getByText('Up to 50 server searches a day.')).toBeInTheDocument();
    expect(screen.queryByText(/operator of this server/)).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('keeps the choice, but says it has no effect while the operator has turned server compute off', async () => {
    await withServer(false, fx.settings({ compute: { server: true } }));
    render(ComputeSection);
    expect(
      await screen.findByText(/The operator of this server has turned server compute off/),
    ).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Server compute is not available here.')).toBeInTheDocument();
    expect(screen.queryByText(/Each search may run up to/)).toBeNull();
  });

  it('saves the switch at once with the whole document, then re-reads what the server offers', async () => {
    const api = await withServer();
    render(ComputeSection);
    const user = userEvent.setup({ delay: null });
    const toggle = await screen.findByRole('switch', { name: SWITCH });
    await user.click(toggle);
    await waitFor(() => expect(settings.current?.compute).toEqual({ server: false }));
    expect(api.callsTo('PUT /api/settings').at(-1)?.input).toMatchObject({
      body: { compute: { server: false }, name: 'Mei' },
    });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(await screen.findByText('Server compute is not available here.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    expect(api.callsTo('GET /api/rectify/capabilities').length).toBeGreaterThanOrEqual(2);
  });

  it('a failed save keeps the choice on screen, says so, and Try again sends it', async () => {
    const api = await withServer(true, fx.settings(), 1);
    render(ComputeSection);
    const user = userEvent.setup({ delay: null });
    const toggle = await screen.findByRole('switch', { name: SWITCH });
    await user.click(toggle);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Not saved. What you typed is still on this page.');
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(settings.current?.compute).toBeUndefined();
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(settings.current?.compute).toEqual({ server: false }));
    expect(api.callsTo('PUT /api/settings')).toHaveLength(2);
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
  });

  it('points to Method packs, where the pack that asks the questions is chosen', async () => {
    await withServer();
    render(ComputeSection);
    const link = await screen.findByRole('link', { name: 'Method packs' });
    expect(link.getAttribute('href')).toContain('/settings/packs#methods');
  });
});
