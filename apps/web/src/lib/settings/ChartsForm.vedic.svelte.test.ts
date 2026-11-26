// The Vedic row of the Charts form (MM.5a, SPEC 12.8 and 12.13): a switch that is off until turned on, whose hint says the view is a
// calculation of names and numbers and that nothing changes while it is off; the ayanamsa, node, house system, dasha levels and day rule
// (fixed lists of the provider) and the school, dasha system and year length (fed by the pack in use) show only while it is on, and are
// saved through PATCH /api/settings/charts. (`ChartsForm.humandesign.svelte.test.ts` has the other switch row it sits beside.)
import {
  CHART_SETTING_GROUPS,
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

const SWITCH = 'Show Vedic';
const AYANAMSA = 'Ayanamsa';
const NODE = 'Lunar nodes (Rahu and Ketu)';
const HOUSE = 'House system';
const SYSTEM = 'Dasha system';
const LEVELS = 'Dasha levels';
const YEAR = 'Year length';
const DAY = 'Day begins';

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
const VEDIC = method({
  id: 'vedic-default',
  adapter: 'vedic',
  name: 'Vedic: names, rings and day parts (names and numbers)',
  schools: [
    choice('default', 'Common', 'Vimshottari dasha; the weekday begins at sunrise.'),
    choice('yogini', 'Yogini dasha'),
    choice('sign-wide', 'Dignity by the whole sign'),
    choice('surya-siddhanta-karana', 'Karana as the Surya Siddhanta gives the fixed four'),
  ],
  default_school: 'default',
});
/** The rows `GET /api/methods/:ref/data` sends for the two row choices (the shape this form reads). */
const VEDIC_DATA: MethodDataView = {
  ...VEDIC,
  data: {
    dasha_systems: [
      { id: 'vimshottari', name: 'Vimshottari (120 years)', source: 'The first system.' },
      { id: 'yogini', name: 'Yogini (36 years)', source: null },
    ],
    year_lengths: [
      {
        id: 'sidereal',
        name: 'Sidereal year (365.256364 days)',
        days: 365.256364,
        default: true,
        source: 'The sidereal year.',
      },
      { id: 'julian', name: 'Julian year (365.25 days)', days: 365.25, source: null },
      { id: 'tropical', name: 'Tropical year (365.2422 days)', days: 365.2422, source: null },
      { id: 'savana', name: 'Savana year (360 days)', days: 360, source: null },
    ],
  },
};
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
  data?: MethodDataView | 'fails';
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
      const merge = <T extends object>(a: T | undefined, b: T | undefined) => {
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
        vedic: merge(stored?.vedic, body.vedic),
      } as ChartSettingsInput;
      return view();
    },
    'GET /api/ephemeris': () => {
      throw new Error('no ephemeris here');
    },
    'GET /api/methods': () => ({ items: w.methods ?? [ZIWEI, BAZI, VEDIC] }),
    'GET /api/methods/:ref/data': () => {
      if (w.data === 'fails') throw new Error('data failed');
      return w.data ?? VEDIC_DATA;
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

describe('the Vedic row of the Charts form', () => {
  it('is among the switch rows: every switchable group has one (a new one fails here until it has its row)', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const switchable = CHART_SETTING_GROUPS.filter(
      (g) => 'enabled' in resolveChartSettings(undefined)[g],
    );
    expect(switchable).toContain('vedic');
    expect(r.getByRole('switch', { name: SWITCH })).toBeInTheDocument();
    expect(r.getByRole('group', { name: 'Vedic' })).toBeInTheDocument();
  });

  it('sits before Human Design, so Human Design, the Hebrew date and the Western timing keep the last three places', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const groups = r.getAllByRole('group').map((g) => g.querySelector('legend')?.textContent);
    expect(groups.at(-1)).toBe('Western timing');
    expect(groups.at(-2)).toBe('Hebrew date');
    expect(groups.at(-3)).toBe('Human Design');
    expect(groups.at(-4)).toBe('Vedic');
  });

  it('is off by default, says the view is a calculation and that nothing changes while it is off, and shows none of its options', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const sw = r.getByRole('switch', { name: SWITCH });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toHaveAccessibleDescription(/names and numbers/);
    expect(sw).toHaveAccessibleDescription(
      /It is a calculation: nothing in it is described or interpreted/,
    );
    expect(sw).toHaveAccessibleDescription(/While it is off, nothing changes/);
    for (const name of [NODE, SYSTEM, LEVELS, YEAR, DAY])
      expect(r.queryByRole('combobox', { name }), name).toBeNull();
    // The existing groups are as they were: only the 紫微 and 八字 schools.
    expect(r.getAllByRole('combobox', { name: 'School' })).toHaveLength(2);
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the options only while it is on: the school, dasha system and year length from the pack in use, the rest from the provider', async () => {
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
      'Yogini dasha',
      'Dignity by the whole sign',
      'Karana as the Surya Siddhanta gives the fixed four',
    ]);
    expect(r.getAllByText(/Chart-data pack in use: Vedic/)).toHaveLength(1);
    const ayanamsa = r.getAllByRole('combobox', { name: AYANAMSA }).at(-1) as HTMLElement;
    expect(ayanamsa).toHaveValue('lahiri');
    expect(optionTexts(ayanamsa)).toEqual([
      'Lahiri (Chitrapaksha) (default)',
      'Fagan-Bradley',
      'Raman',
      'Krishnamurti (KP)',
      'J2000',
      'True Citra (Spica at 0° Libra)',
    ]);
    const node = r.getByRole('combobox', { name: NODE });
    expect(node).toHaveValue('true');
    expect(optionTexts(node)).toEqual(['True node (default)', 'Mean node']);
    const house = r.getAllByRole('combobox', { name: HOUSE }).at(-1) as HTMLElement;
    expect(house).toHaveValue('whole-sign');
    expect(optionTexts(house)).toEqual(['Whole Sign (default)', 'Equal']);
    const system = r.getByRole('combobox', { name: SYSTEM });
    expect(system).toHaveValue('');
    expect(optionTexts(system)).toEqual([
      'Not set (the school decides, else the default)',
      'Vimshottari (120 years)',
      'Yogini (36 years)',
    ]);
    const levels = r.getByRole('combobox', { name: LEVELS });
    expect(levels).toHaveValue('3');
    expect(optionTexts(levels)).toEqual([
      '1',
      '2',
      '3 (default)',
      '4 (not in common use)',
      '5 (not in common use)',
    ]);
    const year = r.getByRole('combobox', { name: YEAR });
    expect(year).toHaveValue('');
    expect(optionTexts(year)).toEqual([
      'Not set (the pack’s default)',
      'Sidereal year (365.256364 days)',
      'Julian year (365.25 days)',
      'Tropical year (365.2422 days)',
      'Savana year (360 days)',
    ]);
    const day = r.getByRole('combobox', { name: DAY });
    expect(day).toHaveValue('');
    expect(optionTexts(day)).toEqual([
      'Not set (the school decides, else the default)',
      'Sunrise at the birth place (default)',
      'Midnight (the calendar day)',
    ]);
    // The rows of a chosen option show their source.
    await user.selectOptions(year, 'sidereal');
    expect(r.getByText(/The sidereal year\./)).toBeInTheDocument();
    expect(api.callsTo('GET /api/methods/:ref/data')).toHaveLength(1);
    expect(await axeViolations()).toEqual([]);
    await user.click(r.getByRole('switch', { name: SWITCH }));
    expect(r.queryByRole('combobox', { name: NODE })).toBeNull();
    expect(r.queryByRole('combobox', { name: LEVELS })).toBeNull();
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
      'yogini',
    );
    await user.selectOptions(
      r.getAllByRole('combobox', { name: AYANAMSA }).at(-1) as HTMLElement,
      'raman',
    );
    await user.selectOptions(r.getByRole('combobox', { name: NODE }), 'mean');
    await user.selectOptions(
      r.getAllByRole('combobox', { name: HOUSE }).at(-1) as HTMLElement,
      'equal',
    );
    await user.selectOptions(r.getByRole('combobox', { name: SYSTEM }), 'yogini');
    await user.selectOptions(r.getByRole('combobox', { name: LEVELS }), '5');
    await user.selectOptions(r.getByRole('combobox', { name: YEAR }), 'julian');
    await user.selectOptions(r.getByRole('combobox', { name: DAY }), 'midnight');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).vedic).toEqual({
      enabled: true,
      ayanamsa: 'raman',
      node: 'mean',
      house_system: 'equal',
      dasha_system: 'yogini',
      dasha_levels: 5,
      year_length: 'julian',
      day_begins: 'midnight',
      school: 'yogini',
    });
    expect(await screen.findByText(/Chart settings saved\./)).toBeInTheDocument();
  });

  it('sends the defaults, "not set" as null for each option the school or the pack decides, and a switch left off as false', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).vedic).toEqual({
      enabled: false,
      ayanamsa: 'lahiri',
      node: 'true',
      house_system: 'whole-sign',
      dasha_system: null,
      dasha_levels: 3,
      year_length: null,
      day_begins: null,
      school: null,
    });
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'false');
  });

  it('starts from what is stored, keeps a row the pack no longer has (named, clearable), and keeps choices while off', async () => {
    const api = await world({
      stored: {
        vedic: {
          enabled: true,
          node: 'mean',
          dasha_levels: 4,
          dasha_system: 'ashtottari',
          year_length: 'gone',
          day_begins: 'midnight',
          school: 'gone',
        },
      },
    });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'true');
    expect(r.getByRole('combobox', { name: NODE })).toHaveValue('mean');
    expect(r.getByRole('combobox', { name: LEVELS })).toHaveValue('4');
    expect(r.getByRole('combobox', { name: DAY })).toHaveValue('midnight');
    const school = r.getAllByRole('combobox', { name: 'School' })[2] as HTMLElement;
    expect(school).toHaveValue('gone');
    expect(
      within(school).getByRole('option', { name: 'gone (not in the pack in use)' }),
    ).toBeInTheDocument();
    const system = r.getByRole('combobox', { name: SYSTEM });
    expect(system).toHaveValue('ashtottari');
    expect(
      within(system).getByRole('option', { name: 'ashtottari (not in the pack in use)' }),
    ).toBeInTheDocument();
    expect(r.getByRole('combobox', { name: YEAR })).toHaveValue('gone');
    expect(await axeViolations()).toEqual([]);
    // Switched off, the choices are kept (not cleared) and the switch is saved as off.
    await user.click(r.getByRole('switch', { name: SWITCH }));
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).vedic).toMatchObject({
      enabled: false,
      node: 'mean',
      dasha_levels: 4,
      dasha_system: 'ashtottari',
      year_length: 'gone',
      day_begins: 'midnight',
      school: 'gone',
    });
  });

  it('offers no school when the pack is not listed, no dasha system or year length when its data does not load, and still saves the rest', async () => {
    const api = await world({ methods: [ZIWEI, BAZI, VEDIC], data: 'fails' });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: SWITCH }));
    expect(r.queryByRole('combobox', { name: SYSTEM })).toBeNull();
    expect(r.queryByRole('combobox', { name: YEAR })).toBeNull();
    expect(r.getByRole('combobox', { name: LEVELS })).toBeInTheDocument();
    await user.selectOptions(r.getByRole('combobox', { name: LEVELS }), '2');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).vedic).toMatchObject({ enabled: true, dasha_levels: 2 });
  });

  it('asks for no pack data and offers no school while no Vedic pack is listed', async () => {
    const api = await world({ methods: [ZIWEI, BAZI] });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: SWITCH }));
    expect(r.getAllByRole('combobox', { name: 'School' })).toHaveLength(2);
    expect(r.queryByRole('combobox', { name: SYSTEM })).toBeNull();
    expect(api.callsTo('GET /api/methods/:ref/data')).toHaveLength(0);
  });

  it('is complete by keyboard: the switch and each select are reached in order and operated', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const sw = r.getByRole('switch', { name: SWITCH });
    sw.focus();
    await user.keyboard(' ');
    expect(sw).toHaveAttribute('aria-checked', 'true');
    // Tab order after the switch: the pack link, the school, then the options in the order of the form.
    await user.tab();
    expect(r.getAllByRole('link', { name: 'Choose another pack' })[2]).toHaveFocus();
    await user.tab();
    expect(r.getAllByRole('combobox', { name: 'School' })[2]).toHaveFocus();
    await user.tab();
    expect(r.getAllByRole('combobox', { name: AYANAMSA }).at(-1)).toHaveFocus();
    await user.tab();
    const node = r.getByRole('combobox', { name: NODE });
    expect(node).toHaveFocus();
    await user.selectOptions(node, 'mean');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).vedic).toMatchObject({ enabled: true, node: 'mean' });
  });

  it('is written in zh-CN with the same controls', async () => {
    await world();
    await setUiLocale('zh-CN');
    render(ChartsSection);
    await screen.findByRole('button', { name: /^保存/ });
    const r = within(screen.getByRole('region', { name: '排盘' }));
    const sw = r.getByRole('switch', { name: '显示吠陀占星' });
    expect(sw).toHaveAccessibleDescription(/关闭时一切照旧/);
    expect(sw).toHaveAccessibleDescription(/这是计算，其中没有任何描述或解读/);
    await userEvent.setup({ delay: null }).click(sw);
    expect(r.getByRole('combobox', { name: '月交点（罗睺和计都）' })).toBeInTheDocument();
    expect(r.getByRole('combobox', { name: 'Dasha 层级' })).toBeInTheDocument();
    expect(r.getByRole('combobox', { name: '一日起算' })).toBeInTheDocument();
    expect(
      within(r.getByRole('combobox', { name: 'Dasha 层级' })).getByRole('option', {
        name: '5（不常用）',
      }),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
