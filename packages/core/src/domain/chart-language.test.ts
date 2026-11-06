// The language of the charts (ADR-0058): the choice, its fallback to the pre-0058 ziwei key, and what `auto` means.
import { describe, expect, it } from 'vitest';
import {
  ChartSettingsInput,
  chartLanguageChoice,
  chartLanguageFor,
  resolveChartSettings,
} from './settings.js';

describe('chartLanguageChoice', () => {
  it('is auto when nothing is set', () => {
    expect(chartLanguageChoice(undefined)).toBe('auto');
    expect(resolveChartSettings({}).language).toBe('auto');
  });

  it('takes the new key, which wins over the old ziwei one', () => {
    const input = { language: 'en', ziwei: { language: 'zh-TW' } } as const;
    expect(chartLanguageChoice(input)).toBe('en');
    // an explicit `auto` is a choice too: it ends the old key's say
    expect(chartLanguageChoice({ language: 'auto', ziwei: { language: 'zh-TW' } })).toBe('auto');
  });

  it('keeps an old ziwei.language alive until `language` is set', () => {
    const r = resolveChartSettings({ ziwei: { language: 'zh-TW' } });
    expect(r.language).toBe('zh-TW');
    expect(r.ziwei.language).toBe('zh-TW');
    expect(resolveChartSettings({ language: 'zh-CN' }).ziwei.language).toBe('zh-CN');
  });

  it('is additive: an old document is still valid, a bad language is not', () => {
    expect(ChartSettingsInput.safeParse({ ziwei: { language: 'auto' } }).success).toBe(true);
    expect(
      ChartSettingsInput.safeParse({ language: 'zh-TW', ziwei: { language: null } }).success,
    ).toBe(true);
    expect(ChartSettingsInput.safeParse({ language: 'fr' }).success).toBe(false);
  });
});

describe('chartLanguageFor', () => {
  it('follows the interface on auto, English for a locale without chart words', () => {
    expect(chartLanguageFor('auto', 'zh-CN')).toBe('zh-CN');
    expect(chartLanguageFor('auto', 'zh-TW')).toBe('zh-TW');
    expect(chartLanguageFor('auto', 'en')).toBe('en');
    expect(chartLanguageFor('auto', 'ms')).toBe('en');
  });

  it('lets an explicit choice win over the interface, in both directions', () => {
    expect(chartLanguageFor('zh-CN', 'en')).toBe('zh-CN');
    expect(chartLanguageFor('en', 'zh-TW')).toBe('en');
    expect(chartLanguageFor('zh-TW', 'zh-CN')).toBe('zh-TW');
  });
});
