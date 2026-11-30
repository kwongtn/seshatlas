// The KP tab of the Charts section (MM.5c, SPEC 12.17): it exists only while the server sent a state for it, shows the two tables of names
// and numbers of the probe chart (the payload as core's provider writes it: `computed, not a published value`), every lord in a cell of
// its own, says in a plain sentence why the cusps are not shown, names the exact fix for each blocked state, and has no glossary and, in the
// table view, no picture and no (i) button (copy as text stays; the picture of MM.D wave 3 is in `KpChart.wave3.svelte.test.ts`).
// (`EntityCharts.svelte.test.ts` covers the rest of the section.)

import { type ChartState, type KpPayload, stripPhones } from '@seshatlas/core';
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
  kpEntry,
  kpPayloadFixture,
  ok,
} from './test-fixtures.js';

polyfillDialog();

const FOOTER = 'Computed by kp v1. This is a calculation, not an interpretation.';
const TAB = 'KP (Krishnamurti Paddhati)';
const TAB_BLOCKED = `${TAB} (not shown)`;
const HEADS = [
  'Sidereal longitude',
  'Sign',
  'Degree',
  'Nakshatra',
  'Sign lord',
  'Star lord',
  'Sub lord',
  'Sub-sub lord',
];

async function mount(
  states: ChartState[],
  over: { builtins?: boolean; locale?: 'en' | 'zh-CN' | 'zh-TW'; payload?: unknown } = {},
) {
  settingsStore.reset();
  const entry = kpEntry();
  const charts = [
    ...(over.builtins ? structuredClone(await chartsFixture('en')) : []),
    ...(states.some((s) => s.provider_id === 'kp' && s.status === 'ok')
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
/** What the tab itself draws: the panel also holds the card's Print link and the Save dialog (their words are not the tab's). */
const tab = () => panel().querySelector('.kp') as HTMLElement;
const table = (name: string) => within(panel()).getByRole('table', { name });
const rowsOf = (name: string) =>
  Array.from(table(name).querySelectorAll('tbody tr')).map((tr) =>
    Array.from(tr.children).map((c) => c.textContent?.trim() ?? ''),
  );
const headsOf = (name: string) =>
  Array.from(table(name).querySelectorAll('thead th')).map((h) => h.textContent?.trim());
const shown = (state: ChartState[] = [ok('kp')], over = {}) => mount(state, over);
/** The probe payload as stored JSON, changed by `edit` (a stored chart is data). */
const stored = (edit: (p: KpPayload) => void): KpPayload => {
  const p = JSON.parse(JSON.stringify(kpPayloadFixture())) as KpPayload;
  edit(p);
  return p;
};

beforeEach(() => localStorage.clear());
afterEach(async () => {
  await setUiLocale('en');
});

describe('the KP tab', () => {
  it('is absent while the server sent no state for it, and is the last tab once it did', async () => {
    const off = await mount(allOk(), { builtins: true });
    expect(tabs()).toHaveLength(3);
    expect(screen.queryByRole('tab', { name: /Krishnamurti/ })).toBeNull();
    off.view.unmount();
    await mount([...allOk(), ok('kp')], { builtins: true });
    expect(tabs()).toHaveLength(4);
    expect(tabs().at(-1)).toBe(TAB);
  });

  it('shows the nine bodies and the four lords, one value to a cell (the probe chart, computed, not a published value)', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Planets' });
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
      'Planets',
      'Cusps',
    ]);
    expect(headsOf('Planets')).toEqual(['Body', ...HEADS]);
    const rows = rowsOf('Planets');
    expect(rows).toHaveLength(9);
    for (const r of rows) expect(r).toHaveLength(9);
    expect(rows[0]).toEqual([
      'Sun',
      '271.2203',
      'Makara',
      '1.2203',
      'Uttara Ashadha',
      'Saturn',
      'Sun',
      'Rahu',
      'Mars',
    ]);
    expect(rows[1]).toEqual([
      'Moon',
      '141.0062',
      'Simha',
      '21.0062',
      'Purva Phalguni',
      'Sun',
      'Venus',
      'Jupiter',
      'Venus',
    ]);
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
    expect(rows[7]).toEqual([
      'Rahu',
      '292.9481',
      'Makara',
      '22.9481',
      'Shravana',
      'Saturn',
      'Moon',
      'Sun',
      'Jupiter',
    ]);
    expect(await axeViolations()).toEqual([]);
  });

  it('holds no value that is two numbers with a space between them (the redactor reads that as a telephone number)', async () => {
    const { entry } = await shown();
    await screen.findByRole('table', { name: 'Planets' });
    const cells = Array.from(panel().querySelectorAll('td, th')).map((c) => c.textContent ?? '');
    expect(cells.length).toBeGreaterThan(200);
    for (const c of cells) expect(stripPhones(c), c).toBe(c);
    // The copied text (core's) passes the same redactor untouched, in each language.
    for (const l of ['zh-CN', 'zh-TW', 'en'] as const)
      expect(stripPhones(entry.rendered_text[l] ?? ''), l).not.toContain('[phone]');
  });

  it('shows the twelve cusps, cusp 1 first, with the four lords of each, under the system actually used', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Cusps (Placidus)' });
    expect(headsOf('Cusps (Placidus)')).toEqual(['Cusp', ...HEADS]);
    const rows = rowsOf('Cusps (Placidus)');
    expect(rows).toHaveLength(12);
    expect(rows[0]).toEqual([
      '1',
      '9.1200',
      'Mesha',
      '9.1200',
      'Ashvini',
      'Mars',
      'Ketu',
      'Jupiter',
      'Rahu',
    ]);
    expect(rows[9]?.slice(0, 3)).toEqual(['10', '268.7383', 'Dhanu']);
    expect(rows[11]).toEqual([
      '12',
      '328.9221',
      'Kumbha',
      '28.9221',
      'Purva Bhadrapada',
      'Saturn',
      'Jupiter',
      'Sun',
      'Rahu',
    ]);
    expect(panel()).not.toHaveTextContent(/polar circle/);
    expect(within(tab()).queryAllByRole('link')).toHaveLength(0);
  });

  it('names a point that sits on a sign boundary by the later part (30 degrees: Vrishabha, Krittika; hand-worked, not a published value)', async () => {
    const p = stored((x) => {
      Object.assign(x.planets[0] as object, {
        longitude: 30,
        rashi: 'vrishabha',
        degree: 0,
        nakshatra: 'krittika',
        sign_lord: 'venus',
        star_lord: 'sun',
        sub_lord: 'rahu',
        sub_sub_lord: 'saturn',
      });
    });
    await shown([ok('kp')], { payload: p });
    await screen.findByRole('table', { name: 'Planets' });
    expect(rowsOf('Planets')[0]).toEqual([
      'Sun',
      '30.0000',
      'Vrishabha',
      '0.0000',
      'Krittika',
      'Venus',
      'Sun',
      'Rahu',
      'Saturn',
    ]);
  });

  it('leaves the sub-sub column out while the option is off, and says so', async () => {
    const p = stored((x) => {
      x.options.sub_sub = false;
      for (const r of [...x.planets, ...(x.cusps.status === 'ok' ? x.cusps.rows : [])])
        r.sub_sub_lord = null;
    });
    await shown([ok('kp')], { payload: p });
    await screen.findByRole('table', { name: 'Planets' });
    expect(headsOf('Planets')).toEqual(['Body', ...HEADS.slice(0, 7)]);
    for (const r of rowsOf('Planets')) expect(r).toHaveLength(8);
    expect(headsOf('Cusps (Placidus)')).toEqual(['Cusp', ...HEADS.slice(0, 7)]);
    expect(panel()).toHaveTextContent('Sub-sub level: off');
    expect(panel()).not.toHaveTextContent('Sub-sub lord');
  });

  it('says that Porphyry is used inside the polar circle, and names it in the caption', async () => {
    const p = stored((x) => {
      if (x.cusps.status === 'ok') {
        x.cusps.used = 'porphyry';
        x.cusps.fallback = 'polar_latitude';
      }
    });
    await shown([ok('kp')], { payload: p });
    await screen.findByRole('table', { name: 'Cusps (Porphyry)' });
    expect(panel()).toHaveTextContent(
      'Placidus is not defined inside the polar circle, so Porphyry is used.',
    );
    expect(panel()).toHaveTextContent('House system: Placidus');
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the pack, the school and the options the chart was made with, and the footer', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Planets' });
    expect(panel()).toHaveTextContent(
      'Chart-data pack: kp-default@1.0.0; School: default; Ayanamsa: Krishnamurti (KP), 23.624602; Node: True node; Sub-sub level: on; House system: Placidus; Ephemeris: swiss 2.10.3',
    );
    expect(screen.getByText(FOOTER)).toBeInTheDocument();
  });

  it('shows the mean node when the chart was made with it', async () => {
    await shown([ok('kp')], {
      payload: stored((x) => {
        x.options.node = 'mean';
      }),
    });
    await screen.findByRole('table', { name: 'Planets' });
    expect(panel()).toHaveTextContent('Node: Mean node');
  });

  it('shows the approximate-time line as the other charts do, and none for an exact time', async () => {
    const on = await shown([ok('kp', { approximate_time: true })]);
    await screen.findByRole('table', { name: 'Planets' });
    expect(panel()).toHaveTextContent(/The birth time is approximate/);
    on.view.unmount();
    await shown();
    await screen.findByRole('table', { name: 'Planets' });
    expect(panel()).not.toHaveTextContent(/The birth time is approximate/);
  });

  it('offers the print view and Save as a picture (MM.D wave 3), and still to copy the chart as text; the table view draws no picture, no glossary and no (i) button', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Planets' });
    expect(screen.getByRole('link', { name: 'Print view' })).toHaveAttribute(
      'href',
      expect.stringContaining('kind=kp'),
    );
    expect(screen.getByRole('button', { name: 'Save as a picture' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy as Markdown' })).toBeInTheDocument();
    expect(panel().querySelector('.kp svg, .kp img, .kp canvas')).toBeNull();
    expect(within(panel()).queryByRole('button', { name: /^(i|info|about|what)/i })).toBeNull();
    expect(panel().querySelector('[data-background], [data-glossary]')).toBeNull();
  });

  it('shows no significator, no ruling planet, no row number, no house of a body and no retrograde flag', async () => {
    await shown();
    await screen.findByRole('table', { name: 'Planets' });
    expect(panel().textContent).not.toMatch(
      /significator|ruling|horary|signified|retrograde|row\b|house of/i,
    );
    expect(headsOf('Planets')).not.toContain('House');
    expect(panel().textContent).not.toMatch(
      /good|bad|auspicious|inauspicious|lucky|unlucky|favourable|fortunate|benefic|malefic|strong|weak/i,
    );
  });

  it('shows the failure line for a payload that is not a KP payload (a stored chart is data)', async () => {
    await shown([ok('kp')], { payload: { planets: [] } });
    expect(await screen.findByText('The chart could not be loaded.')).toBeInTheDocument();
    expect(screen.getByText(FOOTER)).toBeInTheDocument();
  });

  it('opens on the first tab when the switch was turned off while the tab was remembered', async () => {
    chooseChart('kp');
    const { view } = await mount([ok('ziwei'), ok('kp')], { builtins: true });
    expect(screen.getByRole('tab', { name: TAB })).toHaveAttribute('aria-selected', 'true');
    await view.rerender({ states: [ok('ziwei')] });
    expect(screen.queryByRole('tab', { name: /Krishnamurti/ })).toBeNull();
    expect(
      screen
        .getAllByRole('tab')
        .filter((t) => t.getAttribute('aria-selected') === 'true')
        .map((t) => t.textContent?.trim()),
    ).toEqual(['紫微斗数 · Zi Wei Dou Shu']);
  });
});

