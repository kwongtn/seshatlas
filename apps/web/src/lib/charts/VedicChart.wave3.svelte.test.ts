// The Ashtakavarga picture in the Vedic tab (MM.D, wave 3): it joins the picture choice of the squares, the dasha bars and the nakshatra ring
// (Layout: ..., Ashtakavarga points), draws the twelve boxes of the South square with the number of points of ONE table, chosen by a select
// ("Table drawn": the seven grahas, the Ascendant, the seven added); the tab stays a table until "Picture and table" is chosen, the choices
// are remembered per viewer, the twelve boxes are the marks (one tab stop, arrows by the grid, Home, End, pin and clear), the picture says
// what the tab's own Ashtakavarga table says, a switched-off block and each typed state are one calm note, no hue tells one box from
// another, Beginner mode adds the legend of the points, and the Save dialog and the print address follow the picture. The block is hand-made
// (not computed, not a published value); `ashtakavarga-fixtures.ts`. `VedicChart.wave2.svelte.test.ts` keeps the other pictures.
import { type ChartState, p2Findings, stripPhones, type VedicPayload } from '@seshatlas/core';
import {
  TONE_VAR,
  VEDIC_ASHTAKAVARGA_TABLES,
  type VedicAshtakavargaTable,
  vedicAshtakavargaOf,
  vedicAshtakavargaRows,
  vedicAshtakavargaWords,
} from '@seshatlas/core/chartviz';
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
import { ashtakavargaPayload, ashtakavargaState } from './ashtakavarga-fixtures.js';
import EntityCharts from './EntityCharts.svelte';
import { PRINT_VIEW } from './print-view.js';
import { ASOF, ok, vedicEntry } from './test-fixtures.js';
import VedicChart from './VedicChart.svelte';

polyfillDialog();
installPopover();

const EXPORT = 'POST /api/entities/:id/charts/export' as const;
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>t</title><rect width="10" height="10" fill="#ffffff"/></svg>';

async function mount(
  over: { payload?: VedicPayload; locale?: 'en' | 'zh-CN' | 'zh-TW'; beginner?: boolean } = {},
) {
  settingsStore.reset();
  guides.reset();
  const entry = vedicEntry(over.payload ?? ashtakavargaPayload());
  const states: ChartState[] = [ok('vedic')];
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
          'GET /api/guides': () => LIST,
          'GET /api/guides/scopes/:scope': ({ params }) =>
            params.scope === 'vedic' ? VEDIC_TERMS : WESTERN_TERMS,
        }
      : {}),
  });
  await settingsStore.load(true);
  const view = render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
  await screen.findAllByRole('table', { name: /Grahas|行星/ });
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
  'vedic:bindu': term('Point (bindu)', 'One point counted in an Ashtakavarga table.', { from }),
  'vedic:sarva': term(
    'Seven added (sarva)',
    'The count of points when the seven tables are added.',
    {
      from,
    },
  ),
});
const WESTERN_TERMS = scopeView('western-astrology', {
  'planet:saturn': term('Saturn', 'The sixth of the seven planets of the sky.', {
    from: { ...from, guide: 'western-astrology-glossary', name: 'Western astrology glossary' },
  }),
  'angle:ascendant': term('Ascendant', 'The sign rising at the birth place.', {
    from: { ...from, guide: 'western-astrology-glossary', name: 'Western astrology glossary' },
  }),
});
const LIST = guideList([
  guide({
    id: 'vedic-glossary',
    ref: 'vedic-glossary@1.0.0',
    name: 'Vedic astrology glossary',
    scope: 'vedic',
    namespaces: ['vedic'],
  }),
  guide({
    id: 'western-astrology-glossary',
    ref: 'western-astrology-glossary@1.0.0',
    name: 'Western astrology glossary',
    scope: 'western-astrology',
    namespaces: ['planet', 'angle', 'western-astrology'],
  }),
]);

/** The tab's panel, or the whole page for the print view, which has no tabs. */
const panel = () => screen.queryByRole('tabpanel') ?? document.body;
const svg = () => panel().querySelector('svg.scene');
const marks = () => Array.from(panel().querySelectorAll<SVGElement>('svg.scene [data-mark]'));
const keys = () => marks().map((m) => m.getAttribute('data-mark') as string);
const mark = (key: string) =>
  marks().find((m) => m.getAttribute('data-mark') === key) as SVGElement;
