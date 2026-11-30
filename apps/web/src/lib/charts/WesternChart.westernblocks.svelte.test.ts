// MM.4b, the Western tab with the extra blocks (the lots, the aspect patterns, the declination parallels).
// Part 1 (written before the component changed): with no block in the payload the rendered page equals the page as it was. A stored
// copy of the HTML of a chart with houses, in each language, is the proof; it was taken from the component before the blocks were
// added, and must never be recorded again (no `-u`). Part 2: each block present, its words in the three languages, every reason a
// block can be unavailable, no meaning words, no markup from a pack's names, axe.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { p2Findings, type WesternPayload } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { ASOF, westernWithHouses } from './test-fixtures.js';
import WesternChart from './WesternChart.svelte';

beforeEach(async () => {
  localStorage.clear();
  await setUiLocale('en');
});
afterEach(() => setUiLocale('en'));

let payload: Awaited<ReturnType<typeof westernWithHouses>>;
beforeAll(async () => {
  payload = await westernWithHouses();
});

// Svelte numbers its generated ids per run, hashes each component's styles into a class and leaves empty comment anchors
// where a block of markup sits; the markup is compared with the numbers renumbered in order of appearance, the style hashes
// and the anchors left out and runs of white space made one space (the elements, their order and their text stay). The picture choice
// that MM.D wave 3 added above the wheel (Wheel, Elements and modalities) is left out before the renumbering, so the stored baselines stay as they were
// taken: the rest of the page is the page it always was.
const stable = (html: string) => {
  const seen = new Map<string, string>();
  return html
    .replace(/<!---->/g, '')
    .replace(/ ?\bsvelte-[0-9a-z]+/g, '')
    .replace(/<fieldset class="seg sm">[\s\S]*?<\/fieldset>\s*/, '')
    .replace(/\bc(\d+)(?=["-])/g, (m) => {
      if (!seen.has(m)) seen.set(m, `c#${seen.size}`);
      return seen.get(m) as string;
    })
    .replace(/\s+/g, ' ');
};

describe('a chart with no extra block', () => {
  for (const locale of ['en', 'zh-CN', 'zh-TW'] as const)
    it(`renders the page it always did (${locale})`, async () => {
      await setUiLocale(locale);
      const { container } = render(WesternChart, {
        payload,
        asOf: ASOF,
        birthHref: '/e/edit#birth',
      });
      // A missing baseline must fail, not be written again: these files were taken before the blocks existed (never run with -u).
      const file = join(import.meta.dirname, '__snapshots__', `western-no-blocks.${locale}.txt`);
      expect(existsSync(file)).toBe(true);
      await expect(stable(container.innerHTML)).toMatchFileSnapshot(file);
    });
});

// ---- Part 2: the blocks --------------------------------------------------------------------------------------------------------

type Ok = Extract<NonNullable<WesternPayload['natal']>, { status: 'ok' }>;
let all: WesternPayload;
beforeAll(async () => {
  all = await westernWithHouses({ lots: true, patterns: true, parallels: true });
});
const clone = (p: WesternPayload): WesternPayload => JSON.parse(JSON.stringify(p));
const natalOf = (p: WesternPayload) => p.natal as Ok;
const show = (p: WesternPayload = all) =>
  render(WesternChart, { payload: p, asOf: ASOF, birthHref: '/e/edit#birth' });
const block = (id: 'lots' | 'patterns' | 'parallels') =>
  document.querySelector<HTMLElement>(`[data-block="${id}"]`) as HTMLElement;
const rows = (table: HTMLElement) =>
  within(table)
    .getAllByRole('row')
    .slice(1)
    .map((r) =>
      [...within(r).queryAllByRole('rowheader'), ...within(r).queryAllByRole('cell')].map(
        (c) => c.textContent?.trim() ?? '',
      ),
    );

describe('the lots', () => {
  it('is a table of lot, formula, sign, degrees and house, with the lot set, the day or night rule and what the pack rests on', () => {
    show();
    const b = within(block('lots'));
    expect(b.getByRole('heading', { name: 'Arabic lots' })).toBeInTheDocument();
    expect(b.getByText('Lot set: Reversed at night (Firmicus, Valens)')).toBeInTheDocument();
    expect(b.getByText('Day or night: day (rule: Sun in houses 7 to 12)')).toBeInTheDocument();
    const table = b.getByRole('table', { name: 'Where each lot falls' });
    const lots = (natalOf(all).lots as { lots: { degree: number; house: number }[] }).lots;
    expect(rows(table)).toEqual([
      [
        'Lot of Fortune',
        'Ascendant + Moon - Sun',
        'Aquarius',
        `${lots[0]?.degree.toFixed(2)}°`,
        String(lots[0]?.house),
      ],
      [
        'Lot of Spirit',
        'Ascendant + Sun - Moon',
        'Sagittarius',
        `${lots[1]?.degree.toFixed(2)}°`,
        String(lots[1]?.house),
      ],
    ]);
    expect(b.getByText(/^Rests on: Lots: Firmicus Maternus/)).toBeInTheDocument();
  });

  it('says a night chart is a night chart, and swaps nothing in what it prints (the payload holds the swap)', () => {
    const p = clone(all);
    const l = natalOf(p).lots as { sect: { chart: string } };
    l.sect.chart = 'night';
    show(p);
    expect(within(block('lots')).getByText(/^Day or night: night/)).toBeInTheDocument();
  });

  it('lists a lot that could not be given with its reason, and says when none could', () => {
    const p = clone(all);
    const l = natalOf(p).lots as { lots: unknown[]; unavailable: unknown[] };
    l.lots = [];
    l.unavailable = [
      { id: 'fortune', reason: 'operand_not_shown' },
      { id: 'spirit', reason: 'ephemeris_not_loaded' },
    ];
    show(p);
    const b = within(block('lots'));
    expect(b.getByText('No lot could be calculated.')).toBeInTheDocument();
    expect(b.getByText('Left out of this block')).toBeInTheDocument();
    expect(
      b.getByText('Lot of Fortune: a body or angle it is counted from is not shown in this chart'),
    ).toBeInTheDocument();
    expect(b.getByText('Lot of Spirit: the Swiss Ephemeris is not running')).toBeInTheDocument();
  });

  it('uses the names of a pack that writes them in Chinese, and falls back to the English ones', async () => {
    const p = clone(all);
    (p.labels.lots as Record<string, Record<string, string>>).fortune = {
      en: 'Lot of Fortune',
      'zh-CN': '福点',
    };
    await setUiLocale('zh-CN');
    show(p);
    const table = within(block('lots')).getByRole('table');
    expect(rows(table).map((r) => r[0])).toEqual(['福点', 'Lot of Spirit']);
  });
});

describe('the aspect patterns', () => {
  it('lists each pattern found with its bodies and what forms it, and says which were not searched and why', () => {
    show();
    const b = within(block('patterns'));
    const table = b.getByRole('table', { name: 'Patterns found' });
    expect(rows(table)).toEqual([
      ['stellium', 'Venus, Mars, North Node', 'All in Aquarius'],
      ['stellium', 'Saturn, Uranus, Neptune', 'All in Capricorn'],
    ]);
    expect(b.getByText('Not searched')).toBeInTheDocument();
    expect(
      b.getByText('yod: the aspect quincunx is not in use, so it was not searched for.'),
    ).toBeInTheDocument();
    // Case-sensitive: the aspect is named in lower case mid-sentence, as the copied Markdown does.
    expect(b.getByText(/not searched for\.$/).textContent).toBe(
      'yod: the aspect quincunx is not in use, so it was not searched for.',
    );
    expect(b.getByText(/^Rests on: These are this pack's definitions/)).toBeInTheDocument();
  });

  it('names the aspects that form a pattern, each with its orb', () => {
    const p = clone(all);
    const q = natalOf(p).patterns as { found: unknown[]; not_searched: unknown[] };
    q.found = [
      {
        pattern: 'grand-trine',
        bodies: ['sun', 'moon', 'mars'],
        aspects: [
          { a: 'sun', b: 'moon', aspect: 'trine', orb: 1.25 },
          { a: 'moon', b: 'mars', aspect: 'trine', orb: 2 },
          { a: 'sun', b: 'mars', aspect: 'trine', orb: 0.5 },
        ],
      },
    ];
    q.not_searched = [];
    show(p);
    const b = within(block('patterns'));
    expect(rows(b.getByRole('table'))).toEqual([
      [
        'grand trine',
        'Sun, Moon, Mars',
        'Sun Trine Moon 1.25°; Moon Trine Mars 2.00°; Sun Trine Mars 0.50°',
      ],
    ]);
    expect(b.queryByText('Not searched')).toBeNull();
  });

  it('says plainly when none was found', () => {
    const p = clone(all);
    (natalOf(p).patterns as { found: unknown[] }).found = [];
    show(p);
    expect(
      within(block('patterns')).getByText(
        'No pattern was found among the bodies and aspects of this chart.',
      ),
    ).toBeInTheDocument();
  });
});

describe('the declination parallels', () => {
  it('has the orb and the obliquity, the declinations with the out-of-bounds mark and the pairs with their orb', () => {
    show();
    const b = within(block('parallels'));
    expect(b.getByText('Orb for a parallel or a contraparallel: 1.00°')).toBeInTheDocument();
    expect(
      b.getByText('Mean obliquity of the ecliptic on the day of birth: 23.4406°'),
    ).toBeInTheDocument();
    const decl = b.getByRole('table', { name: 'Declinations' });
    const r = rows(decl);
    expect(r).toHaveLength(10);
    expect(r[0]).toEqual(['Sun', '-2.32°', '']);
    expect(r[5]).toEqual(['Jupiter', '+23.48°', 'Yes']);
    expect(r.filter((x) => x[2] === 'Yes')).toHaveLength(1);
    const pairs = b.getByRole('table', { name: 'Bodies in parallel or contraparallel' });
    expect(rows(pairs)).toEqual([
      ['Sun', 'Parallel', 'Pluto', '0.46°'],
      ['Mars', 'Parallel', 'Saturn', '0.68°'],
      ['Jupiter', 'Contraparallel', 'Uranus', '0.07°'],
      ['Saturn', 'Parallel', 'Neptune', '0.61°'],
    ]);
    expect(
      b.getByText(/^Rests on: The orb of 1 degree rests on secondary sources only/),
    ).toBeInTheDocument();
  });

  it('says what is measured by out of bounds, and says when no pair is found', () => {
    const p = clone(all);
    (natalOf(p).parallels as { pairs: unknown[] }).pairs = [];
    show(p);
    const b = within(block('parallels'));
    expect(
      b.getByText(/^Out of bounds means that the declination is larger than the mean obliquity/),
    ).toBeInTheDocument();
    expect(
      b.getByText('No two bodies are in parallel or contraparallel within the orb.'),
    ).toBeInTheDocument();
  });

  it('lists a body that could not be placed, with the reason', () => {
    const p = clone(all);
    const r = natalOf(p).parallels as { declinations: { body: string }[]; unavailable: unknown[] };
    r.declinations = r.declinations.filter((d) => d.body !== 'pluto');
    r.unavailable = [{ id: 'pluto', reason: 'unsupported' }];
    show(p);
    expect(
      within(block('parallels')).getByText('Pluto: the ephemeris in use cannot calculate it'),
    ).toBeInTheDocument();
  });
});

describe('a block that is off, or that could not be calculated', () => {
  it('shows only the blocks that are in the payload', () => {
    const p = clone(all);
    const n = natalOf(p) as unknown as Record<string, unknown>;
    n.lots = undefined;
    n.parallels = undefined;
    show(p);
    expect(block('lots')).toBeNull();
    expect(block('parallels')).toBeNull();
    expect(block('patterns')).not.toBeNull();
    expect(screen.queryByText('Arabic lots')).toBeNull();
  });

  const LOTS: [string, RegExp][] = [
    [
      'place_withheld',
      /the birth place is not part of this export: every lot is counted from the Ascendant/,
    ],
    [
      'location_required',
      /The lots need the birth place \(latitude and longitude\) and the time of birth/,
    ],
    ['ephemeris_not_loaded', /need the Swiss Ephemeris, which is not running/],
    ['unsupported', /cannot calculate what the lots need/],
    [
      'operand_not_shown',
      /\(the Sun, the Moon or the Ascendant\) is not shown in this chart, because the pack in use hides it/,
    ],
    ['brand_new_reason', /could not be calculated for this chart/],
  ];
  for (const [reason, text] of LOTS)
    it(`the lots say why: ${reason}`, () => {
      const p = clone(all);
      natalOf(p).lots = { status: 'unavailable', reason } as never;
      show(p);
      const b = within(block('lots'));
      expect(b.getByRole('note')).toHaveTextContent(text);
      expect(b.queryByRole('table')).toBeNull();
      expect(b.queryByText(/^Rests on/)).toBeNull();
    });

  for (const reason of ['ephemeris_not_loaded', 'unsupported', 'operand_not_shown', 'other_reason'])
    it(`the patterns and the parallels say why: ${reason}`, () => {
      const p = clone(all);
      natalOf(p).patterns = { status: 'unavailable', reason } as never;
      natalOf(p).parallels = { status: 'unavailable', reason } as never;
      show(p);
      for (const id of ['patterns', 'parallels'] as const) {
        const note = within(block(id)).getByRole('note');
        expect((note.textContent ?? '').length).toBeGreaterThan(30);
        expect(note.textContent).not.toContain('{');
        expect(within(block(id)).queryByRole('table')).toBeNull();
      }
    });

  it('the rest of the page is untouched by an unavailable block', () => {
    const p = clone(all);
    natalOf(p).lots = { status: 'unavailable', reason: 'operand_not_shown' } as never;
    show(p);
    expect(screen.getByRole('table', { name: 'Natal planets' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Aspects in the natal chart' })).toBeInTheDocument();
  });
});

describe('the words of the blocks', () => {
  it('are in zh-CN and zh-TW, with the terms the copied Markdown uses and the pack names as stored', async () => {
    await setUiLocale('zh-CN');
    const { unmount } = show();
    expect(
      within(block('lots')).getByRole('heading', { name: '阿拉伯点（Lots）' }),
    ).toBeInTheDocument();
    expect(
      within(block('lots')).getByText('点组：Reversed at night (Firmicus, Valens)'),
    ).toBeInTheDocument();
    expect(
      within(block('lots')).getByText('日夜判定：日间（Sun in houses 7 to 12）'),
    ).toBeInTheDocument();
    expect(within(block('lots')).getByRole('table')).toHaveTextContent('Lot of Fortune');
    expect(within(block('lots')).getByRole('table')).toHaveTextContent('上升点 + 月亮 - 太阳');
    expect(
      within(block('patterns')).getByRole('heading', { name: '相位格局' }),
    ).toBeInTheDocument();
    expect(within(block('patterns')).getByText('未搜索')).toBeInTheDocument();
    expect(
      within(block('patterns')).getByText(/^yod：相位（.+）未启用，所以没有搜索。$/),
    ).toBeInTheDocument();
    expect(
      within(block('parallels')).getByRole('heading', { name: '赤纬平行' }),
    ).toBeInTheDocument();
    expect(
      within(block('parallels')).getByText('平黄赤交角（当日）：23.4406°'),
    ).toBeInTheDocument();
    expect(within(block('parallels')).getByText(/^数据包说明：/)).toBeInTheDocument();
    expect(within(block('parallels')).getAllByRole('columnheader', { name: '越界' })).toHaveLength(
      1,
    );
    expect(within(block('parallels')).getAllByRole('cell', { name: '反平行' })).toHaveLength(1);
    unmount();
    await setUiLocale('zh-TW');
    show();
    expect(
      within(block('lots')).getByRole('heading', { name: '阿拉伯點（Lots）' }),
    ).toBeInTheDocument();
    expect(within(block('patterns')).getByText('未搜尋')).toBeInTheDocument();
    expect(
      within(block('parallels')).getByRole('heading', { name: '赤緯平行' }),
    ).toBeInTheDocument();
    expect(within(block('parallels')).getByText(/^資料包說明：/)).toBeInTheDocument();
  });

  it('are plain text: a pack that writes markup in a name or a note shows the characters, never an element', () => {
    const p = clone(all);
    const evil = '<img src=x onerror=alert(1)> <b>x</b>';
    (p.labels.lots as Record<string, Record<string, string>>).fortune = { en: evil };
    (natalOf(p).lots as { source: string }).source = evil;
    show(p);
    const b = block('lots');
    expect(b.querySelector('img, b')).toBeNull();
    expect(b).toHaveTextContent(evil);
  });

  it('say nothing of meaning, strength or verdict, in any of the three languages and with every block in each state', async () => {
    const states: WesternPayload[] = [all];
    // Every reason each block can give, and one it does not know: every branch of every state sentence is scanned.
    for (const reason of [
      'place_withheld',
      'location_required',
      'ephemeris_not_loaded',
      'unsupported',
      'operand_not_shown',
      'a_reason_no_version_knows',
    ]) {
      const p = clone(all);
      for (const k of ['lots', 'patterns', 'parallels'] as const)
        natalOf(p)[k] = { status: 'unavailable', reason } as never;
      states.push(p);
    }
    const left = clone(all); // the lines of what each block left out
    (natalOf(left).lots as { unavailable: unknown[] }).unavailable = [
      { id: 'fortune', reason: 'operand_not_shown' },
    ];
    (natalOf(left).parallels as { unavailable: unknown[] }).unavailable = [
      { id: 'pluto', reason: 'needs_data_files' },
    ];
    states.push(left);
    const night = clone(all);
    (natalOf(night).lots as { sect: { chart: string } }).sect.chart = 'night';
    states.push(night);
    for (const locale of ['en', 'zh-CN', 'zh-TW'] as const) {
      await setUiLocale(locale);
      for (const p of states) {
        const { unmount } = show(p);
        const text = ['lots', 'patterns', 'parallels']
          .map((k) => block(k as 'lots')?.textContent ?? '')
          .join('\n');
        // The notes of the pack are the pack's own text and are checked in core; the words of the page are checked here.
        const own = text.replace(/(Rests on|数据包说明|資料包說明)[:：].*$/gm, '');
        expect(p2Findings(own, locale), locale).toEqual([]);
        unmount();
      }
    }
  });

  it('pass axe, with the written details on and off', async () => {
    const { container } = show();
    expect(await axeViolations(container)).toEqual([]);
    const toggle = screen.getByRole('switch', { name: 'Show written details' });
    toggle.click();
    expect(await axeViolations(container)).toEqual([]);
    expect(block('lots')).not.toBeNull(); // out of sight, still in the page for a screen reader
  });
});
