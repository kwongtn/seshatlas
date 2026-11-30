// The sub lord picture in the KP tab (MM.D, wave 3), the first picture of the tab: the tab stays a table until "Picture and table" is chosen
// (a "Show the chart as" group, a "Detail" group), the choices are remembered per viewer, the planets and then the cusps are the marks (one
// tab stop, arrows in reading order, Home, End, pin and clear), the 249 parts are not marks, the picture says what the tab's own Planets and
// Cusps tables say, the notes the scene writes stand under the picture, a chart with no place draws the planets and no cusps, a chart
// stored before the table or without the names is one calm sentence, no hue tells one mark from another, Beginner mode adds the legend and
// the (i) of a cusp, and the Save dialog and the print address follow the picture. The payload is the probe chart of the KP tab with the
// 249-part table of the pack `kp-default` and every name (`kp-sublords-fixtures.ts`): computed, not a published value.
// `KpChart.svelte.test.ts` keeps the tables.
import { type ChartState, p2Findings, stripPhones } from '@seshatlas/core';
import { kpSublordsOf, kpSublordsRows, kpSublordsWords, TONE_VAR } from '@seshatlas/core/chartviz';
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
import KpChart from './KpChart.svelte';
import { kpSublordsPayload, kpSublordsWithout } from './kp-sublords-fixtures.js';
import { PRINT_VIEW } from './print-view.js';
import { ASOF, kpEntry, kpPayloadFixture, ok } from './test-fixtures.js';

polyfillDialog();
installPopover();

const EXPORT = 'POST /api/entities/:id/charts/export' as const;
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>t</title><rect width="10" height="10" fill="#ffffff"/></svg>';
const WORDS = kpSublordsWords('en');

async function mount(
  over: { payload?: unknown; locale?: 'en' | 'zh-CN' | 'zh-TW'; beginner?: boolean } = {},
) {
  settingsStore.reset();
  guides.reset();
  const entry = kpEntry(kpSublordsPayload());
  const charts = [over.payload === undefined ? entry : { ...entry, payload: over.payload }];
  const states: ChartState[] = [ok('kp')];
  const entity = entityView({ name: 'Ada Nobody' });
  const api = installFakeApi({
    'GET /api/settings': () =>
      settings({ ui_locale: over.locale ?? 'en', beginner_mode: over.beginner ?? false }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts,
    }),
    'GET /api/methods': () => ({ items: [] }),
    [EXPORT]: () =>
      new Response(SVG, { status: 200, headers: { 'content-type': 'image/svg+xml' } }),
    ...(over.beginner
      ? {
          'GET /api/guides': () => LIST,
          'GET /api/guides/scopes/:scope': ({ params }) =>
            params.scope === 'kp' ? KP_TERMS : WESTERN_TERMS,
        }
      : {}),
  });
  await settingsStore.load(true);
  const view = render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
  await screen.findByRole('table', { name: /^(Planets|行星)$/ });
  return { api, view };
}

const kpFrom = {
  guide: 'kp-glossary',
  version: '1.0.0',
  name: 'KP glossary',
  builtin: true,
  locale: 'en',
};
const KP_TERMS = scopeView('kp', {
  'kp:sub-lord': term('Sub lord', 'The lord of the part of the table a point falls in.', {
    from: kpFrom,
  }),
  'kp:star-lord': term('Star lord', 'The lord of the nakshatra a point falls in.', {
    from: kpFrom,
  }),
  'kp:cusp': term('Cusp', 'The longitude where a house begins.', { from: kpFrom }),
});
const westFrom = {
  ...kpFrom,
  guide: 'western-astrology-glossary',
  name: 'Western astrology glossary',
};
const WESTERN_TERMS = scopeView('western-astrology', {
  'planet:saturn': term('Saturn', 'The sixth of the seven planets of the sky.', { from: westFrom }),
});
const LIST = guideList([
  guide({
    id: 'kp-glossary',
    ref: 'kp-glossary@1.0.0',
    name: 'KP glossary',
    scope: 'kp',
    namespaces: ['kp'],
  }),
  guide({
    id: 'western-astrology-glossary',
    ref: 'western-astrology-glossary@1.0.0',
    name: 'Western astrology glossary',
    scope: 'western-astrology',
    namespaces: ['planet', 'western-astrology'],
  }),
]);

