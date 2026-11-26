// The Feng Shui row of the Charts form (MM.7, SPEC 12.8 and 12.14): a switch that is off until turned on, whose hint says the view is a
// calculation of names and numbers and that nothing changes while it is off; the school (fed by the pack in use), the year boundary (a fixed
// list) and the target of the annual stars (a year or a date, typed by the person: NO default, NO prefill, empty clears it) show only while it
// is on, and are saved through PATCH /api/settings/charts. (`ChartsForm.vedic.svelte.test.ts` has the switch row after it.)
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

const SWITCH = 'Show Feng Shui';
const BOUNDARY = 'Year read from';
const TARGET = 'Annual stars for (a year or a date)';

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
const FENG_SHUI = method({
  id: 'feng-shui-default',
  adapter: 'feng-shui',
  name: 'Feng Shui: Eight Mansions, 24 mountains, Lo Shu palaces, periods and year positions (tables)',
  schools: [
    choice('default', 'Common', 'The Kua year turns at the instant of 立春.'),
    choice('lunar-new-year', 'Kua year from the lunar new year'),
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
        feng_shui: merge(stored?.feng_shui, body.feng_shui),
      } as ChartSettingsInput;
      return view();
    },
    'GET /api/ephemeris': () => {
      throw new Error('no ephemeris here');
    },
    'GET /api/methods': () => ({ items: w.methods ?? [ZIWEI, BAZI, FENG_SHUI] }),
    'GET /api/methods/:ref/data': () => {
      throw new Error('this row reads no pack data');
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

describe('the Feng Shui row of the Charts form', () => {
  it('is among the switch rows: every switchable group has one (a new one fails here until it has its row)', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const switchable = CHART_SETTING_GROUPS.filter(
      (g) => 'enabled' in resolveChartSettings(undefined)[g],
    );
    expect(switchable).toContain('feng_shui');
    expect(r.getByRole('switch', { name: SWITCH })).toBeInTheDocument();
    expect(r.getByRole('group', { name: 'Feng Shui' })).toBeInTheDocument();
  });

  it('sits before Vedic, so Vedic, Human Design, the Hebrew date and the Western timing keep the last four places', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const groups = r.getAllByRole('group').map((g) => g.querySelector('legend')?.textContent);
    expect(groups.at(-1)).toBe('Western timing');
    expect(groups.at(-2)).toBe('Hebrew date');
    expect(groups.at(-3)).toBe('Human Design');
    expect(groups.at(-4)).toBe('Vedic');
    expect(groups.at(-5)).toBe('Feng Shui');
  });

  it('is off by default, says the view is a calculation and that nothing changes while it is off, and shows none of its options', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const sw = r.getByRole('switch', { name: SWITCH });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toHaveAccessibleDescription(/names and numbers/);
    expect(sw).toHaveAccessibleDescription(
      /It is a calculation of names and numbers: nothing in it is described or interpreted/,
    );
    expect(sw).toHaveAccessibleDescription(/While it is off, nothing changes/);
    expect(r.queryByRole('combobox', { name: BOUNDARY })).toBeNull();
    expect(
      r.queryByRole('textbox', { name: new RegExp(TARGET.replace(/[()]/g, '\\$&')) }),
    ).toBeNull();
    // The existing groups are as they were: only the 紫微 and 八字 schools.
    expect(r.getAllByRole('combobox', { name: 'School' })).toHaveLength(2);
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the options only while it is on: the school from the pack in use, the year boundary, and a target that is empty (no default, no prefill, no placeholder)', async () => {
    await world();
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
      'Kua year from the lunar new year',
    ]);
    expect(r.getAllByText(/Chart-data pack in use: Feng Shui/)).toHaveLength(1);
    const boundary = r.getByRole('combobox', { name: BOUNDARY });
    expect(boundary).toHaveValue('');
    expect(optionTexts(boundary)).toEqual([
      'Not set (the school decides, else the default)',
      'The instant of 立春 (default)',
      'The lunar new year',
    ]);
    const target = r.getByRole('textbox', { name: /Annual stars for \(a year or a date\)/ });
    expect(target).toHaveValue('');
    expect(target).not.toHaveAttribute('placeholder');
    expect(target).toHaveAccessibleDescription(/A year such as 2026, or a date such as 2026-06-15/);
    expect(target).toHaveAccessibleDescription(/There is no default/);
    expect(await axeViolations()).toEqual([]);
    await user.click(r.getByRole('switch', { name: SWITCH }));
    expect(r.queryByRole('combobox', { name: BOUNDARY })).toBeNull();
  });

  it('saves the switch, the school, the boundary and a typed year; an empty target is sent as null (it clears)', async () => {
    const api = await world();
    render(ToastHost);
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: SWITCH }));
    await user.selectOptions(
      r.getAllByRole('combobox', { name: 'School' })[2] as HTMLElement,
      'lunar-new-year',
    );
    await user.selectOptions(r.getByRole('combobox', { name: BOUNDARY }), 'lunar_new_year');
    await user.type(r.getByRole('textbox', { name: /Annual stars for/ }), ' 2026 ');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).feng_shui).toEqual({
      enabled: true,
      year_boundary: 'lunar_new_year',
      school: 'lunar-new-year',
      target: '2026',
    });
    expect(await screen.findByText(/Chart settings saved\./)).toBeInTheDocument();
  });

  it('sends a typed date as it stands, and clears a stored target when the field is emptied', async () => {
    const api = await world({ stored: { feng_shui: { enabled: true, target: '2026-06-15' } } });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const target = r.getByRole('textbox', { name: /Annual stars for/ });
    expect(target).toHaveValue('2026-06-15');
    await user.clear(target);
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).feng_shui).toMatchObject({ enabled: true, target: null });
  });

  it('sends the defaults as "not set" (null) and a switch left off as false, with no target', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).feng_shui).toEqual({
      enabled: false,
      year_boundary: null,
      school: null,
      target: null,
    });
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'false');
  });

  it.each([
    ['2026-02-30', 'a date that is not on the calendar'],
    ['26', 'a year of two digits'],
    ['2026-6-1', 'a date without its zeros'],
    ['next year', 'words'],
  ])(
    'refuses %s (%s): says what to type, sends nothing, and leaves the focus on the field',
    async (typed) => {
      const api = await world();
      render(ChartsSection);
      const user = userEvent.setup({ delay: null });
      const r = await region();
      await user.click(r.getByRole('switch', { name: SWITCH }));
      const target = r.getByRole('textbox', { name: /Annual stars for/ });
      await user.type(target, typed);
      await user.click(save());
      expect(
        await r.findByText('Type a year such as 2026, or a real date such as 2026-06-15.'),
      ).toBeInTheDocument();
      expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(0);
      expect(target).toHaveAttribute('aria-invalid', 'true');
      await waitFor(() => expect(target).toHaveFocus());
      expect(await axeViolations()).toEqual([]);
    },
  );

  it('starts from what is stored, keeps a school the pack no longer has (named, clearable), and keeps choices while off', async () => {
    const api = await world({
      stored: {
        feng_shui: {
          enabled: true,
          year_boundary: 'lunar_new_year',
          target: '2027',
          school: 'gone',
        },
      },
    });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'true');
    expect(r.getByRole('combobox', { name: BOUNDARY })).toHaveValue('lunar_new_year');
    expect(r.getByRole('textbox', { name: /Annual stars for/ })).toHaveValue('2027');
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
    expect(patched(api).feng_shui).toMatchObject({
      enabled: false,
      year_boundary: 'lunar_new_year',
      target: '2027',
      school: 'gone',
    });
  });

  it('offers no school while no Feng Shui pack is listed, and still saves the rest', async () => {
    const api = await world({ methods: [ZIWEI, BAZI] });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: SWITCH }));
    expect(r.getAllByRole('combobox', { name: 'School' })).toHaveLength(2);
    await user.selectOptions(r.getByRole('combobox', { name: BOUNDARY }), 'lichun');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).feng_shui).toMatchObject({ enabled: true, year_boundary: 'lichun' });
  });

  it('is complete by keyboard: the switch, the school, the boundary and the target are reached in order and operated', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const sw = r.getByRole('switch', { name: SWITCH });
    sw.focus();
    await user.keyboard(' ');
    expect(sw).toHaveAttribute('aria-checked', 'true');
    // Tab order after the switch: the pack link, the school, the boundary, the target.
    await user.tab();
    expect(r.getAllByRole('link', { name: 'Choose another pack' })[2]).toHaveFocus();
    await user.tab();
    expect(r.getAllByRole('combobox', { name: 'School' })[2]).toHaveFocus();
    await user.tab();
    expect(r.getByRole('combobox', { name: BOUNDARY })).toHaveFocus();
    await user.tab();
    const target = r.getByRole('textbox', { name: /Annual stars for/ });
    expect(target).toHaveFocus();
    await user.keyboard('2031');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).feng_shui).toMatchObject({ enabled: true, target: '2031' });
  });

  it('is written in zh-CN with the same controls', async () => {
    await world();
    await setUiLocale('zh-CN');
    render(ChartsSection);
    await screen.findByRole('button', { name: /^保存/ });
    const r = within(screen.getByRole('region', { name: '排盘' }));
    const sw = r.getByRole('switch', { name: '显示风水' });
    expect(sw).toHaveAccessibleDescription(/关闭时一切照旧/);
    expect(sw).toHaveAccessibleDescription(/其中没有任何描述或解读/);
    await userEvent.setup({ delay: null }).click(sw);
    expect(r.getByRole('combobox', { name: '年份起算' })).toBeInTheDocument();
    expect(
      within(r.getByRole('combobox', { name: '年份起算' })).getByRole('option', {
        name: '立春的时刻（默认）',
      }),
    ).toBeInTheDocument();
    expect(r.getByRole('textbox', { name: /流年星所取的年份或日期/ })).toHaveValue('');
    expect(await axeViolations()).toEqual([]);
  });
});
