// The two pictures of the 八字 tab, from real core payloads (a person born 1990-03-15 08:30 in Shanghai): the pillars
// picture (four pillars, the current 大运, the element bars) and the sky at birth (the ring, its table, the notes when
// the western chart cannot give the positions, the sidereal conversion). en, zh-CN, zh-TW, axe.
import type { BaziPayload, WesternPayload } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import BaziHarness from '../../test/BaziHarness.svelte';
import { loadLocale, setUiLocale } from '../i18n/index.svelte.js';
import BaziChart from './BaziChart.svelte';
import BaziPillars from './BaziPillars.svelte';
import BaziSky from './BaziSky.svelte';
import { locate } from './bazi-sky.js';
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
beforeEach(() => setUiLocale('en'));
afterAll(() => setUiLocale('en'));

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const sunOf = (w: WesternPayload) =>
  (w.natal as Extract<WesternPayload['natal'], { status: 'ok' }>).bodies.find(
    (b) => b.body === 'sun',
  ) as { longitude: number };
const texts = (nodes: Iterable<Element>) => [...nodes].map((n) => n.textContent?.trim());

describe('BaziPillars', () => {
  it('draws the four pillars in order, stem over branch, in a hidden picture with a visible caption', () => {
    const { container } = render(BaziPillars, { payload: bazi });
    const picture = container.querySelector('.picture') as HTMLElement;
    expect(picture).toHaveAttribute('aria-hidden', 'true');
    const columns = [...container.querySelectorAll('.pillar')];
    expect(columns).toHaveLength(4);
    const order = ['year', 'month', 'day', 'hour'] as const;
    columns.forEach((col, i) => {
      const p = bazi.pillars[order[i] as (typeof order)[number]];
      const [stem, branch] = [...col.querySelectorAll('.char')].map((n) => n.textContent);
      expect([stem, branch]).toEqual([p.stem, p.branch]);
      // The element of each is written in words, not only coloured.
      const smalls = texts(col.querySelectorAll('.small'));
      expect(smalls).toEqual(
        expect.arrayContaining([p.stem_element, p.branch_element, p.ten_god_stem]),
      );
      expect(col.querySelector('.stems')?.textContent).toBe(p.hidden_stems.join(' '));
    });
    // The day pillar is the 日主: framed apart, and its ten god reads 日主.
    expect(container.querySelectorAll('.pillar.day')).toHaveLength(1);
    expect(columns[2]).toHaveClass('day');
    expect(columns[2]?.querySelector('.god')?.textContent).toBe('日主');
    expect(screen.getByRole('heading', { name: '四柱图 · pillars picture' })).toBeInTheDocument();
    expect(container.querySelector('figcaption')).toBeVisible();
    // No text reads anything into the chart.
    expect(picture.textContent).not.toMatch(/strong|weak|lucky|favourable/i);
  });

  it('tints each character by its element and keeps the element as text', () => {
    const { container } = render(BaziPillars, { payload: bazi });
    const col = container.querySelector('.pillar') as HTMLElement;
    const keys = { 木: 'wood', 火: 'fire', 土: 'earth', 金: 'metal', 水: 'water' } as const;
    const [stem, branch] = [...col.querySelectorAll('.char')];
    expect(stem).toHaveClass(keys[bazi.pillars.year.stem_element]);
    expect(branch).toHaveClass(keys[bazi.pillars.year.branch_element]);
  });

  it('lists the cycles in order and marks the current one with a word', () => {
    const { container } = render(BaziPillars, { payload: bazi });
    const items = [...container.querySelectorAll('.luck li')];
    expect(items).toHaveLength(bazi.da_yun.cycles.length);
    expect(texts(items.map((li) => li.querySelector('.gz') as Element))).toEqual(
      bazi.da_yun.cycles.map((c) => c.ganzhi),
    );
    const now = bazi.liu_nian.da_yun_index as number;
    expect(now).toBeGreaterThanOrEqual(0);
    expect(container.querySelectorAll('.luck li.now')).toHaveLength(1);
    const current = items[now] as HTMLElement;
    expect(current).toHaveClass('now');
    expect(current).toHaveTextContent('current');
    const c = bazi.da_yun.cycles[now] as BaziPayload['da_yun']['cycles'][number];
    expect(current).toHaveTextContent(`${c.start_age}–${c.end_age}`);
    expect(current).toHaveTextContent(`${c.start_year}–${c.end_year}`);
    expect(container.querySelectorAll('.luck .tag')).toHaveLength(1);
  });

  it('marks no cycle before the first one starts', () => {
    const early = clone(bazi);
    early.liu_nian.da_yun_index = null;
    const { container } = render(BaziPillars, { payload: early });
    expect(container.querySelectorAll('.luck li')).toHaveLength(early.da_yun.cycles.length);
    expect(container.querySelectorAll('.luck li.now, .luck .tag')).toHaveLength(0);
  });

  it('draws the five element counts as labelled bars out of the eight characters', () => {
    const { container } = render(BaziPillars, { payload: bazi });
    const rows = [...container.querySelectorAll('.bars li')];
    expect(rows).toHaveLength(5);
    const counts = Object.entries(bazi.element_counts.visible);
    rows.forEach((li, i) => {
      const [element, n] = counts[i] as [string, number];
      expect(li.querySelector('.name')?.textContent).toBe(element);
      expect(li.querySelector('.n')?.textContent).toBe(String(n));
      expect((li.querySelector('.fill') as HTMLElement).style.width).toBe(`${(n / 8) * 100}%`);
    });
  });

  it('keeps the characters alone in an English interface left on auto (ADR-0058)', () => {
    const { container } = render(BaziPillars, { payload: bazi });
    expect(container.querySelector('.god')?.textContent).toBe(bazi.pillars.year.ten_god_stem);
    expect(container.querySelector('.small')?.textContent).toBe(bazi.pillars.year.stem_element);
    expect(container.querySelector('figcaption')).toHaveTextContent(/^Pillars picture:/);
  });

  it('adds the English gloss to the ten gods and elements once English was chosen, in the chart language of its own', () => {
    const { container } = render(BaziHarness, { payload: bazi, western, lang: 'en' });
    expect(container.querySelector('.pillar .small')?.textContent).toMatch(
      /^[木火土金水] \(\w+\)$/,
    );
    expect(container.querySelector('.pillar.day .god')?.textContent).toBe('日主 (Day Master)');
    expect(container.querySelector('.bars .name')?.textContent).toMatch(/^[木火土金水] \(\w+\)$/);
  });

  it('writes a Traditional chart in an English interface', async () => {
    await loadLocale('zh-TW'); // the chart section loads it for a Traditional chart
    const { container } = render(BaziHarness, { payload: bazi, western, lang: 'zh-TW' });
    expect(container.querySelector('h4')).toHaveTextContent('四柱圖');
    expect(container.querySelector('.branch')).toHaveAttribute('lang', 'zh-TW');
  });

  it('reads in 简体中文 and 繁體中文, the characters converted for Traditional', async () => {
    await setUiLocale('zh-CN');
    const simplified = render(BaziPillars, { payload: bazi });
    expect(simplified.container.querySelector('h4')).toHaveTextContent('四柱图');
    expect(simplified.container.querySelector('.char')).toHaveAttribute('lang', 'zh-CN');
    simplified.unmount();
    await setUiLocale('zh-TW');
    const { container } = render(BaziPillars, { payload: bazi });
    expect(container.querySelector('h4')).toHaveTextContent('四柱圖');
    expect(container.querySelector('.char')).toHaveAttribute('lang', 'zh-TW');
    // 偏财 -> 偏財 and so on: every ten god on screen is the Traditional form.
    const gods = texts(container.querySelectorAll('.god')).join('');
    expect(gods).not.toMatch(/[财杀伤]/);
  });

  it('keeps the branch 丑 in a Traditional chart (the converter would write 醜)', async () => {
    await setUiLocale('zh-TW');
    const odd = clone(bazi);
    odd.pillars.hour = { ...odd.pillars.hour, branch: '丑', ganzhi: '丁丑' };
    odd.da_yun.cycles[0] = {
      ...(odd.da_yun.cycles[0] as (typeof odd.da_yun.cycles)[0]),
      ganzhi: '己丑',
    };
    const { container } = render(BaziPillars, { payload: odd });
    expect(container.textContent).toContain('丑');
    expect(container.textContent).not.toContain('醜');
    expect(container.querySelector('.luck .gz')?.textContent).toBe('己丑');
  });

  it('passes axe', async () => {
    render(BaziPillars, { payload: bazi });
    expect(await axeViolations()).toEqual([]);
  });
});

