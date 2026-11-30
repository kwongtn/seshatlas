// The words of the Feng Shui tab (MM.7, SPEC 12.14; docs/handoffs/mm-7-status.md 10): the tab, the Settings row, the reasons, the fixes and
// the Composer descriptions carry names, numbers and plain headings only. The product refuses, in this version and any later one, any
// sentence about what a direction, a mansion, a star, a palace, a mountain, a period or a year means; any class of the eight mansions or the
// nine stars; any score, verdict, forecast or remedy; and a gloss of any of the names (the names live in the payload's labels, never in
// a catalog). A string that needs a native reader is in docs/WORDING-REVIEW.md ("MM.7 Feng Shui").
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
  /^(charts\.fs\.|charts\.fs\.pic\.|charts\.export\.kind\.fengshui-|charts\.set\.(fs[A-Z]|fengShui$|fs\.)|charts\.tab\.fengShui$|charts\.reason\.fs$|charts\.fix\.fs\.|composer\.varDesc\.feng_shui\.)/;

/** The P2 lists: a judgement, a score, a forecast, a remedy, a meaning. (3 of the tab's names carry 煞 and 凶 is not among them: a name is shown as it stands.) */
const EN_REFUSED =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|favou?rable|unfavou?rable|fortunate|fortune|harm\w*|danger\w*|safe|safety|strong|weak|best|worst|score|verdict|remed(y|ies)|forecast|predict\w*|means|meaning|indicat\w+|signif\w+|promis\w+|give[sn]?|bring[s]?|wealth|health|career|luck\w*|compatib\w+|suits?|avoid|place your|move your)\b/i;
const ZH_REFUSED =
  /会|會|吉|凶|有利|不利|吉祥|旺|衰|强|強|弱|财运|財運|运势|運勢|预测|預測|化解|相合|相克|相冲|相沖|宜|忌/;
/** A gloss of a mansion, a killing or a star: the names stand alone. */
const GLOSS =
  /\b(life|generating breath|heavenly doctor|extended years|stability|mishap|five ghosts|six killings|total loss|prosper|misfortune|calamity|robbery|disaster|annual killing)\b/i;

const merged = (...cs: Record<string, string>[]) =>
  Object.assign({}, ...cs) as Record<string, string>;
const en = merged(enCharts, enLlm);
const zhCN = merged(zhCNCharts, zhCNLlm);
const zhTW = merged(zhTWCharts, zhTWLlm);
const mine = (c: Record<string, string>) => Object.entries(c).filter(([k]) => MINE.test(k));

describe('the Feng Shui catalog strings', () => {
  it('exist in en, zh-CN and zh-TW under the same keys (more than seventy)', () => {
    const keys = mine(en).map(([k]) => k);
    expect(keys.length).toBeGreaterThan(70);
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

  it('gloss no mansion, killing or star name, in any language', () => {
    for (const c of [en, zhCN, zhTW]) for (const [k, v] of mine(c)) expect(v, k).not.toMatch(GLOSS);
  });

  it('name the system with a plain label, and say that the Settings row is a calculation that changes nothing while it is off', () => {
    expect(en['charts.tab.fengShui']).toBe('Feng Shui');
    expect(en['charts.set.fengShui']).toBe('Feng Shui');
    expect(zhCN['charts.tab.fengShui']).toBe('风水');
    expect(zhTW['charts.tab.fengShui']).toBe('風水');
    expect(en['charts.set.fsEnabledHint']).toContain('While it is off, nothing changes');
    expect(en['charts.set.fsEnabledHint']).toContain(
      'It is a calculation of names and numbers: nothing in it is described or interpreted',
    );
    expect(zhCN['charts.set.fsEnabledHint']).toContain('关闭时一切照旧');
  });

  it('say the target has no default, in the Settings field and in the tab', () => {
    expect(en['charts.set.fsTargetHint']).toContain('There is no default');
    expect(en['charts.fs.part']).toContain('There is no default');
    expect(zhCN['charts.set.fsTargetHint']).toContain('没有默认值');
  });

  it('carry the two sentences about the calculation word for word, in en and zh-CN as core writes them in the copied text', () => {
    expect(en['charts.fs.compassFixed']).toBe(
      'Facing as measured with a compass; no correction for magnetic declination is applied.',
    );
    expect(en['charts.fs.turn']).toBe('Years and months turn at 00:00 of the 立春 and 節 dates.');
    expect(zhCN['charts.fs.compassFixed']).toBe('朝向为罗盘实测读数，不作磁偏角修正。');
    expect(zhCN['charts.fs.turn']).toBe('年和月在立春与各节当天的 00:00 更替。');
  });
});

describe('the Feng Shui components', () => {
  // The code without its comments (they say what is refused).
  const code = (file: string) =>
    readFileSync(join(import.meta.dirname, file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/^\s*\/\/.*$/gm, '');
  // The tab (tables and the view switch), the picture (MM.D: its own file, so the tab stays a page of tables) and the third figure of
  // wave 3 (the ring of the 24 mountains, its component and its figure file) are all scanned.
  for (const file of [
    'FengShuiChart.svelte',
    'FengShuiPicture.svelte',
    'FengShuiFacing.svelte',
    'feng-shui-facing-figure.ts',
  ])
    it(`${file} carries no word of judgement, holds no mansion, killing or star name of its own, and has no glossary and no (i) button`, () => {
      const src = code(file);
      expect(src).not.toMatch(EN_REFUSED);
      expect(src).not.toMatch(GLOSS);
      expect(src).not.toMatch(/glossary|InfoButton|Background|luopan/i);
      // The names are the payload's labels: no pack key is written in the component.
      expect(src).not.toMatch(
        /sheng-qi|tian-yi|yan-nian|fu-wei|huo-hai|wu-gui|liu-sha|jue-ming|jie-sha|zai-sha|sui-sha/,
      );
    });
  it('the tab draws no picture itself: the figure lives in FengShuiPicture.svelte', () => {
    expect(code('FengShuiChart.svelte')).not.toMatch(/<(svg|img|canvas)\b/i);
    expect(code('FengShuiPicture.svelte')).not.toMatch(/<(svg|img|canvas)\b/i);
    expect(code('FengShuiFacing.svelte')).not.toMatch(/<(svg|img|canvas)\b/i);
    expect(code('feng-shui-facing-figure.ts')).not.toMatch(/<(svg|img|canvas)\b/i);
  });
});
