// The words of the KP tab (MM.5c, SPEC 12.17; docs/handoffs/mm-5c-status.md 9): the tab, the Settings row, the reasons and the Composer
// descriptions carry names, numbers and plain headings only. The product refuses, in this version and any later one, any sentence about
// what a lord, a cusp, a body or a part of the table means for a person; the words significator, ruling planet, "houses signified" and
// horary; a score, a verdict, a remedy or a forecast; and the 紫微 words 主星 (main star) and 星宿 (the 二十八宿). The Chinese names of the
// four levels are drafts for a native reader (docs/WORDING-REVIEW.md, "MM.5c KP").
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import enCharts from '../i18n/en/charts.js';
import enLlm from '../i18n/en/llm.js';
import zhCNCharts from '../i18n/zh-CN/charts.js';
import zhCNLlm from '../i18n/zh-CN/llm.js';
import zhTWCharts from '../i18n/zh-TW/charts.js';
import zhTWLlm from '../i18n/zh-TW/llm.js';

/** The keys that belong to this system, in every catalog that has them. */
const MINE =
  /^(charts\.kp\.|charts\.set\.(kp[A-Z]|kp$)|charts\.tab\.kp$|charts\.reason\.kp$|charts\.fix\.kp\.|composer\.varDesc\.kp\.)/;

/** The P2 lists (a judgement, a score, a forecast, a remedy) and the words this slice refuses by name. */
const EN_REFUSED =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|favou?rable|unfavou?rable|fortunate|benefic|malefic|strong|weak|best|worst|score|verdict|remed(y|ies)|forecast|predict\w*|means|meaning|indicat\w+|signif\w+|promis\w+|give[sn]?|bring[s]?|ruling|horary|rank\w*)\b/i;
/** 主星 and 宫 are 紫微 words, but 宫 stays: 宫头 and 宫位制 are the words for a cusp and a house system. 星宿 is the 二十八宿. */
const ZH_REFUSED =
  /主星|星宿|大限|大运|大運|庙|廟|旺|陷|瑜伽|会|會|吉|凶|有利|不利|吉祥|强|強|弱|预测|預測|运势|運勢|意味|象征|象徵/;

const merged = (...cs: Record<string, string>[]) =>
  Object.assign({}, ...cs) as Record<string, string>;
const en = merged(enCharts, enLlm);
const zhCN = merged(zhCNCharts, zhCNLlm);
const zhTW = merged(zhTWCharts, zhTWLlm);
const mine = (c: Record<string, string>) => Object.entries(c).filter(([k]) => MINE.test(k));

describe('the KP catalog strings', () => {
  it('exist in en, zh-CN and zh-TW under the same keys (more than thirty-five)', () => {
    const keys = mine(en).map(([k]) => k);
    expect(keys.length).toBeGreaterThan(35);
    expect(mine(zhCN).map(([k]) => k)).toEqual(keys);
    expect(mine(zhTW).map(([k]) => k)).toEqual(keys);
  });

  it('say nothing a judgement, a score, a forecast or a meaning would', () => {
    for (const [k, v] of mine(en)) expect(v, `en ${k}`).not.toMatch(EN_REFUSED);
    for (const c of [zhCN, zhTW])
      for (const [k, v] of mine(c)) {
        expect(v, k).not.toMatch(ZH_REFUSED);
        expect(v, k).not.toMatch(EN_REFUSED);
      }
  });

  it('use no 会 in zh-CN (write 不用 or 没有) and no 會 in zh-TW', () => {
    for (const [k, v] of mine(zhCN)) expect(v, k).not.toContain('会');
    for (const [k, v] of mine(zhTW)) expect(v, k).not.toContain('會');
  });

  it('name the system with a plain label and the four levels with the draft words', () => {
    expect(en['charts.tab.kp']).toBe('KP (Krishnamurti Paddhati)');
    expect(zhCN['charts.tab.kp']).toBe('KP（Krishnamurti Paddhati）');
    expect(en['charts.kp.signLord']).toBe('Sign lord');
    expect(en['charts.kp.starLord']).toBe('Star lord');
    expect(en['charts.kp.subLord']).toBe('Sub lord');
    expect(en['charts.kp.subSubLord']).toBe('Sub-sub lord');
    expect(zhCN['charts.kp.signLord']).toBe('星座守护星');
    expect(zhCN['charts.kp.starLord']).toBe('Nakshatra 守护星');
    expect(zhCN['charts.kp.subLord']).toBe('细分守护星');
    expect(zhCN['charts.kp.subSubLord']).toBe('再细分守护星');
    expect(zhCN['charts.kp.subSubLevel']).toBe('再细分层');
    expect(zhCN['charts.kp.planets']).toBe('行星');
    expect(zhCN['charts.kp.cusps']).toBe('宫头');
  });

  it('say that nothing changes while the switch is off, and that the view is a calculation', () => {
    expect(en['charts.set.kpEnabledHint']).toContain('While it is off, nothing changes');
    expect(en['charts.set.kpEnabledHint']).toContain('nothing in it is described or interpreted');
    expect(zhCN['charts.set.kpEnabledHint']).toContain('关闭时一切照旧');
    expect(zhCN['charts.set.kpEnabledHint']).toContain('其中没有任何描述或解读');
  });
});

describe('the KP component', () => {
  // The code without its comments (they say what is refused).
  const code = (file: string) =>
    readFileSync(join(import.meta.dirname, file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/^\s*\/\/.*$/gm, '');
  // The tab (tables, the view and the picture choice) and the figure it mounts (MM.D wave 3, the tab's first picture: the sub lord table, in
  // its own file with the pure marks beside it) are all scanned. The picture is drawn by SceneFigure, so no file here holds an svg of its own.
  // (The source scan of this test used to say "no picture" for the tab as a whole: the tab now has one, and the refused-word and the no-glossary,
  // no-(i)-button, no-svg checks are unchanged. The strip of `<!-- -->` comments is new, as in `vedic-words.test.ts`.)
  it.each(['KpChart.svelte', 'KpSublords.svelte', 'kp-sublords-figure.ts'])(
    '%s carries no word of judgement, holds no glossary and no (i) button of its own, and draws no svg itself',
    (file) => {
      const src = code(file);
      expect(src).not.toMatch(EN_REFUSED);
      expect(src).not.toMatch(/<(svg|img|canvas)\b|glossary|InfoButton|Background/i);
    },
  );
});
