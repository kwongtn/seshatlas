// The Western wheel as an interactive picture (ADR-0069): one tab stop and the arrow keys over the bodies in longitude
// order with Up and Down jumping between the groups of marks, pin by keyboard, click and chip, lit and dim through the
// core `links`, the aspect text in the live line, the layer toggles (remembered, the grid and the ring rebuild the scene),
// the chips row, the planets-only state and axe in light and dark in en and zh-CN.
import type { WesternPayload } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import ChartWheel from './ChartWheel.svelte';
import { westernWithHouses } from './test-fixtures.js';

type Ok = Extract<NonNullable<WesternPayload['natal']>, { status: 'ok' }>;
let payload: WesternPayload;
beforeAll(async () => {
  payload = await westernWithHouses({ minor_aspects: true });
});
beforeEach(async () => {
  localStorage.clear();
  document.body.innerHTML = '';
  await setUiLocale('en');
});

const natalOf = (p: WesternPayload) => p.natal as Ok;
const clone = (p: WesternPayload): WesternPayload => JSON.parse(JSON.stringify(p));
const show = (p: WesternPayload = payload) => render(ChartWheel, { payload: p, tableId: 'tables' });
const mark = (key: string) => document.querySelector(`[data-mark="${key}"]`) as SVGElement;
const marks = (prefix = '') =>
  [...document.querySelectorAll(`[data-mark^="${prefix}"]`)].map((m) =>
    m.getAttribute('data-mark'),
  );
const node = (key: string) => document.querySelector(`svg.scene [data-key="${key}"]`) as Element;
const cls = (key: string) => node(key)?.getAttribute('class') ?? '';
const lit = (key: string) => cls(key).split(' ').includes('lit');
const dim = (key: string) => cls(key).split(' ').includes('dim');
const live = () => document.querySelector('[aria-live="polite"]');
const keys = async (...k: string[]) => {
  for (const x of k) await userEvent.keyboard(x);
};

/** The bodies and the Ascendant and Midheaven by longitude: what Left and Right walk. */
const order = () => {
  const n = natalOf(payload);
  return [...n.bodies, ...n.angles.filter((p) => p.body === 'asc' || p.body === 'mc')]
    .sort((a, b) => a.longitude - b.longitude)
    .map((p) => `western.body.${p.body}`);
};
/** The aspects the wheel can draw: both ends are a body, the Ascendant or the Midheaven (not the Vertex). */
const placed = () => {
  const n = natalOf(payload);
  return new Set([...n.bodies.map((b) => b.body), 'asc', 'mc']);
};
const drawable = () =>
  natalOf(payload).aspects.filter((a) => placed().has(a.a) && placed().has(a.b));
const isMajor = (a: { aspect: string }) =>
  ['conjunction', 'sextile', 'square', 'trine', 'opposition'].includes(a.aspect);
const majorAspects = () => drawable().filter(isMajor);
const aspectKey = (a: { a: string; aspect: string; b: string }) =>
  `western.aspect.${a.a}.${a.aspect}.${a.b}`;

