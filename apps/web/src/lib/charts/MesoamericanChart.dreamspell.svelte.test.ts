// The Dreamspell count in the Mesoamerican tab (R-3a4, ADR-0133): a table of position, kin, tone and seal with one value in each cell,
// headed with the owner's label; plain position words by default and the traditional names under the school that shows them; the
// typed states of a 29 February, of a school with no row and of a payload stored without the block; the strings in en and zh-CN
// (zh-TW is made from zh-CN) and the words of the tab: no 会, nothing that says what a position, a seal or a tone means (P2).

import { join } from 'node:path';
import {
  type MesoamericanPayload,
  mesoamericanProvider,
  type ProviderOptions,
  p2Findings,
  parsePack,
} from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import en from '../i18n/en/charts.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import zhCN from '../i18n/zh-CN/charts.js';
import zhTW from '../i18n/zh-TW/charts.js';
import MesoamericanChart from './MesoamericanChart.svelte';

const PACK = join(
  import.meta.dirname,
  '../../../../../packages/packs/methods/mesoamerican-default',
);
const LABEL = 'Dreamspell count (modern, 1990), not the traditional count';
let chartData: ProviderOptions['chart_data'];
let chartPack: string;
beforeAll(async () => {
  const parsed = parsePack(await readPackDir(PACK));
  if (!parsed.ok) throw new Error('the built-in Mesoamerican pack did not load');
  const m = parsed.packs.find((p) => p.kind === 'method');
  if (m?.kind !== 'method') throw new Error('no method pack');
  chartData = m.data;
  chartPack = `${m.manifest.id}@${m.manifest.version}`;
});
afterEach(async () => {
  await setUiLocale('en');
});

/** The stored payload (JSON) of a birth, as the server sends it. */
async function payloadOf(day: string, opts: ProviderOptions = {}): Promise<MesoamericanPayload> {
  const p = await mesoamericanProvider.compute(
    {
      occurred_at: '2026-06-15T12:00:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      birth: {
        datetime: `${day}T12:00:00+08:00`,
        tz: 'Asia/Kuala_Lumpur',
        time_known: 'date_only',
        calendar: 'solar',
      },
    },
    { chart_data: chartData, chart_pack: chartPack, ...opts },
  );
  return JSON.parse(JSON.stringify(p));
}
const region = () => within(screen.getByRole('region', { name: LABEL }));

