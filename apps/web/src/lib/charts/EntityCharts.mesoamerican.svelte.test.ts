// The Mesoamerican calendars tab of the Charts section (MM.3a, SPEC 12.9): it exists only while the server sent a state for it, shows
// the eight blocks and the Dreamspell count from a real core payload (2012-12-21, the Smithsonian NMAI fixture) and the footer, says the exact fix when it is
// blocked, shows the K'iche' name only when the recorded option is on, and, since MM.D, offers the print view and "Save as a picture"
// while the page itself stays a table until "Picture and table" is chosen (copy as text stays; the picture is in
// `MesoamericanChart.pictures.svelte.test.ts`). (`EntityCharts.svelte.test.ts` and `EntityCharts.tabs.svelte.test.ts` cover the rest of the section.)

import { join } from 'node:path';
import {
  type ChartState,
  mesoamericanProvider,
  type ProviderOptions,
  parsePack,
} from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { entityDetail, entityView } from '../entities/test-fixtures.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import EntityCharts from './EntityCharts.svelte';
import { hasPicture } from './export.js';
import { chooseChart, preferredChart } from './last-chart.svelte.js';
import { kindOf, printHref } from './print.js';
import { ASOF, allOk, blocked, chartsFixture, ok } from './test-fixtures.js';

polyfillDialog();

const PACK = join(
  import.meta.dirname,
  '../../../../../packages/packs/methods/mesoamerican-default',
);
const FOOTER = 'Computed by mesoamerican v1. This is a calculation, not an interpretation.';
const TAB = 'Mesoamerican calendars';
const MM_TAB_BLOCKED = `${TAB} (not shown)`;

let chartData: ProviderOptions['chart_data'];
let chartPack: string;
beforeAll(async () => {
  const parsed = parsePack(await readPackDir(PACK));
  if (!parsed.ok) throw new Error('the built-in Mesoamerican pack did not load');
  const m = parsed.packs.find((p) => p.kind === 'method');
  if (m?.kind !== 'method') throw new Error('no method pack');
  chartData = m.data;
  chartPack = `${m.manifest.id}@${m.manifest.version}`;
});

/** The chart entry the server sends for a person born on 2012-12-21 (13.0.0.0.0 under 584283). */
async function entry(opts: ProviderOptions = {}) {
  const payload = await mesoamericanProvider.compute(
    {
      occurred_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      birth: {
        datetime: '2012-12-21T12:00:00+08:00',
        tz: 'Asia/Kuala_Lumpur',
        time_known: 'date_only',
        calendar: 'solar',
      },
    },
    { chart_data: chartData, chart_pack: chartPack, ...opts },
  );
  return {
    ...ok('mesoamerican'),
    provider_version: '1',
    input_hash: 'hash',
    payload: JSON.parse(JSON.stringify(payload)),
    rendered_text: Object.fromEntries(
      (['zh-CN', 'zh-TW', 'en'] as const).map((l) => [l, mesoamericanProvider.render(payload, l)]),
    ),
  };
}

async function mount(
  states: ChartState[],
  over: { opts?: ProviderOptions; builtins?: boolean; locale?: 'en' | 'zh-CN' | 'zh-TW' } = {},
) {
  settingsStore.reset();
  const charts = [
    ...(over.builtins ? structuredClone(await chartsFixture('en')) : []),
    ...(states.some((s) => s.provider_id === 'mesoamerican' && s.status === 'ok')
      ? [await entry(over.opts)]
      : []),
  ];
  const entityForPage = entityView();
  const api = installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: over.locale ?? 'en' }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts,
    }),
    'GET /api/methods': () => ({ items: [] }),
  });
  await settingsStore.load();
  const view = render(EntityCharts, {
    entity: entityForPage,
    consent: entityDetail(entityForPage).consent,
    states,
  });
  await screen.findByRole('tablist');
  return { api, view };
}

const tabs = () => screen.getAllByRole('tab').map((t) => t.textContent?.trim());
const panel = () => screen.getByRole('tabpanel');
const block = (name: string) => within(screen.getByRole('region', { name }));

beforeEach(() => localStorage.clear());
afterEach(async () => {
  await setUiLocale('en');
});

