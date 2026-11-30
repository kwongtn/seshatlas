// The dasha bars and the nakshatra ring in the Vedic tab (MM.D, wave 2): they join the picture choice of the two squares (Layout:
// North Indian, South Indian, Dasha periods, Nakshatra ring, and since wave 3 Ashtakavarga points), the tab stays a table until "Picture and table" is chosen, the choices
// are remembered per viewer, the periods and the parts are the marks (one tab stop, arrows, Home and End, pin and clear), the picture says
// what the tables say, the typed states are one calm note, no hue tells one mark from another, Beginner mode adds the (i) of a mark and the
// symbol legend, and the Save and print links follow the picture. Payloads are the probe chart of the 5a status 7.4 (computed, not a
// published value), once as stored before round R-5a2 (eight nakshatra names) and once with all 27.
// `VedicChart.pictures.svelte.test.ts` keeps the squares and `VedicChart.svelte.test.ts` the tables.
import { type ChartState, p2Findings, stripPhones, type VedicPayload } from '@seshatlas/core';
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
import { vedicRingPayload } from './cycles-fixtures.js';
import EntityCharts from './EntityCharts.svelte';
import { ASOF, ok, vedicEntry, vedicPayloadFixture } from './test-fixtures.js';

polyfillDialog();
installPopover();

async function mount(
  over: { payload?: VedicPayload; locale?: 'en' | 'zh-CN' | 'zh-TW'; beginner?: boolean } = {},
) {
  settingsStore.reset();
  guides.reset();
  const entry = vedicEntry(over.payload ?? vedicRingPayload());
  const states: ChartState[] = [ok('vedic')];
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
      ? { 'GET /api/guides': () => LIST, 'GET /api/guides/scopes/:scope': () => VEDIC_TERMS }
      : {}),
  });
  await settingsStore.load(true);
  const view = render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
  await screen.findByRole('table', { name: /Grahas|行星/ });
  return { api, view };
}

const from = {
  guide: 'vedic-glossary',
  version: '1.0.0',
  name: 'Vedic astrology glossary',
  builtin: true,
  locale: 'en',
};
const VEDIC_TERMS = scopeView('vedic', {
  'vedic:dasha': term('Dasha', 'A table of lords with their years, run through in order.', {
    from,
  }),
  'vedic:period-level': term('Period level', 'How deep a period sits inside the period above it.', {
    from,
  }),
  'vedic:balance': term('Balance', 'What was left of the first period at the moment of birth.', {
    from,
  }),
  'vedic:running-chain': term('Running periods', 'The periods of each level that hold a date.', {
    from,
  }),
  'vedic:nakshatra': term('Nakshatra', 'One of the 27 equal parts of the sidereal zodiac.', {
    from,
  }),
  'vedic:pada': term('Pada', 'A quarter of a nakshatra.', { from }),
});
const LIST = guideList([
  guide({
    id: 'vedic-glossary',
    ref: 'vedic-glossary@1.0.0',
    name: 'Vedic astrology glossary',
    scope: 'vedic',
    namespaces: ['vedic'],
  }),
]);

const panel = () => screen.getByRole('tabpanel');
const svg = () => panel().querySelector('svg.scene');
const marks = () => Array.from(panel().querySelectorAll<SVGElement>('svg.scene [data-mark]'));
const keys = () => marks().map((m) => m.getAttribute('data-mark') as string);
const mark = (key: string) =>
  marks().find((m) => m.getAttribute('data-mark') === key) as SVGElement;
const drawn = () =>
  Array.from(panel().querySelectorAll('svg.scene text'))
    .map((t) => t.textContent)
    .join(' ');
const choose = async (label: string) =>
  userEvent.setup().click(within(panel()).getByRole('radio', { name: label }));
const table = (name: string) => within(panel()).getByRole('table', { name });
const rowsOf = (name: string) =>
  Array.from(table(name).querySelectorAll('tbody tr')).map((tr) =>
    Array.from(tr.children).map((c) => c.textContent?.trim() ?? ''),
  );
