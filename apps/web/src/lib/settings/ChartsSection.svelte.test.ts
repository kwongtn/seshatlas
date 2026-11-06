// Chart settings in Settings (M6 / W6, M6.1 / W7): defaults marked, honest hints, the choices of the chart-data pack in
// use (schools, orb presets, bodies), the ephemeris status, "Not set" so a school can decide, validation of the orbs,
// and the round trip through PATCH /api/settings/charts that leaves the stored settings document in step.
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
const ZIWEI = method({
  id: 'ziwei-default',
  adapter: 'ziwei',
  name: '紫微 default',
  schools: [
    choice('default', 'Common school', 'The usual placement of the stars.'),
    choice('lichun-boundary', 'Start-of-spring school', 'Changes the year at 立春.'),
  ],
  default_school: 'default',
});
const BAZI = method({
  id: 'bazi-default',
  adapter: 'bazi',
  name: '八字 default',
  schools: [choice('default', 'Common school'), choice('precise-yun', 'Precise 起运')],
  default_school: 'default',
});
const PRESETS = [
  {
    ...choice('modern', 'Modern', 'Wide orbs for the big aspects.'),
    by: 'aspect',
    orbs: { conjunction: 8, square: 7, trine: 8, sextile: 5, opposition: 8, quincunx: 3 },
  },
  {
    ...choice('traditional', 'Traditional'),
    by: 'body',
    body_orbs: { default: 5 },
    aspects: ['conjunction'],
  },
];
const WEST = method({
  id: 'western-astrology',
  adapter: 'western-astrology',
  name: 'Western astrology',
  presets: PRESETS.map(({ id, name, description, source }) => ({ id, name, description, source })),
  default_preset: 'modern',
});
const WEST_DATA: MethodDataView = {
  ...WEST,
  data: {
    presets: PRESETS,
    default_preset: 'modern',
    aspects: [
      { id: 'conjunction', name: 'conjunction', angle: 0, kind: 'major' },
      { id: 'sextile', name: 'sextile', angle: 60, kind: 'major' },
      { id: 'square', name: 'square', angle: 90, kind: 'major' },
      { id: 'trine', name: 'trine', angle: 120, kind: 'major' },
      { id: 'opposition', name: 'opposition', angle: 180, kind: 'major' },
      { id: 'quincunx', name: 'quincunx', angle: 150, kind: 'minor' },
    ],
    bodies: [
      { id: 'sun', name: 'Sun', group: 'planet', default: true, aspects: true },
      { id: 'chiron', name: 'Chiron', group: 'asteroid', default: false, aspects: true },
      { id: 'ceres', name: 'Ceres', group: 'asteroid', default: false, aspects: true },
    ],
  },
};
const SWISS: EphemerisStatus = {
  backend: 'swiss',
  swiss_version: '2.10.03',
  mode: 'moshier',
  houses_available: true,
  asteroids_available: false,
  planet_years: [],
  asteroid_years: [],
  data_files: [],
};
const SHIPPED = {
  source: 'bundled',
  years: { from: 1800, to: 2399 },
  status: 'used',
  reason: null,
} as const;

interface World {
  stored?: ChartSettingsInput;
  ui_locale?: 'en' | 'zh-CN' | 'zh-TW';
  methods?: MethodSummary[];
  ephemeris?: EphemerisStatus | Error;
  data?: MethodDataView;
}
async function world(w: World = {}) {
  let stored = w.stored;
  const view = (): ChartSettingsView => ({
    ...resolveChartSettings(stored),
    explicit: explicitChartKeys(stored),
    packs: [],
  });
  const methods = w.methods ?? [ZIWEI, BAZI, WEST];
  const api = installFakeApi({
    'GET /api/settings': () =>
      fx.settings({ ui_locale: w.ui_locale ?? 'en', ...(stored ? { charts: stored } : {}) }),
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
      const orbs = merge(stored?.western?.orbs, body.western?.orbs) as Record<string, number>;
      const language = body.language === undefined ? stored?.language : body.language;
      stored = {
        ...(language ? { language } : {}),
        ziwei: merge(stored?.ziwei, body.ziwei),
        bazi: merge(stored?.bazi, body.bazi),
        western: { ...merge(stored?.western, body.western), orbs },
      } as ChartSettingsInput;
      return view();
    },
    'GET /api/ephemeris': () => {
      if (w.ephemeris instanceof Error) throw w.ephemeris;
      return w.ephemeris ?? SWISS;
    },
    'GET /api/methods': () => ({ items: methods }),
    'GET /api/methods/:ref/data': () => w.data ?? WEST_DATA,
  });
  settings.reset();
  await settings.load(true);
  return api;
}

