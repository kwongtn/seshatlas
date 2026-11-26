// The words of Human Design (MM.6, SPEC 12.12; docs/handoffs/mm-6-status.md 9): the tab, the Settings row, the reasons and the Composer
// descriptions carry ids and numbers and plain headings only. The product refuses, in this version and any later one, the name of a
// gate, channel, centre, type or authority, the marks "Rave" and "bodygraph", the claimed work "incarnation", and any strategy,
// signature, theme or keynote. A string that needs a native reader is in docs/WORDING-REVIEW.md ("MM.6 Human Design").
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
  /^(charts\.hd\.|charts\.set\.(hd[A-Z]|humanDesign)|charts\.tab\.humanDesign|charts\.reason\.hd|charts\.fix\.hd\.|composer\.varDesc\.human_design\.)/;
const BODY_NAMES = /^charts\.body\.(earth|north_node|south_node)$/;

const EN_REFUSED =
  /rave|bodygraph|incarnation|generator|projector|manifest|reflector|sacral|ajna|splen|solar plexus|strateg|signature|not-self|keynote|\bcross\b/i;
const ZH_REFUSED = /生产者|投射者|显示者|反映者|骶骨|策略|签名|非自己|关键词|化身|脉轮/;

const merged = (...cs: Record<string, string>[]) =>
  Object.assign({}, ...cs) as Record<string, string>;
const en = merged(enCharts, enLlm);
const zhCN = merged(zhCNCharts, zhCNLlm);
const zhTW = merged(zhTWCharts, zhTWLlm);
const mine = (c: Record<string, string>) =>
  Object.entries(c).filter(([k]) => MINE.test(k) || BODY_NAMES.test(k));

describe('the Human Design catalog strings', () => {
  it('exist in en, zh-CN and zh-TW under the same keys (more than a dozen)', () => {
    const keys = mine(en).map(([k]) => k);
    expect(keys.length).toBeGreaterThan(40);
    expect(mine(zhCN).map(([k]) => k)).toEqual(keys);
    expect(mine(zhTW).map(([k]) => k)).toEqual(keys);
  });

  it("carry no name of a gate, channel, centre, type or authority, and none of the refused words ('Rave', 'bodygraph', 'incarnation', strategy, signature, keynote)", () => {
    for (const [k, v] of mine(en)) expect(v, `en ${k}`).not.toMatch(EN_REFUSED);
    for (const c of [zhCN, zhTW])
      for (const [k, v] of mine(c)) {
        expect(v, k).not.toMatch(ZH_REFUSED);
        expect(v, k).not.toMatch(EN_REFUSED);
      }
  });

  it('use no 会 in zh-CN (write 不用 or 没有)', () => {
    for (const [k, v] of mine(zhCN)) expect(v, k).not.toContain('会');
  });

  it('name no tradition in the label: "Human Design" is the only name, as a plain label', () => {
    expect(en['charts.tab.humanDesign']).toBe('Human Design');
    expect(en['charts.set.humanDesign']).toBe('Human Design');
    expect(zhCN['charts.tab.humanDesign']).toBe('人类图');
  });
});

describe('the Human Design component', () => {
  // The code without its comments (they say what is refused), and without the payload's own key `cross`, which code reads and no string says.
  const src = readFileSync(join(import.meta.dirname, 'HumanDesignChart.svelte'), 'utf8')
    .replace(/^\s*\/\/.*$/gm, '')
    .replaceAll('payload.cross', 'payload.angle');
  it("carries none of the refused words, and has no glossary, no (i) button and no picture ('svg', 'img', 'canvas')", () => {
    expect(src).not.toMatch(EN_REFUSED);
    expect(src).not.toMatch(/<(svg|img|canvas)\b|glossary|InfoButton|Background/i);
  });
});
