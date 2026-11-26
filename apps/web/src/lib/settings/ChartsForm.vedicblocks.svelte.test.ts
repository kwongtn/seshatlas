// The three block switches of the Vedic group (MM.5b divisional charts, MM.5d Ashtakavarga and rule held, SPEC 12.13): each is off until
// turned on, its hint says nothing changes while it is off, its selects show only while it is on, fed by the pack in use
// (`data.varga_sets`, `varga_tables`, `ashtakavarga_tables`, `rule_sets`), and a switch turned off sends null for the switch and its choices.
// A block never turned on sends no key of it, so the save of an untouched form is what it was (`ChartsForm.vedic.svelte.test.ts`).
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

const SWITCH = 'Show Vedic';
const VARGAS = 'Divisional charts';
const SET = 'Divisions shown';
const RULES = 'Division rules';
const AV = 'Ashtakavarga';
const AV_TABLE = 'Points table';
const HELD = 'Rule held';
const HELD_SET = 'Rules searched';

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
/** The rows `GET /api/methods/:ref/data` sends for the block choices (the shape this form reads). */
const BLOCKS = {
  varga_sets: [
    { id: 'shodasavarga', name: 'Shodasavarga', source: 'The sixteen divisions.' },
    { id: 'dashavarga', name: 'Dashavarga', source: null },
  ],
  varga_tables: [
    { id: 'bphs', name: 'Brihat Parashara Hora Shastra, chapter 6', source: 'Chapter 6.' },
    { id: 'd60-from-aries', name: 'Shashtiamsa counted from Aries', source: null },
  ],
  ashtakavarga_tables: [
    {
      id: 'pvr-form',
      name: 'Houses that give a point: the printed form',
      source: 'Three printed examples.',
    },
    { id: 'libraries-form', name: 'Houses that give a point: two libraries', source: null },
  ],
  rule_sets: [
    { id: 'with-2', name: 'Mars 2, 4, 7, 8, 12', source: 'The list a library applies.' },
    { id: 'core', name: 'Mars 4, 7, 8, 12', source: null },
  ],
};
const VEDIC_DATA: MethodDataView = { ...VEDIC, data: BLOCKS };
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

const on = async (
  r: Awaited<ReturnType<typeof region>>,
  user: ReturnType<typeof userEvent.setup>,
) => user.click(r.getByRole('switch', { name: SWITCH }));

