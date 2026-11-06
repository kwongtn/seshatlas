import { describe, expect, test } from 'vitest';
import {
  DEFAULT_LOCALE_CHAIN,
  effectiveLocaleChain,
  expandLocaleChain,
  preferredLocale,
  rankLocales,
  resolveI18n,
  resolveI18nEntry,
} from './i18n.js';

const chain = DEFAULT_LOCALE_CHAIN; // zh-CN, zh-TW, en

describe('resolveI18n with the default chain zh-CN, zh-TW, en', () => {
  test.each([
    [{ en: 'Fool', 'zh-CN': '愚者', 'zh-TW': '愚者（繁）' }, '愚者'],
    [{ en: 'Fool', 'zh-TW': '愚者（繁）' }, '愚者（繁）'],
    [{ en: 'Fool' }, 'Fool'],
    [{ ja: '愚者 (ja)' }, '愚者 (ja)'], // nothing in the chain: the first listed locale
    [{ en: 'Fool', zh: '愚者 (zh)' }, 'Fool'], // a bare parent comes after explicit entries
    [{ 'zh-cn': '小写' }, '小写'], // locale tags compare case-insensitively
  ])('%o -> %s', (value, out) => {
    expect(resolveI18n(value, chain)).toBe(out);
  });
  test('a plain string is the default-locale shorthand and always shown', () => {
    expect(resolveI18n('The Fool', chain)).toBe('The Fool');
    expect(resolveI18nEntry('The Fool', chain, 'en')).toEqual({ text: 'The Fool', locale: 'en' });
    expect(resolveI18nEntry('The Fool', chain)).toEqual({ text: 'The Fool' });
  });
  test('undefined stays undefined', () => {
    expect(resolveI18n(undefined, chain)).toBeUndefined();
  });
  test('the default locale beats other off-chain locales', () => {
    expect(resolveI18n({ ja: 'ja', ms: 'ms' }, ['en'], 'ms')).toBe('ms');
  });
  test('reports the locale used', () => {
    expect(resolveI18nEntry({ en: 'Fool', 'zh-TW': '愚者' }, chain)).toEqual({
      text: '愚者',
      locale: 'zh-TW',
    });
  });
  test('zh-CN never silently implies zh-TW without the chain saying so', () => {
    expect(resolveI18nEntry({ en: 'Fool', 'zh-TW': '愚者' }, ['zh-CN', 'en'])?.locale).toBe('en');
  });
});

describe('locale chain helpers', () => {
  test('expand appends bare-language parents', () => {
    expect(expandLocaleChain(['zh-CN', 'zh-TW', 'en'])).toEqual(['zh-CN', 'zh-TW', 'en', 'zh']);
    expect(expandLocaleChain(['zh-Hant-TW'])).toEqual(['zh-Hant-TW', 'zh-Hant', 'zh']);
    expect(expandLocaleChain(['en-GB', 'en'])).toEqual(['en-GB', 'en']);
    expect(expandLocaleChain(['en', 'EN', 'zh-CN', 'zh-cn'])).toEqual(['en', 'zh-CN', 'zh']);
  });
  test('rank orders every available locale exactly once', () => {
    expect(rankLocales(['en', 'ja', 'zh-CN', 'zh-TW'], chain)).toEqual([
      'zh-CN',
      'zh-TW',
      'en',
      'ja',
    ]);
    expect(rankLocales(['ja', 'en', 'ms'], ['zh-CN'], 'ms')).toEqual(['ms', 'ja', 'en']);
    expect(rankLocales([], chain)).toEqual([]);
  });
});

describe('effectiveLocaleChain (ADR-0020)', () => {
  const ZH_CN = ['zh-CN', 'zh', 'zh-SG', 'zh-Hans', 'zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant', 'en'];
  const ZH_TW = ['zh-TW', 'zh', 'zh-HK', 'zh-MO', 'zh-Hant', 'zh-CN', 'zh-SG', 'zh-Hans', 'en'];
  test.each([
    ['en', 'auto', ['en', 'zh-CN'], ['en']],
    ['en', undefined, ['en', 'zh-CN'], ['en']],
    ['zh-CN', 'auto', ['en', 'zh-CN'], ZH_CN], // Simplified reader: Chinese first, English next
    ['en', 'zh-CN', ['en', 'zh-CN'], ZH_CN], // the card language wins over the interface language
    ['zh-CN', 'en', ['en', 'zh-CN'], ['en']], // English cards in a Chinese interface
    ['zh-TW', 'auto', ['zh-TW'], ZH_TW], // Traditional first, then the Simplified regions
    ['en', 'auto', ['ja', 'zh-CN'], ['en', 'ja']], // English missing from the deck: its first locale
    ['en', 'auto', ['EN'], ['en']], // compared case-insensitively, each once
    ['en', 'pt-BR', ['de'], ['pt-BR', 'pt', 'en', 'de']], // the bare language right after the region
    ['en', 'auto', [], ['en']],
    ['zh-CN', 'auto', ['ja'], [...ZH_CN, 'ja']],
  ])('ui %s, card %s, deck %j -> %j', (ui_locale, card_language, deck_locales, out) => {
    expect(effectiveLocaleChain({ ui_locale, card_language, deck_locales })).toEqual(out);
  });
  test('a deck with only Traditional Chinese still serves a Simplified reader', () => {
    const chain = effectiveLocaleChain({ ui_locale: 'zh-CN', deck_locales: ['zh-TW'] });
    expect(resolveI18n({ 'zh-TW': '愚者（繁）' }, chain)).toBe('愚者（繁）');
  });
  test('English reader: English names; Chinese reader: Chinese names, English meanings as the fallback', () => {
    const name = { en: 'The Fool', 'zh-CN': '愚者' };
    const deck = ['en', 'zh-CN'];
    const en = effectiveLocaleChain({ ui_locale: 'en', deck_locales: deck });
    const zh = effectiveLocaleChain({ ui_locale: 'zh-CN', deck_locales: deck });
    expect(resolveI18n(name, en)).toBe('The Fool');
    expect(resolveI18n(name, zh)).toBe('愚者');
    expect(resolveI18n({ en: 'Beginnings' }, zh)).toBe('Beginnings');
  });
  test('preferredLocale', () => {
    expect(preferredLocale({ ui_locale: 'en', card_language: 'auto' })).toBe('en');
    expect(preferredLocale({ ui_locale: 'en', card_language: 'zh-CN' })).toBe('zh-CN');
    expect(preferredLocale({ ui_locale: 'zh-CN', card_language: null })).toBe('zh-CN');
  });
});
