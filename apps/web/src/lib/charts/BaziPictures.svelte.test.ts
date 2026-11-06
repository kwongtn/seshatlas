// The two pictures of the 八字 tab (M7.3b, ADR-0070), from real core payloads (a person born 1990-03-15 08:30 in Shanghai): the
// pillars picture (a core scene drawn through the generic figure: four pillars, the 大运 strip, the element bars) and the
// sky at birth. The marks carry the words of the table rows, the arrow keys, pin, order switch and notes work, and the
// whole is clean under axe in both themes and languages. The tables themselves are unchanged.
import type { BaziPayload, WesternPayload } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import BaziHarness from '../../test/BaziHarness.svelte';
import { setUiLocale } from '../i18n/index.svelte.js';
import BaziChart from './BaziChart.svelte';
import { baziSkyRows } from './bazi-sky.js';
import { baziPayload, westernPayload } from './payload.js';
import { chartsFixture } from './test-fixtures.js';

let bazi: BaziPayload;
let western: WesternPayload;
beforeAll(async () => {
  const charts = await chartsFixture();
  bazi = baziPayload(charts.find((c) => c.provider_id === 'bazi')?.payload) as BaziPayload;
  western = westernPayload(
    charts.find((c) => c.provider_id === 'western-astrology')?.payload,
  ) as WesternPayload;
});
beforeEach(async () => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  await setUiLocale('en');
});
afterEach(() => {
  vi.restoreAllMocks();
  return setUiLocale('en');
});

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const show = (props: { payload?: BaziPayload; western?: WesternPayload | null } = {}) =>
  render(BaziChart, { payload: props.payload ?? bazi, western: props.western ?? western });
const marks = () => [...document.querySelectorAll<SVGElement>('[data-mark]')];
const keysOf = (prefix: string) =>
  marks()
    .map((m) => m.getAttribute('data-mark') as string)
    .filter((k) => k.startsWith(prefix));
const markOf = (key: string) => document.querySelector(`[data-mark="${key}"]`) as SVGElement;
const node = (key: string) => document.querySelector(`[data-key="${key}"]`);
const cls = (key: string) => node(key)?.getAttribute('class') ?? '';
const here = () => document.activeElement?.getAttribute('data-mark');
const POS = ['year', 'month', 'day', 'hour'] as const;
const text = (el: Element | null | undefined) => el?.textContent?.trim() ?? '';

