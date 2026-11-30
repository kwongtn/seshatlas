// The elements and modalities grid in the Western tab (MM.D, wave 3): a picture choice (Wheel, the default and what the tab always was, or
// Elements and modalities) above the wheel, remembered per viewer; with the grid chosen the wheel and the details switch give way to the
// grid, its Detail choice and its table twin while the tables below stay; the twelve cells are the marks (one tab stop, arrows over the
// 4 x 3 grid, Home and End, Enter pins, Esc clears); every cell is drawn alike whatever its count and no total is drawn or written; the
// typed state is one calm sentence; Beginner mode adds the legend of the names the grid carries; the print view draws it without controls.
// Payloads are computed (`counts-fixtures.ts`), not published values. `WesternChart.svelte.test.ts` keeps the wheel and the tables.
import { type ChartState, p2Findings } from '@seshatlas/core';
import { TONE_VAR } from '@seshatlas/core/chartviz';
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { loggedIn, settings } from '../../test/fixtures.js';
import { guide, guideList, scopeView, term } from '../../test/fixtures-guides.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import { session } from '../api/client.svelte.js';
import { entityDetail, entityView } from '../entities/test-fixtures.js';
import { guides } from '../help/guides.svelte.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import {
  COUNTS_SIGNS,
  signsOf,
  westernCountsPayload,
  westernEntryOf,
  westernNoBirthTimePayload,
} from './counts-fixtures.js';
import EntityCharts from './EntityCharts.svelte';
import { PRINT_VIEW } from './print-view.js';
import { ASOF } from './test-fixtures.js';
import WesternChart from './WesternChart.svelte';
import WesternCounts from './WesternCounts.svelte';

polyfillDialog();
installPopover();

const GRID = 'Elements and modalities';
const CELLS = ['fire', 'earth', 'air', 'water'].flatMap((e) =>
  ['cardinal', 'fixed', 'mutable'].map((m) => `western.counts.cell.${e}.${m}`),
);
/** Aries, Taurus, Gemini ... by [element, modality] as a sign is one of each: counted here, not by the code under test. */
const KIND: Record<string, readonly [number, number]> = {
  aries: [0, 0],
  taurus: [1, 1],
  gemini: [2, 2],
  cancer: [3, 0],
  leo: [0, 1],
  virgo: [1, 2],
  libra: [2, 0],
  scorpio: [3, 1],
  sagittarius: [0, 2],
  capricorn: [1, 0],
  aquarius: [2, 1],
  pisces: [3, 2],
};
const countedBy = (signs: readonly string[]) => {
  const rows = Array.from({ length: 4 }, () => [0, 0, 0] as number[]);
  for (const s of signs) {
    const [e, m] = KIND[s] as readonly [number, number];
    (rows[e] as number[])[m] = ((rows[e] as number[])[m] as number) + 1;
  }
  return rows.map((r) => r.map(String));
};

let payload: Awaited<ReturnType<typeof westernCountsPayload>>;
beforeEach(async () => {
  localStorage.clear();
  await setUiLocale('en');
  payload ??= await westernCountsPayload();
});
afterEach(async () => {
  cleanup();
  resetPopovers();
  vi.restoreAllMocks();
  await setUiLocale('en');
});

const show = (p = payload, props: Record<string, unknown> = {}, context?: Map<unknown, unknown>) =>
  render(WesternChart, {
    props: { payload: p, asOf: ASOF, birthHref: '/e/edit#birth', ...props },
    ...(context ? { context } : {}),
  });
const root = () => document.body;
const scene = () => root().querySelector('svg.scene');
const marks = () => Array.from(root().querySelectorAll<SVGElement>('svg.scene [data-mark]'));
const markKeys = () => marks().map((m) => m.getAttribute('data-mark'));
const mark = (key: string) =>
  marks().find((m) => m.getAttribute('data-mark') === key) as SVGElement;
const choose = async (name: string) =>
  userEvent.setup().click(within(root()).getByRole('radio', { name }));
const twin = () =>
  within(root()).getByRole('table', { name: 'Elements and modalities of the natal bodies' });
const twinRows = () =>
  Array.from(twin().querySelectorAll('tbody tr')).map((tr) =>
    Array.from(tr.children).map((c) => c.textContent?.trim() ?? ''),
  );