describe('BaziSky', () => {
  it('draws a hidden ring of 12 branches and 24 terms with the seven bodies, south up', () => {
    const { container } = render(BaziSky, { payload: bazi, western });
    const svg = container.querySelector('svg[viewBox="0 0 400 400"]') as SVGElement;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');
    expect(svg.querySelector('title, desc, a, button, [tabindex]')).toBeNull();
    expect(svg.querySelectorAll('.sector')).toHaveLength(12);
    expect(svg.querySelectorAll('.branch')).toHaveLength(12);
    expect(svg.querySelectorAll('.term')).toHaveLength(24);
    expect(svg.querySelectorAll('.term.cardinal')).toHaveLength(4);
    expect(svg.querySelectorAll('.sector.on')).toHaveLength(1);
    expect(texts(svg.querySelectorAll('text.lbl'))).toEqual([
      '☉︎ Sun',
      '☽︎ Moon',
      '☿︎ Mer',
      '♀︎ Ven',
      '♂︎ Mars',
      '♃︎ Jup',
      '♄︎ Sat',
    ]);

    const at = (selector: string, text: string) => {
      const n = [...svg.querySelectorAll(selector)].find((x) => x.textContent === text);
      return { x: Number(n?.getAttribute('x')), y: Number(n?.getAttribute('y')) };
    };
    const [top, bottom, left, right] = [
      at('.branch', '午'),
      at('.branch', '子'),
      at('.branch', '卯'),
      at('.branch', '酉'),
    ];
    expect(top.x).toBeCloseTo(200, 0);
    expect(top.y).toBeLessThan(60);
    expect(bottom.x).toBeCloseTo(200, 0);
    expect(bottom.y).toBeGreaterThan(340);
    expect(left.y).toBeCloseTo(200, 0);
    expect(left.x).toBeLessThan(60);
    expect(right.y).toBeCloseTo(200, 0);
    expect(right.x).toBeGreaterThan(340);
    // The solstices and equinoxes are on the same axes, in the outer ring.
    expect(at('.term', '夏至').y).toBeLessThan(30);
    expect(at('.term', '冬至').y).toBeGreaterThan(370);
    expect(at('.term', '春分').x).toBeLessThan(30);
    expect(at('.term', '秋分').x).toBeGreaterThan(370);
    expect(container.querySelector('figcaption')).toHaveTextContent(
      /south-up layout.*longitude increases clockwise/,
    );
  });

  it('highlights the Sun’s month sector, the one the table names', () => {
    const { container } = render(BaziSky, { payload: bazi, western });
    const sun = locate(sunOf(western).longitude);
    const branches = [...container.querySelectorAll('.branch')].map((n) => n.textContent);
    const on = [...container.querySelectorAll('.sector')].findIndex((n) =>
      n.classList.contains('on'),
    );
    expect(branches[on]).toBe(sun.branch);
    expect(sun.branch).toBe('卯'); // 1990-03-15: after 惊蛰, before 春分
  });

  it('puts every number in a table and names the Sun’s sector and term', () => {
    render(BaziSky, { payload: bazi, western });
    const table = screen.getByRole('table', { name: /Positions in the sky at birth/ });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Body', 'Longitude (tropical)', '月支 · month branch', '节气 · latest solar term']);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(7);
    const lon = sunOf(western).longitude;
    const sun = locate(lon);
    const cells = within(rows[0] as HTMLElement).getAllByRole('cell');
    expect(within(rows[0] as HTMLElement).getByRole('rowheader')).toHaveTextContent('Sun 太阳');
    expect(cells[0]).toHaveTextContent(`${lon.toFixed(2)}°`);
    expect(cells[1]).toHaveTextContent(sun.branch);
    expect(cells[2]).toHaveTextContent('惊蛰 (Awakening of Insects)');
    expect(
      screen.getByText(
        `Sun ${lon.toFixed(2)}°, ${sun.branch} month, between 惊蛰 (Awakening of Insects) and 春分 (Spring Equinox).`,
      ),
    ).toBeInTheDocument();
    // The phone twin has the same seven bodies.
    expect(
      within(screen.getByRole('list', { name: /Positions in the sky/ })).getAllByRole('listitem', {
        hidden: true,
      }),
    ).toHaveLength(7);
  });

  it('states no mismatch when the Sun’s sector is the month pillar’s branch, and a neutral note when not', () => {
    const same = render(BaziSky, { payload: bazi, western });
    expect(same.container.querySelector('.note')).toBeNull();
    same.unmount();
    const other = clone(bazi);
    other.pillars.month.branch = '辰';
    const { container } = render(BaziSky, { payload: other, western });
    expect(container.querySelector('.note')).toHaveTextContent(
      'The Sun is in the 卯 sector, but the month pillar’s branch is 辰.',
    );
    // Neither is "fixed": the table still says 卯.
    expect(container.querySelector('tbody td:nth-child(3)')).toHaveTextContent('卯');
  });

  it('brings a sidereal chart to the tropical zodiac with the natal ayanamsa, and says so', () => {
    const sidereal = clone(western);
    sidereal.options.zodiac = 'sidereal';
    sidereal.options.ayanamsa_degrees = { as_of: 24.2, natal: 23.7 };
    const tropicalSun = sunOf(western).longitude;
    const sun = sunOf(sidereal);
    sun.longitude = Math.round(((((tropicalSun - 23.7) % 360) + 360) % 360) * 100) / 100;
    const { container } = render(BaziSky, { payload: bazi, western: sidereal });
    expect(container.querySelector('tbody td')).toHaveTextContent(`${tropicalSun.toFixed(2)}°`);
    expect(container.textContent).toContain('adding 23.7° (the ayanamsa at birth)');
  });

  it('draws no ring when the sidereal chart gives no ayanamsa, and says why', () => {
    for (const ayanamsa_degrees of [null, { as_of: 24.2, natal: null }] as const) {
      const sidereal = clone(western);
      sidereal.options.zodiac = 'sidereal';
      sidereal.options.ayanamsa_degrees = ayanamsa_degrees;
      const { container, unmount } = render(BaziSky, { payload: bazi, western: sidereal });
      expect(container.querySelector('svg, table, .calc-stack')).toBeNull();
      expect(container).toHaveTextContent('does not give its ayanamsa at birth');
      unmount();
    }
  });

  it('draws no ring without a western chart or natal positions, and says why', () => {
    const none = render(BaziSky, { payload: bazi, western: null });
    expect(none.container.querySelector('svg, table')).toBeNull();
    expect(none.container).toHaveTextContent('not available for this person');
    none.unmount();
    const unknown = clone(western);
    unknown.natal = { status: 'not_computable', reason: 'BIRTH_TIME_UNKNOWN' };
    const { container } = render(BaziSky, { payload: bazi, western: unknown });
    expect(container.querySelector('svg, table')).toBeNull();
    expect(container).toHaveTextContent('The natal chart needs a known birth time.');
    expect(screen.getByRole('heading', { name: '天体图 · sky at birth' })).toBeInTheDocument();
  });

  it('reads in 简体中文 and 繁體中文', async () => {
    await setUiLocale('zh-CN');
    const simplified = render(BaziSky, { payload: bazi, western });
    expect(simplified.container.querySelector('h4')).toHaveTextContent('天体图');
    expect(screen.getByRole('table', { name: /出生时的天象位置/ })).toBeInTheDocument();
    expect(simplified.container.querySelector('tbody th')).toHaveTextContent('太阳');
    expect(simplified.container.textContent).toContain('卯月，在惊蛰与春分之间。');
    simplified.unmount();
    await setUiLocale('zh-TW');
    const { container } = render(BaziSky, { payload: bazi, western });
    expect(container.querySelector('h4')).toHaveTextContent('天體圖');
    expect(container.textContent).toContain('卯月，在驚蟄與春分之間。');
    expect(texts(container.querySelectorAll('.term'))).toContain('驚蟄');
  });

  it('passes axe', async () => {
    render(BaziSky, { payload: bazi, western });
    expect(await axeViolations()).toEqual([]);
  });
});

describe('BaziChart', () => {
  it('shows the pillars picture, then the sky, then the tables', () => {
    const { container } = render(BaziChart, { payload: bazi, western });
    const parts = [...container.querySelectorAll('.chart > section, .chart > dl')].map(
      (n) => n.querySelector('h4')?.textContent ?? n.tagName,
    );
    expect(parts.slice(0, 3)).toEqual(['四柱图 · pillars picture', '天体图 · sky at birth', 'DL']);
    expect(screen.getByRole('table', { name: '四柱 · the four pillars' })).toBeInTheDocument();
  });

  it('keeps the tables and notes the missing western chart without it', () => {
    const { container } = render(BaziChart, { payload: bazi });
    expect(container.querySelector('svg')).toBeNull();
    expect(container).toHaveTextContent('The sky at birth comes from the western chart');
    expect(screen.getByRole('table', { name: '四柱 · the four pillars' })).toBeInTheDocument();
  });
});
