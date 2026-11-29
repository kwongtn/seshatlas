// The Feng Shui tab of the Charts section (MM.7, SPEC 12.14): it exists only while the server sent a state for it, shows the tables of names
// and numbers of two probe charts (the payload of core's provider: `computed, not a published value`), one value to a cell, says in a plain
// sentence why a block is not shown, names the exact fix for each blocked state, and, since MM.D, offers the print view and "Save as a
// picture" while the page itself stays a table until "Picture and table" is chosen (copy as text stays; the pictures are in
// `FengShuiChart.pictures.svelte.test.ts`). (`EntityCharts.svelte.test.ts` covers the rest of the section.)

import { type ChartState, type FengShuiPayload, stripPhones } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { entityDetail, entityView } from '../entities/test-fixtures.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import EntityCharts from './EntityCharts.svelte';
import { chooseChart } from './last-chart.svelte.js';
import {
  ASOF,
  allOk,
  blocked,
  chartsFixture,
  fengShuiEntry,
  fengShuiPayloadFixture,
  fengShuiPropertyPayloadFixture,
  ok,
} from './test-fixtures.js';

polyfillDialog();

const FOOTER = 'Computed by feng-shui v1. This is a calculation, not an interpretation.';
const TAB = 'Feng Shui';
const TAB_BLOCKED = `${TAB} (not shown)`;