/** The text a `<text>` node draws, not its tooltip (the `<title>` child). */
const own = (t: Element) =>
  Array.from(t.childNodes)
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent)
    .join('');
const drawn = () => Array.from(root().querySelectorAll('svg.scene text')).map(own).join(' ');

describe('the picture choice', () => {
  it('offers the wheel (the default) and the grid, draws what the tab always drew for the wheel, and remembers the choice on this device', async () => {
    const first = show();
    const group = within(root()).getByRole('group', { name: 'Picture' });
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.closest('label')?.textContent?.trim()),
    ).toEqual(['Wheel', GRID]);
    expect(within(group).getByRole('radio', { name: 'Wheel' })).toBeChecked();
    // The wheel: the details switch and the wheel itself, no grid.
    expect(
      within(root()).getByRole('switch', { name: 'Show written details' }),
    ).toBeInTheDocument();
    expect(root().querySelector('svg [data-key^="western.body."]')).not.toBeNull();
    expect(root().querySelector('[data-key^="western.counts."]')).toBeNull();
    await choose(GRID);
    expect(localStorage.getItem('seshatlas.charts.western.picture')).toBe('counts');
    expect(markKeys()).toEqual(CELLS);
    expect(root().querySelector('svg [data-key^="western.body."]')).toBeNull();
    expect(within(root()).queryByRole('switch', { name: 'Show written details' })).toBeNull();
    first.unmount();
    show();
    expect(within(root()).getByRole('radio', { name: GRID })).toBeChecked();
    expect(markKeys()).toEqual(CELLS);
    await choose('Wheel');
    expect(localStorage.getItem('seshatlas.charts.western.picture')).toBe('wheel');
    expect(root().querySelector('svg [data-key^="western.body."]')).not.toBeNull();
    expect(markKeys()).not.toEqual(CELLS);
  });

  it('keeps the tables below the grid, and shows them even when the written details were switched off for the wheel', async () => {
    localStorage.setItem('seshatlas.charts.western.details', '0');
    show();
    expect(root().querySelector('.details')).toHaveClass('visually-hidden');
    await choose(GRID);
    expect(root().querySelector('.details')).not.toHaveClass('visually-hidden');
    expect(within(root()).getByRole('table', { name: 'Houses (Placidus)' })).toBeInTheDocument();
    expect(within(root()).getByRole('table', { name: 'Natal planets' })).toBeInTheDocument();
    // The tab's own counts table is still there, as it was.
    expect(
      within(root()).getByText(/^Elements and modalities of the natal bodies \(\d+ counted\)$/),
    ).toBeInTheDocument();
    await choose('Wheel');
    expect(root().querySelector('.details')).toHaveClass('visually-hidden');
  });

  it('works with storage blocked: the choice is made and drawn, only not remembered', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    show();
    expect(within(root()).getByRole('radio', { name: 'Wheel' })).toBeChecked();
    await choose(GRID);
    expect(markKeys()).toEqual(CELLS);
  });

  it('is not offered for a chart without a natal chart (no birth time), and not in the print view', async () => {
    show(await westernNoBirthTimePayload());
    expect(within(root()).queryByRole('group', { name: 'Picture' })).toBeNull();
    expect(scene()).toBeNull();
    cleanup();
    show(payload, { print: true });
    expect(within(root()).queryByRole('group', { name: 'Picture' })).toBeNull();
    expect(within(root()).queryByRole('group', { name: 'Detail' })).toBeNull();
    // The print view's picture is the wheel unless the address says the grid.
    expect(root().querySelector('svg [data-key^="western.body."]')).not.toBeNull();
  });

  it('ignores a remembered word it does not know', () => {
    localStorage.setItem('seshatlas.charts.western.picture', 'cube');
    show();
    expect(within(root()).getByRole('radio', { name: 'Wheel' })).toBeChecked();
  });
});

