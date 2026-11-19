// The `account` area (MU.5b): registered, both shipped locales carry the same keys and arguments, and the sentence that says what
// stays after a deletion renders in English, Simplified and Traditional Chinese.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { LAZY_AREAS, LAZY_ZH_TW } from './catalogs.js';
import { messageArgs } from './format.js';
import { i18n, loadArea, loadLocale, t } from './index.svelte.js';

beforeAll(() => loadArea('account'));
afterEach(() => {
  i18n.locale = 'en';
});

describe('area account', () => {
  it('is registered with a lazy zh-TW part, and both locales carry the same keys and arguments', async () => {
    expect(Object.keys(LAZY_AREAS)).toContain('account');
    expect(LAZY_ZH_TW.account).toBeTypeOf('function');
    const [en, zh] = await LAZY_AREAS.account();
    expect(Object.keys(zh.default).sort()).toEqual(Object.keys(en.default).sort());
    for (const key of Object.keys(en.default)) {
      expect(key.startsWith('account.'), key).toBe(true);
      expect(messageArgs(zh.default[key as keyof typeof zh.default]), key).toEqual(
        messageArgs(en.default[key as keyof typeof en.default]),
      );
    }
  });

  it('says what stays in each language', async () => {
    expect(t('account.delete.stayOperator')).toMatch(/may still have copies/);
    expect(t('account.delete.type', { username: 'bea' })).toBe('Type your username bea to confirm');
    i18n.locale = 'zh-CN';
    expect(t('account.delete.stayOperator')).toMatch(/可能仍有副本/);
    await loadLocale('zh-TW');
    i18n.locale = 'zh-TW';
    expect(t('account.delete.stayOperator')).toMatch(/可能仍有副本/);
  });
});
