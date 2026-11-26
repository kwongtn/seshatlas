// The KP row of the Charts form (MM.5c, SPEC 12.8 and 12.17): a switch that is off until turned on, whose hint says the view is a
// calculation of names and numbers and that nothing changes while it is off; the node and the sub-sub lord (fixed by the provider) and the
// school (fed by the pack in use) show only while it is on, and are saved through PATCH /api/settings/charts. The ayanamsa and the house
// system are fixed and are not options. (`ChartsForm.vedic.svelte.test.ts` has the other switch row it sits beside.)
import {
  CHART_SETTING_GROUPS,
  type ChartSettingsInput,
  type ChartSettingsView,
  explicitChartKeys,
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

const SWITCH = 'Show KP';
const NODE = 'Lunar nodes for Rahu and Ketu';
const SUBSUB = 'Sub-sub lord';

const choice = (id: string, name: string, description: string | null = null) => ({
  id,
  name,
  description,
  source: null,
});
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
const KP = method({
  id: 'kp-default',
  adapter: 'kp',
  name: 'KP (Krishnamurti Paddhati): the 249-part table',
  schools: [
    choice(
      'default',
      'Common',
      'The 249-part table derived from the Vimshottari proportions; the classical sign lords.',
    ),
    choice('other', 'Another table'),
  ],
  default_school: 'default',
});
const ZIWEI = method({
  id: 'ziwei-default',
  adapter: 'ziwei',
  name: '紫微 default',
  schools: [choice('default', 'Common school')],
  default_school: 'default',
});
const BAZI = method({
  id: 'bazi-default',
  adapter: 'bazi',
  name: '八字 default',
  schools: [choice('default', 'Common school')],
  default_school: 'default',
});

interface World {
  stored?: ChartSettingsInput;
  methods?: MethodSummary[];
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
      fx.settings({ ui_locale: 'en', ...(stored ? { charts: stored } : {}) }),
    'GET /api/settings/charts': view,
    'PATCH /api/settings/charts': ({ body }) => {
      stored = { ...stored, kp: { ...stored?.kp, ...body.kp } } as ChartSettingsInput;
      return view();
    },
    'GET /api/ephemeris': () => {
      throw new Error('no ephemeris here');
    },
    'GET /api/methods': () => ({ items: w.methods ?? [ZIWEI, BAZI, KP] }),
    'GET /api/methods/:ref/data': () => {
      throw new Error('KP needs no pack data');
    },
  });
  settings.reset();
  await settings.load(true);
  return api;
}

const region = async () => {
  await screen.findByRole('button', { name: /^Save/ });
  return within(screen.getByRole('region', { name: 'Charts' }));
};
const patched = (api: Awaited<ReturnType<typeof world>>): ChartSettingsInput =>
  (api.callsTo('PATCH /api/settings/charts')[0]?.input as { body: ChartSettingsInput } | undefined)
    ?.body ?? {};
const save = () => screen.getByRole('button', { name: /Save.*Charts/ });
const optionTexts = (el: HTMLElement) =>
  within(el)
    .getAllByRole('option')
    .map((o) => o.textContent);