describe('the Detail choice', () => {
  it('has the three details of the other pictures, is remembered, and redraws the grid: the sign names from Names and numbers, the axes from Every detail', async () => {
    const first = show();
    await choose(GRID);
    const group = within(root()).getByRole('group', { name: 'Detail' });
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.closest('label')?.textContent?.trim()),
    ).toEqual(['Numbers and short names', 'Names and numbers', 'Every detail']);
    expect(within(group).getByRole('radio', { name: 'Names and numbers' })).toBeChecked();
    expect(drawn()).toContain('Ari');
    expect(drawn()).not.toContain('Modalities');
    await choose('Every detail');
    expect(drawn()).toContain('Modalities');
    await choose('Numbers and short names');
    expect(drawn()).not.toContain('Ari');
    expect(drawn()).not.toContain('Elements and modalities');
    expect(localStorage.getItem('seshatlas.charts.western.density')).toBe('glyphs');
    first.unmount();
    show();
    expect(within(root()).getByRole('radio', { name: 'Numbers and short names' })).toBeChecked();
    expect(drawn()).not.toContain('Ari');
  });
});

describe('the grid', () => {
  it('is drawn with a caption and a skip link that leads to its table twin, and the twin is the numbers the cells say, row by row', async () => {
    show();
    await choose(GRID);
    expect(
      within(root()).getByText(
        /^Elements and modalities of the natal bodies: four elements in rows/,
        {
          selector: 'figcaption',
        },
      ),
    ).toBeInTheDocument();
    const skips = within(root()).getAllByRole('link', { name: 'Skip to the table' });
    const skip = skips[skips.length - 1] as HTMLElement;
    const target = document.getElementById(skip.getAttribute('href')?.slice(1) ?? '');
    expect(target?.contains(twin())).toBe(true);
    const head = Array.from(twin().querySelectorAll('thead th')).map((h) => h.textContent);
    expect(head).toEqual(['Elements', 'Cardinal', 'Fixed', 'Mutable']);
    const rows = twinRows();
    expect(rows.map((r) => r[0])).toEqual(['Fire', 'Earth', 'Air', 'Water']);
    const expected = countedBy(signsOf(payload));
    expect(rows.map((r) => r.slice(1))).toEqual(expected);
    // Each cell of the picture says the number of its cell of the table: one number in each.
    marks().forEach((m, i) => {
      expect(m).toHaveAccessibleName(
        `${rows[Math.floor(i / 3)]?.[0]}, ${head[(i % 3) + 1]}: ${rows[Math.floor(i / 3)]?.[(i % 3) + 1]}`,
      );
    });
    expect(expected.flat()).toContain('0');
    // The counts drawn in the picture are the twelve numbers of the table.
    const counts = Array.from(root().querySelectorAll('svg.scene [data-key$=".count"]')).map(own);
    expect(counts).toEqual(expected.flat());
  });

  it('draws no total of any kind: not in the picture, not in the twin, and one number to a cell and to a text', async () => {
    show();
    await choose(GRID);
    await choose('Every detail');
    const words = `${drawn()} ${root().querySelector('figure')?.textContent} ${twin().textContent}`;
    expect(words).not.toMatch(/\b(total|sum|counted|altogether|all)\b/i);
    for (const t of Array.from(root().querySelectorAll('svg.scene text'))) {
      const runs = own(t).match(/\d+/g) ?? [];
      expect(runs.length, own(t)).toBeLessThanOrEqual(1);
    }
    for (const row of twinRows()) expect(row).toHaveLength(4);
    // The twin is one table of the natal counts only: no row or column of totals.
    expect(twin().querySelectorAll('tbody tr')).toHaveLength(4);
    expect(twin().querySelectorAll('thead th')).toHaveLength(4);
  });

  it('says only names and numbers: every drawn word and every mark passes the P2 check, and no word grades a count', async () => {
    show();
    await choose(GRID);
    await choose('Every detail');
    for (const t of Array.from(root().querySelectorAll('svg.scene text')))
      expect(p2Findings(own(t), 'en'), own(t)).toEqual([]);
    for (const m of marks())
      expect(p2Findings(m.getAttribute('aria-label') as string, 'en')).toEqual([]);
    expect(drawn()).not.toMatch(
      /\b(strong|weak|dominant|balanc\w*|lack\w*|missing|most|least|rank\w*|score|judge?ment)\b/i,
    );
  });

  it('has the twelve cells as marks, in reading order, with one tab stop', async () => {
    show();
    await choose(GRID);
    expect(markKeys()).toEqual(CELLS);
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(marks()[0]).toHaveAttribute('tabindex', '0');
  });

  it('follows the arrows over the 4 x 3 grid without wrapping, Home is the first cell and End the last, Enter pins and Esc clears', async () => {
    const user = userEvent.setup();
    show();
    await choose(GRID);
    const go = async (key: string, to: string) => {
      await user.keyboard(key);
      expect(document.activeElement).toBe(mark(to));
    };
    mark('western.counts.cell.fire.cardinal').focus();
    await go('{ArrowRight}', 'western.counts.cell.fire.fixed');
    await go('{ArrowDown}', 'western.counts.cell.earth.fixed');
    await go('{ArrowRight}', 'western.counts.cell.earth.mutable');
    await go('{ArrowRight}', 'western.counts.cell.earth.mutable'); // the end of the row stays
    await go('{ArrowDown}', 'western.counts.cell.air.mutable');
    await go('{ArrowLeft}', 'western.counts.cell.air.fixed');
    await go('{ArrowUp}', 'western.counts.cell.earth.fixed');
    await go('{End}', 'western.counts.cell.water.mutable');
    await go('{ArrowDown}', 'western.counts.cell.water.mutable'); // the bottom stays
    await go('{Home}', 'western.counts.cell.fire.cardinal');
    await go('{ArrowUp}', 'western.counts.cell.fire.cardinal'); // the top stays
    await go('{ArrowLeft}', 'western.counts.cell.fire.cardinal'); // no wrap to the row before or the last column
    expect(marks().filter((m) => m.getAttribute('aria-pressed') === 'true')).toHaveLength(0);
    await user.keyboard('{Enter}');
    expect(mark('western.counts.cell.fire.cardinal')).toHaveAttribute('aria-pressed', 'true');
    expect(within(root()).getByText(/^Pinned: Fire, Cardinal: \d+$/)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(mark('western.counts.cell.fire.cardinal')).toHaveAttribute('aria-pressed', 'false');
  });

  it('draws every cell alike whatever its count (empty ones too) and every count in one size, weight and tone, in the neutral tones only', async () => {
    show();
    await choose(GRID);
    await choose('Every detail');
    const frame = (key: string) => {
      const el = root().querySelector(`[data-key="${key}.frame"]`);
      return ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity'].map((a) =>
        el?.getAttribute(a),
      );
    };
    expect(new Set(CELLS.map(frame).map((f) => f.join('|'))).size).toBe(1);
    const counts = Array.from(root().querySelectorAll('svg.scene [data-key$=".count"]'));
    expect(counts).toHaveLength(12);
    expect(
      new Set(
        counts.map((c) =>
          ['fill', 'font-size', 'font-weight', 'opacity'].map((a) => c.getAttribute(a)).join('|'),
        ),
      ).size,
    ).toBe(1);
    expect(counts.map(own)).toContain('0');
    const neutral = new Set(
      ['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face'].map(
        (tone) => `var(${TONE_VAR[tone as keyof typeof TONE_VAR]})`,
      ),
    );
    const used = new Set<string>();
    for (const el of Array.from(root().querySelectorAll('svg.scene [fill], svg.scene [stroke]')))
      for (const attr of ['fill', 'stroke']) {
        const v = el.getAttribute(attr);
        if (v && v !== 'none') used.add(v);
      }
    expect(used.size).toBeGreaterThan(2);
    for (const v of used) expect(neutral, v).toContain(v);
  });

  it('counts the bodies the counts table counts: the same twelve signs, one number for each, and nothing for an angle', async () => {
    const one = await westernCountsPayload(['leo']);
    show(one);
    await choose(GRID);
    const rows = twinRows();
    // Every body in Leo (fire, fixed): the whole count is in that one cell.
    expect(rows.map((r) => r.slice(1))).toEqual(countedBy(signsOf(one)));
    expect(rows[0]?.[2]).toBe(String(signsOf(one).length));
    expect(rows.flatMap((r) => r.slice(1)).filter((c) => c !== '0')).toHaveLength(1);
    expect(COUNTS_SIGNS.length).toBeGreaterThan(1);
  });
});

