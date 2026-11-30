// The words of the Numerology and Gematria tabs (MM.3c, SPEC 12.15 and 12.16; docs/handoffs/mm-3c-status.md 10): the tabs, the Settings
// rows, the reasons, the fixes and the Composer descriptions carry plain names, numbers and plain headings only. The product refuses, in
// this version and any later one, the meaning or description of any number, letter, pinnacle, challenge, debt or lesson; "matching words"
// and "words with the same value"; "compatibility", "love match" and "number of the day"; any score, verdict, advice or forecast; any
// brand name of a numerology service; and the spelling itself or a letter-by-letter breakdown. A string that needs a native reader is in
// docs/WORDING-REVIEW.md ("MM.3c Numerology and gematria").
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gematriaProvider, NUMEROLOGY_VARIABLE_KEYS, numerologyProvider } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import enCharts from '../i18n/en/charts.js';
import enLlm from '../i18n/en/llm.js';
import zhCNCharts from '../i18n/zh-CN/charts.js';
import zhCNLlm from '../i18n/zh-CN/llm.js';
import zhTWCharts from '../i18n/zh-TW/charts.js';
import zhTWLlm from '../i18n/zh-TW/llm.js';
import { gematriaPayloadFixture, numerologyPayloadFixture } from './test-fixtures.js';

/** The keys that belong to these two systems, in every catalog that has them. */
const MINE =
  /^(charts\.(num|gem)\.|charts\.set\.(num[A-Z]|num\.|numerology$|gem[A-Z]|gematria$)|charts\.tab\.(numerology|gematria)$|charts\.reason\.(num|gem)$|charts\.fix\.(num|gem)\.|composer\.varDesc\.(numerology|gematria)\.)/;

/** The P2 lists: a judgement, a score, a forecast, a remedy, a meaning, a match, a brand. ("Life Path" and "Soul Urge" are names, so neither word is on the list.) */
const EN_REFUSED =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|favou?rable|unfavou?rable|fortunate|fortune|harm\w*|danger\w*|safe|safety|strong|weak|best|worst|score|verdict|remed(y|ies)|forecast|predict\w*|means|meaning|indicat\w+|signif\w+|promis\w+|give[sn]?|bring[s]?|wealth|health|career|luck\w*|compatib\w+|suits?|avoid|love|match\w*|same value|number of the day|destiny|fate|decoz|millman|cheiro|balliett)\b/i;
const ZH_REFUSED =
  /会|會|吉|凶|有利|不利|吉祥|旺|衰|强|強|弱|财运|財運|运势|運勢|预测|預測|化解|相合|相克|兼容|匹配|配对|配對|命运|命運|缘分|緣分|爱情|愛情|宜|忌/;

const merged = (...cs: Record<string, string>[]) =>
  Object.assign({}, ...cs) as Record<string, string>;
const en = merged(enCharts, enLlm);
const zhCN = merged(zhCNCharts, zhCNLlm);
const zhTW = merged(zhTWCharts, zhTWLlm);
const mine = (c: Record<string, string>) => Object.entries(c).filter(([k]) => MINE.test(k));