const DASHA = 'Dasha periods (bars)';
const RING = 'Nakshatra ring';

beforeEach(() => localStorage.clear());
afterEach(async () => {
  cleanup();
  resetPopovers();
  await setUiLocale('en');
});

describe('the picture choice', () => {
  it('offers the two squares, the dasha bars and the nakshatra ring in one group, opens on North, and remembers the choice on this device', async () => {
    const first = await mount();
    await choose('Picture and table');
    const group = within(panel()).getByRole('group', { name: 'Layout' });
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.closest('label')?.textContent?.trim()),
    ).toEqual([
      'North Indian (diamond)',
      'South Indian (square)',
      DASHA,
      RING,
      'Ashtakavarga points',
    ]);
    expect(within(group).getByRole('radio', { name: 'North Indian (diamond)' })).toBeChecked();
    await choose(DASHA);
    expect(
      within(panel()).getByText(
        'Vedic dasha periods: the lords in running order, each as wide as its years.',
        { selector: 'figcaption' },
      ),
    ).toBeInTheDocument();
    first.view.unmount();
    await mount();
    expect(within(panel()).getByRole('radio', { name: DASHA })).toBeChecked();
    expect(svg()).not.toBeNull();
    await choose(RING);
    expect(
      within(panel()).getByText(
        'Vedic nakshatra ring: the 27 parts of the sidereal zodiac, each with its number and name, and the nine grahas at their longitudes.',
        { selector: 'figcaption' },
      ),
    ).toBeInTheDocument();
  });

  it('keeps the table first: nothing is drawn and the dasha tables are as they were', async () => {
    await mount();
    expect(svg()).toBeNull();
    expect(table('Levels 1 and 2')).toBeInTheDocument();
  });

  it('leads the skip link of each drawn picture to its tables', async () => {
    await mount();
    await choose('Picture and table');
    for (const layout of [DASHA, RING]) {
      await choose(layout);
      const skip = within(panel()).getByRole('link', { name: 'Skip to the table' });
      const target = document.getElementById(skip.getAttribute('href')?.slice(1) ?? '');
      expect(target, layout).toBeTruthy();
      expect(panel().contains(target)).toBe(true);
    }
  });
});

