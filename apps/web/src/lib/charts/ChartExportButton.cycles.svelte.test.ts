// "Save as a picture" on the Mesoamerican and Feng Shui tabs (MM.D, wave 1): one picture for the birth day and two for Feng Shui (the
// compass and the plate) through the one existing route and its three gates. A birth-day or a Feng Shui picture is birth data and takes
// the chart gate: nothing of a place is in it, so no choice is greyed out for the place. The dialog sends exactly what the page shows (the
// detail, which end is at the top, the plate) and only the bounded words of the closed lists; it opens on the figure the page draws; the
// refusals the route may answer are plain words of the system named (`CHART_SYSTEM_OFF`) or the existing ones.
import { AppError, ChartExportBody, type ChartState } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { loggedIn, settings } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { entityDetail, entityView } from '../entities/test-fixtures.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import { mesoamericanEntryOf, mesoamericanPayloadOf } from './cycles-fixtures.js';
import EntityCharts from './EntityCharts.svelte';
import {
  ASOF,
  fengShuiEntry,
  fengShuiPayloadFixture,
  fengShuiPropertyPayloadFixture,
  ok,
} from './test-fixtures.js';

polyfillDialog();

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>t</title><rect width="10" height="10" fill="#ffffff"/></svg>';
const EXPORT = 'POST /api/entities/:id/charts/export' as const;
type ExportBody = {
  chart: string;
  header: string;
  preview?: boolean | undefined;
  options: Record<string, unknown>;
  format: string;
  language?: string | undefined;
  as_of?: string | undefined;
};
const answer = () =>
  new Response(SVG, {
    status: 200,
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'content-disposition': 'attachment; filename="seshatlas-picture-2026-11-05-a1b2c3.svg"',
    },
  });
const refusal = (finding: string) =>
  new AppError('VALIDATION_FAILED', { detail: 'x', errors: [{ code: finding, detail: 'x' }] });