describe('the typed states', () => {
  it('says in one calm sentence that the counts are not drawn without a birth time, and draws no grid', () => {
    const { container } = render(WesternCounts, {
      payload: JSON.parse(
        JSON.stringify({
          ...payload,
          natal: { status: 'not_computable', reason: 'BIRTH_TIME_UNKNOWN' },
        }),
      ),
    });
    expect(container.querySelector('svg.scene')).toBeNull();
    expect(
      within(container).getByText('The counts are not drawn: the birth time is not known.'),
    ).toBeInTheDocument();
    expect(container.querySelector('table')).toBeNull();
  });

  it('says that no picture can be drawn for a chart the grid cannot read (no natal chart, or a sign it does not know)', () => {
    for (const p of [
      { ...payload, natal: null },
      (() => {
        const q = JSON.parse(JSON.stringify(payload));
        q.natal.bodies[0].sign = 'ophiuchus';
        return q;
      })(),
    ]) {
      const { container, unmount } = render(WesternCounts, { payload: p });
      expect(container.querySelector('svg.scene')).toBeNull();
      expect(
        within(container).getByText(
          'No picture can be drawn from this chart. The tables say what is missing.',
        ),
      ).toBeInTheDocument();
      unmount();
    }
  });
});

describe('the print view', () => {
  it('draws the grid above the tables when the address says so, with no control, no switch and no (i)', () => {
    show(payload, { print: true, picture: 'counts' }, new Map([[PRINT_VIEW, true]]));
    expect(markKeys()).toEqual(CELLS);
    expect(within(root()).queryByRole('group', { name: 'Picture' })).toBeNull();
    expect(within(root()).queryByRole('group', { name: 'Detail' })).toBeNull();
    expect(within(root()).queryByRole('switch')).toBeNull();
    expect(root().querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    expect(root().querySelector('.details')).not.toHaveClass('visually-hidden');
    expect(twinRows()).toHaveLength(4);
    expect(localStorage.getItem('seshatlas.charts.western.picture')).toBeNull();
  });

  it('keeps the remembered choice of the page out of it: the wheel is drawn unless the address says the grid', () => {
    localStorage.setItem('seshatlas.charts.western.picture', 'counts');
    show(payload, { print: true });
    expect(root().querySelector('[data-key^="western.counts."]')).toBeNull();
    expect(root().querySelector('svg [data-key^="western.body."]')).not.toBeNull();
  });
});

describe('light, dark and Chinese', () => {
  it('has no axe violation with the grid, in the light and the dark theme', async () => {
    show();
    await choose(GRID);
    expect(await axeViolations()).toEqual([]);
    document.documentElement.dataset.theme = 'dark';
    try {
      expect(await axeViolations()).toEqual([]);
    } finally {
      delete document.documentElement.dataset.theme;
    }
  });

  it.each([
    ['zh-CN', '图', '元素与模式', ['元素', '本位', '固定', '变动'], ['火', '土', '风', '水']],
    ['zh-TW', '圖', '元素與模式', ['元素', '本位', '固定', '變動'], ['火', '土', '風', '水']],
  ] as const)(
    'is written in %s with the words of core, and has no axe violation',
    async (locale, _pic, title, head, elements) => {
      await setUiLocale(locale);
      show();
      const choice = within(root())
        .getAllByRole('radio')
        .find(
          (r) =>
            r.closest('label')?.textContent?.includes(title) &&
            r.getAttribute('value') === 'counts',
        ) as HTMLElement;
      await userEvent.setup().click(choice);
      expect(markKeys()).toEqual(CELLS);
      const table = root().querySelector('table[data-table="counts"]') as HTMLElement;
      expect(table.querySelector('caption')?.textContent).toContain(title);
      expect(Array.from(table.querySelectorAll('thead th')).map((h) => h.textContent)).toEqual(
        head,
      );
      expect(Array.from(table.querySelectorAll('tbody th')).map((h) => h.textContent)).toEqual(
        elements,
      );
      expect(root().querySelector('figure')?.textContent).not.toContain(
        locale === 'zh-CN' ? '会' : '會',
      );
      expect(await axeViolations()).toEqual([]);
    },
  );
});

// ---- the tab as the person meets it: Beginner mode, "Save as a picture" and the print link ----

const from = {
  guide: 'western-astrology-glossary',
  version: '1.2.0',
  name: 'Western astrology glossary',
  builtin: true,
  locale: 'en',
};
const TERMS = scopeView('western-astrology', {
  'element:fire': term('Fire', 'One of the four elements: a set of three signs.', { from }),
  'element:earth': term('Earth', 'One of the four elements: a set of three signs.', { from }),
  'modality:cardinal': term('Cardinal', 'One of the three modalities: a set of four signs.', {
    from,
  }),
  'sign:aries': term('Aries', 'The first sign of the zodiac, from 0 to 30 degrees.', { from }),
});
const LIST = guideList([
  guide({
    id: 'western-astrology-glossary',
    ref: 'western-astrology-glossary@1.2.0',
    name: 'Western astrology glossary',
    scope: 'western-astrology',
    namespaces: ['sign', 'element', 'modality', 'western-astrology'],
  }),
]);
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>t</title><rect width="10" height="10" fill="#ffffff"/></svg>';
const EXPORT = 'POST /api/entities/:id/charts/export' as const;

async function mountTab(over: { beginner?: boolean } = {}) {
  settingsStore.reset();
  guides.reset();
  session.set(loggedIn);
  const states: ChartState[] = [
    {
      provider_id: 'western-astrology',
      status: 'ok',
      code: null,
      reason: null,
      message: null,
      approximate_time: false,
    },
  ];
  const entity = entityView({ name: 'Ada Nobody' });
  const api = installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: 'en', beginner_mode: over.beginner ?? false }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts: [westernEntryOf(payload)],
    }),
    'GET /api/methods': () => ({ items: [] }),
    [EXPORT]: () =>
      new Response(SVG, {
        status: 200,
        headers: {
          'content-type': 'image/svg+xml; charset=utf-8',
          'content-disposition': 'attachment; filename="seshatlas-picture-2026-11-05-a1b2c3.svg"',
        },
      }),
    ...(over.beginner
      ? { 'GET /api/guides': () => LIST, 'GET /api/guides/scopes/:scope': () => TERMS }
      : {}),
  });
  await settingsStore.load(true);
  URL.createObjectURL = vi.fn(() => 'blob:test/1');
  URL.revokeObjectURL = vi.fn();
  render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
  await screen.findByRole('table', { name: 'Natal planets' });
  return {
    api,
    exports: () =>
      api
        .callsTo(EXPORT)
        .map((c) => c.input as { body: { chart: string; options: Record<string, unknown> } }),
  };
}

