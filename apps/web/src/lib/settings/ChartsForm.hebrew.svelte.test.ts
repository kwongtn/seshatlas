// The Hebrew date row of the Charts form (MM.3b, SPEC 12.8 and 12.10): a switch that is off until turned on, whose hint says nothing
// changes while it is off; the options (school, where the day begins, the dating of the 72 names) show only while it is on, the school
// fed by the pack in use, and are saved through PATCH /api/settings/charts. The two fixed lists (the day rule and the dating) are the
// provider's own, so no pack data is read. (`ChartsForm.mesoamerican.svelte.test.ts` has the other switch row.)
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

const SWITCH = 'Show the Hebrew date';
const DAY = 'The day begins at';
const DATING = 'Dating of the 72 names';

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
const HEBREW = method({
  id: 'hebrew-default',
  adapter: 'hebrew',
  name: 'Hebrew date: month names, Omer pairings, the 72 names',
  schools: [
    choice('default', 'Common', 'The day begins at midnight, no angel dating.'),
    choice('quinaries', '72 quinaries from 0 degrees Aries (a reading)'),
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
        hebrew: merge(stored?.hebrew, body.hebrew),
      } as ChartSettingsInput;
      return view();
    },
    'GET /api/ephemeris': () => {
      throw new Error('no ephemeris here');
    },
    'GET /api/methods': () => ({ items: w.methods ?? [ZIWEI, BAZI, HEBREW] }),
    // The Hebrew row reads no pack data: a request for it would be a bug.
    'GET /api/methods/:ref/data': ({ params }) => {
      throw new Error(`no data expected for ${String(params.ref)}`);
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

describe('the Hebrew row of the Charts form', () => {
  it('is among the switch rows: every switchable group has one (a new one fails here until it has its row)', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const switchable = CHART_SETTING_GROUPS.filter(
      (g) => 'enabled' in resolveChartSettings(undefined)[g],
    );
    expect(switchable).toContain('hebrew');
    expect(r.getByRole('switch', { name: SWITCH })).toBeInTheDocument();
  });

  it('is off by default, says nothing changes while it is off, and shows none of its options', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const sw = r.getByRole('switch', { name: SWITCH });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toHaveAccessibleDescription(/While it is off, nothing changes/);
    expect(r.queryByRole('combobox', { name: DAY })).toBeNull();
    expect(r.queryByRole('combobox', { name: DATING })).toBeNull();
    // The existing groups are as they were: only the 紫微 and 八字 schools.
    expect(r.getAllByRole('combobox', { name: 'School' })).toHaveLength(2);
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the options only while it is on: the school from the pack in use, the two lists from the provider', async () => {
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
      '72 quinaries from 0 degrees Aries (a reading)',
    ]);
    expect(r.getAllByText(/Chart-data pack in use: Hebrew date/)).toHaveLength(1);
    const day = r.getByRole('combobox', { name: DAY });
    expect(day).toHaveValue('');
    expect(optionTexts(day)).toEqual([
      'Not set (the school decides, else the default)',
      'The calendar day (midnight) (default)',
      'Sunset at the birth place',
    ]);
    // Midnight is the default and the sunset rule is honest about what it needs and what it never does.
    expect(day).toHaveAccessibleDescription(/needs the time and the place of birth/);
    expect(day).toHaveAccessibleDescription(/does not use midnight instead/);
    const dating = r.getByRole('combobox', { name: DATING });
    expect(dating).toHaveValue('');
    expect(optionTexts(dating)).toEqual([
      'Not set (the school decides, else the default)',
      'None (default)',
      "Quinaries (the pack's reading)",
    ]);
    // The reading is the pack's own, not the tradition's.
    expect(dating).toHaveAccessibleDescription(/the pack in use declares/);
    expect(dating).toHaveAccessibleDescription(/not the rule of one tradition/);
    expect(api.callsTo('GET /api/methods/:ref/data')).toHaveLength(0);
    expect(await axeViolations()).toEqual([]);
    await user.click(r.getByRole('switch', { name: SWITCH }));
    expect(r.queryByRole('combobox', { name: DAY })).toBeNull();
    expect(r.queryByRole('combobox', { name: DATING })).toBeNull();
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
      'quinaries',
    );
    await user.selectOptions(r.getByRole('combobox', { name: DAY }), 'sunset');
    await user.selectOptions(r.getByRole('combobox', { name: DATING }), 'quinaries');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).hebrew).toEqual({
      enabled: true,
      school: 'quinaries',
      day_begins: 'sunset',
      angel_dating: 'quinaries',
    });
    expect(await screen.findByText(/Chart settings saved\./)).toBeInTheDocument();
  });

  it('sends "not set" as null, so the school decides, and a switch left off as false', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).hebrew).toEqual({
      enabled: false,
      school: null,
      day_begins: null,
      angel_dating: null,
    });
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'false');
  });

  it('starts from what is stored, keeps a school the pack no longer has (named, clearable), and keeps choices while off', async () => {
    const api = await world({
      stored: { hebrew: { enabled: true, day_begins: 'sunset', school: 'gone' } },
    });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'true');
    expect(r.getByRole('combobox', { name: DAY })).toHaveValue('sunset');
    expect(r.getByRole('combobox', { name: DATING })).toHaveValue('');
    const school = r.getAllByRole('combobox', { name: 'School' })[2] as HTMLElement;
    expect(school).toHaveValue('gone');
    expect(
      within(school).getByRole('option', { name: 'gone (not in the pack in use)' }),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    // Switched off, the choices are kept (not cleared) and the switch is saved as off.
    await user.click(r.getByRole('switch', { name: SWITCH }));
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).hebrew).toMatchObject({
      enabled: false,
      day_begins: 'sunset',
      school: 'gone',
    });
  });

  it('offers no school when the pack is not listed, and still saves the rest', async () => {
    const api = await world({ methods: [ZIWEI, BAZI], stored: { hebrew: { enabled: true } } });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.getAllByRole('combobox', { name: 'School' })).toHaveLength(2);
    expect(r.getByRole('combobox', { name: DAY })).toBeInTheDocument();
    expect(r.getByRole('combobox', { name: DATING })).toBeInTheDocument();
    await user.selectOptions(r.getByRole('combobox', { name: DATING }), 'none');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).hebrew).toMatchObject({ enabled: true, angel_dating: 'none' });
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
    // Tab order after the switch: the pack link, the school, the day rule, the dating.
    await user.tab();
    expect(r.getAllByRole('link', { name: 'Choose another pack' }).at(-1)).toHaveFocus();
    await user.tab();
    expect(r.getAllByRole('combobox', { name: 'School' })[2]).toHaveFocus();
    await user.tab();
    const day = r.getByRole('combobox', { name: DAY });
    expect(day).toHaveFocus();
    await user.selectOptions(day, 'sunset');
    await user.tab();
    const dating = r.getByRole('combobox', { name: DATING });
    expect(dating).toHaveFocus();
    await user.selectOptions(dating, 'quinaries');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).hebrew).toMatchObject({
      enabled: true,
      day_begins: 'sunset',
      angel_dating: 'quinaries',
    });
  });

  it('is written in zh-CN with the same controls', async () => {
    await world();
    await setUiLocale('zh-CN');
    render(ChartsSection);
    await screen.findByRole('button', { name: /^保存/ });
    const r = within(screen.getByRole('region', { name: '排盘' }));
    const sw = r.getByRole('switch', { name: '显示希伯来历日期' });
    expect(sw).toHaveAccessibleDescription(/关闭时一切照旧/);
    await userEvent.setup({ delay: null }).click(sw);
    expect(r.getByRole('combobox', { name: '一日起算于' })).toBeInTheDocument();
    expect(r.getByRole('combobox', { name: '七十二名的对应方式' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
