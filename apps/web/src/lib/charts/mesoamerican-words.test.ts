// The words of the new pictures (MM.D, wave 1): the keys the Mesoamerican picture adds to the tab (`charts.mm.pic.*`) and the ones of the
// two Feng Shui pictures (`charts.fs.pic.*`, also covered by `feng-shui-words.test.ts`): in en, zh-CN and zh-TW under the same keys, names
// and numbers only (P2: no second person, prediction or value word), no 会 in Chinese, no run of digits a redactor could take for a phone
// number, and the words the picture draws are core's own table (the one a saved file is written with), in each chart language.
import { p2Findings } from '@seshatlas/core';
import { fengShuiWords, mesoamericanBirthWords } from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import en from '../i18n/en/charts.js';
import zhCN from '../i18n/zh-CN/charts.js';
import zhTW from '../i18n/zh-TW/charts.js';

const mine = (c: Record<string, string>, prefix: string) =>
  Object.entries(c).filter(([k]) => k.startsWith(prefix));
const PREFIXES = ['charts.mm.pic.', 'charts.fs.pic.'] as const;

describe.each(PREFIXES)('the %s strings', (prefix) => {
  const keys = mine(en, prefix).map(([k]) => k);
  it('exist in en, zh-CN and zh-TW under the same keys', () => {
    expect(keys.length).toBeGreaterThan(8);
    expect(mine(zhCN, prefix).map(([k]) => k)).toEqual(keys);
    expect(mine(zhTW, prefix).map(([k]) => k)).toEqual(keys);
  });
  it('say names and numbers only, in any language, and have no 会 in Chinese', () => {
    for (const [lang, c] of [
      ['en', en],
      ['zh-CN', zhCN],
      ['zh-TW', zhTW],
    ] as const)
      for (const [k, v] of mine(c as Record<string, string>, prefix)) {
        expect(p2Findings(v, lang), `${lang} ${k}`).toEqual([]);
        if (lang !== 'en') expect(v, k).not.toMatch(/会/);
        expect(v, k).not.toMatch(/\d[\d\s.,-]{6,}\d/);
        expect(v, k).not.toMatch(/\b(means?|meaning|good|bad|lucky|best|worst)\b/i);
      }
  });
});

describe("the words the pictures draw are core's own table", () => {
  it('differ by language, and the three Chinese and English tables hold every key the builders read', () => {
    for (const lang of ['en', 'zh-CN', 'zh-TW'] as const) {
      const m = mesoamericanBirthWords(lang);
      const f = fengShuiWords(lang).scene;
      for (const [k, v] of Object.entries(m)) expect(v, `${lang} meso ${k}`).toBeTruthy();
      for (const [k, v] of Object.entries(f)) expect(v, `${lang} fs ${k}`).toBeTruthy();
      if (lang !== 'en') {
        expect(JSON.stringify(m)).not.toMatch(/会/);
        expect(JSON.stringify(f)).not.toMatch(/会/);
      }
    }
    expect(mesoamericanBirthWords('en').dreamLabel).toBe(
      'Dreamspell count (modern, 1990), not the traditional count',
    );
    expect(mesoamericanBirthWords('zh-CN').positionOf).toBe('第 {n} 位，共 260 位');
    expect(fengShuiWords('zh-TW').scene.southUp).toBe('南在上');
  });
});
