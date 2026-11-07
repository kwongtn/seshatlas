// Traditional Chinese (zh-TW) as an interface language (ADR-0044): lazy generated catalogs, key-by-key
// fallback to zh-CN (converted) and English, browser negotiation, formatting.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { catalogs } from './catalogs.js';
import { messageArgs } from './format.js';
import {
  formatDay,
  formatNumber,
  i18n,
  loadArea,
  loadLocale,
  preferredUiLocale,
  setUiLocale,
  t,
  zhLang,
  zhText,
} from './index.svelte.js';

beforeAll(async () => {
  await Promise.all([
    loadArea('entities'),
    loadArea('stats'),
    loadArea('mcp'),
    loadArea('methods'),
    loadArea('help'),
  ]);
  await setUiLocale('zh-TW');
});
afterAll(() => setUiLocale('en'));

const zhTW = () => catalogs['zh-TW'] as Record<string, string>;
const en = () => catalogs.en as Record<string, string>;

describe('the zh-TW catalogs', () => {
  it('only contain keys English has (a renamed or removed key must be regenerated)', () => {
    const stale = Object.keys(zhTW()).filter((k) => !(k in en()));
    expect(stale, 'run `corepack pnpm i18n:zh-tw`').toEqual([]);
  });

  it('use the same arguments as English and parse', () => {
    for (const [key, src] of Object.entries(zhTW())) {
      expect(messageArgs(src), key).toEqual(messageArgs(en()[key] as string));
    }
  });

  it('are Traditional: the generated text differs from zh-CN where the scripts differ', () => {
    expect(zhTW()['common.save']).toBe('儲存');
    expect(catalogs['zh-CN']['common.save']).toBe('保存');
    expect(Object.keys(zhTW()).length).toBeGreaterThan(1000);
  });

  it('write language names in their own language', () => {
    expect(t('locale.zh-TW')).toBe('繁體中文');
    expect(t('locale.zh-CN')).toBe('简体中文');
    expect(t('locale.en')).toBe('English');
  });
});

describe('fallback, key by key: zh-TW, then zh-CN (converted), then English', () => {
  const KEY = 'common.save';
  const saved = { tw: '', cn: '' };
  beforeAll(() => {
    saved.tw = zhTW()[KEY] as string;
    saved.cn = (catalogs['zh-CN'] as Record<string, string>)[KEY] as string;
  });
  afterAll(() => {
    zhTW()[KEY] = saved.tw;
    (catalogs['zh-CN'] as Record<string, string>)[KEY] = saved.cn;
  });

  it('uses zh-TW when it has the key', () => {
    expect(t(KEY)).toBe('儲存');
  });

  it('shows the zh-CN text converted when zh-TW lacks the key', () => {
    delete zhTW()[KEY];
    (catalogs['zh-CN'] as Record<string, string>)[KEY] = '关系与设置';
    expect(t(KEY)).toBe('關係與設置'); // converted on the spot (the table has no Taiwan vocabulary)
  });

  it('shows English when neither Chinese catalog has the key', () => {
    delete (catalogs['zh-CN'] as Record<string, string>)[KEY];
    expect(t(KEY)).toBe(en()[KEY]);
  });
});

describe('locale negotiation', () => {
  it.each([
    [['zh-TW'], 'zh-TW'],
    [['zh-HK'], 'zh-TW'],
    [['zh-MO'], 'zh-TW'],
    [['zh-Hant'], 'zh-TW'],
    [['zh-Hant-TW'], 'zh-TW'],
    [['zh-Hant-HK'], 'zh-TW'],
    [['zh-CN'], 'zh-CN'],
    [['zh-Hans'], 'zh-CN'],
    [['zh-Hans-CN'], 'zh-CN'],
    [['zh-SG'], 'zh-CN'],
    [['zh'], 'zh-CN'],
    [['zh-yue'], 'zh-CN'],
    [['en-US'], 'en'],
    [['fr', 'zh-TW', 'en'], 'zh-TW'], // the first language we ship wins
    [['fr'], 'en'],
    [[], 'en'],
  ])('%j -> %s', (languages, expected) => {
    expect(preferredUiLocale(languages)).toBe(expected);
  });
});

describe('a Traditional Chinese interface', () => {
  it('sets <html lang> and formats numbers and dates for zh-TW', async () => {
    expect(i18n.locale).toBe('zh-TW');
    expect(document.documentElement.lang).toBe('zh-TW');
    expect(formatNumber(1234567.5)).toBe(new Intl.NumberFormat('zh-TW').format(1234567.5));
    expect(formatDay('2026-11-05T12:00:00Z', 'Asia/Taipei')).toContain('2026');
    expect(formatDay('2026-11-05T12:00:00Z', 'Asia/Taipei')).toContain('11');
  });

  it('converts lunar-calendar names and tags them zh-TW', () => {
    expect(zhText('农历闰六月 龙')).toBe('農曆閏六月 龍');
    expect(zhLang()).toBe('zh-TW');
  });

  it('does not wait for the catalogs when the locale is already loaded', async () => {
    await loadLocale('zh-TW');
    await setUiLocale('zh-CN');
    expect(i18n.locale).toBe('zh-CN');
    expect(zhText('龙')).toBe('龙');
    expect(zhLang()).toBe('zh-CN');
    expect(document.documentElement.lang).toBe('zh-CN');
    await setUiLocale('zh-TW');
    expect(i18n.locale).toBe('zh-TW');
  });
});