describe('the Numerology and Gematria catalog strings', () => {
  it('exist in en, zh-CN and zh-TW under the same keys (more than ninety)', () => {
    const keys = mine(en).map(([k]) => k);
    expect(keys.length).toBeGreaterThan(90);
    expect(mine(zhCN).map(([k]) => k)).toEqual(keys);
    expect(mine(zhTW).map(([k]) => k)).toEqual(keys);
  });

  it('say nothing a judgement, a score, a forecast, a match or a meaning would', () => {
    for (const [k, v] of mine(en)) expect(v, `en ${k}`).not.toMatch(EN_REFUSED);
    for (const c of [zhCN, zhTW])
      for (const [k, v] of mine(c)) {
        expect(v, k).not.toMatch(ZH_REFUSED);
        expect(v, k).not.toMatch(EN_REFUSED);
      }
  });

  it('name the two systems with a plain label, and say that each Settings row is a calculation of numbers that changes nothing while it is off', () => {
    expect(en['charts.tab.numerology']).toBe('Numerology');
    expect(en['charts.tab.gematria']).toBe('Gematria');
    expect(zhCN['charts.tab.numerology']).toBe('数字命理');
    expect(zhCN['charts.tab.gematria']).toBe('希伯来字母数值');
    expect(zhTW['charts.tab.numerology']).toBe('數字命理');
    for (const k of ['charts.set.numEnabledHint', 'charts.set.gemEnabledHint']) {
      expect(en[k], k).toContain('While it is off, nothing changes');
      expect(en[k], k).toContain(
        'It is a calculation of numbers: nothing in it is described or interpreted',
      );
      expect(zhCN[k], k).toContain('关闭时一切照旧');
      expect(zhCN[k], k).toContain('其中没有任何描述或解读');
    }
  });

  it('say the date of the personal year, month and day has no default and goes nowhere', () => {
    expect(en['charts.num.cycles.hint']).toContain('Type a date as YYYY-MM-DD');
    expect(en['charts.num.cycles.hint']).toContain('There is no default');
    expect(en['charts.num.cycles.note']).toContain('Nothing is saved, copied, exported or sent');
    expect(zhCN['charts.num.cycles.hint']).toContain('没有默认值');
    expect(zhCN['charts.num.cycles.note']).toContain('不保存、不复制、不导出、不发送');
  });

  it('use the names core writes in the copied text, for each number, in each language', () => {
    const names: [string, string][] = [
      ['life_path', 'Life Path'],
      ['birthday', 'Birthday'],
      ['expression', 'Expression'],
      ['soul_urge', 'Soul Urge'],
      ['personality', 'Personality'],
      ['maturity', 'Maturity'],
      ['karmic_debt', 'Karmic Debt'],
      ['karmic_lessons', 'Karmic Lessons'],
      ['pinnacles', 'Pinnacles'],
      ['challenges', 'Challenges'],
      ['bridges', 'Bridge Numbers'],
    ];
    expect(names.map(([k]) => k)).toEqual(NUMEROLOGY_VARIABLE_KEYS.filter((k) => k !== undefined));
    const p = numerologyPayloadFixture();
    for (const [locale, catalog] of [
      ['en', en],
      ['zh-CN', zhCN],
      ['zh-TW', zhTW],
    ] as const) {
      const copied = numerologyProvider.render(p, locale);
      for (const [key] of names)
        expect(copied, `${locale} ${key}`).toContain(`### ${catalog[`charts.num.k.${key}`]}`);
      expect(copied).toContain(
        `| ${catalog['charts.num.number']} | ${catalog['charts.num.compound']} |`,
      );
    }
    expect(en['charts.num.k.life_path']).toBe('Life Path');
    expect(zhCN['charts.num.k.karmic_debt']).toBe('业力债数');
  });

  it('use the names core writes in the copied text, for the cipher table and the ciphers, in each language', () => {
    const p = gematriaPayloadFixture();
    for (const [locale, catalog] of [
      ['en', en],
      ['zh-CN', zhCN],
      ['zh-TW', zhTW],
    ] as const) {
      const copied = gematriaProvider.render(p, locale);
      expect(copied).toContain(`### ${catalog['charts.gem.values']}`);
      expect(copied).toContain(
        `| ${catalog['charts.gem.cipher']} | ${catalog['charts.gem.value']} |`,
      );
      // zh-TW is generated from zh-CN: core's copied text has its own names for the one built-in school and five ciphers.
      for (const id of ['standard', 'with-finals', 'ordinal', 'small', 'atbash'])
        expect(copied, `${locale} ${id}`).toContain(`| ${catalog[`charts.gem.name.${id}`]} |`);
    }
  });
});

describe('the Numerology and Gematria components', () => {
  // The code without its comments (they say what is refused).
  const code = (file: string) =>
    readFileSync(join(import.meta.dirname, file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/^\s*\/\/.*$/gm, '');
  // NumerologyPinnacles.svelte is the figure of the pinnacles (MM.D wave 2): a component that mounts SceneFigure, which draws the picture.
  it.each([
    'NumerologyChart.svelte',
    'NumerologyPinnacles.svelte',
    'NumerologyCyclesPanel.svelte',
    'GematriaChart.svelte',
  ])(
    '%s carries no word of judgement, no glossary, no (i) button, no picture of its own and no spelling',
    (file) => {
      const src = code(file);
      expect(src).not.toMatch(EN_REFUSED);
      expect(src).not.toMatch(/<(svg|img|canvas)\b|glossary|InfoButton|Background/i);
      // The payload holds no spelling, and the page reads none: no field of the entity's spellings and no table of letters.
      expect(src).not.toMatch(
        /\.(latin|hebrew)\b|entity\??\.spellings?\b|letter[_-]?by[_-]?letter|letters\.yaml/i,
      );
    },
  );
});
