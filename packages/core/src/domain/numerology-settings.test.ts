// The numerology and gematria switches and options (SPEC §5.13, §12.8, §12.15, §12.16, MM.3c): `charts.numerology` and `charts.gematria`, off
// until true, a school, and for numerology the set of master numbers, the Y rule and the life path method. There is no date among them: the
// personal year, month and day are computed on the page from a date typed there and never saved.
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

const num = (numerology: unknown) => ChartSettingsInput.safeParse({ numerology }).success;
const gem = (gematria: unknown) => ChartSettingsInput.safeParse({ gematria }).success;

describe('enabledChartIds with the numerology and gematria groups', () => {
  it('is the three built-in systems while nothing is switched on, and options alone do not switch either on', () => {
    for (const g of ['numerology', 'gematria'] as const) {
      expect(enabledChartIds({ [g]: {} })).toEqual([...BUILTIN_CHART_IDS]);
      expect(enabledChartIds({ [g]: { enabled: false } })).toEqual([...BUILTIN_CHART_IDS]);
      expect(enabledChartIds({ [g]: { enabled: null } })).toEqual([...BUILTIN_CHART_IDS]);
    }
    const optionsOnly: ChartSettingsInput = {
      numerology: { school: 'chaldean', master_numbers: 'two', y_rule: 'vowel' },
      gematria: { school: 'default' },
    };
    expect(enabledChartIds(optionsOnly)).toEqual([...BUILTIN_CHART_IDS]);
    expect(enabledChartIds(resolveChartSettings(undefined))).not.toContain('numerology');
    expect(enabledChartIds(DEFAULT_CHART_SETTINGS)).not.toContain('gematria');
  });
  it('adds each alone when only it is on, and the switch of another group does not', () => {
    expect(enabledChartIds({ numerology: { enabled: true } })).toEqual([
      ...BUILTIN_CHART_IDS,
      'numerology',
    ]);
    expect(enabledChartIds(resolveChartSettings({ gematria: { enabled: true } }))).toEqual([
      ...BUILTIN_CHART_IDS,
      'gematria',
    ]);
    for (const other of ['mesoamerican', 'hebrew', 'human_design', 'vedic', 'feng_shui'] as const) {
      const on = enabledChartIds({ [other]: { enabled: true } });
      expect(on).not.toContain('numerology');
      expect(on).not.toContain('gematria');
    }
    expect(enabledChartIds({ numerology: { enabled: true } })).not.toContain('gematria');
    expect(enabledChartIds({ gematria: { enabled: true } })).not.toContain('numerology');
  });
  it('lists them after Feng Shui, numerology then gematria (KP follows them, MM.5c), in CHART_PROVIDER_IDS order', () => {
    const all = enabledChartIds({
      kp: { enabled: true },
      gematria: { enabled: true },
      numerology: { enabled: true },
      feng_shui: { enabled: true },
      vedic: { enabled: true },
      human_design: { enabled: true },
      hebrew: { enabled: true },
      mesoamerican: { enabled: true },
    });
    expect(all).toEqual([...CHART_PROVIDER_IDS]);
    expect(CHART_PROVIDER_IDS.slice(-3)).toEqual(['numerology', 'gematria', 'kp']);
  });
});

