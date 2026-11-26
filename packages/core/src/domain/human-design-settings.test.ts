// The Human Design switch and options (SPEC §5.13, §12.8, §12.12, MM.6): `charts.human_design`, off until true, and the chart ids.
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

describe('enabledChartIds with the Human Design group', () => {
  it('is the three built-in systems while nothing is switched on, and options alone do not switch it on', () => {
    expect(enabledChartIds({ human_design: {} })).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds({ human_design: { enabled: false } })).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds({ human_design: { enabled: null } })).toEqual([...BUILTIN_CHART_IDS]);
    const optionsOnly: ChartSettingsInput = {
      human_design: { node: 'mean', school: 'type-narrow' },
    };
    expect(enabledChartIds(optionsOnly)).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds(resolveChartSettings(undefined))).not.toContain('human-design');
    expect(enabledChartIds(DEFAULT_CHART_SETTINGS)).not.toContain('human-design');
  });
  it('adds Human Design alone when only it is on, and the switch of another group does not', () => {
    expect(enabledChartIds({ human_design: { enabled: true } })).toEqual([
      'ziwei',
      'bazi',
      'western-astrology',
      'human-design',
    ]);
    expect(enabledChartIds(resolveChartSettings({ human_design: { enabled: true } }))).toEqual([
      ...BUILTIN_CHART_IDS,
      'human-design',
    ]);
    expect(enabledChartIds({ hebrew: { enabled: true } })).not.toContain('human-design');
    expect(enabledChartIds({ human_design: { enabled: true } })).not.toContain('hebrew');
  });
  it('lists it after Mesoamerican and Hebrew (and before Vedic), in CHART_PROVIDER_IDS order', () => {
    const all = enabledChartIds({
      human_design: { enabled: true },
      hebrew: { enabled: true },
      mesoamerican: { enabled: true },
    });
    expect(all).toEqual(
      CHART_PROVIDER_IDS.filter(
        (id) => !['vedic', 'feng-shui', 'numerology', 'gematria', 'kp'].includes(id),
      ),
    );
    expect(CHART_PROVIDER_IDS.indexOf('human-design')).toBeLessThan(
      CHART_PROVIDER_IDS.indexOf('vedic'),
    );
  });
});

describe('the Human Design settings group', () => {
  it('is off by default, with the true node and no school (the pack decides)', () => {
    expect(DEFAULT_CHART_SETTINGS.human_design).toEqual({
      enabled: false,
      node: 'true',
      school: null,
    });
    expect(resolveChartSettings(undefined).human_design).toEqual(
      DEFAULT_CHART_SETTINGS.human_design,
    );
    expect(ChartSettings.parse(resolveChartSettings({})).human_design.enabled).toBe(false);
  });
  it('resolves what the person set over the defaults, key by key; null clears', () => {
    const r = resolveChartSettings({ human_design: { enabled: true, node: 'mean' } });
    expect(r.human_design).toEqual({ enabled: true, node: 'mean', school: null });
    expect(
      resolveChartSettings({
        human_design: { enabled: null, node: null, school: 'authority-by-channel' },
      }).human_design,
    ).toEqual({ ...DEFAULT_CHART_SETTINGS.human_design, school: 'authority-by-channel' });
    // the other groups are unchanged by it
    expect(r.hebrew).toEqual(DEFAULT_CHART_SETTINGS.hebrew);
    expect(r.western).toEqual(DEFAULT_CHART_SETTINGS.western);
  });
  it('validates on write: strict keys, a node of two choices, a pack id for the school', () => {
    const ok = (human_design: unknown) => ChartSettingsInput.safeParse({ human_design }).success;
    expect(ok({ enabled: true, node: 'mean', school: 'type-narrow' })).toBe(true);
    expect(ok({ enabled: null, node: null, school: null })).toBe(true);
    expect(ok({})).toBe(true);
    expect(ok({ other: 1 })).toBe(false);
    expect(ok({ enabled: 'yes' })).toBe(false);
    for (const node of ['bogus', 'North', '', 'True', 1])
      expect(ok({ node }), String(node)).toBe(false);
    for (const id of ['Narrow', '1x', 'a b', '', 'x'.repeat(41)])
      expect(ok({ school: id }), id).toBe(false);
  });
  it('is listed by explicitChartKeys from the one constant list of groups, in order', () => {
    expect(CHART_SETTING_GROUPS).toContain('human_design');
    expect(explicitChartKeys({ human_design: { enabled: null, node: null } })).toEqual([]);
    expect(
      explicitChartKeys({
        human_design: { enabled: true, node: 'mean', school: 'type-narrow' },
        hebrew: { school: 'quinaries' },
        ziwei: { algorithm: 'zhongzhou' },
      }),
    ).toEqual([
      'ziwei.algorithm',
      'hebrew.school',
      'human_design.enabled',
      'human_design.node',
      'human_design.school',
    ]);
  });
});
