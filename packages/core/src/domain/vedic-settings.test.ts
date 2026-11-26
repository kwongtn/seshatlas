// The Vedic switch and options (SPEC §5.13, §12.8, §12.13, MM.5a): `charts.vedic`, off until true, and the chart ids.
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

describe('enabledChartIds with the Vedic group', () => {
  it('is the three built-in systems while nothing is switched on, and options alone do not switch it on', () => {
    expect(enabledChartIds({ vedic: {} })).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds({ vedic: { enabled: false } })).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds({ vedic: { enabled: null } })).toEqual([...BUILTIN_CHART_IDS]);
    const optionsOnly: ChartSettingsInput = {
      vedic: { ayanamsa: 'raman', node: 'mean', dasha_levels: 5, school: 'yogini' },
    };
    expect(enabledChartIds(optionsOnly)).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds(resolveChartSettings(undefined))).not.toContain('vedic');
    expect(enabledChartIds(DEFAULT_CHART_SETTINGS)).not.toContain('vedic');
  });
  it('adds Vedic alone when only it is on, and the switch of another group does not', () => {
    expect(enabledChartIds({ vedic: { enabled: true } })).toEqual([
      'ziwei',
      'bazi',
      'western-astrology',
      'vedic',
    ]);
    expect(enabledChartIds(resolveChartSettings({ vedic: { enabled: true } }))).toEqual([
      ...BUILTIN_CHART_IDS,
      'vedic',
    ]);
    expect(enabledChartIds({ hebrew: { enabled: true } })).not.toContain('vedic');
    expect(enabledChartIds({ human_design: { enabled: true } })).not.toContain('vedic');
    expect(enabledChartIds({ vedic: { enabled: true } })).not.toContain('human-design');
  });
  it('lists it after Human Design, in CHART_PROVIDER_IDS order', () => {
    const all = enabledChartIds({
      vedic: { enabled: true },
      human_design: { enabled: true },
      hebrew: { enabled: true },
      mesoamerican: { enabled: true },
    });
    expect(all.indexOf('vedic')).toBeGreaterThan(all.indexOf('human-design'));
    expect(all).toEqual(CHART_PROVIDER_IDS.filter((id) => all.includes(id)));
    expect(CHART_PROVIDER_IDS).toContain('vedic');
  });
});

describe('the Vedic settings group', () => {
  it('is off by default, with the Lahiri zodiac, the true node, whole-sign houses, 3 levels, and the pack and the school deciding the rest', () => {
    expect(DEFAULT_CHART_SETTINGS.vedic).toEqual({
      enabled: false,
      ayanamsa: 'lahiri',
      node: 'true',
      house_system: 'whole-sign',
      dasha_system: null,
      dasha_levels: 3,
      year_length: null,
      day_begins: null,
      school: null,
    });
    expect(resolveChartSettings(undefined).vedic).toEqual(DEFAULT_CHART_SETTINGS.vedic);
    expect(ChartSettings.parse(resolveChartSettings({})).vedic.enabled).toBe(false);
  });
  it('resolves what the person set over the defaults, key by key; null clears', () => {
    const r = resolveChartSettings({
      vedic: { enabled: true, ayanamsa: 'fagan-bradley', house_system: 'equal', dasha_levels: 5 },
    });
    expect(r.vedic).toEqual({
      ...DEFAULT_CHART_SETTINGS.vedic,
      enabled: true,
      ayanamsa: 'fagan-bradley',
      house_system: 'equal',
      dasha_levels: 5,
    });
    expect(
      resolveChartSettings({
        vedic: {
          enabled: null,
          ayanamsa: null,
          dasha_levels: null,
          school: 'yogini',
          year_length: 'julian',
        },
      }).vedic,
    ).toEqual({ ...DEFAULT_CHART_SETTINGS.vedic, school: 'yogini', year_length: 'julian' });
    // the other groups are unchanged by it
    expect(r.hebrew).toEqual(DEFAULT_CHART_SETTINGS.hebrew);
    expect(r.human_design).toEqual(DEFAULT_CHART_SETTINGS.human_design);
    expect(r.western).toEqual(DEFAULT_CHART_SETTINGS.western);
  });
  it('validates on write: strict keys, the six ayanamsas, two nodes, two house systems, 1 to 5 levels, two day starts, pack ids', () => {
    const ok = (vedic: unknown) => ChartSettingsInput.safeParse({ vedic }).success;
    expect(
      ok({
        enabled: true,
        ayanamsa: 'true-citra',
        node: 'mean',
        house_system: 'equal',
        dasha_system: 'yogini',
        dasha_levels: 4,
        year_length: 'savana',
        day_begins: 'midnight',
        school: 'sign-wide',
      }),
    ).toBe(true);
    expect(
      ok({ enabled: null, ayanamsa: null, node: null, school: null, dasha_levels: null }),
    ).toBe(true);
    expect(ok({})).toBe(true);
    expect(ok({ other: 1 })).toBe(false);
    expect(ok({ enabled: 'yes' })).toBe(false);
    for (const ayanamsa of ['bogus', 'Lahiri', '', 1])
      expect(ok({ ayanamsa }), String(ayanamsa)).toBe(false);
    for (const a of ['lahiri', 'fagan-bradley', 'raman', 'krishnamurti', 'j2000', 'true-citra'])
      expect(ok({ ayanamsa: a }), a).toBe(true);
    for (const node of ['bogus', 'True', '', 1]) expect(ok({ node }), String(node)).toBe(false);
    // only whole-sign and equal are offered: every other house system of the Western group is refused
    for (const house_system of [
      'placidus',
      'koch',
      'porphyry',
      'regiomontanus',
      'campanus',
      'topocentric',
      '',
      'bogus',
    ])
      expect(ok({ house_system }), house_system).toBe(false);
    for (const dasha_levels of [0, 6, 2.5, '3', -1, Number.NaN])
      expect(ok({ dasha_levels }), String(dasha_levels)).toBe(false);
    for (const dasha_levels of [1, 2, 3, 4, 5])
      expect(ok({ dasha_levels }), String(dasha_levels)).toBe(true);
    for (const day_begins of ['sunset', 'noon', 'Sunrise', ''])
      expect(ok({ day_begins }), day_begins).toBe(false);
    for (const key of ['dasha_system', 'year_length', 'school'])
      for (const id of ['Narrow', '1x', 'a b', '', 'x'.repeat(41)])
        expect(ok({ [key]: id }), `${key} ${id}`).toBe(false);
  });
  it('is listed by explicitChartKeys from the one constant list of groups, in order', () => {
    expect(CHART_SETTING_GROUPS).toContain('vedic');
    expect(CHART_SETTING_GROUPS.indexOf('vedic')).toBeGreaterThan(
      CHART_SETTING_GROUPS.indexOf('human_design'),
    );
    expect(explicitChartKeys({ vedic: { enabled: null, ayanamsa: null } })).toEqual([]);
    expect(
      explicitChartKeys({
        vedic: { enabled: true, node: 'mean', dasha_levels: 5, day_begins: 'midnight' },
        hebrew: { school: 'quinaries' },
        ziwei: { algorithm: 'zhongzhou' },
      }),
    ).toEqual([
      'ziwei.algorithm',
      'hebrew.school',
      'vedic.enabled',
      'vedic.node',
      'vedic.dasha_levels',
      'vedic.day_begins',
    ]);
  });
});
