// The entity page's birth charts (M6 / W6): the three charts from real core payloads, the typed reasons a
// chart is not shown, the as-of date, table and grid views, the copy gate; en, zh-CN and zh-TW, with axe.
import type {
  ChartLanguageChoice,
  ChartState,
  EntityConsentState,
  EntityView,
  MethodSummary,
} from '@seshatlas/core';
import { AppError, resolveChartSettings } from '@seshatlas/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { entityDetail, entityView } from '../entities/test-fixtures.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { exportRecord, polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import EntityCharts from './EntityCharts.svelte';
import { chooseChart } from './last-chart.svelte.js';
import { ASOF, allOk, blocked, chartsFixture, ok } from './test-fixtures.js';

polyfillDialog();

const TZ = 'Asia/Kuala_Lumpur';

async function setup(
  props: {
    states?: ChartState[];
    entity?: EntityView;
    consent?: Partial<EntityConsentState>;
    readonly?: boolean;
    keepBirth?: boolean;
    language?: 'zh-CN' | 'zh-TW' | 'en';
    locale?: 'en' | 'zh-CN' | 'zh-TW';
    /** The language of the charts as stored in the Charts settings (absent: not set, so `auto`). */
    chartLanguage?: ChartLanguageChoice;
    /** The server cannot save the chart language. */
    patchFails?: AppError;
    /** The server refuses or fails the copy: nothing may reach the clipboard. */
    copyFails?: AppError;
    /** Installed methods (the school names in "Options used"). */
    methods?: MethodSummary[];
    /** Change the payloads before the server answers with them. */
    tweak?: (charts: Awaited<ReturnType<typeof chartsFixture>>) => void;
  } = {},
) {
  settingsStore.reset();
  let storedCharts = props.chartLanguage ? { language: props.chartLanguage } : undefined;
  const charts = structuredClone(await chartsFixture(props.language ?? 'zh-CN'));
  props.tweak?.(charts);
  const entity = props.entity ?? entityView();
  const api = installFakeApi({
    'GET /api/settings': () =>
      settings({
        ui_locale: props.locale ?? 'en',
        ...(storedCharts ? { charts: storedCharts } : {}),
        redaction_options: {
          keep_birth_data: props.keepBirth ?? false,
          keep_locations: false,
          coarsen_dates: null,
        },
      }),
    'PATCH /api/settings/charts': ({ body }) => {
      if (props.patchFails) throw props.patchFails;
      storedCharts = { ...storedCharts, ...body } as typeof storedCharts;
      return { ...resolveChartSettings(storedCharts), explicit: [], packs: [] };
    },
    'GET /api/entities/:id/charts': ({ params, query }) => ({
      entity_id: params.id,
      as_of: query.as_of ?? ASOF,
      as_of_at: `${query.as_of ?? ASOF}T12:00:00+08:00`,
      tz: TZ,
      charts,
    }),
    'GET /api/methods': () => ({ items: props.methods ?? [] }),
    // The server records the copy and answers with the text (ADR-0050).
    'POST /api/entities/:id/charts/copy': ({ params, body }) => {
      if (props.copyFails) throw props.copyFails;
      return {
        export_record: exportRecord({
          reading_id: null,
          reading_revision: null,
          entity_ids: [params.id],
          prompt_ref: null,
          chart_ref: {
            kind: 'entity_chart',
            providers: [body.provider_id],
            as_of: body.as_of ?? ASOF,
            language: body.language,
          },
        }),
        content:
          charts.find((c) => c.provider_id === body.provider_id)?.rendered_text?.[body.language] ??
          '',
      };
    },
  });
  await settingsStore.load();
  render(EntityCharts, {
    entity,
    consent: { ...entityDetail(entity).consent, ...props.consent },
    states: props.states ?? allOk(),
    readonly: props.readonly ?? false,
  });
  return api;
}

const clipboard = vi.fn(async (_text: string) => {});
beforeEach(() => {
  localStorage.clear();
  clipboard.mockClear();
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: clipboard },
    configurable: true,
  });
});
afterEach(async () => {
  await setUiLocale('en');
});

const palaces = () => screen.findByRole('table', { name: '十二宫 · the twelve palaces' });

