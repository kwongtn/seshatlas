// The division of the two Vedic squares in the Vedic tab (MM.D V-3): a Division select in the controls that lists only the divisions the payload's
// `vargas` block holds (d1, the birth chart, first) and is not there while the block is off (a sentence says how to switch it on); the choice is
// remembered on this device like the layout; the picture, its table twin, the Save dialog (the option `division`) and the print address follow it.
// A remembered choice counts only while the select lists it; an address asks for exactly the division it names, and one the payload does not hold
// is a sentence saying why, never the birth chart in its place. The payload is the probe fixture with a made-up block (not a calculation).
import type { ChartState, VedicPayload } from '@seshatlas/core';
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
import VedicChart from './VedicChart.svelte';

polyfillDialog();

const NINE = [
  'sun',
  'moon',
  'mars',
  'mercury',
  'jupiter',
  'venus',
  'saturn',
  'rahu',
  'ketu',
] as const;
const SIGNS = [
  'mesha',
  'vrishabha',
  'mithuna',
  'karka',
  'simha',
  'kanya',
  'tula',
  'vrischika',
  'dhanu',
  'makara',
  'kumbha',
  'meena',
] as const;
const NAMES = [
  'Mesha',
  'Vrishabha',
  'Mithuna',
  'Karka',
  'Simha',
  'Kanya',
  'Tula',
  'Vrischika',
  'Dhanu',
  'Makara',
  'Kumbha',
  'Meena',
];
/** D9 puts the nine grahas in nine signs by their order, from the sign of the Ascendant row 3 on; D4 shifts them by one. */
const row = (varga: number, shift: number, lagna: string | null) => ({
  varga,
  lagna,
  grahas: Object.fromEntries(NINE.map((g, i) => [g, SIGNS[(i + shift) % 12]])),
});
const BLOCK = {
  status: 'ok',
  set: 'shodasavarga',
  rules: 'bphs',
  lagna: { status: 'ok' },
  rows: [row(1, 0, 'mesha'), row(4, 1, 'vrishabha'), row(9, 2, 'karka')],
};
const EXPORT = 'POST /api/entities/:id/charts/export' as const;
type ExportBody = { chart: string; preview?: boolean; options: Record<string, unknown> };
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>t</title><rect width="10" height="10" fill="#ffffff"/></svg>';

type Over = { block?: unknown; noPlace?: boolean };
/** The probe payload with the block (or without it, or with the place missing). */
function payloadOf(over: Over = {}) {
  const p = vedicPayloadFixture() as unknown as Record<string, unknown>;
  const labels = {
    ...(p.labels as object),
    vargas: { '1': 'Rashi', '4': 'Chaturthamsa', '9': 'Navamsa' },
  };
  const gone = { status: 'unavailable', reason: 'location_required' };
  const base = over.noPlace
    ? {
        ...p,
        grahas: (p.grahas as { house: number | null }[]).map((g) => ({ ...g, house: null })),
        lagna: gone,
        houses: gone,
      }
    : p;
  const block =
    'block' in over
      ? over.block
      : over.noPlace
        ? {
            ...BLOCK,
            lagna: gone,
            rows: BLOCK.rows.map((r) => ({ ...r, lagna: null })),
          }
        : BLOCK;
  return {
    ...base,
    labels,
    ...(block === undefined ? {} : { vargas: block }),
  } as unknown as VedicPayload;
}

async function mount(over: Over & { locale?: 'en' | 'zh-CN' | 'zh-TW' } = {}) {
  settingsStore.reset();
  const entry = vedicEntry();
  const states: ChartState[] = [ok('vedic')];
  const entity = entityView({ name: 'Ada Nobody' });
  const api = installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: over.locale ?? 'en' }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts: [{ ...entry, payload: payloadOf(over) }],
    }),
    'GET /api/methods': () => ({ items: [] }),
    [EXPORT]: () =>
      new Response(SVG, {
        status: 200,
        headers: {
          'content-type': 'image/svg+xml; charset=utf-8',
          'content-disposition':
            'attachment; filename="seshatlas-vedic-north-2026-11-05-a1b2c3.svg"',
        },
      }),
  });
  await settingsStore.load();
  const view = render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await waitFor(() => expect(document.querySelector('[data-section="grahas"]')).not.toBeNull());
  return {
    view,
    exports: () => api.callsTo(EXPORT).map((c) => c.input as { body: ExportBody }),
  };
}

