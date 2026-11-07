import { beforeAll, describe, expect, it } from 'vitest';
import { catalogs } from './catalogs.js';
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

  it('prepared locales only contain known keys', () => {
    for (const locale of ['zh-TW', 'ms', 'ja'] as const) {
      for (const key of Object.keys(catalogs[locale])) expect(keys()).toContain(key);
    }
  });
});
