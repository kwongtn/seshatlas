// The Human Design tab of the Charts section (MM.6, SPEC 12.12): it exists only while the server sent a state for it, shows the
// tables of ids and numbers of the Brussels 1992 payload (computed, not a published value) one activation to a cell, the lists, the
// pack line and the footer, names nothing of the tradition, says the exact fix for each blocked state, and has no glossary and no (i)
// button on its tables (copy as text stays). Its picture of the centres and channels (MM.D wave 4) is in `HumanDesignCentres.svelte.test.ts`.
// (`EntityCharts.svelte.test.ts` covers the rest of the section.)

import type { ChartState } from '@seshatlas/core';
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
import { hasPicture } from './export.js';
import { chooseChart, preferredChart } from './last-chart.svelte.js';
import { kindOf, printHref } from './print.js';
import {
  ASOF,
  allOk,
  blocked,
  chartsFixture,
  humanDesignEntry,
  humanDesignPayloadFixture,
  ok,
} from './test-fixtures.js';

polyfillDialog();

const FOOTER = 'Computed by human-design v1. This is a calculation, not an interpretation.';
const TAB = 'Human Design';
const HD_TAB_BLOCKED = `${TAB} (not shown)`;

async function mount(
  states: ChartState[],
  over: { builtins?: boolean; locale?: 'en' | 'zh-CN' | 'zh-TW'; payload?: unknown } = {},
) {
  settingsStore.reset();
  const entry = humanDesignEntry();
  const charts = [
    ...(over.builtins ? structuredClone(await chartsFixture('en')) : []),
    ...(states.some((s) => s.provider_id === 'human-design' && s.status === 'ok')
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
const block = (name: string) => within(screen.getByRole('region', { name }));
const cell = (name: string, row: string) =>
  within(block(name).getByRole('row', { name: new RegExp(`^${row}`) })).getByRole('cell');
const cellsOf = (name: string) =>
  block(name)
    .getAllByRole('row')
    .slice(1)
    .map((r) => [
      within(r).getByRole('rowheader').textContent,
      within(r).getByRole('cell').textContent,
    ]);

beforeEach(() => localStorage.clear());
afterEach(async () => {
  await setUiLocale('en');
});

describe('the Human Design tab', () => {
  it('is absent while the server sent no state for it, and is the last tab once it did', async () => {
    const off = await mount(allOk(), { builtins: true });
    expect(tabs()).toHaveLength(3);
    expect(screen.queryByRole('tab', { name: new RegExp(TAB) })).toBeNull();
    off.view.unmount();
    await mount([...allOk(), ok('human-design')], { builtins: true });
    expect(tabs()).toHaveLength(4);
    expect(tabs().at(-1)).toBe(TAB);
  });

  it('shows the design moment, two tables of 13 cells, the lists, the pack and the footer (Brussels 1992, computed, not a published value)', async () => {
    await mount([ok('human-design')]);
    await screen.findByRole('region', { name: 'Design moment' });
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
      'Design moment',
      'At birth',
      'At the design moment',
      'Summary',
      'Angle and gates',
    ]);
    expect(cell('Design moment', 'Instant')).toHaveTextContent('1992-09-11T15:51:17.044Z');
    expect(panel()).toHaveTextContent(/the Sun stood 88 degrees of longitude behind its birth/);
    // Each activation is one cell of its own: 13 rows a table, each a body and one gate.line.colour.tone.base.
    const birth = cellsOf('At birth');
    const design = cellsOf('At the design moment');
    expect(birth).toHaveLength(13);
    expect(design).toHaveLength(13);
    expect(birth.slice(0, 5)).toEqual([
      ['Sun', '26.1.1.6.5'],
      ['Earth', '45.1.1.6.5'],
      ['Moon', '20.5.4.5.4'],
      ['North Node', '26.5.5.5.4'],
      ['South Node', '45.5.5.5.4'],
    ]);
    expect(design[0]).toEqual(['Sun', '47.3.2.5.4']);
    expect(design[12]).toEqual(['Pluto', '43.2.6.3.3']);
    for (const [, c] of [...birth, ...design]) expect(c).toMatch(/^\d{1,2}(\.\d){4}$/);
    expect(cell('Summary', 'Defined centres')).toHaveTextContent(
      'centre-1, centre-2, centre-3, centre-7',
    );
    expect(cell('Summary', 'Defined channels')).toHaveTextContent('11-56, 12-22, 47-64');
    expect(cell('Summary', 'Type')).toHaveTextContent('type-4');
    expect(cell('Summary', 'Authority')).toHaveTextContent('authority-1');
    expect(cell('Summary', 'Profile')).toHaveTextContent('1/3');
    expect(cell('Summary', 'Areas')).toHaveTextContent('1 (definition-1)');
    expect(cell('Angle and gates', 'Angle')).toHaveTextContent('angle-1');
    expect(cell('Angle and gates', 'Gates')).toHaveTextContent('26, 45, 47, 22');
    expect(panel()).toHaveTextContent(
      /Chart-data pack: human-design-default@1\.0\.0; School: default; Node: True node; Ephemeris: scripted 1/,
    );
    expect(screen.getByText(FOOTER)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('says none for an empty list and for an angle the pack lacks, and the mean node when it was used', async () => {
    const p = humanDesignPayloadFixture();
    await mount([ok('human-design')], {
      payload: {
        ...p,
        centres: [],
        channels: [],
        definition_id: 'definition-0',
        cross: { angle_id: null, gates: p.cross.gates },
        options: { node: 'mean', school: 'type-narrow' },
        pack: { ...p.pack, school: 'type-narrow' },
      },
    });
    await screen.findByRole('region', { name: 'Summary' });
    expect(cell('Summary', 'Defined centres')).toHaveTextContent('none');
    expect(cell('Summary', 'Defined channels')).toHaveTextContent('none');
    expect(cell('Summary', 'Areas')).toHaveTextContent('0 (definition-0)');
    expect(cell('Angle and gates', 'Angle')).toHaveTextContent('none');
    expect(panel()).toHaveTextContent(/School: type-narrow; Node: Mean node/);
  });

  it('shows the approximate-time line as the other charts do, and none for an exact time', async () => {
    const on = await mount([ok('human-design', { approximate_time: true })]);
    await screen.findByRole('region', { name: 'Design moment' });
    expect(panel()).toHaveTextContent(/The birth time is approximate/);
    on.view.unmount();
    await mount([ok('human-design')]);
    await screen.findByRole('region', { name: 'Design moment' });
    expect(panel()).not.toHaveTextContent(/The birth time is approximate/);
  });

  it('has a print link and a picture button (MM.D wave 4), draws no picture until it is chosen, has no glossary and no (i) button, and still offers to copy the chart as text', async () => {
    await mount([ok('human-design')]);
    await screen.findByRole('region', { name: 'Design moment' });
    expect(screen.getByRole('link', { name: 'Print view' })).toHaveAttribute(
      'href',
      expect.stringContaining('kind=human-design'),
    );
    expect(screen.getByRole('button', { name: 'Save as a picture' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy as Markdown' })).toBeInTheDocument();
    expect(panel().querySelector('.hd svg, .hd img, .hd canvas')).toBeNull();
    expect(within(panel()).queryByRole('button', { name: /^(i|info|about|what)/i })).toBeNull();
    expect(panel().querySelector('[data-background], [data-glossary]')).toBeNull();
  });

  it("names nothing of the tradition on the tab: no name of a centre, a type or an authority, no 'Rave', 'bodygraph' or 'incarnation'", async () => {
    await mount([ok('human-design')]);
    await screen.findByRole('region', { name: 'Design moment' });
    expect(panel().textContent).not.toMatch(
      /rave|bodygraph|incarnation|generator|projector|manifest|reflector|sacral|ajna|splen|solar plexus|strategy|signature|not-self|keynote/i,
    );
  });

  it('shows the failure line for a payload that is not a Human Design payload (a stored chart is data)', async () => {
    await mount([ok('human-design')], { payload: { birth: [], design: [] } });
    expect(await screen.findByText('The chart could not be loaded.')).toBeInTheDocument();
    expect(screen.getByText(FOOTER)).toBeInTheDocument();
  });

  it('opens on the first tab when the switch was turned off while the tab was remembered', async () => {
    chooseChart('human-design');
    const { view } = await mount([ok('ziwei'), ok('human-design')], { builtins: true });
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

  it('is written in zh-CN with the headings core uses in the copied text', async () => {
    const { entry } = await mount([ok('human-design')], { locale: 'zh-CN' });
    await setUiLocale('zh-CN');
    expect(await screen.findByRole('region', { name: '设计时刻' })).toBeInTheDocument();
    const cn = entry.rendered_text['zh-CN'] ?? '';
    for (const name of ['设计时刻', '出生时', '在设计时刻', '概要', '角度与门号']) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
      // `概要` is the tab's own grouping; every other heading is also in core's copied text.
      if (name !== '概要') expect(cn, `core's copied text uses ${name}`).toContain(name);
    }
    expect(cell('出生时', '太阳')).toHaveTextContent('26.1.1.6.5');
    expect(cell('概要', '已定义的中心')).toHaveTextContent(
      'centre-1, centre-2, centre-3, centre-7',
    );
    for (const word of ['已定义的通道', '类型', '权威', '档案', '区域数'])
      expect(cn, `core's copied text uses ${word}`).toContain(word);
    expect(await axeViolations()).toEqual([]);
  });

  it('is written in Traditional Chinese with the words core uses', async () => {
    const { entry } = await mount([ok('human-design')], { locale: 'zh-TW' });
    await setUiLocale('zh-TW');
    expect(await screen.findByRole('region', { name: '設計時刻' })).toBeInTheDocument();
    const tw = entry.rendered_text['zh-TW'] ?? '';
    for (const name of ['設計時刻', '出生時', '在設計時刻', '角度與門號']) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
      expect(tw, `core's copied text uses ${name}`).toContain(name);
    }
    expect(await axeViolations()).toEqual([]);
  });
});

describe('a Human Design chart that cannot be shown says the exact fix', () => {
  const open = async (reason: NonNullable<ChartState['reason']>) => {
    await mount([...allOk(), blocked('human-design', reason)], { builtins: true });
    await userEvent.click(screen.getByRole('tab', { name: HD_TAB_BLOCKED }));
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

  it('birth_time_unknown: the design moment needs the time of birth', async () => {
    await open('birth_time_unknown');
    expect(panel()).toHaveTextContent(
      'The time of birth is not known. The design moment and the Moon need it, so add the time of birth (exact or approximate) to see this chart; Seshatlas never guesses one.',
    );
    expect(panel()).not.toHaveTextContent(/double hour/);
    expect(link('Add a time of birth: the design moment needs it')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    expect(within(panel()).getAllByRole('link')).toHaveLength(1);
    expect(await axeViolations()).toEqual([]);
  });

  it('date_out_of_range: names the years from the code and cites no 1582 gap', async () => {
    await open('date_out_of_range');
    expect(panel()).toHaveTextContent(
      /the Human Design chart is worked out for the years 1000 to 3000, for the birth and for the design moment, which falls before the birth/,
    );
    expect(panel()).not.toHaveTextContent(/1582/);
    expect(link('Edit the birth data')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('ephemeris_unavailable: the lunar nodes need the Swiss Ephemeris, and no other chart is drawn in its place', async () => {
    await open('ephemeris_unavailable');
    expect(panel()).toHaveTextContent(
      /This chart needs the Swiss Ephemeris, because the lunar nodes are two of its 13 bodies/,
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
    await mount([...allOk(), blocked('human-design', 'ephemeris_unavailable')], {
      builtins: true,
      locale: 'zh-CN',
    });
    await setUiLocale('zh-CN');
    await userEvent.click(await screen.findByRole('tab', { name: '人类图（暂无）' }));
    expect(panel()).toHaveTextContent('这张盘需要瑞士星历，因为月交点是它 13 个天体中的两个');
    expect(link('打开排盘设置')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('the picture of the tab', () => {
  it('has a print address and a picture (wave 4), but the card and the print view never choose it', () => {
    expect(hasPicture('human-design')).toBe(true);
    expect(kindOf('human-design')).toBe('human-design');
    expect(printHref('some-id', 'human-design', ASOF)).toMatch(/\/print\?kind=human-design&as_of=/);
    // Even remembered, and even alone, it is not the card's chart.
    expect(preferredChart([ok('human-design'), ok('bazi')], 'human-design')).toBe('bazi');
    expect(preferredChart([ok('human-design')], 'human-design')).toBeNull();
  });
});