describe('the Dreamspell count of the Mesoamerican tab', () => {
  it('is a table headed with the label: position, kin, tone and seal, one value in each cell', async () => {
    render(MesoamericanChart, { payload: await payloadOf('2012-12-21') });
    const r = region();
    expect(r.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Position',
      'Kin',
      'Tone',
      'Seal',
    ]);
    const rows = r.getAllByRole('row').slice(1);
    expect(
      rows.map((row) => [
        within(row).getByRole('rowheader').textContent,
        ...within(row)
          .getAllByRole('cell')
          .map((c) => c.textContent?.trim()),
      ]),
    ).toEqual([
      // computed, not published values (kin 207 is printed by secondary sources)
      ['Centre', '207', '12 (Crystal)', 'Blue Hand'],
      ['Top', '259', '12 (Crystal)', 'Blue Storm'],
      ['Right', '12', '12 (Crystal)', 'Yellow Human'],
      ['Left', '77', '12 (Crystal)', 'Red Earth'],
      ['Bottom', '54', '2 (Lunar)', 'White Wizard'],
    ]);
    // A kin and a tone are separate cells: no cell holds two numbers (the redaction trap of a table copied as text).
    for (const c of r.getAllByRole('cell'))
      expect(c.textContent?.match(/\d+/g)?.length ?? 0).toBeLessThanOrEqual(1);
    expect(r.getByText('Convention row: default')).toBeInTheDocument();
    expect(r.getByText('The Guide table is a draft.')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('keeps the tone for the Occult under the school that says so, and uses the traditional names under the school that shows them', async () => {
    const same = render(MesoamericanChart, {
      payload: await payloadOf('2012-12-21', { school: 'occult-same-tone' }),
    });
    expect(
      within(screen.getByRole('row', { name: /^Bottom/ }))
        .getAllByRole('cell')
        .map((c) => c.textContent?.trim()),
    ).toEqual(['194', '12 (Crystal)', 'White Wizard']);
    same.unmount();
    render(MesoamericanChart, {
      payload: await payloadOf('2012-12-21', { school: 'traditional-names' }),
    });
    expect(
      region()
        .getAllByRole('rowheader')
        .map((h) => h.textContent),
    ).toEqual(['Destiny', 'Guide', 'Analog', 'Antipode', 'Occult']);
    expect(screen.queryByRole('rowheader', { name: 'Centre' })).toBeNull();
  });

  it('says the typed state of a 29 February and of a school with no row, and draws a payload stored without the block the same way', async () => {
    const leap = render(MesoamericanChart, { payload: await payloadOf('2024-02-29') });
    expect(
      region().getByText('No Dreamspell kin on 29 February (the day is not counted).'),
    ).toBeInTheDocument();
    expect(region().queryByRole('table')).toBeNull();
    expect(region().getByText('Convention row: default')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    leap.unmount();
    // A payload stored before R-3a4 (or by a pack without the file) has no key at all: the same state as `not_in_pack`.
    const old: Partial<MesoamericanPayload> = await payloadOf('2012-12-21');
    delete old.dreamspell;
    delete old.labels?.dreamspell;
    const stale = render(MesoamericanChart, { payload: old as MesoamericanPayload });
    const state = 'The school names no Dreamspell row, so nothing is computed.';
    expect(region().getByText(state)).toBeInTheDocument();
    expect(region().queryByRole('table')).toBeNull();
    // the eight blocks are as before
    expect(screen.getByRole('region', { name: 'Long Count' })).toBeInTheDocument();
    stale.unmount();
    const none = await payloadOf('2012-12-21');
    none.dreamspell = {
      count: 'dreamspell',
      kin: null,
      seal: null,
      tone: null,
      positions: null,
      conventions: null,
      reason: 'not_in_pack',
    };
    render(MesoamericanChart, { payload: none });
    expect(region().getByText(state)).toBeInTheDocument();
  });

  it('names a seal or a tone the labels lack by its key, and draws no row for a position the block lacks (no throw)', async () => {
    const p = await payloadOf('2012-12-21');
    delete p.labels.dreamspell;
    if (p.dreamspell) p.dreamspell.positions = null;
    render(MesoamericanChart, { payload: p });
    const rows = region().getAllByRole('row').slice(1);
    expect(rows).toHaveLength(1);
    expect(
      within(rows[0] as HTMLElement)
        .getAllByRole('cell')
        .map((c) => c.textContent?.trim()),
    ).toEqual(['207', '12', 'blue-hand']);
  });

  it("is written in Simplified and Traditional Chinese, with the heading of core's copied text", async () => {
    await setUiLocale('zh-CN');
    const p = await payloadOf('2012-12-21');
    const view = render(MesoamericanChart, { payload: p });
    const zhLabel = 'Dreamspell 计数（现代，1990 年），不是传统计数';
    const r = within(screen.getByRole('region', { name: zhLabel }));
    expect(r.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      '位置',
      'KIN',
      '调性',
      '图腾',
    ]);
    expect(r.getAllByRole('rowheader').map((h) => h.textContent)).toEqual([
      '中央',
      '上',
      '右',
      '左',
      '下',
    ]);
    expect(mesoamericanProvider.render(p, 'zh-CN')).toContain(`### ${zhLabel}`);
    view.unmount();
    await setUiLocale('zh-TW');
    render(MesoamericanChart, { payload: p });
    const zhTwLabel = 'Dreamspell 計數（現代，1990 年），不是傳統計數';
    expect(screen.getByRole('region', { name: zhTwLabel })).toBeInTheDocument();
    expect(mesoamericanProvider.render(p, 'zh-TW')).toContain(`### ${zhTwLabel}`);
    expect(await axeViolations()).toEqual([]);
  });
});

describe('the words of the Dreamspell section', () => {
  const keys = Object.keys(en).filter(
    (k) => k.startsWith('charts.mm.ds.') || k === 'charts.mm.dreamspell',
  );
  it("has every string in en, zh-CN and zh-TW, and the label is the owner's", () => {
    expect(keys).toHaveLength(14);
    for (const k of keys)
      for (const cat of [en, zhCN, zhTW] as Record<string, string>[])
        expect(cat[k], k).toBeTruthy();
    expect(en['charts.mm.dreamspell']).toBe(LABEL);
  });
  it('has no 会 in Chinese (a character the lint refuses) and no second person, prediction or value word in any language', () => {
    for (const k of keys) {
      for (const cat of [zhCN, zhTW] as Record<string, string>[])
        expect(cat[k], k).not.toMatch(/会/);
      expect(p2Findings(en[k as keyof typeof en] as string, 'en'), k).toEqual([]);
      expect(p2Findings(zhCN[k as keyof typeof zhCN] as string, 'zh-CN'), k).toEqual([]);
      expect(p2Findings(zhTW[k as keyof typeof zhTW] as string, 'zh-TW'), k).toEqual([]);
    }
  });
});