/** The section once the form is there (the loading state is another element, and has no Save button). */
const region = async (name = 'Charts') => {
  await screen.findByRole('button', { name: /^(Save|保存|儲存)/ });
  return within(screen.getByRole('region', { name }));
};
const patched = (api: Awaited<ReturnType<typeof world>>): ChartSettingsInput =>
  (api.callsTo('PATCH /api/settings/charts')[0]?.input as { body: ChartSettingsInput } | undefined)
    ?.body ?? {};
const saveButton = () => screen.getByRole('button', { name: /Save.*Charts/ });

describe('ChartsSection: what it shows', () => {
  it('marks each default and says in a sentence what every option changes', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const algorithm = r.getByRole('combobox', { name: 'School of star placement' });
    expect(algorithm).toHaveValue('');
    expect(algorithm).toHaveAccessibleDescription(/Zhongzhou.*can differ/);
    expect(
      within(algorithm).getByRole('option', {
        name: 'Not set (the school decides, else the default)',
      }),
    ).toBeInTheDocument();
    expect(
      within(algorithm).getByRole('option', { name: 'Common school (default)' }),
    ).toBeInTheDocument();
    expect(r.getByRole('combobox', { name: 'Leap months (闰月)' })).toHaveAccessibleDescription(
      /Default: on\./,
    );
    expect(
      r.getByRole('combobox', { name: 'Start of the first luck cycle (起运)' }),
    ).toHaveAccessibleDescription(/classic way counts in double hours/);
    const house = r.getByRole('combobox', { name: 'House system' });
    expect(house).toHaveValue('placidus');
    expect(
      within(house)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual([
      'Placidus (default)',
      'Koch',
      'Whole Sign',
      'Equal',
      'Porphyry',
      'Regiomontanus',
      'Campanus',
      'Topocentric',
    ]);
    expect(house).toHaveAccessibleDescription(/most used system in modern western astrology/);
    expect(r.getByRole('combobox', { name: 'Zodiac' })).toHaveValue('tropical');
    expect(r.getByRole('combobox', { name: 'Lunar nodes' })).toHaveValue('true');
    expect(r.getByRole('combobox', { name: 'Black Moon Lilith' })).toHaveValue('none');
    expect(r.getByRole('switch', { name: 'Minor aspects' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(r.getByRole('spinbutton', { name: 'Square orb, degrees' })).toHaveAccessibleDescription(
      'Preset: 7°.',
    );
    expect(r.getByRole('link', { name: 'Open Calendar and sky' })).toHaveAttribute(
      'href',
      '#context',
    );
    expect(await axeViolations()).toEqual([]);
  });

  it('shows the files in use and their years, and where to get and put more (ADR-0057)', async () => {
    const span = { from: 1800, to: 2399 };
    await world({
      ephemeris: {
        ...SWISS,
        mode: 'files',
        asteroids_available: true,
        planet_years: [span],
        asteroid_years: [span],
        data_files: [
          { name: 'seas_18.se1', size_bytes: 223004, ...SHIPPED },
          {
            name: 'sepl_24.se1',
            size_bytes: 10,
            ...SHIPPED,
            source: 'data_folder',
            years: { from: 2400, to: 2999 },
          },
          {
            name: 'notes.txt',
            size_bytes: 3,
            source: 'data_folder',
            years: null,
            status: 'ignored',
            reason: null,
          },
          { name: 'semo_18.se1', size_bytes: 5, ...SHIPPED, source: 'data_folder' },
          {
            name: 'semo_18.se1',
            size_bytes: 1,
            ...SHIPPED,
            status: 'ignored',
            reason: 'overridden',
          },
        ],
      },
    });
    render(ChartsSection);
    const r = await region();
    expect(
      r.getByText(/Swiss Ephemeris 2\.10\.03, data files in use, houses available\./),
    ).toBeInTheDocument();
    expect(r.getByText(/Chiron and the asteroids are available/)).toBeInTheDocument();
    expect(
      r.getByText(
        /Planets and the Moon are calculated from the data files for the years 1800 to 2399\. Chiron and the asteroids: 1800 to 2399\./,
      ),
    ).toBeInTheDocument();
    expect(r.getByText(/For a date outside those years/)).toBeInTheDocument();
    expect(r.getByText(/nothing needs to be downloaded/)).toBeInTheDocument();
    expect(
      r.getByText(/put them in the ephemeris\/ folder inside this server’s data folder/),
    ).toBeInTheDocument();
    const line = (name: string) => r.getByText(name, { selector: 'code' }).closest('li');
    expect(line('seas_18.se1')).toHaveTextContent(
      'seas_18.se1: in use (ships with the server, years 1800 to 2399)',
    );
    expect(line('sepl_24.se1')).toHaveTextContent(
      'in use (from your data folder, years 2400 to 2999)',
    );
    expect(line('notes.txt')).toHaveTextContent('notes.txt: ignored (from your data folder)');
    // The same name twice (yours and the shipped one): both are listed, and the shipped one says it was replaced.
    expect(r.getAllByText('semo_18.se1', { selector: 'code' })).toHaveLength(2);
    expect(r.getByText(/ignored \(replaced by your file of the same name\)/)).toBeInTheDocument();
    // The link to the official source opens safely in a new tab and leaks nothing.
    const more = r.getByRole('link', {
      name: 'Get more years and asteroid files from the Swiss Ephemeris site',
    });
    expect(more).toHaveAttribute('href', 'https://www.astro.com/ftp/swisseph/ephe/');
    expect(more).toHaveAttribute('target', '_blank');
    expect(more).toHaveAttribute('rel', 'noopener noreferrer');
    expect(more).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(await axeViolations()).toEqual([]);
  });

  it('says there are no years when no data file is loaded, and offers the link all the same', async () => {
    await world({ ephemeris: SWISS });
    render(ChartsSection);
    const r = await region();
    expect(
      r.getByText(/for the years no years\. Chiron and the asteroids: no years\./),
    ).toBeInTheDocument();
    expect(r.getByText('No data files are loaded.')).toBeInTheDocument();
    expect(r.getByRole('link', { name: /Get more years and asteroid files/ })).toBeInTheDocument();
  });

  it('says plainly when the Swiss Ephemeris is not running, and what to do', async () => {
    await world({
      ephemeris: {
        backend: 'astronomy-engine',
        swiss_version: null,
        mode: null,
        houses_available: false,
        asteroids_available: false,
        planet_years: [],
        asteroid_years: [],
        reason: 'swisseph_load_failed',
        data_files: [],
      },
    });
    render(ChartsSection);
    const r = await region();
    expect(
      r.getByText(/Built-in astronomy library, planets only, houses not available\./),
    ).toBeInTheDocument();
    expect(
      r.getByText(/because its native module did not load on this server/),
    ).toBeInTheDocument();
    expect(r.getByText(/What to do: run the official Docker image/)).toBeInTheDocument();
    expect(r.getByText(/No data files are loaded/)).toBeInTheDocument();
    // Without the Swiss Ephemeris the files would not be read: no link to more of them.
    expect(r.queryByRole('link', { name: /Get more years/ })).toBeNull();
    // Sidereal cannot be chosen, and the reason is on the page.
    expect(
      within(r.getByRole('combobox', { name: 'Zodiac' })).getByRole('option', { name: /Sidereal/ }),
    ).toBeDisabled();
    expect(
      r.getByText(/Seshatlas never draws a tropical chart under a sidereal label/),
    ).toBeInTheDocument();
    // Extra bodies cannot be ticked, and say why.
    expect(
      r.getByRole('checkbox', {
        name: 'Chiron (needs the Swiss Ephemeris, which is not running)',
      }),
    ).toBeDisabled();
    expect(await axeViolations()).toEqual([]);
  });

  it('names a rejected data file and the fix', async () => {
    await world({
      ephemeris: {
        ...SWISS,
        reason: 'ephemeris_files_rejected',
        data_files: [
          {
            name: 'sepl_18.se1',
            size_bytes: 0,
            source: 'data_folder',
            years: { from: 1800, to: 2399 },
            status: 'rejected',
            reason: 'empty',
          },
        ],
      },
    });
    render(ChartsSection);
    const r = await region();
    expect(r.getByText('sepl_18.se1', { selector: 'code' }).closest('li')).toHaveTextContent(
      'rejected (empty)',
    );
    expect(r.getByText(/remove or replace the files marked rejected/)).toBeInTheDocument();
    // Swiss still runs in its built-in mode: no "not in use" alarm, and the note says what still works.
    expect(r.queryByText(/The Swiss Ephemeris is not in use/)).toBeNull();
    expect(r.getByText(/1 data file in the ephemeris\/ folder was rejected/)).toBeInTheDocument();
    expect(
      r.getByText(/houses, lunar nodes, Lilith and the sidereal zodiac still work/),
    ).toBeInTheDocument();
  });

  it('says nothing is wrong when Swiss runs, with or without data files', async () => {
    await world({ ephemeris: SWISS });
    render(ChartsSection);
    const r = await region();
    expect(r.queryByText(/not in use|was rejected|were rejected/)).toBeNull();
  });

  it('still shows the choices when the ephemeris status cannot be loaded', async () => {
    await world({ ephemeris: new Error('down') });
    render(ChartsSection);
    const r = await region();
    expect(await r.findByText('The ephemeris status could not be loaded.')).toBeInTheDocument();
    expect(r.getByRole('combobox', { name: 'House system' })).toBeEnabled();
  });

  it('lists the schools of the active pack with their description, and the pack in use', async () => {
    await world();
    render(ChartsSection);
    const r = await region();
    const schools = r.getAllByRole('combobox', { name: 'School' });
    expect(schools).toHaveLength(2); // 紫微 and 八字
    const z = schools[0] as HTMLElement;
    expect(
      within(z)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Pack default: Common school', 'Common school', 'Start-of-spring school']);
    expect(z).toHaveAccessibleDescription('The usual placement of the stars.');
    expect(
      r.getAllByText(/Chart-data pack in use: 紫微 default \(ziwei-default@1\.0\.0\)/),
    ).toHaveLength(1);
    expect(r.getAllByRole('link', { name: 'Choose another pack' })[0]).toHaveAttribute(
      'href',
      '/settings/packs#methods',
    );
  });

  it('keeps a school the pack in use no longer has, named, so it can be cleared', async () => {
    await world({ stored: { ziwei: { school: 'gone-school' } } });
    render(ChartsSection);
    const r = await region();
    const z = r.getAllByRole('combobox', { name: 'School' })[0] as HTMLElement;
    expect(z).toHaveValue('gone-school');
    expect(
      within(z).getByRole('option', { name: 'gone-school (not in the pack in use)' }),
    ).toBeInTheDocument();
  });

  it('says so when the pack in use offers no schools', async () => {
    await world({ methods: [{ ...ZIWEI, schools: [], default_school: null }, BAZI, WEST] });
    render(ChartsSection);
    const r = await region();
    expect(r.getAllByText(/offers no schools/)).toHaveLength(1);
  });
});

describe('ChartsSection: saving', () => {
  it('sends only what was chosen: an untouched option stays "not set" so the school can decide', async () => {
    const api = await world();
    render(ToastHost);
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.selectOptions(
      r.getAllByRole('combobox', { name: 'School' })[0] as HTMLElement,
      'lichun-boundary',
    );
    await user.click(saveButton());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    const body = patched(api);
    expect(body.ziwei).toMatchObject({
      school: 'lichun-boundary',
      year_divide: null,
      algorithm: null,
      fix_leap: null,
      true_solar_time: null,
    });
    // the language of the charts sits beside the groups (ADR-0058), not in the ziwei one
    expect(body.language).toBe('auto');
    expect(body.ziwei).not.toHaveProperty('language');
    expect(body.bazi).toMatchObject({
      school: null,
      yun_method: null,
      jie_boundary: null,
      bazi_true_solar_time: null,
    });
    expect(body.western).toMatchObject({
      house_system: 'placidus',
      zodiac: 'tropical',
      node: 'true',
      lilith: 'none',
      extra_bodies: [],
      orb_preset: null,
      minor_aspects: false,
    });
    await waitFor(() => expect(settings.current?.charts?.ziwei?.school).toBe('lichun-boundary'));
    expect(await screen.findByText(/Chart settings saved/)).toBeInTheDocument();
  });

  it('an option the person set wins, and survives a round trip', async () => {
    const api = await world({ stored: { ziwei: { year_divide: 'exact' } } });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const year = r.getByRole('combobox', { name: 'Where the birth year turns' });
    expect(year).toHaveValue('exact');
    await user.selectOptions(r.getByRole('combobox', { name: 'Leap months (闰月)' }), 'off');
    await user.click(saveButton());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).ziwei).toMatchObject({ year_divide: 'exact', fix_leap: false });
  });

  it('can put an option back to "not set"', async () => {
    const api = await world({ stored: { bazi: { jie_boundary: 'day' } } });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.selectOptions(
      r.getByRole('combobox', { name: 'Where a month starts (节 boundary)' }),
      '',
    );
    await user.click(saveButton());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).bazi).toMatchObject({ jie_boundary: null });
  });

  it('chooses western options by keyboard-operable controls and sends them', async () => {
    const api = await world({ ephemeris: { ...SWISS, mode: 'files', asteroids_available: true } });
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    await user.selectOptions(r.getByRole('combobox', { name: 'House system' }), 'whole-sign');
    expect(r.getByRole('combobox', { name: 'House system' })).toHaveAccessibleDescription(
      /oldest system/,
    );
    expect(r.queryByRole('combobox', { name: /Ayanamsa/ })).toBeNull();
    await user.selectOptions(r.getByRole('combobox', { name: 'Zodiac' }), 'sidereal');
    await user.selectOptions(
      r.getByRole('combobox', { name: 'Ayanamsa (sidereal zodiac only)' }),
      'fagan-bradley',
    );
    await user.selectOptions(r.getByRole('combobox', { name: 'Lunar nodes' }), 'mean');
    await user.selectOptions(r.getByRole('combobox', { name: 'Black Moon Lilith' }), 'true');
    const chiron = r.getByRole('checkbox', { name: 'Chiron' });
    expect(chiron).toBeEnabled();
    chiron.focus();
    await user.keyboard(' ');
    expect(chiron).toBeChecked();
    await user.selectOptions(r.getByRole('combobox', { name: 'Orb preset' }), 'modern');
    const minor = r.getByRole('switch', { name: 'Minor aspects' });
    minor.focus();
    await user.keyboard('{Enter}');
    expect(minor).toHaveAttribute('aria-checked', 'true');
    const quincunx = r.getByRole('spinbutton', { name: 'Quincunx orb, degrees' });
    await user.type(quincunx, '2.5');
    await user.click(saveButton());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).western).toMatchObject({
      house_system: 'whole-sign',
      zodiac: 'sidereal',
      ayanamsa: 'fagan-bradley',
      node: 'mean',
      lilith: 'true',
      extra_bodies: ['chiron'],
      orb_preset: 'modern',
      minor_aspects: true,
      orbs: { quincunx: 2.5, conjunction: null, trine: null },
    });
  });

  it('explains that a per-body preset ignores single orbs', async () => {
    await world({ stored: { western: { orb_preset: 'traditional' } } });
    render(ChartsSection);
    const r = await region();
    expect(
      r.getByText(/sets orbs per body, so the single-aspect orbs below do not apply/),
    ).toBeInTheDocument();
    expect(r.getByRole('spinbutton', { name: 'Trine orb, degrees' })).toBeDisabled();
  });

  it('refuses an orb outside 0 to 30 at the field and sends nothing', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const orb = r.getByRole('spinbutton', { name: 'Conjunction orb, degrees' });
    await user.type(orb, '31');
    await user.click(saveButton());
    expect(await screen.findByText('Enter a number from 0 to 30.')).toBeInTheDocument();
    expect(orb).toHaveAttribute('aria-invalid', 'true');
    expect(orb).toHaveFocus();
    expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(0);
  });
});