/** The tab's panel, or the whole page for the print view, which has no tabs. */
const panel = () => screen.queryByRole('tabpanel') ?? document.body;
const svg = () => panel().querySelector('svg.scene');
const marks = () => Array.from(panel().querySelectorAll<SVGElement>('svg.scene [data-mark]'));
const keys = () => marks().map((m) => m.getAttribute('data-mark') as string);
const mark = (key: string) =>
  marks().find((m) => m.getAttribute('data-mark') === key) as SVGElement;
/** A text node as drawn: its own text, not the `<title>` of its tooltip. */
const own = (el: Element) =>
  Array.from(el.childNodes)
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent)
    .join('');
const drawn = () => Array.from(panel().querySelectorAll('svg.scene text')).map(own).join(' ');
const user = () => userEvent.setup();
const choose = async (label: string) =>
  user().click(within(panel()).getByRole('radio', { name: label }));
const PICTURE = 'Picture and table';
const open = async (over: Parameters<typeof mount>[0] = {}) => {
  const m = await mount(over);
  await choose(PICTURE);
  return m;
};
const stored = (name: string) =>
  Object.entries(localStorage).find(([k]) => k.endsWith(name))?.[1] as string | undefined;
const rowsOf = (name: string) =>
  Array.from(within(panel()).getByRole('table', { name }).querySelectorAll('tbody tr')).map((tr) =>
    Array.from(tr.children).map((c) => c.textContent?.trim() ?? ''),
  );
const BODIES = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'];
const BODY_KEYS = BODIES.map((b) => `kp.sublords.body.${b}`);
const CUSP_KEYS = Array.from({ length: 12 }, (_, i) => `kp.sublords.cusp.${i + 1}`);

beforeEach(() => localStorage.clear());
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  resetPopovers();
  session.reset();
  await setUiLocale('en');
});