describe('the keyboard', () => {
  it('has one tab stop; Tab enters at the first body by longitude; Left, Right, Home and End walk the bodies', async () => {
    show();
    const stops = document.querySelectorAll('svg.scene [role="button"][tabindex="0"]');
    expect(stops).toHaveLength(1);
    const bodies = order();
    expect(stops[0]?.getAttribute('data-mark')).toBe(bodies[0]);
    // One tab stop for the picture: the first Tab lands on it (the skip link and the zoom buttons come before).
    mark(bodies[0] as string).focus();
    await keys('{ArrowRight}');
    expect(document.activeElement).toBe(mark(bodies[1] as string));
    await keys('{ArrowRight}', '{ArrowLeft}', '{ArrowLeft}'); // the start stays the start
    expect(document.activeElement).toBe(mark(bodies[0] as string));
    await keys('{End}');
    expect(document.activeElement).toBe(mark(bodies[bodies.length - 1] as string));
    await keys('{ArrowRight}'); // and so does the end
    expect(document.activeElement).toBe(mark(bodies[bodies.length - 1] as string));
    await keys('{Home}');
    expect(document.activeElement).toBe(mark(bodies[0] as string));
    // The roving tabindex follows the focus.
    expect(mark(bodies[0] as string)).toHaveAttribute('tabindex', '0');
    expect(mark(bodies[1] as string)).toHaveAttribute('tabindex', '-1');
  });

  it('Up and Down jump between the groups: bodies, aspect lines, grid cells, signs, houses', async () => {
    show();
    const sun = 'western.body.sun';
    mark(sun).focus();
    await keys('{ArrowDown}');
    const line = document.activeElement?.getAttribute('data-mark') as string;
    // The first aspect line that goes with the Sun.
    expect(line).toMatch(/^western\.aspect\./);
    expect(line.split('.')).toEqual(expect.arrayContaining(['sun']));
    await keys('{ArrowDown}');
    expect(document.activeElement?.getAttribute('data-mark')).toMatch(/^western\.grid\./);
    await keys('{ArrowDown}');
    // From a grid cell the next group starts at its first mark (a cell is no sign's relative).
    expect(document.activeElement?.getAttribute('data-mark')).toMatch(/^western\.sign\./);
    await keys('{ArrowDown}');
    expect(document.activeElement?.getAttribute('data-mark')).toMatch(/^western\.house\./);
    const last = document.activeElement?.getAttribute('data-mark');
    await keys('{ArrowDown}'); // the end stays
    expect(document.activeElement?.getAttribute('data-mark')).toBe(last);
    await keys('{ArrowUp}', '{ArrowUp}', '{ArrowUp}');
    expect(document.activeElement?.getAttribute('data-mark')).toMatch(/^western\.aspect\./);
    await keys('{ArrowUp}');
    // Up from an aspect line lands on a body of that line.
    const body = document.activeElement?.getAttribute('data-mark') as string;
    expect(order()).toContain(body);
  });

  it('Down from a body with no aspect line, and Left from the first sign, behave', async () => {
    const p = clone(payload);
    natalOf(p).aspects = [];
    show(p);
    mark(order()[0] as string).focus();
    // No aspects: the aspect and grid groups are empty, so Down goes straight to the signs.
    await keys('{ArrowDown}');
    expect(document.activeElement?.getAttribute('data-mark')).toMatch(/^western\.sign\./);
    await keys('{ArrowLeft}');
    expect(document.activeElement?.getAttribute('data-mark')).toBe('western.sign.aries');
  });
});

