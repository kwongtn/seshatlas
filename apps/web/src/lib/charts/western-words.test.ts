// The words of the Western elements and modalities grid (MM.D, wave 3): the picture choice, the grid and its table twin carry names and
// numbers only (P2). The product refuses any word that grades a count (a judgement, a score, strong or weak, a balance, a ranking, a
// dominant or a missing element) and any total (of a row, a column or the whole grid, not even "counted"). The names are the tab's own
// (Fire, Earth, Air, Water; Cardinal, Fixed, Mutable) and nothing says what an element or a modality means. The Chinese words are candidates
// for a native reader (docs/WORDING-REVIEW.md). This file scans the catalog strings of the picture choice, the words core writes into the
// saved file, and the source of the component and its figure file (comments stripped: they say what is refused).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { westernCountsWords } from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import enCharts from '../i18n/en/charts.js';
import zhCNCharts from '../i18n/zh-CN/charts.js';
import zhTWCharts from '../i18n/zh-TW/charts.js';

/** The keys of the picture choice of the Western tab. */
const MINE = /^charts\.we\.pic(\.|$)/;

/** The refused words: a judgement, a score, strong or weak, a balance, a ranking, a total; and the grades a count could be given. */
const EN_REFUSED =
  /\b(judge?ments?|scor(e|es|ed|ing)|strong\w*|weak\w*|balanc\w*|rank\w*|totals?|totalled|sum|summed|dominan\w*|prominen\w*|lack\w*|missing|excess\w*|deficien\w*|good|bad|best|worst|most|least|verdict|means?|meaning|indicat\w+|signif\w+)\b/i;
const ZH_REFUSED =
  /会|會|强|強|弱|平衡|总计|總計|合计|合計|评分|評分|排名|主导|主導|缺乏|过多|過多/;
// A source file names the refused words as code too (a regular expression in a test, a comment): only `total` and its kin are searched
// for as words of the code, because "count" and "sum" are plain programming words.
const CODE_REFUSED =
  /\b(judge?ment|score|strong|weak|balance|ranking|rank|total|dominant|prominent)\b/i;

const merged = (c: Record<string, string>) => Object.entries(c).filter(([k]) => MINE.test(k));
const en = merged(enCharts);
const zhCN = merged(zhCNCharts);
const zhTW = merged(zhTWCharts);

describe('the Western picture choice catalog strings', () => {
  it('exist in en, zh-CN and zh-TW under the same keys', () => {
    const keys = en.map(([k]) => k);
    expect(keys).toEqual(['charts.we.pic', 'charts.we.pic.wheel', 'charts.we.pic.counts']);
    expect(zhCN.map(([k]) => k)).toEqual(keys);
    expect(zhTW.map(([k]) => k)).toEqual(keys);
  });

  it('name the choices with plain words: Picture, Wheel, Elements and modalities', () => {
    expect(Object.fromEntries(en)).toEqual({
      'charts.we.pic': 'Picture',
      'charts.we.pic.wheel': 'Wheel',
      'charts.we.pic.counts': 'Elements and modalities',
    });
  });

  it('say nothing a judgement, a score, a balance, a ranking or a total would', () => {
    for (const [k, v] of en) expect(v, `en ${k}`).not.toMatch(EN_REFUSED);
    for (const list of [zhCN, zhTW])
      for (const [k, v] of list) {
        expect(v, k).not.toMatch(ZH_REFUSED);
        expect(v, k).not.toMatch(EN_REFUSED);
      }
  });

  it('use no 会 in zh-CN and no 會 in zh-TW', () => {
    for (const [k, v] of zhCN) expect(v, k).not.toContain('会');
    for (const [k, v] of zhTW) expect(v, k).not.toContain('會');
  });
});

describe('the words core writes into the saved grid (the same strings the page draws)', () => {
  const strings = (v: unknown): string[] =>
    typeof v === 'string'
      ? [v]
      : v && typeof v === 'object'
        ? Object.values(v).flatMap(strings)
        : [];
  it.each(['en', 'zh-CN', 'zh-TW'] as const)(
    'are names and a sentence in %s, with no grade and no total',
    (lang) => {
      const all = strings(westernCountsWords(lang));
      expect(all.length).toBeGreaterThan(20);
      for (const s of all) {
        expect(s).not.toMatch(EN_REFUSED);
        if (lang !== 'en') expect(s).not.toMatch(ZH_REFUSED);
      }
      if (lang === 'zh-CN') for (const s of all) expect(s).not.toContain('会');
      if (lang === 'zh-TW') for (const s of all) expect(s).not.toContain('會');
    },
  );
});

describe('the Western grid components', () => {
  // The code without its comments (they say what is refused).
  const code = (file: string) =>
    readFileSync(join(import.meta.dirname, file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/^\s*\/\/.*$/gm, '');
  it.each(['WesternCounts.svelte', 'western-counts-figure.ts'])(
    '%s carries no word of judgement, no score, no balance, no ranking and no total, and has no glossary and no (i) button',
    (file) => {
      const src = code(file);
      expect(src).not.toMatch(CODE_REFUSED);
      expect(src).not.toMatch(/glossary|InfoButton|Background/i);
      // The figure file draws nothing itself: the picture is core's scene, drawn by SceneFigure.
      expect(src).not.toMatch(/<(svg|img|canvas)\b/i);
    },
  );
  it('the tab keeps its own counts table: the grid adds no total to the page of the wheel', () => {
    const src = code('WesternCounts.svelte');
    expect(src).not.toMatch(/charts\.wc\.caption/); // "{count} counted" is the tab's counts table, never the grid's
  });
});
