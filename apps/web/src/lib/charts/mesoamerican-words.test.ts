// The words of the new pictures (MM.D, waves 1 and 2): the keys the Mesoamerican picture adds to the tab (`charts.mm.pic.*`), the ones of the
// two Feng Shui pictures (`charts.fs.pic.*`, also covered by `feng-shui-words.test.ts`) and the ones the four pictures of wave 2 share
// (`charts.pic.*`: the view, the detail, the note of a picture that cannot be drawn and what a file holds) with the few others they add:
// in en, zh-CN and zh-TW under the same keys, names and numbers only (P2: no second person, prediction or value word), no 会 in Chinese,
// no run of digits a redactor could take for a phone number, and the words the pictures draw are core's own table (the one a saved file is
// written with), in each chart language. The components of wave 2 that this file does not otherwise scan are scanned at the end.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { p2Findings } from '@seshatlas/core';
import {
  fengShuiWords,
  hebrewYearWords,
  mesoamericanBirthWords,
  mesoamericanCyclesWords,
  numerologyPinnaclesWords,
  vedicDashaWords,
  vedicNakshatraWords,
} from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import en from '../i18n/en/charts.js';
import zhCN from '../i18n/zh-CN/charts.js';
import zhTW from '../i18n/zh-TW/charts.js';

const mine = (c: Record<string, string>, prefix: string) =>
  Object.entries(c).filter(([k]) => k.startsWith(prefix));
const PREFIXES = ['charts.mm.pic.', 'charts.fs.pic.', 'charts.pic.'] as const;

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

describe('the other keys of the wave 2 pictures', () => {
  const KEYS = [
    'charts.export.kind.vedic-dasha',
    'charts.export.kind.vedic-nakshatra',
    'charts.export.kind.numerology-pinnacles',
    'charts.export.kind.hebrew-year',
    'charts.vd.layout.dasha',
    'charts.vd.layout.nakshatra',
    'charts.vd.nk.table',
    'charts.vd.nk.number',
    'charts.he.pic.sefirot',
    'help.chart.group.vedic',
    'help.chart.group.numerology',
    'help.chart.group.hebrew',
  ];
  it('exist in en, zh-CN and zh-TW, say names and numbers only, and have no 会', async () => {
    const help = {
      en: (await import('../i18n/en/help.js')).default,
      'zh-CN': (await import('../i18n/zh-CN/help.js')).default,
      'zh-TW': (await import('../i18n/zh-TW/help.js')).default,
    } as Record<string, Record<string, string>>;
    for (const [lang, c] of [
      ['en', en],
      ['zh-CN', zhCN],
      ['zh-TW', zhTW],
    ] as const)
      for (const k of KEYS) {
        const v = (c as Record<string, string>)[k] ?? help[lang]?.[k];
        expect(v, `${lang} ${k}`).toBeTruthy();
        expect(p2Findings(v as string, lang), `${lang} ${k}`).toEqual([]);
        if (lang !== 'en') expect(v, k).not.toMatch(/会/);
        expect(v, k).not.toMatch(/\b(means?|meaning|good|bad|lucky|best|worst)\b/i);
      }
  });
});

describe("the words the wave 2 pictures draw are core's own table", () => {
  it('differ by language, hold every key the builders read, and have no 会 in Chinese', () => {
    for (const lang of ['en', 'zh-CN', 'zh-TW'] as const) {
      const tables = {
        dasha: vedicDashaWords(lang),
        nakshatra: vedicNakshatraWords(lang),
        numerology: numerologyPinnaclesWords(lang),
        hebrew: hebrewYearWords(lang),
      };
      for (const [name, t] of Object.entries(tables))
        for (const [k, v] of Object.entries(t)) expect(v, `${lang} ${name} ${k}`).toBeTruthy();
      if (lang !== 'en') expect(JSON.stringify(tables)).not.toMatch(/会/);
    }
    expect(vedicDashaWords('en').desc).not.toBe(vedicDashaWords('zh-CN').desc);
    expect(hebrewYearWords('zh-TW').title).not.toBe(hebrewYearWords('zh-CN').title);
  });
});

describe("the words the cycles picture of wave 3 draws are core's own table", () => {
  it('differ by language, hold every key the builder reads, and have no 会 in Chinese', () => {
    for (const lang of ['en', 'zh-CN', 'zh-TW'] as const) {
      const words = mesoamericanCyclesWords(lang);
      for (const [k, v] of Object.entries(words)) expect(v, `${lang} cycles ${k}`).toBeTruthy();
      if (lang !== 'en') expect(JSON.stringify(words)).not.toMatch(/会|會/);
    }
    expect(mesoamericanCyclesWords('en').positionOf260).toBe('position {n} of 260');
    expect(mesoamericanCyclesWords('zh-CN').positionOf260).toBe('第 {n} 位，共 260 位');
    expect(mesoamericanCyclesWords('zh-TW').calendarRound).not.toBe(
      mesoamericanCyclesWords('zh-CN').calendarRound,
    );
  });
});

describe('the components of waves 2 and 3', () => {
  // The code without its comments (they say what is refused).
  const code = (file: string) =>
    readFileSync(join(import.meta.dirname, file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/^\s*\/\/.*$/gm, '');
  it.each([
    'HebrewYear.svelte',
    'RowsTable.svelte',
    'hebrew-figure.ts',
    'NumerologyPinnacles.svelte',
    'VedicDasha.svelte',
    'VedicNakshatra.svelte',
    'MesoamericanCycles.svelte',
    'mesoamerican-cycles-figure.ts',
  ])(
    '%s draws no picture itself, has no glossary and no (i) button, and says no word of judgement',
    (file) => {
      const src = code(file);
      expect(src).not.toMatch(/<(svg|img|canvas)\b/i);
      expect(src).not.toMatch(/glossary|InfoButton|Background/i);
      expect(src).not.toMatch(
        /\b(good|bad|auspicious|lucky|unlucky|strong|weak|best|worst|score|verdict|forecast|predict\w*|means|meaning|holiday|festival)\b/i,
      );
    },
  );
  it('the Hebrew and Numerology tabs draw no picture themselves: the figures live in their own files', () => {
    for (const file of ['HebrewChart.svelte', 'NumerologyChart.svelte'])
      expect(code(file), file).not.toMatch(/<(svg|img|canvas)\b/i);
  });
});
