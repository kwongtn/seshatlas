// The Hebrew year picture in the Hebrew tab (MM.D, wave 2): the tab stays a table until the person chooses "Picture and table" (remembered
// per viewer), the months of the ring and, when the date is in the Omer count, the 49 days of the grid are the marks (one tab stop, arrows
// by position, Home and End, pin and clear), the picture says what its tables say (one number or name in each cell), a date that turns at
// sunset without the place says so in the tab's own words, a payload stored before round R-3b3 is one calm sentence, no hue tells one month
// from another, Beginner mode adds the (i) of a mark and the symbol legend, and the picture is accessible in light, dark and zh-CN.
// Payloads are core's real ones (computed, not published values: 2026-11-18 is 8 Kislev 5787, a leap year; 2026-04-14 is 27 Nisan 5786,
// day 12 of the count). `EntityCharts.hebrew.svelte.test.ts` keeps the tables.
import { type ChartState, type HebrewPayload, p2Findings, stripPhones } from '@seshatlas/core';
import { TONE_VAR } from '@seshatlas/core/chartviz';
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { guide, guideList, scopeView, term } from '../../test/fixtures-guides.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import { entityDetail, entityView } from '../entities/test-fixtures.js';
import { guides } from '../help/guides.svelte.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import { hebrewEntryOf, hebrewPayloadOf } from './cycles-fixtures.js';
import EntityCharts from './EntityCharts.svelte';
import { ASOF, ok } from './test-fixtures.js';

polyfillDialog();
installPopover();

async function mount(
  over: { payload?: HebrewPayload; locale?: 'en' | 'zh-CN' | 'zh-TW'; beginner?: boolean } = {},
) {
  settingsStore.reset();
  guides.reset();
  const entry = hebrewEntryOf(over.payload ?? (await hebrewPayloadOf('2026-11-18')));
  const states: ChartState[] = [ok('hebrew')];
  const entity = entityView();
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
    ...(over.beginner
      ? { 'GET /api/guides': () => LIST, 'GET /api/guides/scopes/:scope': () => TERMS }
      : {}),
  });
  await settingsStore.load(true);
  const view = render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
  await screen.findByRole('region', { name: /Hebrew date|希伯来历日期/ });
  return { api, view };
}

const from = {
  guide: 'hebrew-glossary',
  version: '1.0.0',
  name: 'Hebrew calendar glossary',
  builtin: true,
  locale: 'en',
};
const TERMS = scopeView('hebrew', {
  'hebrew:month': term(
    'Month',
    'One of the 12 or 13 months of the Hebrew year, in calendar order.',
    {
      from,
    },
  ),
  'hebrew:leap-year': term('Leap year', 'A year of thirteen months.', { from }),
  'hebrew:omer': term('Omer', 'The count of the 49 days.', { from }),
  'hebrew:sefirah-pairing': term('Sefirah pairing', 'The two names of a day of the count.', {
    from,
  }),
});
const LIST = guideList([
  guide({
    id: 'hebrew-glossary',
    ref: 'hebrew-glossary@1.0.0',
    name: 'Hebrew calendar glossary',
    scope: 'hebrew',
    namespaces: ['hebrew'],
  }),
]);

const panel = () => screen.getByRole('tabpanel');
const svg = () => panel().querySelector('svg.scene');
const marks = () => Array.from(panel().querySelectorAll<SVGElement>('svg.scene [data-mark]'));
const keys = () => marks().map((m) => m.getAttribute('data-mark') as string);
const mark = (key: string) =>
  marks().find((m) => m.getAttribute('data-mark') === key) as SVGElement;
/** What the picture draws: its text nodes, not its title and description. */
const drawn = () =>
  Array.from(panel().querySelectorAll('svg.scene text'))
    .map((t) => t.textContent)
    .join(' ')
    .replace(/\s+/g, ' ');
const choose = async (label: string) =>
  userEvent.setup().click(within(panel()).getByRole('radio', { name: label }));
const twin = (name: string) => within(panel()).getByRole('table', { name });
const rowsOf = (name: string) =>
  Array.from(twin(name).querySelectorAll('tbody tr')).map((tr) =>
    Array.from(tr.children).map((c) => c.textContent?.trim() ?? ''),
  );
const WITHHELD_EN =
  'Not shown: the date turns at sunset, which depends on the birth place, and the birth place is not part of this export.';
const JERUSALEM = { lat: 31.7683, lon: 35.2137 };

beforeEach(() => localStorage.clear());
afterEach(async () => {
  cleanup();
  resetPopovers();
  await setUiLocale('en');
});