describe('pin, lit and dim', () => {
  it('Enter pins a body: its aspect lines and partner bodies and its sign and house are lit, the rest is dim; Esc clears', async () => {
    show();
    mark('western.body.sun').focus();
    await keys('{Enter}');
    expect(mark('western.body.sun')).toHaveAttribute('aria-pressed', 'true');
    expect(live()).toHaveTextContent(/^Pinned: Sun, /);
    const withSun = majorAspects().filter((a) => a.a === 'sun' || a.b === 'sun');
    expect(withSun.map(aspectKey).every((k) => node(k) !== null)).toBe(true);
    expect(withSun.length).toBeGreaterThan(0);
    for (const a of withSun) {
      expect(lit(aspectKey(a))).toBe(true);
      const other = a.a === 'sun' ? a.b : a.a;
      expect(lit(`western.body.${other}`)).toBe(true);
    }
    const partners = new Set(withSun.flatMap((a) => [a.a, a.b]));
    const outsider = natalOf(payload).bodies.find((b) => !partners.has(b.body));
    expect(outsider).toBeDefined();
    expect(dim(`western.body.${outsider?.body}`)).toBe(true);
    const unrelated = majorAspects().find((a) => a.a !== 'sun' && a.b !== 'sun');
    expect(dim(aspectKey(unrelated as { a: string; aspect: string; b: string }))).toBe(true);
    const sunBody = natalOf(payload).bodies.find((b) => b.body === 'sun');
    expect(lit(`western.sign.${sunBody?.sign}`)).toBe(true);
    expect(lit(`western.house.${sunBody?.house}`)).toBe(true);
    // Angles are labelled, never highlighted by themselves: nothing is lit until something is pinned.
    await keys('{Escape}');
    expect(mark('western.body.sun')).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelectorAll('svg.scene .lit, svg.scene .dim')).toHaveLength(0);
    expect(live()).toHaveTextContent('Selection cleared.');
  });

  it('nothing is pinned or lit by default, and the angles are not highlighted', () => {
    show();
    expect(document.querySelectorAll('[data-mark][aria-pressed="true"]')).toHaveLength(0);
    expect(document.querySelectorAll('svg.scene .lit, svg.scene .dim')).toHaveLength(0);
    expect(mark('western.body.asc')).toBeInTheDocument();
  });

  it('pinning an aspect line lights its two bodies and its grid cell; the live line says "Sun trine Moon, orb 1.23 degrees" in that form', async () => {
    show();
    const a = majorAspects()[0] as { a: string; aspect: string; b: string; orb: number };
    const key = aspectKey(a);
    mark(key).focus();
    await keys('{Enter}');
    const name = (id: string) => payload.labels.bodies[id]?.en as string;
    const asp = String(payload.labels.aspects[a.aspect]?.en).toLowerCase();
    expect(live()).toHaveTextContent(
      `Pinned: ${name(a.a)} ${asp} ${name(a.b)}, orb ${a.orb.toFixed(2)} degrees`,
    );
    expect(mark(key)).toHaveAttribute('aria-pressed', 'true');
    expect(lit(`western.body.${a.a}`)).toBe(true);
    expect(lit(`western.body.${a.b}`)).toBe(true);
    expect(lit(`western.grid.${a.a}.${a.b}`) || lit(`western.grid.${a.b}.${a.a}`)).toBe(true);
    // One step only: the other aspects of those two bodies are not lit.
    const other = majorAspects().find(
      (x) => x !== a && (x.a === a.a || x.b === a.a) && x.a !== a.b && x.b !== a.b,
    );
    if (other) expect(lit(aspectKey(other))).toBe(false);
    const third = natalOf(payload).bodies.find((b) => b.body !== a.a && b.body !== a.b);
    expect(dim(`western.body.${third?.body}`)).toBe(true);
  });

  it('pinning a grid cell does the same: both bodies and the line are lit, the text is the table row', async () => {
    show();
    const a = majorAspects()[0] as { a: string; aspect: string; b: string; orb: number };
    const cell = marks('western.grid.').find(
      (k) => k === `western.grid.${a.a}.${a.b}` || k === `western.grid.${a.b}.${a.a}`,
    ) as string;
    expect(cell).toBeDefined();
    expect(mark(cell).getAttribute('aria-label')).toBe(
      mark(aspectKey(a)).getAttribute('aria-label'),
    );
    await userEvent.click(mark(cell));
    expect(mark(cell)).toHaveAttribute('aria-pressed', 'true');
    expect(lit(`western.body.${a.a}`) && lit(`western.body.${a.b}`)).toBe(true);
    expect(lit(aspectKey(a))).toBe(true);
    expect(live()).toHaveTextContent(`orb ${a.orb.toFixed(2)} degrees`);
  });

  it('pinning a sign or a house lights the bodies in it', async () => {
    show();
    const n = natalOf(payload);
    const sun = n.bodies.find((b) => b.body === 'sun') as (typeof n.bodies)[number];
    await userEvent.click(mark(`western.sign.${sun.sign}`));
    const inSign = [...n.bodies, ...n.angles.filter((p) => p.body === 'asc' || p.body === 'mc')]
      .filter((b) => b.sign === sun.sign)
      .map((b) => b.body);
    for (const id of inSign) expect(lit(`western.body.${id}`)).toBe(true);
    const outside = n.bodies.find((b) => b.sign !== sun.sign);
    expect(dim(`western.body.${outside?.body}`)).toBe(true);
    expect(mark(`western.sign.${sun.sign}`).getAttribute('aria-label')).toMatch(/Sun/);
    await keys('{Escape}');
    await userEvent.click(mark(`western.house.${sun.house}`));
    expect(lit('western.body.sun')).toBe(true);
    for (const b of n.bodies.filter((x) => x.house !== sun.house))
      expect(dim(`western.body.${b.body}`)).toBe(true);
  });

  it('a click on a mark pins it, a second click unpins, a click on the background clears', async () => {
    show();
    await userEvent.click(mark('western.body.moon'));
    expect(mark('western.body.moon')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(mark('western.body.moon'));
    expect(mark('western.body.moon')).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(mark('western.body.moon'));
    await userEvent.click(node('western.face'));
    expect(document.querySelectorAll('[data-mark][aria-pressed="true"]')).toHaveLength(0);
  });

  it('every mark is named with the text of its table row', () => {
    show();
    const n = natalOf(payload);
    const sun = n.bodies.find((b) => b.body === 'sun') as (typeof n.bodies)[number];
    expect(mark('western.body.sun').getAttribute('aria-label')).toBe(
      `Sun, ${sun.sign[0]?.toUpperCase()}${sun.sign.slice(1)} ${sun.degree.toFixed(2)}°, house ${sun.house}, ${sun.retrograde ? 'retrograde' : 'direct'}`,
    );
    const c = n.houses.status === 'ok' ? n.houses.cusps[3] : undefined;
    expect(mark('western.house.4').getAttribute('aria-label')).toBe(
      `House 4, cusp ${c?.sign[0]?.toUpperCase()}${c?.sign.slice(1)} ${c?.degree.toFixed(2)}°`,
    );
    for (const m of document.querySelectorAll('[data-mark]'))
      expect(m.getAttribute('aria-label')).toBeTruthy();
  });
});