const box = (n: number) => `vedic.ashtakavarga.box.${n}`;
const BOXES = Array.from({ length: 12 }, (_, i) => box(i + 1));
/** The text of a node as drawn: its own text, not the `<title>` of its tooltip. */
const own = (el: Element) =>
  Array.from(el.childNodes)
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent)
    .join('');
const drawn = () => Array.from(panel().querySelectorAll('svg.scene text')).map(own).join(' ');
const user = () => userEvent.setup();
const choose = async (label: string) =>
  user().click(within(panel()).getByRole('radio', { name: label }));
const select = () => within(panel()).getByRole('combobox', { name: 'Table drawn' });
const pick = (value: VedicAshtakavargaTable) => user().selectOptions(select(), value);
const AV = 'Ashtakavarga points';
const open = async (over: Parameters<typeof mount>[0] = {}) => {
  const m = await mount(over);
  await choose('Picture and table');
  await choose(AV);
  return m;
};
/** The tab's own table of the points: one row for each rashi, the name and then the nine numbers. */
const twin = () => {
  const t = within(panel()).getByRole('table', {
    name: 'Points in each rashi, for each graha and the Ascendant',
  });
  return Array.from(t.querySelectorAll('tbody tr')).map((tr) =>
    Array.from(tr.children).map((c) => c.textContent?.trim() ?? ''),
  );
};
const stored = (name: string) =>
  Object.entries(localStorage).find(([k]) => k.endsWith(name))?.[1] as string | undefined;
const NAMES = [
  'Sun',
  'Moon',
  'Mars',
  'Mercury',
  'Jupiter',
  'Venus',
  'Saturn',
  'Ascendant',
  'Seven added',
];

beforeEach(() => localStorage.clear());
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  resetPopovers();
  session.reset();
  await setUiLocale('en');
});

describe('the picture choice', () => {
  it('adds Ashtakavarga points as the fifth picture of the Layout group, which is only there once "Picture and table" is chosen', async () => {
    await mount();
    expect(svg()).toBeNull();
    expect(within(panel()).queryByRole('group', { name: 'Layout' })).toBeNull();
    await choose('Picture and table');
    const group = within(panel()).getByRole('group', { name: 'Layout' });
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.closest('label')?.textContent?.trim()),
    ).toEqual([
      'North Indian (diamond)',
      'South Indian (square)',
      'Dasha periods (bars)',
      'Nakshatra ring',
      AV,
    ]);
    // The select of the table belongs to this picture only.
    expect(within(panel()).queryByRole('combobox', { name: 'Table drawn' })).toBeNull();
    await choose(AV);
    expect(
      within(panel()).getByText(
        'Vedic Ashtakavarga points, Seven added: the twelve signs in fixed boxes, each with its number of points.',
        { selector: 'figcaption' },
      ),
    ).toBeInTheDocument();
    await choose('South Indian (square)');
    expect(within(panel()).queryByRole('combobox', { name: 'Table drawn' })).toBeNull();
  });

  it('shares the detail group of the dasha bars and the ring, in the same words', async () => {
    await open();
    const group = within(panel()).getByRole('group', { name: 'Detail' });
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.closest('label')?.textContent?.trim()),
    ).toEqual(['Numbers and short names', 'Names and numbers', 'Every detail']);
    expect(within(group).getByRole('radio', { name: 'Names and numbers' })).toBeChecked();
    await choose('Numbers and short names');
    expect(drawn()).not.toContain('Ashtakavarga');
    await choose('Every detail');
    expect(drawn()).toContain('Pack table: pvr-form');
    expect(drawn()).toContain('Mesha');
  });

  it('lists the nine tables in the select, draws the seven added first, and remembers the layout and the table on this device', async () => {
    const first = await open();
    expect(
      within(select())
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(NAMES);
    expect((select() as HTMLSelectElement).value).toBe('sav');
    expect(drawn()).toContain('Seven added');
    await pick('saturn');
    expect(drawn()).toContain('Saturn');
    expect(stored('vedic.table')).toBe('saturn');
    first.view.unmount();
    cleanup();
    await mount();
    expect(within(panel()).getByRole('radio', { name: AV })).toBeChecked();
    expect((select() as HTMLSelectElement).value).toBe('saturn');
    expect(svg()).not.toBeNull();
    expect(drawn()).toContain('Saturn');
  });

  it('takes the seven added for a remembered word that is not one of the nine', async () => {
    localStorage.setItem('seshatlas.charts.vedic.table', '<b>nine</b>');
    await open();
    expect((select() as HTMLSelectElement).value).toBe('sav');
  });

  it('works with the storage blocked: the default table is drawn and the choice holds for the page', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await open();
    expect((select() as HTMLSelectElement).value).toBe('sav');
    await pick('moon');
    expect((select() as HTMLSelectElement).value).toBe('moon');
    expect(drawn()).toContain('Moon');
  });

  it('keeps the table first: nothing is drawn and the tab holds its own table of points', async () => {
    await mount();
    expect(svg()).toBeNull();
    expect(twin()).toHaveLength(12);
  });

  it("leads the skip link to the heading of the tab's own Ashtakavarga table, and the figure is there only with that section", async () => {
    await open();
    const skip = within(panel()).getByRole('link', { name: 'Skip to the table' });
    const target = document.getElementById(skip.getAttribute('href')?.slice(1) ?? '');
    expect(target?.tagName).toBe('H4');
    expect(target).toHaveTextContent('Ashtakavarga');
    expect(target?.closest('[data-section="ashtakavarga"]')).not.toBeNull();
  });
});

