// The Numerology and Gematria tabs of the Charts section (MM.3c, SPEC 12.15 and 12.16): each exists only while the server sent a state for
// it, shows the tables of numbers of probe payloads (the payloads of core's providers: `computed, not a published value`; the steps that
// work each one out are in packages/core/src/providers/numerology.test.ts and gematria.test.ts), one number to a cell, says in a plain
// sentence why a part is not computed, names the exact fix for each blocked state, and has no spelling, no glossary and no (i) button
// of its own (copy as text stays; the picture, the print view and Save as a picture came with MM.D wave 2: `NumerologyPinnacles.svelte.test.ts`).
// The personal year, month and day panel has its own file.

import { type ChartState, type EntityView, stripPhones } from '@seshatlas/core';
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
import {
  ASOF,
  allOk,
  blocked,
  chartsFixture,
  gematriaEntry,
  numerologyBirthOnlyPayloadFixture,
  numerologyChaldeanPayloadFixture,
  numerologyDebtPayloadFixture,
  numerologyEntry,
  numerologyPayloadFixture,
  numerologySpellingOnlyPayloadFixture,
  ok,
} from './test-fixtures.js';

polyfillDialog();

const FOOTER = 'Computed by numerology v1. This is a calculation, not an interpretation.';
const GEM_FOOTER = 'Computed by gematria v1. This is a calculation, not an interpretation.';

type Entry = ReturnType<typeof numerologyEntry> | ReturnType<typeof gematriaEntry>;
async function mount(
  entry: Entry | null,
  states: ChartState[],
  over: {
    builtins?: boolean;
    locale?: 'en' | 'zh-CN' | 'zh-TW';
    payload?: unknown;
    entity?: EntityView;
  } = {},
) {
  settingsStore.reset();
  const charts = [
    ...(over.builtins ? structuredClone(await chartsFixture('en')) : []),
    ...(entry && states.some((s) => s.provider_id === entry.provider_id && s.status === 'ok')
      ? [over.payload === undefined ? entry : { ...entry, payload: over.payload }]
      : []),
  ];
  const entity = over.entity ?? entityView();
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
  const view = render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
  return { view, api };
}

const tabs = () => screen.getAllByRole('tab').map((t) => t.textContent?.trim());
const panel = () => screen.getByRole('tabpanel');
const table = (name: string) => within(panel()).getByRole('table', { name });
/** The text of every cell of a table's body, a row at a time (the row header first). */
const rowsOf = (name: string) =>
  Array.from(table(name).querySelectorAll('tbody tr')).map((tr) =>
    Array.from(tr.children).map((c) => c.textContent?.trim() ?? ''),
  );
const headsOf = (name: string) =>
  Array.from(table(name).querySelectorAll('thead th')).map((h) => h.textContent?.trim());
const section = (key: string) => panel().querySelector(`[data-section="${key}"]`) as HTMLElement;
const numerology = (payload = numerologyPayloadFixture(), states = [ok('numerology')], over = {}) =>
  mount(numerologyEntry(payload), states, over);

beforeEach(() => localStorage.clear());
afterEach(async () => {
  await setUiLocale('en');
});

