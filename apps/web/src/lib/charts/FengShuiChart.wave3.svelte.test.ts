// The third picture of the Feng Shui tab (MM.D, wave 3): the ring of the 24 mountains with the facing and the sitting mountain marked, next to
// the compass and the plate. It shares their Detail and "Which end is at the top" choices, its 24 mountains are the marks (one tab stop, arrows
// along the ring, Home and End, Enter pins, Esc clears), its tables (the facing, the 24 mountains) stand under it and are what the skip link
// leads to, a chart with no facing or stored before the 24 names is one calm sentence (the other two figures are unaffected), nothing tells
// one mountain from another by hue and nothing says what a mountain means (P2). Payloads are computed (`facing-fixtures.ts`).
// `FengShuiChart.pictures.svelte.test.ts` keeps the compass and the plate, `FengShuiChart.svelte.test.ts` the tables.
import { type ChartState, type FengShuiPayload, p2Findings } from '@seshatlas/core';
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
import EntityCharts from './EntityCharts.svelte';
import FengShuiChart from './FengShuiChart.svelte';
import {
  facingMissingPayload,
  facingNotComputedPayload,
  facingPayload,
  facingPropertyPayload,
  MOUNTAINS,
} from './facing-fixtures.js';
import { PRINT_VIEW } from './print-view.js';
import { ASOF, fengShuiEntry, fengShuiPayloadFixture, ok } from './test-fixtures.js';

polyfillDialog();
installPopover();

const from = {
  guide: 'feng-shui-glossary',
  version: '1.1.0',
  name: 'Feng Shui glossary',
  builtin: true,
  locale: 'en',
};
const TERMS = scopeView('feng-shui', {
  'fengshui:mountain': term('Mountain', 'One of the 24 equal spans of 15 degrees of the compass.', {
    from,
  }),
  'fengshui:facing': term('Facing', 'The mountain the bearing of the property falls in.', { from }),
  'fengshui:sitting': term('Sitting', 'The mountain opposite the facing one.', { from }),
  'fengshui:direction': term('Compass point', 'A direction named by letters.', { from }),
});
const LIST = guideList([
  guide({
    id: 'feng-shui-glossary',
    ref: 'feng-shui-glossary@1.1.0',
    name: 'Feng Shui glossary',
    scope: 'feng-shui',
    namespaces: ['fengshui'],
  }),
]);
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>t</title><rect width="10" height="10" fill="#ffffff"/></svg>';
const EXPORT = 'POST /api/entities/:id/charts/export' as const;

