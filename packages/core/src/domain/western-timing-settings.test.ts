// The Western timing switch and options (SPEC §5.13, §12.8, §12.11, MM.4a): `charts.western_timing`, off until true. It is a view, not a
// chart: it has no chart id, so `enabledChartIds` never sees it and `timingEnabled` is the one reader of the switch.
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
  timingEnabled,
} from './settings.js';

describe('the switch has no chart id', () => {
  it('is off for unset, null, false and options alone, and on only for true', () => {
    expect(timingEnabled(undefined)).toBe(false);
    expect(timingEnabled({})).toBe(false);
    expect(timingEnabled({ western_timing: {} })).toBe(false);
    expect(timingEnabled({ western_timing: { enabled: null } })).toBe(false);
    expect(timingEnabled({ western_timing: { enabled: false } })).toBe(false);
    const optionsOnly: ChartSettingsInput = { western_timing: { solar_arc: 'naibod' } };
    expect(timingEnabled(optionsOnly)).toBe(false);
    expect(timingEnabled({ western_timing: { enabled: true } })).toBe(true);
    expect(timingEnabled(resolveChartSettings(undefined))).toBe(false);
    expect(timingEnabled(resolveChartSettings({ western_timing: { enabled: true } }))).toBe(true);
    expect(timingEnabled(DEFAULT_CHART_SETTINGS)).toBe(false);
  });

  it('does not change the chart ids: on or off, `enabledChartIds` lists what it listed, and the provider list is the five charts', () => {
    expect(enabledChartIds({ western_timing: { enabled: true } } as never)).toEqual([
      ...BUILTIN_CHART_IDS,
    ]);
    expect(enabledChartIds(resolveChartSettings({ western_timing: { enabled: true } }))).toEqual([
      ...BUILTIN_CHART_IDS,
    ]);
    expect(
      enabledChartIds(
        resolveChartSettings({
          western_timing: { enabled: true },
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
    expect(CHART_PROVIDER_IDS as readonly string[]).not.toContain('western-timing');
  });
});

describe('the Western timing settings group', () => {
  it('is off by default and every option is unset (the pack default rows decide)', () => {
    expect(DEFAULT_CHART_SETTINGS.western_timing).toEqual({
      enabled: false,
      solar_arc: null,
      progression_year_length: null,
      profection_rulers: null,
    });
    expect(resolveChartSettings(undefined).western_timing).toEqual(
      DEFAULT_CHART_SETTINGS.western_timing,
    );
    expect(ChartSettings.parse(resolveChartSettings({})).western_timing.enabled).toBe(false);
  });

  it('resolves what the person set over the defaults, key by key; null clears; the other groups are unchanged', () => {
    const r = resolveChartSettings({
      western_timing: { enabled: true, solar_arc: 'naibod', profection_rulers: 'modern' },
    });
    expect(r.western_timing).toEqual({
      enabled: true,
      solar_arc: 'naibod',
      progression_year_length: null,
      profection_rulers: 'modern',
    });
    expect(
      resolveChartSettings({
        western_timing: { enabled: null, solar_arc: null, progression_year_length: 'julian' },
      }).western_timing,
    ).toEqual({ ...DEFAULT_CHART_SETTINGS.western_timing, progression_year_length: 'julian' });
    expect(r.western).toEqual(DEFAULT_CHART_SETTINGS.western);
    expect(r.hebrew).toEqual(DEFAULT_CHART_SETTINGS.hebrew);
    expect(r.mesoamerican).toEqual(DEFAULT_CHART_SETTINGS.mesoamerican);
  });

  it('validates on write: strict keys, `true` or `naibod`, a pack row id', () => {
    const ok = (western_timing: unknown) =>
      ChartSettingsInput.safeParse({ western_timing }).success;
    expect(
      ok({
        enabled: true,
        solar_arc: 'naibod',
        progression_year_length: 'julian',
        profection_rulers: 'modern',
      }),
    ).toBe(true);
    expect(
      ok({
        enabled: null,
        solar_arc: null,
        progression_year_length: null,
        profection_rulers: null,
      }),
    ).toBe(true);
    expect(ok({})).toBe(true);
    expect(ok({ other: 1 })).toBe(false);
    expect(ok({ enabled: 'yes' })).toBe(false);
    for (const solar_arc of ['sidereal', 'True', '', 1, true])
      expect(ok({ solar_arc }), String(solar_arc)).toBe(false);
    for (const id of ['Julian', '1x', 'a b', '', 'x'.repeat(41), 5])
      for (const key of ['progression_year_length', 'profection_rulers'])
        expect(ok({ [key]: id }), `${key} ${String(id)}`).toBe(false);
  });

  it('is listed by explicitChartKeys from the one constant list of groups, after `western`', () => {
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
    expect(explicitChartKeys({ western_timing: { enabled: null, solar_arc: null } })).toEqual([]);
    expect(
      explicitChartKeys({
        hebrew: { enabled: true },
        western_timing: { enabled: true, profection_rulers: 'modern' },
        western: { zodiac: 'sidereal' },
      }),
    ).toEqual([
      'western.zodiac',
      'western_timing.enabled',
      'western_timing.profection_rulers',
      'hebrew.enabled',
    ]);
  });
});

describe('the new reasons', () => {
  it('are `target_required` and `return_not_found`, the lower case of the two new codes', () => {
    for (const code of ['TARGET_REQUIRED', 'RETURN_NOT_FOUND'])
      expect(ChartReason.safeParse(code.toLowerCase()).success).toBe(true);
  });
});
