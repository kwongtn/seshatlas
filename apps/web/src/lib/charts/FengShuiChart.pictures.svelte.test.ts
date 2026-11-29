// The pictures in the Feng Shui tab (MM.D, wave 1): the compass of the Eight Mansions and the Flying Stars plate. The tab stays a table
// until the person chooses "Picture and table" (remembered per viewer); South is at the top unless North is chosen (remembered); the
// plate switch (flying stars, annual, monthly) is offered only for a chart that holds the annual part, and the typed note says why not
// otherwise; the cells are the marks (one tab stop, arrows by where the cells sit, Home and End, Enter pins, Esc clears); the picture says
// what the tables say (a cell for a row); no tone, stroke or weight splits four mansions from four, nothing says what a direction or a star
// means, Beginner mode adds the (i), and the pictures are accessible in light, dark and zh-CN. Payloads are the probe charts of
// `test-fixtures.ts` (computed, not published values). `FengShuiChart.svelte.test.ts` keeps the tables.
import { type ChartState, type FengShuiPayload, p2Findings } from '@seshatlas/core';
import { TONE_VAR } from '@seshatlas/core/chartviz';
import { cleanup, render, screen, within } from '@testing-library/svelte';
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
import EntityCharts from './EntityCharts.svelte';
import {
  ASOF,
  fengShuiEntry,
  fengShuiPayloadFixture,
  fengShuiPropertyPayloadFixture,
  ok,
} from './test-fixtures.js';

polyfillDialog();
installPopover();

const from = {
  guide: 'feng-shui-glossary',
  version: '1.0.0',
  name: 'Feng Shui glossary',
  builtin: true,
  locale: 'en',
};
const TERMS = scopeView('feng-shui', {
  'fengshui:eight-mansions': term(
    'The eight mansions',
    'The eight names the Eight Mansions method gives to the eight compass points.',
    { from },
  ),
  'fengshui:palace': term('Palace', 'One of the nine cells of the Lo Shu square.', { from }),
});
const LIST = guideList([
  guide({
    id: 'feng-shui-glossary',
    ref: 'feng-shui-glossary@1.0.0',
    name: 'Feng Shui glossary',
    scope: 'feng-shui',
    namespaces: ['fengshui'],
  }),
]);

async function mount(
  payload: FengShuiPayload = fengShuiPayloadFixture(),
  over: { locale?: 'en' | 'zh-CN' | 'zh-TW'; beginner?: boolean } = {},
) {
  settingsStore.reset();
  guides.reset();
  const entry = fengShuiEntry(payload);
  const states: ChartState[] = [ok('feng-shui')];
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
  await screen.findByRole('region', { name: over.locale === 'zh-CN' ? '飞星' : 'Flying Stars' });
  return { api, view };
}

const panel = () => screen.getByRole('tabpanel');
const scenes = () => Array.from(panel().querySelectorAll('svg.scene'));
const marksIn = (scene: Element | undefined) =>
  Array.from(scene?.querySelectorAll<SVGElement>('[data-mark]') ?? []);
const sceneOf = (word: string) =>
  scenes().find((s) => s.querySelector(`[data-mark^="fengshui.${word}"]`));
const compass = () => marksIn(sceneOf('mansions'));
const plate = () => marksIn(sceneOf('plate'));
const markOf = (list: () => SVGElement[], key: string) =>
  list().find((m) => m.getAttribute('data-mark') === key) as SVGElement;
const label = (m: Element | undefined) => m?.getAttribute('aria-label') as string;
const choose = async (name: string) =>
  userEvent.setup().click(within(panel()).getByRole('radio', { name }));
const drawn = (scene: Element | undefined) =>
  Array.from(scene?.querySelectorAll('text') ?? [])
    .map((t) => t.textContent)
    .join(' ');