describe('the 八字 pillars picture', () => {
  it('is a labelled group of 14 marks (4 pillars, 10 cycles) with nothing pinned and one tab stop', () => {
    show();
    expect(screen.getByRole('group', { name: 'Four Pillars (BaZi) chart' })).toBeInTheDocument();
    expect(keysOf('bazi.pillar')).toEqual(POS.map((k) => `bazi.pillar.${k}`));
    expect(keysOf('bazi.dayun')).toHaveLength(Math.min(10, bazi.da_yun.cycles.length));
    expect(document.querySelectorAll('[data-mark][aria-pressed="true"]')).toHaveLength(0);
    expect(document.querySelectorAll('.lit, .dim')).toHaveLength(0);
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(2); // one per picture
    expect(screen.getAllByRole('link', { name: 'Skip to the table' })).toHaveLength(2);
    expect(screen.getByRole('heading', { name: '四柱图 · pillars picture' })).toBeInTheDocument();
  });

  it('gives each mark the text of its row in the pillars table and in the luck table', () => {
    show();
    const pillars = screen.getByRole('table', { name: '四柱 · the four pillars' });
    const heads = within(pillars)
      .getAllByRole('columnheader')
      .map((h) => text(h));
    const rows = within(pillars)
      .getAllByRole('row')
      .slice(1)
      .map((r) => ({
        head: text(within(r).getByRole('rowheader')),
        cells: within(r)
          .getAllByRole('cell')
          .map((c) => text(c)),
      }));
    POS.forEach((k, i) => {
      const [ganzhi, ...rest] = rows;
      const expected = `${heads[i]} ${ganzhi?.cells[i]}: ${rest.map((r) => `${r.head} ${r.cells[i]}`).join('; ')}`;
      expect(markOf(`bazi.pillar.${k}`).getAttribute('aria-label')).toBe(expected);
    });
    const luck = screen.getByRole('table', { name: /luck cycles/ });
    const cols = within(luck)
      .getAllByRole('columnheader')
      .map((h) => text(h));
    const cycles = within(luck).getAllByRole('row').slice(1);
    cycles.forEach((row, i) => {
      const cells = within(row)
        .getAllByRole('cell')
        .map((c) => text(c));
      const expected = `${text(within(row).getByRole('rowheader'))}: ${[1, 2, 3].map((n) => `${cols[n]} ${cells[n - 1]}`).join('; ')}`;
      expect(markOf(`bazi.dayun.${i}`).getAttribute('aria-label')).toBe(expected);
    });
  });

  it('draws the same characters, the one current cycle and the element counts as the tables', () => {
    show();
    for (const k of POS) {
      const p = bazi.pillars[k];
      expect(text(node(`bazi.pillar.${k}.stem.char`))).toBe(p.stem);
      expect(text(node(`bazi.pillar.${k}.branch.char`))).toBe(p.branch);
      p.hidden_stems.forEach((h, i) => {
        expect(text(node(`bazi.pillar.${k}.hidden.${i}.char`))).toBe(h);
      });
    }
    // The day pillar is the 日主: its ten god is written so, and its frame is heavier.
    expect(text(node('bazi.pillar.day.name'))).toBe('日柱 · day');
    expect(node('bazi.pillar.day.frame')).toHaveAttribute('stroke-width', '3');
    expect(document.querySelector('[data-key="bazi.god.日主.0"]')).not.toBeNull();
    const now = bazi.liu_nian.da_yun_index as number;
    const words = [...document.querySelectorAll('[data-key$=".now"]')];
    expect(words.map((w) => w.getAttribute('data-key'))).toEqual([`bazi.dayun.${now}.now`]);
    expect(text(words[0])).toBe('current');
    const names = { 木: 'wood', 火: 'fire', 土: 'earth', 金: 'metal', 水: 'water' } as const;
    for (const [e, n] of Object.entries(bazi.element_counts.visible)) {
      const key = `bazi.element.${names[e as keyof typeof names]}`;
      expect(text(node(`${key}.count`))).toBe(String(n));
      expect(text(node(`${key}.hidden`))).toBe(
        `(${bazi.element_counts.with_hidden_stems[e as keyof typeof names]})`,
      );
    }
  });

  it('marks no cycle before the first one starts', () => {
    const early = clone(bazi);
    early.liu_nian.da_yun_index = null;
    show({ payload: early });
    expect(document.querySelectorAll('[data-key$=".now"]')).toHaveLength(0);
    expect(keysOf('bazi.dayun')).toHaveLength(Math.min(10, early.da_yun.cycles.length));
  });

  it('walks with the arrow keys: along the pillars, down to the strip, along it, back up; the ends stay', async () => {
    show();
    markOf('bazi.pillar.year').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(here()).toBe('bazi.pillar.month');
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(here()).toBe('bazi.pillar.hour'); // the right end stays
    await userEvent.keyboard('{Home}');
    expect(here()).toBe('bazi.pillar.year');
    await userEvent.keyboard('{End}');
    expect(here()).toBe('bazi.pillar.hour');
    await userEvent.keyboard('{ArrowUp}');
    expect(here()).toBe('bazi.pillar.hour');
    // Down: the cycle of the first row under the pillar; then the second row; its bottom edge stays.
    await userEvent.keyboard('{ArrowDown}');
    expect(here()).toBe('bazi.dayun.4');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(here()).toBe('bazi.dayun.9');
    await userEvent.keyboard('{ArrowUp}{ArrowLeft}');
    expect(here()).toBe('bazi.dayun.3');
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    expect(here()).toBe('bazi.dayun.5'); // the strip reads on into its second row
    await userEvent.keyboard('{Home}');
    expect(here()).toBe('bazi.dayun.0');
    await userEvent.keyboard('{End}');
    expect(here()).toBe('bazi.dayun.9');
    await userEvent.keyboard('{Home}{ArrowUp}');
    expect(here()).toBe('bazi.pillar.year'); // up from the first row: the pillar above
    // One tab stop in the picture, wherever the focus is.
    expect(keysOf('bazi.pillar').filter((k) => markOf(k).getAttribute('tabindex') === '0')).toEqual(
      ['bazi.pillar.year'],
    );
    expect(keysOf('bazi.dayun').filter((k) => markOf(k).getAttribute('tabindex') === '0')).toEqual(
      [],
    );
  });

  it('pins a pillar with Enter: its stem, branch, hidden stems and ten god stay lit, the rest dims; Esc clears', async () => {
    show();
    markOf('bazi.pillar.day').focus();
    await userEvent.keyboard('{Enter}');
    expect(markOf('bazi.pillar.day')).toHaveAttribute('aria-pressed', 'true');
    const day = bazi.pillars.day;
    for (const part of [
      'bazi.pillar.day',
      'bazi.pillar.day.stem',
      'bazi.pillar.day.branch',
      ...day.hidden_stems.map((_, i) => `bazi.pillar.day.hidden.${i}`),
      'bazi.god.日主',
    ])
      expect(cls(part), part).toContain('lit');
    for (const other of [
      'bazi.pillar.year',
      'bazi.pillar.hour',
      'bazi.dayun.0',
      'bazi.element.fire',
    ])
      expect(cls(other), other).toContain('dim');
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent(
      `Pinned: ${markOf('bazi.pillar.day').getAttribute('aria-label')}`,
    );
    await userEvent.keyboard(' '); // a second press unpins; the focused pillar still previews
    expect(document.querySelectorAll('[data-mark][aria-pressed="true"]')).toHaveLength(0);
    await userEvent.keyboard('{Enter}{Escape}');
    expect(document.querySelectorAll('.lit, .dim, [data-mark][aria-pressed="true"]')).toHaveLength(
      0,
    );
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('Selection cleared.');
  });

  it('pins a cycle: it and the day pillar it is measured from stay lit', async () => {
    show();
    markOf('bazi.dayun.2').focus();
    await userEvent.click(markOf('bazi.dayun.2'));
    for (const key of [
      'bazi.dayun.2',
      'bazi.pillar.day',
      'bazi.pillar.day.stem',
      'bazi.pillar.day.frame',
    ])
      expect(cls(key), key).toContain('lit');
    for (const key of ['bazi.dayun.3', 'bazi.pillar.year', 'bazi.pillar.hour'])
      expect(cls(key), key).toContain('dim');
    await userEvent.click(document.querySelector('svg.scene') as Element); // the background clears
    expect(document.querySelectorAll('.lit, .dim')).toHaveLength(0);
  });

  it('reads right to left on request, follows what the eye sees, and remembers the choice', async () => {
    const first = show();
    expect(screen.getByRole('radio', { name: '年月日时 · year first' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: '时日月年 · hour first' }));
    expect(localStorage.getItem('seshatlas.charts.bazi.order')).toBe('rtl');
    expect(keysOf('bazi.pillar')).toEqual(POS.toReversed().map((k) => `bazi.pillar.${k}`));
    const x = (k: string) => Number(node(`bazi.pillar.${k}.frame`)?.getAttribute('x'));
    expect(x('hour')).toBeLessThan(x('year'));
    // The keys do not change with the order; Right still goes to the next one on the right.
    markOf('bazi.pillar.hour').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(here()).toBe('bazi.pillar.day');
    await userEvent.keyboard('{End}');
    expect(here()).toBe('bazi.pillar.year');
    first.unmount();
    show();
    expect(screen.getByRole('radio', { name: '时日月年 · hour first' })).toBeChecked();
    expect(keysOf('bazi.pillar')[0]).toBe('bazi.pillar.hour');
    await userEvent.click(screen.getByRole('radio', { name: '年月日时 · year first' }));
    expect(localStorage.getItem('seshatlas.charts.bazi.order')).toBe('ltr');
  });

  it('draws in the default order with a blocked storage and never throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    show();
    expect(keysOf('bazi.pillar')[0]).toBe('bazi.pillar.year');
    await userEvent.click(screen.getByRole('radio', { name: '时日月年 · hour first' }));
    expect(keysOf('bazi.pillar')[0]).toBe('bazi.pillar.hour');
  });

  it('keeps the skip link on the tables', async () => {
    show();
    await userEvent.click(screen.getAllByRole('link', { name: 'Skip to the table' })[0] as Element);
    const twin = document.activeElement as HTMLElement;
    expect(
      within(twin).getByRole('table', { name: '四柱 · the four pillars' }),
    ).toBeInTheDocument();
    expect(within(twin).getByRole('table', { name: /luck cycles/ })).toBeInTheDocument();
  });

  it('keeps the characters alone in an English interface left on auto (ADR-0058)', () => {
    show();
    expect(text(node('bazi.pillar.day.name'))).toBe('日柱 · day');
    expect(text(node('bazi.god.日主.0'))).toBe('日主');
    expect(node('bazi.god.日主.1')).toBeNull();
    expect(text(node('bazi.pillar.year.stem.element'))).toBe(bazi.pillars.year.stem_element);
  });

  it('adds the English gloss once English was chosen, in the chart language of its own', () => {
    render(BaziHarness, { payload: bazi, western, lang: 'en' });
    expect(text(node('bazi.god.日主.1'))).toBe('Day Master');
    expect(text(node('bazi.pillar.year.stem.element'))).toMatch(/^[木火土金水] \(\w+\)$/);
    expect(text(node('bazi.element.wood.name'))).toBe('木 (Wood)');
  });

  it('writes a Traditional chart in an English interface, and keeps the branch 丑 (the converter would write 醜)', async () => {
    const odd = clone(bazi);
    odd.pillars.hour = { ...odd.pillars.hour, branch: '丑', ganzhi: '丁丑' };
    odd.da_yun.cycles[0] = {
      ...(odd.da_yun.cycles[0] as (typeof odd.da_yun.cycles)[0]),
      ganzhi: '己丑',
    };
    await setUiLocale('zh-TW');
    render(BaziHarness, { payload: odd, western, lang: 'zh-TW' });
    expect(screen.getByRole('group', { name: '八字命盤' })).toBeInTheDocument();
    expect(text(node('bazi.pillar.hour.branch.char'))).toBe('丑');
    expect(text(node('bazi.dayun.0.ganzhi'))).toBe('己丑');
    expect(markOf('bazi.pillar.hour').getAttribute('aria-label')).toContain('丁丑');
    expect(document.body.textContent).not.toContain('醜');
    // 偏财 -> 偏財 and so on: the ten gods on the picture are the Traditional forms.
    expect(text(document.querySelector('[data-key^="bazi.god."]'))).not.toMatch(/[财杀伤]/);
  });

  it('reads in 简体中文', async () => {
    await setUiLocale('zh-CN');
    show();
    expect(screen.getByRole('group', { name: '八字命盘' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '时日月年' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: '跳到表格' })).toHaveLength(2);
    expect(text(node('bazi.row.hidden'))).toBe('藏干');
  });

  it('prints no reading of the chart', () => {
    show();
    const picture = document.querySelector('svg.scene')?.textContent ?? '';
    expect(picture).not.toMatch(/strong|weak|lucky|favourable/i);
  });
});

