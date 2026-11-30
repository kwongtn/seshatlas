// The cycles picture in the Mesoamerican tab (MM.D, wave 3): the Tzolk'in as a table of its 260 positions, the Haab as a ring of its 19
// periods and the Calendar Round as two rings, the second picture of the tab beside the birth day. The tab stays a table until the person
// chooses "Picture and table"; the picture choice and the detail are remembered per viewer; the 281 marks are one tab stop (arrows by
// where the cells sit, Home, End, Enter pins, Esc clears); the table twin under the figure says what the figure says, one number or one
// name in each cell; a payload stored before the lists of names is one calm sentence; no hue tells one cell from another; Beginner mode
// adds the (i) of a mark and none in print; the Save dialog and the print address follow the picture on the page. Payloads are core's
// real ones (computed, not published values); 2012-12-21 is Long Count 13.0.0.0.0 = Calendar Round 4 Ajaw 3 K'ank'in (SPEC 12.9;
// published), its position 160 of 260 and Haab position 264 are computed. `MesoamericanChart.pictures.svelte.test.ts` keeps the birth day.
import { type ChartState, type MesoamericanPayload, p2Findings } from '@seshatlas/core';
import {
  mesoamericanCyclesOf,
  mesoamericanCyclesRows,
  mesoamericanCyclesWords,
  TONE_VAR,
  tzolkinCellPosition,
} from '@seshatlas/core/chartviz';
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { loggedIn, settings } from '../../test/fixtures.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import { session } from '../api/client.svelte.js';
import { entityDetail, entityView } from '../entities/test-fixtures.js';
import { guides } from '../help/guides.svelte.js';
import { i18n, setUiLocale } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import { mesoamericanEntryOf, mesoamericanPayloadOf } from './cycles-fixtures.js';
import EntityCharts from './EntityCharts.svelte';
import MesoamericanChart from './MesoamericanChart.svelte';
import { CYCLES_GUIDES, CYCLES_TERMS, storedBefore } from './meso-cycles-fixtures.js';
import { PRINT_VIEW } from './print-view.js';
import { ASOF, ok } from './test-fixtures.js';

polyfillDialog();
installPopover();

const EXPORT = 'POST /api/entities/:id/charts/export' as const;
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>t</title><rect width="10" height="10" fill="#ffffff"/></svg>';

async function mount(
  over: {
    payload?: MesoamericanPayload;
    locale?: 'en' | 'zh-CN' | 'zh-TW';
    beginner?: boolean;
  } = {},
) {
  settingsStore.reset();
  guides.reset();
  const entry = mesoamericanEntryOf(over.payload ?? (await mesoamericanPayloadOf('2012-12-21')));
  const states: ChartState[] = [ok('mesoamerican')];
  const entity = entityView({ name: 'Ada Nobody' });
  const api = installFakeApi({
    'GET /api/settings': () =>
      settings({ ui_locale: over.locale ?? 'en', beginner_mode: over.beginner ?? false }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts: [entry],
    }),
    'GET /api/methods': () => ({ items: [] }),
    [EXPORT]: () =>
      new Response(SVG, { status: 200, headers: { 'content-type': 'image/svg+xml' } }),
    ...(over.beginner
      ? {
          'GET /api/guides': () => CYCLES_GUIDES,
          'GET /api/guides/scopes/:scope': () => CYCLES_TERMS,
        }
      : {}),
  });
  await settingsStore.load(true);
  const view = render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
  await screen.findByRole('region', { name: /^(Long Count|长计历)$/ });
  return { api, view };
}

const panel = () => screen.getByRole('tabpanel');
const svg = () => panel().querySelector('svg.scene');
const marks = () => Array.from(panel().querySelectorAll<SVGElement>('svg.scene [data-mark]'));
const mark = (key: string) =>
  marks().find((m) => m.getAttribute('data-mark') === key) as SVGElement;
const cell = (s: number, k: number) => mark(`meso.cycles.tzolkin.${tzolkinCellPosition(s, k)}`);
/** What the picture draws: its text nodes, not its title and description. */
const drawn = () =>
  Array.from(panel().querySelectorAll('svg.scene text'))
    .map((t) => t.textContent)
    .join(' ');
const choose = async (label: string) =>
  userEvent.setup().click(within(panel()).getByRole('radio', { name: label }));
