// The Western timing group of the Charts form (MM.4a, SPEC 12.8 and 12.11): a switch that is off until turned on, whose hint says the view
// is computed when asked and nothing leaves; the solar arc, the year length and the rulership set show only while it is on, the two rows
// fed by the pack in use (the built-in rows when its data did not load); everything is saved through PATCH /api/settings/charts and is
// keyboard operable. (`ChartsForm.westernblocks.svelte.test.ts` has the switches of the Western group itself.)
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

const SWITCH = 'Show the timing panel on the Western tab';
const ARC = 'Solar arc';
const YEAR = 'Year length for progressions';
const RULERS = 'Rulership set for profections';
const UNSET = 'Not set (the pack’s default)';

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
// What `GET /api/methods/:ref/data` sends for the timing rows: names, defaults and source notes.
const PACK_DATA: MethodDataView = {
  ...WEST,
  data: {
    ...BASE_DATA,
    year_lengths: [
      {
        id: 'tropical',
        name: 'Tropical year (365.2422 days)',
        days: 365.2422,
        default: true,
        source: 'Source of the tropical row.',
      },
      {
        id: 'julian',
        name: 'Julian year (365.25 days)',
        days: 365.25,
        default: false,
        source: 'Source of the Julian row.',
      },
    ],
    rulership_sets: [
      {
        id: 'traditional',
        name: 'Traditional rulers (domicile)',
        default: true,
        source: 'Source of the traditional set.',
      },
      {
        id: 'modern',
        name: 'Modern rulers (Uranus, Neptune and Pluto added)',
        default: false,
        source: 'Source of the modern set.',
      },
    ],
  },
};
// A pack that carries no timing rows (an older pack): the built-in rows stand in.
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
        western: merge(stored?.western, body.western),
        western_timing: merge(stored?.western_timing, body.western_timing),
      } as ChartSettingsInput;
      return view();
    },
    'GET /api/ephemeris': () => {
      throw new Error('no ephemeris here');
    },
    'GET /api/methods': () => ({ items: [ZIWEI, BAZI, WEST] }),
    'GET /api/methods/:ref/data': () => {
      if (w.data === 'fails') throw new Error('data failed');
      return w.data ?? PACK_DATA;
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

describe('the Western timing group of the Charts form', () => {
  it('is among the switch rows: every switchable group has one (a new one fails here until it has its row)', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const switchable = CHART_SETTING_GROUPS.filter(
      (g) => 'enabled' in resolveChartSettings(undefined)[g],
    );
    expect(switchable).toContain('western_timing');
    expect(r.getByRole('switch', { name: SWITCH })).toBeInTheDocument();
  });

  it('is off by default, says it is computed when asked and nothing leaves, and shows none of its options', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const sw = r.getByRole('switch', { name: SWITCH });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toHaveAccessibleDescription(/computed only when Compute is pressed/);
    expect(sw).toHaveAccessibleDescription(/nothing is saved, copied, exported or sent/);
    expect(sw).toHaveAccessibleDescription(/While it is off, nothing changes/);
    for (const name of [ARC, YEAR, RULERS]) expect(r.queryByRole('combobox', { name })).toBeNull();
    expect(r.getByRole('group', { name: 'Western timing' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('comes last, after the Hebrew date, so no other group moves', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const groups = r.getAllByRole('group').map((g) => g.querySelector('legend')?.textContent);
    expect(groups.at(-1)).toBe('Western timing');
    expect(groups.at(-2)).toBe('Hebrew date');
  });

  it('shows the options only while it is on: the arc from the provider, the two rows from the pack in use', async () => {
    const w = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: SWITCH }));
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'true');
    const arc = r.getByRole('combobox', { name: ARC });
    expect(arc).toHaveValue('');
    expect(optionTexts(arc)).toEqual(['Not set (the default)', 'True arc (default)', 'Naibod arc']);
    expect(arc).toHaveAccessibleDescription(/the progressed Sun minus that of the natal Sun/);
    const year = r.getByRole('combobox', { name: YEAR });
    expect(year).toHaveValue('');
    expect(optionTexts(year)).toEqual([
      UNSET,
      'Tropical year (365.2422 days)',
      'Julian year (365.25 days)',
    ]);
    const rulers = r.getByRole('combobox', { name: RULERS });
    expect(optionTexts(rulers)).toEqual([
      UNSET,
      'Traditional rulers (domicile)',
      'Modern rulers (Uranus, Neptune and Pluto added)',
    ]);
    // The source of the chosen row is shown, and nothing says one is right.
    await user.selectOptions(year, 'julian');
    expect(year).toHaveAccessibleDescription(/Source: Source of the Julian row\./);
    await user.selectOptions(rulers, 'modern');
    expect(rulers).toHaveAccessibleDescription(/Source: Source of the modern set\./);
    expect(w.api.callsTo('GET /api/methods/:ref/data').length).toBeGreaterThan(0);
    expect(await axeViolations()).toEqual([]);
    await user.click(r.getByRole('switch', { name: SWITCH }));
    for (const name of [ARC, YEAR, RULERS]) expect(r.queryByRole('combobox', { name })).toBeNull();
  });

  it('offers the built-in rows when the pack data has none, or does not load', async () => {
    for (const data of [OLD_DATA, 'fails'] as const) {
      await world({ data, stored: { western_timing: { enabled: true } } });
      const { unmount } = render(ChartsSection);
      const r = await region();
      expect(optionTexts(r.getByRole('combobox', { name: YEAR }))).toEqual([
        UNSET,
        'Tropical year (365.2422 days)',
        'Julian year (365.25 days)',
      ]);
      expect(optionTexts(r.getByRole('combobox', { name: RULERS }))).toEqual([
        UNSET,
        'Traditional rulers (domicile)',
        'Modern rulers (Uranus, Neptune and Pluto added)',
      ]);
      unmount();
      resetMethodCache();
    }
  });

  it('saves the switch and every choice, and comes back as it was set', async () => {
    const w = await world();
    render(ToastHost);
    const { unmount } = render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: SWITCH }));
    await user.selectOptions(r.getByRole('combobox', { name: ARC }), 'naibod');
    await user.selectOptions(r.getByRole('combobox', { name: YEAR }), 'julian');
    await user.selectOptions(r.getByRole('combobox', { name: RULERS }), 'modern');
    await user.click(save());
    await waitFor(() => expect(w.api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(sent(w.api).western_timing).toEqual({
      enabled: true,
      solar_arc: 'naibod',
      progression_year_length: 'julian',
      profection_rulers: 'modern',
    });
    expect(await screen.findByText(/Chart settings saved\./)).toBeInTheDocument();
    unmount();
    resetMethodCache();
    render(ChartsSection);
    const again = await region();
    expect(again.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'true');
    expect(again.getByRole('combobox', { name: ARC })).toHaveValue('naibod');
    expect(again.getByRole('combobox', { name: YEAR })).toHaveValue('julian');
    expect(again.getByRole('combobox', { name: RULERS })).toHaveValue('modern');
  });

  it('sends "not set" as null, so the pack decides, and a switch left off as false', async () => {
    const w = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(save());
    await waitFor(() => expect(w.api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(sent(w.api).western_timing).toEqual({
      enabled: false,
      solar_arc: null,
      progression_year_length: null,
      profection_rulers: null,
    });
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'false');
  });

  it('starts from what is stored, keeps a row the pack no longer has (named, clearable), and keeps choices while off', async () => {
    const w = await world({
      stored: {
        western_timing: { enabled: true, solar_arc: 'naibod', progression_year_length: 'gone' },
      },
    });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'true');
    expect(r.getByRole('combobox', { name: ARC })).toHaveValue('naibod');
    const year = r.getByRole('combobox', { name: YEAR });
    expect(year).toHaveValue('gone');
    expect(
      within(year).getByRole('option', { name: 'gone (not in the pack in use)' }),
    ).toBeInTheDocument();
    expect(r.getByRole('combobox', { name: RULERS })).toHaveValue('');
    expect(await axeViolations()).toEqual([]);
    await user.selectOptions(year, '');
    await user.click(r.getByRole('switch', { name: SWITCH }));
    await user.click(save());
    await waitFor(() => expect(w.api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(sent(w.api).western_timing).toEqual({
      enabled: false,
      solar_arc: 'naibod',
      progression_year_length: null,
      profection_rulers: null,
    });
  });

  it('is complete by keyboard: the switch, then the pack link and each select, in order', async () => {
    const w = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const sw = r.getByRole('switch', { name: SWITCH });
    sw.focus();
    await user.keyboard(' ');
    expect(sw).toHaveAttribute('aria-checked', 'true');
    await user.tab();
    expect(r.getAllByRole('link', { name: 'Choose another pack' }).at(-1)).toHaveFocus();
    await user.tab();
    const arc = r.getByRole('combobox', { name: ARC });
    expect(arc).toHaveFocus();
    await user.selectOptions(arc, 'true');
    await user.tab();
    expect(r.getByRole('combobox', { name: YEAR })).toHaveFocus();
    await user.tab();
    expect(r.getByRole('combobox', { name: RULERS })).toHaveFocus();
    await user.selectOptions(r.getByRole('combobox', { name: RULERS }), 'modern');
    await user.click(save());
    await waitFor(() => expect(w.api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(sent(w.api).western_timing).toMatchObject({
      enabled: true,
      solar_arc: 'true',
      profection_rulers: 'modern',
    });
  });

  it('is written in zh-CN with the same controls', async () => {
    await world({ ui_locale: 'zh-CN' });
    await setUiLocale('zh-CN');
    render(ChartsSection);
    const r = await region();
    const sw = r.getByRole('switch', { name: '在西方标签页显示时间推算面板' });
    expect(sw).toHaveAccessibleDescription(/只在按下“计算”时才算/);
    await userEvent.setup({ delay: null }).click(sw);
    expect(r.getByRole('combobox', { name: '太阳弧' })).toBeInTheDocument();
    expect(r.getByRole('combobox', { name: '推运年长' })).toBeInTheDocument();
    expect(r.getByRole('combobox', { name: '西方小限守护星体系' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