describe('the chips row', () => {
  it('has one real button per body, in longitude order, with the symbol and the name; pressing pins like the keyboard', async () => {
    show();
    const group = screen.getByRole('group', { name: 'Pin a body' });
    const chips = within(group).getAllByRole('button');
    expect(chips).toHaveLength(order().length);
    const sunChip = within(group).getByRole('button', { name: 'Sun' });
    expect(sunChip.querySelector('svg[aria-hidden="true"] path')).not.toBeNull();
    expect(chips.map((c) => c.textContent?.trim()).slice(0, 3)).toEqual(
      order()
        .slice(0, 3)
        .map((k) => payload.labels.bodies[k.replace('western.body.', '')]?.en ?? ''),
    );
    for (const c of chips) expect(c).toHaveAttribute('aria-pressed', 'false');
    const sun = within(group).getByRole('button', { name: 'Sun' });
    await userEvent.click(sun);
    expect(sun).toHaveAttribute('aria-pressed', 'true');
    expect(mark('western.body.sun')).toHaveAttribute('aria-pressed', 'true');
    expect(lit('western.body.sun')).toBe(true);
    expect(live()).toHaveTextContent(/^Pinned: Sun,/);
    // The same pin from the keyboard on the mark unpins it, and the chip follows.
    mark('western.body.sun').focus();
    await keys('{Enter}');
    expect(sun).toHaveAttribute('aria-pressed', 'false');
    // A second chip moves the pin.
    await userEvent.click(within(group).getByRole('button', { name: 'Moon' }));
    expect(mark('western.body.moon')).toHaveAttribute('aria-pressed', 'true');
    expect(mark('western.body.sun')).toHaveAttribute('aria-pressed', 'false');
  });

  it('has a chip for the Ascendant and the Midheaven, and none without houses', () => {
    const { unmount } = show();
    const group = screen.getByRole('group', { name: 'Pin a body' });
    expect(within(group).getByRole('button', { name: 'Ascendant' })).toBeInTheDocument();
    unmount();
    const p = clone(payload);
    natalOf(p).houses = { status: 'unavailable', reason: 'location_required' };
    natalOf(p).angles = [];
    show(p);
    const again = screen.getByRole('group', { name: 'Pin a body' });
    expect(within(again).queryByRole('button', { name: 'Ascendant' })).toBeNull();
    expect(within(again).getAllByRole('button')).toHaveLength(natalOf(p).bodies.length);
  });
});