describe('the picture choice', () => {
  it('stays a table until "Picture and table" is chosen, then offers the detail, and remembers both on this device', async () => {
    const first = await mount();
    expect(svg()).toBeNull();
    const view = within(panel()).getByRole('group', { name: 'Show the chart as' });
    expect(
      within(view)
        .getAllByRole('radio')
        .map((r) => r.closest('label')?.textContent?.trim()),
    ).toEqual(['Table', PICTURE]);
    expect(within(view).getByRole('radio', { name: 'Table' })).toBeChecked();
    expect(within(panel()).queryByRole('group', { name: 'Detail' })).toBeNull();
    await choose(PICTURE);
    expect(svg()).not.toBeNull();
    expect(
      within(panel()).getByText(`${WORDS.desc} ${WORDS.descCusps}`, { selector: 'figcaption' }),
    ).toBeInTheDocument();
    const detail = within(panel()).getByRole('group', { name: 'Detail' });
    expect(
      within(detail)
        .getAllByRole('radio')
        .map((r) => r.closest('label')?.textContent?.trim()),
    ).toEqual(['Numbers and short names', 'Names and numbers', 'Every detail']);
    expect(within(detail).getByRole('radio', { name: 'Names and numbers' })).toBeChecked();
    await choose('Every detail');
    expect(stored('kp.view')).toBe('picture');
    expect(stored('kp.density')).toBe('full');
    first.view.unmount();
    cleanup();
    await mount();
    expect(within(panel()).getByRole('radio', { name: PICTURE })).toBeChecked();
    expect(within(panel()).getByRole('radio', { name: 'Every detail' })).toBeChecked();
    expect(svg()).not.toBeNull();
    await choose('Table');
    expect(svg()).toBeNull();
    expect(stored('kp.view')).toBe('table');
  });

  it('takes the table and the default detail for a remembered word that is not one of them', async () => {
    localStorage.setItem('seshatlas.charts.kp.view', '<b>x</b>');
    localStorage.setItem('seshatlas.charts.kp.density', 'huge');
    await mount();
    expect(svg()).toBeNull();
    await choose(PICTURE);
    expect(within(panel()).getByRole('radio', { name: 'Names and numbers' })).toBeChecked();
  });

  it('works with the storage blocked: the table is first and the choice holds for the page', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await mount();
    expect(svg()).toBeNull();
    await choose(PICTURE);
    expect(svg()).not.toBeNull();
  });

  it('keeps the tables as they were: the same two headings, in the same order, under the picture', async () => {
    await open();
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
      'Planets',
      'Cusps',
    ]);
    const fig = document.querySelector('figure') as Element;
    expect(
      fig.compareDocumentPosition(document.querySelector('[data-section=planets]') as Element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("leads the skip link to the tab's Planets section", async () => {
    await open();
    const skip = within(panel()).getByRole('link', { name: 'Skip to the table' });
    const target = document.getElementById(skip.getAttribute('href')?.slice(1) ?? '');
    expect(target?.getAttribute('data-section')).toBe('planets');
    expect(panel().contains(target)).toBe(true);
  });
});

describe('the marks', () => {
  it('are the nine planets and then the twelve cusps, one tab stop, and the 249 parts of the table are not marks', async () => {
    await open();
    expect(keys()).toEqual([...BODY_KEYS, ...CUSP_KEYS]);
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(
      svg()?.querySelectorAll('[data-key^="kp.sublords.part."][data-key$=".frame"]'),
    ).toHaveLength(249);
    expect(keys().some((k) => k.includes('.part.'))).toBe(false);
  });

  it('say what the rows of the two tables say: the name and the four lords of each planet and each cusp', async () => {
    await open();
    const planets = rowsOf('Planets');
    const cusps = rowsOf('Cusps (Placidus)');
    expect(planets).toHaveLength(9);
    expect(cusps).toHaveLength(12);
    marks().forEach((m, i) => {
      const row = i < 9 ? planets[i] : cusps[i - 9];
      const name = i < 9 ? row?.[0] : `Cusp ${row?.[0]}`;
      expect(m, m.getAttribute('data-mark') as string).toHaveAccessibleName(
        `${name}: ${row?.slice(5, 9).join(', ')}`,
      );
    });
    expect(marks()[0]).toHaveAccessibleName('Sun: Saturn, Sun, Rahu, Mars');
    expect(marks()[9]).toHaveAccessibleName('Cusp 1: Mars, Ketu, Jupiter, Rahu');
  });

  it("are the rows of core's table twin, cell by cell, in the tab's own tables", async () => {
    await open();
    const input = kpSublordsOf(kpSublordsPayload(), 'en');
    if (input?.status !== 'ok') throw new Error('no table');
    const rows = kpSublordsRows(input);
    expect(rows).toHaveLength(21);
    const tab = [...rowsOf('Planets'), ...rowsOf('Cusps (Placidus)')];
    rows.forEach((r, i) => {
      const cells = tab[i] as string[];
      expect(cells[0], `row ${i}`).toBe(r.kind === 'planet' ? cells[0] : String(r.cusp));
      expect(
        [cells[1], cells[2], cells[4], cells[5], cells[6], cells[7], cells[8]],
        `row ${i}`,
      ).toEqual([
        (r.longitude as number).toFixed(4),
        r.signName,
        r.nakshatra,
        r.signLord,
        r.starLord,
        r.subLord,
        r.subSubLord,
      ]);
      for (const c of cells) expect(stripPhones(c), c).toBe(c);
    });
    expect(rows.slice(0, 9).map((r) => r.body)).toEqual(BODIES);
  });

  it('follow the reading order: Right and Down to the next, Left and Up to the one before, Home and End, Enter pins and Esc clears', async () => {
    const u = user();
    await open();
    expect(marks().filter((m) => m.getAttribute('aria-pressed') === 'true')).toHaveLength(0);
    mark(BODY_KEYS[0] as string).focus();
    await u.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(mark('kp.sublords.body.moon'));
    await u.keyboard('{ArrowDown}{ArrowLeft}{ArrowUp}{ArrowUp}');
    expect(document.activeElement).toBe(mark('kp.sublords.body.sun'));
    await u.keyboard('{End}');
    expect(document.activeElement).toBe(mark('kp.sublords.cusp.12'));
    await u.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(mark('kp.sublords.cusp.12'));
    await u.keyboard('{Home}{ArrowLeft}');
    expect(document.activeElement).toBe(mark('kp.sublords.body.sun'));
    mark('kp.sublords.body.ketu').focus();
    await u.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(mark('kp.sublords.cusp.1'));
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    await u.keyboard('{Enter}');
    expect(mark('kp.sublords.cusp.1')).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(panel()).getByText('Pinned: Cusp 1: Mars, Ketu, Jupiter, Rahu'),
    ).toBeInTheDocument();
    await u.keyboard('{Escape}');
    expect(mark('kp.sublords.cusp.1')).toHaveAttribute('aria-pressed', 'false');
    await u.keyboard(' ');
    expect(mark('kp.sublords.cusp.1')).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('the notes the scene writes under the picture (its background layer is not drawn on the page)', () => {
  it('say how to read the rows, the two bars and the marks, with the counts of the table, and none of them is a number of arcseconds', async () => {
    await open();
    const fig = within(document.querySelector('figure') as HTMLElement);
    expect(fig.getByText(WORDS.zero)).toBeInTheDocument();
    expect(
      fig.getByText(WORDS.tiers.replace('{parts}', '249').replace('{nak}', '27')),
    ).toBeInTheDocument();
    expect(fig.getByText(WORDS.marks)).toBeInTheDocument();
    expect(drawn()).not.toMatch(/\d{5,}/);
    await choose('Every detail');
    expect(
      fig.getByText(WORDS.tiersFull.replace('{parts}', '249').replace('{nak}', '27')),
    ).toBeInTheDocument();
    await choose('Numbers and short names');
    expect(fig.queryByText(/^Upper bar:/)).toBeNull();
  });

  it.each([
    ['place_withheld', WORDS.cuspsWithheld],
    ['location_required', WORDS.cuspsNoPlace],
  ])(
    'draws the nine planets and no cusp when the place is %s, and says why in a note',
    async (reason, note) => {
      await open({ payload: kpSublordsWithout(reason) });
      expect(keys()).toEqual(BODY_KEYS);
      expect(svg()?.querySelector('[data-layer="houses"] [data-key]')).toBeNull();
      expect(
        within(document.querySelector('figure') as HTMLElement).getByText(note),
      ).toBeInTheDocument();
      expect(
        within(panel()).getByText(
          reason === 'place_withheld'
            ? 'Not shown: the birth place is not part of this export.'
            : 'Not shown: the cusps need the birth place (latitude and longitude).',
        ),
      ).toBeInTheDocument();
      expect(await axeViolations(panel())).toEqual([]);
    },
  );

  it('names a planet with no usable position in a note and leaves it out of the marks', async () => {
    const p = kpSublordsPayload();
    p.planets = p.planets.map((g) => (g.body === 'ketu' ? { ...g, longitude: 400 } : g));
    await open({ payload: p });
    expect(keys()).toHaveLength(8 + 12);
    expect(keys()).not.toContain('kp.sublords.body.ketu');
    expect(
      within(document.querySelector('figure') as HTMLElement).getByText('Not placed: Ke'),
    ).toBeInTheDocument();
  });
});

describe('a chart stored without the table or the names is one calm sentence, never a bar with unnamed parts', () => {
  const without = (edit: (p: Record<string, unknown>) => void) => {
    const p = JSON.parse(JSON.stringify(kpSublordsPayload())) as Record<string, unknown>;
    edit(p);
    return p;
  };
  it.each([
    ['table_missing', 'tableMissing', (p: Record<string, unknown>) => delete p.table],
    ['names_missing', 'namesMissing', (p: Record<string, unknown>) => delete p.labels],
  ] as const)('%s', async (_state, word, edit) => {
    await open({ payload: without(edit) });
    expect(within(panel()).getByText(WORDS[word])).toBeInTheDocument();
    expect(svg()).toBeNull();
    expect(marks()).toHaveLength(0);
    // The tables are the record and stay as they were.
    expect(rowsOf('Planets')).toHaveLength(9);
    expect(await axeViolations(panel())).toEqual([]);
  });

  it("is names_missing for the tab's own probe chart, whose labels name only the nakshatras of its rows", async () => {
    await open({ payload: JSON.parse(JSON.stringify(kpPayloadFixture())) });
    expect(within(panel()).getByText(WORDS.namesMissing)).toBeInTheDocument();
    expect(svg()).toBeNull();
  });
});

describe('nothing in the picture says what a lord, a part or a cusp means, and no hue tells one mark from another', () => {
  it.each(['Numbers and short names', 'Names and numbers', 'Every detail'])(
    'draws names and numbers only, in the neutral tones (%s)',
    async (detail) => {
      await open();
      await choose(detail);
      const words = Array.from(panel().querySelectorAll('svg.scene text')).map(own);
      expect(words.length).toBeGreaterThan(25);
      for (const w of words) expect(p2Findings(w, 'en'), w).toEqual([]);
      for (const m of marks())
        expect(p2Findings(m.getAttribute('aria-label') as string, 'en')).toEqual([]);
      expect(drawn()).not.toMatch(
        /\b(means?|meaning|good|bad|lucky|strong|weak|auspicious|significator|ruling|horary)\b/i,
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
      // Every part has the same fill and stroke whatever its lord, and every planet the same look.
      const look = (sel: string, attrs: string[]) =>
        new Set(
          Array.from(svg()?.querySelectorAll(sel) ?? []).map((e) =>
            attrs.map((a) => e.getAttribute(a) ?? '').join('|'),
          ),
        );
      expect(
        look('[data-key^="kp.sublords.part."][data-key$=".frame"]', [
          'fill',
          'stroke',
          'stroke-width',
        ]).size,
      ).toBe(1);
      expect(
        look('[data-key^="kp.sublords.body."][data-key$=".dot"]', ['fill', 'stroke', 'r']).size,
      ).toBe(1);
      expect(
        look('[data-key^="kp.sublords.cusp."][data-key$=".leader"]', ['stroke', 'stroke-width'])
          .size,
      ).toBe(1);
    },
  );
});

describe('Beginner mode', () => {
  it('lists the lords and the cusp in the legend, gives a pinned cusp and a pinned planet their (i), and adds nothing when the mode is off', async () => {
    const off = await open();
    expect(document.querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    expect(off.api.calls.some((c) => c.key.includes('guides'))).toBe(false);
    off.view.unmount();
    cleanup();
    const u = user();
    await mount({ beginner: true });
    await choose(PICTURE);
    await u.click(await screen.findByRole('button', { name: 'What do these symbols mean?' }));
    const legend = within(panel()).getByRole('group', { name: 'KP (Krishnamurti Paddhati)' });
    for (const [name, short] of [
      ['Sub lord', 'The lord of the part of the table a point falls in.'],
      ['Star lord', 'The lord of the nakshatra a point falls in.'],
      ['Cusp', 'The longitude where a house begins.'],
    ]) {
      expect(legend, name).toHaveTextContent(name as string);
      expect(legend, name).toHaveTextContent(short as string);
    }
    await u.click(mark('kp.sublords.cusp.1'));
    const about = await screen.findByRole('button', { name: 'About Cusp' });
    await u.click(about);
    expect(document.getElementById(about.getAttribute('aria-controls') ?? '')).toHaveTextContent(
      'The longitude where a house begins.',
    );
    await u.click(mark('kp.sublords.body.saturn'));
    expect(await screen.findByRole('button', { name: 'About Saturn' })).toBeInTheDocument();
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
  });
});

describe('the print view', () => {
  const show = (props: Record<string, unknown> = {}, context = new Map<unknown, unknown>()) =>
    render(KpChart, { props: { payload: kpSublordsPayload(), print: true, ...props }, context });

  it('draws the picture above the tables, with no control, at the usual detail', async () => {
    show();
    expect(keys()).toEqual([...BODY_KEYS, ...CUSP_KEYS]);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    const fig = document.querySelector('figure') as Element;
    expect(
      fig.compareDocumentPosition(document.querySelector('[data-section=planets]') as Element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(drawn()).toContain('Mesha');
  });

  it('has no (i), no legend and no guide request, whatever the mode', async () => {
    settingsStore.reset();
    guides.reset();
    const api = installFakeApi({
      'GET /api/settings': () => settings({ ui_locale: 'en', beginner_mode: true }),
      'GET /api/guides': () => LIST,
      'GET /api/guides/scopes/:scope': () => KP_TERMS,
    });
    await settingsStore.load(true);
    show({}, new Map([[PRINT_VIEW, true]]));
    await user().click(mark('kp.sublords.cusp.1'));
    await new Promise((r) => setTimeout(r, 30));
    expect(document.querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'What do these symbols mean?' })).toBeNull();
    expect(api.calls.filter((c) => c.key.includes('guides'))).toHaveLength(0);
  });

  it('is one sentence above the tables for a chart stored before the table', async () => {
    const { table: _stored, ...p } = kpSublordsPayload();
    show({ payload: p });
    expect(document.querySelector('svg.scene')).toBeNull();
    expect(screen.getByText(WORDS.tableMissing)).toBeInTheDocument();
    expect(screen.getAllByRole('table').length).toBeGreaterThan(0);
  });
});

describe('Save and Print follow the picture', () => {
  it('offers the print view of the tab, and the dialog sends the kind and the detail, and no other option', async () => {
    session.set(loggedIn);
    const u = user();
    const { api } = await mount();
    const print = within(panel()).getByRole('link', { name: 'Print view' });
    expect(print.getAttribute('href')).toContain('kind=kp');
    expect(print.getAttribute('href')).toContain(`as_of=${ASOF}`);
    expect(print.getAttribute('href')).not.toMatch(/layout|table|orientation|plate/);
    await choose(PICTURE);
    await choose('Every detail');
    await u.click(await screen.findByRole('button', { name: 'Save as a picture' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save this chart as a picture' });
    // One kind only: no choice of picture, and the file says what leaves.
    expect(within(dialog).queryAllByRole('radio', { name: /^KP/ })).toHaveLength(0);
    expect(
      within(dialog).getByText(
        /^The sidereal zodiac as twelve rows cut into the parts of the table/,
      ),
    ).toHaveTextContent('No place name.');
    await waitFor(() => expect(api.callsTo(EXPORT).length).toBeGreaterThan(0));
    const sent = api
      .callsTo(EXPORT)
      .map((c) => c.input as { body: { chart: string; options: object } });
    expect(sent.at(-1)?.body).toMatchObject({ chart: 'kp-sublords', options: { density: 'full' } });
    expect(Object.keys(sent.at(-1)?.body.options ?? {})).toEqual(['density']);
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

  it.each([
    ['zh-CN', '图加表格', '会'],
    ['zh-TW', '圖加表格', '會'],
  ] as const)(
    'is written in %s with the words of core, and has no %s',
    async (locale, label, banned) => {
      await mount({ locale });
      await setUiLocale(locale);
      await choose(label);
      const zh = kpSublordsWords(locale);
      expect(
        within(panel()).getByText(`${zh.desc} ${zh.descCusps}`, { selector: 'figcaption' }),
      ).toBeInTheDocument();
      expect(drawn()).not.toBe('');
      expect(panel().querySelector('figure')?.textContent).not.toContain(banned);
      expect(await axeViolations()).toEqual([]);
    },
  );
});
