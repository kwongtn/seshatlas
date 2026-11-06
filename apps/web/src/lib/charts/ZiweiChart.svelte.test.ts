// The 紫微 tab's picture (M7.2b, ADR-0068): the table stays as the text twin, the picture is the core scene drawn through
// the generic layer, arrow keys follow the grid and Home is 命宫, the period and layout switches change the scene, a pin
// lights 三方四正, 飞化 lines show only when asked for, and the whole is clean under axe in both themes and languages.
import type { ZiweiPayload } from '@seshatlas/core';
import { sanFangSiZheng } from '@seshatlas/core/chartviz';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { ziweiPayload } from './payload.js';
import { ASOF, chartsFixture } from './test-fixtures.js';
import ZiweiChart from './ZiweiChart.svelte';

const payloads: Record<'zh-CN' | 'en', ZiweiPayload> = {} as never;
beforeAll(async () => {
  for (const l of ['zh-CN', 'en'] as const) {
    const charts = await chartsFixture(l);
    payloads[l] = ziweiPayload(
      charts.find((c) => c.provider_id === 'ziwei')?.payload,
    ) as ZiweiPayload;
  }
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

const show = (p: ZiweiPayload = payloads['zh-CN']) =>
  render(ZiweiChart, { payload: p, asOf: ASOF });
const picture = async () => {
  await userEvent.click(screen.getByRole('radio', { name: 'Picture and table' }));
  return screen.findByRole('group', { name: /Zi Wei Dou Shu chart|紫微斗数命盘/ });
};
const palaceMarks = () =>
  screen.getAllByRole('button', { name: /^.{1,4} [^ ]{2}: |^.{1,12} [^ ]{2}\./ });
const marks = () => [...document.querySelectorAll<SVGElement>('[data-mark]')];
const markFor = (palace: string) => {
  const m = marks().find((e) => (e.getAttribute('aria-label') ?? '').startsWith(`${palace} `));
  if (!m) throw new Error(`no mark for ${palace}`);
  return m;
};
const node = (key: string) => document.querySelector(`[data-key="${key}"]`);
const cls = (key: string) => node(key)?.getAttribute('class') ?? '';
const soulIndex = (p: ZiweiPayload) =>
  p.astrolabe.palaces.findIndex((x) => x.earthlyBranch === p.astrolabe.earthlyBranchOfSoulPalace);
const BRANCH = '子丑寅卯辰巳午未申酉戌亥';
const keyOf = (i: number) => `ziwei.palace.${BRANCH[(i + 2) % 12]}`;

describe('the 紫微 tab with the picture', () => {
  it('keeps the table as the text twin (and the skip link leads to it) when the picture is shown', async () => {
    show();
    expect(screen.queryByRole('group', { name: /紫微斗数命盘/ })).toBeNull(); // the table is the default view
    await picture();
    const table = screen.getByRole('table', { name: '十二宫 · the twelve palaces' });
    expect(within(table).getAllByRole('row')).toHaveLength(13);
    expect(table.closest('.twin')).toBe(document.querySelector('.twin'));
    const skip = screen.getByRole('link', { name: 'Skip to the table' });
    await userEvent.click(skip);
    expect(document.activeElement).toBe(document.querySelector('.twin'));
    // Once in the picture's centre, and once as the plain line under the figure.
    expect(document.querySelector('figure .note')).toHaveTextContent(
      'A calculation, not an interpretation.',
    );
    expect(node('ziwei.centre.note')?.textContent).toBe('A calculation, not an interpretation.');
  });

  it('holds in the table every fact the cells draw: each 大限 age range, 长生 stage, 神煞 and the 来因宫 mark (review P8)', async () => {
    const p = payloads['zh-CN'];
    show(p);
    await picture();
    const table = screen.getByRole('table', { name: /the twelve palaces/ });
    const rows = within(table).getAllByRole('row');
    const head = within(rows[0] as HTMLElement)
      .getAllByRole('columnheader')
      .map((h) => h.textContent);
    expect(head.slice(-3)).toEqual([
      '大限 · decade age range',
      '长生十二神 · life stage',
      '神煞 · gods (博士, 将前, 岁前)',
    ]);
    for (const [i, row] of rows.slice(1).entries()) {
      // The table lists the palaces from 命宫; find this row's palace by its 干支.
      const cells = within(row as HTMLElement).getAllByRole('cell');
      const found = p.astrolabe.palaces.find(
        (x) => `${x.heavenlyStem}${x.earthlyBranch}` === cells[0]?.textContent,
      );
      expect(found, `row ${i}`).toBeDefined();
      expect(cells.at(-3)?.textContent).toBe(
        `${found?.decadal.range[0]}–${found?.decadal.range[1]}`,
      );
      expect(cells.at(-2)?.textContent).toBe(found?.changsheng12);
      expect(cells.at(-1)?.textContent).toBe(
        [found?.boshi12, found?.jiangqian12, found?.suiqian12].join('、'),
      );
    }
    // 来因宫 is drawn as a text mark in the picture, so the table names it too.
    const origin = p.astrolabe.palaces.find((x) => x.isOriginalPalace);
    expect(origin).toBeDefined();
    expect(
      within(table).getByRole('rowheader', { name: new RegExp(`${origin?.name}.*来因宫`) }),
    ).toBeInTheDocument();
    expect(node(`ziwei.palace.${origin?.earthlyBranch}.mark.original`)).not.toBeNull();
  });

  it('draws twelve marks whose labels are the rows of the table, and pins nothing', async () => {
    show();
    await picture();
    const rows = within(screen.getByRole('table', { name: /the twelve palaces/ }))
      .getAllByRole('row')
      .slice(1);
    expect(marks()).toHaveLength(12);
    rows.forEach((row, i) => {
      const label = marks()[i]?.getAttribute('aria-label') ?? '';
      const head = (within(row).getByRole('rowheader').textContent ?? '').trim();
      expect(label.startsWith(head), head).toBe(true);
      for (const c of within(row).getAllByRole('cell'))
        if (c.textContent) expect(label, head).toContain(c.textContent);
    });
    expect(marks().every((m) => m.getAttribute('aria-pressed') === 'false')).toBe(true);
    expect(document.querySelectorAll('.lit, .dim')).toHaveLength(0);
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(marks()[0]).toHaveAttribute('tabindex', '0'); // 命宫 is where Tab enters
  });

  it('keeps the arrow-key behaviour of the old grid: neighbours by geometry, edges stay, Home is 命宫', async () => {
    // This chart has 命宫 in 亥, the bottom right corner: the bottom row reads 命宫 父母 福德 田宅 from the right.
    show();
    await picture();
    markFor('命宫').focus();
    const at = () => (document.activeElement?.getAttribute('aria-label') ?? '').split(' ')[0];
    await userEvent.keyboard('{ArrowRight}{ArrowDown}');
    expect(at()).toBe('命宫'); // nothing further right or down
    await userEvent.keyboard('{ArrowLeft}');
    expect(at()).toBe('父母');
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}');
    expect(at()).toBe('田宅'); // the bottom left corner
    await userEvent.keyboard('{ArrowUp}');
    expect(at()).toBe('官禄');
    await userEvent.keyboard('{ArrowRight}'); // the centre holds no palace: on to the right edge
    expect(at()).toBe('兄弟');
    await userEvent.keyboard('{ArrowDown}');
    expect(at()).toBe('命宫');
    await userEvent.keyboard('{ArrowLeft}{ArrowUp}{Home}');
    expect(at()).toBe('命宫');
    await userEvent.keyboard('{ArrowUp}');
    expect(at()).toBe('兄弟');
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(markFor('兄弟')).toHaveAttribute('tabindex', '0');
  });

  it('pins a palace with Enter and lights its 三方四正; Esc clears', async () => {
    const p = payloads['zh-CN'];
    show(p);
    await picture();
    const soul = soulIndex(p);
    markFor('命宫').focus();
    await userEvent.keyboard('{Enter}');
    const lit = new Set(sanFangSiZheng(soul).map(keyOf));
    expect(lit.size).toBe(4);
    for (let i = 0; i < 12; i++) {
      const key = keyOf(i);
      expect(cls(`${key}.frame`), key).toContain(lit.has(key) ? 'lit' : 'dim');
    }
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('Pinned: 命宫');
    await userEvent.keyboard('{Escape}');
    expect(document.querySelectorAll('.lit, .dim')).toHaveLength(0);
  });

  it('draws 飞化 lines only when asked for, from the pinned palace', async () => {
    show();
    await picture();
    const fly = () => document.querySelector('[data-layer="flying"]');
    expect(document.querySelectorAll('[data-key^="ziwei.flying"]')).toHaveLength(0); // nothing pinned
    expect(
      screen.getByRole('checkbox', { name: /飞化 lines from the pinned palace/ }),
    ).not.toBeChecked();
    markFor('命宫').focus();
    await userEvent.keyboard('{Enter}');
    expect(fly()).toHaveAttribute('hidden'); // pinned, but the layer is off by default
    await userEvent.click(
      screen.getByRole('checkbox', { name: /飞化 lines from the pinned palace/ }),
    );
    expect(fly()).not.toHaveAttribute('hidden');
    expect(
      document.querySelectorAll(
        '[data-key^="ziwei.flying"][data-key$=".line"], [data-key^="ziwei.flying"][data-key$=".self"]',
      ).length,
    ).toBeGreaterThan(0);
    // The lines belong with the pinned palace: lit, not dimmed.
    expect(cls('ziwei.flying.lu')).toContain('lit');
    markFor('命宫').focus(); // the click on the box moved the focus; Esc is for the marks
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(document.querySelectorAll('[data-key^="ziwei.flying"]')).toHaveLength(0),
    );
    expect(JSON.parse(localStorage.getItem('seshatlas.charts.ziwei.layers') ?? '{}')).toEqual({
      flying: true,
    });
  });

  it('shows no 飞化 when the payload carries no 四化 table (an older chart), and still draws', async () => {
    const old = structuredClone(payloads['zh-CN']);
    delete (old as { mutagen_table?: unknown }).mutagen_table;
    show(old);
    await picture();
    markFor('命宫').focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.click(
      screen.getByRole('checkbox', { name: /飞化 lines from the pinned palace/ }),
    );
    expect(document.querySelectorAll('[data-key^="ziwei.flying"]')).toHaveLength(0);
    expect(marks()).toHaveLength(12);
  });

  it('switches the period: the palaces carry that period’s names and the labels say so', async () => {
    const p = payloads['zh-CN'];
    show(p);
    await picture();
    const index = (name: string) => p.astrolabe.palaces.findIndex((x) => x.name === name);
    const roleText = (i: number) => node(`${keyOf(i)}.role`)?.textContent;
    expect(roleText(0)).toBe(p.astrolabe.palaces[0]?.name);
    await userEvent.click(screen.getByRole('radio', { name: '大限 · decadal period' }));
    const decadal = p.horoscope.decadal.palaceNames;
    for (let i = 0; i < 12; i++) expect(roleText(i), `palace ${i}`).toBe(decadal[i]);
    expect(roleText(0)).not.toBe(p.astrolabe.palaces[0]?.name);
    expect(node('ziwei.centre.period')?.textContent).toContain('大限');
    expect(marks()[0]?.getAttribute('aria-label')).toContain('大限 · decadal period');
    // 流时 too; and back to the natal names.
    await userEvent.click(screen.getByRole('radio', { name: '流时 · hourly' }));
    expect(roleText(3)).toBe(p.horoscope.hourly.palaceNames[3]);
    await userEvent.click(screen.getByRole('radio', { name: '本命 · natal' }));
    expect(roleText(0)).toBe(p.astrolabe.palaces[0]?.name);
    expect(index('命宫')).toBeGreaterThanOrEqual(0);
  });

  it('sets star names in vertical columns and remembers it; horizontal is the default', async () => {
    show();
    await picture();
    expect(screen.getByRole('radio', { name: 'Horizontal' })).toBeChecked();
    expect(node('ziwei.star.紫微.name')).not.toBeNull();
    expect(node('ziwei.star.紫微.name.0')).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'Vertical' }));
    expect(node('ziwei.star.紫微.name.0')?.textContent).toBe('紫');
    expect(node('ziwei.star.紫微.name.1')?.textContent).toBe('微');
    expect(localStorage.getItem('seshatlas.charts.ziwei.layout')).toBe('vertical');
  });

  it('remembers the layout, the 神煞 rows and the picture view on this device', async () => {
    localStorage.setItem('seshatlas.charts.ziwei.view', 'grid');
    localStorage.setItem('seshatlas.charts.ziwei.layout', 'vertical');
    localStorage.setItem('seshatlas.charts.ziwei.gods', 'on');
    show();
    expect(await screen.findByRole('group', { name: /Zi Wei Dou Shu chart/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Vertical' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /神煞/ })).toBeChecked();
    expect(document.querySelector('[data-key$=".boshi"]')).not.toBeNull();
  });

  it('shows the 神煞 rows only on request', async () => {
    show();
    await picture();
    const boshi = () => document.querySelector('[data-key$=".boshi"]');
    expect(boshi()).toBeNull();
    await userEvent.click(screen.getByRole('checkbox', { name: /神煞/ }));
    expect(boshi()).not.toBeNull();
    expect(localStorage.getItem('seshatlas.charts.ziwei.gods')).toBe('on');
  });

  it('draws with a blocked storage (the defaults) and never throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    show();
    await picture();
    expect(screen.getByRole('radio', { name: 'Horizontal' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'Vertical' }));
    expect(node('ziwei.star.紫微.name.0')).not.toBeNull();
  });

  it('leaves the table when the picture cannot be drawn (a payload the scene cannot read)', async () => {
    const broken = structuredClone(payloads['zh-CN']);
    delete (broken.horoscope.hourly as { palaceNames?: string[] }).palaceNames;
    show(broken);
    await picture();
    await userEvent.click(screen.getByRole('radio', { name: '流时 · hourly' }));
    await waitFor(() => expect(document.querySelector('figure')).toBeNull());
    expect(screen.getByRole('table', { name: /the twelve palaces/ })).toBeInTheDocument();
  });

  it('is written in English for an English calculation and keeps the 四化 as letters', async () => {
    show(payloads.en);
    await picture();
    const first = payloads.en.astrolabe.palaces.flatMap((x) => x.majorStars).find((s) => s.mutagen);
    expect(first?.mutagen).toMatch(/^[ABCD]$/);
    expect(node('ziwei.mutagen.lu')?.textContent).toMatch(/^[ABCD]$/);
    expect(screen.getByRole('radio', { name: '大限 · decadal period' })).toBeInTheDocument();
    await waitFor(() => expect(marks()).toHaveLength(12));
  });

  it('is written in Chinese in a Chinese interface', async () => {
    await setUiLocale('zh-CN');
    show();
    await userEvent.click(screen.getByRole('radio', { name: '图和表格' }));
    expect(await screen.findByRole('group', { name: '紫微斗数命盘' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '跳到表格' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /显示神煞/ })).toBeInTheDocument();
    expect(document.querySelector('figure .note')).toHaveTextContent('这是计算，不是解读。');
    expect(palaceMarks().length).toBeGreaterThan(0);
  });

  const cases = [
    ['light', 'zh-CN'],
    ['dark', 'zh-CN'],
    ['light', 'en'],
    ['dark', 'en'],
  ] as const;
  it.each(cases)(
    'has no axe violations in %s, %s, idle and pinned with 飞化 on',
    async (theme, lang) => {
      document.documentElement.dataset.theme = theme;
      await setUiLocale(lang);
      try {
        show(payloads[lang]);
        await userEvent.click(
          screen
            .getAllByRole('radio')
            .find((r) =>
              /Picture and table|图和表格/.test(r.closest('label')?.textContent ?? ''),
            ) as HTMLElement,
        );
        await screen.findByRole('group', { name: /Zi Wei Dou Shu chart|紫微斗数命盘/ });
        expect(await axeViolations()).toEqual([]);
        marks()[0]?.focus();
        await userEvent.keyboard('{Enter}');
        await userEvent.click(screen.getByRole('checkbox', { name: /飞化/ }));
        await userEvent.click(screen.getByRole('radio', { name: /流年/ }));
        expect(await axeViolations()).toEqual([]);
      } finally {
        delete document.documentElement.dataset.theme;
      }
    },
  );
});