describe('the view switch', () => {
  it('opens as the table it always was, shows the picture above the tables when chosen, and remembers the choice', async () => {
    const first = await mount();
    expect(svg()).toBeNull();
    expect(within(panel()).getByRole('radio', { name: 'Table' })).toBeChecked();
    await choose('Picture and table');
    expect(svg()).not.toBeNull();
    expect(
      within(panel()).getByText(
        'The months of the Hebrew year in the order of the calendar with the month and day of the date, and the days of the Omer count when the date is in the count.',
        { selector: 'figcaption' },
      ),
    ).toBeInTheDocument();
    // The tab's own tables are still there beneath it.
    expect(within(panel()).getByRole('region', { name: 'Hebrew date' })).toBeInTheDocument();
    first.view.unmount();
    await mount();
    expect(within(panel()).getByRole('radio', { name: 'Picture and table' })).toBeChecked();
    expect(svg()).not.toBeNull();
    await choose('Table');
    expect(svg()).toBeNull();
  });

  it('leads the skip link to the tables of the picture, and draws fewer words at the lowest detail, remembered', async () => {
    const first = await mount();
    await choose('Picture and table');
    const skip = within(panel()).getByRole('link', { name: 'Skip to the table' });
    const target = document.getElementById(skip.getAttribute('href')?.slice(1) ?? '');
    expect(target).toBeTruthy();
    expect(target?.querySelector('[data-table=hebrew-months]')).not.toBeNull();
    expect(drawn()).toContain('Months of the year');
    await choose('Numbers and short names');
    expect(drawn()).not.toContain('Months of the year');
    first.view.unmount();
    await mount();
    expect(within(panel()).getByRole('radio', { name: 'Numbers and short names' })).toBeChecked();
    await choose('Every detail');
    expect(drawn()).toContain('Months in the year');
  });
});