async function mount(
  payload: FengShuiPayload = facingPayload(),
  over: { locale?: 'en' | 'zh-CN' | 'zh-TW'; beginner?: boolean } = {},
) {
  settingsStore.reset();
  guides.reset();
  session.set(loggedIn);
  const states: ChartState[] = [ok('feng-shui')];
  const entity = entityView({ name: 'Ada Nobody' });
  const api = installFakeApi({
    'GET /api/settings': () =>
      settings({ ui_locale: over.locale ?? 'en', beginner_mode: over.beginner ?? false }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts: [fengShuiEntry(payload)],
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
  const view = render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
  await screen.findByRole('region', { name: over.locale === 'zh-CN' ? '飞星' : 'Flying Stars' });
  return {
    api,
    view,
    exports: () =>
      api
        .callsTo(EXPORT)
        .map((c) => c.input as { body: { chart: string; options: Record<string, unknown> } }),
  };
}

const panel = () => screen.getByRole('tabpanel');
const scenes = () => Array.from(panel().querySelectorAll('svg.scene'));
const ringScene = () => scenes().find((s) => s.querySelector('[data-mark^="fengshui.facing"]'));
const ring = () => Array.from(ringScene()?.querySelectorAll<SVGElement>('[data-mark]') ?? []);
const keys = () => ring().map((m) => m.getAttribute('data-mark') as string);
const KEYS = Array.from({ length: 24 }, (_, i) => `fengshui.facing.mountain.${i + 1}`);
const mark = (n: number) => ring()[n - 1] as SVGElement;
const label = (m: Element | undefined) => m?.getAttribute('aria-label') as string;
const own = (t: Element) =>
  Array.from(t.childNodes)
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent)
    .join('');
const drawn = (scene: Element | undefined) =>
  Array.from(scene?.querySelectorAll('text') ?? [])
    .map(own)
    .join(' ');
const choose = async (name: string) =>
  userEvent.setup().click(within(panel()).getByRole('radio', { name }));
const at = (key: string) => {
  const el = panel().querySelector(`[data-key="${key}"]`);
  return { x: Number(el?.getAttribute('x')), y: Number(el?.getAttribute('y')) };
};
const twin = (id: 'facing' | 'mountains') =>
  panel().querySelector(`table[data-table="${id}"]`) as HTMLElement;
const rowsOf = (table: HTMLElement) =>
  Array.from(table.querySelectorAll('tbody tr')).map((tr) =>
    Array.from(tr.children).map((c) => c.textContent?.trim() ?? ''),
  );
const NOT_STORED =
  'Not drawn: this chart was stored without the names of the mountains; compute it again';
const MISSING = 'Not drawn: no facing is recorded for this property';

beforeEach(() => localStorage.clear());
afterEach(async () => {
  cleanup();
  resetPopovers();
  vi.restoreAllMocks();
  await setUiLocale('en');
});

describe('the ring as the third picture', () => {
  it('stands after the compass and the plate, with its two tables under it, and the tab keeps its tables', async () => {
    await mount();
    expect(scenes()).toHaveLength(0);
    await choose('Picture and table');
    expect(scenes()).toHaveLength(3);
    expect(scenes()[0]?.querySelector('[data-mark^="fengshui.mansions"]')).not.toBeNull();
    expect(scenes()[1]?.querySelector('[data-mark^="fengshui.plate"]')).not.toBeNull();
    expect(scenes()[2]).toBe(ringScene());
    expect(keys()).toEqual(KEYS);
    expect(
      within(panel()).getByText(
        /^Feng Shui facing: a ring of the twenty-four mountains from North/,
        {
          selector: 'figcaption',
        },
      ),
    ).toBeInTheDocument();
    // The tab's own tables are as they were.
    expect(within(panel()).getByRole('table', { name: 'Eight mansions' })).toBeInTheDocument();
    expect(within(panel()).getByRole('table', { name: 'The nine palaces' })).toBeInTheDocument();
    // Back to the table only: the ring goes with the others.
    await choose('Table');
    expect(scenes()).toHaveLength(0);
  });

  it('leads the third skip link to the two tables of the ring, which are under the picture', async () => {
    await mount();
    await choose('Picture and table');
    const skips = within(panel()).getAllByRole('link', { name: 'Skip to the table' });
    expect(skips).toHaveLength(3);
    const target = document.getElementById(skips[2]?.getAttribute('href')?.slice(1) ?? '');
    expect(target?.contains(twin('facing'))).toBe(true);
    expect(target?.contains(twin('mountains'))).toBe(true);
    expect(
      (ringScene() as Element).compareDocumentPosition(twin('facing')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(within(target as HTMLElement).getByRole('table', { name: 'Facing' })).toBe(
      twin('facing'),
    );
    expect(within(target as HTMLElement).getByRole('table', { name: 'Mountains from North' })).toBe(
      twin('mountains'),
    );
  });

  it('has a table of the facing that equals the tab’s own Flying Stars rows, and a table of the 24 mountains with the spans, one number to a cell', async () => {
    await mount();
    await choose('Picture and table');
    const [bearing, facingMountain, facingPalace, sittingMountain, sittingPalace] =
      rowsOf(twin('facing'))[0] ?? [];
    expect(
      Array.from(twin('facing').querySelectorAll('thead th')).map((h) => h.textContent),
    ).toEqual([
      'Bearing',
      'Facing mountain',
      'Facing palace',
      'Sitting mountain',
      'Sitting palace',
    ]);
    // The tab's own key-value table of the flying stars (written by the tab, not by core).
    const kv = (name: string) =>
      Array.from(panel().querySelectorAll('table[data-table="flying"] tr'))
        .find((tr) => tr.querySelector('th')?.textContent === name)
        ?.querySelector('td')?.textContent;
    expect(bearing).toBe(kv('Facing (degrees)'));
    expect(facingMountain).toBe(kv('Facing mountain'));
    expect(facingPalace).toBe(kv('Facing palace'));
    expect(sittingMountain).toBe(kv('Sitting mountain'));
    expect(sittingPalace).toBe(kv('Sitting palace'));
    const rows = rowsOf(twin('mountains'));
    expect(rows).toHaveLength(24);
    // Counted here: the mountain at position n spans (n - 1) x 15 - 7.5 up to n x 15 - 7.5, and the facing 165 falls in the 12th, 丙.
    const text = (d: number) => String(((d % 360) + 360) % 360).replace(/^(\d+)$/, '$1.0');
    rows.forEach((r, i) => {
      const [id, en, zh] = MOUNTAINS[i] as (typeof MOUNTAINS)[number];
      expect(r).toEqual([
        String(i + 1),
        `${en} (${zh})`,
        text(i * 15 - 7.5),
        text((i + 1) * 15 - 7.5),
        i === 11 ? 'Facing' : i === 23 ? 'Sitting' : '',
      ]);
      expect(id).toBeTruthy();
      for (const c of r) expect(c).not.toMatch(/\d[\s,;:-]+\d/);
    });
    expect(bearing).toBe('165.0');
    expect(facingMountain).toBe('Bing (丙)');
  });
});

describe('the marks and the keyboard', () => {
  it('are the 24 mountains in the order of the circle, each named as its row of the table, with one tab stop', async () => {
    await mount();
    await choose('Picture and table');
    expect(keys()).toEqual(KEYS);
    expect(ring().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(ring()[0]).toHaveAttribute('tabindex', '0');
    rowsOf(twin('mountains')).forEach((r, i) => {
      expect(label(ring()[i])).toBe(`Mountain ${r[0]}: ${r[1]}${r[4] ? `, ${r[4]}` : ''}`);
    });
  });

  it('walk the ring clockwise (Right and Down to the next, Left and Up to the one before), stay at the ends, and Home and End are the ends', async () => {
    const user = userEvent.setup();
    await mount();
    await choose('Picture and table');
    mark(1).focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(mark(2));
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(mark(3));
    await user.keyboard('{ArrowLeft}{ArrowUp}');
    expect(document.activeElement).toBe(mark(1));
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(mark(1)); // no wrap
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(mark(24));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(mark(24));
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(mark(1));
    // The same order with North at the top.
    await choose('North at the top');
    mark(1).focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(mark(2));
  });

  it('pin on Enter, say so in the live line, and clear on Esc', async () => {
    const user = userEvent.setup();
    await mount();
    await choose('Picture and table');
    mark(12).focus();
    expect(ring().filter((m) => m.getAttribute('aria-pressed') === 'true')).toHaveLength(0);
    await user.keyboard('{Enter}');
    expect(mark(12)).toHaveAttribute('aria-pressed', 'true');
    expect(within(panel()).getByText('Pinned: Mountain 12: Bing (丙), Facing')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(mark(12)).toHaveAttribute('aria-pressed', 'false');
  });

  it('mark the facing and the sitting mountain with their words, and no other mountain', async () => {
    await mount();
    await choose('Picture and table');
    expect(
      ring()
        .filter((m) => /, (Facing|Sitting)$/.test(label(m)))
        .map((m) => label(m)),
    ).toEqual(['Mountain 12: Bing (丙), Facing', 'Mountain 24: Ren (壬), Sitting']);
  });
});

describe('the shared choices', () => {
  it('follow the Detail of the compass and the plate: short names from Numbers and short names, the palaces of the two marks from Every detail', async () => {
    await mount();
    await choose('Picture and table');
    expect(drawn(ringScene())).toContain('Zi (子)');
    await choose('Numbers and short names');
    const glyphs = drawn(ringScene());
    expect(glyphs).not.toContain('Zi (子)');
    expect(glyphs).toContain('Zi');
    const full = (async () => {
      await choose('Every detail');
      return drawn(ringScene());
    })();
    expect((await full).length).toBeGreaterThan(glyphs.length);
  });

  it('turn the ring with Which end is at the top, as the others turn: only places move, the marks, their order and their words stay', async () => {
    await mount();
    await choose('Picture and table');
    const before = ring().map(label);
    expect(at('fengshui.facing.rim.N.name').y).toBeGreaterThan(at('fengshui.facing.rim.S.name').y);
    await choose('North at the top');
    expect(at('fengshui.facing.rim.N.name').y).toBeLessThan(at('fengshui.facing.rim.S.name').y);
    expect(keys()).toEqual(KEYS);
    expect(ring().map(label)).toEqual(before);
    expect(ringScene()?.closest('figure')?.textContent).toContain('North at the top');
    expect(localStorage.getItem('seshatlas.charts.fengshui.orientation')).toBe('north_up');
  });
});

describe('a chart without the ring', () => {
  it('says in one sentence that no facing is recorded, draws no ring, and leaves the plate and the compass alone', async () => {
    await mount(facingMissingPayload());
    await choose('Picture and table');
    expect(ringScene()).toBeUndefined();
    expect(within(panel()).getByText(MISSING)).toBeInTheDocument();
    expect(scenes().length).toBeGreaterThanOrEqual(1);
    expect(scenes()[0]?.querySelector('[data-mark^="fengshui.mansions"]')).not.toBeNull();
    expect(twin('facing')).toBeNull();
  });

  it('says in one sentence that the chart was stored without the 24 names (the older fixture holds six), and draws no half ring', async () => {
    await mount(fengShuiPayloadFixture());
    await choose('Picture and table');
    expect(ringScene()).toBeUndefined();
    expect(scenes()).toHaveLength(2);
    expect(within(panel()).getByText(NOT_STORED)).toBeInTheDocument();
    expect(panel().querySelector('[data-key^="fengshui.facing."]')).toBeNull();
  });

  it('says "Not computed" for any other reason a facing could not be worked out', async () => {
    await mount(facingNotComputedPayload());
    await choose('Picture and table');
    expect(ringScene()).toBeUndefined();
    expect(within(panel()).getAllByText('Not computed').length).toBeGreaterThan(0);
  });

  it('says that no picture can be drawn, and names the facing as not drawn, for a property with no facing and nothing else to draw', async () => {
    const p = facingPropertyPayload();
    p.flying_stars = { status: 'unavailable', reason: 'facing_missing' };
    await mount(p);
    await choose('Picture and table');
    expect(scenes()).toHaveLength(0);
    expect(
      within(panel()).getByText(
        'No picture can be drawn from this chart. The tables say what is missing.',
      ),
    ).toBeInTheDocument();
    expect(within(panel()).getByText(MISSING)).toBeInTheDocument();
  });

  it('draws the ring for a property with a facing and no person (no compass): the plate and the ring', async () => {
    await mount(facingPropertyPayload());
    await choose('Picture and table');
    expect(scenes()).toHaveLength(2);
    expect(keys()).toEqual(KEYS);
  });
});

describe('nothing splits the mountains, and nothing says what a mountain means', () => {
  it('draws the 24 spans alike (one stroke, one fill) in the neutral tones only, and no mark carries a gloss or a grade', async () => {
    await mount();
    await choose('Picture and table');
    await choose('Every detail');
    const frame = (key: string) => {
      const el = panel().querySelector(`[data-key="${key}.frame"]`);
      return ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity'].map((a) =>
        el?.getAttribute(a),
      );
    };
    expect(new Set(KEYS.map(frame).map((f) => f.join('|'))).size).toBe(1);
    const neutral = new Set(
      ['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face'].map(
        (tone) => `var(${TONE_VAR[tone as keyof typeof TONE_VAR]})`,
      ),
    );
    const used = new Set<string>();
    for (const el of Array.from(ringScene()?.querySelectorAll('[fill], [stroke]') ?? []))
      for (const attr of ['fill', 'stroke']) {
        const v = el.getAttribute(attr);
        if (v && v !== 'none') used.add(v);
      }
    expect(used.size).toBeGreaterThan(2);
    for (const v of used) expect(neutral, v).toContain(v);
    for (const t of Array.from(ringScene()?.querySelectorAll('text') ?? []))
      expect(p2Findings(own(t), 'en'), own(t)).toEqual([]);
    for (const m of ring()) expect(p2Findings(label(m), 'en'), label(m)).toEqual([]);
    expect(drawn(ringScene())).not.toMatch(
      /\b(good|bad|lucky|unlucky|auspicious|harm\w*|danger\w*|prosper\w*|wealth|health|avoid|remed\w+|means?|meaning)\b/i,
    );
  });
});

describe('Beginner mode', () => {
  it('shows the (i) of a pinned mountain and the legend of the ring (mountain, facing, sitting, compass point), and none while the mode is off', async () => {
    await mount();
    await choose('Picture and table');
    expect(document.querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    cleanup();
    resetPopovers();
    const user = userEvent.setup();
    await mount(facingPayload(), { beginner: true });
    await choose('Picture and table');
    const buttons = await screen.findAllByRole('button', { name: 'What do these symbols mean?' });
    // The legend of the ring is the third one (the compass and the plate have theirs).
    const legend = (): HTMLElement => {
      const all = Array.from(panel().querySelectorAll<HTMLElement>('[data-chart-legend]'));
      return all[all.length - 1] as HTMLElement;
    };
    await user.click(buttons[buttons.length - 1] as HTMLElement);
    for (const short of [
      'One of the 24 equal spans of 15 degrees of the compass.',
      'The mountain the bearing of the property falls in.',
      'The mountain opposite the facing one.',
      'A direction named by letters.',
    ])
      expect(legend(), short).toHaveTextContent(short);
    await user.click(mark(5));
    const about = await screen.findByRole('button', { name: /^About Mountain/ });
    await user.click(about);
    expect(document.getElementById(about.getAttribute('aria-controls') ?? '')).toHaveTextContent(
      'One of the 24 equal spans',
    );
    expect(ring().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
  });
});

describe('the print view', () => {
  it('draws all three figures above the tables, with no control, no (i) and no legend', () => {
    render(FengShuiChart, {
      props: { payload: facingPayload(), print: true },
      context: new Map([[PRINT_VIEW, true]]),
    });
    const all = Array.from(document.querySelectorAll('svg.scene'));
    expect(all).toHaveLength(3);
    expect(
      Array.from(all[2]?.querySelectorAll('[data-mark]') ?? []).map((m) =>
        m.getAttribute('data-mark'),
      ),
    ).toEqual(KEYS);
    expect(document.querySelector('[data-chart-legend], [data-hint]')).toBeNull();
    expect(within(document.body).queryByRole('group', { name: 'Detail' })).toBeNull();
    expect(
      within(document.body).queryByRole('group', { name: 'Which end is at the top' }),
    ).toBeNull();
    expect(document.querySelector('table[data-table="mountains"]')).not.toBeNull();
  });

  it('turns the ring as the address says, and says the typed state of a chart without it', () => {
    render(FengShuiChart, {
      props: { payload: facingMissingPayload(), print: true, orientation: 'north_up' },
      context: new Map([[PRINT_VIEW, true]]),
    });
    expect(document.querySelector('[data-mark^="fengshui.facing"]')).toBeNull();
    expect(screen.getByText(MISSING)).toBeInTheDocument();
  });
});

describe('Save as a picture', () => {
  it('offers the ring as a third figure, not greyed out (a typed state is a file too), and sends the detail and the end at the top', async () => {
    const { exports } = await mount(facingMissingPayload());
    const user = userEvent.setup();
    await choose('Picture and table');
    await choose('North at the top');
    await choose('Every detail');
    await user.click(await screen.findByRole('button', { name: 'Save as a picture' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save this chart as a picture' });
    const radio = within(dialog).getByRole('radio', {
      name: 'Feng Shui, twenty-four mountains and the facing',
    });
    expect(radio).toBeEnabled();
    await user.click(radio);
    await waitFor(() => expect(exports().at(-1)?.body.chart).toBe('fengshui-facing'));
    expect(exports().at(-1)?.body.options).toEqual({ density: 'full', orientation: 'north_up' });
  });
});

describe('light, dark and Chinese', () => {
  it('has no axe violation with the three pictures, in the light and the dark theme', async () => {
    await mount();
    await choose('Picture and table');
    expect(await axeViolations()).toEqual([]);
    document.documentElement.dataset.theme = 'dark';
    try {
      expect(await axeViolations()).toEqual([]);
    } finally {
      delete document.documentElement.dataset.theme;
    }
  });

  it('is written in zh-CN with the words of core and no 会, and has no axe violation', async () => {
    await setUiLocale('zh-CN');
    await mount(facingPayload(), { locale: 'zh-CN' });
    await userEvent.setup().click(within(panel()).getByRole('radio', { name: '图加表格' }));
    expect(
      within(panel()).getByText(/^风水二十四山：自北起向东排列/, { selector: 'figcaption' }),
    ).toBeInTheDocument();
    expect(label(ring()[0])).toBe('第 1 山：子');
    expect(twin('facing').querySelector('caption')?.textContent).toBe('向');
    expect(ringScene()?.closest('figure')?.textContent).not.toContain('会');
    expect(panel().querySelector('.fs')?.textContent).not.toContain('会');
    expect(await axeViolations()).toEqual([]);
  });
});
