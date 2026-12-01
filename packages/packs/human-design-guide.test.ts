// The Human Design guide (MM.D wave 4, ADR-0125): `human-design-glossary` serves the four structure words of the centres picture and says nothing
// else. The folder loads, every term id of the picture has an entry in each written language with its text and `review: draft`, and the
// refused words (docs/handoffs/mm-6-status.md section 9) are in none of its files, in en, zh-CN or the zh-TW the app converts from zh-CN.
// The scan reads the raw text of every yaml file of the guide, comments included; ATTRIBUTION.md is for people and names the rights holder, so it is not scanned.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHART_TERMS } from '@seshatlas/core/chartviz';
import { toTraditional } from '@seshatlas/core/hant';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { guidesDir } from './index';

const DIR = join(guidesDir, 'human-design-glossary');
const read = (file: string) => readFileSync(join(DIR, file), 'utf8');
const TERM_IDS = CHART_TERMS['human-design-centres'].map((t) => t.id);

interface Entry {
  term?: string;
  short?: string;
  body?: string;
  sources?: unknown[];
  review?: { status?: string; drafted_by?: string; date?: string };
}
const terms = (locale: string) =>
  (parse(read(`terms/${locale}.yaml`)) as { terms: Record<string, Entry> }).terms;

/** The refused list of the product: marks and claimed works of the rights holder, names of types, authorities and centres, the words of meaning, value and advice. */
const EN_REFUSED = new RegExp(
  [
    '\\b(rave|bodygraphs?|incarnations?|jovian|strateg\\w*|signatures?|not-self|keynotes?|themes?|crosse?s?)\\b',
    '\\b(generators?|manifest\\w*|projectors?|reflectors?|authority|authorities|profiles?|types?)\\b',
    '\\b(head|ajna|throat|heart|ego|spleen|splenic|solar plexus|sacral|root|emotional|g centre|g center)\\b',
    '\\b(means?|meaning|meanings|signif\\w+|indicat\\w+|reveal\\w*|represent\\w*|symbol\\w*|gives?|shows?|does|bring\\w*|energy|energies)\\b',
    '\\b(good|bad|strong|weak|better|worse|best|worst|healthy|unhealthy|lucky|advice|advise|should|must|will|you|your)\\b',
    '\\b(usual|conventional|traditional|standard figure)\\b',
  ].join('|'),
  'i',
);
/** The same in Chinese (Simplified and Traditional), with the picture names this guide must not use and 会 (the Chinese lint refuses it). */
const ZH_REFUSED = new RegExp(
  [
    '人类图|人類圖|身体图|身體圖|脉轮|脈輪|能量',
    '生产者|生產者|投射者|显示者|顯示者|反映者|策略|签名|簽名|关键词|關鍵詞|化身|轮回|輪迴|十字',
    '喉咙|喉嚨|情绪|情緒|骶骨|脾|根部|头脑|頭腦|意志|自我|权威|權威|类型|類型|侧写|側寫',
    '意味|意义|意義|含义|含義|象征|象徵|代表|显示|顯示|揭示|给予|給予|带来|帶來',
    '好|坏|壞|强|強|弱|吉|凶|兇|应该|應該|将会|將會|你|您|会|會',
    '通常|传统|傳統|常规|常規',
  ].join('|'),
);

const files = ['guide.yaml', 'terms/en.yaml', 'terms/zh-CN.yaml'];

describe('the Human Design guide', () => {
  it('loads as the built-in guide of the scope human-design, with the namespace of the picture and the method it targets', () => {
    const g = parse(read('guide.yaml')) as Record<string, unknown>;
    expect(g).toMatchObject({
      schema: 'seshatlas/guide/v1',
      id: 'human-design-glossary',
      publisher: 'builtin',
      scope: 'human-design',
      namespaces: ['human-design'],
      locales: ['en', 'zh-CN'],
    });
    expect(g.targets).toEqual([{ kind: 'method', id: 'human-design-default', range: '^1.0.0' }]);
  });

  it('has the four structure words of the picture and no other term', () => {
    expect(TERM_IDS).toEqual([
      'human-design:centre',
      'human-design:channel',
      'human-design:gate',
      'human-design:defined',
    ]);
    for (const locale of ['en', 'zh-CN'])
      expect(Object.keys(terms(locale)).sort()).toEqual([...TERM_IDS].sort());
  });

  for (const locale of ['en', 'zh-CN'])
    it(`${locale}: every term has its word, its short text (at most 200 characters), a body, a source and review: draft`, () => {
      for (const id of TERM_IDS) {
        const t = terms(locale)[id] as Entry;
        expect(t.term?.trim(), `${locale} ${id} term`).toBeTruthy();
        expect(t.short?.trim(), `${locale} ${id} short`).toBeTruthy();
        expect((t.short as string).length, `${locale} ${id} short length`).toBeLessThanOrEqual(200);
        expect(t.body?.trim(), `${locale} ${id} body`).toBeTruthy();
        expect(t.sources?.length, `${locale} ${id} sources`).toBeGreaterThanOrEqual(1);
        expect(t.review, `${locale} ${id} review`).toMatchObject({
          status: 'draft',
          drafted_by: 'agent',
        });
      }
    });

  it('says nothing of the refused list in any file of the guide, in en, zh-CN and the zh-TW converted from zh-CN', () => {
    for (const file of files) {
      const text = read(file);
      expect(text.match(EN_REFUSED), `${file} (English words)`).toBeNull();
      if (file.endsWith('en.yaml')) continue;
      expect(text.match(ZH_REFUSED), `${file} (Chinese words)`).toBeNull();
      expect(toTraditional(text).match(ZH_REFUSED), `${file} as zh-TW`).toBeNull();
    }
  });

  it('has a scan that does catch a word of each kind (the check is not empty)', () => {
    for (const w of [
      'Rave',
      'bodygraph',
      'Incarnation',
      'Jovian Archive',
      'strategy',
      'signature',
      'not-self',
      'keynote',
      'Sacral',
      'Generator',
      'authority',
      'means',
      'gives',
      'good',
      'should',
      'the usual figure',
    ])
      expect(`a ${w} here`.match(EN_REFUSED), w).not.toBeNull();
    for (const w of ['人类图', '身体图', '脉轮', '生产者', '策略', '意味着', '好', '会', '你'])
      expect(`这是${w}。`.match(ZH_REFUSED), w).not.toBeNull();
    expect(toTraditional('这是人类图。').match(ZH_REFUSED)).not.toBeNull();
  });
});