const panel = () => screen.getByRole('tabpanel');
const choose = async (label: string) =>
  userEvent.setup().click(within(panel()).getByRole('radio', { name: label }));
const division = () => within(panel()).queryByRole('combobox', { name: 'Division' });
const pick = async (value: string) =>
  userEvent.setup().selectOptions(division() as HTMLElement, value);
const marks = () => within(panel()).queryAllByRole('button', { name: /^(House|Sign) \d+,/ });
const figcaption = () => panel().querySelector('figcaption')?.textContent ?? '';
const svgFace = () =>
  [...(panel().querySelectorAll('svg.scene text') ?? [])].map((n) => n.textContent ?? '');

beforeEach(() => {
  localStorage.clear();
  session.set(loggedIn);
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:test/${++n}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await setUiLocale('en');
  session.reset();
});

describe('the select', () => {
  it('lists only the divisions the payload holds, d1 first, named as the payload names them', async () => {
    await mount();
    await choose('Picture and table');
    const select = division() as HTMLElement;
    expect(select).not.toBeNull();
    expect([...select.querySelectorAll('option')].map((o) => o.textContent)).toEqual([
      'D1, Rashi',
      'D4, Chaturthamsa',
      'D9, Navamsa',
    ]);
    expect((select as HTMLSelectElement).value).toBe('d1');
  });

  it('is only on the two squares (the dasha bars and the nakshatra ring have none) and only in the picture view', async () => {
    await mount();
    expect(division()).toBeNull();
    await choose('Picture and table');
    expect(division()).not.toBeNull();
    await choose('Dasha periods (bars)');
    expect(division()).toBeNull();
    await choose('Nakshatra ring');
    expect(division()).toBeNull();
  });

  it('is not there while the block is off, and a sentence says how to switch it on, with the link to the settings', async () => {
    await mount({ block: undefined });
    await choose('Picture and table');
    expect(division()).toBeNull();
    const note = within(panel()).getByText(/^The divisional charts are switched off/);
    expect(note).toHaveTextContent('Switch them on in the chart settings');
    expect(within(note.closest('p') as HTMLElement).getByRole('link')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/settings#charts$/),
    );
  });

  it('is not there either when the pack has no table, and the existing sentence says so', async () => {
    await mount({ block: { status: 'unavailable', reason: 'not_in_pack' } });
    await choose('Picture and table');
    expect(division()).toBeNull();
    expect(within(panel()).getAllByText(/has no divisional-chart table/).length).toBeGreaterThan(0);
  });
});