describe('the numerology settings group', () => {
  it('defaults to off with every option the school decides, and resolves what the person set', () => {
    expect(DEFAULT_CHART_SETTINGS.numerology).toEqual({
      enabled: false,
      school: null,
      master_numbers: null,
      y_rule: null,
      life_path_method: null,
    });
    expect(resolveChartSettings(undefined).numerology).toEqual(DEFAULT_CHART_SETTINGS.numerology);
    expect(
      resolveChartSettings({
        numerology: { enabled: true, y_rule: 'vowel', life_path_method: 'sum-digits' },
      }).numerology,
    ).toEqual({
      ...DEFAULT_CHART_SETTINGS.numerology,
      enabled: true,
      y_rule: 'vowel',
      life_path_method: 'sum-digits',
    });
    // null clears a value back to the school's
    expect(
      resolveChartSettings({
        numerology: { enabled: true, master_numbers: null, y_rule: null, school: null },
      }).numerology,
    ).toEqual({ ...DEFAULT_CHART_SETTINGS.numerology, enabled: true });
    expect(
      ChartSettings.safeParse(resolveChartSettings({ numerology: { enabled: true } })).success,
    ).toBe(true);
  });
  it('takes the Y rule, the life path method and ids of the pack, and refuses anything else, and a date', () => {
    for (const v of ['consonant', 'vowel', null]) expect(num({ y_rule: v }), String(v)).toBe(true);
    for (const v of ['position', 'Vowel', '', 1, true])
      expect(num({ y_rule: v }), String(v)).toBe(false);
    for (const v of ['reduce-parts', 'sum-digits', null])
      expect(num({ life_path_method: v }), String(v)).toBe(true);
    for (const v of ['all', 'reduce', '', 2])
      expect(num({ life_path_method: v }), String(v)).toBe(false);
    for (const id of ['three', 'two', 'none', 'my_set', null])
      expect(num({ master_numbers: id }), String(id)).toBe(true);
    for (const id of ['', 'Three', '1a', 'a b', 'x'.repeat(41), 33])
      expect(num({ master_numbers: id }), String(id)).toBe(false);
    for (const id of ['pythagorean', 'chaldean', 'x_y']) expect(num({ school: id }), id).toBe(true);
    expect(num({ school: 'A' })).toBe(false);
    // no target, no date and no spelling is a setting: the personal cycles are typed on the page and never saved
    for (const key of ['target', 'date', 'personal_year', 'spelling', 'cycle_masters'])
      expect(num({ enabled: true, [key]: '2026-06-21' }), key).toBe(false);
    expect(num({ enabled: true, extra: 1 })).toBe(false);
  });
});

describe('the gematria settings group', () => {
  it('defaults to off with the pack default school, and resolves what the person set', () => {
    expect(DEFAULT_CHART_SETTINGS.gematria).toEqual({ enabled: false, school: null });
    expect(resolveChartSettings(undefined).gematria).toEqual(DEFAULT_CHART_SETTINGS.gematria);
    expect(
      resolveChartSettings({ gematria: { enabled: true, school: 'default' } }).gematria,
    ).toEqual({
      enabled: true,
      school: 'default',
    });
    expect(resolveChartSettings({ gematria: { enabled: true, school: null } }).gematria).toEqual({
      enabled: true,
      school: null,
    });
  });
  it('takes a school id of the pack and nothing else (the school names the ciphers)', () => {
    for (const id of ['default', 'x_y', null]) expect(gem({ school: id }), String(id)).toBe(true);
    for (const id of ['', 'A', '1a', 'a b', 'x'.repeat(41)])
      expect(gem({ school: id }), id).toBe(false);
    for (const key of ['ciphers', 'cipher', 'spelling', 'y_rule', 'target'])
      expect(gem({ enabled: true, [key]: 'standard' }), key).toBe(false);
    expect(gem({ enabled: 'yes' })).toBe(false);
  });
});

describe('the groups are listed by explicitChartKeys from the one constant list, last, and only for a key the person set', () => {
  it('lists numerology, then gematria, after Feng Shui (KP follows them, MM.5c)', () => {
    expect(CHART_SETTING_GROUPS.slice(-4)).toEqual(['feng_shui', 'numerology', 'gematria', 'kp']);
    expect(
      explicitChartKeys({
        numerology: {
          enabled: null,
          school: null,
          master_numbers: null,
          y_rule: null,
          life_path_method: null,
        },
        gematria: { enabled: null, school: null },
      }),
    ).toEqual([]);
    expect(
      explicitChartKeys({
        gematria: { enabled: true, school: 'default' },
        numerology: { enabled: true, master_numbers: 'two', y_rule: 'vowel' },
      }),
    ).toEqual([
      'numerology.enabled',
      'numerology.master_numbers',
      'numerology.y_rule',
      'gematria.enabled',
      'gematria.school',
    ]);
  });
});