describe('the 八字 sky at birth', () => {
  const skyMarks = () => keysOf('bazi.sky.body');

  it('is a labelled group of seven marks in longitude order, south up', () => {
    show();
    expect(screen.getByRole('group', { name: 'Sky at birth (BaZi ring)' })).toBeInTheDocument();
    const rows = baziSkyRows(western) ?? [];
    expect(skyMarks()).toEqual(
      [...rows].sort((a, b) => a.lon - b.lon).map((r) => `bazi.sky.body.${r.body}`),
    );
    expect(skyMarks()).toHaveLength(7);
    const at = (key: string) => ({
      x: Number(node(key)?.getAttribute('x')),
      y: Number(node(key)?.getAttribute('y')),
    });
    // 午 above 子, 卯 left of 酉; the solstices and equinoxes on the same axes.
    expect(at('bazi.sky.branch.午.name').y).toBeLessThan(at('bazi.sky.branch.子.name').y);
    expect(at('bazi.sky.branch.卯.name').x).toBeLessThan(at('bazi.sky.branch.酉.name').x);
    expect(at('bazi.sky.term.夏至.name').y).toBeLessThan(30);
    expect(at('bazi.sky.term.冬至.name').y).toBeGreaterThan(370);
    expect(
      document.querySelectorAll('[data-key^="bazi.sky.branch."][data-key$=".sector"]'),
    ).toHaveLength(12);
    expect(
      document.querySelectorAll('[data-key^="bazi.sky.term."][data-key$=".name"]'),
    ).toHaveLength(24);
    expect(screen.getAllByText(/south-up layout.*longitude increases clockwise/)).toHaveLength(1);
  });

  it('is drawn from the rows of the table, and the table is those rows; each mark carries its row', () => {
    show();
    const rows = baziSkyRows(western) ?? [];
    const table = screen.getByRole('table', { name: /Positions in the sky at birth/ });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Body', 'Longitude (tropical)', '月支 · month branch', '节气 · latest solar term']);
    const heads = within(table)
      .getAllByRole('columnheader')
      .map((h) => text(h));
    const trs = within(table).getAllByRole('row').slice(1);
    expect(trs).toHaveLength(rows.length);
    rows.forEach((r, i) => {
      const tr = trs[i] as HTMLElement;
      const cells = within(tr)
        .getAllByRole('cell')
        .map((c) => text(c));
      expect(cells[0]).toBe(`${r.lon.toFixed(2)}°`);
      expect(cells[1]).toBe(r.branch);
      expect(cells[2]).toContain(r.termName);
      const expected = `${text(within(tr).getByRole('rowheader'))}: ${[1, 2, 3].map((n) => `${heads[n]} ${cells[n - 1]}`).join('; ')}`;
      expect(markOf(`bazi.sky.body.${r.body}`).getAttribute('aria-label')).toBe(expected);
    });
    expect(text(within(trs[0] as HTMLElement).getByRole('rowheader'))).toBe('Sun 太阳');
    // The Sun's own line and the phone twin hold the same seven bodies.
    expect(
      within(screen.getByRole('list', { name: /Positions in the sky/ })).getAllByRole('listitem', {
        hidden: true,
      }),
    ).toHaveLength(7);
  });

  it('walks along the longitude with Left and Right, Home and End; Up and Down stay', async () => {
    show();
    const order = skyMarks();
    markOf(order[0] as string).focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(here()).toBe(order[0]);
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    expect(here()).toBe(order[2]);
    await userEvent.keyboard('{ArrowUp}{ArrowDown}');
    expect(here()).toBe(order[2]);
    await userEvent.keyboard('{End}');
    expect(here()).toBe(order[6]);
    await userEvent.keyboard('{ArrowRight}');
    expect(here()).toBe(order[6]);
    await userEvent.keyboard('{Home}');
    expect(here()).toBe(order[0]);
    expect(skyMarks().filter((k) => markOf(k).getAttribute('tabindex') === '0')).toEqual([
      order[0],
    ]);
  });

  it('pins a body: its month branch and its solar term stay lit, the other bodies dim; Esc clears', async () => {
    show();
    const sun = (baziSkyRows(western) ?? []).find((r) => r.body === 'sun');
    expect(sun?.branch).toBe('卯'); // 1990-03-15: after 惊蛰, before 春分
    markOf('bazi.sky.body.sun').focus();
    await userEvent.keyboard('{Enter}');
    expect(markOf('bazi.sky.body.sun')).toHaveAttribute('aria-pressed', 'true');
    for (const key of ['bazi.sky.body.sun', 'bazi.sky.branch.卯', `bazi.sky.term.${sun?.termName}`])
      expect(cls(key), key).toContain('lit');
    expect(cls('bazi.sky.branch.午')).toContain('dim');
    expect(cls('bazi.sky.term.夏至')).toContain('dim');
    expect(cls('bazi.sky.body.saturn')).toContain('dim');
    expect(document.querySelectorAll('[aria-live="polite"]')[1]).toHaveTextContent(
      `Pinned: ${markOf('bazi.sky.body.sun').getAttribute('aria-label')}`,
    );
    await userEvent.keyboard('{Escape}');
    expect(document.querySelectorAll('.lit, .dim, [data-mark][aria-pressed="true"]')).toHaveLength(
      0,
    );
  });

  it('highlights the Sun’s month sector with a heavier outline, the one the table names', () => {
    show();
    const heavy = [...document.querySelectorAll('[data-key$=".sector"]')].filter(
      (n) => n.getAttribute('stroke-width') === '2.5',
    );
    expect(heavy.map((n) => n.getAttribute('data-key'))).toEqual(['bazi.sky.branch.卯.sector']);
  });

  it('states no mismatch when the Sun’s sector is the month pillar’s branch, and a neutral note when not', () => {
    const same = show();
    expect(same.container.querySelector('.note')).toBeNull();
    same.unmount();
    const other = clone(bazi);
    other.pillars.month.branch = '辰';
    const { container } = show({ payload: other });
    expect(container.querySelector('.note')).toHaveTextContent(
      'The Sun is in the 卯 sector, but the month pillar’s branch is 辰.',
    );
    // Neither is "fixed": the table still says 卯, and the picture says both in its foot.
    expect(container.querySelector('tbody td:nth-child(3)')).toHaveTextContent('卯');
    expect(text(node('bazi.sky.foot.1'))).toBe('Sun sector 卯; month pillar 辰.');
  });

  it('brings a sidereal chart to the tropical zodiac with the natal ayanamsa, and says so', () => {
    const sidereal = clone(western);
    sidereal.options.zodiac = 'sidereal';
    sidereal.options.ayanamsa_degrees = { as_of: 24.2, natal: 23.7 };
    const natal = sidereal.natal as Extract<WesternPayload['natal'], { status: 'ok' }>;
    const sun = natal.bodies.find((b) => b.body === 'sun') as { longitude: number };
    const tropicalSun = sun.longitude;
    sun.longitude = Math.round(((((tropicalSun - 23.7) % 360) + 360) % 360) * 100) / 100;
    const { container } = show({ western: sidereal });
    expect(container.querySelector('tbody td')).toHaveTextContent(`${tropicalSun.toFixed(2)}°`);
    expect(container.textContent).toContain('adding 23.7° (the ayanamsa at birth)');
    expect(text(node('bazi.sky.foot.1'))).toBe('Sidereal moved to tropical (ayanamsa 23.7°)');
  });

  it('draws no ring when the sidereal chart gives no ayanamsa, and says why', () => {
    for (const ayanamsa_degrees of [null, { as_of: 24.2, natal: null }] as const) {
      const sidereal = clone(western);
      sidereal.options.zodiac = 'sidereal';
      sidereal.options.ayanamsa_degrees = ayanamsa_degrees;
      const { container, unmount } = show({ western: sidereal });
      expect(skyMarks()).toHaveLength(0);
      expect(
        screen.queryByRole('table', { name: /Positions in the sky at birth/ }),
      ).not.toBeInTheDocument();
      expect(container).toHaveTextContent('does not give its ayanamsa at birth');
      unmount();
    }
  });

  it('draws no ring without a western chart or natal positions, shows the note, and keeps the pillars picture and the tables', () => {
    const none = render(BaziChart, { payload: bazi, western: null });
    expect(skyMarks()).toHaveLength(0);
    expect(screen.queryByRole('group', { name: 'Sky at birth (BaZi ring)' })).toBeNull();
    expect(none.container).toHaveTextContent('The sky at birth comes from the western chart');
    expect(keysOf('bazi.pillar')).toHaveLength(4);
    expect(screen.getByRole('table', { name: '四柱 · the four pillars' })).toBeInTheDocument();
    none.unmount();
    const unknown = clone(western);
    unknown.natal = { status: 'not_computable', reason: 'BIRTH_TIME_UNKNOWN' };
    const { container } = show({ western: unknown });
    expect(skyMarks()).toHaveLength(0);
    expect(container).toHaveTextContent('The natal chart needs a known birth time.');
    expect(screen.getByRole('heading', { name: '天体图 · sky at birth' })).toBeInTheDocument();
  });

  it('reads in 简体中文 and 繁體中文', async () => {
    await setUiLocale('zh-CN');
    const simplified = show();
    expect(screen.getByRole('group', { name: '出生时的天象（八字天体图）' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /出生时的天象位置/ })).toBeInTheDocument();
    expect(simplified.container.textContent).toContain('卯月，在惊蛰与春分之间。');
    expect(text(node('bazi.sky.term.惊蛰.name'))).toBe('惊蛰');
    simplified.unmount();
    await setUiLocale('zh-TW');
    const { container } = show();
    expect(container.querySelector('h4')).toHaveTextContent('四柱圖');
    expect(container.textContent).toContain('卯月，在驚蟄與春分之間。');
    expect(text(node('bazi.sky.term.惊蛰.name'))).toBe('驚蟄');
  });
});

