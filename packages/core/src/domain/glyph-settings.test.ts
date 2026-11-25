// The glyph set choice of the Mesoamerican group (a display option: the server never passes it to the provider).
import { describe, expect, it } from 'vitest';
import {
  ChartSettings,
  ChartSettingsInput,
  DEFAULT_CHART_SETTINGS,
  explicitChartKeys,
  resolveChartSettings,
} from './settings.js';

const ok = (glyph_set: unknown) =>
  ChartSettingsInput.safeParse({ mesoamerican: { glyph_set } }).success;

describe('charts.mesoamerican.glyph_set', () => {
  it('takes none, a set id or null (clears), and nothing else', () => {
    for (const v of ['none', 'mine', 'my-signs-2', 'a', null]) expect(ok(v), String(v)).toBe(true);
    for (const v of ['None', '', '1x', 'a b', '../x', 'a/b', 'x'.repeat(41), '__proto__', 5, true])
      expect(ok(v), String(v)).toBe(false);
  });

  it('has no default: absent means the built-in set, and a stored null is not kept', () => {
    expect('glyph_set' in DEFAULT_CHART_SETTINGS.mesoamerican).toBe(false);
    expect(resolveChartSettings(undefined).mesoamerican).toEqual(
      DEFAULT_CHART_SETTINGS.mesoamerican,
    );
    expect(resolveChartSettings({ mesoamerican: { glyph_set: null } }).mesoamerican).toEqual(
      DEFAULT_CHART_SETTINGS.mesoamerican,
    );
    const r = resolveChartSettings({ mesoamerican: { glyph_set: 'mine' } });
    expect(r.mesoamerican.glyph_set).toBe('mine');
    expect(ChartSettings.safeParse(r).success).toBe(true);
    expect(ChartSettings.safeParse(resolveChartSettings({})).success).toBe(true);
  });

  it('is listed by explicitChartKeys only when set', () => {
    expect(explicitChartKeys({ mesoamerican: { glyph_set: 'none' } })).toEqual([
      'mesoamerican.glyph_set',
    ]);
    expect(explicitChartKeys({ mesoamerican: { glyph_set: null } })).toEqual([]);
  });
});
