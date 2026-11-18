// The `professional` area (M9, W1a): registered, both shipped locales have the same keys under their own prefix, and the
// strings that a client sees render in English and Chinese with their arguments.
import { beforeAll, describe, expect, it } from 'vitest';
import { catalogs, LAZY_AREAS, LAZY_ZH_TW } from './catalogs.js';
import { messageArgs } from './format.js';
import { loadArea, t } from './index.svelte.js';

beforeAll(() => loadArea('professional'));

describe('area professional', () => {
  it('is registered with a lazy zh-TW part, and both locales carry the same keys', async () => {
    expect(Object.keys(LAZY_AREAS)).toContain('professional');
    expect(LAZY_ZH_TW.professional).toBeTypeOf('function');
    const [en, zh] = await LAZY_AREAS.professional();
    expect(Object.keys(zh.default).sort()).toEqual(Object.keys(en.default).sort());
    for (const key of Object.keys(en.default)) expect(key.startsWith('professional.')).toBe(true);
    for (const key of Object.keys(en.default))
      expect(messageArgs(zh.default[key as keyof typeof zh.default]), key).toEqual(
        messageArgs(en.default[key as keyof typeof en.default]),
      );
  });

  it('puts the same words in both locales, with their arguments', () => {
    expect(t('professional.consent.channelName', { channel: 'paper' })).toBe('On paper');
    expect(catalogs['zh-CN']['professional.consent.channelName']).toContain('paper {纸质}');
    expect(t('professional.client.retentionValue', { months: 1 })).toBe(
      '1 month after the last contact',
    );
    expect(t('professional.client.retentionValue', { months: 24 })).toBe(
      '24 months after the last contact',
    );
  });
});
