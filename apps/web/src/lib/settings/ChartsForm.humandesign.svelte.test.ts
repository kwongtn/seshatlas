// The Human Design row of the Charts form (MM.6, SPEC 12.8 and 12.12): a switch that is off until turned on, whose hint says the view
// is a calculation of ids and numbers and that nothing changes while it is off; the node (true or mean) and the school (fed by the
// pack in use) show only while it is on, and are saved through PATCH /api/settings/charts. (`ChartsForm.hebrew.svelte.test.ts` has
// the other switch row.)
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

const SWITCH = 'Show Human Design';
const NODE = 'Lunar node used';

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
const HUMAN_DESIGN = method({
  id: 'human-design-default',
  adapter: 'human-design',
  name: 'Human Design: wheel, centres, channels and ordered rules (ids and numbers)',
  schools: [
    choice('default', 'Common', 'The wheel from 302 degrees.'),
    choice('type-narrow', 'Type: the narrower link rule'),
    choice('authority-by-channel', 'Authority: by channel'),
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
        human_design: merge(stored?.human_design, body.human_design),
      } as ChartSettingsInput;
      return view();
    },
    'GET /api/ephemeris': () => {
      throw new Error('no ephemeris here');
    },
    'GET /api/methods': () => ({ items: w.methods ?? [ZIWEI, BAZI, HUMAN_DESIGN] }),
    // The Human Design row reads no pack data: a request for it would be a bug.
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

describe('the Human Design row of the Charts form', () => {
  it('is among the switch rows: every switchable group has one (a new one fails here until it has its row)', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const switchable = CHART_SETTING_GROUPS.filter(
      (g) => 'enabled' in resolveChartSettings(undefined)[g],
    );
    expect(switchable).toContain('human_design');
    expect(r.getByRole('switch', { name: SWITCH })).toBeInTheDocument();
    expect(r.getByRole('group', { name: 'Human Design' })).toBeInTheDocument();
  });

  it('sits before the Hebrew date, so the Hebrew date and the Western timing keep the last two places', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const groups = r.getAllByRole('group').map((g) => g.querySelector('legend')?.textContent);
    expect(groups.at(-1)).toBe('Western timing');
    expect(groups.at(-2)).toBe('Hebrew date');
    expect(groups.at(-3)).toBe('Human Design');
  });

  it('is off by default, says the view is a calculation and that nothing changes while it is off, and shows none of its options', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const sw = r.getByRole('switch', { name: SWITCH });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toHaveAccessibleDescription(/ids and numbers/);
    expect(sw).toHaveAccessibleDescription(
      /It is a calculation: nothing in it is described or interpreted/,
    );
    expect(sw).toHaveAccessibleDescription(/While it is off, nothing changes/);
    expect(r.queryByRole('combobox', { name: NODE })).toBeNull();
    // The existing groups are as they were: only the 紫微 and 八字 schools.
    expect(r.getAllByRole('combobox', { name: 'School' })).toHaveLength(2);
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the options only while it is on: the school from the pack in use, the node from the provider', async () => {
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
      'Type: the narrower link rule',
      'Authority: by channel',
    ]);
    expect(r.getAllByText(/Chart-data pack in use: Human Design/)).toHaveLength(1);
    const node = r.getByRole('combobox', { name: NODE });
    expect(node).toHaveValue('true');
    expect(optionTexts(node)).toEqual(['True node (default)', 'Mean node']);
    expect(api.callsTo('GET /api/methods/:ref/data')).toHaveLength(0);
    expect(await axeViolations()).toEqual([]);
    await user.click(r.getByRole('switch', { name: SWITCH }));
    expect(r.queryByRole('combobox', { name: NODE })).toBeNull();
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
      'type-narrow',
    );
    await user.selectOptions(r.getByRole('combobox', { name: NODE }), 'mean');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).human_design).toEqual({
      enabled: true,
      node: 'mean',
      school: 'type-narrow',
    });
    expect(await screen.findByText(/Chart settings saved\./)).toBeInTheDocument();
  });

  it('sends the true node, "not set" as null for the school and a switch left off as false', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).human_design).toEqual({ enabled: false, node: 'true', school: null });
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'false');
  });

  it('starts from what is stored, keeps a school the pack no longer has (named, clearable), and keeps choices while off', async () => {
    const api = await world({
      stored: { human_design: { enabled: true, node: 'mean', school: 'gone' } },
    });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.getByRole('switch', { name: SWITCH })).toHaveAttribute('aria-checked', 'true');
    expect(r.getByRole('combobox', { name: NODE })).toHaveValue('mean');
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
    expect(patched(api).human_design).toMatchObject({
      enabled: false,
      node: 'mean',
      school: 'gone',
    });
  });

  it('offers no school when the pack is not listed, and still saves the node', async () => {
    const api = await world({
      methods: [ZIWEI, BAZI],
      stored: { human_design: { enabled: true } },
    });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.getAllByRole('combobox', { name: 'School' })).toHaveLength(2);
    await user.selectOptions(r.getByRole('combobox', { name: NODE }), 'mean');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).human_design).toMatchObject({ enabled: true, node: 'mean' });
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
    // Tab order after the switch: the pack link, the school, the node.
    await user.tab();
    expect(r.getAllByRole('link', { name: 'Choose another pack' }).at(-1)).toHaveFocus();
    await user.tab();
    expect(r.getAllByRole('combobox', { name: 'School' })[2]).toHaveFocus();
    await user.tab();
    const node = r.getByRole('combobox', { name: NODE });
    expect(node).toHaveFocus();
    await user.selectOptions(node, 'mean');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).human_design).toMatchObject({ enabled: true, node: 'mean' });
  });

  it('is written in zh-CN with the same controls', async () => {
    await world();
    await setUiLocale('zh-CN');
    render(ChartsSection);
    await screen.findByRole('button', { name: /^保存/ });
    const r = within(screen.getByRole('region', { name: '排盘' }));
    const sw = r.getByRole('switch', { name: '显示人类图' });
    expect(sw).toHaveAccessibleDescription(/关闭时一切照旧/);
    expect(sw).toHaveAccessibleDescription(/这是计算，其中没有任何描述或解读/);
    await userEvent.setup({ delay: null }).click(sw);
    expect(r.getByRole('combobox', { name: '采用的月交点' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
