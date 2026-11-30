// The words of the Vedic tab (MM.5a, SPEC 12.13; docs/handoffs/mm-5a-status.md 9): the tab, the Settings row, the reasons and the Composer
// descriptions carry names, numbers and plain headings only. The product refuses, in this version and any later one, any sentence about
// what a placement, a dignity, a period, a tithi, a yoga, a karana, a hora, a slot or a window means; the good and bad labels that web
// pages attach to the choghadiya names; the words of the P2 lists; and a gloss of any dignity or choghadiya name or of "Rahu Kaal" (the
// names come from the payload's labels, never from a catalog). "yoga" is the name of one panchang element only. A string that needs a
// native reader is in docs/WORDING-REVIEW.md ("MM.5a Vedic").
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
  /^(charts\.vd\.|charts\.set\.(vd[A-Z]|vedic$|vd\.)|charts\.tab\.vedic$|charts\.reason\.vedic$|charts\.fix\.vd\.|composer\.varDesc\.vedic\.)/;
const BODY_NAMES = /^charts\.body\.(rahu|ketu)$/;

/** The P2 lists: a judgement, a score, a forecast, a remedy. */
const EN_REFUSED =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|favou?rable|unfavou?rable|fortunate|benefic|malefic|strong|weak|best|worst|score|verdict|remed(y|ies)|forecast|predict\w*|means|meaning|indicat\w+|signif\w+|promis\w+|give[sn]?|bring[s]?)\b/i;
/** A gloss of a dignity name or a choghadiya name, or of the day parts: the names live in the payload's labels, not in a catalog. */
const NAMES =
  /exalt|debilit|moolatrikona|udveg|\bchal\b|\blabh\b|amrit|\bkaal\b|\bshubh\b|\brog\b|gulika|yamaganda/i;
/** 大限 and 大运 are the 紫微 and 八字 words for other periods; 庙旺陷 are the 紫微 brightness words; 瑜伽 is the exercise. */
const ZH_REFUSED =
  /大限|大运|大運|庙|廟|旺|陷|瑜伽|会|會|吉|凶|有利|不利|吉祥|强|強|弱|预测|預測|运势|運勢/;

const merged = (...cs: Record<string, string>[]) =>
  Object.assign({}, ...cs) as Record<string, string>;
const en = merged(enCharts, enLlm);
const zhCN = merged(zhCNCharts, zhCNLlm);
const zhTW = merged(zhTWCharts, zhTWLlm);
const mine = (c: Record<string, string>) =>
  Object.entries(c).filter(([k]) => MINE.test(k) || BODY_NAMES.test(k));

describe('the Vedic catalog strings', () => {
  it('exist in en, zh-CN and zh-TW under the same keys (more than eighty)', () => {
    const keys = mine(en).map(([k]) => k);
    expect(keys.length).toBeGreaterThan(80);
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

  it('gloss no dignity name, no choghadiya name and no day part, in any language', () => {
    for (const c of [en, zhCN, zhTW]) for (const [k, v] of mine(c)) expect(v, k).not.toMatch(NAMES);
  });

  it('use "yoga" only as the name of one panchang element, never as a count of combinations', () => {
    const KEYS = new Set([
      'charts.vd.yoga',
      'charts.vd.yogaNumber',
      'composer.varDesc.vedic.panchang',
    ]);
    for (const [k, v] of mine(en)) if (/yoga/i.test(v)) expect(KEYS.has(k), k).toBe(true);
    for (const c of [zhCN, zhTW])
      for (const [k, v] of mine(c)) if (/yoga/i.test(v)) expect(KEYS.has(k), k).toBe(true);
  });

  it('use no 会 in zh-CN (write 不用 or 没有) and no 會 in zh-TW', () => {
    for (const [k, v] of mine(zhCN)) expect(v, k).not.toContain('会');
    for (const [k, v] of mine(zhTW)) expect(v, k).not.toContain('會');
  });

  it('name the system with a plain label, and mark the finer dasha levels as "not in common use"', () => {
    expect(en['charts.tab.vedic']).toBe('Vedic');
    expect(en['charts.set.vedic']).toBe('Vedic');
    expect(zhCN['charts.tab.vedic']).toBe('吠陀占星');
    expect(en['charts.set.vdLevelRare']).toBe('{n} (not in common use)');
    expect(zhCN['charts.set.vdLevelRare']).toBe('{n}（不常用）');
    expect(en['charts.vd.notCommon']).toBe('not in common use');
    expect(zhCN['charts.vd.notCommon']).toBe('不常用');
  });

  it('say that nothing changes while the switch is off, and that the view is a calculation', () => {
    expect(en['charts.set.vdEnabledHint']).toContain('While it is off, nothing changes');
    expect(en['charts.set.vdEnabledHint']).toContain('nothing in it is described or interpreted');
    expect(zhCN['charts.set.vdEnabledHint']).toContain('关闭时一切照旧');
  });
});

describe('the Vedic component', () => {
  // The code without its comments (they say what is refused).
  const code = (file: string) =>
    readFileSync(join(import.meta.dirname, file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/^\s*\/\/.*$/gm, '');
  // The tab (tables, the view and the picture choice) and the figures it mounts (MM.D wave 2: the dasha bars and the nakshatra ring; wave 3:
  // the Ashtakavarga points, each in its own file with the table twin it draws) are all scanned. The tab draws no picture itself.
  it.each([
    'VedicChart.svelte',
    'VedicDasha.svelte',
    'VedicNakshatra.svelte',
    'VedicAshtakavarga.svelte',
    'vedic-dasha-figure.ts',
    'vedic-nakshatra-figure.ts',
    'vedic-ashtakavarga-figure.ts',
  ])(
    '%s carries no word of judgement, holds no dignity or choghadiya name of its own, and has no glossary and no (i) button',
    (file) => {
      const src = code(file);
      expect(src).not.toMatch(EN_REFUSED);
      expect(src).not.toMatch(NAMES);
      expect(src).not.toMatch(/glossary|InfoButton|Background/i);
      expect(src).not.toMatch(/<(svg|img|canvas)\b/i);
    },
  );
});
