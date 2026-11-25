// The three extra Western blocks in the Charts form (MM.4b, SPEC 12.4 and 12.8): a switch each (Arabic lots, Aspect patterns,
// Declination parallels), off until turned on, whose hint says nothing changes while it is off; the lot set and the day-or-night rule
// show only while the lots are on, fed by the western pack in use (`data.lot_sets`, `data.sect_rules`); a switch turned off sends null,
// so its key is absent again; everything is saved through PATCH /api/settings/charts and is keyboard operable.
// (`ChartsSection.svelte.test.ts` covers the other Western options.)
import {
  type ChartSettingsInput,
  type ChartSettingsView,
  explicitChartKeys,
  type MethodDataView,
  type MethodSummary,
  resolveChartSettings,
} from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import ToastHost from '../components/ToastHost.svelte';
import { i18n, setUiLocale } from '../i18n/index.svelte.js';
import { resetMethodCache } from '../methods/api.js';
import { settings } from '../settings.svelte.js';
import ChartsSection from './ChartsSection.svelte';

afterEach(async () => {
  await setUiLocale('en');
  i18n.locale = 'en';
});
beforeEach(() => resetMethodCache());

const LOTS = 'Arabic lots';
const PATTERNS = 'Aspect patterns';
const PARALLELS = 'Declination parallels';
const LOT_SET = 'Lot set';
const SECT = 'Day or night rule';
const OFF_HINT = /While it is off, nothing changes and the chart is as it was\./;

const method = (
  over: Partial<MethodSummary> & Pick<MethodSummary, 'id' | 'adapter'>,
): MethodSummary => ({
  name: over.id,
  version: '1.0.0',
  ref: `${over.id}@1.0.0`,
  input_kind: 'chart',
  source: 'builtin',
  active: true,
  default: true,
  ...over,
});
const WEST = method({
  id: 'western-astrology',
  adapter: 'western-astrology',
  name: 'Western astrology',
  presets: [{ id: 'modern', name: 'Modern', description: null, source: null }],
  default_preset: 'modern',
});
const ZIWEI = method({ id: 'ziwei-default', adapter: 'ziwei', name: '紫微 default' });
const BAZI = method({ id: 'bazi-default', adapter: 'bazi', name: '八字 default' });
const BASE_DATA = {
  presets: [
    { id: 'modern', name: 'Modern', description: null, source: null, by: 'aspect', orbs: {} },
  ],
  default_preset: 'modern',
  aspects: [{ id: 'conjunction', name: 'conjunction', angle: 0, kind: 'major' }],
  bodies: [{ id: 'sun', name: 'Sun', group: 'planet', default: true, aspects: true }],
};
const LOT_DATA: MethodDataView = {
  ...WEST,
  data: {
    ...BASE_DATA,
    lot_sets: [
      {
        id: 'reversed',
        name: 'Reversed at night (Firmicus, Valens)',
        source: 'Source of the first set.',
      },
      { id: 'ptolemy-lilly', name: 'Ptolemy and Lilly', source: 'Source of the second set.' },
    ],
    sect_rules: [
      { id: 'sun-house', name: 'Sun in houses 7 to 12', source: 'Source of the house rule.' },
      { id: 'sun-horizon', name: 'Sun above the horizon (Ascendant test)', source: null },
    ],
  },
};
const OLD_DATA: MethodDataView = { ...WEST, data: BASE_DATA };

interface World {
  stored?: ChartSettingsInput;
  data?: MethodDataView | 'fails';
  ui_locale?: 'en' | 'zh-CN';
}
async function world(w: World = {}) {
  let stored = w.stored;
  const view = (): ChartSettingsView => ({
    ...resolveChartSettings(stored),
    explicit: explicitChartKeys(stored),
    packs: [],
  });
  const api = installFakeApi({
    'GET /api/settings': () =>
      fx.settings({ ui_locale: w.ui_locale ?? 'en', ...(stored ? { charts: stored } : {}) }),
    'GET /api/settings/charts': view,
    'PATCH /api/settings/charts': ({ body }) => {
      // The server merges key by key; a null removes the key.
      const merge = (a: object | undefined, b: object | undefined) => {
        const out: Record<string, unknown> = { ...a };
        for (const [k, v] of Object.entries(b ?? {})) {
          if (v === null) delete out[k];
          else out[k] = v;
        }
        return out;
      };
      stored = {
        ziwei: merge(stored?.ziwei, body.ziwei),
        bazi: merge(stored?.bazi, body.bazi),
        western: {
          ...merge(stored?.western, body.western),
          orbs: merge(stored?.western?.orbs, body.western?.orbs),
        },
      } as ChartSettingsInput;
      return view();
    },
    'GET /api/ephemeris': () => {
      throw new Error('no ephemeris here');
    },
    'GET /api/methods': () => ({ items: [ZIWEI, BAZI, WEST] }),
    'GET /api/methods/:ref/data': () => {
      if (w.data === 'fails') throw new Error('data failed');
      return w.data ?? LOT_DATA;
    },
  });
  settings.reset();
  await settings.load(true);
  return { api, stored: () => stored };
}