const at = (key: string) => {
  const el = panel().querySelector(`[data-key="${key}"]`);
  return { x: Number(el?.getAttribute('x')), y: Number(el?.getAttribute('y')) };
};
/** The text of every cell of a table's body, a row at a time (the row head first). */
const rowsOf = (name: string) =>
  Array.from(within(panel()).getByRole('table', { name }).querySelectorAll('tbody tr')).map((tr) =>
    Array.from(tr.children).map((c) => c.textContent?.trim() ?? ''),
  );
const SECTORS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map(
  (d) => `fengshui.mansions.sector.${d}`,
);
const CELLS = ['se', 's', 'sw', 'e', 'c', 'w', 'ne', 'n', 'nw'].map(
  (p) => `fengshui.plate.cell.${p}`,
);

beforeEach(() => localStorage.clear());
afterEach(async () => {
  cleanup();
  resetPopovers();
  await setUiLocale('en');
});

describe('the view switch', () => {
  it('opens as the table it always was, shows the compass and the plate above the tables when chosen, and remembers the choice', async () => {
    const first = await mount();
    expect(scenes()).toHaveLength(0);
    expect(within(panel()).getByRole('radio', { name: 'Table' })).toBeChecked();
    await choose('Picture and table');
    expect(scenes()).toHaveLength(2);
    expect(compass().map((m) => m.getAttribute('data-mark'))).toEqual(SECTORS);
    expect(plate().map((m) => m.getAttribute('data-mark'))).toEqual(CELLS);
    // The tables are still there beneath them: the pictures are a second view of the same numbers.
    expect(within(panel()).getByRole('table', { name: 'Eight mansions' })).toBeInTheDocument();
    expect(within(panel()).getByRole('table', { name: 'The nine palaces' })).toBeInTheDocument();
    first.view.unmount();
    await mount();
    expect(within(panel()).getByRole('radio', { name: 'Picture and table' })).toBeChecked();
    expect(scenes()).toHaveLength(2);
    await choose('Table');
    expect(scenes()).toHaveLength(0);
  });

  it('names each picture with the words of the file, and leads each skip link to its table', async () => {
    await mount();
    await choose('Picture and table');
    expect(
      within(panel()).getByText(
        'Feng Shui Eight Mansions: eight compass sectors, each with the name of one mansion, and the Kua number, the trigram and the group in the centre.',
        { selector: 'figcaption' },
      ),
    ).toBeInTheDocument();
    expect(
      within(panel()).getByText(
        'Feng Shui Flying Stars plate: the nine palaces of the Lo Shu square, each with the base star in the centre, the mountain star at the upper left and the water star at the upper right.',
        { selector: 'figcaption' },
      ),
    ).toBeInTheDocument();
    const skips = within(panel()).getAllByRole('link', { name: 'Skip to the table' });
    expect(skips).toHaveLength(2);
    const targets = skips.map((a) =>
      document.getElementById(a.getAttribute('href')?.slice(1) ?? ''),
    );
    expect(targets[0]?.textContent).toBe('Kua');
    expect(targets[1]?.textContent).toBe('Flying Stars');
  });

  it('writes the notes of each picture under it: which end is at the top, the year read, the period and the flights', async () => {
    await mount();
    await choose('Picture and table');
    const figures = Array.from(panel().querySelectorAll('figure'));
    const [mansions, stars] = figures.map((f) => f.textContent as string);
    expect(mansions).toContain('South at the top');
    expect(mansions).toContain('Year read: 1990');
    expect(stars).toContain('South at the top');
    expect(stars).toContain('Period 9');
    expect(stars).toContain('Mountain plate: forward');
  });
});