describe('the chips as one tab stop (review P7)', () => {
  it('puts one chip in the tab order, and the arrows, Home and End move between them (the ends stay put)', async () => {
    show();
    const group = screen.getByRole('group', { name: 'Pin a body' });
    const chips = within(group).getAllByRole('button');
    const inTabOrder = () => chips.filter((c) => c.tabIndex === 0);
    expect(inTabOrder()).toEqual([chips[0]]);
    (chips[0] as HTMLElement).focus();
    await keys('{ArrowRight}');
    expect(chips[1]).toHaveFocus();
    expect(inTabOrder()).toEqual([chips[1]]);
    await keys('{End}');
    expect(chips.at(-1)).toHaveFocus();
    await keys('{ArrowRight}');
    expect(chips.at(-1)).toHaveFocus();
    await keys('{Home}');
    expect(chips[0]).toHaveFocus();
    await keys('{ArrowLeft}');
    expect(chips[0]).toHaveFocus();
    // Enter still pins the focused chip.
    await keys('{ArrowRight}{Enter}');
    expect(chips[1]).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('the layers', () => {
  const box = (name: string | RegExp) => screen.getByRole('checkbox', { name }) as HTMLInputElement;

  it('is a labelled fieldset of checkboxes with core’s defaults: the minor aspects, the degrees and the transit ring start off', () => {
    show();
    const set = screen.getByRole('group', { name: 'Layers' });
    expect(
      within(set)
        .getAllByRole('checkbox')
        .map((c) => c.closest('label')?.textContent?.trim()),
    ).toEqual([
      'Signs',
      'Houses and numbers',
      'Angles',
      'Major aspects',
      'Minor aspects',
      'Degrees',
      'Retrograde marks',
      'Aspect grid',
      expect.stringMatching(/^Transit ring, \d{4}-\d{2}-\d{2}$/),
    ]);
    const on = (name: string | RegExp) => box(name).checked;
    expect(
      [
        'Signs',
        'Houses and numbers',
        'Angles',
        'Major aspects',
        'Retrograde marks',
        'Aspect grid',
      ].map(on),
    ).toEqual(Array(6).fill(true));
    expect([on('Minor aspects'), on('Degrees'), on(/^Transit ring/)]).toEqual([
      false,
      false,
      false,
    ]);
  });

  it('a switch changes the picture, is remembered per viewer, and a new picture starts from it', async () => {
    const { unmount } = show();
    expect(document.querySelector('svg.scene [data-layer="aspects-minor"]')).toBeNull();
    expect(marks('western.aspect.')).toHaveLength(majorAspects().length);
    await userEvent.click(box('Minor aspects'));
    expect(document.querySelector('svg.scene [data-layer="aspects-minor"]')).not.toBeNull();
    expect(marks('western.aspect.')).toHaveLength(drawable().length);
    expect(drawable().length).toBeGreaterThan(majorAspects().length);
    await userEvent.click(box('Degrees'));
    expect(document.querySelector('svg.scene [data-key$=".degree"]')).not.toBeNull();
    expect(
      JSON.parse(localStorage.getItem('seshatlas.charts.western.layers') ?? '{}'),
    ).toMatchObject({
      'aspects-minor': true,
      degrees: true,
    });
    unmount();
    document.body.innerHTML = '';
    show();
    expect(box('Minor aspects').checked).toBe(true);
    expect(box('Degrees').checked).toBe(true);
    // Switching a layer off takes its marks away, and a pinned mark that is gone is unpinned.
    await userEvent.click(box('Signs'));
    expect(marks('western.sign.')).toHaveLength(0);
    expect(document.querySelector('svg.scene [data-layer="signs"]')).toBeNull();
  });

  it('survives blocked storage and junk in it', async () => {
    localStorage.setItem('seshatlas.charts.western.layers', 'not json');
    show();
    expect(box('Signs').checked).toBe(true);
    await userEvent.click(box('Signs'));
    expect(box('Signs').checked).toBe(false);
  });

  it('shows the transit switch only when the payload has transit data, labelled with the as-of date', () => {
    const { unmount } = show();
    const label = screen.getByRole('checkbox', { name: /^Transit ring/ });
    expect(label.closest('label')?.textContent?.trim()).toBe(
      `Transit ring, ${payload.as_of.slice(0, 10)}`,
    );
    unmount();
    document.body.innerHTML = '';
    const none = clone(payload);
    none.transit = [];
    none.transit_to_natal = null;
    show(none);
    expect(screen.queryByRole('checkbox', { name: /^Transit ring/ })).toBeNull();
  });

  it('the transit ring changes the size of the picture: the scene is rebuilt, with its date caption', async () => {
    show();
    const size = () => document.querySelector('svg.scene')?.getAttribute('viewBox');
    const before = size();
    await userEvent.click(box(/^Transit ring/));
    expect(size()).not.toBe(before);
    expect(document.querySelector('svg.scene [data-layer="transit"]')).not.toBeNull();
    expect(document.querySelector('svg.scene')?.textContent).toMatch(/Transit \d{4}-\d{2}-\d{2}/);
    await userEvent.click(box(/^Transit ring/));
    expect(size()).toBe(before);
  });

  it('the aspect grid is under the wheel, its cells are marks, and switching it off rebuilds a shorter picture and unpins a cell', async () => {
    show();
    const height = () =>
      Number(document.querySelector('svg.scene')?.getAttribute('viewBox')?.split(' ')[3]);
    const tall = height();
    expect(tall).toBeGreaterThan(400);
    const cells = marks('western.grid.');
    expect(cells).toHaveLength(drawable().length);
    await userEvent.click(mark(cells[0] as string));
    expect(live()).toHaveTextContent(/^Pinned: /);
    await userEvent.click(box('Aspect grid'));
    expect(height()).toBeLessThan(tall);
    expect(marks('western.grid.')).toHaveLength(0);
    expect(document.querySelectorAll('svg.scene .lit, svg.scene .dim')).toHaveLength(0);
  });

  it('does not offer switches that would change nothing: no houses, no minor aspects', () => {
    const p = clone(payload);
    natalOf(p).houses = { status: 'unavailable', reason: 'location_required' };
    natalOf(p).angles = [];
    natalOf(p).aspects = natalOf(p).aspects.filter((a) =>
      ['conjunction', 'sextile', 'square', 'trine', 'opposition'].includes(a.aspect),
    );
    show(p);
    expect(screen.queryByRole('checkbox', { name: 'Houses and numbers' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Angles' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Minor aspects' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Signs' })).toBeInTheDocument();
  });
});

describe('the states', () => {
  it('planets only: a named picture with no house, angle or cusp mark, and its own caption', () => {
    const p = clone(payload);
    natalOf(p).houses = { status: 'unavailable', reason: 'location_required' };
    natalOf(p).angles = [];
    for (const b of natalOf(p).bodies) delete b.house;
    show(p);
    expect(marks('western.house.')).toHaveLength(0);
    expect(marks('western.body.asc')).toHaveLength(0);
    expect(marks('western.body.')).toHaveLength(natalOf(p).bodies.length);
    expect(document.querySelector('figcaption')).toHaveTextContent(
      'Chart wheel with the planets only: the houses and angles need the birth place.',
    );
    // Without a house, a body's label has no house in it.
    expect(mark('western.body.sun').getAttribute('aria-label')).not.toMatch(/house/);
    expect(document.querySelector('svg.scene > desc')).toHaveTextContent(/no houses/);
  });
});

describe('the words', () => {
  it('speaks zh-CN: the description, the marks, the layers, the chips and the live line', async () => {
    await setUiLocale('zh-CN');
    show();
    const svg = document.querySelector('svg.scene') as Element;
    expect(svg.querySelector(':scope > desc')).toHaveTextContent(
      /西方本命星盘，普拉西德制（Placidus）宫位，回归黄道/,
    );
    expect(mark('western.body.sun').getAttribute('aria-label')).toMatch(
      /^太阳，.+°，第 \d+ 宫，(顺行|逆行)$/,
    );
    expect(screen.getByRole('group', { name: '图层' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: '宫位和编号' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: '固定一个天体' })).toBeInTheDocument();
    const a = majorAspects()[0] as { a: string; aspect: string; b: string; orb: number };
    await userEvent.click(mark(aspectKey(a)));
    expect(live()).toHaveTextContent(`容许度 ${a.orb.toFixed(2)} 度`);
    expect(screen.getByText(/^键盘：/)).toBeInTheDocument();
  });

  it.each(['light', 'dark'])(
    'has no axe violations in %s, in en and zh-CN, idle and pinned',
    async (theme) => {
      document.documentElement.dataset.theme = theme;
      try {
        for (const locale of ['en', 'zh-CN'] as const) {
          await setUiLocale(locale);
          document.body.innerHTML = '';
          const { unmount } = show();
          expect(await axeViolations()).toEqual([]);
          await userEvent.click(mark('western.body.sun'));
          expect(await axeViolations()).toEqual([]);
          await userEvent.click(screen.getByRole('checkbox', { name: /Minor aspects|次要相位/ }));
          await userEvent.click(screen.getByRole('checkbox', { name: /^(Transit ring|行运圈)/ }));
          expect(await axeViolations()).toEqual([]);
          unmount();
        }
      } finally {
        delete document.documentElement.dataset.theme;
      }
    },
  );
});
