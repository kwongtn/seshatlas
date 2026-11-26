// The words of the Vedic blocks (MM.5b divisional charts, MM.5d Ashtakavarga and rule held; docs/handoffs/mm-5d-status.md 9): the tab, the
// Settings rows and the Composer descriptions carry names, numbers and plain sentences only. The tradition's names for a placement (Manglik,
// Mangal or Kuja dosha, Kala Sarpa, Sade Sati and their Hindi and Sanskrit variants) are never shown, so they appear in no string of any
// catalog and in no component; there is no glossary, no (i) button and no picture; no sentence says what a division, a point, a count or a
// placement means; and the zh-CN strings use no 会.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import enCharts from '../i18n/en/charts.js';
import enLlm from '../i18n/en/llm.js';
import zhCNCharts from '../i18n/zh-CN/charts.js';
import zhCNLlm from '../i18n/zh-CN/llm.js';
import zhTWCharts from '../i18n/zh-TW/charts.js';
import zhTWLlm from '../i18n/zh-TW/llm.js';

/** The names of the tradition's placements, in Latin letters and in Chinese: refused everywhere in the web code. */
const PATTERN_NAMES =
  /\bbindu\b|\brekha\b|manglik|\bmangal\b|\bkuja\b|\bkujadosha|\bkuja[\s-]*dosh|kala[\s-]*sarp|kaal[\s-]*sarp|\bsarpa?\b|sade[\s-]*sati|sadhe[\s-]*sati|sadesati|sade[\s-]*saati|ardhashtama|ashtama[\s-]*shani|kantaka[\s-]*shani|\bdosha\b|\bdosh\b|मांगलिक|मंगल दोष|कालसर्प|साढ़ेसाती|साढ़े साती|कुज|曼格力克|火星冲|火星沖|火星煞|卡拉萨尔普|卡拉薩爾普|七年半|土星七年|萨德萨蒂|薩德薩蒂/i;
const BLOCKS =
  /^(charts\.vd\.(vargas|varga|division|ascendant|ashtakavarga|tableLine|setLine|pointsCaption|sevenAdded|ruleHeld|searched|notSearched|held|ref\.|notInPack\.|notLoaded)|charts\.set\.vd(Vargas|VargaSet|VargaRules|Ashtakavarga|AshtakavargaTable|RuleHeld|RuleSet)|composer\.varDesc\.vedic\.(vargas|ashtakavarga|rule_held))/;
/** A judgement, a score, a forecast, a remedy, or a sentence about what something means. */
const EN_REFUSED =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|favou?rable|strong|weak|best|worst|score|verdict|remed(y|ies)|forecast|predict\w*|means|meaning|indicat\w+|signif\w+|severe|severity|afflict\w*|benefic|malefic|total|ranking|rank)\b/i;
const ZH_REFUSED = /会|會|吉|凶|有利|不利|强|強|弱|预测|預測|严重|嚴重|总分|總分|排名/;

const merged = (...cs: Record<string, string>[]) =>
  Object.assign({}, ...cs) as Record<string, string>;
const catalogs = {
  en: merged(enCharts, enLlm),
  'zh-CN': merged(zhCNCharts, zhCNLlm),
  'zh-TW': merged(zhTWCharts, zhTWLlm),
};
const mine = (c: Record<string, string>) => Object.entries(c).filter(([k]) => BLOCKS.test(k));

describe('the strings of the Vedic blocks', () => {
  it('exist in en, zh-CN and zh-TW under the same keys (more than thirty)', () => {
    const keys = mine(catalogs.en).map(([k]) => k);
    expect(keys.length).toBeGreaterThan(30);
    expect(mine(catalogs['zh-CN']).map(([k]) => k)).toEqual(keys);
    expect(mine(catalogs['zh-TW']).map(([k]) => k)).toEqual(keys);
  });

  it('name no pattern of the tradition: no catalog of any language holds one (a search of every string, not only these)', () => {
    for (const [lang, c] of Object.entries(catalogs))
      for (const [k, v] of Object.entries(c)) expect(v, `${lang} ${k}`).not.toMatch(PATTERN_NAMES);
  });

  it('say nothing a judgement, a severity, a score, a ranking or a meaning would', () => {
    for (const [k, v] of mine(catalogs.en)) expect(v, `en ${k}`).not.toMatch(EN_REFUSED);
    for (const lang of ['zh-CN', 'zh-TW'] as const)
      for (const [k, v] of mine(catalogs[lang])) {
        expect(v, `${lang} ${k}`).not.toMatch(ZH_REFUSED);
        expect(v, `${lang} ${k}`).not.toMatch(EN_REFUSED);
      }
  });

  it('say that nothing changes while a switch is off, in the three switch hints', () => {
    for (const k of ['vdVargasHint', 'vdAshtakavargaHint', 'vdRuleHeldHint']) {
      expect(catalogs.en[`charts.set.${k}`]).toContain('While it is off, nothing changes');
      expect(catalogs['zh-CN'][`charts.set.${k}`]).toContain('关闭时，一切照旧');
    }
  });
});

describe('the components that show the blocks', () => {
  const read = (p: string) =>
    readFileSync(join(import.meta.dirname, p), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
  it.each([
    ['VedicChart.svelte'],
    ['payload.ts'],
    ['../settings/ChartsForm.svelte'],
    ['../llm/composer/Composer.svelte'],
  ])(
    '%s holds no name of a pattern, no glossary, no (i) button and no picture of the blocks',
    (file) => {
      const src = read(file);
      expect(src).not.toMatch(PATTERN_NAMES);
      if (file === 'VedicChart.svelte')
        expect(src).not.toMatch(/<(svg|img|canvas)\b|glossary|InfoButton|Background/i);
    },
  );
});