describe('紫微斗数', () => {
  it('shows the twelve palaces as a table, the periods, the options and the footer', async () => {
    await setup();
    const table = await palaces();
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(13);
    const heads = within(rows[0] as HTMLElement).getAllByRole('columnheader');
    expect(heads.map((h) => h.textContent)).toEqual([
      '宫位 · palace',
      '干支 · stem and branch',
      '主星 · major stars',
      '辅星 · minor stars',
      '杂曜 · other stars',
      '四化 · transformations',
      '亮度 · brightness',
      '大限 · decade age range',
      '长生十二神 · life stage',
      '神煞 · gods (博士, 将前, 岁前)',
    ]);
    expect(within(rows[1] as HTMLElement).getByRole('rowheader')).toHaveTextContent('命宫');
    expect(screen.getByText('命主 · soul star')).toBeInTheDocument();
    const periods = screen.getByRole('table', { name: `Periods read as of ${ASOF}` });
    expect(within(periods).getByRole('rowheader', { name: '流年 · yearly' })).toBeInTheDocument();
    // The options are named as the Charts settings name them, with words, never the raw keys.
    const used = screen.getByText(/^Options used: /);
    expect(used).toHaveTextContent('Leap months (闰月): on');
    expect(used).toHaveTextContent('Where the birth year turns: 正月初一 · lunar new year');
    expect(used).toHaveTextContent('Language of star and palace names: 简体中文');
    expect(used.textContent).not.toMatch(/fix_leap|year_divide|true_solar_time/);
    expect(
      screen.getByText('Computed by ziwei v1. This is a calculation, not an interpretation.'),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('reads at another date: the date goes to the server and the answer is announced', async () => {
    const api = await setup();
    await palaces();
    const date = screen.getByLabelText('Read as of');
    expect(date).toHaveValue(ASOF);
    await fireEvent.input(date, { target: { value: '2030-01-02' } });
    await fireEvent.change(date);
    await waitFor(() =>
      expect(api.callsTo('GET /api/entities/:id/charts').at(-1)?.input).toMatchObject({
        query: { as_of: '2030-01-02' },
      }),
    );
    expect(await screen.findByText('Chart read as of 2030-01-02.')).toBeInTheDocument();
    await fireEvent.input(date, { target: { value: '1899-12-31' } });
    await fireEvent.change(date);
    expect(
      await screen.findByText('Choose a date between 1900-01-01 and 2100-12-31.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Today' }));
    await waitFor(() =>
      expect(api.callsTo('GET /api/entities/:id/charts').at(-1)?.input).toMatchObject({
        query: {},
      }),
    );
  });

  it('offers the picture with the same text, arrow keys, and remembers the choice; the table stays', async () => {
    await setup();
    const table = await palaces();
    const tableText = within(table)
      .getAllByRole('rowheader')
      .map((h) => h.textContent);
    await userEvent.click(screen.getByRole('radio', { name: 'Picture and table' }));
    const grid = await screen.findByRole('group', { name: 'Zi Wei Dou Shu chart' });
    const cells = within(grid).getAllByRole('button');
    expect(cells).toHaveLength(12);
    // The picture's marks speak the rows of the table, and the table is still there beside it.
    for (const [i, c] of cells.entries())
      expect(c.getAttribute('aria-label')?.startsWith(`${tableText[i]} `)).toBe(true);
    expect(screen.getByRole('table', { name: '十二宫 · the twelve palaces' })).toBe(table);
    expect(cells.filter((c) => c.tabIndex === 0)).toHaveLength(1);
    expect(localStorage.getItem('seshatlas.charts.ziwei.view')).toBe('grid');
    const first = cells.find((c) => c.tabIndex === 0) as HTMLElement;
    first.focus();
    await userEvent.keyboard('{ArrowLeft}{ArrowUp}{Home}');
    expect(document.activeElement).toBe(first); // Home returns to the 命宫
    await userEvent.keyboard('{ArrowUp}{ArrowDown}{ArrowLeft}{ArrowRight}');
    expect(grid.contains(document.activeElement)).toBe(true);
    expect(cells.filter((c) => c.tabIndex === 0)).toHaveLength(1);
    expect(await axeViolations()).toEqual([]);
  });

  it('opens with the picture when that was the last choice', async () => {
    localStorage.setItem('seshatlas.charts.ziwei.view', 'grid');
    await setup();
    expect(await screen.findByRole('group', { name: 'Zi Wei Dou Shu chart' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Picture and table' })).toBeChecked();
  });

  it('has a phone layout of the same words: a block per palace and per period, shown by CSS instead of the tables', async () => {
    await setup();
    const table = await palaces();
    const list = screen.getByRole('list', { name: '十二宫 · the twelve palaces' });
    const blocks = within(list).getAllByRole('listitem');
    expect(blocks).toHaveLength(12);
    // Table and list are siblings that CSS switches (below 40rem); jsdom has no layout, so both are in the page.
    expect(table.closest('.calc-wide')).not.toBeNull();
    expect(list.closest('.calc-stack')).not.toBeNull();
    // The picture switch is offered on a phone too (the picture scrolls sideways in its own region).
    expect(
      screen.getByRole('radio', { name: 'Picture and table' }).closest('.calc-wide'),
    ).toBeNull();
    // The same palaces in the same order, each with its stem-branch and its major stars.
    const rows = within(table).getAllByRole('row').slice(1);
    rows.forEach((row, i) => {
      const block = blocks[i] as HTMLElement;
      expect(within(block).getByRole('heading', { level: 5 })).toHaveTextContent(
        (within(row).getByRole('rowheader').textContent ?? '').trim(),
      );
      const cells = within(row).getAllByRole('cell');
      expect(block).toHaveTextContent(cells[0]?.textContent ?? '');
      const major = cells[1]?.textContent ?? '';
      expect(within(block).getByText('主星 · major stars').nextElementSibling).toHaveTextContent(
        major || '–',
      );
    });
    const periods = screen.getByRole('list', { name: `Periods read as of ${ASOF}` });
    const items = within(periods).getAllByRole('listitem');
    expect(items).toHaveLength(5);
    expect(within(items[0] as HTMLElement).getByRole('heading')).toHaveTextContent('大限');
    expect(
      within(items[0] as HTMLElement).getByText('落入本命 · falls in natal palace'),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('asks for a typed date once, after a pause, and at once on blur', async () => {
    const api = await setup();
    await palaces();
    const asks = () => api.callsTo('GET /api/entities/:id/charts');
    const before = asks().length;
    const date = screen.getByLabelText('Read as of');
    for (const value of ['2030-01-02', '2030-01-03']) {
      await fireEvent.input(date, { target: { value } });
      await fireEvent.change(date);
    }
    expect(asks()).toHaveLength(before);
    await waitFor(() => expect(asks()).toHaveLength(before + 1));
    expect(asks().at(-1)?.input).toMatchObject({ query: { as_of: '2030-01-03' } });
    await fireEvent.input(date, { target: { value: '2031-02-03' } });
    await fireEvent.change(date);
    await fireEvent.blur(date);
    await waitFor(() => expect(asks()).toHaveLength(before + 2), { timeout: 300 });
    expect(asks().at(-1)?.input).toMatchObject({ query: { as_of: '2031-02-03' } });
    // Tabbing through the field without a change asks for nothing.
    await fireEvent.blur(date);
    expect(asks()).toHaveLength(before + 2);
  });

  it('says the birth time is approximate', async () => {
    await setup({
      states: [ok('ziwei', { approximate_time: true }), ok('bazi'), ok('western-astrology')],
    });
    await palaces();
    expect(screen.getByText(/birth time is approximate/)).toBeInTheDocument();
  });
});

describe('八字 and the western chart', () => {
  it('shows the four pillars, the day master, the element counts and the luck cycles', async () => {
    await setup();
    await palaces();
    await userEvent.click(screen.getByRole('tab', { name: '八字 · Four Pillars' }));
    const pillars = await screen.findByRole('table', { name: '四柱 · the four pillars' });
    expect(
      within(pillars)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['年柱 · year', '月柱 · month', '日柱 · day', '时柱 · hour']);
    const stacked = screen.getByRole('list', { name: '四柱 · the four pillars' });
    expect(within(stacked).getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByText('日主 · day master')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: '五行 · element counts' })).toBeInTheDocument();
    expect(screen.getAllByText(/current/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Computed by bazi v1\./)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('shows planets, aspects and transits, and says why there are no houses without a birth place', async () => {
    await setup();
    await palaces();
    await userEvent.click(screen.getByRole('tab', { name: 'Western natal' }));
    expect(
      await screen.findByText(/Houses and angles need the birth place with its coordinates/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit the birth place' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit#birth$/),
    );
    const natal = screen.getByRole('table', { name: 'Natal planets' });
    expect(within(natal).getAllByRole('row')).toHaveLength(11);
    expect(within(natal).getByRole('rowheader', { name: 'Sun' })).toBeInTheDocument();
    expect(within(natal).getAllByText(/retrograde|direct/).length).toBe(10);
    expect(screen.getByRole('table', { name: `Planets on ${ASOF}` })).toBeInTheDocument();
    expect(
      screen.getByRole('table', { name: 'Transiting planets against the natal chart' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Computed by western-astrology v1\./)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('uses the server’s typed state for the houses', async () => {
    await setup({
      states: [
        ok('ziwei'),
        ok('bazi'),
        ok('western-astrology', { houses: { status: 'unavailable', reason: 'latitude_missing' } }),
      ],
    });
    await palaces();
    await userEvent.click(screen.getByRole('tab', { name: 'Western natal' }));
    expect(await screen.findByText(/need the latitude of the birth place/)).toBeInTheDocument();
  });

  it('names the pack and the school a 紫微 or 八字 chart was made with, and what the pack moved', async () => {
    const pack = 'ziwei-alt@1.0.0';
    await setup({
      methods: [
        {
          id: 'ziwei-alt',
          name: 'Alt 紫微',
          version: '1.0.0',
          ref: pack,
          adapter: 'ziwei',
          input_kind: 'chart',
          source: 'import',
          schools: [
            { id: 'lichun', name: 'Start-of-spring school', description: null, source: null },
          ],
        },
      ],
      tweak: (charts) => {
        const z = charts.find((c) => c.provider_id === 'ziwei')?.payload as Record<string, unknown>;
        z.chart_data = {
          pack,
          hash: 'h',
          school: 'lichun',
          brightness: null,
          auxiliary_stars: null,
          minor_stars: null,
          transformations: null,
          changes: [{ star: '左辅', from: '辰', to: '巳' }],
        };
        const b = charts.find((c) => c.provider_id === 'bazi')?.payload as Record<string, unknown>;
        b.chart_data = { pack: 'bazi-default@1.0.0', hash: 'h', school: null };
      },
    });
    await palaces();
    expect(await screen.findByText(/School: Start-of-spring school/)).toBeInTheDocument();
    expect(screen.getByText(/Chart-data pack: ziwei-alt@1\.0\.0/)).toBeInTheDocument();
    expect(screen.getByText(/Stars the pack moved or added: 左辅 辰→巳/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /八字/ }));
    expect(screen.getByText(/Chart-data pack: bazi-default@1\.0\.0/)).toBeInTheDocument();
    expect(
      screen.getByText(/Start of the first luck cycle \(起运\): Three days is a year/),
    ).toBeInTheDocument();
  });

  it('says a chosen pack is gone and which one made the chart', async () => {
    await setup({
      states: [
        ok('ziwei', {
          notes: [
            {
              code: 'pack_fallback',
              reason: 'not_installed',
              wanted: 'my-ziwei@2.0.0',
              in_use: 'ziwei-default@1.0.0',
            },
          ],
        }),
        ok('bazi'),
        ok('western-astrology'),
      ],
    });
    expect(
      await screen.findByText(
        /The pack you chose \(my-ziwei@2\.0\.0\) is not installed, so this chart was made with ziwei-default@1\.0\.0\./,
      ),
    ).toBeInTheDocument();
  });
});

describe('a chart that cannot be shown', () => {
  it.each([
    ['birth_missing', /No birth data is recorded/, 'Edit the birth data'],
    ['birth_time_unknown', /Add the birth time \(exact or approximate\)/, 'Edit the birth data'],
    ['gender_missing', /needs the gender/, 'Edit the gender'],
    ['gender_unsupported', /female or male/, 'Open the chart settings'],
    ['longitude_missing', /longitude of the birth place/, 'Edit the birth place'],
    ['date_out_of_range', /5 to 14 October 1582/, 'Edit the birth data'],
    ['orb_invalid', /outside 0 to 30 degrees/, 'Open the chart settings'],
    ['latitude_missing', /need the latitude of the birth place/, 'Edit the birth place'],
    ['school_unknown', /not in the chart-data pack in use/, 'Open the chart settings'],
    ['option_invalid', /not valid/, 'Open the chart settings'],
    ['ephemeris_unavailable', /need the Swiss Ephemeris/, 'Open the chart settings'],
    ['chart_data_invalid', /pack in use is not valid/, 'Open the chart settings'],
  ] as const)('explains %s and links to the fix, without an alert', async (reason, text, link) => {
    await setup({
      states: [
        blocked('ziwei', reason),
        blocked('bazi', reason),
        blocked('western-astrology', reason),
      ],
    });
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: link })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit|\/settings/),
    );
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByLabelText('Read as of')).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it('still shows the charts that can be had', async () => {
    const api = await setup({
      states: [blocked('ziwei', 'gender_missing'), ok('bazi'), ok('western-astrology')],
    });
    expect(
      await screen.findByRole('table', { name: '四柱 · the four pillars' }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('tab', { name: /紫微斗数 · Zi Wei Dou Shu \(not shown\)/ }),
    );
    expect(await screen.findByText(/needs the gender/)).toBeInTheDocument();
    expect(api.callsTo('GET /api/entities/:id/charts')).toHaveLength(1);
  });

  it('draws the sky at birth on the 八字 tab from the western chart already fetched, with no extra call', async () => {
    const api = await setup();
    await screen.findByRole('tab', { name: '八字 · Four Pillars' });
    await userEvent.click(screen.getByRole('tab', { name: '八字 · Four Pillars' }));
    expect(
      await screen.findByRole('heading', { name: '天体图 · sky at birth' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('table', { name: /Positions in the sky at birth/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '四柱图 · pillars picture' })).toBeInTheDocument();
    expect(api.callsTo('GET /api/entities/:id/charts')).toHaveLength(1);
  });

  it('says the sky at birth is unavailable when the western chart cannot be had', async () => {
    await setup({
      states: [ok('ziwei'), ok('bazi'), blocked('western-astrology', 'birth_time_unknown')],
      tweak: (charts) => {
        const i = charts.findIndex((c) => c.provider_id === 'western-astrology');
        charts.splice(i, 1);
      },
    });
    await userEvent.click(await screen.findByRole('tab', { name: '八字 · Four Pillars' }));
    expect(
      await screen.findByText(/The sky at birth comes from the western chart/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: /Positions in the sky at birth/ })).toBeNull();
    expect(screen.getByRole('table', { name: '四柱 · the four pillars' })).toBeInTheDocument();
  });

  it('asks nothing of the server for a trashed person', async () => {
    const api = await setup({ readonly: true });
    expect(await screen.findByText(/in the trash/)).toBeInTheDocument();
    expect(api.callsTo('GET /api/entities/:id/charts')).toHaveLength(0);
  });
});

describe('copy as Markdown', () => {
  it('asks first, then copies the server text in the chosen language', async () => {
    const api = await setup();
    await palaces();
    await userEvent.click(screen.getByRole('button', { name: 'Copy as Markdown' }));
    const dialog = await screen.findByRole('dialog', { name: 'Copy this chart as text?' });
    expect(
      within(dialog).getByText(/records the copy under “What has left the system/),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(/no record/)).toBeNull();
    expect(clipboard).not.toHaveBeenCalled();
    expect(api.callsTo('POST /api/entities/:id/charts/copy')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(clipboard).toHaveBeenCalledTimes(1));
    const text = clipboard.mock.calls[0]?.[0] ?? '';
    expect(text).toContain('Natal chart');
    expect(text.trim().endsWith('This is a calculation, not an interpretation.')).toBe(true);
    expect(await screen.findByText('Copied as Markdown.')).toBeInTheDocument();
    // The record is made by the server before the text arrives: the date shown, the tab and the language.
    expect(api.callsTo('POST /api/entities/:id/charts/copy')).toHaveLength(1);
    expect(api.callsTo('POST /api/entities/:id/charts/copy')[0]?.input).toMatchObject({
      body: { provider_id: 'ziwei', language: 'en', as_of: ASOF },
    });

    await userEvent.selectOptions(screen.getByLabelText('Language of the copied text'), 'zh-TW');
    await userEvent.click(screen.getByRole('button', { name: 'Copy as Markdown' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Copy' }),
    );
    await waitFor(() => expect(clipboard).toHaveBeenCalledTimes(2));
    expect(clipboard.mock.calls[1]?.[0]).toContain('命盤');
    expect(api.callsTo('POST /api/entities/:id/charts/copy')[1]?.input).toMatchObject({
      body: { language: 'zh-TW' },
    });
  });

  it('copies nothing when the record cannot be written, and says so plainly', async () => {
    const api = await setup({ copyFails: new AppError('INTERNAL') });
    await palaces();
    await userEvent.click(screen.getByRole('button', { name: 'Copy as Markdown' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Copy' }),
    );
    expect(
      await screen.findAllByText(/the record of the copy could not be saved/),
    ).not.toHaveLength(0);
    expect(api.callsTo('POST /api/entities/:id/charts/copy')).toHaveLength(1);
    expect(clipboard).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox', { name: 'Chart text' })).toBeNull();
  });

  it('copies nothing when the server refuses the chart', async () => {
    await setup({ copyFails: new AppError('CONSENT_REQUIRED') });
    await palaces();
    await userEvent.click(screen.getByRole('button', { name: 'Copy as Markdown' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Copy' }),
    );
    expect(await screen.findAllByText(/did not allow this chart to leave/)).not.toHaveLength(0);
    expect(clipboard).not.toHaveBeenCalled();
  });

  it('offers the text by hand when the browser refuses', async () => {
    clipboard.mockRejectedValueOnce(new Error('denied'));
    await setup();
    await palaces();
    await userEvent.click(screen.getByRole('button', { name: 'Copy as Markdown' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Copy' }),
    );
    expect(await screen.findByRole('textbox', { name: 'Chart text' })).toHaveAttribute('readonly');
  });

  it('is not offered to a client who has not allowed exports', async () => {
    await setup({
      entity: entityView({ is_client: true }),
      consent: { status: 'missing', export_allowed: false, redaction_min: 'pseudonymize' },
    });
    await palaces();
    expect(screen.queryByRole('button', { name: 'Copy as Markdown' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open the consent form' })).toHaveAttribute(
      'href',
      '#consent',
    );
  });

  it('keeps birth data in the app for a pseudonymized person unless the owner keeps it', async () => {
    await setup({ consent: { export_allowed: true, redaction_min: 'pseudonymize' } });
    await palaces();
    expect(screen.queryByRole('button', { name: 'Copy as Markdown' })).toBeNull();
    expect(screen.getByText(/birth data stays in the app/)).toBeInTheDocument();
  });

  it('copies for a pseudonymized person when “Keep full birth dates and times” is on', async () => {
    await setup({
      consent: { export_allowed: true, redaction_min: 'pseudonymize' },
      keepBirth: true,
    });
    await palaces();
    expect(screen.getByRole('button', { name: 'Copy as Markdown' })).toBeInTheDocument();
  });
});

describe('interface languages', () => {
  it('zh-CN: labels in Simplified Chinese, no English leftovers in the headings', async () => {
    await setup({ locale: 'zh-CN' });
    expect(await screen.findByRole('table', { name: '十二宫' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '紫微斗数' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '复制为 Markdown' })).toBeInTheDocument();
    expect(screen.getByLabelText('推算至')).toBeInTheDocument();
    expect(screen.getByText(/^所用选项: /)).toHaveTextContent('出生年的分界: 正月初一');
    expect(await axeViolations()).toEqual([]);
  });

  it('zh-CN: a chart that cannot be shown is explained in Chinese', async () => {
    await setup({
      locale: 'zh-CN',
      states: [blocked('ziwei', 'birth_time_unknown'), ok('bazi'), ok('western-astrology')],
    });
    await userEvent.click(screen.getByRole('tab', { name: /紫微斗数/ }));
    expect(await screen.findByText(/出生时间未知/)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('zh-TW: Traditional labels, and star names in the chart follow the chart language', async () => {
    await setUiLocale('zh-TW');
    await setup({ language: 'zh-TW', locale: 'zh-TW' });
    const table = await screen.findByRole('table', { name: '十二宮' });
    expect(screen.getByRole('tab', { name: '紫微斗數' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '八字' })).toBeInTheDocument();
    expect(within(table).getByRole('rowheader', { name: '命宮' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('the language of the charts', () => {
  // The region that holds the chart; its `lang` is what screen readers and Chinese fonts follow.
  const regionOf = (el: HTMLElement) => el.closest('.region') as HTMLElement;

  it('is a labelled radio group with the interface language as the default', async () => {
    await setup();
    await palaces();
    const g = within(screen.getByRole('group', { name: 'Chart language' }));
    expect(
      g.getAllByRole('radio').map((r) => (r as HTMLInputElement).labels?.[0]?.textContent?.trim()),
    ).toEqual(['Same as interface', 'English', '简体中文', '繁體中文']);
    expect(g.getByRole('radio', { name: 'Same as interface' })).toBeChecked();
    expect(regionOf(await palaces())).toHaveAttribute('lang', 'en');
  });

  it('English interface, 简体中文 charts: the chart reads Chinese, the page stays English, and it is saved', async () => {
    const api = await setup();
    const before = await palaces();
    expect(within(before).getAllByRole('columnheader')[0]).toHaveTextContent('宫位 · palace');
    await userEvent.click(screen.getByRole('radio', { name: '简体中文' }));
    // The chart region: Chinese headings and the lang of the region; the title, tabs and date stay English.
    const table = await screen.findByRole('table', { name: '十二宫' });
    expect(within(table).getAllByRole('columnheader')[0]).toHaveTextContent(/^宫位$/);
    expect(regionOf(table)).toHaveAttribute('lang', 'zh-CN');
    expect(screen.getByRole('heading', { name: 'Birth charts' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '紫微斗数 · Zi Wei Dou Shu' })).toBeInTheDocument();
    expect(screen.getByLabelText('Read as of')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy as Markdown' })).toBeInTheDocument();
    // Remembered on the server (in the Charts settings), the chart asked for again, the change announced.
    expect(api.callsTo('PATCH /api/settings/charts')[0]?.input).toMatchObject({
      body: { language: 'zh-CN' },
    });
    await waitFor(() =>
      expect(api.callsTo('GET /api/entities/:id/charts').length).toBeGreaterThan(1),
    );
    expect(await screen.findByText('Chart language: 简体中文.')).toBeInTheDocument();
    await waitFor(() => expect(settingsStore.current?.charts?.language).toBe('zh-CN'));
    // The western chart too: its notes and headings.
    await userEvent.click(screen.getByRole('tab', { name: 'Western natal' }));
    expect(await screen.findByRole('table', { name: '本命行星' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('Traditional interface, English charts: English headings and names inside lang="en", the page stays Traditional', async () => {
    await setUiLocale('zh-TW');
    await setup({ locale: 'zh-TW', chartLanguage: 'en', language: 'en' });
    const table = await screen.findByRole('table', { name: /the twelve palaces/ });
    expect(regionOf(table)).toHaveAttribute('lang', 'en');
    expect(within(table).getAllByRole('columnheader')[0]).toHaveTextContent(/palace/);
    expect(screen.getByRole('tab', { name: '紫微斗數' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /排[盤盘]語言|排盤語言/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'English' })).toBeChecked();
    expect(await axeViolations()).toEqual([]);
  });

  it('opens on the stored choice, and the copy follows it unless the copy language is set', async () => {
    const api = await setup({ chartLanguage: 'zh-CN' });
    await screen.findByRole('table', { name: '十二宫' });
    expect(screen.getByRole('radio', { name: '简体中文' })).toBeChecked();
    expect(screen.getByLabelText('Language of the copied text')).toHaveDisplayValue(
      'Same as chart language',
    );
    const copy = async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Copy as Markdown' }));
      await userEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Copy' }),
      );
    };
    await copy();
    await waitFor(() => expect(api.callsTo('POST /api/entities/:id/charts/copy')).toHaveLength(1));
    expect(api.callsTo('POST /api/entities/:id/charts/copy')[0]?.input).toMatchObject({
      body: { language: 'zh-CN' },
    });
    // An explicit copy language still wins (one concept, not two competing ones).
    await userEvent.selectOptions(screen.getByLabelText('Language of the copied text'), 'en');
    await copy();
    await waitFor(() => expect(api.callsTo('POST /api/entities/:id/charts/copy')).toHaveLength(2));
    expect(api.callsTo('POST /api/entities/:id/charts/copy')[1]?.input).toMatchObject({
      body: { language: 'en' },
    });
  });

  it('leaves an English interface on `auto` exactly as it was: no glosses, no notes', async () => {
    await setup();
    await palaces();
    expect(screen.queryByText(/free translation by the chart library/)).toBeNull();
    await userEvent.click(screen.getByRole('tab', { name: /八字/ }));
    await screen.findByRole('table', { name: /the four pillars/ });
    expect(screen.queryByText(/terms are Chinese by nature/)).toBeNull();
    expect(screen.queryByText(/\((Wood|Fire|Earth|Metal|Water)\)/)).toBeNull();
  });

  it('says where a provider cannot do a language', async () => {
    await setup({ chartLanguage: 'en', language: 'en' });
    await palaces();
    expect(screen.getByText(/free translation by the chart library/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /八字/ }));
    expect(await screen.findByText(/terms are Chinese by nature/)).toBeInTheDocument();
    // English adds a gloss to the ten gods and the elements; the characters stay Chinese.
    expect(
      screen.getAllByText(/\(Wood\)|\(Fire\)|\(Earth\)|\(Metal\)|\(Water\)/).length,
    ).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('tab', { name: 'Western natal' }));
    await screen.findByRole('table', { name: 'Natal planets' });
    expect(screen.queryByText(/free translation by the chart library/)).toBeNull();
    expect(screen.queryByText(/has no names in this language/)).toBeNull(); // the built-in pack has them all
  });

  it('keeps the old choice and says so when it cannot be saved', async () => {
    const api = await setup({ patchFails: new AppError('INTERNAL') });
    await palaces();
    await userEvent.click(screen.getByRole('radio', { name: '繁體中文' }));
    expect(
      await screen.findByText('The chart language was not saved. Nothing changed.'),
    ).toBeInTheDocument();
    expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1);
    await waitFor(() =>
      expect(screen.getByRole('radio', { name: 'Same as interface' })).toBeChecked(),
    );
    expect(regionOf(await palaces())).toHaveAttribute('lang', 'en');
  });
});

describe('the print view link and the remembered chart (M7.4)', () => {
  it('each chart links to its print view with the date it is read at', async () => {
    await setup();
    await palaces();
    const id = entityView().id;
    const link = () => screen.getByRole('link', { name: 'Print view' });
    expect(link()).toHaveAttribute('href', `/entities/${id}/chart/print?kind=ziwei&as_of=${ASOF}`);
    await userEvent.click(screen.getByRole('tab', { name: '八字 · Four Pillars' }));
    await waitFor(() =>
      expect(link()).toHaveAttribute('href', `/entities/${id}/chart/print?kind=bazi&as_of=${ASOF}`),
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Western natal' }));
    await waitFor(() =>
      expect(link()).toHaveAttribute(
        'href',
        `/entities/${id}/chart/print?kind=western&as_of=${ASOF}`,
      ),
    );
  });

  it('opens on the chart last looked at, and remembers a tab the person picks', async () => {
    localStorage.setItem('seshatlas.charts.last', 'bazi');
    await setup();
    expect(await screen.findByRole('tab', { name: '八字 · Four Pillars' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Western natal' }));
    expect(localStorage.getItem('seshatlas.charts.last')).toBe('western-astrology');
  });

  it('a chart that cannot be had is not opened on, and "Open charts" on the card selects a tab from outside', async () => {
    localStorage.setItem('seshatlas.charts.last', 'ziwei');
    await setup({
      states: [blocked('ziwei', 'gender_missing'), ok('bazi'), ok('western-astrology')],
    });
    expect(await screen.findByRole('tab', { name: '八字 · Four Pillars' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    chooseChart('western-astrology');
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Western natal' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
  });
});
