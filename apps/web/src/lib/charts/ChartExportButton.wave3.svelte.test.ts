// "Save as a picture" on the five pictures of MM.D wave 3: the Ashtakavarga points (Vedic tab, beside the four before it), the KP sub lord
// table (the first picture of the KP tab, so a dialog with one choice), the Western element and modality grid (beside the wheel), the ring
// of the 24 mountains (the third Feng Shui figure) and the Mesoamerican cycles (beside the birth day), through the one existing route and its
// three gates. Each picture is birth data and takes the chart gate; the dialog sends exactly what the page shows (the detail, for the ring
// the orientation, for the Ashtakavarga the table unless it is the default) and the kind, opens on the picture the page draws, says what
// leaves and answers a refusal in plain words.
import { AppError, type ChartState, type VedicPayload } from '@seshatlas/core';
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
import { mesoamericanEntryOf, mesoamericanPayloadOf, vedicRingPayload } from './cycles-fixtures.js';
import EntityCharts from './EntityCharts.svelte';
import { ASOF, chartsFixture, fengShuiEntry, kpEntry, ok, vedicEntry } from './test-fixtures.js';

polyfillDialog();

/** The western chart of the shared person (ziwei, 八字 and western are the three charts of that fixture). */
async function westernEntry() {
  const found = (await chartsFixture('en')).find((c) => c.provider_id === 'western-astrology');
  if (!found) throw new Error('the western chart of the fixture is missing');
  return found;
}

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

// The seven grahas' points, the Ascendant's and the seven added, as the provider writes the block (a computed fixture, not a published value).
const ASHTAKAVARGA: NonNullable<VedicPayload['ashtakavarga']> = {
  status: 'ok',
  table: 'pvr-form',
  hash: 'abcd',
  contributors: ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'lagna'],
  bav: (['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'] as const).map(
    (target, t) => ({ target, points: Array.from({ length: 12 }, (_, i) => (i + t) % 9) }),
  ),
  lagna: { points: Array.from({ length: 12 }, (_, i) => (i * 3) % 9) },
  sav: Array.from({ length: 12 }, (_, i) => 20 + i),
};

