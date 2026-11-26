// The North and South Indian pictures in the Vedic tab (MM.5f): the tab stays a table until the person chooses "Picture and table"
// (remembered per viewer), the layout switch opens on North, the twelve boxes are the marks (one tab stop, arrows by position, Home,
// pin and clear), the picture says what the table says (by sign, never by house), North without the Ascendant is not drawn and says
// why, South is drawn without an Ascendant mark, and the Save and Print links follow the layout. The probe chart of the 5a status 7.4
// (computed, not a published value). `VedicChart.svelte.test.ts` keeps the tables.
import type { ChartState } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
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
import { ASOF, ok, vedicEntry, vedicPayloadFixture } from './test-fixtures.js';

polyfillDialog();

async function mount(over: { payload?: unknown; locale?: 'en' | 'zh-CN' | 'zh-TW' } = {}) {
  settingsStore.reset();
  const entry = vedicEntry();
  const states: ChartState[] = [ok('vedic')];
  const entity = entityView();
  installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: over.locale ?? 'en' }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts: [over.payload === undefined ? entry : { ...entry, payload: over.payload }],
    }),
    'GET /api/methods': () => ({ items: [] }),
  });
  await settingsStore.load();
  const view = render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
  await screen.findByRole('table', { name: /Grahas/ });
  return view;
}

const panel = () => screen.getByRole('tabpanel');
const marks = () => within(panel()).queryAllByRole('button', { name: /^(House|Sign) \d+,/ });
const mark = (name: RegExp) => within(panel()).getByRole('button', { name });
const svg = () => panel().querySelector('svg.scene');
const choose = async (label: string) =>
  userEvent.setup().click(within(panel()).getByRole('radio', { name: label }));
/** The grahas table as the rows say it: the name of each graha by its rashi. */
const tableByRashi = () => {
  const out = new Map<string, string[]>();
  const t = within(panel()).getByRole('table', { name: 'Grahas' });
  for (const tr of Array.from(t.querySelectorAll('tbody tr'))) {
    const rashi = tr.children[2]?.textContent?.trim() ?? '';
    out.set(rashi, [...(out.get(rashi) ?? []), tr.children[0]?.textContent?.trim() ?? '']);
  }
  return out;
};
/** A mark's text as `{ rashi, names }`. */
const read = (label: string) => {
  const m = /^(?:House \d+, )?[Ss]ign \d+, ([^:]+): (.*)$/.exec(label);
  const names = (m?.[2] ?? '')
    .split(', ')
    .filter((n) => n !== 'Ascendant' && n !== 'no grahas')
    .map((n) => n.replace(/ \(retrograde\)$/, ''));
  return { rashi: m?.[1] ?? '', names };
};
const without = (reason: string) => {
  const p = vedicPayloadFixture() as unknown as Record<string, unknown>;
  const gone = { status: 'unavailable', reason };
  return {
    ...p,
    grahas: (p.grahas as { house: number | null }[]).map((g) => ({ ...g, house: null })),
    lagna: gone,
    houses: gone,
    panchang: { ...(p.panchang as object), vara: gone, day: gone },
  };
};

beforeEach(() => localStorage.clear());
afterEach(async () => {
  await setUiLocale('en');
});

describe('the view and layout switches', () => {
  it('opens as the table it always was: no picture until "Picture and table" is chosen, and the choice is remembered', async () => {
    const first = await mount();
    expect(svg()).toBeNull();
    expect(within(panel()).getByRole('radio', { name: 'Table' })).toBeChecked();
    await choose('Picture and table');
    expect(svg()).not.toBeNull();
    expect(marks()).toHaveLength(12);
    // The table is still there beneath it (the picture is a second view of the same numbers).
    expect(within(panel()).getByRole('table', { name: 'Grahas' })).toBeInTheDocument();
    first.unmount();
    await mount();
    expect(within(panel()).getByRole('radio', { name: 'Picture and table' })).toBeChecked();
    expect(marks()).toHaveLength(12);
    await choose('Table');
    expect(svg()).toBeNull();
  });

  it('opens on the North Indian layout; South is chosen and remembered on this device', async () => {
    const first = await mount();
    await choose('Picture and table');
    expect(within(panel()).getByRole('radio', { name: 'North Indian (diamond)' })).toBeChecked();
    expect(
      within(panel()).getByText(
        'North Indian chart: the twelve houses, each with the number of its sign and the grahas in it.',
        { selector: 'figcaption' },
      ),
    ).toBeInTheDocument();
    await choose('South Indian (square)');
    expect(
      within(panel()).getByText(
        'South Indian chart: the twelve signs in fixed boxes, with the grahas in each and the Ascendant marked.',
        { selector: 'figcaption' },
      ),
    ).toBeInTheDocument();
    first.unmount();
    await mount();
    expect(within(panel()).getByRole('radio', { name: 'South Indian (square)' })).toBeChecked();
    expect(marks()[0]).toHaveAccessibleName(/^Sign 1, Mesha: Ascendant/);
  });
});

