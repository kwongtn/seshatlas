// "Save as a picture" on the Vedic tab (MM.5f): two pictures (the North and South Indian squares) through the one existing route. The
// North chart is drawn from the Ascendant: while there is none (no birth place recorded) or the place may not leave under the
// redaction settings it is greyed out WITH its reason and its fixes, and the dialog opens on South; the dialog opens on the layout
// the page shows; only bounded choices are sent (the kind and the detail, no layout option); the refusals the route may answer
// (`CHART_NEEDS_PLACE`, `CHART_SYSTEM_OFF`) are plain words with their fix. The probe chart of the 5a status 7.4 (computed, not a published value).
import { AppError, type ChartState, type Settings } from '@seshatlas/core';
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
import EntityCharts from './EntityCharts.svelte';
import { ASOF, ok, vedicEntry, vedicPayloadFixture } from './test-fixtures.js';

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
};
const answer = () =>
  new Response(SVG, {
    status: 200,
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'content-disposition': 'attachment; filename="seshatlas-vedic-north-2026-11-05-a1b2c3.svg"',
    },
  });
const refusal = (finding: string) =>
  new AppError('VALIDATION_FAILED', { detail: 'x', errors: [{ code: finding, detail: 'x' }] });
const PLACE_HOME: Partial<Settings> = {
  redaction_defaults: { clipboard: 'none', file: 'pseudonymize' },
  redaction_options: { keep_birth_data: true, keep_locations: false, coarsen_dates: null },
};
const without = () => {
  const p = vedicPayloadFixture() as unknown as Record<string, unknown>;
  const gone = { status: 'unavailable', reason: 'location_required' };
  return {
    ...p,
    grahas: (p.grahas as { house: number | null }[]).map((g) => ({ ...g, house: null })),
    lagna: gone,
    houses: gone,
    panchang: { ...(p.panchang as object), vara: gone, day: gone },
  };
};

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

async function setup(
  props: {
    payload?: unknown;
    settings?: Partial<Settings>;
    handler?: (body: ExportBody) => Response | Promise<Response>;
  } = {},
) {
  settingsStore.reset();
  const entry = vedicEntry();
  const states: ChartState[] = [ok('vedic')];
  const entity = entityView({ name: 'Ada Nobody' });
  const api = installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: 'en', ...(props.settings ?? {}) }),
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
  await screen.findByRole('table', { name: 'Grahas' });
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

describe('the Vedic dialog', () => {
  it('offers both layouts, opens on North with its Ascendant, and sends the kind and the detail only', async () => {
    const { open, exports } = await setup();
    const dialog = await open();
    const north = within(dialog).getByRole('radio', { name: 'Vedic, North Indian layout' });
    const south = within(dialog).getByRole('radio', { name: 'Vedic, South Indian layout' });
    expect(north).toBeEnabled();
    expect(north).toBeChecked();
    expect(south).not.toBeChecked();
    await within(dialog).findByRole('img');
    expect(exports()[0]?.body).toMatchObject({
      chart: 'vedic-north',
      preview: true,
      options: { density: 'labelled' },
    });
    // The 'what leaves' list names the chart and the place name that does not leave.
    expect(
      within(dialog).getByText(
        /^The chart as the Ascendant’s sign and the signs of the nine grahas/,
      ),
    ).toHaveTextContent('no place name');
    expect(within(dialog).queryByText(/Midheaven/)).toBeNull();
    expect(
      within(dialog).getByRole('img', { name: /Vedic, North Indian layout/ }),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('opens on the layout the page shows, and only the kind changes with it', async () => {
    const { user, open, exports } = await setup();
    await user.click(screen.getByRole('radio', { name: 'Picture and table' }));
    await user.click(screen.getByRole('radio', { name: 'South Indian (square)' }));
    await user.click(screen.getByRole('radio', { name: 'And whole degrees' }));
    const dialog = await open();
    expect(within(dialog).getByRole('radio', { name: 'Vedic, South Indian layout' })).toBeChecked();
    await within(dialog).findByRole('img');
    expect(exports()[0]?.body).toMatchObject({
      chart: 'vedic-south',
      options: { density: 'full' },
    });
    await user.click(within(dialog).getByRole('radio', { name: 'Vedic, North Indian layout' }));
    await waitFor(() => expect(exports()).toHaveLength(2));
    expect(exports()[1]?.body).toMatchObject({
      chart: 'vedic-north',
      options: { density: 'full' },
    });
    // No layout, no string of the page: the options hold the detail and nothing else.
    for (const call of exports()) expect(Object.keys(call.body.options)).toEqual(['density']);
  });

  it('greys out North while the birth place is missing, says why with the fix, and opens on South', async () => {
    const { open, exports } = await setup({ payload: without() });
    const dialog = await open();
    const north = within(dialog).getByRole('radio', { name: 'Vedic, North Indian layout' });
    expect(north).toBeDisabled();
    expect(north).not.toBeChecked();
    expect(within(dialog).getByRole('radio', { name: 'Vedic, South Indian layout' })).toBeChecked();
    const why = within(dialog).getByText(
      /^The North Indian chart is drawn from the Ascendant, which needs the birth place/,
    );
    expect(north).toHaveAccessibleDescription(
      expect.stringContaining('The North Indian chart is drawn'),
    );
    expect(within(why).getByRole('link', { name: 'Edit the birth place' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    // The place is not the redaction's doing here: no link to the privacy settings.
    expect(within(why).queryByRole('link', { name: /privacy/i })).toBeNull();
    // The Ashtakavarga points are counted from the Ascendant too: greyed with their own sentence, not the North chart's.
    const points = within(dialog).getByRole('radio', { name: 'Vedic, Ashtakavarga points' });
    expect(points).toBeDisabled();
    expect(points).toHaveAccessibleDescription(
      expect.stringContaining('The Ashtakavarga points are counted from the Ascendant'),
    );
    await within(dialog).findByRole('img');
    expect(exports()[0]?.body).toMatchObject({ chart: 'vedic-south' });
    expect(await axeViolations()).toEqual([]);
  });

  it('greys out North when the place may not leave under the redaction settings, with the settings to change', async () => {
    const { open, exports } = await setup({ settings: PLACE_HOME });
    const dialog = await open();
    expect(
      within(dialog).getByRole('radio', { name: 'Vedic, North Indian layout' }),
    ).toBeDisabled();
    expect(within(dialog).getByRole('radio', { name: 'Vedic, South Indian layout' })).toBeChecked();
    const why = within(dialog).getByText(/^The North Indian chart is drawn from the Ascendant/);
    expect(within(why).getAllByRole('link').length).toBeGreaterThanOrEqual(2);
    expect(within(why).queryByRole('link', { name: 'Edit the birth place' })).toBeNull();
    await within(dialog).findByRole('img');
    expect(exports()[0]?.body).toMatchObject({ chart: 'vedic-south' });
  });

  it.each([
    [
      'CHART_NEEDS_PLACE',
      /drawn from the Ascendant, which needs the birth place/,
      'Edit the birth place',
    ],
    ['CHART_SYSTEM_OFF', /The Vedic chart is switched off in Settings\./, null],
  ] as const)(
    '%s is plain words, with its fix, and nothing is saved',
    async (finding, words, fix) => {
      const { open } = await setup({
        handler: () => {
          throw refusal(finding);
        },
      });
      const dialog = await open();
      const alert = await within(dialog).findByRole('alert');
      expect(alert).toHaveTextContent(words);
      if (fix) expect(within(alert).getByRole('link', { name: fix })).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Download SVG' })).toBeDisabled();
    },
  );
});