describe('a leap year with no count', () => {
  it('has thirteen months as marks in the order of the calendar, one tab stop, no grid of the count', async () => {
    await mount();
    await choose('Picture and table');
    expect(keys()).toEqual(Array.from({ length: 13 }, (_, i) => `hebrew.month.${i + 1}`));
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(marks()[0]).toHaveAttribute('tabindex', '0');
    expect(drawn()).toContain('Adar I');
    expect(drawn()).toContain('Adar II');
    expect(drawn()).toContain('Leap year');
    expect(drawn()).not.toContain('Omer count');
    expect(
      within(panel()).queryByRole('table', { name: 'The seven names of the count, in order' }),
    ).toBeNull();
  });

  it('says what the table twin says: the date and the months in order, one number or name in each cell', async () => {
    await mount();
    await choose('Picture and table');
    expect(rowsOf('Date')).toEqual([['5787', 'Kislev', '8', '13']]);
    const months = rowsOf('Months in the year');
    expect(months).toHaveLength(13);
    months.forEach((r, i) => {
      expect(r[0]).toBe(String(i + 1));
      const label = mark(`hebrew.month.${i + 1}`).getAttribute('aria-label') as string;
      expect(label, r[1]).toContain(`Month ${r[0]}: ${r[1]}`);
      expect(label.includes('the date:'), r[1]).toBe(r[2] === 'Date');
    });
    expect(months[2]).toEqual(['3', 'Kislev', 'Date']);
    expect(mark('hebrew.month.3')).toHaveAccessibleName('Month 3: Kislev, the date: 8 Kislev 5787');
    for (const row of [...rowsOf('Date'), ...months])
      for (const c of row) expect(stripPhones(c), c).toBe(c);
    // The tab's own table says the same date.
    const own = within(
      within(panel())
        .getByRole('region', { name: 'Hebrew date' })
        .querySelector('table') as HTMLElement,
    );
    expect(own.getByRole('row', { name: /^Month/ })).toHaveTextContent('Kislev');
    expect(own.getByRole('row', { name: /^Day/ })).toHaveTextContent('8');
  });

  it('follows the ring with the arrows, Home and End, Enter pins, Esc clears, and nothing is pinned until it is', async () => {
    const user = userEvent.setup();
    await mount();
    await choose('Picture and table');
    expect(marks().filter((m) => m.getAttribute('aria-pressed') === 'true')).toHaveLength(0);
    mark('hebrew.month.1').focus();
    await user.keyboard('{ArrowRight}{ArrowDown}');
    expect(document.activeElement).toBe(mark('hebrew.month.3'));
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    await user.keyboard('{ArrowLeft}{ArrowUp}{ArrowLeft}');
    expect(document.activeElement).toBe(mark('hebrew.month.1'));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(mark('hebrew.month.13'));
    await user.keyboard('{ArrowRight}{ArrowDown}'); // no count to lead into
    expect(document.activeElement).toBe(mark('hebrew.month.13'));
    await user.keyboard('{Home}{Enter}');
    expect(mark('hebrew.month.1')).toHaveAttribute('aria-pressed', 'true');
    expect(within(panel()).getByText(/^Pinned: Month 1: Tishri/)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(mark('hebrew.month.1')).toHaveAttribute('aria-pressed', 'false');
    await user.keyboard(' ');
    expect(mark('hebrew.month.1')).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('a common year, the date in the Omer count', () => {
  const open = async () => {
    const m = await mount({ payload: await hebrewPayloadOf('2026-04-14') });
    await choose('Picture and table');
    return m;
  };

  it('has twelve months and then the 49 days of the count as marks', async () => {
    await open();
    expect(keys()).toEqual([
      ...Array.from({ length: 12 }, (_, i) => `hebrew.month.${i + 1}`),
      ...Array.from({ length: 49 }, (_, i) => `hebrew.omer.${i + 1}`),
    ]);
    expect(drawn()).toContain('Common year');
    expect(drawn()).toContain('Omer count, by week and day of the week');
  });

  it('says what the tables say: the day of the count with its week, its day of the week and its pairing', async () => {
    await open();
    const [day, week, weekday, pairing] = rowsOf(
      'Omer count, by week and day of the week',
    )[0] as string[];
    expect([day, week, weekday]).toEqual(['12', '2', '5']);
    expect(pairing).toBe('Hod she-be-Gevurah');
    expect(mark('hebrew.omer.12')).toHaveAccessibleName(`Day 12 of the count: ${pairing}`);
    expect(rowsOf('The seven names of the count, in order').map((r) => r[1])).toEqual([
      'Hesed',
      'Gevurah',
      'Tiferet',
      'Netzach',
      'Hod',
      'Yesod',
      'Malkhut',
    ]);
    // The tab's own pairing says the same.
    expect(within(panel()).getByRole('region', { name: 'Omer count' })).toHaveTextContent(
      'Hod she-be-Gevurah',
    );
    expect(rowsOf('Months in the year')[6]).toEqual(['7', 'Nisan', 'Date']);
  });

  it('moves in the grid by the cell, leads into it from the last month and back out, and stays at an edge', async () => {
    const user = userEvent.setup();
    await open();
    mark('hebrew.month.12').focus();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(mark('hebrew.omer.1'));
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(mark('hebrew.omer.1')); // first column
    await user.keyboard('{ArrowRight}{ArrowDown}');
    expect(document.activeElement).toBe(mark('hebrew.omer.9'));
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(document.activeElement).toBe(mark('hebrew.month.12'));
    mark('hebrew.omer.7').focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(mark('hebrew.omer.7')); // last column
    mark('hebrew.omer.43').focus();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(mark('hebrew.omer.43')); // last row
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(mark('hebrew.omer.49'));
  });
});

describe('the typed states', () => {
  it('a date that turns at sunset without the place says so in the tab’s own words, draws no ring and guesses no date', async () => {
    const withheld = await hebrewPayloadOf(
      '2026-04-03',
      { day_begins: 'sunset', withhold_place: true },
      JERUSALEM,
    );
    expect(withheld.date).toEqual({ reason: 'place_withheld' });
    await mount({ payload: withheld });
    expect(within(panel()).getAllByText(WITHHELD_EN)).toHaveLength(2); // the date and the count of the tab
    await choose('Picture and table');
    expect(keys()).toEqual(['hebrew.state']);
    expect(drawn()).toContain(WITHHELD_EN.replace(/\.$/, ''));
    expect(marks()[0]?.getAttribute('aria-label')).toBe(WITHHELD_EN.replace(/\.$/, ''));
    expect(svg()?.querySelector('[data-key^="hebrew.month"]')).toBeNull();
    expect(within(panel()).queryByRole('table', { name: 'Months in the year' })).toBeNull();
    expect(await axeViolations(panel())).toEqual([]);
  });

  it('says the same sentence in Chinese as the tab does', async () => {
    const withheld = await hebrewPayloadOf(
      '2026-04-03',
      { day_begins: 'sunset', withhold_place: true },
      JERUSALEM,
    );
    await mount({ payload: withheld, locale: 'zh-CN' });
    await choose('图加表格');
    const sentence = '未列出：此日期以日落起算，取决于出生地点，而出生地点不在此次导出范围内。';
    expect(within(panel()).getAllByText(sentence).length).toBeGreaterThan(0);
    expect(drawn()).toContain(sentence.replace(/。$/, ''));
  });

  it('a chart stored before the months of its year were kept is one sentence and no ring with unnamed months', async () => {
    const old = await hebrewPayloadOf('2026-11-18');
    // The payload as stored before round R-3b3 has no such key.
    delete (old.labels as Record<string, unknown>).year_months;
    await mount({ payload: old });
    await choose('Picture and table');
    expect(keys()).toEqual(['hebrew.state']);
    expect(drawn()).toContain(
      'Not drawn: this chart was stored without the names of the months of its year; compute it again',
    );
  });

  it('is a calm note for a payload that is not a Hebrew year at all', async () => {
    const p = await hebrewPayloadOf('2026-11-18');
    await mount({ payload: { ...p, date: { ...(p.date as object), day: 99 } } as HebrewPayload });
    await choose('Picture and table');
    expect(svg()).toBeNull();
    expect(
      within(panel()).getByText(
        'No picture can be drawn from this chart. The tables say what is missing.',
      ),
    ).toBeInTheDocument();
  });
});

describe('nothing in the picture says what a month or a day means, and no hue tells one from another', () => {
  it('draws names and numbers only: every word passes the P2 check, and only the neutral tones are used', async () => {
    await mount({ payload: await hebrewPayloadOf('2026-04-14') });
    await choose('Picture and table');
    await choose('Every detail');
    const words = Array.from(panel().querySelectorAll('svg.scene text')).map(
      (t) => t.textContent as string,
    );
    expect(words.length).toBeGreaterThan(60);
    for (const w of words) expect(p2Findings(w, 'en'), w).toEqual([]);
    for (const m of marks())
      expect(p2Findings(m.getAttribute('aria-label') as string, 'en')).toEqual([]);
    expect(drawn()).not.toMatch(
      /\b(means?|meaning|good|bad|lucky|holiday|festival|passover|shavuot)\b/i,
    );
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
});

describe('Beginner mode', () => {
  it('shows the (i) of a pinned month and the symbol legend, and nothing when the mode is off', async () => {
    const off = await mount({ payload: await hebrewPayloadOf('2026-04-14') });
    await choose('Picture and table');
    expect(document.querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    off.view.unmount();
    cleanup();
    const user = userEvent.setup();
    const on = await mount({ payload: await hebrewPayloadOf('2026-04-14'), beginner: true });
    await choose('Picture and table');
    await user.click(await screen.findByRole('button', { name: 'What do these symbols mean?' }));
    const legend = within(panel()).getByRole('group', { name: 'Hebrew calendar' });
    for (const name of ['Month', 'Leap year', 'Omer', 'Sefirah pairing'])
      expect(legend, name).toHaveTextContent(name);
    await user.click(mark('hebrew.month.7'));
    const about = await screen.findByRole('button', { name: 'About Month' });
    await user.click(about);
    expect(document.getElementById(about.getAttribute('aria-controls') ?? '')).toHaveTextContent(
      'One of the 12 or 13 months',
    );
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(on.api.calls.some((c) => c.key === 'GET /api/guides/scopes/:scope')).toBe(true);
  });
});

describe('the links of the tab', () => {
  it('offers Save as a picture and the print view, and the print address names the tab', async () => {
    await mount();
    expect(screen.getByRole('button', { name: 'Save as a picture' })).toBeInTheDocument();
    const print = within(panel()).getByRole('link', { name: 'Print view' });
    await waitFor(() =>
      expect(print).toHaveAttribute('href', expect.stringContaining('kind=hebrew')),
    );
    expect(print.getAttribute('href')).toContain(`as_of=${ASOF}`);
    expect(print.getAttribute('href')).not.toMatch(/layout|orientation|plate/);
  });
});

describe('light, dark and Chinese', () => {
  it('has no axe violation with the picture, in the light and the dark theme', async () => {
    await mount({ payload: await hebrewPayloadOf('2026-04-14') });
    await choose('Picture and table');
    expect(await axeViolations()).toEqual([]);
    document.documentElement.dataset.theme = 'dark';
    try {
      expect(await axeViolations()).toEqual([]);
    } finally {
      delete document.documentElement.dataset.theme;
    }
  });

  it('is written in zh-CN with the words of core, and no 会', async () => {
    await mount({ locale: 'zh-CN' });
    await choose('图加表格');
    expect(
      within(panel()).getByText(
        '本年各月按历法次序排列，标出该日期的月与日；日期在计数内时，另有计数的各日。',
        {
          selector: 'figcaption',
        },
      ),
    ).toBeInTheDocument();
    expect(drawn()).toContain('本年的各月');
    expect(panel().querySelector('.hbp')?.textContent).not.toContain('会');
    await waitFor(async () => expect(await axeViolations()).toEqual([]));
  });
});
