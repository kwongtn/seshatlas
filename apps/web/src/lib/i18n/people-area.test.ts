// The `people` area (MU.2): registered, both shipped locales carry the same keys and arguments, and the honest sentence renders in
// English, Simplified and Traditional Chinese.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { LAZY_AREAS, LAZY_ZH_TW } from './catalogs.js';
import { messageArgs } from './format.js';
import { i18n, loadArea, loadLocale, t } from './index.svelte.js';

beforeAll(() => loadArea('people'));
afterEach(() => {
  i18n.locale = 'en';
});

describe('area people', () => {
  it('is registered with a lazy zh-TW part, and both locales carry the same keys and arguments', async () => {
    expect(Object.keys(LAZY_AREAS)).toContain('people');
    expect(LAZY_ZH_TW.people).toBeTypeOf('function');
    const [en, zh] = await LAZY_AREAS.people();
    expect(Object.keys(zh.default).sort()).toEqual(Object.keys(en.default).sort());
    for (const key of Object.keys(en.default)) {
      expect(key.startsWith('people.'), key).toBe(true);
      expect(messageArgs(zh.default[key as keyof typeof zh.default]), key).toEqual(
        messageArgs(en.default[key as keyof typeof en.default]),
      );
    }
  });

  it('says the honest sentence in each language', async () => {
    expect(t('people.honest')).toMatch(/can technically read the files/);
    expect(t('people.row.devices', { count: 1 })).toBe('1 device');
    expect(t('people.row.devices', { count: 3 })).toBe('3 devices');
    i18n.locale = 'zh-CN';
    expect(t('people.honest')).toMatch(/在技术上可以读取文件/);
    await loadLocale('zh-TW');
    i18n.locale = 'zh-TW';
    expect(t('people.honest')).toMatch(/技術上可以讀取檔案/);
  });
});