describe('the picture and its table twin follow the division', () => {
  it('draws D9 in the boxes of the block: the caption names it, each box holds the grahas of its row, and the twin table lists the same', async () => {
    await mount();
    await choose('Picture and table');
    await choose('South Indian (square)');
    const before = svgFace();
    await pick('d9');
    expect(figcaption()).toMatch(/^Division D9, Navamsa\. South Indian chart/);
    // The line itself is in the file (the scene's background layer, which the page does not draw: the caption above says it); the title has it.
    expect(panel().querySelector('svg.scene title')?.textContent).toContain('Division D9, Navamsa');
    expect(svgFace()).not.toEqual(before);
    // The D9 row puts the grahas two signs on: the Sun in Mithuna (the third box), the Moon with the Ascendant in Karka.
    expect(marks()[2]).toHaveAccessibleName('Sign 3, Mithuna: Sun');
    expect(marks()[0]).toHaveAccessibleName('Sign 1, Mesha: no grahas');
    expect(marks()[3]).toHaveAccessibleName('Sign 4, Karka: Ascendant, Moon');
    expect(marks()[10]).toHaveAccessibleName('Sign 11, Kumbha: Ketu');
    // The table twin of the division, above the birth chart's own.
    const table = within(panel()).getByRole('table', { name: 'Division D9, Navamsa' });
    const rows = [...table.querySelectorAll('tbody tr')].map((r) =>
      [...r.children].map((c) => c.textContent?.trim()),
    );
    expect(rows[0]).toEqual(['Ascendant', 'Karka']);
    expect(rows.slice(1).map((r) => r[1])).toEqual(
      NINE.map((_, i) => NAMES[(i + 2) % 12] as string),
    );
    expect(within(panel()).getByRole('table', { name: 'Grahas' })).toBeInTheDocument();
    // The skip link leads to the division's own table.
    const twin = table.closest('[data-section="division"]') as HTMLElement;
    expect(panel().querySelector(`a[href="#${twin.id}"]`)).not.toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it("turns the North houses with the division's own Ascendant: house 1 is the sign of its lagna", async () => {
    await mount();
    await choose('Picture and table');
    await pick('d9');
    // D9's Ascendant is Karka, sign 4: the first house of the picture is sign 4.
    expect(marks()[0]).toHaveAccessibleName(/^House 1, sign 4, Karka: Ascendant/);
    expect(figcaption()).toMatch(/^Division D9, Navamsa\. North Indian chart/);
  });

  it('d1 is the birth chart: the same picture as with no block at all', async () => {
    const withBlock = await mount();
    await choose('Picture and table');
    const same = (h: string | undefined) => h?.replace(/c\d+/g, 'c');
    const a = same(panel().querySelector('svg.scene')?.innerHTML);
    withBlock.view.unmount();
    localStorage.clear();
    await mount({ block: undefined });
    await choose('Picture and table');
    expect(same(panel().querySelector('svg.scene')?.innerHTML)).toBe(a);
    expect(figcaption()).not.toMatch(/^Division/);
    expect(within(panel()).queryByRole('table', { name: /^Division/ })).toBeNull();
  });

  it('is remembered on this device with the layout, and comes back after a reload', async () => {
    const first = await mount();
    await choose('Picture and table');
    await pick('d4');
    expect(localStorage.getItem('seshatlas.charts.vedic.division')).toBe('d4');
    first.view.unmount();
    await mount();
    expect((division() as HTMLSelectElement).value).toBe('d4');
    expect(figcaption()).toMatch(/^Division D4, Chaturthamsa\./);
  });

  it('without the place: North says why and offers the place, South is drawn without an Ascendant mark, the twin has a dash for it', async () => {
    await mount({ noPlace: true });
    await choose('Picture and table');
    await pick('d9');
    expect(marks()).toHaveLength(0);
    expect(within(panel()).getByText(/drawn from the Ascendant/)).toBeInTheDocument();
    expect(within(panel()).getByRole('link', { name: 'Edit the birth place' })).toBeInTheDocument();
    await choose('South Indian (square)');
    expect(marks()).toHaveLength(12);
    expect(svgFace()).not.toContain('Asc');
    const table = within(panel()).getByRole('table', { name: 'Division D9, Navamsa' });
    expect(within(table).getByRole('row', { name: /Ascendant/ })).toHaveTextContent('-');
  });

  it('says the words in Simplified and Traditional Chinese', async () => {
    await mount({ locale: 'zh-CN' });
    await setUiLocale('zh-CN');
    await choose('图加表格');
    const select = within(panel()).getByRole('combobox', { name: '分盘' });
    await userEvent.setup().selectOptions(select, 'd9');
    expect(figcaption()).toMatch(/^分盘 D9, Navamsa\. /);
    expect(await axeViolations()).toEqual([]);
  });
});

describe('a remembered division the select does not list is not a trap', () => {
  it('a set that no longer holds d16 leaves the birth chart, and the select is still usable', async () => {
    localStorage.setItem('seshatlas.charts.vedic.division', 'd16');
    localStorage.setItem('seshatlas.charts.vedic.view', 'picture');
    await mount();
    const select = division() as HTMLSelectElement;
    expect(select.value).toBe('d1');
    expect(figcaption()).not.toMatch(/^Division/);
    expect(marks()).toHaveLength(12);
    await pick('d9');
    expect(figcaption()).toMatch(/^Division D9/);
  });

  it('the block switched off after d9 was remembered: the birth chart is drawn, the sentence is there, and nothing is stuck', async () => {
    localStorage.setItem('seshatlas.charts.vedic.division', 'd9');
    localStorage.setItem('seshatlas.charts.vedic.view', 'picture');
    await mount({ block: undefined });
    expect(division()).toBeNull();
    expect(figcaption()).not.toMatch(/^Division/);
    expect(marks()).toHaveLength(12);
    expect(
      within(panel()).getByText(/^The divisional charts are switched off/),
    ).toBeInTheDocument();
  });
});

describe('the print view takes exactly the division the address names', () => {
  const show = (
    props: { division: 'd9' | 'd16' | 'd4'; layout?: 'north' | 'south' },
    over: Over = {},
  ) =>
    render(VedicChart, {
      payload: payloadOf(over),
      print: true,
      birthHref: '',
      layout: props.layout ?? 'north',
      division: props.division,
    });

  it('draws the division', () => {
    show({ division: 'd9' });
    expect(document.querySelector('figcaption')?.textContent).toMatch(/^Division D9, Navamsa\./);
    expect(within(document.body).queryByRole('combobox')).toBeNull();
  });

  it('says why when the payload does not hold it (the block is off, or the set lacks it), never the birth chart in its place', () => {
    show({ division: 'd16' });
    expect(document.querySelector('svg.scene')).toBeNull();
    expect(
      within(document.body).getByText(/^The set of divisions in use does not hold this division/),
    ).toBeInTheDocument();
  });

  it('the block off: the sentence that says it is off', () => {
    show({ division: 'd9' }, { block: undefined });
    expect(document.querySelector('svg.scene')).toBeNull();
    expect(
      within(document.body).getByText(/^The divisional charts are switched off/),
    ).toBeInTheDocument();
  });
});

describe('Save and Print follow the division', () => {
  it('the print address names it (and leaves d1 out), for the squares only', async () => {
    await mount();
    await choose('Picture and table');
    const href = () =>
      within(panel()).getByRole('link', { name: 'Print view' }).getAttribute('href') ?? '';
    expect(href()).not.toContain('division');
    await pick('d9');
    expect(href()).toMatch(/[?&]layout=north&division=d9/);
    await choose('South Indian (square)');
    expect(href()).toMatch(/[?&]layout=south&division=d9/);
    await choose('Nakshatra ring');
    expect(href()).not.toContain('division');
  });

  it('the dialog sends the option with the squares only, d1 as no option, and the preview is drawn again when it changes', async () => {
    const user = userEvent.setup();
    const { exports } = await mount();
    await choose('Picture and table');
    await pick('d9');
    await user.click(await screen.findByRole('button', { name: 'Save as a picture' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save this chart as a picture' });
    await within(dialog).findByRole('img');
    expect(exports().at(-1)?.body).toMatchObject({
      chart: 'vedic-north',
      preview: true,
      options: { density: 'labelled', division: 'd9' },
    });
    // The other pictures of the tab never get it.
    await user.click(within(dialog).getByRole('radio', { name: 'Vedic, dasha periods' }));
    await waitFor(() => expect(exports().at(-1)?.body.chart).toBe('vedic-dasha'));
    expect(exports().at(-1)?.body.options).toEqual({ density: 'labelled' });
    await user.click(within(dialog).getByRole('radio', { name: 'Vedic, South Indian layout' }));
    await waitFor(() => expect(exports().at(-1)?.body.chart).toBe('vedic-south'));
    expect(exports().at(-1)?.body.options).toEqual({ density: 'labelled', division: 'd9' });
  });

  it('with d1 the request is what it was before the option existed', async () => {
    const user = userEvent.setup();
    const { exports } = await mount();
    await choose('Picture and table');
    await user.click(await screen.findByRole('button', { name: 'Save as a picture' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save this chart as a picture' });
    await within(dialog).findByRole('img');
    expect(exports().at(-1)?.body.options).toEqual({ density: 'labelled' });
  });
});