describe('the KP row of the Charts form', () => {
  it('is among the switch rows: every switchable group has one (a new one fails here until it has its row)', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const switchable = CHART_SETTING_GROUPS.filter(
      (g) => 'enabled' in resolveChartSettings(undefined)[g],
    );
    expect(switchable).toContain('kp');
    expect(r.getByRole('switch', { name: SWITCH })).toBeInTheDocument();
    expect(r.getByRole('group', { name: 'KP' })).toBeInTheDocument();
  });

  it('sits before Numerology, so Numerology and every group after it keep the last seven places', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const groups = r.getAllByRole('group').map((g) => g.querySelector('legend')?.textContent);
    expect(groups.slice(-8)).toEqual([
      'KP',
      'Numerology',
      'Gematria',
      'Feng Shui',
      'Vedic',
      'Human Design',
      'Hebrew date',
      'Western timing',
    ]);
  });

  it('is off by default, says the view is a calculation and that nothing changes while it is off, and shows none of its options', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const sw = r.getByRole('switch', { name: SWITCH });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toHaveAccessibleDescription(/KP \(Krishnamurti Paddhati\)/);
    expect(sw).toHaveAccessibleDescription(
      /It is a calculation: nothing in it is described or interpreted/,
    );
    expect(sw).toHaveAccessibleDescription(/While it is off, nothing changes/);
    expect(r.queryByRole('combobox', { name: NODE })).toBeNull();
    expect(r.queryByRole('switch', { name: SUBSUB })).toBeNull();
    // The existing groups are as they were: only the 紫微 and 八字 schools.
    expect(r.getAllByRole('combobox', { name: 'School' })).toHaveLength(2);
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the options only while it is on: the school from the pack in use, the node and the sub-sub lord from the provider, and nothing fixed as an option', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: SWITCH }));
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'true');
    const schools = r.getAllByRole('combobox', { name: 'School' });
    expect(schools).toHaveLength(3);
    expect(optionTexts(schools[2] as HTMLElement)).toEqual([
      'Pack default: Common',
      'Common',
      'Another table',
    ]);
    expect(r.getAllByText(/Chart-data pack in use: KP/)).toHaveLength(1);
    const node = r.getByRole('combobox', { name: NODE });
    expect(node).toHaveValue('true');
    expect(optionTexts(node)).toEqual(['True node (default)', 'Mean node']);
    expect(r.getByRole('switch', { name: SUBSUB })).toHaveAttribute('aria-checked', 'true');
    // The ayanamsa and the house system are fixed: said in a line, not offered. The Western and Vedic groups keep their own.
    expect(
      r.getByText(/The ayanamsa \(Krishnamurti\) and the house system \(Placidus\) are fixed/),
    ).toBeInTheDocument();
    const group = within(r.getByRole('group', { name: 'KP' }));
    expect(group.queryByRole('combobox', { name: /Ayanamsa|House system/ })).toBeNull();
    // The pack's data is not asked for: the schools come with the pack's summary.
    expect(api.callsTo('GET /api/methods/:ref/data')).toHaveLength(0);
    expect(await axeViolations()).toEqual([]);
    await user.click(r.getByRole('switch', { name: SWITCH }));
    expect(r.queryByRole('combobox', { name: NODE })).toBeNull();
    expect(r.queryByRole('switch', { name: SUBSUB })).toBeNull();
  });

  it('saves the switch and every choice', async () => {
    const api = await world();
    render(ToastHost);
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: SWITCH }));
    await user.selectOptions(
      r.getAllByRole('combobox', { name: 'School' })[2] as HTMLElement,
      'other',
    );
    await user.selectOptions(r.getByRole('combobox', { name: NODE }), 'mean');
    await user.click(r.getByRole('switch', { name: SUBSUB }));
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).kp).toEqual({
      enabled: true,
      node: 'mean',
      sub_sub: false,
      school: 'other',
    });
    expect(await screen.findByText(/Chart settings saved\./)).toBeInTheDocument();
  });

  it('sends the defaults (the sub-sub lord on, the true node, no school) and a switch left off as false', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).kp).toEqual({ enabled: false, node: 'true', sub_sub: true, school: null });
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'false');
  });

  it('starts from what is stored, keeps a school the pack no longer has (named, clearable), and keeps choices while off', async () => {
    const api = await world({
      stored: { kp: { enabled: true, node: 'mean', sub_sub: false, school: 'gone' } },
    });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'true');
    expect(r.getByRole('combobox', { name: NODE })).toHaveValue('mean');
    expect(r.getByRole('switch', { name: SUBSUB })).toHaveAttribute('aria-checked', 'false');
    const school = r.getAllByRole('combobox', { name: 'School' })[2] as HTMLElement;
    expect(school).toHaveValue('gone');
    expect(
      within(school).getByRole('option', { name: 'gone (not in the pack in use)' }),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    await user.click(r.getByRole('switch', { name: SWITCH }));
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).kp).toEqual({
      enabled: false,
      node: 'mean',
      sub_sub: false,
      school: 'gone',
    });
  });

  it('offers no school while no KP pack is listed, and still saves the rest', async () => {
    const api = await world({ methods: [ZIWEI, BAZI] });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: SWITCH }));
    expect(r.getAllByRole('combobox', { name: 'School' })).toHaveLength(2);
    await user.click(r.getByRole('switch', { name: SUBSUB }));
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).kp).toMatchObject({ enabled: true, sub_sub: false, school: null });
  });

  it('is complete by keyboard: the switch, the school, the node and the sub-sub switch are reached in order and operated', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const sw = r.getByRole('switch', { name: SWITCH });
    sw.focus();
    await user.keyboard(' ');
    expect(sw).toHaveAttribute('aria-checked', 'true');
    // Tab order after the switch: the pack link, the school, the node, then the sub-sub switch.
    await user.tab();
    await user.tab();
    expect(r.getAllByRole('combobox', { name: 'School' })[2]).toHaveFocus();
    await user.tab();
    const node = r.getByRole('combobox', { name: NODE });
    expect(node).toHaveFocus();
    await user.selectOptions(node, 'mean');
    await user.tab();
    const sub = r.getByRole('switch', { name: SUBSUB });
    expect(sub).toHaveFocus();
    await user.keyboard(' ');
    expect(sub).toHaveAttribute('aria-checked', 'false');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).kp).toMatchObject({ enabled: true, node: 'mean', sub_sub: false });
  });

  it('is written in zh-CN with the same controls', async () => {
    await world();
    await setUiLocale('zh-CN');
    render(ChartsSection);
    await screen.findByRole('button', { name: /^保存/ });
    const r = within(screen.getByRole('region', { name: '排盘' }));
    const sw = r.getByRole('switch', { name: '显示 KP' });
    expect(sw).toHaveAccessibleDescription(/关闭时一切照旧/);
    expect(sw).toHaveAccessibleDescription(/这是计算，其中没有任何描述或解读/);
    await userEvent.setup({ delay: null }).click(sw);
    expect(r.getAllByRole('combobox', { name: '月交点（罗睺和计都）' })).toHaveLength(1);
    expect(r.getByRole('switch', { name: '再细分守护星' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