describe('the Vedic block switches of the Charts form', () => {
  it('are off by default with the hint "nothing changes while it is off", and show no select', async () => {
    await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await on(r, user);
    for (const name of [VARGAS, AV, HELD]) {
      const sw = r.getByRole('switch', { name });
      expect(sw).toHaveAttribute('aria-checked', 'false');
      expect(sw).toHaveAccessibleDescription(/nothing changes/);
    }
    for (const name of [SET, RULES, AV_TABLE, HELD_SET])
      expect(r.queryByRole('combobox', { name }), name).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it('show each select only while its switch is on, fed by the pack in use, with the source of the chosen row', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await on(r, user);
    await user.click(r.getByRole('switch', { name: VARGAS }));
    const set = r.getByRole('combobox', { name: SET });
    expect(optionTexts(set)).toEqual([
      'Not set (the pack’s default)',
      'Shodasavarga',
      'Dashavarga',
    ]);
    expect(optionTexts(r.getByRole('combobox', { name: RULES }))).toEqual([
      'Not set (the pack’s default)',
      'Brihat Parashara Hora Shastra, chapter 6',
      'Shashtiamsa counted from Aries',
    ]);
    await user.selectOptions(set, 'shodasavarga');
    expect(r.getByText(/The sixteen divisions\./)).toBeInTheDocument();
    expect(r.queryByRole('combobox', { name: AV_TABLE })).toBeNull();
    await user.click(r.getByRole('switch', { name: AV }));
    expect(optionTexts(r.getByRole('combobox', { name: AV_TABLE }))).toHaveLength(3);
    await user.click(r.getByRole('switch', { name: HELD }));
    expect(optionTexts(r.getByRole('combobox', { name: HELD_SET }))).toEqual([
      'Not set (the pack’s default)',
      'Mars 2, 4, 7, 8, 12',
      'Mars 4, 7, 8, 12',
    ]);
    expect(api.callsTo('GET /api/methods/:ref/data')).toHaveLength(1);
    expect(await axeViolations()).toEqual([]);
    // Turned off, a switch takes its select with it.
    await user.click(r.getByRole('switch', { name: VARGAS }));
    expect(r.queryByRole('combobox', { name: SET })).toBeNull();
    expect(r.queryByRole('combobox', { name: RULES })).toBeNull();
  });

  it('turn on by the keyboard', async () => {
    await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await on(r, user);
    r.getByRole('switch', { name: AV }).focus();
    await user.keyboard(' ');
    expect(r.getByRole('switch', { name: AV })).toHaveAttribute('aria-checked', 'true');
  });

  it('save the switches and the choices, and send nothing of a block never turned on', async () => {
    const api = await world();
    render(ToastHost);
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await on(r, user);
    await user.click(r.getByRole('switch', { name: VARGAS }));
    await user.selectOptions(r.getByRole('combobox', { name: SET }), 'dashavarga');
    await user.selectOptions(r.getByRole('combobox', { name: RULES }), 'd60-from-aries');
    await user.click(r.getByRole('switch', { name: HELD }));
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).vedic).toMatchObject({
      vargas: true,
      varga_set: 'dashavarga',
      varga_rules: 'd60-from-aries',
      rule_held: true,
      rule_set: null,
    });
    expect(patched(api).vedic).not.toHaveProperty('ashtakavarga');
    expect(patched(api).vedic).not.toHaveProperty('ashtakavarga_table');
  });

  it('send null for the switch and its choices when a stored block is turned off', async () => {
    const api = await world({
      stored: {
        vedic: { enabled: true, ashtakavarga: true, ashtakavarga_table: 'libraries-form' },
      },
    });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.getByRole('switch', { name: AV })).toHaveAttribute('aria-checked', 'true');
    expect(r.getByRole('combobox', { name: AV_TABLE })).toHaveValue('libraries-form');
    await user.click(r.getByRole('switch', { name: AV }));
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).vedic).toMatchObject({ ashtakavarga: null, ashtakavarga_table: null });
  });

  it('keep a stored choice that the pack in use no longer has, named, and hide a select the pack has no rows for', async () => {
    await world({
      stored: { vedic: { enabled: true, vargas: true, varga_set: 'gone' } },
      data: { ...VEDIC, data: { varga_sets: BLOCKS.varga_sets } },
    });
    render(ChartsSection);
    const r = await region();
    expect(optionTexts(r.getByRole('combobox', { name: SET }))).toContain(
      'gone (not in the pack in use)',
    );
    expect(r.queryByRole('combobox', { name: RULES })).toBeNull();
  });

  it('a block turned on, saved and turned off again in the same form session still sends its clearing nulls (the first save is remembered)', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await on(r, user);
    for (const name of [VARGAS, AV, HELD]) await user.click(r.getByRole('switch', { name }));
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    const first = patched(api).vedic as Record<string, unknown>;
    expect(first.vargas).toBe(true);
    expect(first.ashtakavarga).toBe(true);
    expect(first.rule_held).toBe(true);
    for (const name of [VARGAS, AV, HELD]) await user.click(r.getByRole('switch', { name }));
    await user.click(save());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(2));
    const calls = api.callsTo('PATCH /api/settings/charts');
    const second = (calls[1] as { input: { body: ChartSettingsInput } }).input.body.vedic as Record<
      string,
      unknown
    >;
    expect(second.vargas).toBeNull();
    expect(second.ashtakavarga).toBeNull();
    expect(second.rule_held).toBeNull();
    expect(second.varga_set).toBeNull();
    expect(second.ashtakavarga_table).toBeNull();
    expect(second.rule_set).toBeNull();
  });
});