describe('the twelve boxes', () => {
  it('are the marks, in the order of the signs, one tab stop, each named by its sign and its number of points', async () => {
    await open();
    expect(keys()).toEqual(BOXES);
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    const rows = twin();
    marks().forEach((m, i) => {
      expect(m).toHaveAccessibleName(`${rows[i]?.[0]}: ${rows[i]?.[9]}`);
    });
    expect(marks()[0]).toHaveAccessibleName(`Mesha: ${rows[0]?.[9]}`);
    expect(marks()[11]).toHaveAccessibleName(`Meena: ${rows[11]?.[9]}`);
  });

  it("say what the tab's own table says, cell by cell, for each of the nine tables, one number in each cell", async () => {
    await open();
    const input = vedicAshtakavargaOf(ashtakavargaPayload(), 'en');
    if (input?.status !== 'ok') throw new Error('no counts');
    const expected = vedicAshtakavargaRows(input);
    const rows = twin();
    expect(rows).toHaveLength(12);
    rows.forEach((r, i) => {
      expect(r).toEqual([
        expected[i]?.name,
        ...VEDIC_ASHTAKAVARGA_TABLES.map((t) => String(expected[i]?.points[t])),
      ]);
      for (const c of r.slice(1)) expect(c).toMatch(/^\d+$/);
      for (const c of r) expect(stripPhones(c), c).toBe(c);
    });
    for (const [c, table] of VEDIC_ASHTAKAVARGA_TABLES.entries()) {
      await pick(table);
      expect(drawn(), table).toContain(NAMES[c]);
      marks().forEach((m, i) => {
        expect(m, `${table} ${i}`).toHaveAccessibleName(`${rows[i]?.[0]}: ${rows[i]?.[c + 1]}`);
        // The count of the box is in its own text node, alone.
        expect(
          own(svg()?.querySelector(`[data-key="${box(i + 1)}.points"]`) as Element),
          `${table} ${i}`,
        ).toBe(rows[i]?.[c + 1]);
      });
    }
  });

  it('write the name of the sign and, at the lowest detail, no name and no numeral, and mark the Ascendant\'s sign from "Names and numbers" up', async () => {
    await open();
    expect(drawn()).toContain('Asc');
    expect(svg()?.querySelector('[data-key="vedic.ashtakavarga.mark.asc"]')).not.toBeNull();
    await choose('Every detail');
    for (const name of ['Mesha', 'Vrishabha', 'Meena']) expect(drawn()).toContain(name);
    await choose('Numbers and short names');
    expect(drawn()).not.toContain('Asc');
    expect(svg()?.querySelector('[data-key="vedic.ashtakavarga.mark.asc"]')).toBeNull();
    expect(drawn()).not.toContain('Mesha');
  });

  it('follow the South grid: Right to the next box, Down across the middle, Left to the corner, Home and End, Enter pins and Esc clears', async () => {
    const u = user();
    await open();
    expect(marks().filter((m) => m.getAttribute('aria-pressed') === 'true')).toHaveLength(0);
    mark(box(1)).focus();
    await u.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(mark(box(2)));
    await u.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(document.activeElement).toBe(mark(box(12)));
    await u.keyboard('{ArrowRight}{ArrowDown}');
    expect(document.activeElement).toBe(mark(box(8)));
    await u.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(mark(box(1)));
    await u.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(mark(box(1)));
    await u.keyboard('{End}');
    expect(document.activeElement).toBe(mark(box(12)));
    await u.keyboard('{Home}');
    expect(document.activeElement).toBe(mark(box(1)));
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    await u.keyboard('{Enter}');
    expect(mark(box(1))).toHaveAttribute('aria-pressed', 'true');
    expect(within(panel()).getByText(/^Pinned: Mesha: \d+$/)).toBeInTheDocument();
    await u.keyboard('{Escape}');
    expect(mark(box(1))).toHaveAttribute('aria-pressed', 'false');
    await u.keyboard(' ');
    expect(mark(box(1))).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('a block that is switched off, and the typed states', () => {
  it('says in one calm sentence that the points are switched off, with the one link that fixes it, and offers no table to choose', async () => {
    await open({ payload: ashtakavargaPayload(null) });
    expect(svg()).toBeNull();
    expect(marks()).toHaveLength(0);
    expect(
      within(panel()).getByText(
        /^The Ashtakavarga points are switched off, so there is nothing to draw\. Switch them on in the chart settings \(Vedic, Ashtakavarga\)\./,
      ),
    ).toBeInTheDocument();
    const link = within(panel()).getByRole('link', { name: 'Open the chart settings' });
    expect(link).toHaveAttribute('href', expect.stringMatching(/\/settings#charts$/));
    expect(within(panel()).queryByRole('combobox', { name: 'Table drawn' })).toBeNull();
    expect(panel().querySelector('[data-section="ashtakavarga"]')).toBeNull();
    expect(await axeViolations(panel())).toEqual([]);
  });

  const SENTENCES = [
    [
      'location_required',
      'The Ashtakavarga is not drawn: it needs the birth place (latitude and longitude).',
    ],
    [
      'place_withheld',
      'The Ashtakavarga is not drawn: the birth place is not part of this export.',
    ],
    ['not_in_pack', 'The Ashtakavarga is not drawn: this pack has no Ashtakavarga table.'],
    [
      'ephemeris_not_loaded',
      'The Ashtakavarga is not drawn: the positions at the birth instant could not be calculated.',
    ],
  ] as const;
  it.each(SENTENCES)(
    'says %s in the one sentence of core, and draws no picture and no table select',
    async (reason, sentence) => {
      await open({ payload: ashtakavargaState(reason) });
      expect(within(panel()).getByText(sentence)).toBeInTheDocument();
      expect(sentence).toBe(vedicAshtakavargaWords('en').states[reason]);
      expect(svg()).toBeNull();
      expect(marks()).toHaveLength(0);
      expect(within(panel()).queryByRole('combobox', { name: 'Table drawn' })).toBeNull();
      // The tab's own section says it too, in its own words.
      expect(panel().querySelector('[data-section="ashtakavarga"]')).not.toBeNull();
      expect(await axeViolations(panel())).toEqual([]);
    },
  );

  it('is a calm note, never a half picture, for a block of counts the picture cannot read', async () => {
    const p = ashtakavargaPayload();
    const block = p.ashtakavarga as NonNullable<VedicPayload['ashtakavarga']> & { status: 'ok' };
    await open({
      payload: {
        ...p,
        ashtakavarga: { ...block, sav: block.sav.slice(0, 11) },
      },
    });
    expect(svg()).toBeNull();
    expect(
      within(panel()).getByText(
        'No picture can be drawn from this chart. The tables say what is missing.',
      ),
    ).toBeInTheDocument();
  });
});

describe('nothing in the picture says what a point means, and no hue tells one box from another', () => {
  it.each(NAMES.map((n, i) => [n, VEDIC_ASHTAKAVARGA_TABLES[i]] as const))(
    'draws names and numbers only, in the neutral tones, with one look for every box (%s)',
    async (_name, table) => {
      await open();
      await choose('Every detail');
      await pick(table as VedicAshtakavargaTable);
      const words = Array.from(panel().querySelectorAll('svg.scene text')).map(own);
      expect(words.length).toBeGreaterThan(20);
      for (const w of words) expect(p2Findings(w, 'en'), w).toEqual([]);
      for (const m of marks())
        expect(p2Findings(m.getAttribute('aria-label') as string, 'en')).toEqual([]);
      expect(drawn()).not.toMatch(
        /\b(means?|meaning|good|bad|lucky|strong|weak|auspicious|total)\b/i,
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
      // Whatever its count, every box has the same fill and stroke, and every count the same fill, size and weight.
      const look = (sel: (n: number) => string, attrs: string[]) =>
        new Set(
          BOXES.map((_, i) =>
            attrs
              .map(
                (a) =>
                  svg()
                    ?.querySelector(sel(i + 1))
                    ?.getAttribute(a) ?? '',
              )
              .join('|'),
          ),
        );
      expect(
        look((n) => `[data-key="${box(n)}.frame"]`, ['fill', 'stroke', 'stroke-width']).size,
      ).toBe(1);
      expect(
        look((n) => `[data-key="${box(n)}.points"]`, ['fill', 'font-size', 'font-weight']).size,
      ).toBe(1);
      const counts = new Set(
        BOXES.map((_, i) =>
          own(svg()?.querySelector(`[data-key="${box(i + 1)}.points"]`) as Element),
        ),
      );
      expect(counts.size).toBeGreaterThan(2);
    },
  );
});

describe('Beginner mode', () => {
  it('lists the point in the legend of a table of a graha, the seven added in the legend of that table, and nothing when the mode is off', async () => {
    const off = await open();
    expect(document.querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    expect(off.api.calls.some((c) => c.key.includes('guides'))).toBe(false);
    off.view.unmount();
    cleanup();
    const u = user();
    await mount({ beginner: true });
    await choose('Picture and table');
    await choose(AV);
    await u.click(await screen.findByRole('button', { name: 'What do these symbols mean?' }));
    const legend = within(panel()).getByRole('group', { name: 'Vedic astrology' });
    expect(legend).toHaveTextContent('Seven added (sarva)');
    expect(legend).toHaveTextContent('The count of points when the seven tables are added.');
    expect(legend).not.toHaveTextContent('Point (bindu)');
    await pick('saturn');
    const graha = within(panel()).getByRole('group', { name: 'Vedic astrology' });
    await waitFor(() => expect(graha).toHaveTextContent('Point (bindu)'));
    expect(graha).toHaveTextContent('One point counted in an Ashtakavarga table.');
    expect(graha).not.toHaveTextContent('Seven added (sarva)');
    // The name of the graha in the middle carries the id of the planet, the name of the Ascendant its own.
    expect(
      within(panel()).getByRole('group', { name: 'Planets and luminaries' }),
    ).toHaveTextContent('The sixth of the seven planets of the sky.');
    await pick('lagna');
    await waitFor(() =>
      expect(within(panel()).getByRole('group', { name: 'Angles' })).toHaveTextContent(
        'The sign rising at the birth place.',
      ),
    );
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
  });
});

describe('the print view', () => {
  const show = (props: Record<string, unknown>, context = new Map<unknown, unknown>()) =>
    render(VedicChart, {
      props: { payload: ashtakavargaPayload(), print: true, ...props },
      context,
    });

  it('draws the picture the address names, with the table the address names, above the tables and with no control', async () => {
    show({ layout: 'ashtakavarga', table: 'moon' });
    expect(keys()).toEqual(BOXES);
    expect(drawn()).toContain('Moon');
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
    const fig = document.querySelector('figure') as Element;
    expect(
      fig.compareDocumentPosition(document.querySelector('[data-section=grahas]') as Element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(marks()[0]).toHaveAccessibleName(expect.stringMatching(/^Mesha: \d+$/));
  });

  it('draws the seven added for no table word, and publishes nothing for the dialog', async () => {
    show({ layout: 'ashtakavarga' });
    expect(drawn()).toContain('Seven added');
  });

  it('has no (i), no legend and no guide request, whatever the mode', async () => {
    settingsStore.reset();
    guides.reset();
    const api = installFakeApi({
      'GET /api/settings': () => settings({ ui_locale: 'en', beginner_mode: true }),
      'GET /api/guides': () => LIST,
      'GET /api/guides/scopes/:scope': () => VEDIC_TERMS,
    });
    await settingsStore.load(true);
    show({ layout: 'ashtakavarga', table: 'sav' }, new Map([[PRINT_VIEW, true]]));
    await user().click(marks()[0] as Element);
    await new Promise((r) => setTimeout(r, 30));
    expect(document.querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'What do these symbols mean?' })).toBeNull();
    expect(api.calls.filter((c) => c.key.includes('guides'))).toHaveLength(0);
  });

  it('is the note and no link when the block is switched off', async () => {
    render(VedicChart, {
      props: { payload: ashtakavargaPayload(null), print: true, layout: 'ashtakavarga' },
    });
    expect(document.querySelector('svg.scene')).toBeNull();
    expect(screen.getByText(/^The Ashtakavarga points are switched off/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open the chart settings' })).toBeNull();
  });
});

describe('Save and Print follow the picture', () => {
  it('names the picture and the table in the print address, and the dialog sends the kind, the detail and the table', async () => {
    session.set(loggedIn);
    const u = user();
    const { api } = await mount();
    const print = () => within(panel()).getByRole('link', { name: 'Print view' });
    await choose('Picture and table');
    await choose(AV);
    await waitFor(() => expect(print().getAttribute('href')).toContain('layout=ashtakavarga'));
    expect(print().getAttribute('href')).toContain('kind=vedic');
    expect(print().getAttribute('href')).not.toContain('table=');
    await pick('saturn');
    await waitFor(() => expect(print().getAttribute('href')).toContain('table=saturn'));
    await pick('sav');
    await waitFor(() => expect(print().getAttribute('href')).not.toContain('table='));
    await pick('jupiter');
    await choose('Every detail');
    await u.click(await screen.findByRole('button', { name: 'Save as a picture' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save this chart as a picture' });
    expect(within(dialog).getByRole('radio', { name: 'Vedic, Ashtakavarga points' })).toBeChecked();
    await waitFor(() => expect(api.callsTo(EXPORT).length).toBeGreaterThan(0));
    const sent = api
      .callsTo(EXPORT)
      .map((c) => c.input as { body: { chart: string; options: object } });
    expect(sent.at(-1)?.body).toMatchObject({
      chart: 'vedic-ashtakavarga',
      options: { density: 'full', table: 'jupiter' },
    });
    await choose('South Indian (square)');
    await waitFor(() => expect(print().getAttribute('href')).toContain('layout=south'));
    expect(print().getAttribute('href')).not.toContain('table=');
  });
});

describe('light, dark and Chinese', () => {
  it('has no axe violation with the picture, in the light and the dark theme', async () => {
    await open();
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
    await choose('Ashtakavarga 点数');
    const zh = vedicAshtakavargaWords('zh-CN');
    expect(
      within(panel()).getByText(zh.desc.replace('{table}', zh.tables.sav), {
        selector: 'figcaption',
      }),
    ).toBeInTheDocument();
    expect(drawn()).toContain(zh.tables.sav);
    expect(within(panel()).getByRole('combobox', { name: '所画的表' })).toBeInTheDocument();
    expect(panel().querySelector('figure')?.textContent).not.toContain('会');
    expect(await axeViolations()).toEqual([]);
  });
});
