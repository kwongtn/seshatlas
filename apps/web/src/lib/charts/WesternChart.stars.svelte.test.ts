// MM.4b fixed stars, the Western tab: the block is a table of each body in conjunction with a star of the chosen set (the star's name from the
// payload labels, its sign and degrees, latitude, V magnitude and class, the body, the signed difference and the orb), the orb row used, the stars
// that could not be placed, and a plain sentence for each reason the whole block is unavailable. Names and numbers only (P2). The page without
// the block is compared byte for byte in `WesternChart.westernblocks.svelte.test.ts` (the stored baselines, never recorded again).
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

type Ok = Extract<NonNullable<WesternPayload['natal']>, { status: 'ok' }>;
let royal: WesternPayload;
let behenian: WesternPayload;
beforeAll(async () => {
  royal = await westernWithHouses({ fixed_stars: true });
  behenian = await westernWithHouses({ fixed_stars: true, star_set: 'behenian' });
});
const clone = (p: WesternPayload): WesternPayload => JSON.parse(JSON.stringify(p));
const natalOf = (p: WesternPayload) => p.natal as Ok;
const show = (p: WesternPayload = royal) =>
  render(WesternChart, { payload: p, asOf: ASOF, birthHref: '/e/edit#birth' });
const block = () =>
  document.querySelector<HTMLElement>('[data-block="fixed_stars"]') as HTMLElement;
const rows = (table: HTMLElement) =>
  within(table)
    .getAllByRole('row')
    .slice(1)
    .map((r) =>
      [...within(r).queryAllByRole('rowheader'), ...within(r).queryAllByRole('cell')].map(
        (c) => c.textContent?.trim() ?? '',
      ),
    );

