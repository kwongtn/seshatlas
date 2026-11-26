// The KP switch and options (SPEC §5.13, §12.8, §12.17, MM.5c): `charts.kp`, off until true, and the chart ids. The ayanamsa and the
// house system are fixed and are not keys.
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

describe('enabledChartIds with the KP group', () => {
  it('is the three built-in systems while nothing is switched on, and options alone do not switch it on', () => {
    expect(enabledChartIds({ kp: {} })).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds({ kp: { enabled: false } })).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds({ kp: { enabled: null } })).toEqual([...BUILTIN_CHART_IDS]);
    const optionsOnly: ChartSettingsInput = {
      kp: { node: 'mean', sub_sub: false, school: 'default' },
    };
    expect(enabledChartIds(optionsOnly)).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds(resolveChartSettings(undefined))).not.toContain('kp');
    expect(enabledChartIds(DEFAULT_CHART_SETTINGS)).not.toContain('kp');
  });
  it('adds KP alone when only it is on, and the switch of another group does not', () => {
    expect(enabledChartIds({ kp: { enabled: true } })).toEqual([
      'ziwei',
      'bazi',
      'western-astrology',
      'kp',
    ]);
    expect(enabledChartIds(resolveChartSettings({ kp: { enabled: true } }))).toEqual([
      ...BUILTIN_CHART_IDS,
      'kp',
    ]);
    expect(enabledChartIds({ vedic: { enabled: true } })).not.toContain('kp');
    expect(enabledChartIds({ kp: { enabled: true } })).not.toContain('vedic');
  });
  it('lists it after Vedic and gematria (the last chart id), in CHART_PROVIDER_IDS order', () => {
    expect(CHART_PROVIDER_IDS.at(-1)).toBe('kp');
    expect(CHART_PROVIDER_IDS.indexOf('kp')).toBeGreaterThan(CHART_PROVIDER_IDS.indexOf('vedic'));
    const some = enabledChartIds({ kp: { enabled: true }, vedic: { enabled: true } });
    expect(some).toEqual([...BUILTIN_CHART_IDS, 'vedic', 'kp']);
  });
});

describe('the KP settings group', () => {
  it('is off by default, with the true node, the sub-sub lord on and no school (the pack decides)', () => {
    expect(DEFAULT_CHART_SETTINGS.kp).toEqual({
      enabled: false,
      node: 'true',
      sub_sub: true,
      school: null,
    });
    expect(resolveChartSettings(undefined).kp).toEqual(DEFAULT_CHART_SETTINGS.kp);
    expect(ChartSettings.parse(resolveChartSettings({})).kp.enabled).toBe(false);
  });
  it('resolves what the person set over the defaults, key by key; null clears', () => {
    const r = resolveChartSettings({ kp: { enabled: true, node: 'mean', sub_sub: false } });
    expect(r.kp).toEqual({ enabled: true, node: 'mean', sub_sub: false, school: null });
    expect(
      resolveChartSettings({ kp: { enabled: null, node: null, sub_sub: null, school: 'default' } })
        .kp,
    ).toEqual({ ...DEFAULT_CHART_SETTINGS.kp, school: 'default' });
    // the other groups are unchanged by it
    expect(r.vedic).toEqual(DEFAULT_CHART_SETTINGS.vedic);
    expect(r.human_design).toEqual(DEFAULT_CHART_SETTINGS.human_design);
  });
  it('validates on write: strict keys (no ayanamsa, no house system), a node of two choices, a boolean for the sub-sub lord, a pack id for the school', () => {
    const ok = (kp: unknown) => ChartSettingsInput.safeParse({ kp }).success;
    expect(ok({ enabled: true, node: 'mean', sub_sub: false, school: 'default' })).toBe(true);
    expect(ok({ enabled: null, node: null, sub_sub: null, school: null })).toBe(true);
    expect(ok({})).toBe(true);
    expect(ok({ other: 1 })).toBe(false);
    expect(ok({ ayanamsa: 'krishnamurti' })).toBe(false);
    expect(ok({ house_system: 'placidus' })).toBe(false);
    expect(ok({ enabled: 'yes' })).toBe(false);
    expect(ok({ sub_sub: 'yes' })).toBe(false);
    expect(ok({ sub_sub: 1 })).toBe(false);
    for (const node of ['bogus', 'North', '', 'True', 1])
      expect(ok({ node }), String(node)).toBe(false);
    for (const id of ['Default', '1x', 'a b', '', 'x'.repeat(41)])
      expect(ok({ school: id }), id).toBe(false);
  });
  it('is listed by explicitChartKeys from the one constant list of groups, last, in order', () => {
    expect(CHART_SETTING_GROUPS).toContain('kp');
    expect(CHART_SETTING_GROUPS.at(-1)).toBe('kp');
    expect(explicitChartKeys({ kp: { enabled: null, node: null, sub_sub: null } })).toEqual([]);
    expect(
      explicitChartKeys({
        kp: { enabled: true, node: 'mean', sub_sub: false, school: 'default' },
        vedic: { school: 'yogini' },
        ziwei: { algorithm: 'zhongzhou' },
      }),
    ).toEqual([
      'ziwei.algorithm',
      'vedic.school',
      'kp.enabled',
      'kp.node',
      'kp.sub_sub',
      'kp.school',
    ]);
  });
});
