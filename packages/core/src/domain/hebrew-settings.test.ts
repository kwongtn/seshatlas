// The Hebrew switch and options (SPEC §5.13, §12.8, §12.10, MM.3b): `charts.hebrew`, off until true, and the chart ids.
import { describe, expect, it } from 'vitest';
import {
  BUILTIN_CHART_IDS,
  CHART_PROVIDER_IDS,
  ChartReason,
  enabledChartIds,
} from '../api/views/context.js';
import {
  CHART_SETTING_GROUPS,
  ChartSettings,
  ChartSettingsInput,
  DEFAULT_CHART_SETTINGS,
  explicitChartKeys,
  resolveChartSettings,
} from './settings.js';

describe('enabledChartIds with the Hebrew group', () => {
  it('is the three built-in systems while nothing is switched on, and options alone do not switch it on', () => {
    expect(enabledChartIds({ hebrew: {} })).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds({ hebrew: { enabled: false } })).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds({ hebrew: { enabled: null } })).toEqual([...BUILTIN_CHART_IDS]);
    const optionsOnly: ChartSettingsInput = {
      hebrew: { day_begins: 'sunset', angel_dating: 'quinaries' },
    };
    expect(enabledChartIds(optionsOnly)).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds(resolveChartSettings(undefined))).not.toContain('hebrew');
    expect(enabledChartIds(DEFAULT_CHART_SETTINGS)).not.toContain('hebrew');
  });
  it('adds the Hebrew date alone when only it is on', () => {
    expect(enabledChartIds({ hebrew: { enabled: true } })).toEqual([
      'ziwei',
      'bazi',
      'western-astrology',
      'hebrew',
    ]);
    expect(enabledChartIds(resolveChartSettings({ hebrew: { enabled: true } }))).toEqual([
      ...BUILTIN_CHART_IDS,
      'hebrew',
    ]);
  });
  it('lists both switched systems in CHART_PROVIDER_IDS order: Mesoamerican, then Hebrew', () => {
    const both = enabledChartIds({ mesoamerican: { enabled: true }, hebrew: { enabled: true } });
    expect(both).toEqual([...BUILTIN_CHART_IDS, 'mesoamerican', 'hebrew']);
    expect(CHART_PROVIDER_IDS).toEqual([
      ...both,
      'human-design',
      'vedic',
      'feng-shui',
      'numerology',
      'gematria',
      'kp',
    ]);
    expect(both.indexOf('mesoamerican')).toBeLessThan(both.indexOf('hebrew'));
    // the switch of the other group does not turn it on
    expect(enabledChartIds({ mesoamerican: { enabled: true } })).not.toContain('hebrew');
    expect(enabledChartIds({ hebrew: { enabled: true } })).not.toContain('mesoamerican');
  });
});

describe('the Hebrew settings group', () => {
  it('is off by default and every other key is unset (the school decides)', () => {
    expect(DEFAULT_CHART_SETTINGS.hebrew).toEqual({
      enabled: false,
      day_begins: null,
      angel_dating: null,
      school: null,
    });
    expect(resolveChartSettings(undefined).hebrew).toEqual(DEFAULT_CHART_SETTINGS.hebrew);
    expect(ChartSettings.parse(resolveChartSettings({})).hebrew.enabled).toBe(false);
  });
  it('resolves what the person set over the defaults, key by key; null clears', () => {
    const r = resolveChartSettings({ hebrew: { enabled: true, day_begins: 'sunset' } });
    expect(r.hebrew).toEqual({
      enabled: true,
      day_begins: 'sunset',
      angel_dating: null,
      school: null,
    });
    expect(
      resolveChartSettings({
        hebrew: { enabled: null, day_begins: null, angel_dating: 'quinaries', school: 'quinaries' },
      }).hebrew,
    ).toEqual({ ...DEFAULT_CHART_SETTINGS.hebrew, angel_dating: 'quinaries', school: 'quinaries' });
    // the other groups are unchanged by it
    expect(r.mesoamerican).toEqual(DEFAULT_CHART_SETTINGS.mesoamerican);
    expect(r.western).toEqual(DEFAULT_CHART_SETTINGS.western);
  });
  it('validates on write: strict keys, two choices each, a pack id', () => {
    const ok = (hebrew: unknown) => ChartSettingsInput.safeParse({ hebrew }).success;
    expect(
      ok({ enabled: true, day_begins: 'sunset', angel_dating: 'quinaries', school: 'quinaries' }),
    ).toBe(true);
    expect(ok({ enabled: null, day_begins: null, angel_dating: null, school: null })).toBe(true);
    expect(ok({})).toBe(true);
    expect(ok({ other: 1 })).toBe(false);
    expect(ok({ enabled: 'yes' })).toBe(false);
    for (const day_begins of ['nightfall', 'tzeit', 'noon', '', 'Midnight'])
      expect(ok({ day_begins }), day_begins).toBe(false);
    for (const angel_dating of ['blocks', 'reuchlin', '', 'Quinaries'])
      expect(ok({ angel_dating }), angel_dating).toBe(false);
    for (const id of ['Quinaries', '1x', 'a b', '', 'x'.repeat(41)])
      expect(ok({ school: id }), id).toBe(false);
  });
  it('is listed by explicitChartKeys from the one constant list of groups, in order', () => {
    expect(CHART_SETTING_GROUPS).toContain('hebrew');
    expect(explicitChartKeys({ hebrew: { enabled: null, day_begins: null } })).toEqual([]);
    expect(
      explicitChartKeys({
        hebrew: { enabled: true, angel_dating: 'quinaries', school: 'quinaries' },
        mesoamerican: { correlation: 584285 },
        ziwei: { algorithm: 'zhongzhou' },
      }),
    ).toEqual([
      'ziwei.algorithm',
      'mesoamerican.correlation',
      'hebrew.enabled',
      'hebrew.angel_dating',
      'hebrew.school',
    ]);
  });
});

describe('the new reason', () => {
  it('is `sunset_unavailable`, the lower case of SUNSET_UNAVAILABLE', () => {
    expect(ChartReason.safeParse('sunset_unavailable').success).toBe(true);
    expect('SUNSET_UNAVAILABLE'.toLowerCase()).toBe('sunset_unavailable');
  });
});