type Tab = 'vedic' | 'kp' | 'western-astrology' | 'feng-shui' | 'mesoamerican';
async function setup(tab: Tab, handler?: (body: ExportBody) => Response | Promise<Response>) {
  settingsStore.reset();
  const entry =
    tab === 'vedic'
      ? vedicEntry({ ...vedicRingPayload(), ashtakavarga: ASHTAKAVARGA })
      : tab === 'kp'
        ? kpEntry()
        : tab === 'western-astrology'
          ? await westernEntry()
          : tab === 'feng-shui'
            ? fengShuiEntry()
            : mesoamericanEntryOf(await mesoamericanPayloadOf('2012-12-21'));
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
    [EXPORT]: ({ body }) => (handler ? handler(body) : answer()),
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
const radios = (dialog: HTMLElement, prefix: string) =>
  within(dialog)
    .getAllByRole('radio')
    .map((r) => r.closest('label')?.textContent?.trim())
    .filter((n) => n?.startsWith(prefix));

describe('the Vedic dialog with the Ashtakavarga points', () => {
  it('offers them as the fifth Vedic picture, says what leaves and sends the kind and the detail only (the seven added is the default)', async () => {
    const { user, open, exports } = await setup('vedic');
    const dialog = await open();
    expect(radios(dialog, 'Vedic')).toEqual([
      'Vedic, North Indian layout',
      'Vedic, South Indian layout',
      'Vedic, dasha periods',
      'Vedic, nakshatra ring',
      'Vedic, Ashtakavarga points',
    ]);
    await user.click(within(dialog).getByRole('radio', { name: 'Vedic, Ashtakavarga points' }));
    await waitFor(() => expect(exports().at(-1)?.body.chart).toBe('vedic-ashtakavarga'));
    expect(exports().at(-1)?.body).toMatchObject({
      preview: true,
      options: { density: 'labelled' },
    });
    expect(Object.keys(exports().at(-1)?.body.options ?? {})).toEqual(['density']);
    expect(
      within(dialog).getByText(
        /^The number of points of one Ashtakavarga table in each of the twelve signs/,
      ),
    ).toHaveTextContent('No place name.');
    expect(await axeViolations()).toEqual([]);
  });

  it('opens on the picture the page shows, with its detail and the table it draws', async () => {
    const { user, open, exports } = await setup('vedic');
    await user.click(within(panel()).getByRole('radio', { name: 'Picture and table' }));
    await user.click(within(panel()).getByRole('radio', { name: 'Ashtakavarga points' }));
    await user.click(within(panel()).getByRole('radio', { name: 'Every detail' }));
    await user.selectOptions(
      within(panel()).getByRole('combobox', { name: 'Table drawn' }),
      'jupiter',
    );
    const dialog = await open();
    expect(within(dialog).getByRole('radio', { name: 'Vedic, Ashtakavarga points' })).toBeChecked();
    await within(dialog).findByRole('img', { name: /Vedic, Ashtakavarga points/ });
    expect(exports()[0]?.body).toMatchObject({
      chart: 'vedic-ashtakavarga',
      preview: true,
      options: { density: 'full', table: 'jupiter' },
    });
  });

  it('does not send the table to the squares or the dasha, whatever the page has chosen', async () => {
    const { user, open, exports } = await setup('vedic');
    await user.click(within(panel()).getByRole('radio', { name: 'Picture and table' }));
    await user.click(within(panel()).getByRole('radio', { name: 'Ashtakavarga points' }));
    await user.selectOptions(
      within(panel()).getByRole('combobox', { name: 'Table drawn' }),
      'moon',
    );
    const dialog = await open();
    await user.click(within(dialog).getByRole('radio', { name: 'Vedic, dasha periods' }));
    await waitFor(() => expect(exports().at(-1)?.body.chart).toBe('vedic-dasha'));
    expect(exports().at(-1)?.body.options).toEqual({ density: 'labelled' });
  });
});

describe('the KP dialog', () => {
  it('has one picture, so no choice to make; it says what leaves and sends the kind and the detail the tab shows', async () => {
    const { user, open, exports } = await setup('kp');
    await user.click(within(panel()).getByRole('radio', { name: 'Picture and table' }));
    await user.click(within(panel()).getByRole('radio', { name: 'Every detail' }));
    const dialog = await open();
    expect(within(dialog).queryByRole('radio', { name: 'KP, sub lord table' })).toBeNull();
    await within(dialog).findByRole('img', { name: /KP, sub lord table/ });
    expect(exports()[0]?.body).toMatchObject({
      chart: 'kp-sublords',
      preview: true,
      options: { density: 'full' },
    });
    expect(Object.keys(exports()[0]?.body.options ?? {})).toEqual(['density']);
    expect(within(dialog).getByText(/^The sidereal zodiac as twelve rows/)).toHaveTextContent(
      'No place name.',
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('sends the detail the person last chose even while the tab is a table', async () => {
    const { open, exports } = await setup('kp');
    const dialog = await open();
    await within(dialog).findByRole('img');
    expect(exports()[0]?.body).toMatchObject({
      chart: 'kp-sublords',
      options: { density: 'labelled' },
    });
  });

  it.each([
    ['CHART_SYSTEM_OFF', /KP is switched off in Settings\./],
    ['CHART_NOT_COMPUTABLE', /cannot be calculated right now/],
  ] as const)('%s is plain words, and nothing is saved', async (finding, words) => {
    const { open } = await setup('kp', () => {
      throw refusal(finding);
    });
    const dialog = await open();
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(words);
    expect(within(dialog).getByRole('button', { name: 'Download SVG' })).toBeDisabled();
  });
});

describe('the Western dialog with the element and modality grid', () => {
  it('offers the wheel and the grid, opens on the wheel, and on the grid when the page shows it', async () => {
    const { user, open, exports } = await setup('western-astrology');
    let dialog = await open();
    expect(radios(dialog, 'Western')).toEqual([
      'Western wheel',
      'Western, elements and modalities',
    ]);
    expect(within(dialog).getByRole('radio', { name: 'Western wheel' })).toBeChecked();
    await waitFor(() => expect(exports().at(-1)?.body.chart).toBe('western'));
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(within(panel()).getByRole('radio', { name: 'Elements and modalities' }));
    await user.click(within(panel()).getByRole('radio', { name: 'Every detail' }));
    dialog = await open();
    expect(
      within(dialog).getByRole('radio', { name: 'Western, elements and modalities' }),
    ).toBeChecked();
    await waitFor(() => expect(exports().at(-1)?.body.chart).toBe('western-counts'));
    expect(exports().at(-1)?.body).toMatchObject({ preview: true, options: { density: 'full' } });
    expect(Object.keys(exports().at(-1)?.body.options ?? {})).toEqual(['density']);
    expect(
      within(dialog).getByText(/^The number of natal bodies in each element and each modality/),
    ).toHaveTextContent('No place name.');
  });

  it('sends the wheel its own options and the grid only the detail', async () => {
    const { user, open, exports } = await setup('western-astrology');
    const dialog = await open();
    await waitFor(() => expect(exports().at(-1)?.body.chart).toBe('western'));
    expect(Object.keys(exports().at(-1)?.body.options ?? {}).sort()).toEqual(['density', 'layers']);
    await user.click(
      within(dialog).getByRole('radio', { name: 'Western, elements and modalities' }),
    );
    await waitFor(() => expect(exports().at(-1)?.body.chart).toBe('western-counts'));
    expect(exports().at(-1)?.body.options).toEqual({});
  });
});

describe('the Feng Shui dialog with the ring of the 24 mountains', () => {
  it('offers it as the third figure, says what leaves and sends the detail and the orientation, no plate', async () => {
    const { user, open, exports } = await setup('feng-shui');
    await user.click(within(panel()).getByRole('radio', { name: 'Picture and table' }));
    await user.click(within(panel()).getByRole('radio', { name: 'North at the top' }));
    const dialog = await open();
    expect(radios(dialog, 'Feng Shui')).toEqual([
      'Feng Shui, Eight Mansions compass',
      'Feng Shui, Flying Stars plate',
      'Feng Shui, twenty-four mountains and the facing',
    ]);
    await user.click(
      within(dialog).getByRole('radio', {
        name: 'Feng Shui, twenty-four mountains and the facing',
      }),
    );
    await waitFor(() => expect(exports().at(-1)?.body.chart).toBe('fengshui-facing'));
    expect(exports().at(-1)?.body).toMatchObject({
      preview: true,
      options: { density: 'labelled', orientation: 'north_up' },
    });
    expect(Object.keys(exports().at(-1)?.body.options ?? {}).sort()).toEqual([
      'density',
      'orientation',
    ]);
    expect(
      within(dialog).getByText(/^The twenty-four mountains, the bearing of the facing/),
    ).toHaveTextContent('No place name.');
    // A typed state is a file too: nothing of the three is greyed out for a chart that has a facing or not.
    expect(
      within(dialog).getByRole('radio', {
        name: 'Feng Shui, twenty-four mountains and the facing',
      }),
    ).toBeEnabled();
  });
});

describe('the Mesoamerican dialog with the cycles', () => {
  it('offers the birth day and the cycles, opens on the one the page shows, and sends the detail only', async () => {
    const { user, open, exports } = await setup('mesoamerican');
    let dialog = await open();
    expect(radios(dialog, 'Mesoamerican')).toEqual([
      'Mesoamerican birth day',
      "Mesoamerican, Tzolk'in, Haab and Calendar Round",
    ]);
    expect(within(dialog).getByRole('radio', { name: 'Mesoamerican birth day' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(within(panel()).getByRole('radio', { name: 'Picture and table' }));
    await user.click(
      within(panel()).getByRole('radio', { name: "Tzolk'in, Haab and Calendar Round" }),
    );
    await user.click(within(panel()).getByRole('radio', { name: 'Every detail' }));
    dialog = await open();
    expect(
      within(dialog).getByRole('radio', {
        name: "Mesoamerican, Tzolk'in, Haab and Calendar Round",
      }),
    ).toBeChecked();
    await waitFor(() => expect(exports().at(-1)?.body.chart).toBe('mesoamerican-cycles'));
    expect(exports().at(-1)?.body).toMatchObject({ preview: true, options: { density: 'full' } });
    expect(Object.keys(exports().at(-1)?.body.options ?? {})).toEqual(['density']);
    expect(
      within(dialog).getByText(/^The position of the date among the 260 of the Tzolk'in/),
    ).toHaveTextContent('No place name.');
    expect(await axeViolations()).toEqual([]);
  });
});