describe('the fixed stars of a chart', () => {
  it('is a table with one row per conjunction, the orb row used, the star set and what the pack rests on', () => {
    show();
    const b = within(block());
    expect(b.getByRole('heading', { name: 'Fixed stars' })).toBeInTheDocument();
    expect(b.getByText('Star set: Royal stars (Robson 1923)')).toBeInTheDocument();
    expect(
      b.getByText(
        'Orb by magnitude class (row robson-1923): 1: 7.50°, 2: 5.50°, 3: 3.67°, 4: 1.50°',
      ),
    ).toBeInTheDocument();
    const table = b.getByRole('table', { name: 'Bodies in conjunction with a star' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual([
      'Star',
      'Sign',
      'Degrees in the sign',
      'Latitude',
      'Magnitude (V)',
      'Magnitude class',
      'Body',
      'Difference (body minus star)',
      'Orb',
    ]);
    // A body ahead of the star has a positive difference, one behind it a negative one; the orb is the distance either way.
    expect(rows(table)).toEqual([
      ['Aldebaran', 'Pisces', '22.91°', '-5.47°', '0.86', '1', 'Sun', '+1.25°', '1.25°'],
      ['Aldebaran', 'Pisces', '22.91°', '-5.47°', '0.86', '1', 'Mercury', '-2.61°', '2.61°'],
      ['Regulus', 'Scorpio', '4.43°', '-5.47°', '0.86', '1', 'Moon', '-0.40°', '0.40°'],
    ]);
    expect(b.getByText(/^Rests on: Star data: the V magnitudes are from/)).toBeInTheDocument();
  });

  it('lists a star the backend could not place, with the reason, and the stars of another set with two magnitude classes', () => {
    show();
    expect(
      within(block()).getByText('Antares: the ephemeris in use cannot calculate it'),
    ).toBeInTheDocument();
    expect(within(block()).getByText('Left out of this block')).toBeInTheDocument();
    document.body.innerHTML = '';
    show(behenian);
    const b = within(block());
    expect(b.getByText('Star set: Behenian stars (Agrippa 1651)')).toBeInTheDocument();
    const table = b.getByRole('table');
    const classOf = (name: string) =>
      rows(table)
        .filter((r) => r[0] === name)
        .map((r) => [r[5], r[7], r[8]]);
    expect(classOf('Algol')).toEqual([
      ['2', '+1.24°', '1.24°'],
      ['2', '-5.00°', '5.00°'],
    ]);
    expect(classOf('Alcyone (Pleiades)')).toEqual([
      ['3', '+3.00°', '3.00°'],
      ['3', '-3.24°', '3.24°'],
    ]);
  });

  it('says plainly when no body is in conjunction, and keeps the star set and the orbs', () => {
    const p = clone(royal);
    (natalOf(p).fixed_stars as { conjunctions: unknown[] }).conjunctions = [];
    show(p);
    const b = within(block());
    expect(
      b.getByText('No body is in conjunction with a star of this set within the orbs.'),
    ).toBeInTheDocument();
    expect(b.queryByRole('table')).toBeNull();
    expect(b.getByText(/^Star set: /)).toBeInTheDocument();
  });

  it('is shown only while it is in the payload, and the other blocks are as they were beside it', async () => {
    show();
    expect(block()).not.toBeNull();
    document.body.innerHTML = '';
    const all = await westernWithHouses({ lots: true, fixed_stars: true });
    const { unmount } = show(all);
    expect(document.querySelector('[data-block="lots"]')).not.toBeNull();
    expect(block()).not.toBeNull();
    unmount();
    const off = clone(all);
    (natalOf(off) as unknown as Record<string, unknown>).fixed_stars = undefined;
    show(off);
    expect(block()).toBeNull();
    expect(screen.queryByText('Fixed stars')).toBeNull();
    expect(document.querySelector('[data-block="lots"]')).not.toBeNull();
  });
});

describe('a fixed-star block that could not be calculated', () => {
  const REASONS: [string, RegExp][] = [
    [
      'needs_data_files',
      /^The fixed-star file is not installed: put sefstars\.txt in the ephemeris\/ folder inside this server’s data folder, then restart the server\.$/,
    ],
    [
      'unsupported',
      /^The fixed stars are calculated only with the Swiss Ephemeris and the tropical zodiac; this chart uses another ephemeris or a sidereal zodiac\.$/,
    ],
    [
      'ephemeris_not_loaded',
      /^The fixed stars need the Swiss Ephemeris, which is not running on this server\.$/,
    ],
    ['a_reason_no_version_knows', /^The fixed stars could not be calculated for this chart\.$/],
  ];
  for (const [reason, text] of REASONS)
    it(`says why: ${reason}`, () => {
      const p = clone(royal);
      natalOf(p).fixed_stars = { status: 'unavailable', reason } as never;
      show(p);
      const b = within(block());
      expect(b.getByRole('heading', { name: 'Fixed stars' })).toBeInTheDocument();
      expect(b.getByRole('note').textContent).toMatch(text);
      expect(b.queryByRole('table')).toBeNull();
      expect(b.queryByText(/^Rests on/)).toBeNull();
      // The rest of the chart is untouched, and no path of the server's disk is written.
      expect(screen.getByRole('table', { name: 'Natal planets' })).toBeInTheDocument();
      expect(b.getByRole('note').textContent).not.toMatch(/\/(Users|home|var|data)\//);
    });
});

describe('the words of the fixed stars', () => {
  it('are in zh-CN and zh-TW, with the terms of the copied Markdown and the star names of the pack', async () => {
    await setUiLocale('zh-CN');
    const { unmount } = show();
    let b = within(block());
    expect(b.getByRole('heading', { name: '恒星' })).toBeInTheDocument();
    expect(b.getByText('恒星组：四大王星（罗布森 1923）')).toBeInTheDocument();
    expect(
      b.getByText('容许度（按星等级，robson-1923）：1: 7.50°, 2: 5.50°, 3: 3.67°, 4: 1.50°'),
    ).toBeInTheDocument();
    const table = b.getByRole('table', { name: '与恒星合相的天体' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual([
      '恒星',
      '星座',
      '星座内度数',
      '黄纬',
      '星等（V）',
      '星等级',
      '天体',
      '黄经差（天体减恒星）',
      '容许度',
    ]);
    expect(rows(table)[0]).toEqual([
      '毕宿五',
      '双鱼座',
      '22.91°',
      '-5.47°',
      '0.86',
      '1',
      '太阳',
      '+1.25°',
      '1.25°',
    ]);
    expect(b.getByText('轩辕十四', { selector: 'th' })).toBeInTheDocument();
    expect(b.getByText(/^心宿二：/)).toBeInTheDocument();
    expect(b.getByText(/^数据包说明：/)).toBeInTheDocument();
    unmount();
    await setUiLocale('zh-TW');
    show();
    b = within(block());
    expect(b.getByRole('heading', { name: '恆星' })).toBeInTheDocument();
    expect(b.getByText('恆星組：四大王星（羅布森 1923）')).toBeInTheDocument();
    expect(b.getAllByText('畢宿五', { selector: 'th' })).toHaveLength(2);
    expect(b.getByRole('table', { name: '與恆星合相的天體' })).toBeInTheDocument();
    expect(b.getByText(/^資料包說明：/)).toBeInTheDocument();
  });

  it('are plain text: a pack that writes markup in a star name or a note shows the characters, never an element', () => {
    const p = clone(royal);
    const evil = '<img src=x onerror=alert(1)> <b>x</b>';
    (p.labels.stars as Record<string, Record<string, string>>).aldebaran = { en: evil };
    (natalOf(p).fixed_stars as { source: string }).source = evil;
    show(p);
    expect(block().querySelector('img, b')).toBeNull();
    expect(block()).toHaveTextContent(evil);
  });

  it('say nothing of meaning, strength or verdict, in the three languages, with the block in each state', async () => {
    const states: WesternPayload[] = [royal, behenian];
    for (const reason of [
      'needs_data_files',
      'unsupported',
      'ephemeris_not_loaded',
      'a_reason_no_version_knows',
    ]) {
      const p = clone(royal);
      natalOf(p).fixed_stars = { status: 'unavailable', reason } as never;
      states.push(p);
    }
    const empty = clone(royal);
    (natalOf(empty).fixed_stars as { conjunctions: unknown[] }).conjunctions = [];
    states.push(empty);
    for (const locale of ['en', 'zh-CN', 'zh-TW'] as const) {
      await setUiLocale(locale);
      for (const p of states) {
        const { unmount } = show(p);
        // The pack's own note is the pack's text, checked in core; the words of the page are checked here.
        const text = (block().textContent ?? '').replace(
          /(Rests on|数据包说明|資料包說明)[:：].*$/gm,
          '',
        );
        expect(p2Findings(text, locale), locale).toEqual([]);
        if (locale !== 'en') expect(text, locale).not.toContain('会');
        unmount();
      }
    }
  });

  it('passes axe, with the written details on and off', async () => {
    const { container } = show();
    expect(await axeViolations(container)).toEqual([]);
    screen.getByRole('switch', { name: 'Show written details' }).click();
    expect(await axeViolations(container)).toEqual([]);
    expect(block()).not.toBeNull();
  });
});