beforeEach(() => {
  localStorage.clear();
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:test/${++n}`);
  URL.revokeObjectURL = vi.fn();
  session.set(loggedIn);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await setUiLocale('en');
  session.reset();
});

async function setup(props: {
  tab: 'mesoamerican' | 'feng-shui';
  payload?: unknown;
  handler?: (body: ExportBody) => Response | Promise<Response>;
}) {
  settingsStore.reset();
  const entry =
    props.tab === 'mesoamerican'
      ? mesoamericanEntryOf(await mesoamericanPayloadOf('2012-12-21'))
      : fengShuiEntry();
  const states: ChartState[] = [ok(props.tab)];
  const entity = entityView({ name: 'Ada Nobody' });
  const api = installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: 'en' }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts: [props.payload === undefined ? entry : { ...entry, payload: props.payload }],
    }),
    'GET /api/methods': () => ({ items: [] }),
    [EXPORT]: ({ body }) => (props.handler ? props.handler(body) : answer()),
  });
  await settingsStore.load();
  render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('region', {
    name: props.tab === 'mesoamerican' ? 'Long Count' : 'Flying Stars',
  });
  const user = userEvent.setup();
  return {
    api,
    user,
    exports: () => api.callsTo(EXPORT).map((c) => c.input as { body: ExportBody }),
    open: async () => {
      await user.click(await screen.findByRole('button', { name: 'Save as a picture' }));
      return screen.findByRole('dialog', { name: 'Save this chart as a picture' });
    },
  };
}
const panel = () => screen.getByRole('tabpanel');

describe('the Mesoamerican dialog', () => {
  it('offers the birth-day picture, says what leaves (calendar positions, no place) and sends the kind and the detail only', async () => {
    const { open, exports } = await setup({ tab: 'mesoamerican' });
    const dialog = await open();
    // Two pictures since wave 3 (the cycles picture was added), so the choice is offered and the page's own, the birth day, is the one checked.
    expect(within(dialog).getByRole('radio', { name: /Mesoamerican birth day/ })).toBeChecked();
    expect(
      within(dialog).getByRole('radio', { name: /Tzolk'in, Haab and Calendar Round/ }),
    ).not.toBeChecked();
    await within(dialog).findByRole('img', { name: /Mesoamerican birth day/ });
    expect(exports()[0]?.body).toMatchObject({ chart: 'mesoamerican-birth', preview: true });
    // The tab publishes its detail even while it is a table, so the file is the detail the person last chose.
    expect(exports()[0]?.body.options).toEqual({ density: 'labelled' });
    const leaves = within(dialog).getByText(/^The birth date as calendar positions/);
    expect(leaves).toHaveTextContent('the Long Count');
    expect(leaves).toHaveTextContent('the Dreamspell count');
    expect(leaves).toHaveTextContent('No place name.');
    expect(within(dialog).queryByText(/Ascendant/)).toBeNull();
    // No choice of the picture is greyed out for a place: there is none in it.
    expect(within(dialog).queryByText(/drawn from the Ascendant/)).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it('sends the detail the page shows, and nothing else of the page', async () => {
    const { user, open, exports } = await setup({ tab: 'mesoamerican' });
    await user.click(within(panel()).getByRole('radio', { name: 'Picture and table' }));
    await user.click(within(panel()).getByRole('radio', { name: 'Every detail' }));
    const dialog = await open();
    await within(dialog).findByRole('img');
    expect(exports()[0]?.body).toMatchObject({
      chart: 'mesoamerican-birth',
      options: { density: 'full' },
    });
    expect(Object.keys(exports()[0]?.body.options ?? {})).toEqual(['density']);
  });

  it.each([
    ['CHART_SYSTEM_OFF', /The Mesoamerican calendars are switched off in Settings\./],
    ['CHART_NOT_COMPUTABLE', /cannot be calculated right now/],
  ] as const)('%s is plain words, and nothing is saved', async (finding, words) => {
    const { open } = await setup({
      tab: 'mesoamerican',
      handler: () => {
        throw refusal(finding);
      },
    });
    const dialog = await open();
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(words);
    expect(within(dialog).getByRole('button', { name: 'Download SVG' })).toBeDisabled();
  });
});

describe('the Feng Shui dialog', () => {
  it('offers the compass and the plate, opens on the compass, says what leaves (no place) and sends the kind and the defaults of a table', async () => {
    const { open, exports } = await setup({ tab: 'feng-shui' });
    const dialog = await open();
    const mansions = within(dialog).getByRole('radio', {
      name: 'Feng Shui, Eight Mansions compass',
    });
    const plate = within(dialog).getByRole('radio', { name: 'Feng Shui, Flying Stars plate' });
    expect(mansions).toBeChecked();
    expect(plate).not.toBeChecked();
    expect(mansions).toBeEnabled();
    expect(plate).toBeEnabled();
    await within(dialog).findByRole('img', { name: /Feng Shui, Eight Mansions compass/ });
    expect(exports()[0]?.body).toMatchObject({ chart: 'fengshui-mansions', preview: true });
    expect(exports()[0]?.body.options).toEqual({});
    expect(
      within(dialog).getByText(/^The Kua number and the eight mansion names/),
    ).toHaveTextContent('No place name.');
    expect(await axeViolations()).toEqual([]);
  });

  it('sends what the page shows: the detail and which end is at the top for the compass, and the plate drawn as well for the plate', async () => {
    const { user, open, exports } = await setup({ tab: 'feng-shui' });
    await user.click(within(panel()).getByRole('radio', { name: 'Picture and table' }));
    await user.click(within(panel()).getByRole('radio', { name: 'North at the top' }));
    await user.click(within(panel()).getByRole('radio', { name: 'Every detail' }));
    await user.click(within(panel()).getByRole('radio', { name: 'Annual' }));
    const dialog = await open();
    expect(
      within(dialog).getByRole('radio', { name: 'Feng Shui, Eight Mansions compass' }),
    ).toBeChecked();
    await within(dialog).findByRole('img');
    expect(exports()[0]?.body).toMatchObject({
      chart: 'fengshui-mansions',
      options: { density: 'full', orientation: 'north_up' },
    });
    // The compass takes no plate: the key is not sent for it.
    expect(Object.keys(exports()[0]?.body.options ?? {}).sort()).toEqual([
      'density',
      'orientation',
    ]);
    await user.click(within(dialog).getByRole('radio', { name: 'Feng Shui, Flying Stars plate' }));
    await waitFor(() => expect(exports()).toHaveLength(2));
    expect(exports()[1]?.body).toMatchObject({
      chart: 'fengshui-plate',
      options: { density: 'full', orientation: 'north_up', plate: 'annual' },
    });
    // Only words of the closed lists: no string of the page is sent.
    for (const call of exports()) {
      const o = call.body.options as Record<string, string>;
      expect(['glyphs', 'labelled', 'full']).toContain(o.density);
      expect(['south_up', 'north_up']).toContain(o.orientation);
      if (o.plate !== undefined) expect(['natal', 'annual', 'monthly']).toContain(o.plate);
    }
  });

  it('sends only words of a closed set, the new kinds and option values among them, and never a string of the page or the person', async () => {
    const { user, open, exports } = await setup({ tab: 'feng-shui' });
    await user.click(within(panel()).getByRole('radio', { name: 'Picture and table' }));
    await user.click(within(panel()).getByRole('radio', { name: 'North at the top' }));
    await user.click(within(panel()).getByRole('radio', { name: 'Monthly' }));
    const dialog = await open();
    await user.click(within(dialog).getByRole('radio', { name: 'Feng Shui, Flying Stars plate' }));
    const download = within(dialog).getByRole('button', { name: 'Download SVG' });
    await waitFor(() => expect(download).toBeEnabled());
    await user.click(download);
    await waitFor(() => expect(exports().some((c) => c.body.preview === false)).toBe(true));
    const closed = new Set([
      'mesoamerican-birth',
      'fengshui-mansions',
      'fengshui-plate',
      'svg',
      'light',
      'dark',
      'print',
      'minimal',
      'label',
      'full',
      'en',
      'zh-CN',
      'zh-TW',
      'glyphs',
      'labelled',
      'south_up',
      'north_up',
      'natal',
      'annual',
      'monthly',
    ]);
    const strings = (v: unknown): string[] =>
      typeof v === 'string'
        ? [v]
        : v && typeof v === 'object'
          ? Object.values(v).flatMap(strings)
          : [];
    for (const call of exports()) {
      expect(JSON.stringify(call.body)).not.toContain('Ada Nobody');
      for (const w of strings(call.body))
        expect(closed.has(w) || /^\d{4}-\d{2}-\d{2}$/.test(w), w).toBe(true);
    }
    // The request is one the route's own schema takes.
    for (const call of exports()) expect(ChartExportBody.safeParse(call.body).success).toBe(true);
  });

  it('greys out the compass with its reason for a property (no Kua number), even while the page is a table, and opens on the plate', async () => {
    const { open, exports } = await setup({
      tab: 'feng-shui',
      payload: fengShuiPropertyPayloadFixture(),
    });
    const dialog = await open();
    const compass = within(dialog).getByRole('radio', {
      name: 'Feng Shui, Eight Mansions compass',
    });
    const plate = within(dialog).getByRole('radio', { name: 'Feng Shui, Flying Stars plate' });
    expect(compass).toBeDisabled();
    expect(compass).not.toBeChecked();
    expect(plate).toBeEnabled();
    expect(plate).toBeChecked();
    expect(compass).toHaveAccessibleDescription(
      expect.stringContaining('The compass is drawn from the Kua number'),
    );
    // The Vedic reason (the birth place) is not borrowed for it.
    expect(within(dialog).queryByText(/drawn from the Ascendant/)).toBeNull();
    await within(dialog).findByRole('img');
    expect(exports()[0]?.body).toMatchObject({ chart: 'fengshui-plate' });
    expect(exports().every((c) => c.body.chart === 'fengshui-plate')).toBe(true);
    expect(await axeViolations()).toEqual([]);
  });

  it('greys out the plate with its reason for a chart with no facing and no typed year, and keeps the compass', async () => {
    const p = fengShuiPayloadFixture();
    p.flying_stars = { status: 'unavailable', reason: 'facing_missing' };
    p.annual = { status: 'unavailable', reason: 'target_required' };
    const { open, exports } = await setup({ tab: 'feng-shui', payload: p });
    const dialog = await open();
    const plate = within(dialog).getByRole('radio', { name: 'Feng Shui, Flying Stars plate' });
    expect(plate).toBeDisabled();
    expect(plate).toHaveAccessibleDescription(
      expect.stringContaining('The plate is drawn from the facing of a property'),
    );
    expect(
      within(dialog).getByRole('radio', { name: 'Feng Shui, Eight Mansions compass' }),
    ).toBeChecked();
    await within(dialog).findByRole('img');
    expect(exports()[0]?.body).toMatchObject({ chart: 'fengshui-mansions' });
  });

  it('opens on the plate when the page draws only the plate (a property has no Kua number)', async () => {
    const { user, open, exports } = await setup({
      tab: 'feng-shui',
      payload: fengShuiPropertyPayloadFixture(),
    });
    await user.click(within(panel()).getByRole('radio', { name: 'Picture and table' }));
    const dialog = await open();
    expect(
      within(dialog).getByRole('radio', { name: 'Feng Shui, Flying Stars plate' }),
    ).toBeChecked();
    await within(dialog).findByRole('img');
    expect(exports()[0]?.body).toMatchObject({
      chart: 'fengshui-plate',
      options: { density: 'labelled', orientation: 'south_up', plate: 'natal' },
    });
  });

  it('says the same plate that the page draws when it was chosen and the chart still holds it (the monthly one)', async () => {
    const { user, open, exports } = await setup({
      tab: 'feng-shui',
      payload: fengShuiPayloadFixture(),
    });
    await user.click(within(panel()).getByRole('radio', { name: 'Picture and table' }));
    await user.click(within(panel()).getByRole('radio', { name: 'Monthly' }));
    const dialog = await open();
    await user.click(within(dialog).getByRole('radio', { name: 'Feng Shui, Flying Stars plate' }));
    await waitFor(() => expect(exports().at(-1)?.body.chart).toBe('fengshui-plate'));
    expect(exports().at(-1)?.body).toMatchObject({
      chart: 'fengshui-plate',
      options: { plate: 'monthly' },
    });
  });

  it.each([
    ['CHART_SYSTEM_OFF', /Feng Shui is switched off in Settings\./],
    ['CHART_NOT_COMPUTABLE', /cannot be calculated right now/],
  ] as const)('%s is plain words, and nothing is saved', async (finding, words) => {
    const { open } = await setup({
      tab: 'feng-shui',
      handler: () => {
        throw refusal(finding);
      },
    });
    const dialog = await open();
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(words);
    expect(within(dialog).getByRole('button', { name: 'Download SVG' })).toBeDisabled();
  });
});