const CYCLES = "Tzolk'in, Haab and Calendar Round";
const openCycles = async () => {
  await choose('Picture and table');
  await choose(CYCLES);
};
/** The twin table of the picture, by its id, as the rows of its cells. */
const twin = (id: string) =>
  panel().querySelector(`[data-table="meso-cycles-${id}"]`) as HTMLElement;
const cellsOf = (el: Element) => Array.from(el.children).map((c) => c.textContent?.trim() ?? '');
const headOf = (id: string) => cellsOf(twin(id).querySelector('thead tr') as Element);
const rowsOf = (id: string) =>
  Array.from(twin(id).querySelectorAll('tbody tr')).map((tr) => cellsOf(tr));
const stored = (name: string) =>
  Object.entries(localStorage).find(([k]) => k.endsWith(name))?.[1] as string | undefined;
const WORDS = mesoamericanCyclesWords('en');

beforeEach(() => localStorage.clear());
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  resetPopovers();
  session.reset();
  await setUiLocale('en');
});

describe('the picture choice', () => {
  it('is not offered while the tab is a table, offers the birth day first and shows it by default', async () => {
    await mount();
    expect(within(panel()).queryByRole('group', { name: 'Picture' })).toBeNull();
    await choose('Picture and table');
    const group = within(panel()).getByRole('group', { name: 'Picture' });
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.closest('label')?.textContent?.trim()),
    ).toEqual(['Birth day', CYCLES]);
    expect(within(group).getByRole('radio', { name: 'Birth day' })).toBeChecked();
    expect(marks()[0]).toHaveAttribute('data-mark', 'meso.a.lc.baktun');
    expect(marks()).toHaveLength(17);
  });

  it('shows the cycles picture when chosen, with core’s caption and the skip link, and remembers the choice', async () => {
    const first = await mount();
    await openCycles();
    expect(within(panel()).getByText(WORDS.desc, { selector: 'figcaption' })).toBeInTheDocument();
    expect(marks()).toHaveLength(281);
    expect(marks().some((m) => m.getAttribute('data-mark')?.startsWith('meso.a.'))).toBe(false);
    const skip = within(panel()).getByRole('link', { name: 'Skip to the table' });
    const target = document.getElementById(skip.getAttribute('href')?.slice(1) ?? '');
    expect(target?.querySelector('[data-table="meso-cycles-tzolkin"]')).not.toBeNull();
    expect(stored('seshatlas.charts.mesoamerican.layout')).toBe('cycles');
    first.view.unmount();
    await mount();
    expect(within(panel()).getByRole('radio', { name: 'Picture and table' })).toBeChecked();
    expect(within(panel()).getByRole('radio', { name: CYCLES })).toBeChecked();
    expect(marks()).toHaveLength(281);
    await choose('Birth day');
    expect(marks()).toHaveLength(17);
    expect(stored('seshatlas.charts.mesoamerican.layout')).toBe('birth');
  });

  it('works with the storage blocked: the choice holds for the session, nothing is remembered', async () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    await mount();
    await openCycles();
    expect(marks()).toHaveLength(281);
    await choose('Birth day');
    expect(marks()).toHaveLength(17);
  });

  it('keeps the detail of both pictures in one choice, each in its own words, and draws fewer words at the lowest', async () => {
    const first = await mount();
    await openCycles();
    expect(drawn()).toContain("Tzolk'in");
    expect(drawn()).toContain('Calendar Round');
    await choose('Numbers and short names');
    expect(drawn()).not.toContain('Calendar Round');
    expect(stored('seshatlas.charts.mesoamerican.density')).toBe('glyphs');
    // The birth picture reads the same remembered detail, in its own words.
    await choose('Birth day');
    expect(within(panel()).getByRole('radio', { name: 'Numerals and numbers only' })).toBeChecked();
    first.view.unmount();
    await mount();
    await choose(CYCLES);
    expect(within(panel()).getByRole('radio', { name: 'Numbers and short names' })).toBeChecked();
    await choose('Every detail');
    expect(drawn()).toContain(WORDS.daysNote);
    expect(drawn()).toContain(WORDS.sign);
  });
});

