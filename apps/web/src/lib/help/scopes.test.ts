// The name of a guide scope for a heading (MM.D adds the two scopes of the built-in guides of the Mesoamerican and Feng Shui pictures): a
// built-in scope has a name in every catalog, and a scope an author made up shows as written.
import { describe, expect, it } from 'vitest';
import en from '../i18n/en/settings.js';
import zhCN from '../i18n/zh-CN/settings.js';
import zhTW from '../i18n/zh-TW/settings.js';
import { scopeName } from './scopes.js';

describe('scopeName', () => {
  it('names the scopes of the two new guides, in English and in both Chinese forms', () => {
    expect(en['settings.packs.guides.scope.mesoamerican']).toBe('Mesoamerican calendars');
    expect(en['settings.packs.guides.scope.feng-shui']).toBe('Feng Shui');
    expect(zhCN['settings.packs.guides.scope.mesoamerican']).toBe('中美洲历法');
    expect(zhCN['settings.packs.guides.scope.feng-shui']).toBe('风水');
    expect(zhTW['settings.packs.guides.scope.mesoamerican']).toBe('中美洲曆法');
    expect(zhTW['settings.packs.guides.scope.feng-shui']).toBe('風水');
    expect(scopeName('mesoamerican')).toBe('Mesoamerican calendars');
    expect(scopeName('feng-shui')).toBe('Feng Shui');
  });

  it('names every built-in scope from the catalog, and shows any other scope as written', () => {
    for (const s of ['app', 'tarot', 'iching', 'bazi', 'western-astrology', 'spreads'])
      expect(scopeName(s), s).not.toMatch(/^settings\.packs\.guides\.scope\./);
    expect(scopeName('my-own-guide')).toBe('my-own-guide');
  });
});
