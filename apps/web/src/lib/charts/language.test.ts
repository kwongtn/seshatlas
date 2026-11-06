// The language of the charts (ADR-0058): `auto` follows the interface, a choice wins over it, the copy follows the
// chart unless it has a language of its own, and a provider that cannot do a language says so.
import { DEFAULT_WESTERN_DATA, type WesternPayload } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { copyLanguage } from './copy.js';
import { languageNote, packNamesIn, resolveChartLang } from './language.js';

const labels = (bodies: Record<string, Record<string, string>>): WesternPayload['labels'] =>
  ({ bodies, aspects: {}, preset: {} }) as unknown as WesternPayload['labels'];

describe('resolveChartLang', () => {
  it('follows the interface on auto', () => {
    expect(resolveChartLang('auto', 'en')).toBe('en');
    expect(resolveChartLang('auto', 'zh-CN')).toBe('zh-CN');
    expect(resolveChartLang('auto', 'zh-TW')).toBe('zh-TW');
    expect(resolveChartLang('auto', 'ja')).toBe('en'); // no chart words in that language
  });

  it('lets a choice win in both directions', () => {
    expect(resolveChartLang('zh-CN', 'en')).toBe('zh-CN');
    expect(resolveChartLang('en', 'zh-TW')).toBe('en');
  });
});

describe('copyLanguage', () => {
  it('defaults to the chart language and keeps an explicit copy language', () => {
    expect(copyLanguage('auto', 'zh-CN')).toBe('zh-CN');
    expect(copyLanguage('auto', 'en')).toBe('en');
    expect(copyLanguage('zh-TW', 'en')).toBe('zh-TW');
    expect(copyLanguage('en', 'zh-CN')).toBe('en');
  });
});

describe('languageNote: what a provider cannot do', () => {
  it('says 紫微 English names are a free translation, and 八字 stays Chinese', () => {
    expect(languageNote('ziwei', 'en')).toBe('charts.lang.note.ziwei');
    expect(languageNote('bazi', 'en')).toBe('charts.lang.note.bazi');
  });

  it('says nothing on `auto`: an English interface keeps the look the charts always had', () => {
    expect(languageNote('ziwei', 'en', undefined, false)).toBeNull();
    expect(languageNote('bazi', 'en', undefined, false)).toBeNull();
  });

  it('says nothing where the language is fully there', () => {
    for (const lang of ['zh-CN', 'zh-TW'] as const) {
      expect(languageNote('ziwei', lang)).toBeNull();
      expect(languageNote('bazi', lang)).toBeNull();
    }
    for (const lang of ['zh-CN', 'zh-TW', 'en'] as const) {
      expect(languageNote('western-astrology', lang, undefined)).toBeNull();
    }
  });

  it('says so when a western pack has no names in the language', () => {
    const englishOnly = labels({ sun: { en: 'Sun' } });
    expect(languageNote('western-astrology', 'zh-CN', englishOnly)).toBe(
      'charts.lang.note.western',
    );
    expect(languageNote('western-astrology', 'zh-TW', englishOnly)).toBe(
      'charts.lang.note.western',
    );
    expect(languageNote('western-astrology', 'en', englishOnly)).toBeNull();
    // Traditional is made from the Simplified names, so a pack with only those still serves it
    const simplified = labels({ sun: { en: 'Sun', 'zh-CN': '太阳' } });
    expect(languageNote('western-astrology', 'zh-TW', simplified)).toBeNull();
  });

  it('the built-in pack has all three languages', () => {
    const built = labels(
      Object.fromEntries(DEFAULT_WESTERN_DATA.bodies.map((b) => [b.id, b.names])),
    );
    for (const lang of ['zh-CN', 'zh-TW', 'en'] as const)
      expect(packNamesIn(built, lang)).toBe(true);
  });
});