const region = async () => {
  await screen.findByRole('button', { name: /^(Save|保存)/ });
  return within(screen.getByRole('region', { name: /^(Charts|排盘)/ }));
};
const save = () => screen.getByRole('button', { name: /^Save.*Charts/ });
const sent = (api: Awaited<ReturnType<typeof world>>['api']) =>
  (api.callsTo('PATCH /api/settings/charts')[0]?.input as { body: ChartSettingsInput } | undefined)
    ?.body ?? {};
const optionTexts = (el: HTMLElement) =>
  within(el)
    .getAllByRole('option')
    .map((o) => o.textContent);

describe('the three Western block switches', () => {
  it('are off by default, say nothing changes while off, and show neither select', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    for (const name of [LOTS, PATTERNS, PARALLELS]) {
      const sw = r.getByRole('switch', { name });
      expect(sw).toHaveAttribute('aria-checked', 'false');
      expect(sw).toHaveAccessibleDescription(OFF_HINT);
    }
    expect(r.queryByRole('combobox', { name: LOT_SET })).toBeNull();
    expect(r.queryByRole('combobox', { name: SECT })).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it('are in the Western group', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const group = r.getByRole('group', { name: 'Western chart' });
    for (const name of [LOTS, PATTERNS, PARALLELS])
      expect(within(group).getByRole('switch', { name })).toBeInTheDocument();
  });

  it('show the lot set and the day or night rule only while the lots are on, from the pack in use', async () => {
    await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const lots = r.getByRole('switch', { name: LOTS });
    lots.focus();
    await user.keyboard('{Enter}');
    expect(lots).toHaveAttribute('aria-checked', 'true');
    const set = r.getByRole('combobox', { name: LOT_SET });
    const rule = r.getByRole('combobox', { name: SECT });
    expect(set).toHaveValue('');
    expect(optionTexts(set)).toEqual([
      'Not set (the pack’s default)',
      'Reversed at night (Firmicus, Valens)',
      'Ptolemy and Lilly',
    ]);
    expect(optionTexts(rule)).toEqual([
      'Not set (the pack’s default)',
      'Sun in houses 7 to 12',
      'Sun above the horizon (Ascendant test)',
    ]);
    await user.selectOptions(set, 'ptolemy-lilly');
    expect(set).toHaveAccessibleDescription(/Source: Source of the second set\./);
    await user.selectOptions(rule, 'sun-house');
    expect(rule).toHaveAccessibleDescription(/Source: Source of the house rule\./);
    expect(await axeViolations()).toEqual([]);
    await user.keyboard('{Escape}');
    lots.focus();
    await user.keyboard(' ');
    expect(lots).toHaveAttribute('aria-checked', 'false');
    expect(r.queryByRole('combobox', { name: LOT_SET })).toBeNull();
    expect(r.queryByRole('combobox', { name: SECT })).toBeNull();
  });

  it('keep the switches but hide the selects when the pack data has no lot sets, or does not load', async () => {
    for (const data of [OLD_DATA, 'fails'] as const) {
      await world({ data });
      const { unmount } = render(ChartsSection);
      const user = userEvent.setup({ delay: null });
      const r = await region();
      await user.click(r.getByRole('switch', { name: LOTS }));
      expect(r.getByRole('switch', { name: LOTS })).toHaveAttribute('aria-checked', 'true');
      expect(r.queryByRole('combobox', { name: LOT_SET })).toBeNull();
      expect(r.queryByRole('combobox', { name: SECT })).toBeNull();
      unmount();
      resetMethodCache();
    }
  });

  it('save as true with the two choices, and come back as they were set', async () => {
    const w = await world();
    render(ToastHost);
    const { unmount } = render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: LOTS }));
    await user.selectOptions(r.getByRole('combobox', { name: LOT_SET }), 'ptolemy-lilly');
    await user.selectOptions(r.getByRole('combobox', { name: SECT }), 'sun-horizon');
    await user.click(r.getByRole('switch', { name: PATTERNS }));
    await user.click(r.getByRole('switch', { name: PARALLELS }));
    await user.click(save());
    await waitFor(() => expect(w.api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(sent(w.api).western).toMatchObject({
      lots: true,
      lot_set: 'ptolemy-lilly',
      sect_rule: 'sun-horizon',
      patterns: true,
      parallels: true,
    });
    expect(w.stored()?.western).toMatchObject({ lots: true, patterns: true, parallels: true });
    unmount();
    resetMethodCache();
    render(ChartsSection);
    const again = await region();
    expect(again.getByRole('switch', { name: LOTS })).toHaveAttribute('aria-checked', 'true');
    expect(again.getByRole('switch', { name: PATTERNS })).toHaveAttribute('aria-checked', 'true');
    expect(again.getByRole('switch', { name: PARALLELS })).toHaveAttribute('aria-checked', 'true');
    expect(again.getByRole('combobox', { name: LOT_SET })).toHaveValue('ptolemy-lilly');
    expect(again.getByRole('combobox', { name: SECT })).toHaveValue('sun-horizon');
  });

  it('send null for a switch turned off, and clear the lot set and the rule with the lots, so the keys are absent again', async () => {
    const w = await world({
      stored: {
        western: {
          lots: true,
          lot_set: 'ptolemy-lilly',
          sect_rule: 'sun-house',
          patterns: true,
          parallels: true,
        },
      },
    });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.getByRole('switch', { name: LOTS })).toHaveAttribute('aria-checked', 'true');
    expect(r.getByRole('combobox', { name: LOT_SET })).toHaveValue('ptolemy-lilly');
    await user.click(r.getByRole('switch', { name: LOTS }));
    await user.click(r.getByRole('switch', { name: PATTERNS }));
    await user.click(r.getByRole('switch', { name: PARALLELS }));
    await user.click(save());
    await waitFor(() => expect(w.api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    const body = sent(w.api).western as Record<string, unknown>;
    for (const k of ['lots', 'lot_set', 'sect_rule', 'patterns', 'parallels'])
      expect(body[k], k).toBeNull();
    const western = w.stored()?.western as Record<string, unknown>;
    for (const k of ['lots', 'lot_set', 'sect_rule', 'patterns', 'parallels'])
      expect(k in western, k).toBe(false);
  });

  it('send nothing new when none was touched: every key null, so no chart changes', async () => {
    const w = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    await region();
    await user.click(save());
    await waitFor(() => expect(w.api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(sent(w.api).western).toMatchObject({
      lots: null,
      lot_set: null,
      sect_rule: null,
      patterns: null,
      parallels: null,
    });
    expect(Object.keys(w.stored()?.western ?? {})).not.toContain('lots');
  });

  it('offer the pack’s default as the first option of each select, and it saves null', async () => {
    const w = await world({
      stored: { western: { lots: true, lot_set: 'ptolemy-lilly', sect_rule: 'sun-house' } },
    });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    for (const name of [LOT_SET, SECT]) {
      const select = r.getByRole('combobox', { name });
      expect(within(select).getAllByRole('option')[0]).toHaveTextContent(
        'Not set (the pack’s default)',
      );
      await user.selectOptions(select, '');
    }
    await user.click(save());
    await waitFor(() => expect(w.api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(sent(w.api).western).toMatchObject({ lots: true, lot_set: null, sect_rule: null });
    expect(w.stored()?.western).not.toHaveProperty('lot_set');
  });

  it('keep a saved lot set the pack in use no longer has, named and clearable', async () => {
    await world({ stored: { western: { lots: true, lot_set: 'old-set' } } });
    render(ChartsSection);
    const r = await region();
    const set = r.getByRole('combobox', { name: LOT_SET });
    expect(set).toHaveValue('old-set');
    expect(optionTexts(set)).toContain('old-set (not in the pack in use)');
  });

  it('are written in zh-CN, with the terms of the copied Markdown', async () => {
    await world({ ui_locale: 'zh-CN' });
    await setUiLocale('zh-CN');
    render(ChartsSection);
    const r = await region();
    for (const name of ['阿拉伯点（Lots）', '相位格局', '赤纬平行'])
      expect(r.getByRole('switch', { name })).toHaveAccessibleDescription(/关闭时，一切照旧/);
  });
});
