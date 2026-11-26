// The Mesoamerican row of the Charts form (MM.3a, SPEC 12.8 and 12.9): a switch that is off until turned on, whose hint says nothing
// changes while it is off; the system's options (school, correlation, Aztec day alignment, the K'iche' name) show only while it is on,
// fed by the pack in use, and are saved through PATCH /api/settings/charts. (`ChartsSection.svelte.test.ts` covers the other groups.)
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

const SWITCH = 'Show the Mesoamerican calendars';
const CORRELATION = 'Correlation (day number)';
const ALIGNMENT = 'Aztec day alignment';
const KICHE = "Show the K'iche' name beside the Maya name of a day sign";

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
const MM = method({
  id: 'mesoamerican-default',
  adapter: 'mesoamerican',
  name: 'Mesoamerican calendars: names and conventions',
  schools: [
    choice('default', 'Common', '584283 and the usual conventions.'),
    choice('thompson-584285', '584285'),
    choice('martin-skidmore-584286', '584286'),
  ],
  default_school: 'default',
});
/** The rows `GET /api/methods/:ref/data` must send for the two row choices (the shape this form reads). */
const MM_DATA: MethodDataView = {
  ...MM,
  data: {
    correlations: [
      { id: 'c584283', jdn: 584283, name: '584283', source: 'Source of the first row.' },
      { id: 'c584285', jdn: 584285, name: '584285', source: 'Source of the second row.' },
      { id: 'c584286', jdn: 584286, name: '584286', source: null },
    ],
    aztec_alignments: [
      { id: 'caso', name: '1 Coatl is 13 August 1521 (Julian)', source: 'Caso.' },
      { id: 'caso-1519', name: '8 Ehecatl is 8 November 1519 (Julian)', source: null },
      { id: 'follows-tzolkin', name: "Same number and position as the Tzolk'in", source: null },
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
        mesoamerican: merge(stored?.mesoamerican, body.mesoamerican),
      } as ChartSettingsInput;
      return view();
    },
    'GET /api/ephemeris': () => {
      throw new Error('no ephemeris here');
    },
    'GET /api/methods': () => ({ items: w.methods ?? [ZIWEI, BAZI, MM] }),
    'GET /api/methods/:ref/data': () => {
      if (w.data === 'fails') throw new Error('data failed');
      return w.data ?? MM_DATA;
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

describe('the Mesoamerican row of the Charts form', () => {
  it('has a switch for every switchable chart group (a new one fails here until the form has its row)', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const switchable = CHART_SETTING_GROUPS.filter(
      (g) => 'enabled' in resolveChartSettings(undefined)[g],
    );
    const LABEL: Record<string, string> = {
      mesoamerican: SWITCH,
      hebrew: 'Show the Hebrew date',
      human_design: 'Show Human Design',
      vedic: 'Show Vedic',
      feng_shui: 'Show Feng Shui',
      numerology: 'Show Numerology',
      gematria: 'Show Gematria',
      kp: 'Show KP',
      western_timing: 'Show the timing panel on the Western tab',
    };
    for (const g of switchable) {
      const name = LABEL[g];
      expect(name, `the form needs a switch row for the group "${g}"`).toBeDefined();
      expect(r.getByRole('switch', { name: name ?? '' })).toBeInTheDocument();
    }
  });

  it('is off by default, says nothing changes while it is off, and shows none of its options', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const sw = r.getByRole('switch', { name: SWITCH });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toHaveAccessibleDescription(/While it is off, nothing changes/);
    expect(r.queryByRole('combobox', { name: CORRELATION })).toBeNull();
    expect(r.queryByRole('combobox', { name: ALIGNMENT })).toBeNull();
    expect(r.queryByRole('checkbox', { name: KICHE })).toBeNull();
    // The existing groups are as they were: only the 紫微 and 八字 schools.
    expect(r.getAllByRole('combobox', { name: 'School' })).toHaveLength(2);
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the options only while it is on, fed by the rows of the pack in use', async () => {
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
      '584285',
      '584286',
    ]);
    expect(r.getAllByText(/Chart-data pack in use: Mesoamerican calendars/)).toHaveLength(1);
    const correlation = r.getByRole('combobox', { name: CORRELATION });
    expect(correlation).toHaveValue('');
    expect(optionTexts(correlation)).toEqual([
      'Not set (the school decides, else the default)',
      '584283',
      '584285',
      '584286',
    ]);
    const alignment = r.getByRole('combobox', { name: ALIGNMENT });
    expect(optionTexts(alignment)).toEqual([
      'Not set (the school decides, else the default)',
      '1 Coatl is 13 August 1521 (Julian)',
      '8 Ehecatl is 8 November 1519 (Julian)',
      "Same number and position as the Tzolk'in",
    ]);
    expect(r.getByRole('checkbox', { name: KICHE })).not.toBeChecked();
    // The source of a chosen row is shown beside its option.
    await user.selectOptions(correlation, '584285');
    expect(correlation).toHaveAccessibleDescription(/Source: Source of the second row\./);
    expect(await axeViolations()).toEqual([]);
    await user.click(r.getByRole('switch', { name: SWITCH }));
    expect(r.queryByRole('combobox', { name: CORRELATION })).toBeNull();
    expect(r.queryByRole('checkbox', { name: KICHE })).toBeNull();
  });

  it('saves the switch and every choice, the correlation as the number of its row', async () => {
    const api = await world();
    render(ToastHost);
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: SWITCH }));
    await user.selectOptions(
      r.getAllByRole('combobox', { name: 'School' })[2] as HTMLElement,
      'thompson-584285',
    );
    await user.selectOptions(r.getByRole('combobox', { name: CORRELATION }), '584286');
    await user.selectOptions(r.getByRole('combobox', { name: ALIGNMENT }), 'caso-1519');
    await user.click(r.getByRole('checkbox', { name: KICHE }));
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).mesoamerican).toEqual({
      enabled: true,
      school: 'thompson-584285',
      correlation: 584286,
      aztec_alignment: 'caso-1519',
      show_kiche: true,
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
    expect(patched(api).mesoamerican).toEqual({
      enabled: false,
      school: null,
      correlation: null,
      aztec_alignment: null,
      show_kiche: false,
    });
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'false');
  });

  it('starts from what is stored, keeps a stored value the pack no longer has (named, clearable), and keeps choices while off', async () => {
    const api = await world({
      stored: {
        mesoamerican: {
          enabled: true,
          correlation: 584285,
          aztec_alignment: 'gone',
          show_kiche: true,
        },
      },
    });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'true');
    expect(r.getByRole('combobox', { name: CORRELATION })).toHaveValue('584285');
    const alignment = r.getByRole('combobox', { name: ALIGNMENT });
    expect(alignment).toHaveValue('gone');
    expect(
      within(alignment).getByRole('option', { name: 'gone (not in the pack in use)' }),
    ).toBeInTheDocument();
    expect(r.getByRole('checkbox', { name: KICHE })).toBeChecked();
    expect(await axeViolations()).toEqual([]);
    // Switched off, the choices are kept (not cleared) and the switch is saved as off.
    await user.click(r.getByRole('switch', { name: SWITCH }));
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).mesoamerican).toMatchObject({
      enabled: false,
      correlation: 584285,
      aztec_alignment: 'gone',
      show_kiche: true,
    });
  });

  it('offers no row choice when the pack rows did not load, and still saves the rest', async () => {
    const api = await world({
      data: 'fails',
      stored: { mesoamerican: { enabled: true, correlation: 584286 } },
    });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.getAllByRole('combobox', { name: 'School' })).toHaveLength(3);
    expect(r.queryByRole('combobox', { name: CORRELATION })).toBeNull();
    expect(r.queryByRole('combobox', { name: ALIGNMENT })).toBeNull();
    expect(r.getByRole('checkbox', { name: KICHE })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).mesoamerican).toMatchObject({ enabled: true, correlation: 584286 });
  });

  it('is complete by keyboard: the switch, each select and the checkbox are reached in order and operated', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const sw = r.getByRole('switch', { name: SWITCH });
    sw.focus();
    await user.keyboard(' ');
    expect(sw).toHaveAttribute('aria-checked', 'true');
    // Tab order after the switch: the pack link, the school, the correlation, the alignment, the checkbox.
    await user.tab();
    expect(r.getAllByRole('link', { name: 'Choose another pack' }).at(-1)).toHaveFocus();
    await user.tab();
    expect(r.getAllByRole('combobox', { name: 'School' })[2]).toHaveFocus();
    await user.tab();
    const correlation = r.getByRole('combobox', { name: CORRELATION });
    expect(correlation).toHaveFocus();
    await user.selectOptions(correlation, '584285');
    await user.tab();
    const alignment = r.getByRole('combobox', { name: ALIGNMENT });
    expect(alignment).toHaveFocus();
    await user.selectOptions(alignment, 'follows-tzolkin');
    await user.tab();
    const kiche = r.getByRole('checkbox', { name: KICHE });
    expect(kiche).toHaveFocus();
    await user.keyboard(' ');
    expect(kiche).toBeChecked();
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).mesoamerican).toMatchObject({
      enabled: true,
      correlation: 584285,
      aztec_alignment: 'follows-tzolkin',
      show_kiche: true,
    });
  });

  it('is written in zh-CN with the same controls', async () => {
    await world();
    await setUiLocale('zh-CN');
    render(ChartsSection);
    await screen.findByRole('button', { name: /^保存/ });
    const r = within(screen.getByRole('region', { name: '排盘' }));
    const sw = r.getByRole('switch', { name: '显示中美洲历法' });
    expect(sw).toHaveAccessibleDescription(/关闭时一切照旧/);
    await userEvent.setup({ delay: null }).click(sw);
    expect(r.getByRole('combobox', { name: '对应常数（日数）' })).toBeInTheDocument();
    expect(r.getByRole('combobox', { name: '阿兹特克日对位' })).toBeInTheDocument();
    expect(r.getByRole('checkbox', { name: '在日符的玛雅名旁显示基切语名称' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