describe('the cusps that need the birth place', () => {
  /** The chart of a person with no place, or whose place may not leave: the cusps are `unavailable`. */
  const without = (reason: string): KpPayload =>
    stored((x) => {
      x.cusps = { status: 'unavailable', reason } as unknown as KpPayload['cusps'];
    });

  it('location_required says so in a plain sentence, keeps the nine bodies, and offers the one link that fixes it', async () => {
    await shown([ok('kp')], { payload: without('location_required') });
    await screen.findByRole('table', { name: 'Planets' });
    expect(rowsOf('Planets')).toHaveLength(9);
    expect(panel().querySelector('[data-section="cusps"]')).toHaveTextContent(
      'Not shown: the cusps need the birth place (latitude and longitude).',
    );
    expect(screen.queryByRole('table', { name: /^Cusps/ })).toBeNull();
    const links = within(panel()).getAllByRole('link', {
      name: 'Add a birth place for the house cusps',
    });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', expect.stringMatching(/\/edit#birth$/));
    expect(await axeViolations()).toEqual([]);
  });

  it('place_withheld says the place is not part of this export and offers no link', async () => {
    await shown([ok('kp')], { payload: without('place_withheld') });
    await screen.findByRole('table', { name: 'Planets' });
    expect(panel().querySelector('[data-section="cusps"]')).toHaveTextContent(
      'Not shown: the birth place is not part of this export.',
    );
    expect(within(tab()).queryAllByRole('link')).toHaveLength(0);
  });

  it('says "Not shown." for a reason this version does not know, and does not throw', async () => {
    await shown([ok('kp')], { payload: without('a_reason_from_a_later_version') });
    await screen.findByRole('table', { name: 'Planets' });
    expect(panel().querySelector('[data-section="cusps"]')).toHaveTextContent('Not shown.');
  });
});