describe('the marks', () => {
  it('are the 260 cells, the 19 periods and the two entries, with one tab stop', async () => {
    await mount();
    await openCycles();
    expect(marks()).toHaveLength(260 + 19 + 2);
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(marks()[0]).toHaveAttribute('tabindex', '0');
    expect(marks()[0]).toHaveAttribute(
      'data-mark',
      `meso.cycles.tzolkin.${tzolkinCellPosition(1, 1)}`,
    );
    expect(marks().at(-1)).toHaveAttribute('data-mark', 'meso.cycles.round.haab');
    expect(marks()[260]).toHaveAttribute('data-mark', 'meso.cycles.haab.1');
  });

  it('follow the arrows by where the cells sit, Home and End, Enter and Space pin, Esc clears, and nothing is pinned until it is', async () => {
    const user = userEvent.setup();
    await mount();
    await openCycles();
    expect(marks().filter((m) => m.getAttribute('aria-pressed') === 'true')).toHaveLength(0);
    cell(5, 6).focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(cell(5, 7));
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    await user.keyboard('{ArrowDown}{ArrowLeft}');
    expect(document.activeElement).toBe(cell(6, 6));
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(document.activeElement).toBe(cell(4, 6));
    cell(7, 1).focus();
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(cell(7, 1)); // nothing left of the first column
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(mark('meso.cycles.round.haab'));
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(cell(1, 1));
    // Down from the last row of the table leads into the ring.
    cell(20, 7).focus();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement?.getAttribute('data-mark')).toMatch(/^meso\.cycles\.haab\.\d+$/);
    // Pin and clear.
    mark('meso.cycles.tzolkin.160').focus();
    await user.keyboard('{Enter}');
    expect(mark('meso.cycles.tzolkin.160')).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(panel()).getByText(/^Pinned: Position 160 of 260: 4 Ajaw, the date/),
    ).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(mark('meso.cycles.tzolkin.160')).toHaveAttribute('aria-pressed', 'false');
    await user.keyboard(' ');
    expect(mark('meso.cycles.tzolkin.160')).toHaveAttribute('aria-pressed', 'true');
  });

  it('say what the figure says: the date, its group and the Round, in the words of the rows', async () => {
    await mount();
    await openCycles();
    const label = (key: string) => mark(key).getAttribute('aria-label');
    expect(label('meso.cycles.tzolkin.160')).toBe('Position 160 of 260: 4 Ajaw, the date');
    expect(label('meso.cycles.tzolkin.170')).toBe('Position 170 of 260: 1 Ok'); // the first of the next group
    expect(label('meso.cycles.tzolkin.157')).toBe(
      'Position 157 of 260: 1 Kaban, in the thirteen-day group of the date',
    );
    expect(label('meso.cycles.haab.14')).toBe("Period 14: K'ank'in, 20 days, the date: day 3");
    expect(label('meso.cycles.haab.19')).toBe('Period 19: Wayeb, 5 days');
    expect(label('meso.cycles.round.tzolkin')).toBe("Tzolk'in 4 Ajaw, position 160 of 260");
    expect(label('meso.cycles.round.haab')).toBe("Haab 3 K'ank'in, position 264 of 365");
    // The tab's own tables say the same date.
    const own = within(panel().querySelector('[data-section=calendar_round]') as HTMLElement);
    expect(own.getByText('4 Ajaw')).toBeInTheDocument();
    expect(own.getByText("3 K'ank'in")).toBeInTheDocument();
  });
});

