// The `professionalSession` area (M9, W1b): registered, both shipped locales carry the same keys under their own prefix with the same
// arguments, and the words a person reads render in English, Simplified and Traditional Chinese.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { LAZY_AREAS, LAZY_ZH_TW } from './catalogs.js';
import { messageArgs } from './format.js';
import { i18n, loadArea, loadLocale, t } from './index.svelte.js';

beforeAll(() => loadArea('professionalSession'));
afterEach(() => {
  i18n.locale = 'en';
});

describe('area professionalSession', () => {
  it('is registered with a lazy zh-TW part, and both locales carry the same keys and arguments', async () => {
    expect(Object.keys(LAZY_AREAS)).toContain('professionalSession');
    expect(LAZY_ZH_TW.professionalSession).toBeTypeOf('function');
    const [en, zh] = await LAZY_AREAS.professionalSession();
    expect(Object.keys(zh.default).sort()).toEqual(Object.keys(en.default).sort());
    for (const key of Object.keys(en.default))
      expect(key.startsWith('professionalSession.'), key).toBe(true);
    for (const key of Object.keys(en.default))
      expect(messageArgs(zh.default[key as keyof typeof zh.default]), key).toEqual(
        messageArgs(en.default[key as keyof typeof en.default]),
      );
  });

  it('says the same thing in each language, with the arguments filled in', async () => {
    expect(t('professionalSession.badge')).toBe('Session');
    expect(t('professionalSession.mode', { mode: 'in_person' })).toBe('In person');
    expect(t('professionalSession.card.minutes', { count: 1 })).toBe('1 minute');
    expect(t('professionalSession.card.minutes', { count: 45 })).toBe('45 minutes');
    i18n.locale = 'zh-CN';
    expect(t('professionalSession.badge')).toBe('咨询');
    expect(t('professionalSession.mode', { mode: 'recorded' })).toBe('录制');
    expect(t('professionalSession.card.minutes', { count: 45 })).toBe('45 分钟');
    await loadLocale('zh-TW');
    i18n.locale = 'zh-TW';
    expect(t('professionalSession.badge')).toBe('諮詢');
    expect(t('professionalSession.card.report')).toBe('生成報告');
  });
});