describe('ChartsSection: the language of the charts', () => {
  it('is one choice for every chart, marks the default and saves beside the groups', async () => {
    const api = await world();
    render(ChartsSection);
    const user = userEvent.setup({ delay: null });
    const r = await region();
    const language = r.getByRole('combobox', { name: 'Language of the charts' });
    expect(language).toHaveValue('auto');
    expect(language).toHaveAccessibleDescription(/does not change the interface/);
    expect(
      within(language)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Same as interface (default)', 'English', '简体中文', '繁體中文']);
    await user.selectOptions(language, 'zh-CN');
    await user.click(saveButton());
    await waitFor(() => expect(api.callsTo('PATCH /api/settings/charts')).toHaveLength(1));
    expect(patched(api).language).toBe('zh-CN');
    await waitFor(() => expect(settings.current?.charts?.language).toBe('zh-CN'));
  });

  it('shows a language set before it existed (ziwei.language) as the choice', async () => {
    await world({ stored: { ziwei: { language: 'zh-TW' } } });
    render(ChartsSection);
    const r = await region();
    expect(r.getByRole('combobox', { name: 'Language of the charts' })).toHaveValue('zh-TW');
  });
});

describe('ChartsSection: languages', () => {
  it.each([
    ['zh-CN', '排盘', '宫位制', '普拉西德制（Placidus）（默认）'],
    ['zh-TW', '排盤', '宮位制', '普拉西德制（Placidus）（預設）'],
  ] as const)(
    '%s: labels, hints and options in Chinese, no axe violations',
    async (locale, section, house, placidus) => {
      await world({ ui_locale: locale, stored: { ziwei: { year_divide: 'exact' } } });
      await setUiLocale(locale);
      render(ChartsSection);
      const r = await region(section);
      const select = r.getByRole('combobox', { name: house });
      expect(select).toHaveValue('placidus');
      expect(within(select).getByRole('option', { name: placidus })).toBeInTheDocument();
      expect(select).toHaveAccessibleDescription(/(时间|時間)/);
      expect(await axeViolations()).toEqual([]);
    },
  );
});
