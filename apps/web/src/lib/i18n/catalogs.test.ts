import { beforeAll, describe, expect, it } from 'vitest';
import { catalogs, LAZY_AREAS, LAZY_ZH_TW } from './catalogs.js';
import { messageArgs } from './format.js';
import { loadArea } from './index.svelte.js';

describe('UI catalogs', () => {
  beforeAll(() =>
    Promise.all([
      loadArea('entities'),
      loadArea('stats'),
      loadArea('mcp'),
      loadArea('methods'),
      loadArea('annotations'),
      loadArea('help'),
    ]),
  );
  const keys = () => Object.keys(catalogs.en) as (keyof typeof catalogs.en)[];

  it('parses every message in every locale', () => {
    for (const [locale, catalog] of Object.entries(catalogs)) {
      for (const [key, src] of Object.entries(catalog)) {
        expect(() => messageArgs(src as string), `${locale} ${key}`).not.toThrow();
      }
    }
  });

  it('zh-CN uses the same arguments as English', () => {
    const zh = catalogs['zh-CN'];
    for (const key of keys()) {
      expect(messageArgs(zh[key] as string), key).toEqual(messageArgs(catalogs.en[key] as string));
    }
  });

  it('Reverse engineer: the nav label is in the first load, every area is registered and loads', async () => {
    const areas = {
      rectify: 'rectify.',
      rectifyStart: 'rectify.start.',
      rectifySetup: 'rectify.setup.',
      rectifyRun: 'rectify.run.',
      rectifyQuestions: 'rectify.q.',
      rectifyCandidates: 'rectify.cand.',
      rectifyReview: 'rectify.review.',
      rectifyAdopt: 'rectify.adopt.',
      rectifySoft: 'rectify.soft.',
    } as const;
    expect(Object.keys(LAZY_AREAS)).toEqual(expect.arrayContaining(Object.keys(areas)));
    for (const area of Object.keys(areas) as (keyof typeof areas)[]) {
      await loadArea(area);
      // Both shipped locales have the same keys, all under the area's own prefix (a word from another area is a duplicate key under yours).
      const [enArea, zhArea] = await LAZY_AREAS[area]();
      expect(Object.keys(zhArea.default).sort(), area).toEqual(Object.keys(enArea.default).sort());
      for (const key of Object.keys(enArea.default))
        expect(key.startsWith(areas[area]), `${area} ${key}`).toBe(true);
      expect(LAZY_ZH_TW[area], area).toBeTypeOf('function');
    }
    expect(catalogs.en['nav.rectify']).toBe('Reverse engineer');
    expect(catalogs['zh-CN']['nav.rectify']).toBe('反推出生时间');
    const zhTW = await import('./zh-TW/shell.js');
    expect(zhTW.default['nav.rectify']).toBe('反推出生時間');
  });

  it('prepared locales only contain known keys', () => {
    for (const locale of ['zh-TW', 'ms', 'ja'] as const) {
      for (const key of Object.keys(catalogs[locale])) expect(keys()).toContain(key);
    }
  });
});
