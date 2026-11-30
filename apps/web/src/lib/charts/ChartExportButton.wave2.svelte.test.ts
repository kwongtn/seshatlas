// "Save as a picture" on the four pictures of MM.D wave 2: the dasha bars and the nakshatra ring (Vedic tab, beside the two squares), the
// pinnacles (Numerology) and the Hebrew year, through the one existing route and its three gates. A picture is birth data and takes the
// chart gate; none of the four reads the place in the dialog (the dasha and the ring are place-free, the Hebrew sunset rule is the server's
// to refuse). The dialog sends exactly what the page shows (the detail, the only option of each) and the kind, opens on the picture the
// page draws, and says what leaves.
import type { ChartState } from '@seshatlas/core';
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
import { hebrewEntryOf, hebrewPayloadOf, vedicRingPayload } from './cycles-fixtures.js';
import EntityCharts from './EntityCharts.svelte';
import { ASOF, numerologyEntry, ok, vedicEntry } from './test-fixtures.js';

polyfillDialog();

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>t</title><rect width="10" height="10" fill="#ffffff"/></svg>';
const EXPORT = 'POST /api/entities/:id/charts/export' as const;
type ExportBody = {
  chart: string;
  header: string;
  preview?: boolean | undefined;
  options: Record<string, unknown>;
};
const answer = () =>
  new Response(SVG, {
    status: 200,
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'content-disposition': 'attachment; filename="seshatlas-picture-2026-11-05-a1b2c3.svg"',
    },
  });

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

type Tab = 'vedic' | 'numerology' | 'hebrew';
async function setup(tab: Tab) {
  settingsStore.reset();
  const entry =
    tab === 'vedic'
      ? vedicEntry(vedicRingPayload())
      : tab === 'numerology'
        ? numerologyEntry()
        : hebrewEntryOf(await hebrewPayloadOf('2026-04-14'));
  const states: ChartState[] = [ok(tab)];
  const entity = entityView({ name: 'Ada Nobody' });
  const api = installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: 'en' }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts: [entry],
    }),
    'GET /api/methods': () => ({ items: [] }),
    [EXPORT]: () => answer(),
  });
  await settingsStore.load();
  render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
  await screen.findByRole('tabpanel');
  await waitFor(() =>
    expect(within(screen.getByRole('tabpanel')).getAllByRole('table').length).toBeGreaterThan(0),
  );
  const user = userEvent.setup();
  return {
    user,
    exports: () => api.callsTo(EXPORT).map((c) => c.input as { body: ExportBody }),
    open: async () => {
      await user.click(await screen.findByRole('button', { name: 'Save as a picture' }));
      return screen.findByRole('dialog', { name: 'Save this chart as a picture' });
    },
  };
}
const panel = () => screen.getByRole('tabpanel');

describe('the Vedic dialog', () => {
  it('offers the two squares, the dasha bars, the nakshatra ring and the Ashtakavarga points, in that order, and sends the kind and the detail only', async () => {
    const { user, open, exports } = await setup('vedic');
    const dialog = await open();
    const names = within(dialog)
      .getAllByRole('radio')
      .map((r) => r.closest('label')?.textContent?.trim())
      .filter((n) => n?.startsWith('Vedic'));
    expect(names).toEqual([
      'Vedic, North Indian layout',
      'Vedic, South Indian layout',
      'Vedic, dasha periods',
      'Vedic, nakshatra ring',
      // the fifth picture of the tab, added in MM.D wave 3 (approved flip: the list gains it by addition)
      'Vedic, Ashtakavarga points',
    ]);
    await user.click(within(dialog).getByRole('radio', { name: 'Vedic, dasha periods' }));
    await waitFor(() => expect(exports().at(-1)?.body.chart).toBe('vedic-dasha'));
    expect(exports().at(-1)?.body).toMatchObject({
      preview: true,
      options: { density: 'labelled' },
    });
    expect(
      within(dialog).getByText(/^The lords of the dasha periods with their dates/),
    ).toHaveTextContent('No place name.');
    await user.click(within(dialog).getByRole('radio', { name: 'Vedic, nakshatra ring' }));
    await waitFor(() => expect(exports().at(-1)?.body.chart).toBe('vedic-nakshatra'));
    expect(Object.keys(exports().at(-1)?.body.options ?? {})).toEqual(['density']);
    expect(
      within(dialog).getByText(/^The 27 nakshatra names and the nine grahas/),
    ).toHaveTextContent('No place name.');
    // No choice of the two new pictures is greyed out for a place.
    for (const name of ['Vedic, dasha periods', 'Vedic, nakshatra ring'])
      expect(within(dialog).getByRole('radio', { name })).toBeEnabled();
    expect(await axeViolations()).toEqual([]);
  });

  it('opens on the picture the page shows, with the detail the page shows', async () => {
    const { user, open, exports } = await setup('vedic');
    await user.click(within(panel()).getByRole('radio', { name: 'Picture and table' }));
    await user.click(within(panel()).getByRole('radio', { name: 'Nakshatra ring' }));
    await user.click(within(panel()).getByRole('radio', { name: 'Every detail' }));
    const dialog = await open();
    expect(within(dialog).getByRole('radio', { name: 'Vedic, nakshatra ring' })).toBeChecked();
    await within(dialog).findByRole('img', { name: /Vedic, nakshatra ring/ });
    expect(exports()[0]?.body).toMatchObject({
      chart: 'vedic-nakshatra',
      preview: true,
      options: { density: 'full' },
    });
  });
});

describe.each([
  [
    'numerology',
    'numerology-pinnacles',
    'Numerology, pinnacles and challenges',
    /^The life path number, the four pinnacle numbers/,
  ],
  [
    'hebrew',
    'hebrew-year',
    'Hebrew year and Omer count',
    /^The months of the Hebrew year, the date among them/,
  ],
] as const)('the %s dialog', (tab, kind, name, leaves) => {
  it('offers its one picture (no choice to make), says what leaves and sends the kind and the detail the tab shows', async () => {
    const { user, open, exports } = await setup(tab);
    await user.click(within(panel()).getByRole('radio', { name: 'Picture and table' }));
    await user.click(within(panel()).getByRole('radio', { name: 'Every detail' }));
    const dialog = await open();
    expect(within(dialog).queryByRole('radio', { name })).toBeNull();
    await within(dialog).findByRole('img', { name: new RegExp(name) });
    expect(exports()[0]?.body).toMatchObject({
      chart: kind,
      preview: true,
      options: { density: 'full' },
    });
    expect(Object.keys(exports()[0]?.body.options ?? {})).toEqual(['density']);
    expect(within(dialog).getByText(leaves)).toHaveTextContent('No place name.');
    expect(await axeViolations()).toEqual([]);
  });

  it('sends the detail the person last chose even while the tab is a table', async () => {
    const { open, exports } = await setup(tab);
    const dialog = await open();
    await within(dialog).findByRole('img');
    expect(exports()[0]?.body.options).toEqual({ density: 'labelled' });
  });
});