describe('South at the top, or North', () => {
  it('draws South at the top, turns the picture when North is chosen, and remembers the choice', async () => {
    const first = await mount();
    await choose('Picture and table');
    expect(within(panel()).getByRole('radio', { name: 'South at the top' })).toBeChecked();
    // The compass letter N stands at the bottom, S at the top; the plate has its South-east cell at the top left.
    const south = { n: at('fengshui.mansions.rim.N.name'), s: at('fengshui.mansions.rim.S.name') };
    expect(south.n.y).toBeGreaterThan(south.s.y);
    const cell = (key: string) => at(`${key}.frame`);
    const seSouthUp = cell('fengshui.plate.cell.se');
    expect(seSouthUp).toEqual({ x: 50, y: 20 });
    await choose('North at the top');
    const north = { n: at('fengshui.mansions.rim.N.name'), s: at('fengshui.mansions.rim.S.name') };
    expect(north.n.y).toBeLessThan(north.s.y);
    expect(cell('fengshui.plate.cell.se')).toEqual({ x: 410, y: 380 });
    // Only places move: the same marks, the same words, the same order.
    expect(compass().map((m) => m.getAttribute('data-mark'))).toEqual(SECTORS);
    expect(plate().map((m) => m.getAttribute('data-mark'))).toEqual(CELLS);
    expect(drawn(scenes()[0])).toContain('N NE E SE S SW W NW');
    expect(panel().querySelector('figure')?.textContent).toContain('North at the top');
    first.view.unmount();
    await mount();
    expect(within(panel()).getByRole('radio', { name: 'North at the top' })).toBeChecked();
    expect(cell('fengshui.plate.cell.se')).toEqual({ x: 410, y: 380 });
  });
});

describe('the plate switch', () => {
  it('is offered with the annual part: the annual and the monthly plate have one star in each cell, and the choice is remembered', async () => {
    const first = await mount();
    await choose('Picture and table');
    const switcher = within(panel()).getByRole('group', { name: 'Plate' });
    expect(
      within(switcher)
        .getAllByRole('radio')
        .map((r) => r.nextElementSibling?.textContent),
    ).toEqual(['Flying stars', 'Annual', 'Monthly']);
    expect(within(switcher).getByRole('radio', { name: 'Flying stars' })).toBeChecked();
    await choose('Annual');
    expect(
      within(panel()).getByText(/^Feng Shui annual stars plate: /, { selector: 'figcaption' }),
    ).toBeInTheDocument();
    expect(label(plate()[0])).toBe('SE, star 9');
    await choose('Monthly');
    expect(
      within(panel()).getByText(/^Feng Shui monthly stars plate: /, { selector: 'figcaption' }),
    ).toBeInTheDocument();
    first.view.unmount();
    await mount();
    expect(within(panel()).getByRole('radio', { name: 'Monthly' })).toBeChecked();
    // The compass does not follow the plate.
    expect(compass()).toHaveLength(8);
  });

  it('is not offered for a chart that holds no annual part: the typed note says what is needed, and links to the chart settings', async () => {
    await mount(fengShuiPropertyPayloadFixture());
    await choose('Picture and table');
    expect(within(panel()).queryByRole('group', { name: 'Plate' })).toBeNull();
    // A property has no Kua number: only the plate is drawn.
    expect(scenes()).toHaveLength(1);
    expect(plate().map((m) => m.getAttribute('data-mark'))).toEqual(CELLS);
    const note = within(panel()).getByText(
      /^The annual and monthly plates need a year or a date typed in the chart settings/,
    );
    expect(within(note).getByRole('link', { name: 'Open the chart settings' })).toHaveAttribute(
      'href',
      '/settings#charts',
    );
  });

  it('says so in one line when no picture can be drawn from the chart, and the tables are as they were', async () => {
    const p = fengShuiPropertyPayloadFixture();
    p.flying_stars = { status: 'unavailable', reason: 'facing_missing' };
    await mount(p);
    await choose('Picture and table');
    expect(scenes()).toHaveLength(0);
    expect(
      within(panel()).getByText(
        'No picture can be drawn from this chart. The tables say what is missing.',
      ),
    ).toBeInTheDocument();
    expect(within(panel()).getByRole('region', { name: 'Flying Stars' })).toBeInTheDocument();
  });
});