async function mount(
  states: ChartState[],
  over: { builtins?: boolean; locale?: 'en' | 'zh-CN' | 'zh-TW'; payload?: unknown } = {},
  payload: FengShuiPayload = fengShuiPayloadFixture(),
) {
  settingsStore.reset();
  const entry = fengShuiEntry(payload);
  const charts = [
    ...(over.builtins ? structuredClone(await chartsFixture('en')) : []),
    ...(states.some((s) => s.provider_id === 'feng-shui' && s.status === 'ok')
      ? [over.payload === undefined ? entry : { ...entry, payload: over.payload }]
      : []),
  ];
  const entityForPage = entityView();
  installFakeApi({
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
  return { view, entry };
}

const tabs = () => screen.getAllByRole('tab').map((t) => t.textContent?.trim());
const panel = () => screen.getByRole('tabpanel');
const table = (name: string) => within(panel()).getByRole('table', { name });
/** The text of every cell of a table's body, a row at a time (the row header first). */
const rowsOf = (name: string) =>
  Array.from(table(name).querySelectorAll('tbody tr')).map((tr) =>
    Array.from(tr.children).map((c) => c.textContent?.trim() ?? ''),
  );
const shown = (state: ChartState[] = [ok('feng-shui')], over = {}, payload?: FengShuiPayload) =>
  mount(state, over, payload);

beforeEach(() => localStorage.clear());
afterEach(async () => {
  await setUiLocale('en');
});

describe('the Feng Shui tab', () => {
  it('is absent while the server sent no state for it, and is the last tab once it did', async () => {
    const off = await mount(allOk(), { builtins: true });
    expect(tabs()).toHaveLength(3);
    expect(screen.queryByRole('tab', { name: new RegExp(TAB) })).toBeNull();
    off.view.unmount();
    await mount([...allOk(), ok('feng-shui')], { builtins: true });
    expect(tabs()).toHaveLength(4);
    expect(tabs().at(-1)).toBe(TAB);
  });

  it('shows the Kua number and the eight mansions as names in compass order, with no grouping and no gloss (computed, not a published value)', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Kua' });
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
      'Kua',
      'Flying Stars',
      'Annual stars',
    ]);
    expect(rowsOf('Kua')).toEqual([
      ['Year read', '1990'],
      ['Year read from', '立春'],
      ['Raw number', '5'],
      ['Kua number', '8'],
      ['Trigram', 'Gen (艮)'],
      ['Group', 'West group (西四命)'],
    ]);
    const heads = Array.from(table('Eight mansions').querySelectorAll('thead th')).map((h) =>
      h.textContent?.trim(),
    );
    expect(heads).toEqual(['Direction', 'Mansion']);
    // The payload's order: N, NE, E, SE, S, SW, W, NW; each name as it stands.
    expect(rowsOf('Eight mansions')).toEqual([
      ['N', 'Wu Gui (五鬼)'],
      ['NE', 'Fu Wei (伏位)'],
      ['E', 'Liu Sha (六煞)'],
      ['SE', 'Jue Ming (绝命)'],
      ['S', 'Huo Hai (祸害)'],
      ['SW', 'Sheng Qi (生气)'],
      ['W', 'Yan Nian (延年)'],
      ['NW', 'Tian Yi (天医)'],
    ]);
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the Flying Stars: the facing as measured, the period and its source, the two centres and the nine palaces in the drawing order, one number to a cell (computed, not a published value)', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Flying Stars' });
    expect(rowsOf('Flying Stars')).toEqual([
      ['Facing (degrees)', '165.0'],
      ['Facing mountain', 'Bing (丙)'],
      ['Facing palace', 'S'],
      ['Sitting mountain', 'Ren (壬)'],
      ['Sitting palace', 'N'],
      ['Period', '9'],
      ['Period taken from', 'typed'],
      ['Mountain plate centre', '5 Yellow (五黄)'],
      ['Mountain plate flight', 'forward'],
      ['Water plate centre', '4 Green (四绿)'],
      ['Water plate flight', 'reverse'],
    ]);
    expect(panel()).toHaveTextContent(
      'Facing as measured with a compass; no correction for magnetic declination is applied.',
    );
    expect(panel()).toHaveTextContent(
      'No replacement star is applied: this is the original chart.',
    );
    const heads = Array.from(table('The nine palaces').querySelectorAll('thead th')).map((h) =>
      h.textContent?.trim(),
    );
    expect(heads).toEqual(['Palace', 'Base', 'Mountain', 'Water']);
    // docs/handoffs/mm-7-status.md 7.7, period 9 and a facing of 165 degrees: base 8 4 6 / 7 9 2 / 3 5 1, mountain 4 9 2 / 3 5 7 / 8 1 6,
    // water 5 9 7 / 6 4 2 / 1 8 3; the order of the rows is SE, S, SW, E, centre, W, NE, N, NW.
    expect(rowsOf('The nine palaces')).toEqual([
      ['SE', '8', '4', '5'],
      ['S', '4', '9', '9'],
      ['SW', '6', '2', '7'],
      ['E', '7', '3', '6'],
      ['centre', '9', '5', '4'],
      ['W', '2', '7', '2'],
      ['NE', '3', '8', '1'],
      ['N', '5', '1', '8'],
      ['NW', '1', '6', '3'],
    ]);
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the annual stars for a date: the plate, star 5, Tai Sui and the Three Killings as names with their palaces, the month and its plate (computed, not a published value)', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Annual stars' });
    expect(rowsOf('Annual stars')).toEqual([
      ['Target', '2026-06-15'],
      ['Year', '2026'],
      ['Centre star', '1 White (一白)'],
      ['Star 5 in the palace', 'S'],
    ]);
    expect(panel()).toHaveTextContent('Years and months turn at 00:00 of the 立春 and 節 dates.');
    expect(rowsOf('Annual plate')).toEqual([
      ['SE', '9'],
      ['S', '5'],
      ['SW', '7'],
      ['E', '8'],
      ['centre', '1'],
      ['W', '3'],
      ['NE', '4'],
      ['N', '6'],
      ['NW', '2'],
    ]);
    const heads = Array.from(
      table('Tai Sui and the Three Killings').querySelectorAll('thead th'),
    ).map((h) => h.textContent?.trim());
    expect(heads).toEqual(['Name', 'Branch', 'Mountain', 'Palace']);
    expect(rowsOf('Tai Sui and the Three Killings')).toEqual([
      ['Tai Sui', 'Wu (午)', 'Wu (午)', 'S'],
      ['Jie Sha (劫煞)', 'Hai (亥)', 'Hai (亥)', 'NW'],
      ['Zai Sha (灾煞)', 'Zi (子)', 'Zi (子)', 'N'],
      ['Sui Sha (岁煞)', 'Chou (丑)', 'Chou (丑)', 'NE'],
    ]);
    expect(rowsOf('Month')).toEqual([
      ['Month number (the month of 寅 is 1)', '5'],
      ['Branch', 'Wu (午)'],
      ['Centre star', '4 Green (四绿)'],
    ]);
    expect(rowsOf('Monthly plate')).toEqual([
      ['SE', '3'],
      ['S', '8'],
      ['SW', '1'],
      ['E', '2'],
      ['centre', '4'],
      ['W', '6'],
      ['NE', '7'],
      ['N', '9'],
      ['NW', '5'],
    ]);
    expect(await axeViolations()).toEqual([]);
  });

  it('shows no month for a year (the target is a year: computed, not a published value)', async () => {
    const p = fengShuiPayloadFixture();
    if (p.annual.status !== 'ok') throw new Error('the fixture has an annual block');
    const { month: _month, ...year } = { ...p.annual, target: '2026' };
    await shown([ok('feng-shui')], {}, { ...p, annual: year });
    await screen.findByRole('table', { name: 'Annual stars' });
    expect(rowsOf('Annual stars')[0]).toEqual(['Target', '2026']);
    expect(screen.queryByRole('table', { name: 'Monthly plate' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Month' })).toBeNull();
  });

  it('holds no value that is two numbers or two dates with a space between them (the redactor reads that as a telephone number)', async () => {
    const { entry } = await shown();
    await screen.findByRole('table', { name: 'Kua' });
    const cells = Array.from(panel().querySelectorAll('td, th')).map((c) => c.textContent ?? '');
    expect(cells.length).toBeGreaterThan(100);
    for (const c of cells) expect(stripPhones(c), c).toBe(c);
    // The copied text (core's) passes the same redactor untouched, in each language.
    for (const l of ['zh-CN', 'zh-TW', 'en'] as const)
      expect(stripPhones(entry.rendered_text[l] ?? ''), l).not.toContain('[phone]');
  });

  it('shows the pack, the school, the year boundary and the library the chart was made with, and the footer', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Kua' });
    expect(panel()).toHaveTextContent(
      'Chart-data pack: feng-shui-default@1.0.0; School: default; Year read from: 立春; Calendar library: lunar-typescript 1.8.6',
    );
    expect(screen.getByText(FOOTER)).toBeInTheDocument();
  });

  it('says an approximate time itself, only when the payload says a block read it', async () => {
    const p = fengShuiPayloadFixture();
    // The general note belongs to charts that read a time of day (and speaks of the double hour): this tab has its own line.
    const on = await shown(
      [ok('feng-shui', { approximate_time: true })],
      {},
      {
        ...p,
        approximate_time: true,
      },
    );
    await screen.findByRole('table', { name: 'Kua' });
    expect(panel()).toHaveTextContent('The birth time is approximate: the year read may be wrong.');
    expect(panel()).not.toHaveTextContent(/double hour/);
    on.view.unmount();
    await shown([ok('feng-shui', { approximate_time: true })], {}, p);
    await screen.findByRole('table', { name: 'Kua' });
    expect(panel()).not.toHaveTextContent(/approximate/);
  });

  it('has the print link and the picture button, stays a table with no glossary and no (i) button until a picture is chosen, and still offers to copy the chart as text', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Kua' });
    // Changed by design (MM.D): the tab has pictures, so it has a print view and a Save button; the page itself is the table it was.
    expect(screen.getByRole('link', { name: 'Print view' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save as a picture' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy as Markdown' })).toBeInTheDocument();
    expect(panel().querySelector('.fs svg, .fs img, .fs canvas')).toBeNull();
    expect(within(panel()).queryByRole('button', { name: /^(i|info|about|what)/i })).toBeNull();
    expect(panel().querySelector('[data-background], [data-glossary]')).toBeNull();
  });

  it('shows the failure line for a payload that is not a Feng Shui payload (a stored chart is data)', async () => {
    await shown([ok('feng-shui')], { payload: { kua: {} } });
    expect(await screen.findByText('The chart could not be loaded.')).toBeInTheDocument();
    expect(screen.getByText(FOOTER)).toBeInTheDocument();
  });

  it('opens on the first tab when the switch was turned off while the tab was remembered', async () => {
    chooseChart('feng-shui');
    const { view } = await mount([ok('ziwei'), ok('feng-shui')], { builtins: true });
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
});

describe('a property with no gender and no target (computed, not a published value)', () => {
  const open = () => shown([ok('feng-shui')], {}, fengShuiPropertyPayloadFixture());

  it('shows the Flying Stars from the date, and says in one plain sentence why each other block is not shown', async () => {
    await open();
    await screen.findByRole('table', { name: 'Flying Stars' });
    const kv = rowsOf('Flying Stars');
    expect(kv.slice(5, 7)).toEqual([
      ['Period', '8'],
      ['Period taken from', 'the date'],
    ]);
    expect(kv.slice(7)).toEqual([
      ['Mountain plate centre', '4 Green (四绿)'],
      ['Mountain plate flight', 'reverse'],
      ['Water plate centre', '3 Jade (三碧)'],
      ['Water plate flight', 'forward'],
    ]);
    expect(rowsOf('The nine palaces')[4]).toEqual(['centre', '8', '4', '3']);
    const kua = panel().querySelector('[data-section="kua"]') as HTMLElement;
    expect(kua).toHaveTextContent(
      'Not shown: the Kua number is read from a date of birth and a gender, and no gender is recorded.',
    );
    expect(within(kua).queryByRole('table')).toBeNull();
    const annual = panel().querySelector('[data-section="annual"]') as HTMLElement;
    expect(annual).toHaveTextContent(
      'Not shown: no year or date is typed in Settings. There is no default.',
    );
    expect(within(annual).getByRole('link', { name: 'Open the chart settings' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/settings#charts$/),
    );
    expect(within(kua).queryByRole('link')).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it.each([
    ['birth_missing', /Not shown: no date of birth is recorded\./],
    [
      'gender_unsupported',
      /Choose which one to use for the gender “other” in the chart settings\./,
    ],
    ['birth_time_unknown', /the day the year changes at 立春, and the time of day is not known/],
    ['facing_missing', /Not shown: no facing is recorded\./],
    ['period_missing', /Not shown: no period is typed and there is no date to read one from\./],
    [
      'date_out_of_range',
      /outside the dates this chart is worked out for, 1582-10-15 to 2400-12-31\./,
    ],
    ['a_reason_of_a_later_version', /^Not shown\.$/],
  ] as const)(
    '%s: one sentence, and no 1582 gap unless the reason names the dates',
    async (reason, sentence) => {
      const p = fengShuiPropertyPayloadFixture();
      await shown([ok('feng-shui')], {}, { ...p, kua: { status: 'unavailable', reason } as never });
      await screen.findByRole('table', { name: 'Flying Stars' });
      const kua = panel().querySelector('[data-section="kua"] p.note') as HTMLElement;
      expect(kua.textContent).toMatch(sentence);
      expect(kua.textContent).not.toMatch(/1582(?!-10-15)/);
    },
  );
});

describe('a payload read from stored data', () => {
  it('shows a name the labels do not hold as its key, and reads a payload with no labels at all', async () => {
    // Stored data, not core's own output (core's copied text needs the labels): the payload goes to the tab as it stands.
    await shown([ok('feng-shui')], { payload: { ...fengShuiPayloadFixture(), labels: undefined } });
    await screen.findByRole('table', { name: 'Kua' });
    expect(rowsOf('Kua')[4]).toEqual(['Trigram', 'gen']);
    expect(rowsOf('Eight mansions')[0]).toEqual(['N', 'wu-gui']);
    // A palace without a compass label shows as its id; a star as its number.
    expect(rowsOf('The nine palaces')[0]?.[0]).toBe('se');
    expect(rowsOf('Flying Stars')[7]).toEqual(['Mountain plate centre', '5']);
  });

  it('does not take a name from the prototype chain', async () => {
    const p = fengShuiPayloadFixture();
    if (p.kua.status !== 'ok') throw new Error('the fixture has a Kua block');
    await shown([ok('feng-shui')], {}, { ...p, kua: { ...p.kua, trigram: 'constructor' } });
    await screen.findByRole('table', { name: 'Kua' });
    expect(rowsOf('Kua')[4]).toEqual(['Trigram', 'constructor']);
  });
});

describe('the Feng Shui tab in Chinese', () => {
  it('is written in zh-CN with the headings core uses in the copied text', async () => {
    const { entry } = await mount([ok('feng-shui')], { locale: 'zh-CN' });
    await setUiLocale('zh-CN');
    expect(await screen.findByRole('table', { name: '命卦' })).toBeInTheDocument();
    const cn = entry.rendered_text['zh-CN'] ?? '';
    for (const word of [
      '命卦',
      '飞星',
      '流年星',
      '所读年份',
      '命卦数',
      '朝向',
      '山盘中宫',
      '顺飞',
      '逆飞',
      '基盘',
      '太岁',
      '三煞',
      '五所在宫',
      '朝向为罗盘实测读数，不作磁偏角修正。',
      '年和月在立春与各节当天的 00:00 更替。',
    ]) {
      expect(cn, `core's copied text uses ${word}`).toContain(word);
    }
    expect(rowsOf('命卦')[3]).toEqual(['命卦数', '8']);
    expect(rowsOf('八宅')[0]).toEqual(['北', '五鬼']);
    expect(rowsOf('八宅')[3]).toEqual(['东南', '绝命']);
    expect(rowsOf('九宫')[4]).toEqual(['中', '9', '5', '4']);
    expect(panel()).toHaveTextContent('朝向为罗盘实测读数，不作磁偏角修正。');
    expect(panel()).toHaveTextContent('年和月在立春与各节当天的 00:00 更替。');
    // The tab's own words (the dialog of "Save as a picture" is the export dialog's and has its own).
    expect(panel().querySelector('.fs')?.textContent).not.toContain('会');
    expect(await axeViolations()).toEqual([]);
  });

  it('is written in Traditional Chinese, with the names the pack gives in that script', async () => {
    await mount([ok('feng-shui')], { locale: 'zh-TW' });
    await setUiLocale('zh-TW');
    expect(await screen.findByRole('table', { name: '命卦' })).toBeInTheDocument();
    expect(rowsOf('八宅')[3]).toEqual(['東南', '絕命']);
    expect(rowsOf('八宅')[7]).toEqual(['西北', '天醫']);
    expect(await axeViolations()).toEqual([]);
  });
});

describe('a Feng Shui chart that cannot be shown says the exact fix', () => {
  const open = async (reason: NonNullable<ChartState['reason']>) => {
    await mount([...allOk(), blocked('feng-shui', reason)], { builtins: true });
    await userEvent.click(screen.getByRole('tab', { name: TAB_BLOCKED }));
  };
  const link = (name: string) => within(panel()).getByRole('link', { name });

  it('facing_missing: type the facing in the property section of the entity form', async () => {
    await open('facing_missing');
    expect(panel()).toHaveTextContent(
      'No facing is recorded for this property. Add the facing in degrees, as measured with a compass, to see the Flying Stars.',
    );
    expect(link('Add the facing of the property')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#ef-property$/),
    );
    expect(within(panel()).getAllByRole('link')).toHaveLength(1);
    expect(await axeViolations()).toEqual([]);
  });

  it('period_missing: type the period, or the date the property began', async () => {
    await open('period_missing');
    expect(panel()).toHaveTextContent(
      'This property has a facing, but no period and no date to read one from.',
    );
    expect(link('Type the period of the property')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#ef-property$/),
    );
    expect(link('Type the date the property began')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('gender_missing: the gender fix the 八字 tab offers', async () => {
    await open('gender_missing');
    expect(panel()).toHaveTextContent('This chart needs the gender. Add it to see this chart.');
    expect(link('Edit the gender')).toHaveAttribute('href', expect.stringMatching(/\/edit$/));
    expect(await axeViolations()).toEqual([]);
  });

  it('birth_missing: add the date of birth, and no time of day is needed', async () => {
    await open('birth_missing');
    expect(panel()).toHaveTextContent('No date of birth is recorded.');
    expect(panel()).toHaveTextContent('no time of day is needed');
    expect(link('Edit the birth data')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
  });

  it('birth_time_unknown: the day the year changes needs the time of birth', async () => {
    await open('birth_time_unknown');
    expect(panel()).toHaveTextContent(
      'The date of birth is the day the year changes at 立春, and the time of day is not known, so the year cannot be told.',
    );
    expect(link('Add a time of birth: this date is the day the year changes')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    expect(within(panel()).getAllByRole('link')).toHaveLength(1);
    expect(await axeViolations()).toEqual([]);
  });

  it('date_out_of_range: names the dates and cites no 1582 gap', async () => {
    await open('date_out_of_range');
    expect(panel()).toHaveTextContent(
      'the Feng Shui chart is worked out for the dates 1582-10-15 to 2400-12-31. Seshatlas does not guess outside them.',
    );
    expect(panel()).not.toHaveTextContent(/5 to 14 October/);
    expect(link('Edit the birth data')).toBeInTheDocument();
  });

  it('target_required: a block of the chart, never the whole chart; the fix is Settings', async () => {
    await open('target_required');
    expect(link('Open the chart settings')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/settings#charts$/),
    );
  });

  it('is written in zh-CN', async () => {
    await mount([...allOk(), blocked('feng-shui', 'facing_missing')], {
      builtins: true,
      locale: 'zh-CN',
    });
    await setUiLocale('zh-CN');
    await userEvent.click(await screen.findByRole('tab', { name: '风水（暂无）' }));
    expect(panel()).toHaveTextContent(
      '这处房产没有记录朝向。补上用罗盘量得的朝向（度），即可看到飞星。',
    );
    expect(within(panel()).getByRole('link', { name: '补上房产的朝向' })).toBeInTheDocument();
    expect(panel().textContent).not.toContain('会');
    expect(await axeViolations()).toEqual([]);
  });
});