describe('Beginner mode', () => {
  it('shows the legend of the names the grid carries (elements, modalities, signs) with the words of the guide, and nothing while the mode is off', async () => {
    await mountTab();
    await choose(GRID);
    expect(document.querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    cleanup();
    resetPopovers();
    const user = userEvent.setup();
    await mountTab({ beginner: true });
    await choose(GRID);
    await user.click(await screen.findByRole('button', { name: 'What do these symbols mean?' }));
    const legend = document.querySelector('[data-chart-legend]') as HTMLElement;
    for (const group of ['Elements', 'Modalities', 'Signs'])
      expect(within(legend).getByRole('group', { name: group }), group).toBeInTheDocument();
    for (const short of [
      'One of the four elements: a set of three signs.',
      'One of the three modalities: a set of four signs.',
      'The first sign of the zodiac, from 0 to 30 degrees.',
    ])
      expect(legend, short).toHaveTextContent(short);
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
  });
});

describe('what the page publishes for "Save as a picture" and the print view', () => {
  it('opens the dialog on the grid with the detail the page shows while it is the picture, and on the wheel when it is not', async () => {
    const { exports } = await mountTab();
    const user = userEvent.setup();
    await choose(GRID);
    await choose('Every detail');
    await user.click(await screen.findByRole('button', { name: 'Save as a picture' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save this chart as a picture' });
    expect(
      within(dialog).getByRole('radio', { name: 'Western, elements and modalities' }),
    ).toBeChecked();
    await waitFor(() => expect(exports().length).toBeGreaterThan(0));
    expect(exports()[0]?.body).toMatchObject({
      chart: 'western-counts',
      options: { density: 'full' },
    });
    expect(Object.keys(exports()[0]?.body.options ?? {})).toEqual(['density']);
    expect(within(root()).getByRole('link', { name: 'Print view' }).getAttribute('href')).toContain(
      'layout=counts',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await choose('Wheel');
    expect(
      within(root()).getByRole('link', { name: 'Print view' }).getAttribute('href'),
    ).not.toContain('layout=');
    await user.click(await screen.findByRole('button', { name: 'Save as a picture' }));
    const again = await screen.findByRole('dialog', { name: 'Save this chart as a picture' });
    expect(within(again).getByRole('radio', { name: 'Western wheel' })).toBeChecked();
  });
});