describe('the dasha bars', () => {
  const open = async (over: Parameters<typeof mount>[0] = {}) => {
    const m = await mount(over);
    await choose('Picture and table');
    await choose(DASHA);
    return m;
  };
  /** The nine first-level rows of the tab's table of levels 1 and 2. */
  const levelOne = () => rowsOf('Levels 1 and 2').filter((r) => r[0] === '1');

  it('has the first-level periods as marks, in running order, one tab stop, named as the table names them', async () => {
    await open();
    const rows = levelOne();
    expect(rows).toHaveLength(9);
    expect(keys()).toEqual(rows.map((_, i) => `vedic.dasha.period.${i}`));
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    rows.forEach((r, i) => {
      expect(marks()[i]).toHaveAccessibleName(`Level 1, ${r[1]}`);
    });
  });

  it('says the dates of the table: the tooltip of a period has its begin and its end date', async () => {
    await open();
    const rows = levelOne();
    rows.forEach((r, i) => {
      const title = svg()?.querySelector(`[data-key="vedic.dasha.period.${i}"] title`)?.textContent;
      expect(title, r[1]).toBe(`${r[1]}, ${r[2]?.slice(0, 10)} to ${r[3]?.slice(0, 10)}`);
    });
  });

  it('follows the arrows by where the bars sit, Home and End, Enter and Space pin, Esc clears, and nothing is pinned until it is', async () => {
    const user = userEvent.setup();
    await open();
    expect(marks().filter((m) => m.getAttribute('aria-pressed') === 'true')).toHaveLength(0);
    mark('vedic.dasha.period.0').focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(mark('vedic.dasha.period.1'));
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(document.activeElement).toBe(mark('vedic.dasha.period.0'));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(mark('vedic.dasha.period.8'));
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(mark('vedic.dasha.period.0'));
    await user.keyboard('{Enter}');
    expect(mark('vedic.dasha.period.0')).toHaveAttribute('aria-pressed', 'true');
    expect(within(panel()).getByText(/^Pinned: Level 1, Venus/)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(mark('vedic.dasha.period.0')).toHaveAttribute('aria-pressed', 'false');
    await user.keyboard(' ');
    expect(mark('vedic.dasha.period.0')).toHaveAttribute('aria-pressed', 'true');
  });

  it('writes the running periods and the as-of date of the table, the balance as the payload gives it, and fewer words at the lowest detail', async () => {
    await open();
    expect(drawn()).toContain('Running periods');
    expect(drawn()).toContain('As of 2026-11-05 (UTC)');
    expect(drawn()).toContain('Balance at birth');
    expect(drawn()).toContain('8.635929 years');
    // The chain of the table: the lords of the running periods are in the picture.
    for (const r of rowsOf('Running periods').slice(0, 3)) expect(drawn(), r[1]).toContain(r[1]);
    await choose('Numbers and short names');
    expect(drawn()).not.toContain('Balance at birth');
    await choose('Every detail');
    expect(drawn()).toContain('Year length');
  });

  it('writes the notes of the scene under the picture, since its background layer is not drawn on the page', async () => {
    await open();
    await choose('Every detail');
    // (The tab's own table says the first note too, so the picture's figure is read on its own.)
    const figure = within(panel().querySelector('figure') as HTMLElement);
    expect(
      figure.getByText(
        'The first period began before the birth: its start is where the whole period began, and the balance is what was left of it at birth.',
      ),
    ).toBeInTheDocument();
    expect(figure.getByText('The bars show levels 1 to 3 of 5')).toBeInTheDocument();
  });

  it('keeps the detail choice, shared with the other pictures, remembered', async () => {
    const first = await open();
    await choose('Numbers and short names');
    first.view.unmount();
    await mount();
    expect(within(panel()).getByRole('radio', { name: 'Numbers and short names' })).toBeChecked();
  });

  it('says in one sentence that no period runs, when the as-of date is outside the periods drawn', async () => {
    const p = vedicRingPayload();
    await open({ payload: { ...p, dasha: { ...p.dasha, running: null } } });
    expect(drawn()).toContain('None: the as-of date falls outside the periods drawn');
    expect(marks()).toHaveLength(9);
  });

  it('is a calm note, never a half picture, when the payload has no periods', async () => {
    const p = vedicRingPayload();
    await open({ payload: { ...p, dasha: { ...p.dasha, periods: [], running: null } } });
    expect(svg()).toBeNull();
    expect(
      within(panel()).getByText(
        'No picture can be drawn from this chart. The tables say what is missing.',
      ),
    ).toBeInTheDocument();
    expect(await axeViolations(panel())).toEqual([]);
  });
});

describe('the nakshatra ring', () => {
  const open = async (over: Parameters<typeof mount>[0] = {}) => {
    const m = await mount(over);
    await choose('Picture and table');
    await choose(RING);
    return m;
  };
  const PARTS = Array.from({ length: 27 }, (_, i) => `vedic.nakshatra.part.${i + 1}`);

  it('has the 27 parts in the order of the circle and then the grahas as marks, one tab stop', async () => {
    await open();
    expect(keys().slice(0, 27)).toEqual(PARTS);
    expect(keys().slice(27)).toEqual(
      ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'].map(
        (g) => `vedic.nakshatra.body.${g}`,
      ),
    );
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(marks()[0]).toHaveAccessibleName('1, Ashvini');
    expect(mark('vedic.nakshatra.part.11')).toHaveAccessibleName('11, Purva Phalguni, Moon');
  });

  it('says what the table twin says, one number or one name in each cell: the number, name, pada and lord of each graha', async () => {
    await open();
    const rows = rowsOf('Nakshatra of each graha');
    expect(rows).toHaveLength(9);
    for (const r of rows) {
      const [graha, number, name, pada, lord, longitude] = r;
      const key = `vedic.nakshatra.body.${graha?.toLowerCase()}`;
      expect(mark(key), graha).toHaveAccessibleName(`${graha}: ${number}, ${name}, Pada ${pada}`);
      expect(lord).toBeTruthy();
      for (const cell of r) expect(stripPhones(cell), cell).toBe(cell);
      expect(longitude).toMatch(/^\d+\.\d{4}$/);
      // The part of the graha lists it.
      expect(mark(`vedic.nakshatra.part.${number}`).getAttribute('aria-label')).toContain(
        graha as string,
      );
    }
    const moon = rows.find((r) => r[0] === 'Moon');
    expect(moon).toEqual(['Moon', '11', 'Purva Phalguni', '3', 'Venus', '140.9094']);
    const ring = rowsOf('Nakshatra');
    expect(ring).toHaveLength(27);
    expect(ring[0]).toEqual(['1', 'Ashvini', '-']);
    expect(ring[10]).toEqual(['11', 'Purva Phalguni', 'Moon']);
  });

  it('follows the ring: Right and Down to the next mark, Left and Up to the one before, Home and End, and pins', async () => {
    const user = userEvent.setup();
    await open();
    mark('vedic.nakshatra.part.1').focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(mark('vedic.nakshatra.part.2'));
    await user.keyboard('{ArrowDown}{ArrowLeft}{ArrowUp}{ArrowUp}');
    expect(document.activeElement).toBe(mark('vedic.nakshatra.part.1'));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(mark('vedic.nakshatra.body.ketu'));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(mark('vedic.nakshatra.body.ketu'));
    await user.keyboard('{Home}{Enter}');
    expect(mark('vedic.nakshatra.part.1')).toHaveAttribute('aria-pressed', 'true');
  });

  it('says where 0 degrees is and which way the longitude goes (a note under the picture: the scene writes it in its background layer), and writes no longitude', async () => {
    await open();
    expect(
      within(panel()).getByText('Sidereal longitude: 0 degrees at the top, increasing clockwise'),
    ).toBeInTheDocument();
    expect(drawn()).not.toMatch(/\d+\.\d{4}/);
    await choose('Every detail');
    expect(
      within(panel()).getByText('Each part holds four padas of 3 degrees 20 minutes'),
    ).toBeInTheDocument();
  });

  it('is one frame with one sentence for a chart stored without the 27 names, and no ring with unnamed parts', async () => {
    await open({ payload: vedicPayloadFixture() });
    expect(
      within(panel()).getByText(
        'This chart was stored without the names of the 27 nakshatras, so the ring is not drawn.',
      ),
    ).toBeInTheDocument();
    expect(svg()).toBeNull();
    expect(marks()).toHaveLength(0);
    expect(within(panel()).queryByRole('table', { name: 'Nakshatra of each graha' })).toBeNull();
    expect(await axeViolations(panel())).toEqual([]);
  });

  it('is a calm note when the payload has no grahas at all', async () => {
    await open({ payload: { ...vedicRingPayload(), grahas: [] } });
    expect(svg()).toBeNull();
    expect(
      within(panel()).getByText(
        'No picture can be drawn from this chart. The tables say what is missing.',
      ),
    ).toBeInTheDocument();
  });
});