describe('the cells as marks', () => {
  it('are the eight sectors in the payload order and the nine cells in the order of the pack, with one tab stop in each picture', async () => {
    await mount();
    await choose('Picture and table');
    for (const list of [compass(), plate()]) {
      expect(list.filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
      expect(list[0]).toHaveAttribute('tabindex', '0');
    }
  });

  it('follow the arrows by where the sectors sit (South at the top, then North), Home and End, Enter pins and Esc clears', async () => {
    const user = userEvent.setup();
    await mount();
    await choose('Picture and table');
    const c = (d: string) => markOf(compass, `fengshui.mansions.sector.${d}`);
    expect(
      marksIn(scenes()[0]).filter((m) => m.getAttribute('aria-pressed') === 'true'),
    ).toHaveLength(0);
    c('N').focus(); // at the bottom
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(c('NE'));
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(c('E'));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(c('NW'));
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(c('N'));
    await user.keyboard('{Enter}');
    expect(c('N')).toHaveAttribute('aria-pressed', 'true');
    expect(within(panel()).getByText(/^Pinned: N, Wu Gui/)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(c('N')).toHaveAttribute('aria-pressed', 'false');
    // North at the top: N is at the top, and the same arrow leads the other way.
    await choose('North at the top');
    c('N').focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(c('NE'));
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(c('E'));
  });

  it('follow the grid of the plate as it is drawn: South-east first at the top left, or at the bottom right with North at the top', async () => {
    const user = userEvent.setup();
    await mount();
    await choose('Picture and table');
    const p = (id: string) => markOf(plate, `fengshui.plate.cell.${id}`);
    p('se').focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(p('s'));
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(p('c'));
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(document.activeElement).toBe(p('e')); // a key at the edge stays
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(p('nw'));
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(p('se'));
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(p('se'));
    await choose('North at the top');
    p('se').focus();
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(p('s'));
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(p('c'));
  });
});

describe('the picture says what the tables say (a cell for a row)', () => {
  it('every sector holds the direction and the mansion name of its row, as the table writes it', async () => {
    await mount();
    await choose('Picture and table');
    const rows = rowsOf('Eight mansions');
    expect(rows).toHaveLength(8);
    expect(compass().map(label)).toEqual(rows.map(([direction, name]) => `${direction}, ${name}`));
  });

  it('every cell of the flying stars holds the palace and the three stars of its row, the annual and the monthly cell the one star of its row', async () => {
    await mount();
    await choose('Picture and table');
    const byPalace = (rows: string[][]) => new Map(rows.map((r) => [r[0], r.slice(1)]));
    const natal = byPalace(rowsOf('The nine palaces'));
    expect(natal.size).toBe(9);
    for (const m of plate()) {
      const [palace, ...rest] = label(m).split(', ');
      expect(rest).toEqual(
        ((natal.get(palace) ?? []) as string[]).map(
          (v, i) => `${['base', 'mountain', 'water'][i]} ${v}`,
        ),
      );
    }
    await choose('Annual');
    const annual = byPalace(rowsOf('Annual plate'));
    expect(plate().map(label)).toEqual(
      CELLS.map((_, i) => {
        const palace = label(plate()[i]).split(', ')[0] as string;
        return `${palace}, star ${annual.get(palace)?.[0]}`;
      }),
    );
    expect(annual.size).toBe(9);
    await choose('Monthly');
    const monthly = byPalace(rowsOf('Monthly plate'));
    for (const m of plate()) {
      const [palace, star] = label(m).split(', ');
      expect(star).toBe(`star ${monthly.get(palace)?.[0]}`);
    }
  });
});

describe('nothing splits four from four, and nothing says what a direction or a star means', () => {
  it('draws the eight sectors alike and the nine cells alike (one stroke, one fill), in the neutral tones only', async () => {
    await mount();
    await choose('Picture and table');
    await choose('Every detail');
    const frame = (key: string) => {
      const el = panel().querySelector(`[data-key="${key}.frame"]`);
      return ['fill', 'stroke', 'stroke-width', 'stroke-dasharray'].map((a) => el?.getAttribute(a));
    };
    expect(new Set(SECTORS.map(frame).map((f) => f.join('|'))).size).toBe(1);
    expect(new Set(CELLS.map(frame).map((f) => f.join('|'))).size).toBe(1);
    const neutral = new Set(
      ['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face'].map(
        (tone) => `var(${TONE_VAR[tone as keyof typeof TONE_VAR]})`,
      ),
    );
    const used = new Set<string>();
    for (const el of Array.from(panel().querySelectorAll('svg.scene [fill], svg.scene [stroke]')))
      for (const attr of ['fill', 'stroke']) {
        const v = el.getAttribute(attr);
        if (v && v !== 'none') used.add(v);
      }
    expect(used.size).toBeGreaterThan(2);
    for (const v of used) expect(neutral, v).toContain(v);
  });

  it('says only names and numbers: every drawn word passes the P2 check, and no mark carries a gloss, a grade or a remedy', async () => {
    await mount();
    await choose('Picture and table');
    await choose('Annual');
    await choose('Every detail');
    for (const scene of scenes())
      for (const t of Array.from(scene.querySelectorAll('text')))
        expect(p2Findings(t.textContent as string, 'en'), t.textContent as string).toEqual([]);
    for (const m of [...compass(), ...plate()])
      expect(p2Findings(label(m), 'en'), label(m)).toEqual([]);
    const all = scenes().map(drawn).join(' ');
    expect(all).not.toMatch(
      /\b(good|bad|lucky|unlucky|auspicious|harm\w*|danger\w*|prosper\w*|wealth|health|avoid|remed\w+|means?|meaning)\b/i,
    );
    expect(all).not.toMatch(/generating breath|heavenly doctor|five ghosts|life/i);
  });
});

describe('Beginner mode', () => {
  it('shows the (i) of a pinned sector or cell that has a term, and the symbol legend; none while the mode is off', async () => {
    const off = await mount();
    await choose('Picture and table');
    expect(document.querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    off.view.unmount();
    cleanup();
    const user = userEvent.setup();
    await mount(fengShuiPayloadFixture(), { beginner: true });
    await choose('Picture and table');
    await screen.findAllByRole('button', { name: 'What do these symbols mean?' });
    await user.click(markOf(compass, 'fengshui.mansions.sector.N'));
    const about = await screen.findByRole('button', { name: /^About The eight mansions/ });
    await user.click(about);
    expect(document.getElementById(about.getAttribute('aria-controls') ?? '')).toHaveTextContent(
      'The eight names the Eight Mansions method gives',
    );
    await user.click(markOf(plate, 'fengshui.plate.cell.se'));
    expect(await screen.findByRole('button', { name: 'About Palace' })).toBeInTheDocument();
    expect(compass().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
  });
});

describe('light, dark and Chinese', () => {
  it('has no axe violation with the pictures, in the light and the dark theme', async () => {
    await mount();
    await choose('Picture and table');
    await choose('Annual');
    expect(await axeViolations()).toEqual([]);
    document.documentElement.dataset.theme = 'dark';
    try {
      expect(await axeViolations()).toEqual([]);
    } finally {
      delete document.documentElement.dataset.theme;
    }
  });

  it('is written in zh-CN with the words of core, South and North as 南在上 and 北在上, and has no axe violation', async () => {
    await setUiLocale('zh-CN');
    await mount(fengShuiPayloadFixture(), { locale: 'zh-CN' });
    await userEvent.setup().click(within(panel()).getByRole('radio', { name: '图加表格' }));
    expect(
      within(panel()).getByText('风水八宅：八个方位各标出一个八宅名称，中央标出命卦数、卦和组。', {
        selector: 'figcaption',
      }),
    ).toBeInTheDocument();
    expect(label(compass()[0])).toBe('北，五鬼');
    expect(panel().querySelector('figure')?.textContent).toContain('南在上');
    await userEvent.setup().click(within(panel()).getByRole('radio', { name: '北在上' }));
    expect(panel().querySelector('figure')?.textContent).toContain('北在上');
    expect(panel().querySelector('.fs')?.textContent).not.toContain('会');
    expect(await axeViolations()).toEqual([]);
  });
});