describe('the Numerology tab', () => {
  it('is absent while the server sent no state for it, and comes after the Feng Shui tab once it did', async () => {
    const off = await mount(null, allOk(), { builtins: true });
    expect(tabs()).toHaveLength(3);
    expect(screen.queryByRole('tab', { name: /Numerology/ })).toBeNull();
    off.view.unmount();
    await mount(numerologyEntry(), [...allOk(), ok('numerology')], { builtins: true });
    expect(tabs()).toHaveLength(4);
    expect(tabs().at(-1)).toBe('Numerology');
  });

  it('shows the birth-date numbers and the name numbers, each a plain name with its number and compound in cells of their own (born 1993-01-29, "Tobias Lindqvist": computed, not a published value)', async () => {
    await numerology();
    await screen.findByRole('table', { name: 'Birth date numbers' });
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
      'Birth date numbers',
      'Name numbers',
      'Karmic Debt',
      'Karmic Lessons',
      'Pinnacles',
      'Challenges',
      'Bridge Numbers',
      'Personal year, month and day',
    ]);
    expect(headsOf('Birth date numbers')).toEqual(['Name of the number', 'Number', 'Compound']);
    // life path: day 29 = 11, month 1, year 1993 = 22; 11 + 1 + 22 = 34 = 7. Birthday: the day 29 = 11.
    expect(rowsOf('Birth date numbers')).toEqual([
      ['Life Path', '7', '34'],
      ['Birthday', '11', '29'],
    ]);
    // 66 = 3, 34 = 7, 32 = 5; maturity: life path 7 + expression 3 = 10 = 1.
    expect(rowsOf('Name numbers')).toEqual([
      ['Expression', '3', '66'],
      ['Soul Urge', '7', '34'],
      ['Personality', '5', '32'],
      ['Maturity', '1', '10'],
    ]);
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the pinnacles with the ages they run from and to, the challenges, the lessons and the bridge numbers, one number to a cell', async () => {
    await numerology();
    await screen.findByRole('table', { name: 'Pinnacles' });
    expect(headsOf('Pinnacles')).toEqual(['No.', 'Number', 'Compound', 'From age', 'To age']);
    // 36 minus the life path 7 is 29: the first ends at 29, the next two last nine years each, the fourth has no end.
    expect(rowsOf('Pinnacles')).toEqual([
      ['1', '3', '12', '0', '29'],
      ['2', '33', '33', '30', '38'],
      ['3', '9', '36', '39', '47'],
      ['4', '5', '23', '48', 'None'],
    ]);
    expect(rowsOf('Challenges')).toEqual([
      ['1', '1'],
      ['2', '2'],
      ['3', '1'],
      ['4', '3'],
    ]);
    expect(rowsOf('Karmic Lessons')).toEqual([['1', '7']]);
    expect(headsOf('Bridge Numbers')).toEqual(['Between', 'Number']);
    expect(rowsOf('Bridge Numbers')).toEqual([
      ['Life Path / Expression', '4'],
      ['Soul Urge / Personality', '2'],
    ]);
    // No karmic debt for this person: one plain word, no table.
    expect(section('karmic_debt')).toHaveTextContent('None');
    expect(within(section('karmic_debt')).queryByRole('table')).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the karmic debt numbers as numbers, a challenge of 0 and a master number as a soul urge (born 1984-10-19, "Ana Li": computed, not a published value)', async () => {
    await numerology(numerologyDebtPayloadFixture());
    await screen.findByRole('table', { name: 'Karmic Debt' });
    expect(headsOf('Karmic Debt')).toEqual(['From', 'Number']);
    // The day 19 is a debt number on its own; the expression adds to 19 as well.
    expect(rowsOf('Karmic Debt')).toEqual([
      ['Birthday', '19'],
      ['Expression', '19'],
    ]);
    expect(rowsOf('Name numbers')[1]).toEqual(['Soul Urge', '11', '11']);
    expect(rowsOf('Challenges')[0]).toEqual(['1', '0']);
    expect(rowsOf('Karmic Lessons')).toEqual([
      ['1', '2'],
      ['2', '4'],
      ['3', '6'],
      ['4', '7'],
      ['5', '8'],
    ]);
    // The age rule: 36 minus the life path 6 is 30.
    expect(rowsOf('Pinnacles')[0]).toEqual(['1', '2', '2', '0', '30']);
  });

  it('holds no cell that is two numbers with a space between them (the redactor reads that as a telephone number), on the page and in the copied text', async () => {
    const { view } = await numerology();
    await screen.findByRole('table', { name: 'Birth date numbers' });
    const cells = Array.from(panel().querySelectorAll('td, th')).map((c) => c.textContent ?? '');
    expect(cells.length).toBeGreaterThan(40);
    for (const c of cells) expect(stripPhones(c), c).toBe(c);
    view.unmount();
    // The copied text (core's) passes the same redactor untouched, in each language, for the fixtures that differ most.
    for (const p of [numerologyPayloadFixture(), numerologyDebtPayloadFixture()])
      for (const l of ['zh-CN', 'zh-TW', 'en'] as const)
        expect(stripPhones(numerologyEntry(p).rendered_text[l] ?? ''), l).not.toContain('[phone]');
  });

  it('says in one plain sentence which parts are not computed without a spelling, and links to the spelling on the entry', async () => {
    await numerology(numerologyBirthOnlyPayloadFixture());
    await screen.findByRole('table', { name: 'Birth date numbers' });
    expect(rowsOf('Birth date numbers')[0]).toEqual(['Life Path', '7', '34']);
    expect(rowsOf('Name numbers')).toEqual(
      ['Expression', 'Soul Urge', 'Personality', 'Maturity'].map((n) => [
        n,
        'Not computed: type a spelling on the entry.',
      ]),
    );
    expect(section('karmic_debt')).toHaveTextContent('Not computed: type a spelling on the entry.');
    expect(section('karmic_lessons')).toHaveTextContent(
      'Not computed: type a spelling on the entry.',
    );
    expect(rowsOf('Bridge Numbers')).toEqual([
      ['Life Path / Expression', 'Not computed: type a spelling on the entry.'],
      ['Soul Urge / Personality', 'Not computed: type a spelling on the entry.'],
    ]);
    // The pinnacles and the challenges need only the date.
    expect(rowsOf('Pinnacles')).toHaveLength(4);
    expect(rowsOf('Challenges')).toHaveLength(4);
    const spelling = within(panel()).getByRole('link', { name: 'Type a spelling on the entry' });
    expect(spelling).toHaveAttribute('href', expect.stringMatching(/\/edit#ef-spellings$/));
    expect(within(panel()).queryByRole('link', { name: 'Add a date of birth' })).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it('says in one plain sentence which parts are not computed without a birth, and links to the birth data', async () => {
    await numerology(numerologySpellingOnlyPayloadFixture());
    await screen.findByRole('table', { name: 'Birth date numbers' });
    expect(rowsOf('Birth date numbers')).toEqual([
      ['Life Path', 'Not computed: add a date of birth.'],
      ['Birthday', 'Not computed: add a date of birth.'],
    ]);
    expect(rowsOf('Name numbers')[0]).toEqual(['Expression', '3', '66']);
    expect(rowsOf('Name numbers')[3]).toEqual(['Maturity', 'Not computed: add a date of birth.']);
    expect(section('pinnacles')).toHaveTextContent('Not computed: add a date of birth.');
    expect(section('challenges')).toHaveTextContent('Not computed: add a date of birth.');
    expect(rowsOf('Bridge Numbers')).toEqual([
      ['Life Path / Expression', 'Not computed: add a date of birth.'],
      ['Soul Urge / Personality', '2'],
    ]);
    expect(within(panel()).getByRole('link', { name: 'Add a date of birth' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    expect(
      within(panel()).queryByRole('link', { name: 'Type a spelling on the entry' }),
    ).toBeNull();
  });

  it.each([
    [
      'spelling_unsupported',
      'Not computed: the spelling holds a letter that has no value in the table.',
    ],
    ['no_letters', 'Not computed: the spelling has no letter of this kind.'],
    ['a_reason_of_a_later_version', 'Not computed.'],
  ] as const)('a part with the reason %s: one sentence', async (reason, sentence) => {
    const p = numerologyBirthOnlyPayloadFixture();
    await numerology({ ...p, expression: { status: 'unavailable', reason } as never });
    await screen.findByRole('table', { name: 'Birth date numbers' });
    expect(rowsOf('Name numbers')[0]).toEqual(['Expression', sentence]);
  });

  it('shows the pack, the school, the master numbers and the rules the chart was made with, and the footer; the Chaldean school keeps no master number', async () => {
    const on = await numerology();
    await screen.findByRole('table', { name: 'Birth date numbers' });
    expect(panel()).toHaveTextContent(
      'Chart-data pack: numerology-default@1.0.0; School: Pythagorean; Master numbers 11, 22 and 33; Y a consonant; life path from the reduced parts',
    );
    expect(screen.getByText(FOOTER)).toBeInTheDocument();
    on.view.unmount();
    await numerology(numerologyChaldeanPayloadFixture());
    await screen.findByRole('table', { name: 'Birth date numbers' });
    expect(panel()).toHaveTextContent('School: Chaldean; Master numbers None;');
    // Without a master number the day 29 is 2, not 11, and its compound 29 still stands beside it.
    expect(rowsOf('Birth date numbers')[1]?.slice(1)).toEqual(['2', '29']);
  });

  it('shows no spelling and no letter-by-letter breakdown, opens as the tables with no picture drawn, offers the print view and Save as a picture (MM.D wave 2, an approved flip), has no glossary and no (i) button, and still offers to copy the chart as text', async () => {
    await numerology();
    await screen.findByRole('table', { name: 'Birth date numbers' });
    expect(panel()).not.toHaveTextContent(/Tobias|Lindqvist|spelling:/i);
    expect(screen.getByRole('link', { name: 'Print view' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save as a picture' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy as Markdown' })).toBeInTheDocument();
    expect(panel().querySelector('.num svg, .num img, .num canvas')).toBeNull();
    expect(within(panel()).queryByRole('button', { name: /^(i|info|about|what)/i })).toBeNull();
    expect(panel().querySelector('[data-background], [data-glossary]')).toBeNull();
  });

  it('shows the failure line for a payload that is not a numerology payload (a stored chart is data)', async () => {
    await numerology(undefined, [ok('numerology')], { payload: { life_path: {} } });
    expect(await screen.findByText('The chart could not be loaded.')).toBeInTheDocument();
    expect(screen.getByText(FOOTER)).toBeInTheDocument();
  });

  it('reads a payload with no labels (the school shows under its built-in name)', async () => {
    await numerology(undefined, [ok('numerology')], {
      payload: { ...numerologyPayloadFixture(), labels: undefined },
    });
    await screen.findByRole('table', { name: 'Birth date numbers' });
    expect(panel()).toHaveTextContent('School: Pythagorean');
  });
});

describe('the Numerology tab in Chinese', () => {
  it('is written in zh-CN with the headings core uses in the copied text, and no sentence says what a number means', async () => {
    const { view } = await numerology(undefined, [ok('numerology')], { locale: 'zh-CN' });
    await setUiLocale('zh-CN');
    expect(await screen.findByRole('table', { name: '出生日期数字' })).toBeInTheDocument();
    const cn = numerologyEntry().rendered_text['zh-CN'] ?? '';
    for (const word of [
      '数字命理',
      '生命路径数',
      '生日数',
      '表达数',
      '灵魂渴望数',
      '人格数',
      '成熟数',
      '业力债数',
      '业力课题',
      '巅峰数',
      '挑战数',
      '桥梁数',
      '复合数',
      '起始年龄',
      '结束年龄',
      '毕达哥拉斯',
      '大师数 11、22 和 33',
      'Y 为辅音',
      '生命路径：各部分先化简',
    ]) {
      expect(cn, `core's copied text uses ${word}`).toContain(word);
    }
    expect(rowsOf('出生日期数字')).toEqual([
      ['生命路径数', '7', '34'],
      ['生日数', '11', '29'],
    ]);
    expect(rowsOf('姓名数字')[1]).toEqual(['灵魂渴望数', '7', '34']);
    expect(rowsOf('桥梁数')[0]).toEqual(['生命路径数 / 表达数', '4']);
    expect(rowsOf('巅峰数')[3]).toEqual(['4', '5', '23', '48', '无']);
    expect(panel()).toHaveTextContent('排盘资料包: numerology-default@1.0.0; 流派: 毕达哥拉斯');
    expect(panel()).toHaveTextContent('大师数 11、22 和 33; Y 为辅音; 生命路径：各部分先化简');
    // The tab's own words (the dialog of Save as a picture, closed, sits in the panel and has its own catalog strings).
    expect(panel().querySelector('.num')?.textContent).not.toContain('会');
    expect(await axeViolations()).toEqual([]);
    view.unmount();
  });

  it('says the parts that are not computed in zh-CN, and in Traditional Chinese with the names core writes there', async () => {
    await numerology(numerologyBirthOnlyPayloadFixture(), [ok('numerology')], { locale: 'zh-CN' });
    await setUiLocale('zh-CN');
    expect(await screen.findByRole('table', { name: '出生日期数字' })).toBeInTheDocument();
    expect(rowsOf('姓名数字')[0]).toEqual(['表达数', '未计算：请在条目上输入拼写。']);
    expect(within(panel()).getByRole('link', { name: '在条目上输入拼写' })).toBeInTheDocument();
  });

  it('is written in Traditional Chinese', async () => {
    await numerology(undefined, [ok('numerology')], { locale: 'zh-TW' });
    await setUiLocale('zh-TW');
    expect(await screen.findByRole('table', { name: '出生日期數字' })).toBeInTheDocument();
    expect(rowsOf('出生日期數字')[0]).toEqual(['生命路徑數', '7', '34']);
    expect(rowsOf('姓名數字')[1]).toEqual(['靈魂渴望數', '7', '34']);
    expect(await axeViolations()).toEqual([]);
  });
});

describe('a numerology chart that cannot be shown says the exact fix', () => {
  const open = async (reason: NonNullable<ChartState['reason']>) => {
    await mount(null, [...allOk(), blocked('numerology', reason)], { builtins: true });
    await userEvent.click(screen.getByRole('tab', { name: 'Numerology (not shown)' }));
  };
  const link = (name: string) => within(panel()).getByRole('link', { name });

  it('birth_missing: a date of birth or a spelling is enough, and neither a time of day nor a place is needed', async () => {
    await open('birth_missing');
    expect(panel()).toHaveTextContent(
      'Add a date of birth or type a spelling on the entry to see this chart. No time of day and no place are needed.',
    );
    expect(link('Add a date of birth')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    expect(link('Type a spelling on the entry')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#ef-spellings$/),
    );
    expect(within(panel()).getAllByRole('link')).toHaveLength(2);
    expect(await axeViolations()).toEqual([]);
  });

  it('spelling_unsupported: check the spelling on the entry', async () => {
    await open('spelling_unsupported');
    expect(panel()).toHaveTextContent(
      'The spelling holds a letter that has no value in the table. Check the spelling on the entry.',
    );
    expect(link('Check the spelling on the entry')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#ef-spellings$/),
    );
    expect(within(panel()).getAllByRole('link')).toHaveLength(1);
  });

  it('date_out_of_range: names the dates and cites no 1582 gap', async () => {
    await open('date_out_of_range');
    expect(panel()).toHaveTextContent(
      'the numerology numbers are worked out for the dates 1582-10-15 to 9999-12-31. Seshatlas does not guess outside them.',
    );
    expect(panel()).not.toHaveTextContent(/5 to 14 October/);
    expect(link('Edit the birth data')).toBeInTheDocument();
  });

  it.each([
    ['option_invalid', /A chart option in the settings is not valid\./],
    ['school_unknown', /The school chosen in the chart settings is not in the chart-data pack/],
    ['chart_data_invalid', /The chart-data pack in use is not valid\./],
  ] as const)(
    '%s reads right as it is and sends the person to the chart settings',
    async (reason, sentence) => {
      await open(reason);
      expect(panel().textContent).toMatch(sentence);
      expect(link('Open the chart settings')).toHaveAttribute(
        'href',
        expect.stringMatching(/\/settings#charts$/),
      );
    },
  );

  it('is written in zh-CN', async () => {
    await mount(null, [...allOk(), blocked('numerology', 'birth_missing')], {
      builtins: true,
      locale: 'zh-CN',
    });
    await setUiLocale('zh-CN');
    await userEvent.click(await screen.findByRole('tab', { name: '数字命理（暂无）' }));
    expect(panel()).toHaveTextContent(
      '补上出生日期，或在条目上输入拼写，即可看到这张盘；不需要时刻，也不需要地点。',
    );
    expect(within(panel()).getByRole('link', { name: '补上出生日期' })).toBeInTheDocument();
    expect(within(panel()).getByRole('link', { name: '在条目上输入拼写' })).toBeInTheDocument();
    expect(panel().textContent).not.toContain('会');
    expect(await axeViolations()).toEqual([]);
  });
});

describe('the Gematria tab', () => {
  const gem = (states = [ok('gematria')], over = {}) => mount(gematriaEntry(), states, over);

  it('is absent while the server sent no state for it, and is the last tab once it did', async () => {
    const off = await mount(null, allOk(), { builtins: true });
    expect(screen.queryByRole('tab', { name: /Gematria/ })).toBeNull();
    off.view.unmount();
    await mount(gematriaEntry(), [...allOk(), ok('gematria')], { builtins: true });
    expect(tabs().at(-1)).toBe('Gematria');
  });

  it('shows the value of the Hebrew spelling in the five ciphers, one number to a cell, and nothing about a letter or a word (שלום: 300 + 30 + 6 + 40 = 376 and 936 with the final mem; computed, not a published value)', async () => {
    await gem();
    await screen.findByRole('table', { name: 'Values' });
    expect(headsOf('Values')).toEqual(['Cipher', 'Value']);
    expect(rowsOf('Values')).toEqual([
      ['Standard', '376'],
      ['With final letters', '936'],
      ['Ordinal', '52'],
      ['Small', '16'],
      ['Atbash', '112'],
    ]);
    expect(panel()).toHaveTextContent('Chart-data pack: gematria-default@1.0.0; School: Common');
    expect(screen.getByText(GEM_FOOTER)).toBeInTheDocument();
    expect(panel()).not.toHaveTextContent(/שלום|spelling:/i);
    const cells = Array.from(panel().querySelectorAll('td, th')).map((c) => c.textContent ?? '');
    for (const c of cells) expect(stripPhones(c), c).toBe(c);
    expect(await axeViolations()).toEqual([]);
  });

  it('has no birth panel, no print link, no picture button, no glossary and no (i) button, and still offers to copy the chart as text', async () => {
    await gem();
    await screen.findByRole('table', { name: 'Values' });
    expect(within(panel()).queryByText('Personal year, month and day')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Print view' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save as a picture' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy as Markdown' })).toBeInTheDocument();
    expect(panel().querySelector('.gem svg, .gem img, .gem canvas')).toBeNull();
    expect(within(panel()).queryByRole('button', { name: /^(i|info|about|what)/i })).toBeNull();
  });

  it('shows the failure line for a payload that is not a gematria payload', async () => {
    await gem([ok('gematria')], { payload: { values: { standard: 'x' } } });
    expect(await screen.findByText('The chart could not be loaded.')).toBeInTheDocument();
  });

  it('shows a cipher name the labels do not hold under its built-in name, else its id, and reads a payload with no labels', async () => {
    const p = JSON.parse(JSON.stringify(gematriaEntry().payload));
    await mount(gematriaEntry(), [ok('gematria')], {
      payload: { ...p, values: { standard: 376, 'my-cipher': 7 }, labels: undefined },
    });
    await screen.findByRole('table', { name: 'Values' });
    expect(rowsOf('Values')).toEqual([
      ['Standard', '376'],
      ['my-cipher', '7'],
    ]);
  });

  it('is written in zh-CN with the names core uses in the copied text, and in Traditional Chinese', async () => {
    const on = await gem([ok('gematria')], { locale: 'zh-CN' });
    await setUiLocale('zh-CN');
    expect(await screen.findByRole('table', { name: '数值' })).toBeInTheDocument();
    const cn = gematriaEntry().rendered_text['zh-CN'] ?? '';
    for (const word of [
      '希伯来字母数值',
      '标准值',
      '含末尾字母',
      '序数值',
      '小数值',
      '阿特巴什',
      '通用',
    ])
      expect(cn, `core's copied text uses ${word}`).toContain(word);
    expect(rowsOf('数值').map((r) => r[0])).toEqual([
      '标准值',
      '含末尾字母',
      '序数值',
      '小数值',
      '阿特巴什',
    ]);
    expect(panel()).toHaveTextContent('流派: 通用');
    expect(panel().textContent).not.toContain('会');
    expect(await axeViolations()).toEqual([]);
    on.view.unmount();
    await gem([ok('gematria')], { locale: 'zh-TW' });
    await setUiLocale('zh-TW');
    expect(await screen.findByRole('table', { name: '數值' })).toBeInTheDocument();
    expect(rowsOf('數值')[1]).toEqual(['含末尾字母', '936']);
  });

  it('spelling_missing: type a spelling in Hebrew letters on the entry; no date of birth is needed', async () => {
    await mount(null, [...allOk(), blocked('gematria', 'spelling_missing')], { builtins: true });
    await userEvent.click(screen.getByRole('tab', { name: 'Gematria (not shown)' }));
    expect(panel()).toHaveTextContent(
      'Type a spelling in Hebrew letters on the entry to see this chart. No date of birth is needed.',
    );
    expect(
      within(panel()).getByRole('link', { name: 'Type a spelling in Hebrew letters on the entry' }),
    ).toHaveAttribute('href', expect.stringMatching(/\/edit#ef-spellings$/));
    expect(within(panel()).getAllByRole('link')).toHaveLength(1);
    expect(await axeViolations()).toEqual([]);
  });

  it('spelling_missing is written in zh-CN', async () => {
    await mount(null, [...allOk(), blocked('gematria', 'spelling_missing')], {
      builtins: true,
      locale: 'zh-CN',
    });
    await setUiLocale('zh-CN');
    await userEvent.click(await screen.findByRole('tab', { name: '希伯来字母数值（暂无）' }));
    expect(panel()).toHaveTextContent(
      '请在条目上输入希伯来字母的拼写，即可看到这张盘；不需要出生日期。',
    );
    expect(
      within(panel()).getByRole('link', { name: '在条目上输入希伯来字母的拼写' }),
    ).toBeInTheDocument();
  });
});