describe('nothing in the pictures says what a period or a part means, and no hue tells one mark from another', () => {
  it.each([DASHA, RING])('%s draws names and numbers only in the neutral tones', async (layout) => {
    await mount();
    await choose('Picture and table');
    await choose(layout);
    await choose('Every detail');
    const words = Array.from(panel().querySelectorAll('svg.scene text')).map(
      (t) => t.textContent as string,
    );
    expect(words.length).toBeGreaterThan(15);
    for (const w of words) expect(p2Findings(w, 'en'), w).toEqual([]);
    for (const m of marks())
      expect(p2Findings(m.getAttribute('aria-label') as string, 'en')).toEqual([]);
    expect(drawn()).not.toMatch(/\b(means?|meaning|good|bad|lucky|strong|weak|auspicious)\b/i);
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
  it('shows the (i) of a pinned part and the symbol legend of the ring, the legend of the dasha bars, and nothing when the mode is off', async () => {
    const off = await mount();
    await choose('Picture and table');
    await choose(RING);
    expect(document.querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    off.view.unmount();
    cleanup();
    const user = userEvent.setup();
    await mount({ beginner: true });
    await choose('Picture and table');
    await choose(RING);
    await user.click(await screen.findByRole('button', { name: 'What do these symbols mean?' }));
    const legend = within(panel()).getByRole('group', { name: 'Vedic astrology' });
    expect(legend).toHaveTextContent('Nakshatra');
    expect(legend).toHaveTextContent('One of the 27 equal parts of the sidereal zodiac.');
    await user.click(mark('vedic.nakshatra.part.11'));
    const about = await screen.findByRole('button', { name: 'About Nakshatra' });
    await user.click(about);
    expect(document.getElementById(about.getAttribute('aria-controls') ?? '')).toHaveTextContent(
      'One of the 27 equal parts',
    );
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    // The dasha bars: the legend carries the words of the system, the levels and the running list.
    await choose(DASHA);
    await user.click(await screen.findByRole('button', { name: 'What do these symbols mean?' }));
    const dasha = within(panel()).getByRole('group', { name: 'Vedic astrology' });
    for (const short of [
      'A table of lords with their years',
      'How deep a period sits inside the period above it.',
      'What was left of the first period at the moment of birth.',
      'The periods of each level that hold a date.',
    ])
      expect(dasha, short).toHaveTextContent(short);
    // The ring's own words are not in the bars: the legend is the scene's terms and nothing else.
    expect(dasha).not.toHaveTextContent('One of the 27 equal parts');
  });
});

describe('the links that follow the picture', () => {
  it('the print address names the picture on the page', async () => {
    await mount();
    const print = () => within(panel()).getByRole('link', { name: 'Print view' });
    await choose('Picture and table');
    for (const [label, word] of [
      [DASHA, 'dasha'],
      [RING, 'nakshatra'],
      ['South Indian (square)', 'south'],
    ] as const) {
      await choose(label);
      await waitFor(() => expect(print().getAttribute('href')).toContain(`layout=${word}`));
      expect(print().getAttribute('href')).toContain('kind=vedic');
    }
  });
});

describe('light, dark and Chinese', () => {
  it.each([DASHA, RING])(
    'has no axe violation with the picture (%s), in the light and the dark theme',
    async (layout) => {
      await mount();
      await choose('Picture and table');
      await choose(layout);
      expect(await axeViolations()).toEqual([]);
      document.documentElement.dataset.theme = 'dark';
      try {
        expect(await axeViolations()).toEqual([]);
      } finally {
        delete document.documentElement.dataset.theme;
      }
    },
  );

  it('is written in zh-CN with the words of core, and no 会', async () => {
    await mount({ locale: 'zh-CN' });
    await choose('图加表格');
    await choose('Dasha 周期（条形）');
    expect(
      within(panel()).getByText(
        '吠陀 Dasha 周期：各主星按运行次序排列，每段的长度与其年数相对应。',
        {
          selector: 'figcaption',
        },
      ),
    ).toBeInTheDocument();
    expect(drawn()).toContain('出生时余下');
    await choose('Nakshatra 环');
    expect(within(panel()).getByText('恒星黄道：0 度在顶部，按时钟方向增加')).toBeInTheDocument();
    expect(panel().querySelector('figure')?.textContent).not.toContain('会');
    expect(await axeViolations()).toEqual([]);
  });
});