describe('the Mesoamerican tab', () => {
  it('is absent while the server sent no state for it, and is the last tab once it did', async () => {
    const off = await mount(allOk(), { builtins: true });
    expect(tabs()).toHaveLength(3);
    expect(screen.queryByRole('tab', { name: new RegExp(TAB) })).toBeNull();
    off.view.unmount();
    await mount([...allOk(), ok('mesoamerican')], { builtins: true });
    expect(tabs()).toHaveLength(4);
    expect(tabs().at(-1)).toBe(TAB);
  });

  it('shows the eight blocks and the Dreamspell count of 2012-12-21, the calendar-day sentence and the footer', async () => {
    await mount([ok('mesoamerican')]);
    await screen.findByRole('region', { name: 'Long Count' });
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
      'Long Count',
      "Tzolk'in",
      'Haab',
      'Calendar Round',
      'Thirteen-day group',
      'Lord of the Night',
      'Year bearer',
      'Aztec day',
      'Dreamspell count (modern, 1990), not the traditional count', // R-3a4: the ninth section (ADR-0133)
    ]);
    const cell = (name: string, row: string) =>
      within(block(name).getByRole('row', { name: new RegExp(`^${row}`) })).getByRole('cell');
    expect(cell('Long Count', 'Long Count')).toHaveTextContent('13.0.0.0.0');
    expect(cell('Long Count', 'Correlation')).toHaveTextContent('584283');
    expect(block('Long Count').getByText(/goes on after 13\.0\.0\.0\.0/)).toBeInTheDocument();
    expect(
      block('Long Count').getByText('A calendar day (midnight to midnight) gives one day count.'),
    ).toBeInTheDocument();
    expect(cell("Tzolk'in", 'Sign')).toHaveTextContent('Ajaw');
    expect(cell("Tzolk'in", 'Number')).toHaveTextContent('4');
    expect(cell('Calendar Round', "Tzolk'in")).toHaveTextContent('4 Ajaw');
    expect(cell('Calendar Round', 'Haab')).toHaveTextContent("3 K'ank'in");
    expect(cell('Haab', 'Period')).toHaveTextContent("K'ank'in");
    expect(cell('Thirteen-day group', 'Group')).toHaveTextContent('13 of 20');
    expect(cell('Thirteen-day group', 'Begins on')).toHaveTextContent('1 Kaban');
    expect(cell('Lord of the Night', 'Designation')).toHaveTextContent('G9');
    expect(cell('Year bearer', 'Day')).toHaveTextContent('1 Kaban');
    expect(block('Aztec day').getByRole('row', { name: /^Alignment/ })).toHaveTextContent('caso');
    // The pack and the recorded school, and the footer of every calculation.
    expect(panel()).toHaveTextContent(/Chart-data pack: mesoamerican-default@/);
    expect(screen.getByText(FOOTER)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it("shows the K'iche' name beside the Maya name only when the recorded option is on", async () => {
    const off = await mount([ok('mesoamerican')]);
    await screen.findByRole('region', { name: 'Long Count' });
    expect(panel()).not.toHaveTextContent(/K'iche'|Ajpu'/);
    off.view.unmount();
    await mount([ok('mesoamerican')], { opts: { show_kiche: true } });
    await screen.findByRole('region', { name: 'Long Count' });
    expect(block("Tzolk'in").getByRole('row', { name: /^Sign/ })).toHaveTextContent(
      "Ajaw (K'iche': Ajpu')",
    );
    expect(block('Year bearer').getByRole('row', { name: /^Day/ })).toHaveTextContent(
      "1 Kaban (K'iche': No'j)",
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('has the print link and the picture button, stays a table until a picture is chosen, and still offers to copy the chart as text', async () => {
    await mount([ok('mesoamerican')]);
    await screen.findByRole('region', { name: 'Long Count' });
    // Changed by design (MM.D): the tab has a picture, so it has a print view and a Save button; the page itself is the table it was.
    expect(screen.getByRole('link', { name: 'Print view' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save as a picture' })).toBeInTheDocument();
    expect(panel().querySelector('svg.scene')).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy as Markdown' })).toBeInTheDocument();
    // No Background without a guide scope behind it: nothing is asked of the guides.
    expect(panel().querySelector('[data-background]')).toBeNull();
  });

  it('says the exact fix when the birth date is missing, and what the supported dates are when it is out of range', async () => {
    await mount([...allOk(), blocked('mesoamerican', 'birth_missing')], { builtins: true });
    await userEvent.click(screen.getByRole('tab', { name: MM_TAB_BLOCKED }));
    expect(panel()).toHaveTextContent(
      'No date of birth is recorded. Add the date of birth to see this chart; no time of day is needed.',
    );
    expect(within(panel()).getByRole('link', { name: 'Edit the birth data' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('names the supported dates for a date out of range', async () => {
    await mount([...allOk(), blocked('mesoamerican', 'date_out_of_range')], { builtins: true });
    await userEvent.click(screen.getByRole('tab', { name: MM_TAB_BLOCKED }));
    expect(panel()).toHaveTextContent(/dates 1582-10-15 to 2400-12-31/);
    expect(panel()).not.toHaveTextContent(/skipped 5 to 14 October/);
    expect(within(panel()).getByRole('link', { name: 'Edit the birth data' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('falls back to the settings link for a pack or option problem', async () => {
    await mount([...allOk(), blocked('mesoamerican', 'option_invalid')], { builtins: true });
    await userEvent.click(screen.getByRole('tab', { name: MM_TAB_BLOCKED }));
    expect(panel()).toHaveTextContent(/A chart option in the settings is not valid/);
    expect(
      within(panel()).getByRole('link', { name: 'Open the chart settings' }),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('opens on the first tab when the switch was turned off while the tab was remembered', async () => {
    chooseChart('mesoamerican');
    const { view } = await mount([ok('ziwei'), ok('mesoamerican')], { builtins: true });
    expect(screen.getByRole('tab', { name: TAB })).toHaveAttribute('aria-selected', 'true');
    await view.rerender({ states: [ok('ziwei')] });
    expect(screen.queryByRole('tab', { name: new RegExp(TAB) })).toBeNull();
    expect(
      screen
        .getAllByRole('tab')
        .filter((t) => t.getAttribute('aria-selected') === 'true')
        .map((t) => t.textContent?.trim()),
    ).toEqual(['紫微斗数 · Zi Wei Dou Shu']);
  });

  it('is written in the chart language: zh-CN and zh-TW headings agree with the copied text', async () => {
    await mount([ok('mesoamerican')], { locale: 'zh-CN' });
    await setUiLocale('zh-CN');
    expect(await screen.findByRole('region', { name: '长计历' })).toBeInTheDocument();
    for (const name of ['卓尔金历', '哈布历', '历轮', '十三日组', '夜之主', '年载日', '阿兹特克日'])
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('is written in Traditional Chinese with the calendar names core uses', async () => {
    await mount([ok('mesoamerican')], { locale: 'zh-TW' });
    await setUiLocale('zh-TW');
    expect(await screen.findByRole('region', { name: '長計曆' })).toBeInTheDocument();
    for (const name of ['卓爾金曆', '哈布曆', '曆輪', '十三日組', '夜之主', '年載日', '阿茲特克日'])
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
    const text = (await entry()).rendered_text['zh-TW'] ?? '';
    for (const name of ['長計曆', '卓爾金曆', '哈布曆', '曆輪', '阿茲特克日'])
      expect(text, `core's copied text uses ${name}`).toContain(name);
    expect(await axeViolations()).toEqual([]);
  });
});

describe('a chart with a picture that the card does not draw', () => {
  it('has a print address and a picture, yet the card and the print view fallback never choose it', () => {
    // Changed by design (MM.D): the tab has a picture and so a print address.
    expect(hasPicture('mesoamerican')).toBe(true);
    expect(kindOf('mesoamerican')).toBe('mesoamerican');
    expect(printHref('some-id', 'mesoamerican', ASOF)).toBe(
      `/entities/some-id/chart/print?kind=mesoamerican&as_of=${ASOF}`,
    );
    expect(printHref('some-id', 'bazi', ASOF)).toBe(
      `/entities/some-id/chart/print?kind=bazi&as_of=${ASOF}`,
    );
    // Even remembered, and even alone, it is not the card's chart (the card draws the three classic systems).
    expect(preferredChart([ok('mesoamerican'), ok('bazi')], 'mesoamerican')).toBe('bazi');
    expect(preferredChart([ok('mesoamerican')], 'mesoamerican')).toBeNull();
    expect(preferredChart([ok('ziwei'), ok('bazi')], 'bazi')).toBe('bazi');
  });
});