describe('the twelve boxes as marks', () => {
  it('are in reading order, one tab stop, and the keys follow where the boxes sit (North)', async () => {
    const user = userEvent.setup();
    await mount();
    await choose('Picture and table');
    const all = marks();
    expect(all.map((m) => m.getAttribute('aria-label')?.match(/^House (\d+)/)?.[1])).toEqual(
      Array.from({ length: 12 }, (_, i) => String(i + 1)),
    );
    expect(all.filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(all[0]).toHaveAttribute('tabindex', '0');
    all[0]?.focus();
    await user.keyboard('{ArrowLeft}'); // the top-left triangle, house 2
    expect(document.activeElement).toBe(mark(/^House 2,/));
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    await user.keyboard('{ArrowDown}'); // house 3
    expect(document.activeElement).toBe(mark(/^House 3,/));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(mark(/^House 12,/));
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(mark(/^House 1,/));
    await user.keyboard('{ArrowUp}'); // nothing above the top kite
    expect(document.activeElement).toBe(mark(/^House 1,/));
  });

  it('are by the grid in the South square, and Home is Aries', async () => {
    const user = userEvent.setup();
    await mount();
    await choose('Picture and table');
    await choose('South Indian (square)');
    const all = marks();
    expect(all.map((m) => m.getAttribute('aria-label')?.match(/^Sign (\d+)/)?.[1])).toEqual(
      Array.from({ length: 12 }, (_, i) => String(i + 1)),
    );
    expect(all.filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    all[0]?.focus();
    await user.keyboard('{ArrowLeft}'); // Pisces, the top-left corner
    expect(document.activeElement).toBe(mark(/^Sign 12,/));
    await user.keyboard('{ArrowDown}'); // Aquarius
    expect(document.activeElement).toBe(mark(/^Sign 11,/));
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(mark(/^Sign 1,/));
    await user.keyboard('{ArrowDown}'); // across the empty middle to Scorpio
    expect(document.activeElement).toBe(mark(/^Sign 8,/));
  });

  it('Enter and Space pin a box, Esc clears it, and nothing is pinned until the person pins it', async () => {
    const user = userEvent.setup();
    await mount();
    await choose('Picture and table');
    expect(marks().filter((m) => m.getAttribute('aria-pressed') === 'true')).toHaveLength(0);
    mark(/^House 10,/).focus();
    await user.keyboard('{Enter}');
    expect(mark(/^House 10,/)).toHaveAttribute('aria-pressed', 'true');
    expect(within(panel()).getByText(/^Pinned: House 10,/)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(mark(/^House 10,/)).toHaveAttribute('aria-pressed', 'false');
    await user.keyboard(' ');
    expect(mark(/^House 10,/)).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('the picture says what the table says', () => {
  it.each(['North Indian (diamond)', 'South Indian (square)'])(
    'every box holds the grahas the table gives its rashi (%s), whatever house the payload says',
    async (layout) => {
      await mount();
      await choose('Picture and table');
      await choose(layout);
      const byRashi = tableByRashi();
      const boxes = marks().map((m) => read(m.getAttribute('aria-label') ?? ''));
      expect(boxes).toHaveLength(12);
      for (const b of boxes) expect(b.names, b.rashi).toEqual(byRashi.get(b.rashi) ?? []);
      expect(boxes.flatMap((b) => b.names).sort()).toEqual([...byRashi.values()].flat().sort());
      // The probe chart: Sun, Venus and Rahu in Makara; Mercury and Saturn in Dhanu.
      expect(byRashi.get('Makara')).toEqual(['Sun', 'Venus', 'Rahu']);
    },
  );

  it('under the equal houses North says it is drawn by sign, and South says nothing of houses', async () => {
    const p = vedicPayloadFixture();
    await mount({ payload: { ...p, options: { ...p.options, house_system: 'equal' } } });
    await choose('Picture and table');
    const note = 'Drawn by sign: each box is a whole sign, counted from the sign of the Ascendant.';
    expect(within(panel()).getByText(note)).toBeInTheDocument();
    await choose('South Indian (square)');
    expect(within(panel()).queryByText(note)).toBeNull();
  });

  it('the detail switch changes what the picture writes, and the choice is remembered', async () => {
    await mount();
    await choose('Picture and table');
    await choose('South Indian (square)');
    expect(within(panel()).getByRole('radio', { name: 'Sign numbers and marks' })).toBeChecked();
    expect(svg()?.textContent).toContain('Asc');
    await choose('Abbreviations only');
    expect(svg()?.textContent).not.toContain('Asc');
    expect(svg()?.textContent).toContain('Su');
    await choose('And whole degrees');
    expect(svg()?.textContent).toContain('1°');
    expect(localStorage.length).toBeGreaterThan(0);
  });
});

describe('without the Ascendant', () => {
  it('North is not drawn: it says why and links to the place; South is drawn with no Ascendant mark', async () => {
    const user = userEvent.setup();
    await mount({ payload: without('location_required') });
    await choose('Picture and table');
    const sentence =
      'The North Indian chart is drawn from the Ascendant, and the Ascendant needs the birth place. Add the place, or choose the South Indian chart.';
    expect(within(panel()).getByText(sentence)).toBeInTheDocument();
    expect(marks()).toHaveLength(0);
    const link = within(panel()).getByRole('link', { name: 'Edit the birth place' });
    expect(link).toHaveAttribute('href', expect.stringMatching(/\/edit#birth$/));
    expect(await axeViolations()).toEqual([]);
    await user.click(within(panel()).getByRole('radio', { name: 'South Indian (square)' }));
    expect(marks()).toHaveLength(12);
    expect(within(panel()).queryByText(sentence)).toBeNull();
    expect(marks().some((m) => /Ascendant/.test(m.getAttribute('aria-label') ?? ''))).toBe(false);
    expect(svg()?.textContent).not.toContain('Asc');
    expect(
      within(panel()).getByText(
        'South Indian chart: the twelve signs in fixed boxes, with the grahas in each.',
        { selector: 'figcaption' },
      ),
    ).toBeInTheDocument();
    // The grahas are by sign, so the table still holds the same boxes (and no house).
    for (const m of marks().map((x) => read(x.getAttribute('aria-label') ?? '')))
      expect(m.names, m.rashi).toEqual(tableByRashi().get(m.rashi) ?? []);
  });

  it('a withheld place offers no link to add it', async () => {
    await mount({ payload: without('place_withheld') });
    await choose('Picture and table');
    expect(
      within(panel()).getByText(/^The North Indian chart is drawn from the Ascendant/),
    ).toBeInTheDocument();
    expect(within(panel()).queryByRole('link', { name: 'Edit the birth place' })).toBeNull();
  });
});

describe('the links that follow the layout', () => {
  it('Save as a picture and the print view are offered, and the print address names the layout on the page', async () => {
    await mount();
    expect(screen.getByRole('button', { name: 'Save as a picture' })).toBeInTheDocument();
    const print = () => within(panel()).getByRole('link', { name: 'Print view' });
    await waitFor(() =>
      expect(print()).toHaveAttribute('href', expect.stringContaining('kind=vedic')),
    );
    expect(print().getAttribute('href')).toContain('layout=north');
    await choose('Picture and table');
    await choose('South Indian (square)');
    await waitFor(() => expect(print().getAttribute('href')).toContain('layout=south'));
    expect(print().getAttribute('href')).toContain(`as_of=${ASOF}`);
  });
});

describe('accessibility and the Chinese words', () => {
  it.each(['North Indian (diamond)', 'South Indian (square)'])(
    'has no axe violation with the picture shown (%s)',
    async (layout) => {
      await mount();
      await choose('Picture and table');
      await choose(layout);
      expect(await axeViolations()).toEqual([]);
    },
  );

  it('is written in the chart language: zh-CN names and abbreviations, and no 会', async () => {
    await mount({ locale: 'zh-CN' });
    await choose('图加表格');
    await choose('南印度式（方形）');
    expect(svg()?.textContent).toContain('日');
    expect(svg()?.textContent).toContain('上升');
    expect(panel().querySelector('figure')?.textContent).not.toContain('会');
    const first = within(panel()).getAllByRole('button', { name: /^星座 \d+（/ })[0];
    expect(first).toHaveAccessibleName('星座 1（Mesha）：上升');
  });
});