describe('the table twin', () => {
  it('is the rows of the builder cell by cell, one number or one name in each cell, under the figure', async () => {
    const payload = await mesoamericanPayloadOf('2012-12-21');
    await mount({ payload });
    await openCycles();
    const input = mesoamericanCyclesOf(payload, 'en');
    if (input?.kind !== 'cycles') throw new Error('no cycles');
    const tables = mesoamericanCyclesRows(input, WORDS);
    expect(tables.map((t) => t.id)).toEqual(['date', 'tzolkin', 'haab', 'constants']);
    for (const tb of tables) {
      expect(headOf(tb.id), tb.id).toEqual(tb.head);
      expect(rowsOf(tb.id), tb.id).toEqual(tb.rows);
    }
    expect(rowsOf('date')).toEqual([['4', 'Ajaw', '160', '13', '3', "K'ank'in", '264', '584283']]);
    expect(rowsOf('constants')).toEqual([['18980', '52', '73']]);
    // The table of the 260 positions: 20 rows of the sign, 15 columns (the number and name of the sign, then the 13 numbers).
    expect(rowsOf('tzolkin')).toHaveLength(20);
    for (const row of rowsOf('tzolkin')) {
      expect(row).toHaveLength(15);
      for (const c of [row[0], ...row.slice(2)]) expect(c, c).toMatch(/^\d+$/);
    }
    expect(rowsOf('haab')[13]).toEqual(['14', "K'ank'in", '20', 'Date']);
    expect(rowsOf('haab')[18]).toEqual(['19', 'Wayeb', '5', '']);
    // Under the figure, before the tab's own tables.
    const figure = svg()?.closest('figure') as HTMLElement;
    expect(
      figure.compareDocumentPosition(twin('date')) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      twin('date').compareDocumentPosition(
        panel().querySelector('[data-section=long_count]') as Element,
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('puts the wide table of the positions in a region of its own, so the page never scrolls sideways', async () => {
    await mount();
    await openCycles();
    const region = twin('tzolkin').closest('[role=region]');
    expect(region).not.toBeNull();
    expect(region).toHaveAccessibleName("Tzolk'in");
    expect(region?.contains(twin('haab'))).toBe(false);
  });

  it('is written in the chart language: names from the payload, heads from core', async () => {
    await mount({ locale: 'zh-CN' });
    await userEvent.setup().click(within(panel()).getByRole('radio', { name: '图加表格' }));
    await userEvent
      .setup()
      .click(within(panel()).getByRole('radio', { name: '卓尔金历、哈布历与历轮' }));
    const zh = mesoamericanCyclesWords('zh-CN');
    expect(headOf('date')[0]).toBe(zh.tzolkinNumber);
    expect(headOf('haab')).toEqual([zh.position, zh.period, zh.days, zh.date]);
    expect(rowsOf('date')[0]?.[2]).toBe('160');
    expect(marks()).toHaveLength(281);
  });
});

describe('the typed states', () => {
  it('a payload stored before the lists of names is one sentence, no grid, no ring, no table of the twin', async () => {
    const old = storedBefore(await mesoamericanPayloadOf('2012-12-21'));
    await mount({ payload: old });
    await openCycles();
    expect(svg()).toBeNull();
    expect(marks()).toHaveLength(0);
    expect(within(panel()).getByText(WORDS.notStored)).toBeInTheDocument();
    expect(twin('tzolkin')).toBeNull();
    expect(within(panel()).queryByRole('link', { name: 'Skip to the table' })).toBeNull();
    // The picture choice is still there, and the tab's own tables are whole.
    expect(within(panel()).getByRole('radio', { name: CYCLES })).toBeChecked();
    expect(within(panel()).queryByRole('radio', { name: 'Every detail' })).toBeNull();
    expect(within(panel()).getByRole('region', { name: 'Long Count' })).toBeInTheDocument();
    expect(await axeViolations(panel())).toEqual([]);
  });

  it('says the same sentence in Chinese', async () => {
    const old = storedBefore(await mesoamericanPayloadOf('2012-12-21'));
    await mount({ payload: old, locale: 'zh-CN' });
    await userEvent.setup().click(within(panel()).getByRole('radio', { name: '图加表格' }));
    await userEvent
      .setup()
      .click(within(panel()).getByRole('radio', { name: '卓尔金历、哈布历与历轮' }));
    expect(
      within(panel()).getByText(mesoamericanCyclesWords('zh-CN').notStored),
    ).toBeInTheDocument();
    expect(svg()).toBeNull();
  });

  it('is a calm note for a payload whose lists or fields are wrong, never a half picture', async () => {
    const wrong = await mesoamericanPayloadOf('2012-12-21');
    wrong.labels.day_signs = wrong.labels.day_signs.slice(0, 19);
    await mount({ payload: wrong });
    await openCycles();
    expect(svg()).toBeNull();
    expect(
      within(panel()).getByText(
        'No picture can be drawn from this chart. The tables say what is missing.',
      ),
    ).toBeInTheDocument();
    expect(marks()).toHaveLength(0);
  });

  it('draws a 29 February like any other date, with no word of the Dreamspell count', async () => {
    const leap = await mesoamericanPayloadOf('2024-02-29');
    await mount({ payload: leap });
    await openCycles();
    expect(marks()).toHaveLength(281);
    expect(drawn()).not.toMatch(/Dreamspell|kin\b|29 February/i);
    expect(rowsOf('date')).toHaveLength(1);
    expect(await axeViolations(panel())).toEqual([]);
  });

  it('draws the five-day period at the end of the year, with its narrow segment as a mark', async () => {
    await mount({ payload: await mesoamericanPayloadOf('2026-03-29') });
    await openCycles();
    expect(mark('meso.cycles.haab.19')).toHaveAttribute(
      'aria-label',
      'Period 19: Wayeb, 5 days, the date: day 4',
    );
    expect(rowsOf('date')[0]?.slice(4, 7)).toEqual(['4', 'Wayeb', '365']);
  });
});

describe('nothing in the picture says what a position means, and no hue tells one cell from another', () => {
  it('draws names and numbers only: every word passes the P2 check, and only the neutral tones are used', async () => {
    await mount();
    await openCycles();
    await choose('Every detail');
    const words = Array.from(panel().querySelectorAll('svg.scene text')).map(
      (t) => t.textContent as string,
    );
    expect(words.length).toBeGreaterThan(300);
    for (const w of new Set(words)) expect(p2Findings(w, 'en'), w).toEqual([]);
    for (const m of marks())
      expect(p2Findings(m.getAttribute('aria-label') as string, 'en')).toEqual([]);
    expect(drawn()).not.toMatch(/\b(means?|meaning|destiny|fate|luck|good|bad|lucky|gear)\b/i);
    const neutral = new Set(
      ['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face'].map(
        (tone) => `var(${TONE_VAR[tone as keyof typeof TONE_VAR]})`,
      ),
    );
    const used = new Set<string>();
    for (const el of Array.from(svg()?.querySelectorAll('[fill], [stroke]') ?? []))
      for (const attr of ['fill', 'stroke']) {
        const v = el.getAttribute(attr);
        if (v && v !== 'none') used.add(v);
      }
    expect(used.size).toBeGreaterThan(2);
    for (const v of used) expect(neutral, v).toContain(v);
  });

  it('gives every cell and every period the same fill and stroke whatever its position', async () => {
    await mount();
    await openCycles();
    const frames = (prefix: string) =>
      Array.from(svg()?.querySelectorAll(`[data-key^="${prefix}"][data-key$=".frame"]`) ?? []);
    for (const prefix of ['meso.cycles.tzolkin.', 'meso.cycles.haab.']) {
      const f = frames(prefix);
      expect(f.length, prefix).toBe(prefix.includes('tzolkin') ? 260 : 19);
      expect(new Set(f.map((e) => e.getAttribute('fill'))).size, prefix).toBe(1);
      expect(new Set(f.map((e) => e.getAttribute('stroke'))).size, prefix).toBe(1);
    }
  });
});

describe('Beginner mode', () => {
  it('shows the (i) of a pinned cell, period and entry, and the symbol legend, and nothing when the mode is off', async () => {
    const off = await mount();
    await openCycles();
    expect(document.querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    off.view.unmount();
    cleanup();
    const user = userEvent.setup();
    const on = await mount({ beginner: true });
    await openCycles();
    await user.click(await screen.findByRole('button', { name: 'What do these symbols mean?' }));
    const legend = panel().querySelector('[data-chart-legend]') as HTMLElement;
    for (const name of ["Tzolk'in", 'Haab', 'Calendar Round', 'Thirteen-day group', 'Correlation'])
      expect(legend, name).toHaveTextContent(name);
    const about = async (key: string, name: string, text: string) => {
      await user.click(mark(key));
      const b = await screen.findByRole('button', { name });
      await user.click(b);
      expect(document.getElementById(b.getAttribute('aria-controls') ?? '')).toHaveTextContent(
        text,
      );
    };
    await about('meso.cycles.tzolkin.160', "About Tzolk'in", 'The 260-day count');
    await about('meso.cycles.haab.14', 'About Haab', 'The 365-day year');
    await about('meso.cycles.round.haab', 'About Haab', 'The 365-day year');
    await about('meso.cycles.round.tzolkin', "About Tzolk'in", 'The 260-day count');
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(on.api.calls.some((c) => c.key === 'GET /api/guides/scopes/:scope')).toBe(true);
  });

  it('has no (i), no legend and no guide request in the print view, which has no control either', async () => {
    settingsStore.reset();
    guides.reset();
    const api = installFakeApi({
      'GET /api/settings': () => settings({ ui_locale: 'en', beginner_mode: true }),
      'GET /api/guides': () => CYCLES_GUIDES,
      'GET /api/guides/scopes/:scope': () => CYCLES_TERMS,
    });
    await settingsStore.load(true);
    render(MesoamericanChart, {
      props: { payload: await mesoamericanPayloadOf('2012-12-21'), print: true, layout: 'cycles' },
      context: new Map([[PRINT_VIEW, true]]),
    });
    expect(document.querySelectorAll('svg.scene [data-mark]')).toHaveLength(281);
    await userEvent.setup().click(document.querySelector('svg.scene [data-mark]') as Element);
    await new Promise((r) => setTimeout(r, 30));
    expect(document.querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'What do these symbols mean?' })).toBeNull();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(api.calls.filter((c) => c.key.includes('guides'))).toHaveLength(0);
    // The picture is above the tables, as the print view draws it.
    const fig = document.querySelector('figure') as Element;
    expect(
      fig.compareDocumentPosition(document.querySelector('[data-section=long_count]') as Element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe('the print view takes the picture the address names', () => {
  const show = (layout?: 'birth' | 'cycles') =>
    mesoamericanPayloadOf('2012-12-21').then((payload) =>
      render(MesoamericanChart, {
        props: { payload, print: true, ...(layout ? { layout } : {}) },
      }),
    );
  it('draws the cycles for `cycles`, the birth day for `birth` and for no word', async () => {
    await show('cycles');
    expect(document.querySelectorAll('svg.scene [data-mark]')).toHaveLength(281);
    cleanup();
    await show('birth');
    expect(document.querySelectorAll('svg.scene [data-mark]')).toHaveLength(17);
    cleanup();
    await show();
    expect(document.querySelectorAll('svg.scene [data-mark]')).toHaveLength(17);
  });
});

describe('Save and Print follow the picture', () => {
  it('names the cycles picture in the print address, the birth day by nothing, and opens the dialog on the file the page shows', async () => {
    session.set(loggedIn);
    const user = userEvent.setup();
    const { api } = await mount();
    const print = () => within(panel()).getByRole('link', { name: 'Print view' });
    await waitFor(() =>
      expect(print()).toHaveAttribute('href', expect.stringContaining('kind=mesoamerican')),
    );
    expect(print().getAttribute('href')).not.toContain('layout');
    await choose('Picture and table');
    expect(print().getAttribute('href')).not.toContain('layout');
    await choose(CYCLES);
    await waitFor(() => expect(print().getAttribute('href')).toContain('layout=cycles'));
    await choose('Every detail');
    await user.click(await screen.findByRole('button', { name: 'Save as a picture' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save this chart as a picture' });
    expect(
      within(dialog).getByRole('radio', {
        name: "Mesoamerican, Tzolk'in, Haab and Calendar Round",
      }),
    ).toBeChecked();
    await within(dialog).findByRole('img', { name: /Tzolk'in, Haab and Calendar Round/ });
    const sent = api
      .callsTo(EXPORT)
      .map((c) => c.input as { body: { chart: string; options: object } });
    expect(sent[0]?.body).toMatchObject({
      chart: 'mesoamerican-cycles',
      options: { density: 'full' },
    });
    await choose('Birth day');
    await waitFor(() => expect(print().getAttribute('href')).not.toContain('layout'));
  });
});

describe('light, dark and Chinese', () => {
  it('has no axe violation with the picture, in the light and the dark theme', async () => {
    await mount();
    await openCycles();
    expect(await axeViolations()).toEqual([]);
    document.documentElement.dataset.theme = 'dark';
    try {
      expect(await axeViolations()).toEqual([]);
    } finally {
      delete document.documentElement.dataset.theme;
    }
  });

  it('is written in zh-CN with the words of core, and has no axe violation', async () => {
    await setUiLocale('zh-CN');
    i18n.locale = 'zh-CN';
    await mount({ locale: 'zh-CN' });
    await userEvent.setup().click(within(panel()).getByRole('radio', { name: '图加表格' }));
    await userEvent
      .setup()
      .click(within(panel()).getByRole('radio', { name: '卓尔金历、哈布历与历轮' }));
    const zh = mesoamericanCyclesWords('zh-CN');
    expect(within(panel()).getByText(zh.desc, { selector: 'figcaption' })).toBeInTheDocument();
    expect(drawn()).toContain(zh.calendarRound);
    expect(mark('meso.cycles.tzolkin.160').getAttribute('aria-label')).toMatch(
      /^第 160 位：4 .+，该日期$/,
    );
    expect(panel().querySelector('.mmc')?.textContent).not.toContain('会');
    // axe walks 281 marks and a 260-cell table: under a loaded machine one pass takes longer than the default one second
    await waitFor(async () => expect(await axeViolations()).toEqual([]), { timeout: 20000 });
  });
});