describe('a payload read from stored data', () => {
  it('shows a name the labels do not hold as its key, capitalised', async () => {
    const p = stored((x) => {
      x.labels.nakshatra = {};
      x.labels.lord = {};
    });
    await shown([ok('kp')], { payload: p });
    await screen.findByRole('table', { name: 'Planets' });
    expect(rowsOf('Planets')[1]?.[4]).toBe('Purva Phalguni');
    expect(rowsOf('Planets')[1]?.slice(5)).toEqual(['Sun', 'Venus', 'Jupiter', 'Venus']);
  });

  it('reads a payload with no labels at all', async () => {
    const bare = JSON.parse(JSON.stringify(kpPayloadFixture())) as Record<string, unknown>;
    bare.labels = undefined;
    await shown([ok('kp')], { payload: bare });
    await screen.findByRole('table', { name: 'Planets' });
    expect(rowsOf('Planets')[0]?.[2]).toBe('Makara');
    expect(rowsOf('Cusps (Placidus)')[0]?.[2]).toBe('Mesha');
  });

  it('names a lord the catalog does not know by the pack, and a missing fourth lord by a dash', async () => {
    const p = stored((x) => {
      x.labels.lord = { mangala: 'Mangala' };
      Object.assign(x.planets[2] as object, { sub_lord: 'mangala', sub_sub_lord: null });
    });
    await shown([ok('kp')], { payload: p });
    await screen.findByRole('table', { name: 'Planets' });
    expect(rowsOf('Planets')[2]?.slice(5)).toEqual(['Mars', 'Mercury', 'Mangala', '-']);
  });
});

