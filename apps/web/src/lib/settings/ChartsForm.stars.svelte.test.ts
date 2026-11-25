// The fixed-star block in the Charts form (MM.4b, SPEC 12.4 and 12.8): a switch (Fixed stars), off until turned on, whose hint says nothing changes
// while it is off; the star set shows only while the switch is on, fed by the western pack in use (`data.star_sets`); a switch turned off sends
// null, so its key is absent again; and the ephemeris status says whether the fixed-star file is present (and from where) or not installed.
// (`ChartsForm.westernblocks.svelte.test.ts` covers the lots, the patterns and the parallels.)
import {
  type ChartSettingsInput,
  type ChartSettingsView,
  type EphemerisStatus,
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

const STARS = 'Fixed stars';
const STAR_SET = 'Star set';
const OFF_HINT = /While it is off, nothing changes and the chart is as it was\./;

const WEST: MethodSummary = {
  id: 'western-astrology',
  adapter: 'western-astrology',
  name: 'Western astrology',
  version: '1.0.0',
  ref: 'western-astrology@1.0.0',
  input_kind: 'chart',
  source: 'builtin',
  active: true,
  default: true,
  presets: [{ id: 'modern', name: 'Modern', description: null, source: null }],
  default_preset: 'modern',
};
const method = (id: string, adapter: MethodSummary['adapter']): MethodSummary => ({
  ...WEST,
  id,
  adapter,
  name: id,
  ref: `${id}@1.0.0`,
  presets: undefined,
  default_preset: undefined,
});
const BASE_DATA = {
  presets: [
    { id: 'modern', name: 'Modern', description: null, source: null, by: 'aspect', orbs: {} },
  ],
  default_preset: 'modern',
  aspects: [{ id: 'conjunction', name: 'conjunction', angle: 0, kind: 'major' }],
  bodies: [{ id: 'sun', name: 'Sun', group: 'planet', default: true, aspects: true }],
};
const STAR_DATA: MethodDataView = {
  ...WEST,
  data: {
    ...BASE_DATA,
    star_sets: [
      { id: 'royal', name: 'Royal stars (Robson 1923)', source: 'Source of the royal stars.' },
      { id: 'behenian', name: 'Behenian stars (Agrippa 1651)', source: 'Source of the fifteen.' },
    ],
  },
};
const OLD_DATA: MethodDataView = { ...WEST, data: BASE_DATA };
const SWISS: EphemerisStatus = {
  backend: 'swiss',
  swiss_version: '2.10.03',
  mode: 'files',
  houses_available: true,
  asteroids_available: true,
  planet_years: [{ from: 1800, to: 2399 }],
  asteroid_years: [{ from: 1800, to: 2399 }],
  data_files: [],
};
const STAR_FILE = {
  name: 'sefstars.txt',
  size_bytes: 136618,
  years: null,
  status: 'used',
  reason: null,
} as const;

interface World {
  stored?: ChartSettingsInput;
  data?: MethodDataView | 'fails';
  ephemeris?: EphemerisStatus;
  ui_locale?: 'en' | 'zh-CN' | 'zh-TW';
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
    'GET /api/ephemeris': () => w.ephemeris ?? SWISS,
    'GET /api/methods': () => ({
      items: [method('ziwei-default', 'ziwei'), method('bazi-default', 'bazi'), WEST],
    }),
    'GET /api/methods/:ref/data': () => {
      if (w.data === 'fails') throw new Error('data failed');
      return w.data ?? STAR_DATA;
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

describe('the Fixed stars switch', () => {
  it('is off by default, in the Western group, says nothing changes while off, and shows no star set', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const sw = r.getByRole('switch', { name: STARS });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw).toHaveAccessibleDescription(OFF_HINT);
    expect(sw).toHaveAccessibleDescription(
      /needs the fixed-star file, the Swiss Ephemeris and the tropical zodiac/,
    );
    expect(
      within(r.getByRole('group', { name: 'Western chart' })).getByRole('switch', { name: STARS }),
    ).toBe(sw);
    expect(r.queryByRole('combobox', { name: STAR_SET })).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the star set only while it is on, from the pack in use, with the source of the one chosen; Enter and Space work', async () => {
    await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const sw = r.getByRole('switch', { name: STARS });
    sw.focus();
    await user.keyboard('{Enter}');
    expect(sw).toHaveAttribute('aria-checked', 'true');
    const set = r.getByRole('combobox', { name: STAR_SET });
    expect(set).toHaveValue('');
    expect(optionTexts(set)).toEqual([
      'Not set (the pack’s default)',
      'Royal stars (Robson 1923)',
      'Behenian stars (Agrippa 1651)',
    ]);
    await user.selectOptions(set, 'behenian');
    expect(set).toHaveAccessibleDescription(/Source: Source of the fifteen\./);
    expect(await axeViolations()).toEqual([]);
    await user.keyboard('{Escape}');
    sw.focus();
    await user.keyboard(' ');
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(r.queryByRole('combobox', { name: STAR_SET })).toBeNull();
  });

  it('keeps the switch but hides the select when the pack data has no star sets, or does not load', async () => {
    for (const data of [OLD_DATA, 'fails'] as const) {
      await world({ data });
      const { unmount } = render(ChartsSection);
      const user = userEvent.setup({ delay: null });
      const r = await region();
      await user.click(r.getByRole('switch', { name: STARS }));
      expect(r.getByRole('switch', { name: STARS })).toHaveAttribute('aria-checked', 'true');
      expect(r.queryByRole('combobox', { name: STAR_SET })).toBeNull();
      unmount();
      resetMethodCache();
    }
  });

  it('saves as true with the star set, and comes back as it was set', async () => {
    const w = await world();
    render(ToastHost);
    const { unmount } = render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.click(r.getByRole('switch', { name: STARS }));
    await user.selectOptions(r.getByRole('combobox', { name: STAR_SET }), 'behenian');
    await user.click(save());
    await waitFor(() => expect(w.api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(sent(w.api).western).toMatchObject({ fixed_stars: true, star_set: 'behenian' });
    expect(w.stored()?.western).toMatchObject({ fixed_stars: true, star_set: 'behenian' });
    unmount();
    resetMethodCache();
    render(ChartsSection);
    const again = await region();
    expect(again.getByRole('switch', { name: STARS })).toHaveAttribute('aria-checked', 'true');
    expect(again.getByRole('combobox', { name: STAR_SET })).toHaveValue('behenian');
  });

  it('sends null for the switch and the star set when turned off, so the keys are absent again', async () => {
    const w = await world({ stored: { western: { fixed_stars: true, star_set: 'behenian' } } });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    expect(r.getByRole('combobox', { name: STAR_SET })).toHaveValue('behenian');
    await user.click(r.getByRole('switch', { name: STARS }));
    await user.click(save());
    await waitFor(() => expect(w.api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(sent(w.api).western).toMatchObject({ fixed_stars: null, star_set: null });
    const western = w.stored()?.western as Record<string, unknown>;
    expect('fixed_stars' in western).toBe(false);
    expect('star_set' in western).toBe(false);
  });

  it('sends nothing new when untouched, and offers the pack’s default first (it saves null)', async () => {
    const w = await world({ stored: { western: { fixed_stars: true, star_set: 'royal' } } });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const set = r.getByRole('combobox', { name: STAR_SET });
    expect(within(set).getAllByRole('option')[0]).toHaveTextContent('Not set (the pack’s default)');
    await user.selectOptions(set, '');
    await user.click(save());
    await waitFor(() => expect(w.api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(sent(w.api).western).toMatchObject({ fixed_stars: true, star_set: null });
    expect(w.stored()?.western).not.toHaveProperty('star_set');
  });

  it('sends null with no change when never turned on', async () => {
    const w = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    await region();
    await user.click(save());
    await waitFor(() => expect(w.api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(sent(w.api).western).toMatchObject({ fixed_stars: null, star_set: null });
    expect(Object.keys(w.stored()?.western ?? {})).not.toContain('fixed_stars');
  });

  it('keeps a saved star set the pack in use no longer has, named and clearable', async () => {
    await world({ stored: { western: { fixed_stars: true, star_set: 'old-set' } } });
    render(ChartsSection);
    const r = await region();
    const set = r.getByRole('combobox', { name: STAR_SET });
    expect(set).toHaveValue('old-set');
    expect(optionTexts(set)).toContain('old-set (not in the pack in use)');
  });

  it('is written in zh-CN and zh-TW, with the term of the copied Markdown and no 会', async () => {
    await world({ ui_locale: 'zh-CN', stored: { western: { fixed_stars: true } } });
    await setUiLocale('zh-CN');
    render(ChartsSection);
    const r = await region();
    const sw = r.getByRole('switch', { name: '恒星' });
    expect(sw).toHaveAccessibleDescription(/关闭时，一切照旧/);
    expect(sw.getAttribute('aria-describedby')).toBeTruthy();
    expect(r.getByRole('combobox', { name: '恒星组' })).toBeInTheDocument();
    expect(sw.textContent).not.toContain('会');
    expect(
      document.getElementById(sw.getAttribute('aria-describedby') ?? '')?.textContent,
    ).not.toContain('会');
    document.body.innerHTML = '';
    await world({ ui_locale: 'zh-TW', stored: { western: { fixed_stars: true } } });
    await setUiLocale('zh-TW');
    render(ChartsSection);
    const tw = await screen.findByRole('switch', { name: '恆星' });
    expect(tw).toHaveAccessibleDescription(/關閉時，一切照舊/);
  });
});

describe('the fixed-star file in the ephemeris status', () => {
  it('says the file is present and where it comes from: shipped with the server, or from the data folder', async () => {
    await world({ ephemeris: { ...SWISS, star_file: { ...STAR_FILE, source: 'bundled' } } });
    const { unmount } = render(ChartsSection);
    let r = await region();
    expect(
      r.getByText('The fixed-star file (sefstars.txt) is present: it ships with the server.'),
    ).toBeInTheDocument();
    unmount();
    resetMethodCache();
    await world({ ephemeris: { ...SWISS, star_file: { ...STAR_FILE, source: 'data_folder' } } });
    render(ChartsSection);
    r = await region();
    expect(
      r.getByText('The fixed-star file (sefstars.txt) is present: it is from your data folder.'),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('says plainly when there is no file, and where to put one, without a path', async () => {
    await world({ ephemeris: { ...SWISS, star_file: null } });
    render(ChartsSection);
    const r = await region();
    const line = r.getByText(/^The fixed-star file \(sefstars\.txt\) is not installed/);
    expect(line).toHaveTextContent(
      'so the fixed stars cannot be calculated. To add it, put it in the ephemeris/ folder inside this server’s data folder and restart the server.',
    );
    expect(line.textContent).not.toMatch(/\/(Users|home|var|data)\//);
  });

  it('writes no line when the status does not say (the Swiss Ephemeris is not running, or an older server)', async () => {
    await world({ ephemeris: SWISS });
    const { unmount } = render(ChartsSection);
    let r = await region();
    expect(r.queryByText(/sefstars\.txt/)).toBeNull();
    unmount();
    resetMethodCache();
    await world({
      ephemeris: {
        ...SWISS,
        backend: 'astronomy-engine',
        swiss_version: null,
        mode: null,
        reason: 'swisseph_load_failed',
      },
    });
    render(ChartsSection);
    r = await region();
    expect(r.queryByText(/sefstars\.txt/)).toBeNull();
  });

  it('is written in zh-CN', async () => {
    await world({
      ui_locale: 'zh-CN',
      ephemeris: { ...SWISS, star_file: { ...STAR_FILE, source: 'bundled' } },
    });
    await setUiLocale('zh-CN');
    render(ChartsSection);
    const r = await region();
    expect(r.getByText('恒星文件（sefstars.txt）已就绪：随服务器附带。')).toBeInTheDocument();
  });
});
