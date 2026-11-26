// The Feng Shui switch and options (SPEC §5.13, §12.8, §12.14, MM.7): `charts.feng_shui`, off until true, a year boundary, a school and
// the annual target that the person types: a year or a real date, null clears it, and it has no default.
import { describe, expect, it } from 'vitest';
import { BUILTIN_CHART_IDS, CHART_PROVIDER_IDS, enabledChartIds } from '../api/views/context.js';
import {
  CHART_SETTING_GROUPS,
  ChartSettings,
  ChartSettingsInput,
  DEFAULT_CHART_SETTINGS,
  explicitChartKeys,
  resolveChartSettings,
} from './settings.js';

const ok = (feng_shui: unknown) => ChartSettingsInput.safeParse({ feng_shui }).success;

describe('enabledChartIds with the Feng Shui group', () => {
  it('is the three built-in systems while nothing is switched on, and options alone do not switch it on', () => {
    expect(enabledChartIds({ feng_shui: {} })).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds({ feng_shui: { enabled: false } })).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds({ feng_shui: { enabled: null } })).toEqual([...BUILTIN_CHART_IDS]);
    const optionsOnly: ChartSettingsInput = {
      feng_shui: { year_boundary: 'lunar_new_year', target: '2026', school: 'lunar-new-year' },
    };
    expect(enabledChartIds(optionsOnly)).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds(resolveChartSettings(undefined))).not.toContain('feng-shui');
    expect(enabledChartIds(DEFAULT_CHART_SETTINGS)).not.toContain('feng-shui');
  });
  it('adds Feng Shui alone when only it is on, and the switch of another group does not', () => {
    expect(enabledChartIds({ feng_shui: { enabled: true } })).toEqual([
      ...BUILTIN_CHART_IDS,
      'feng-shui',
    ]);
    expect(enabledChartIds(resolveChartSettings({ feng_shui: { enabled: true } }))).toEqual([
      ...BUILTIN_CHART_IDS,
      'feng-shui',
    ]);
    for (const other of ['mesoamerican', 'hebrew', 'human_design', 'vedic'] as const)
      expect(enabledChartIds({ [other]: { enabled: true } })).not.toContain('feng-shui');
    expect(enabledChartIds({ feng_shui: { enabled: true } })).not.toContain('vedic');
  });
  it('lists it after Vedic, in CHART_PROVIDER_IDS order (numerology and gematria follow it, MM.3c)', () => {
    const all = enabledChartIds({
      feng_shui: { enabled: true },
      vedic: { enabled: true },
      human_design: { enabled: true },
      hebrew: { enabled: true },
      mesoamerican: { enabled: true },
    });
    expect(all).toEqual(
      CHART_PROVIDER_IDS.filter((id) => id !== 'numerology' && id !== 'gematria' && id !== 'kp'),
    );
    expect(CHART_PROVIDER_IDS.slice(-4)).toEqual(['feng-shui', 'numerology', 'gematria', 'kp']);
    expect(all.indexOf('feng-shui')).toBeGreaterThan(all.indexOf('vedic'));
  });
});

describe('the Feng Shui settings group', () => {
  it('is off by default, with no year boundary, no target and no school: the pack and the school decide, and the person types the target', () => {
    expect(DEFAULT_CHART_SETTINGS.feng_shui).toEqual({
      enabled: false,
      year_boundary: null,
      target: null,
      school: null,
    });
    expect(resolveChartSettings(undefined).feng_shui).toEqual(DEFAULT_CHART_SETTINGS.feng_shui);
    expect(ChartSettings.parse(resolveChartSettings({})).feng_shui.target).toBeNull();
  });
  it('resolves what the person set over the defaults, key by key; null clears and `target` never gets a default', () => {
    const r = resolveChartSettings({ feng_shui: { enabled: true, target: '2026-03-05' } });
    expect(r.feng_shui).toEqual({
      ...DEFAULT_CHART_SETTINGS.feng_shui,
      enabled: true,
      target: '2026-03-05',
    });
    expect(
      resolveChartSettings({
        feng_shui: { enabled: true, target: null, year_boundary: null, school: null },
      }).feng_shui,
    ).toEqual({ ...DEFAULT_CHART_SETTINGS.feng_shui, enabled: true });
    // a typed year is kept as typed, and the resolved group parses against the resolved schema
    expect(
      ChartSettings.parse(resolveChartSettings({ feng_shui: { target: '2026' } })).feng_shui.target,
    ).toBe('2026');
  });
  it('takes year_boundary as lichun or lunar_new_year only', () => {
    expect(ok({ year_boundary: 'lichun' })).toBe(true);
    expect(ok({ year_boundary: 'lunar_new_year' })).toBe(true);
    expect(ok({ year_boundary: null })).toBe(true);
    for (const v of ['lunar-new-year', 'fixed', 'LICHUN', '', 1, true])
      expect(ok({ year_boundary: v }), String(v)).toBe(false);
  });
  it('takes the target as a year or a real date and refuses anything else', () => {
    for (const v of ['2026', '1582', '2400', '2026-03-05', '2024-02-29', '0001', null])
      expect(ok({ target: v }), String(v)).toBe(true);
    for (const v of [
      '26',
      '20260',
      '2026-3-5',
      '2026-03-5',
      '2026-02-30',
      '2023-02-29',
      '2026-13-01',
      '2026-00-10',
      '2026-01-32',
      'abc',
      '',
      ' 2026',
      '2026 ',
      '2026-03-05T12:00',
      '２０２６',
      2026,
      true,
    ])
      expect(ok({ target: v }), String(v)).toBe(false);
  });
  it('takes a school id of the pack, checks no more here (the pack is checked at save by the server), and refuses a key it does not know', () => {
    for (const id of ['default', 'lunar-new-year', 'x_y'])
      expect(ok({ school: id }), id).toBe(true);
    for (const id of ['', 'A', '1a', 'a b', 'x'.repeat(41)])
      expect(ok({ school: id }), id).toBe(false);
    expect(ok({ enabled: true, extra: 1 })).toBe(false);
    expect(ok({ gender_other_as: 'male' })).toBe(false); // that setting is the ziwei group's, read by this provider too
  });
  it('is listed by explicitChartKeys from the one constant list of groups, after Vedic, and only for a key the person set', () => {
    expect(CHART_SETTING_GROUPS.slice(-4)).toEqual(['feng_shui', 'numerology', 'gematria', 'kp']);
    expect(
      explicitChartKeys({
        feng_shui: { enabled: null, year_boundary: null, target: null, school: null },
      }),
    ).toEqual([]);
    expect(
      explicitChartKeys({ feng_shui: { enabled: true, target: '2026', year_boundary: 'lichun' } }),
    ).toEqual(['feng_shui.enabled', 'feng_shui.target', 'feng_shui.year_boundary']);
  });
});
