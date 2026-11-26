// The Vedic tab of the Charts section (MM.5a, SPEC 12.13): it exists only while the server sent a state for it, shows the tables of names
// and numbers of the probe chart (the payload of core's provider: `computed, not a published value`; the dasha tree is built by core's own
// kernel), one value to a cell, level 3 of the dasha behind a fold, says in a plain sentence why a part that needs the place is not shown,
// names the exact fix for each blocked state, and opens as the tables (the picture, the print view and Save as a picture came with MM.5f and
// are covered by `VedicChart.pictures.svelte.test.ts`; no glossary and no (i) button here, copy as text stays).
// (`EntityCharts.svelte.test.ts` covers the rest of the section.)

import { type ChartState, stripPhones, type VedicPayload } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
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
  ok,
  vedicEntry,
  vedicPayloadFixture,
} from './test-fixtures.js';

polyfillDialog();

const FOOTER = 'Computed by vedic v1. This is a calculation, not an interpretation.';
const TAB = 'Vedic';
const TAB_BLOCKED = `${TAB} (not shown)`;

async function mount(
  states: ChartState[],
  over: { builtins?: boolean; locale?: 'en' | 'zh-CN' | 'zh-TW'; payload?: unknown } = {},
) {
  settingsStore.reset();
  const entry = vedicEntry();
  const charts = [
    ...(over.builtins ? structuredClone(await chartsFixture('en')) : []),
    ...(states.some((s) => s.provider_id === 'vedic' && s.status === 'ok')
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
/** The value of the row whose label is `label` in a two-column table. */
const cellValue = (name: string, label: string) => {
  const row = rowsOf(name).find((r) => r[0] === label);
  if (!row) throw new Error(`no row "${label}" in "${name}"`);
  return row[1];
};
const shown = (state: ChartState[] = [ok('vedic')], over = {}) => mount(state, over);

beforeEach(() => localStorage.clear());
afterEach(async () => {
  await setUiLocale('en');
});

describe('the Vedic tab', () => {
  it('is absent while the server sent no state for it, and is the last tab once it did', async () => {
    const off = await mount(allOk(), { builtins: true });
    expect(tabs()).toHaveLength(3);
    expect(screen.queryByRole('tab', { name: new RegExp(TAB) })).toBeNull();
    off.view.unmount();
    await mount([...allOk(), ok('vedic')], { builtins: true });
    expect(tabs()).toHaveLength(4);
    expect(tabs().at(-1)).toBe(TAB);
  });

  it('shows the nine grahas, one value to a cell (the probe chart, computed, not a published value)', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Grahas' });
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
      'Grahas',
      'Lagna (Ascendant)',
      'Houses',
      'Dasha',
      'Running periods',
      'Panchang',
      'Sunrise, sunset and the parts of the day',
    ]);
    const heads = Array.from(table('Grahas').querySelectorAll('thead th')).map((h) =>
      h.textContent?.trim(),
    );
    expect(heads).toEqual([
      'Graha',
      'Sidereal longitude',
      'Rashi',
      'Degrees in the rashi',
      'Nakshatra',
      'Pada',
      'Lord',
      'Retrograde',
      'House',
      'Dignity',
    ]);
    const rows = rowsOf('Grahas');
    expect(rows).toHaveLength(9);
    expect(rows[0]).toEqual([
      'Sun',
      '271.1235',
      'Makara',
      '1.1235',
      'Uttara Ashadha',
      '2',
      'Sun',
      'no',
      '10',
      '-',
    ]);
    // A retrograde mark, a dignity name (a name, as it stands: no gloss), the nodes by their own names, and the lord of a nakshatra.
    expect(rows[2]).toEqual([
      'Mars',
      '236.0245',
      'Vrischika',
      '26.0245',
      'Jyeshtha',
      '3',
      'Mercury',
      'no',
      '8',
      'Own',
    ]);
    expect(rows[3]?.[7]).toBe('yes');
    expect(rows.map((r) => r[0])).toEqual([
      'Sun',
      'Moon',
      'Mars',
      'Mercury',
      'Jupiter',
      'Venus',
      'Saturn',
      'Rahu',
      'Ketu',
    ]);
    expect(rows[7]?.slice(0, 3)).toEqual(['Rahu', '292.8512', 'Makara']);
    expect(await axeViolations()).toEqual([]);
  });

  it('holds no value that is two numbers or two dates with a space between them (the redactor reads that as a telephone number)', async () => {
    const { entry } = await shown();
    await screen.findByRole('table', { name: 'Grahas' });
    const cells = Array.from(panel().querySelectorAll('td, th')).map((c) => c.textContent ?? '');
    expect(cells.length).toBeGreaterThan(300);
    for (const c of cells) expect(stripPhones(c), c).toBe(c);
    // The copied text (core's) passes the same redactor untouched, in each language.
    for (const l of ['zh-CN', 'zh-TW', 'en'] as const)
      expect(stripPhones(entry.rendered_text[l] ?? ''), l).not.toContain('[phone]');
  });

  it('shows the Ascendant and the twelve houses by the rashi of each cusp', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Lagna (Ascendant)' });
    expect(rowsOf('Lagna (Ascendant)')).toEqual([
      ['Sidereal longitude', '9.0232'],
      ['Rashi', 'Mesha'],
      ['Degrees in the rashi', '9.0232'],
      ['Nakshatra', 'Ashvini'],
      ['Pada', '3'],
      ['Lord', 'Ketu'],
    ]);
    const houses = rowsOf('Houses (Whole Sign)');
    expect(houses).toHaveLength(12);
    expect(houses[0]).toEqual(['1', '0.0000', 'Mesha', '0.0000']);
    expect(houses[9]).toEqual(['10', '270.0000', 'Makara', '0.0000']);
    expect(houses[11]).toEqual(['12', '330.0000', 'Meena', '0.0000']);
  });

  it('shows the dasha: its facts, the balance, levels 1 and 2 open, level 3 behind a fold, then the periods running at the read-as-of date', async () => {
    const user = userEvent.setup({ delay: null });
    await shown();
    await screen.findByRole('table', { name: 'Dasha' });
    expect(rowsOf('Dasha')).toEqual([
      ['System', 'Vimshottari'],
      ['Year length', 'sidereal, 365.256364 days'],
      ['Lord at birth', 'Venus'],
      ['Balance at birth', '8.635929 years, 3154.3 days'],
    ]);
    expect(panel()).toHaveTextContent(
      'The first period began before the birth: its start is where the whole period began, and the balance is what was left of it at birth.',
    );
    const open = rowsOf('Levels 1 and 2');
    expect(open).toHaveLength(9 + 81);
    // The first period begins before the birth: its start is where the whole period began (a test vector from the Moon at
    // 140.90938 degrees, not a published value: the status file's hand-worked 11:19:15 is for the unrounded longitude).
    expect(open[0]).toEqual(['1', 'Venus', '1978-09-04T11:19:36Z', '1998-09-04T14:22:53Z']);
    expect(open[1]?.slice(0, 2)).toEqual(['2', 'Venus']);
    expect(open[10]?.slice(0, 2)).toEqual(['1', 'Sun']);
    // Level 3 is folded: nine groups, none of their rows in the page until one is opened.
    const folds = Array.from(panel().querySelectorAll('details'));
    expect(folds).toHaveLength(9);
    expect(folds[0]?.querySelector('summary')).toHaveTextContent('Level 3, Venus');
    expect(screen.queryByRole('table', { name: 'Level 3, Venus' })).toBeNull();
    const fold = folds[0]?.querySelector('summary') as HTMLElement;
    await user.click(fold);
    expect(await screen.findByRole('table', { name: 'Level 3, Venus' })).toBeInTheDocument();
    const three = rowsOf('Level 3, Venus');
    expect(three).toHaveLength(81);
    expect(three[0]?.slice(0, 2)).toEqual(['3', 'Venus']);
    expect(screen.queryByRole('table', { name: 'Level 3, Sun' })).toBeNull();
    await user.click(fold);
    await waitFor(() => expect(screen.queryByRole('table', { name: 'Level 3, Venus' })).toBeNull());
    // The chain at the as-of date (2026-11-05): five levels, the last two marked, nothing said about what they mean.
    expect(cellValue('As of (UTC)', 'As of (UTC)')).toBe('2026-11-05T04:00:00Z');
    const chain = rowsOf('Running periods');
    expect(chain.map((r) => r[0])).toEqual([
      '1',
      '2',
      '3',
      '4, not in common use',
      '5, not in common use',
    ]);
    expect(chain[0]?.[1]).toBe('Rahu');
    for (const r of chain)
      expect((r[2] ?? '') <= '2026-11-05T04:00:00Z' && '2026-11-05T04:00:00Z' < (r[3] ?? '')).toBe(
        true,
      );
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the panchang of the moment of birth, each element and its number in cells of their own', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Panchang' });
    expect(rowsOf('Panchang')).toEqual([
      ['Tithi', 'Panchami'],
      ['Tithi number', '20'],
      ['Paksha', 'Krishna'],
      ['Nakshatra', 'Purva Phalguni'],
      ['Pada', '3'],
      ['Yoga', 'Saubhagya'],
      ['Yoga number', '4'],
      ['Karana', 'Kaulava'],
      ['Karana number', '39'],
      ['Weekday', 'Monday'],
      ['Vara', 'Soma'],
    ]);
  });

  it('shows sunrise and sunset, then the hora, the choghadiya and the parts of the day by their names, with no label on any of them', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Parts of the day' });
    expect(rowsOf('Sunrise, sunset and the parts of the day')).toEqual([
      ['Sunrise (UTC)', '1990-01-15T01:21:31Z'],
      ['Sunset (UTC)', '1990-01-15T11:59:40Z'],
      ['Next sunrise (UTC)', '1990-01-16T01:21:26Z'],
    ]);
    expect(rowsOf('Parts of the day')).toEqual([
      ['Hora 6, Venus', '1990-01-15T05:47:25Z', '1990-01-15T06:40:36Z'],
      ['Choghadiya, day slot 4, Rog', '1990-01-15T05:20:49Z', '1990-01-15T06:40:35Z'],
      ['Rahu Kaal', '1990-01-15T02:41:17Z', '1990-01-15T04:01:03Z'],
      ['Gulika', '1990-01-15T08:00:22Z', '1990-01-15T09:20:08Z'],
      ['Yamaganda', '1990-01-15T05:20:49Z', '1990-01-15T06:40:36Z'],
    ]);
    expect(panel().textContent).not.toMatch(
      /good|bad|auspicious|inauspicious|lucky|unlucky|favourable|fortunate|benefic|malefic|strong|weak/i,
    );
  });

  it('shows the pack, the school and the options the chart was made with, and the footer', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Grahas' });
    expect(panel()).toHaveTextContent(
      'Chart-data pack: vedic-default@1.0.0; School: default; Ayanamsa: Lahiri (Chitrapaksha), 23.721454; Node: True node; House system: Whole Sign; Day begins: Sunrise at the birth place; Ephemeris: astronomy-engine 2.1.19, swiss 2.10.3',
    );
    expect(screen.getByText(FOOTER)).toBeInTheDocument();
  });

  it('shows the approximate-time line as the other charts do, and none for an exact time', async () => {
    const on = await shown([ok('vedic', { approximate_time: true })]);
    await screen.findByRole('table', { name: 'Grahas' });
    expect(panel()).toHaveTextContent(/The birth time is approximate/);
    on.view.unmount();
    await shown();
    await screen.findByRole('table', { name: 'Grahas' });
    expect(panel()).not.toHaveTextContent(/The birth time is approximate/);
  });

  it('opens as the tables with no picture drawn, offers the print view and Save as a picture (MM.5f), has no glossary and no (i) button, and still offers to copy the chart as text', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Grahas' });
    expect(screen.getByRole('link', { name: 'Print view' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save as a picture' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy as Markdown' })).toBeInTheDocument();
    expect(panel().querySelector('.vd svg, .vd img, .vd canvas')).toBeNull();
    expect(within(panel()).queryByRole('button', { name: /^(i|info|about|what)/i })).toBeNull();
    expect(panel().querySelector('[data-background], [data-glossary]')).toBeNull();
  });

  it('shows the failure line for a payload that is not a Vedic payload (a stored chart is data)', async () => {
    await shown([ok('vedic')], { payload: { grahas: [] } });
    expect(await screen.findByText('The chart could not be loaded.')).toBeInTheDocument();
    expect(screen.getByText(FOOTER)).toBeInTheDocument();
  });

  it('opens on the first tab when the switch was turned off while the tab was remembered', async () => {
    chooseChart('vedic');
    const { view } = await mount([ok('ziwei'), ok('vedic')], { builtins: true });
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

describe('the parts that need the birth place', () => {
  /** The chart of a person with no place, or whose place may not leave: the place-derived parts are `unavailable`. */
  const without = (reason: string): unknown => {
    const p = vedicPayloadFixture() as unknown as Record<string, unknown>;
    const gone = { status: 'unavailable', reason };
    return {
      ...p,
      grahas: (p.grahas as { house: number | null }[]).map((g) => ({ ...g, house: null })),
      lagna: gone,
      houses: gone,
      panchang: { ...(p.panchang as object), vara: gone, day: gone },
    };
  };
  const SENTENCE = {
    location_required: 'Not shown: this part needs the birth place (latitude and longitude).',
    place_withheld: 'Not shown: the birth place is not part of this export.',
    no_sunrise: 'There is no sunrise on this day at this place (polar day or night).',
    other: 'Not shown.',
  } as const;

  it.each(['location_required', 'place_withheld', 'no_sunrise'] as const)(
    '%s: the Ascendant, the houses, the weekday and the day say so in a plain sentence, and the grahas show no house',
    async (reason) => {
      await shown([ok('vedic')], { payload: without(reason) });
      await screen.findByRole('table', { name: 'Grahas' });
      expect(panel().querySelectorAll('[data-section="lagna"] .note')[0]).toHaveTextContent(
        SENTENCE[reason],
      );
      expect(panel().querySelector('[data-section="houses"]')).toHaveTextContent(SENTENCE[reason]);
      expect(panel().querySelector('[data-section="day"]')).toHaveTextContent(SENTENCE[reason]);
      expect(cellValue('Panchang', 'Weekday')).toBe(SENTENCE[reason]);
      // Nothing is put in the place of the missing parts: no weekday of the calendar day, no sunrise, no house.
      expect(rowsOf('Panchang').some((r) => r[0] === 'Vara')).toBe(false);
      expect(screen.queryByRole('table', { name: 'Parts of the day' })).toBeNull();
      expect(screen.queryByRole('table', { name: 'Lagna (Ascendant)' })).toBeNull();
      expect(rowsOf('Grahas').map((r) => r[8])).toEqual(Array(9).fill('-'));
      // The place-free parts are as they were.
      expect(cellValue('Panchang', 'Tithi')).toBe('Panchami');
      expect(rowsOf('Levels 1 and 2')).toHaveLength(90);
      expect(await axeViolations()).toEqual([]);
    },
  );

  it('location_required offers the one link that fixes it, once; place_withheld offers none', async () => {
    const on = await shown([ok('vedic')], { payload: without('location_required') });
    await screen.findByRole('table', { name: 'Grahas' });
    const links = within(panel()).getAllByRole('link', {
      name: 'Add a birth place for the Ascendant, the houses and the sunrise',
    });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', expect.stringMatching(/\/edit#birth$/));
    on.view.unmount();
    await shown([ok('vedic')], { payload: without('place_withheld') });
    await screen.findByRole('table', { name: 'Grahas' });
    // The print view is a link of the tab since MM.5f: the fix for the place is the one that is not offered.
    expect(
      within(panel()).queryAllByRole('link', {
        name: 'Add a birth place for the Ascendant, the houses and the sunrise',
      }),
    ).toHaveLength(0);
  });

  it('says "Not shown." for a reason this version does not know, and does not throw', async () => {
    await shown([ok('vedic')], { payload: without('a_reason_from_a_later_version') });
    await screen.findByRole('table', { name: 'Grahas' });
    expect(panel().querySelector('[data-section="houses"]')).toHaveTextContent(SENTENCE.other);
    expect(cellValue('Panchang', 'Weekday')).toBe('Not shown.');
  });

  it('the midnight weekday has no sunrise to show, but still names the weekday', async () => {
    const p = without('location_required') as { panchang: object };
    await shown([ok('vedic')], {
      payload: {
        ...p,
        panchang: { ...p.panchang, vara: { status: 'ok', day: 'sunday', basis: 'midnight' } },
      },
    });
    await screen.findByRole('table', { name: 'Grahas' });
    expect(cellValue('Panchang', 'Weekday')).toBe('Sunday');
  });
});

describe('a payload read from stored data', () => {
  it('shows a name the labels do not hold as its key, capitalised, and a lord the catalog does not know by the pack', async () => {
    const p = JSON.parse(JSON.stringify(vedicPayloadFixture())) as VedicPayload;
    p.labels.nakshatra = {};
    p.labels.lord = { mangala: 'Mangala' };
    p.dasha.periods[0] = {
      ...(p.dasha.periods[0] as VedicPayload['dasha']['periods'][number]),
      lord: 'mangala',
    };
    p.grahas[1] = { ...(p.grahas[1] as VedicPayload['grahas'][number]), dignity: 'moolatrikona' };
    await shown([ok('vedic')], { payload: p });
    await screen.findByRole('table', { name: 'Grahas' });
    expect(rowsOf('Grahas')[1]?.[4]).toBe('Purva Phalguni');
    expect(rowsOf('Grahas')[1]?.[9]).toBe('Moolatrikona');
    expect(rowsOf('Levels 1 and 2')[0]?.[1]).toBe('Mangala');
  });

  it('reads a payload with no labels at all', async () => {
    const p = JSON.parse(JSON.stringify(vedicPayloadFixture())) as Record<string, unknown>;
    p.labels = undefined;
    await shown([ok('vedic')], { payload: p });
    await screen.findByRole('table', { name: 'Grahas' });
    expect(rowsOf('Grahas')[0]?.[2]).toBe('Makara');
    expect(rowsOf('Houses (Whole Sign)')[0]?.[2]).toBe('-');
  });

  it('shows "None" for a read-as-of date outside the periods listed', async () => {
    const p = JSON.parse(JSON.stringify(vedicPayloadFixture())) as VedicPayload;
    p.dasha.running = null;
    await shown([ok('vedic')], { payload: p });
    await screen.findByRole('table', { name: 'Grahas' });
    expect(panel()).toHaveTextContent(
      'None: the read-as-of date falls outside the periods listed above.',
    );
    expect(screen.queryByRole('table', { name: 'Running periods' })).toBeNull();
  });
});

describe('the Vedic tab in Chinese', () => {
  it('is written in zh-CN with the headings core uses in the copied text', async () => {
    const { entry } = await mount([ok('vedic')], { locale: 'zh-CN' });
    await setUiLocale('zh-CN');
    expect(await screen.findByRole('table', { name: '九曜（Grahas）' })).toBeInTheDocument();
    const cn = entry.rendered_text['zh-CN'] ?? '';
    for (const word of [
      '九曜（Grahas）',
      '上升点（Lagna）',
      '宫位',
      'Dasha',
      'Panchang',
      '恒星黄经',
      '主星',
      '逆行',
      '状态（Dignity）',
      '在计算时刻运行的周期',
    ]) {
      expect(cn, `core's copied text uses ${word}`).toContain(word);
    }
    expect(rowsOf('九曜（Grahas）')[7]?.[0]).toBe('罗睺');
    expect(rowsOf('九曜（Grahas）')[0]?.[0]).toBe('太阳');
    expect(rowsOf('九曜（Grahas）')[2]?.[9]).toBe('Own');
    expect(cellValue('Panchang', '星期')).toBe('星期一');
    expect(screen.getByRole('table', { name: '在计算时刻运行的周期' })).toBeInTheDocument();
    // The tab's own words (the dialog of Save as a picture, closed, sits in the panel and has its own catalog strings).
    expect(panel().querySelector('.vd')?.textContent).not.toContain('会');
    expect(await axeViolations()).toEqual([]);
  });

  it('is written in Traditional Chinese', async () => {
    await mount([ok('vedic')], { locale: 'zh-TW' });
    await setUiLocale('zh-TW');
    expect(await screen.findByRole('table', { name: '九曜（Grahas）' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: '上升點（Lagna）' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('a Vedic chart that cannot be shown says the exact fix', () => {
  const open = async (reason: NonNullable<ChartState['reason']>) => {
    await mount([...allOk(), blocked('vedic', reason)], { builtins: true });
    await userEvent.click(screen.getByRole('tab', { name: TAB_BLOCKED }));
  };
  const link = (name: string) => within(panel()).getByRole('link', { name });

  it('birth_missing: add the birth data (the built-in sentence reads right: a time is needed)', async () => {
    await open('birth_missing');
    expect(panel()).toHaveTextContent(/No birth data is recorded\. Add the birth date and time/);
    expect(link('Edit the birth data')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('birth_time_unknown: the Moon, the Ascendant and the dasha need the time of birth', async () => {
    await open('birth_time_unknown');
    expect(panel()).toHaveTextContent(
      'The time of birth is not known. The Moon, the Ascendant and the dasha depend on it, so add the time of birth (exact or approximate) to see this chart; Seshatlas never guesses one.',
    );
    expect(link('Add a time of birth: the chart needs it')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    expect(within(panel()).getAllByRole('link')).toHaveLength(1);
    expect(await axeViolations()).toEqual([]);
  });

  it('date_out_of_range: names the years from the code and cites no 1582 gap', async () => {
    await open('date_out_of_range');
    expect(panel()).toHaveTextContent(
      /the Vedic chart is worked out for the years 1000 to 3000\. Seshatlas does not guess outside them/,
    );
    expect(panel()).not.toHaveTextContent(/1582/);
    expect(link('Edit the birth data')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('ephemeris_unavailable: the sidereal zodiac and the lunar nodes need the Swiss Ephemeris, and no other chart is drawn in its place', async () => {
    await open('ephemeris_unavailable');
    expect(panel()).toHaveTextContent(
      /This chart needs the Swiss Ephemeris, because the sidereal zodiac and the lunar nodes \(Rahu and Ketu\) need it/,
    );
    expect(panel()).toHaveTextContent(
      /does not draw it with another ephemeris or without the nodes/,
    );
    expect(panel()).not.toHaveTextContent(/tropical zodiac/);
    expect(link('Open the chart settings')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/settings#charts$/),
    );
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

  it('is written in zh-CN', async () => {
    await mount([...allOk(), blocked('vedic', 'ephemeris_unavailable')], {
      builtins: true,
      locale: 'zh-CN',
    });
    await setUiLocale('zh-CN');
    await userEvent.click(await screen.findByRole('tab', { name: '吠陀占星（暂无）' }));
    expect(panel()).toHaveTextContent(
      '这张盘需要瑞士星历，因为恒星黄道和月交点（罗睺和计都）都需要它',
    );
    expect(panel().textContent).not.toContain('会');
    expect(await axeViolations()).toEqual([]);
  });
});