describe('the KP tab in Chinese', () => {
  it('is written in zh-CN with the headings core uses in the copied text', async () => {
    const { entry } = await mount([ok('kp')], { locale: 'zh-CN' });
    await setUiLocale('zh-CN');
    expect(await screen.findByRole('table', { name: '行星' })).toBeInTheDocument();
    const cn = entry.rendered_text['zh-CN'] ?? '';
    for (const word of [
      '行星',
      '宫头',
      '恒星黄经',
      '星座守护星',
      'Nakshatra 守护星',
      '细分守护星',
      '再细分守护星',
    ]) {
      expect(cn, `core's copied text uses ${word}`).toContain(word);
    }
    expect(headsOf('行星')).toEqual([
      '天体',
      '恒星黄经',
      '星座',
      '度数',
      'Nakshatra',
      '星座守护星',
      'Nakshatra 守护星',
      '细分守护星',
      '再细分守护星',
    ]);
    expect(rowsOf('行星')[0]?.[0]).toBe('太阳');
    expect(rowsOf('行星')[7]?.[0]).toBe('罗睺');
    expect(rowsOf('行星')[0]?.slice(5)).toEqual(['土星', '太阳', '罗睺', '火星']);
    expect(screen.getByRole('table', { name: '宫头，普拉西德制（Placidus）' })).toBeInTheDocument();
    expect(panel()).toHaveTextContent('再细分层: 开');
    expect(tab().textContent).not.toContain('会');
    expect(await axeViolations()).toEqual([]);
  });

  it('is written in Traditional Chinese', async () => {
    await mount([ok('kp')], { locale: 'zh-TW' });
    await setUiLocale('zh-TW');
    expect(await screen.findByRole('table', { name: '行星' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /^宮頭/ })).toBeInTheDocument();
    expect(tab().textContent).not.toContain('會');
    expect(await axeViolations()).toEqual([]);
  });
});

describe('a KP chart that cannot be shown says the exact fix', () => {
  const open = async (reason: NonNullable<ChartState['reason']>) => {
    await mount([...allOk(), blocked('kp', reason)], { builtins: true });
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

  it('birth_time_unknown: the Moon and the cusps need the time of birth', async () => {
    await open('birth_time_unknown');
    expect(panel()).toHaveTextContent(
      'The time of birth is not known. The Moon and the cusps depend on it, so add the time of birth (exact or approximate) to see this chart; Seshatlas never guesses one.',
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
      /the KP chart is worked out for the years 1000 to 3000\. Seshatlas does not guess outside them/,
    );
    expect(panel()).not.toHaveTextContent(/1582/);
    expect(link('Edit the birth data')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('ephemeris_unavailable: the sidereal zodiac, the nodes and the houses need the Swiss Ephemeris, and no other chart is drawn in its place', async () => {
    await open('ephemeris_unavailable');
    expect(panel()).toHaveTextContent(
      /This chart needs the Swiss Ephemeris, because the sidereal zodiac, the lunar nodes \(Rahu and Ketu\) and the houses need it/,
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
    await mount([...allOk(), blocked('kp', 'ephemeris_unavailable')], {
      builtins: true,
      locale: 'zh-CN',
    });
    await setUiLocale('zh-CN');
    await userEvent.click(
      await screen.findByRole('tab', { name: 'KP（Krishnamurti Paddhati）（暂无）' }),
    );
    expect(panel()).toHaveTextContent(
      '这张盘需要瑞士星历，因为恒星黄道、月交点（罗睺和计都）和宫位都需要它',
    );
    expect(panel().textContent).not.toContain('会');
    expect(await axeViolations()).toEqual([]);
  });
});
