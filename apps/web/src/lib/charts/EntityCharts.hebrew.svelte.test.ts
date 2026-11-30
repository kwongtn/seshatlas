// The Hebrew date tab of the Charts section (MM.3b, SPEC 12.10): it exists only while the server sent a state for it, shows the three
// parts of a real core payload (the date, the day of the Omer count, one of the 72 names) and the footer, says the exact fix for each
// blocked state, shows a part left out for the place gate as words and never as a date, and opens as the tables (the picture, the print
// view and the save button came with MM.D wave 2: `HebrewYear.svelte.test.ts`; copy as text stays). (`EntityCharts.svelte.test.ts` and `EntityCharts.tabs.svelte.test.ts` cover the rest of the section.)

import { join } from 'node:path';
import {
  type ChartState,
  type HebrewPayload,
  hebrewProvider,
  type ProviderInput,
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
import { hebrewPayload } from './payload.js';
import { kindOf, printHref } from './print.js';
import { ASOF, allOk, blocked, chartsFixture, ok } from './test-fixtures.js';

polyfillDialog();

const PACK = join(import.meta.dirname, '../../../../../packages/packs/methods/hebrew-default');
const FOOTER = 'Computed by hebrew v1. This is a calculation, not an interpretation.';
const TAB = 'Hebrew date';
const HE_TAB_BLOCKED = `${TAB} (not shown)`;
const KUALA_LUMPUR = { lat: 3.139, lon: 101.6869 };

let chartData: ProviderOptions['chart_data'];
let chartPack: string;
beforeAll(async () => {
  const parsed = parsePack(await readPackDir(PACK));
  if (!parsed.ok) throw new Error('the built-in Hebrew pack did not load');
  const m = parsed.packs.find((p) => p.kind === 'method');
  if (m?.kind !== 'method') throw new Error('no method pack');
  chartData = m.data;
  chartPack = `${m.manifest.id}@${m.manifest.version}`;
});

/** A person born on `day` at `time` (Kuala Lumpur, with the place when `place`), as the provider reads it. */
const input = (
  day: string,
  time: string,
  known: 'exact' | 'approximate' | 'date_only',
  place: boolean,
): ProviderInput => ({
  occurred_at: `${ASOF}T12:00:00+08:00`,
  tz: 'Asia/Kuala_Lumpur',
  birth: {
    datetime: `${day}T${time}+08:00`,
    tz: 'Asia/Kuala_Lumpur',
    time_known: known,
    calendar: 'solar',
    ...(place ? { location: KUALA_LUMPUR } : {}),
  },
});

interface Birth {
  day?: string;
  time?: string;
  known?: 'exact' | 'approximate' | 'date_only';
  place?: boolean;
  opts?: ProviderOptions;
}
const compute = (b: Birth = {}) =>
  hebrewProvider.compute(
    input(b.day ?? '2026-11-18', b.time ?? '12:00:00', b.known ?? 'date_only', b.place ?? false),
    { chart_data: chartData, chart_pack: chartPack, ...b.opts },
  );

/** The chart entry the server sends for that birth (the payload as JSON, and the copy in each language). */
async function entry(b: Birth = {}) {
  const payload = await compute(b);
  return {
    ...ok('hebrew'),
    provider_version: '1',
    input_hash: 'hash',
    payload: JSON.parse(JSON.stringify(payload)),
    rendered_text: Object.fromEntries(
      (['zh-CN', 'zh-TW', 'en'] as const).map((l) => [l, hebrewProvider.render(payload, l)]),
    ),
  };
}

async function mount(
  states: ChartState[],
  over: { birth?: Birth; builtins?: boolean; locale?: 'en' | 'zh-CN' | 'zh-TW' } = {},
) {
  settingsStore.reset();
  const charts = [
    ...(over.builtins ? structuredClone(await chartsFixture('en')) : []),
    ...(states.some((s) => s.provider_id === 'hebrew' && s.status === 'ok')
      ? [await entry(over.birth)]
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
const cell = (name: string, row: string) =>
  within(block(name).getByRole('row', { name: new RegExp(`^${row}`) })).getByRole('cell');

beforeEach(() => localStorage.clear());
afterEach(async () => {
  await setUiLocale('en');
});

describe('the Hebrew date tab', () => {
  it('is absent while the server sent no state for it, and is the last tab once it did', async () => {
    const off = await mount(allOk(), { builtins: true });
    expect(tabs()).toHaveLength(3);
    expect(screen.queryByRole('tab', { name: new RegExp(TAB) })).toBeNull();
    off.view.unmount();
    await mount([...allOk(), ok('hebrew')], { builtins: true });
    expect(tabs()).toHaveLength(4);
    expect(tabs().at(-1)).toBe(TAB);
  });

  it('shows the three parts of 2026-11-18 (8 Kislev 5787, a leap year), the pack and the footer', async () => {
    await mount([ok('hebrew')]);
    await screen.findByRole('region', { name: 'Hebrew date' });
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
      'Hebrew date',
      'Omer count',
      'The 72 names',
    ]);
    expect(cell('Hebrew date', 'Year(?! type)')).toHaveTextContent('5787');
    expect(cell('Hebrew date', 'Month')).toHaveTextContent('Kislev (כסלו)');
    expect(cell('Hebrew date', 'Day')).toHaveTextContent('8');
    expect(cell('Hebrew date', 'Year type')).toHaveTextContent('Leap year (13 months)');
    expect(cell('Hebrew date', 'The day begins')).toHaveTextContent('At civil midnight');
    // 18 Nov is outside the count, and no dating is chosen: said in words, never a number made up.
    expect(block('Omer count').getByText(/Not in the count/)).toBeInTheDocument();
    expect(block('The 72 names').getByText('Not dated: no dating is chosen.')).toBeInTheDocument();
    // The Hebrew spelling is isolated and marked as Hebrew (WCAG 3.1.2), so it never reorders the line around it.
    const bdi = panel().querySelector('bdi[lang="he"]');
    expect(bdi).toHaveTextContent('כסלו');
    expect(bdi).toHaveAttribute('dir', 'rtl');
    expect(panel()).toHaveTextContent(/Chart-data pack: hebrew-default@/);
    expect(screen.getByText(FOOTER)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the day of the Omer count with its pairing (2026-04-03 is day 1)', async () => {
    await mount([ok('hebrew')], { birth: { day: '2026-04-03' } });
    await screen.findByRole('region', { name: 'Omer count' });
    expect(cell('Hebrew date', 'Month')).toHaveTextContent('Nisan (ניסן)');
    expect(cell('Hebrew date', 'Day')).toHaveTextContent('16');
    expect(cell('Hebrew date', 'Year type')).toHaveTextContent('Common year (12 months)');
    expect(cell('Omer count', 'Day of the count')).toHaveTextContent('1 of 49');
    expect(cell('Omer count', 'Pairing')).toHaveTextContent('Hesed she-be-Hesed (חסד שבחסד)');
    expect(await axeViolations()).toEqual([]);
  });

  it("names one of the 72 in Agrippa's spelling, as the pack's reading, when a dating is chosen", async () => {
    const birth: Birth = {
      day: '2026-04-03',
      time: '12:00:00',
      known: 'exact',
      opts: { angel_dating: 'quinaries' },
    };
    const p = (await compute(birth)) as HebrewPayload;
    if (p.angel === null || p.angel.index === null) throw new Error('a name was expected');
    const l = p.labels.angel;
    await mount([ok('hebrew')], { birth });
    await screen.findByRole('region', { name: 'The 72 names' });
    expect(cell('The 72 names', 'Number')).toHaveTextContent(`${p.angel.index} of 72`);
    // The Latin spelling of the pack's row, with its Hebrew letters beside it.
    expect(l?.latin).toMatch(/^[A-Z][a-z]+$/);
    expect(cell('The 72 names', 'Name')).toHaveTextContent(`${l?.latin} (${l?.root}${l?.suffix})`);
    expect(
      block('The 72 names').getByText(
        /Dated by the pack's own reading: the Sun's tropical longitude/,
      ),
    ).toBeInTheDocument();
    // No claim that this is the tradition's rule.
    expect(panel()).not.toHaveTextContent(/the one|the traditional|correct/i);
    expect(await axeViolations()).toEqual([]);
  });

  it('says a name needs the time of birth when the name changes within the civil day (time_needed)', async () => {
    // The Sun crosses a 5 degree arc about every five days: from some day on, a date without a time is not one name.
    let found: Birth | null = null;
    for (let d = 1; d <= 12 && !found; d++) {
      const b: Birth = {
        day: `2026-04-${String(d).padStart(2, '0')}`,
        known: 'date_only',
        opts: { angel_dating: 'quinaries' },
      };
      const p = (await compute(b)) as HebrewPayload;
      if (p.angel !== null && p.angel.index === null) found = b;
    }
    if (!found) throw new Error('no day with a changing name was found');
    await mount([ok('hebrew')], { birth: found });
    await screen.findByRole('region', { name: 'The 72 names' });
    expect(
      block('The 72 names').getByText(
        'Not named: the name changes within this civil day, so the time of birth is needed.',
      ),
    ).toBeInTheDocument();
    expect(block('The 72 names').queryByRole('table')).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it('says a date that turns at sunset was left out for the place gate, and never shows a date in its place', async () => {
    // Born after sunset in Kuala Lumpur, so the sunset date and the midnight date differ.
    const birth: Birth = { day: '2026-11-18', time: '20:00:00', known: 'exact', place: true };
    const sunset = (await compute({ ...birth, opts: { day_begins: 'sunset' } })) as HebrewPayload;
    const midnight = (await compute({
      ...birth,
      opts: { day_begins: 'midnight' },
    })) as HebrewPayload;
    expect(sunset.date).not.toEqual(midnight.date); // the premise: the two rules disagree for this birth
    await mount([ok('hebrew')], {
      birth: { ...birth, opts: { day_begins: 'sunset', withhold_place: true } },
    });
    await screen.findByRole('region', { name: 'Hebrew date' });
    const reason =
      'Not shown: the date turns at sunset, which depends on the birth place, and the birth place is not part of this export.';
    expect(block('Hebrew date').getByText(reason)).toBeInTheDocument();
    expect(block('Omer count').getByText(reason)).toBeInTheDocument();
    // No row of a date, and nothing of either rule's date anywhere on the tab.
    expect(block('Hebrew date').queryByRole('table')).toBeNull();
    expect(block('Omer count').queryByRole('table')).toBeNull();
    for (const p of [sunset, midnight]) {
      if (typeof p.date === 'object' && 'year' in p.date) {
        expect(panel()).not.toHaveTextContent(String(p.date.year));
        expect(panel()).not.toHaveTextContent(/Kislev|Tishri/);
      }
    }
    expect(panel().querySelector('bdi')).toBeNull();
    expect(screen.getByText(FOOTER)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('says an approximate time may matter only when the chart reads the time of day', async () => {
    const sunsetBirth: Birth = {
      time: '20:00:00',
      known: 'approximate',
      place: true,
      opts: { day_begins: 'sunset' },
    };
    const on = await mount([ok('hebrew', { approximate_time: true })], { birth: sunsetBirth });
    await screen.findByRole('region', { name: 'Hebrew date' });
    expect(panel()).toHaveTextContent(
      /The birth time is approximate, so a date that turns at sunset/,
    );
    on.view.unmount();
    await mount([ok('hebrew', { approximate_time: true })], {
      birth: { time: '20:00:00', known: 'approximate' },
    });
    await screen.findByRole('region', { name: 'Hebrew date' });
    expect(panel()).not.toHaveTextContent(/The birth time is approximate/);
  });

  it('offers the print view and the picture button (MM.D wave 2, an approved flip), draws no picture until it is chosen, and still offers to copy the chart as text', async () => {
    await mount([ok('hebrew')]);
    await screen.findByRole('region', { name: 'Hebrew date' });
    expect(screen.getByRole('link', { name: 'Print view' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save as a picture' })).toBeInTheDocument();
    expect(panel().querySelector('svg.scene')).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy as Markdown' })).toBeInTheDocument();
    // No Background without a guide scope behind it.
    expect(panel().querySelector('[data-background]')).toBeNull();
  });

  it('reads no shape that is not a Hebrew payload (a stored chart is data)', () => {
    expect(hebrewPayload(null)).toBeNull();
    expect(hebrewPayload({ date: { year: 5787 }, options: {}, pack: {} })).toBeNull();
    expect(
      hebrewPayload({
        date: { year: 5787, month: 'kislev', day: 8, leap: true },
        omer: undefined,
        angel: null,
        options: {},
        pack: {},
      }),
    ).toBeNull();
  });

  it('opens on the first tab when the switch was turned off while the tab was remembered', async () => {
    chooseChart('hebrew');
    const { view } = await mount([ok('ziwei'), ok('hebrew')], { builtins: true });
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

  it('is written in the chart language: the zh-CN and zh-TW headings agree with the copied text', async () => {
    await mount([ok('hebrew')], { locale: 'zh-CN' });
    await setUiLocale('zh-CN');
    expect(await screen.findByRole('region', { name: '希伯来历日期' })).toBeInTheDocument();
    for (const name of ['俄梅珥计数', '七十二名'])
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
    const cn = (await entry()).rendered_text['zh-CN'] ?? '';
    for (const name of ['希伯来历日期', '俄梅珥计数', '七十二名'])
      expect(cn, `core's copied text uses ${name}`).toContain(name);
    expect(await axeViolations()).toEqual([]);
  });

  it('is written in Traditional Chinese with the words core uses', async () => {
    await mount([ok('hebrew')], { locale: 'zh-TW' });
    await setUiLocale('zh-TW');
    expect(await screen.findByRole('region', { name: '希伯來曆日期' })).toBeInTheDocument();
    for (const name of ['俄梅珥計數', '七十二名'])
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
    const tw = (await entry()).rendered_text['zh-TW'] ?? '';
    for (const name of ['希伯來曆日期', '俄梅珥計數', '七十二名'])
      expect(tw, `core's copied text uses ${name}`).toContain(name);
    expect(await axeViolations()).toEqual([]);
  });
});

describe('a Hebrew date that cannot be shown says the exact fix', () => {
  const MIDNIGHT = 'Use the calendar day (midnight) rule in Settings';
  const open = async (reason: NonNullable<ChartState['reason']>) => {
    await mount([...allOk(), blocked('hebrew', reason)], { builtins: true });
    await userEvent.click(screen.getByRole('tab', { name: HE_TAB_BLOCKED }));
  };
  const link = (name: string) => within(panel()).getByRole('link', { name });

  it('birth_missing: add the date; no time of day is needed unless the day begins at sunset', async () => {
    await open('birth_missing');
    expect(panel()).toHaveTextContent(
      'No date of birth is recorded. Add the date of birth to see the Hebrew date; the time of day is needed only when the day begins at sunset.',
    );
    expect(link('Edit the birth data')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('birth_time_unknown: the sunset rule needs the time; add it, or use the calendar day rule', async () => {
    await open('birth_time_unknown');
    expect(panel()).toHaveTextContent(
      'The Hebrew day is set to begin at sunset, so the time of birth is needed (exact or approximate). Seshatlas never guesses one.',
    );
    expect(panel()).not.toHaveTextContent(/double hour/);
    expect(link('Add the time of birth')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    expect(link(MIDNIGHT)).toHaveAttribute('href', expect.stringMatching(/\/settings#charts$/));
    expect(await axeViolations()).toEqual([]);
  });

  it('longitude_missing: the sunset rule needs the place, not true solar time', async () => {
    await open('longitude_missing');
    expect(panel()).toHaveTextContent(
      'The Hebrew day is set to begin at sunset, which needs the birth place with its coordinates.',
    );
    expect(panel()).not.toHaveTextContent(/true solar time/i);
    expect(link('Add the birth place')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    expect(link(MIDNIGHT)).toHaveAttribute('href', expect.stringMatching(/\/settings#charts$/));
    expect(await axeViolations()).toEqual([]);
  });

  it('sunset_unavailable: no sunset exists that day at that place, and midnight can be chosen in Settings', async () => {
    await open('sunset_unavailable');
    expect(panel()).toHaveTextContent(
      'There is no sunset on this day or the day before at the birth place (polar day or night), so the Hebrew date cannot be taken from the sunset. Seshatlas does not use midnight in its place.',
    );
    expect(link(MIDNIGHT)).toHaveAttribute('href', expect.stringMatching(/\/settings#charts$/));
    // Nothing beyond the fix: one link only.
    expect(within(panel()).getAllByRole('link')).toHaveLength(1);
    expect(await axeViolations()).toEqual([]);
  });

  it('date_out_of_range: names the supported dates, and the years the sunset rule and the names read', async () => {
    await open('date_out_of_range');
    expect(panel()).toHaveTextContent(
      /the Hebrew date is worked out for the dates 1582-10-15 to 9999-12-31, and the sunset rule and the 72 names only for the years 1000 to 3000/,
    );
    expect(panel()).not.toHaveTextContent(/skipped 5 to 14 October/);
    expect(link('Edit the birth data')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it.each([
    ['option_invalid', /A chart option in the settings is not valid/],
    [
      'school_unknown',
      /The school chosen in the chart settings is not in the chart-data pack in use/,
    ],
    ['chart_data_invalid', /The chart-data pack in use is not valid/],
  ] as const)('%s: reads right as it is, with the settings link', async (reason, sentence) => {
    await open(reason);
    expect(panel()).toHaveTextContent(sentence);
    expect(link('Open the chart settings')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/settings#charts$/),
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('ephemeris_unavailable: the names need the Sun, not the Swiss Ephemeris', async () => {
    await open('ephemeris_unavailable');
    expect(panel()).toHaveTextContent(
      /The 72 names need the position of the Sun at the time of birth/,
    );
    expect(panel()).not.toHaveTextContent(/tropical zodiac/);
    expect(link('Open the chart settings')).toBeInTheDocument();
  });

  it('is written in zh-CN', async () => {
    await mount([...allOk(), blocked('hebrew', 'sunset_unavailable')], {
      builtins: true,
      locale: 'zh-CN',
    });
    await setUiLocale('zh-CN');
    await userEvent.click(await screen.findByRole('tab', { name: '希伯来历日期（暂无）' }));
    expect(panel()).toHaveTextContent('Seshatlas 不会改用午夜');
    expect(link('在设置里改用公历日（午夜）规则')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('a chart with a picture, and the card', () => {
  it('has a print address and a picture since MM.D wave 2 (an approved flip), and the card still never chooses it', () => {
    expect(hasPicture('hebrew')).toBe(true);
    expect(kindOf('hebrew')).toBe('hebrew');
    expect(printHref('some-id', 'hebrew', ASOF)).toMatch(/\?kind=hebrew&as_of=/);
    // Even remembered, and even alone, it is not the card's chart.
    expect(preferredChart([ok('hebrew'), ok('bazi')], 'hebrew')).toBe('bazi');
    expect(preferredChart([ok('hebrew')], 'hebrew')).toBeNull();
  });
});
