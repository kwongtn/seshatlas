// The per-system chart switch (SPEC §5.13, §12.8, MM.3a): `charts.<group>.enabled`, off until true, and the settings
// group of the Mesoamerican calendars.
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

describe('enabledChartIds', () => {
  it('is the three built-in systems while nothing is switched on', () => {
    expect(enabledChartIds(undefined)).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds({})).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds({ mesoamerican: {} })).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds({ mesoamerican: { enabled: false } })).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds({ mesoamerican: { enabled: null } })).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds(resolveChartSettings(undefined))).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds(DEFAULT_CHART_SETTINGS)).not.toContain('mesoamerican');
  });

  it('adds a system only when its switch is exactly true, in CHART_PROVIDER_IDS order', () => {
    const withOptions: ChartSettingsInput = {
      mesoamerican: { enabled: true, school: 'akbal-set' },
    };
    expect(enabledChartIds({ mesoamerican: { enabled: true } })).toEqual([
      'ziwei',
      'bazi',
      'western-astrology',
      'mesoamerican',
    ]);
    expect(enabledChartIds(withOptions)).toContain('mesoamerican');
    // every system switched on gives every id (MM.3b: the Hebrew date is the fifth; MM.6: Human Design the sixth; MM.5a: Vedic the seventh; MM.7: Feng Shui the eighth; MM.3c: numerology the ninth, gematria the tenth; MM.5c: KP the eleventh)
    expect(
      enabledChartIds(
        resolveChartSettings({
          mesoamerican: { enabled: true },
          hebrew: { enabled: true },
          human_design: { enabled: true },
          vedic: { enabled: true },
          feng_shui: { enabled: true },
          numerology: { enabled: true },
          gematria: { enabled: true },
          kp: { enabled: true },
        }),
      ),
    ).toEqual([...CHART_PROVIDER_IDS]);
    // a switch of another group does not turn it on, and options alone do not either
    const other: ChartSettingsInput = { ziwei: { algorithm: 'zhongzhou' } };
    expect(enabledChartIds(other)).toEqual([...BUILTIN_CHART_IDS]);
    const optionsOnly: ChartSettingsInput = { mesoamerican: { correlation: 584285 } };
    expect(enabledChartIds(optionsOnly)).toEqual([...BUILTIN_CHART_IDS]);
  });

  it('keeps the built-in three first, whatever else is on, and lists every chart id once', () => {
    const on = enabledChartIds({ mesoamerican: { enabled: true } });
    expect(on.slice(0, 3)).toEqual([...BUILTIN_CHART_IDS]);
    expect(new Set(on).size).toBe(on.length);
    expect(on).toEqual(CHART_PROVIDER_IDS.filter((id) => on.includes(id)));
  });
});

describe('the Mesoamerican settings group', () => {
  it('is off by default and every other key is unset (the school decides)', () => {
    expect(DEFAULT_CHART_SETTINGS.mesoamerican).toEqual({
      enabled: false,
      correlation: null,
      aztec_alignment: null,
      school: null,
      show_kiche: false,
    });
    expect(resolveChartSettings(undefined).mesoamerican).toEqual(
      DEFAULT_CHART_SETTINGS.mesoamerican,
    );
    expect(ChartSettings.parse(resolveChartSettings({})).mesoamerican.enabled).toBe(false);
  });

  it('resolves what the person set over the defaults, key by key; null clears', () => {
    const r = resolveChartSettings({
      mesoamerican: { enabled: true, correlation: 584285, show_kiche: true },
    });
    expect(r.mesoamerican).toEqual({
      enabled: true,
      correlation: 584285,
      aztec_alignment: null,
      school: null,
      show_kiche: true,
    });
    expect(
      resolveChartSettings({
        mesoamerican: { enabled: null, correlation: null, school: 'akbal-set' },
      }).mesoamerican,
    ).toEqual({ ...DEFAULT_CHART_SETTINGS.mesoamerican, school: 'akbal-set' });
    // the other groups are unchanged by it
    expect(r.ziwei).toEqual(resolveChartSettings(undefined).ziwei);
    expect(r.bazi).toEqual(DEFAULT_CHART_SETTINGS.bazi);
    expect(r.western).toEqual(DEFAULT_CHART_SETTINGS.western);
  });

  it('validates on write: strict keys, a correlation that is a whole number from 300000 to 1000000, a pack id', () => {
    const ok = (mesoamerican: unknown) => ChartSettingsInput.safeParse({ mesoamerican }).success;
    expect(
      ok({
        enabled: true,
        correlation: 584283,
        aztec_alignment: 'caso-1519',
        school: 'akbal-set',
        show_kiche: false,
      }),
    ).toBe(true);
    expect(
      ok({
        enabled: null,
        correlation: null,
        aztec_alignment: null,
        school: null,
        show_kiche: null,
      }),
    ).toBe(true);
    expect(ok({})).toBe(true);
    expect(ok({ other: 1 })).toBe(false);
    expect(ok({ enabled: 'yes' })).toBe(false);
    for (const correlation of [299_999, 1_000_001, 584_283.5, '584283', 0])
      expect(ok({ correlation }), String(correlation)).toBe(false);
    for (const id of ['Caso', '1x', 'a b', '', 'x'.repeat(41)])
      expect(ok({ school: id }), id).toBe(false);
  });

  it('is listed by explicitChartKeys from one constant list of groups, in order', () => {
    expect(CHART_SETTING_GROUPS).toEqual([
      'ziwei',
      'bazi',
      'western',
      'western_timing',
      'mesoamerican',
      'hebrew',
      'human_design',
      'vedic',
      'feng_shui',
      'numerology',
      'gematria',
      'kp',
    ]);
    expect(explicitChartKeys(undefined)).toEqual([]);
    expect(explicitChartKeys({ mesoamerican: { enabled: null, correlation: null } })).toEqual([]);
    expect(
      explicitChartKeys({
        mesoamerican: { enabled: true, correlation: 584285, school: 'akbal-set' },
        western: { zodiac: 'sidereal' },
        ziwei: { algorithm: 'zhongzhou' },
      }),
    ).toEqual([
      'ziwei.algorithm',
      'western.zodiac',
      'mesoamerican.enabled',
      'mesoamerican.correlation',
      'mesoamerican.school',
    ]);
  });
});
