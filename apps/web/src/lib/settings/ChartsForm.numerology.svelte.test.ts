// The Numerology and Gematria rows of the Charts form (MM.3c, SPEC 12.8, 12.15 and 12.16): a switch each that is off until turned on, whose
// hint says the view is a calculation of numbers and that nothing changes while it is off; the school (fed by the pack in use), the master
// numbers, the letter Y and the life path method (Numerology) show only while it is on, and are saved through PATCH /api/settings/charts.
// There is no date here: the personal year, month and day are worked out on the page from a date typed there and never saved.
import {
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

const NUM = 'Show Numerology';
const GEM = 'Show Gematria';
const MASTERS = 'Master numbers';
const Y = 'The letter Y counts as';
const LIFE_PATH = 'Life path from';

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
const NUMEROLOGY = method({
  id: 'numerology-default',
  adapter: 'numerology',
  name: 'Numerology: letter tables, sets of master numbers and conventions (numbers only)',
  schools: [
    choice('pythagorean', 'Pythagorean', 'Pythagorean letter table; masters 11, 22 and 33.'),
    choice('chaldean', 'Chaldean'),
  ],
  default_school: 'pythagorean',
});
const GEMATRIA = method({
  id: 'gematria-default',
  adapter: 'gematria',
  name: 'Gematria: the Hebrew alphabet and five ciphers (numbers only)',
  schools: [
    choice(
      'default',
      'Common',
      'Five ciphers: standard, with final letters, ordinal, small and Atbash.',
    ),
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
        numerology: merge(stored?.numerology, body.numerology),
        gematria: merge(stored?.gematria, body.gematria),
      } as ChartSettingsInput;
      return view();
    },
    'GET /api/ephemeris': () => {
      throw new Error('no ephemeris here');
    },
    'GET /api/methods': () => ({ items: w.methods ?? [ZIWEI, BAZI, NUMEROLOGY, GEMATRIA] }),
    'GET /api/methods/:ref/data': () => {
      throw new Error('these rows read no pack data');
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

describe('the Numerology row of the Charts form', () => {
  it('has a switch row, and the groups sit before Feng Shui so Feng Shui, Vedic, Human Design, the Hebrew date and the Western timing keep the last five places', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    expect(r.getByRole('switch', { name: NUM })).toBeInTheDocument();
    expect(r.getByRole('group', { name: 'Numerology' })).toBeInTheDocument();
    const groups = r.getAllByRole('group').map((g) => g.querySelector('legend')?.textContent);
    expect(groups.slice(-7)).toEqual([
      'Numerology',
      'Gematria',
      'Feng Shui',
      'Vedic',
      'Human Design',
      'Hebrew date',
      'Western timing',
    ]);
  });

  it('is off by default, says the view is a calculation of numbers and that nothing changes while it is off, and shows none of its options', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const sw = r.getByRole('switch', { name: NUM });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toHaveAccessibleDescription(
      /It is a calculation of numbers: nothing in it is described or interpreted/,
    );
    expect(sw).toHaveAccessibleDescription(/While it is off, nothing changes/);
    for (const name of [MASTERS, Y, LIFE_PATH])
      expect(r.queryByRole('combobox', { name })).toBeNull();
    // The existing groups are as they were: only the 紫微 and 八字 schools.
    expect(r.getAllByRole('combobox', { name: 'School' })).toHaveLength(2);
    // There is no date here: the cycles are never saved.
    expect(r.queryByRole('textbox')).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the options only while it is on: the school from the pack in use, the master numbers, the letter Y and the life path method, each with its default marked', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: NUM }));
    expect(r.getByRole('switch', { name: NUM })).toHaveAttribute('aria-checked', 'true');
    const schools = r.getAllByRole('combobox', { name: 'School' });
    expect(schools).toHaveLength(3);
    expect(optionTexts(schools[2] as HTMLElement)).toEqual([
      'Pack default: Pythagorean',
      'Pythagorean',
      'Chaldean',
    ]);
    expect(r.getAllByText(/Chart-data pack in use: Numerology/)).toHaveLength(1);
    const masters = r.getByRole('combobox', { name: MASTERS });
    expect(masters).toHaveValue('');
    expect(optionTexts(masters)).toEqual([
      'Not set (the school decides, else the default)',
      '11, 22 and 33',
      '11 and 22',
      'None',
    ]);
    expect(masters).toHaveAccessibleDescription(/“Not set” follows the school/);
    expect(optionTexts(r.getByRole('combobox', { name: Y }))).toEqual([
      'Not set (the school decides, else the default)',
      'A consonant (default)',
      'A vowel',
    ]);
    expect(optionTexts(r.getByRole('combobox', { name: LIFE_PATH }))).toEqual([
      'Not set (the school decides, else the default)',
      'The reduced parts (default)',
      'All the digits',
    ]);
    // The pack's data is not read for this row: the sets of master numbers are the built-in pack's three.
    expect(api.callsTo('GET /api/methods/:ref/data')).toHaveLength(0);
    expect(await axeViolations()).toEqual([]);
    await user.click(r.getByRole('switch', { name: NUM }));
    expect(r.queryByRole('combobox', { name: MASTERS })).toBeNull();
  });

  it('saves the switch, the school and the three options; a Gematria row left alone is saved off', async () => {
    const api = await world();
    render(ToastHost);
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: NUM }));
    await user.selectOptions(
      r.getAllByRole('combobox', { name: 'School' })[2] as HTMLElement,
      'chaldean',
    );
    await user.selectOptions(r.getByRole('combobox', { name: MASTERS }), 'two');
    await user.selectOptions(r.getByRole('combobox', { name: Y }), 'vowel');
    await user.selectOptions(r.getByRole('combobox', { name: LIFE_PATH }), 'sum-digits');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).numerology).toEqual({
      enabled: true,
      school: 'chaldean',
      master_numbers: 'two',
      y_rule: 'vowel',
      life_path_method: 'sum-digits',
    });
    expect(patched(api).gematria).toEqual({ enabled: false, school: null });
    expect(await screen.findByText(/Chart settings saved\./)).toBeInTheDocument();
  });

  it('sends the defaults as "not set" (null) and a switch left off as false', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).numerology).toEqual({
      enabled: false,
      school: null,
      master_numbers: null,
      y_rule: null,
      life_path_method: null,
    });
    expect(r.getByRole('switch', { name: NUM })).toHaveAttribute('aria-checked', 'false');
  });

  it('starts from what is stored, keeps a school and a set of master numbers the pack no longer has (named, clearable), and keeps choices while off', async () => {
    const api = await world({
      stored: {
        numerology: {
          enabled: true,
          school: 'gone',
          master_numbers: 'four',
          y_rule: 'vowel',
          life_path_method: 'sum-digits',
        },
      },
    });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.getByRole('switch', { name: NUM })).toHaveAttribute('aria-checked', 'true');
    const school = r.getAllByRole('combobox', { name: 'School' })[2] as HTMLElement;
    expect(school).toHaveValue('gone');
    expect(
      within(school).getByRole('option', { name: 'gone (not in the pack in use)' }),
    ).toBeInTheDocument();
    const masters = r.getByRole('combobox', { name: MASTERS });
    expect(masters).toHaveValue('four');
    expect(
      within(masters).getByRole('option', { name: 'four (not in the pack in use)' }),
    ).toBeInTheDocument();
    expect(r.getByRole('combobox', { name: Y })).toHaveValue('vowel');
    expect(r.getByRole('combobox', { name: LIFE_PATH })).toHaveValue('sum-digits');
    expect(await axeViolations()).toEqual([]);
    await user.click(r.getByRole('switch', { name: NUM }));
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).numerology).toEqual({
      enabled: false,
      school: 'gone',
      master_numbers: 'four',
      y_rule: 'vowel',
      life_path_method: 'sum-digits',
    });
  });

  it('offers no school while no numerology pack is listed, and still saves the rest', async () => {
    const api = await world({ methods: [ZIWEI, BAZI] });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: NUM }));
    expect(r.getAllByRole('combobox', { name: 'School' })).toHaveLength(2);
    await user.selectOptions(r.getByRole('combobox', { name: Y }), 'consonant');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).numerology).toMatchObject({ enabled: true, y_rule: 'consonant' });
  });

  it('is complete by keyboard: the switch, the school, the master numbers, the letter Y and the life path method are reached in order and operated', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const sw = r.getByRole('switch', { name: NUM });
    sw.focus();
    await user.keyboard(' ');
    expect(sw).toHaveAttribute('aria-checked', 'true');
    await user.tab();
    expect(r.getAllByRole('link', { name: 'Choose another pack' })[2]).toHaveFocus();
    await user.tab();
    expect(r.getAllByRole('combobox', { name: 'School' })[2]).toHaveFocus();
    await user.tab();
    expect(r.getByRole('combobox', { name: MASTERS })).toHaveFocus();
    await user.tab();
    expect(r.getByRole('combobox', { name: Y })).toHaveFocus();
    await user.tab();
    expect(r.getByRole('combobox', { name: LIFE_PATH })).toHaveFocus();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).numerology).toMatchObject({ enabled: true });
  });

  it('is written in zh-CN with the same controls', async () => {
    await world();
    await setUiLocale('zh-CN');
    render(ChartsSection);
    await screen.findByRole('button', { name: /^保存/ });
    const r = within(screen.getByRole('region', { name: '排盘' }));
    const sw = r.getByRole('switch', { name: '显示数字命理' });
    expect(sw).toHaveAccessibleDescription(/关闭时一切照旧/);
    expect(sw).toHaveAccessibleDescription(/其中没有任何描述或解读/);
    await userEvent.setup({ delay: null }).click(sw);
    const masters = r.getByRole('combobox', { name: '大师数' });
    expect(optionTexts(masters)).toEqual([
      '未设置（由流派决定，否则用默认）',
      '11、22 和 33',
      '11 和 22',
      '无',
    ]);
    expect(
      within(r.getByRole('combobox', { name: '字母 Y 算作' })).getByRole('option', {
        name: '辅音（默认）',
      }),
    ).toBeInTheDocument();
    expect(
      within(r.getByRole('combobox', { name: '生命路径取自' })).getByRole('option', {
        name: '各部分先化简（默认）',
      }),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('the Gematria row of the Charts form', () => {
  it('is off by default and says the view is a calculation of numbers; its school shows only while it is on, from the pack in use', async () => {
    await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.getByRole('group', { name: 'Gematria' })).toBeInTheDocument();
    const sw = r.getByRole('switch', { name: GEM });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toHaveAccessibleDescription(
      /It is a calculation of numbers: nothing in it is described or interpreted/,
    );
    expect(sw).toHaveAccessibleDescription(/While it is off, nothing changes/);
    expect(r.getAllByRole('combobox', { name: 'School' })).toHaveLength(2);
    await user.click(sw);
    const schools = r.getAllByRole('combobox', { name: 'School' });
    expect(schools).toHaveLength(3);
    expect(optionTexts(schools[2] as HTMLElement)).toEqual(['Pack default: Common', 'Common']);
    expect(r.getAllByText(/Chart-data pack in use: Gematria/)).toHaveLength(1);
    // It has no option but the school: no master numbers, no letter Y and no life path.
    expect(r.queryByRole('combobox', { name: MASTERS })).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it('saves the switch and the school, and a school left alone is sent as null', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: GEM }));
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).gematria).toEqual({ enabled: true, school: null });
  });

  it('is written in zh-CN', async () => {
    await world();
    await setUiLocale('zh-CN');
    render(ChartsSection);
    await screen.findByRole('button', { name: /^保存/ });
    const r = within(screen.getByRole('region', { name: '排盘' }));
    const sw = r.getByRole('switch', { name: '显示希伯来字母数值' });
    expect(sw).toHaveAccessibleDescription(/关闭时一切照旧/);
    expect(r.getByRole('group', { name: '希伯来字母数值' })).toBeInTheDocument();
  });
});