describe('BaziChart', () => {
  it('shows the pillars picture, then the sky, then the tables', () => {
    const { container } = show();
    const parts = [...container.querySelectorAll('.chart > section, .chart > dl')].map(
      (n) => n.querySelector('h4')?.textContent ?? n.tagName,
    );
    expect(parts.slice(0, 3)).toEqual(['四柱图 · pillars picture', '天体图 · sky at birth', 'DL']);
    expect(screen.getByRole('table', { name: '四柱 · the four pillars' })).toBeInTheDocument();
  });

  const cases = [
    ['light', 'zh-CN'],
    ['dark', 'zh-CN'],
    ['light', 'en'],
    ['dark', 'en'],
  ] as const;
  it.each(cases)(
    'has no axe violations in %s, %s, idle and with a pillar and a body pinned',
    async (theme, lang) => {
      document.documentElement.dataset.theme = theme;
      await setUiLocale(lang);
      try {
        show();
        expect(await axeViolations()).toEqual([]);
        markOf('bazi.pillar.day').focus();
        await userEvent.keyboard('{Enter}');
        markOf('bazi.sky.body.sun').focus();
        await userEvent.keyboard('{Enter}');
        await userEvent.click(screen.getByRole('radio', { name: /^时日月年/ }));
        await waitFor(() => expect(keysOf('bazi.pillar')[0]).toBe('bazi.pillar.hour'));
        expect(await axeViolations()).toEqual([]);
      } finally {
        delete document.documentElement.dataset.theme;
      }
    },
  );
});
