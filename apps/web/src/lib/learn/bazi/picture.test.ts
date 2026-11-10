// The pictures of the 八字 stack and their twin (M8.5 L6b): the table equals the picture; goldens at a fixed state for the natal picture (with a
// birth time and without) and for each layer's flowing pillars; and the key snapshot (ADR-0096 A10 as a RULE): the stable scene keys a lesson
// will point at cannot change silently.
//
// The rule for lesson keys: a lesson names a mark by the key the M7 builder already gives it (`bazi.pillar.day`, `bazi.pillar.day.stem`,
// `bazi.dayun.3`, `bazi.god.偏印` ...) or by a key of the lab (`learn.bz.flow.liuri.stem`). The namespace `learn.*` is reserved for the nodes a lab
// adds itself and no builder emits it (a test below). Renaming a builder key changes the snapshot file, and that diff is the warning.
import { join } from 'node:path';
import { type BaziFlow, type BaziFlowItem, elementIn, epochMs, tenGodIn } from '@seshatlas/core';
import {
  BAZI_STRINGS_EN,
  buildBaziPillarsScene,
  type Scene,
  type SceneNode,
  sceneKeys,
  sceneToSvg,
  walkNodes,
} from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import en from '../../i18n/en/learn.js';
import { type FactWords, NATAL, type PillarFact, stackFacts } from './facts.js';
import { COLUMNS_OF, type FlowColumn, LAYER_IDS, type LayerId } from './layers.js';
import { flowKey, flowScene, natalScene, type PictureWords } from './picture.js';
import { realFlow, sampleBody } from './test-data.js';

const GOLDEN = join(import.meta.dirname, '../../../../../../fixtures/charts/golden');
const AT = epochMs('2026-11-10T20:15:00+08:00');

const words: PictureWords = {
  strings: { ...BAZI_STRINGS_EN },
  language: 'zh-CN',
  zh: (s) => s,
  names: {
    xiaoyun: en['learn.bz.col.xiaoyun'],
    liunian: en['learn.bz.col.liunian'],
    liuyue: en['learn.bz.col.liuyue'],
    liuri: en['learn.bz.col.liuri'],
    liushi: en['learn.bz.col.liushi'],
  },
  natal: { title: en['learn.bz.fig.natalTitle'], desc: en['learn.bz.fig.natalDesc'] },
  flow: { title: en['learn.bz.fig.flowTitle'], desc: en['learn.bz.fig.flowDesc'] },
};
const factWords: FactWords = {
  zh: (s) => s,
  god: (s) => tenGodIn(s, 'zh-CN'),
  elem: (e) => elementIn(e, 'zh-CN'),
};
// With 纳音 and 十二长生 on, so the extra rows are drawn and listed.
const OPTS = { show_nayin: true, show_twelve_stages: true } as const;
const flow = realFlow([AT], 'Asia/Shanghai', sampleBody(), OPTS);
const item = flow.items[0] as BaziFlowItem;
const noTime = realFlow([AT], 'Asia/Shanghai', sampleBody({ time: undefined }), OPTS);
const noTimeItem = noTime.items[0] as BaziFlowItem;

function nodesOf(scene: Scene): SceneNode[] {
  return [...walkNodes(scene.layers)];
}
/** key -> text of every text node. */
function texts(scene: Scene): Map<string, string> {
  const out = new Map<string, string>();
  for (const n of nodesOf(scene)) if (n.type === 'text') out.set(n.key, n.text);
  return out;
}
const scenes = (head: BaziFlow, it: BaziFlowItem, layer: LayerId) => ({
  natal: natalScene(head, it, words) as Scene,
  flow: flowScene(head, it, COLUMNS_OF[layer], words),
  facts: stackFacts(head, it, layer, factWords),
});

describe('the table equals the picture', () => {
  /** What the picture says of one pillar column: its characters, 十神, 藏干 with their 十神, 纳音 and 十二长生. */
  function column(text: Map<string, string>, key: string, fact: PillarFact) {
    const hidden = fact.hidden.map((_, i) => text.get(`${key}.hidden.${i}.char`));
    return {
      stem: text.get(`${key}.stem.char`),
      branch: text.get(`${key}.branch.char`),
      hidden,
      nayin: text.get(`${key}.nayin`) ?? '',
      stage: text.get(`${key}.twelve_stage`) ?? '',
    };
  }
  for (const layer of LAYER_IDS) {
    it(`${layer}: every natal pillar, every cycle and every flowing pillar of the table is in the picture, and nothing else`, () => {
      const { natal, flow: flowPic, facts } = scenes(flow, item, layer);
      const nt = texts(natal);
      // natal pillars
      expect(facts.natal.map((p) => p.id)).toEqual([...NATAL]);
      for (const p of facts.natal) {
        const c = column(nt, `bazi.pillar.${p.id}`, p);
        expect(`${c.stem}${c.branch}`, `${p.id} 干支`).toBe(p.ganzhi);
        expect(c.hidden, `${p.id} 藏干`).toEqual(p.hidden.map((h) => h.stem));
        expect(c.nayin, `${p.id} 纳音`).toBe(p.nayin);
        expect(c.stage, `${p.id} 十二长生`).toBe(p.stage);
      }
      // the 大运 strip
      expect(facts.cycles).toHaveLength(10);
      for (const c of facts.cycles) {
        expect(nt.get(`bazi.dayun.${c.index}.ganzhi`), `cycle ${c.index}`).toBe(c.ganzhi);
        expect(nt.get(`bazi.dayun.${c.index}.years`)).toBe(c.years);
        expect(nt.get(`bazi.dayun.${c.index}.age`)).toContain(c.ages);
        expect(nt.has(`bazi.dayun.${c.index}.now`), `current ${c.index}`).toBe(c.current);
      }
      expect(facts.cycles.filter((c) => c.current)).toHaveLength(1);
      // the flowing pillars: the picture has exactly the columns of the table
      const columns = COLUMNS_OF[layer];
      if (columns.length === 0) {
        expect(flowPic).toBeNull();
        expect(facts.flow).toEqual([]);
        return;
      }
      expect(flowPic).not.toBeNull();
      const ft = texts(flowPic as Scene);
      expect(facts.flow.map((p) => p.id)).toEqual(columns);
      const drawn = nodesOf(flowPic as Scene)
        .filter((n) => n.type === 'g' && /^learn\.bz\.flow\.[a-z]+$/.test(n.key))
        .map((n) => n.key);
      expect(drawn).toEqual(columns.map(flowKey));
      for (const p of facts.flow) {
        const c = column(ft, flowKey(p.id as FlowColumn), p);
        expect(`${c.stem}${c.branch}`, `${p.id} 干支`).toBe(p.ganzhi);
        expect(c.hidden, `${p.id} 藏干`).toEqual(p.hidden.map((h) => h.stem));
        expect(c.nayin, `${p.id} 纳音`).toBe(p.nayin);
        expect(c.stage, `${p.id} 十二长生`).toBe(p.stage);
        // the 十神 of the stem and of each hidden stem are nodes of the picture
        const gods = nodesOf(flowPic as Scene)
          .filter((n) => n.type === 'g' && n.key.startsWith('learn.bz.flow.god.'))
          .map((g) => g.label);
        expect(gods).toContain(p.god);
        for (const h of p.hidden) if (h.god) expect(gods).toContain(h.god);
        // a span for the table: from and to are the server's, in the zone the layers are read on
        expect(p.from).toMatch(/\+08:00$/);
        expect(p.to).toMatch(/\+08:00$/);
      }
    });
  }

  it('the natal pillars, the cycle that holds the instant and the flowing pillars agree with the answer they came from', () => {
    const facts = stackFacts(flow, item, 'liushi', factWords);
    expect(facts.flow.map((p) => p.ganzhi)).toEqual([
      item.liu_nian.ganzhi,
      item.liu_yue.ganzhi,
      item.liu_ri.ganzhi,
      item.liu_shi.ganzhi,
    ]);
    expect(facts.flow.map((p) => p.god)).toEqual([
      item.liu_nian.ten_god_stem,
      item.liu_yue.ten_god_stem,
      item.liu_ri.ten_god_stem,
      item.liu_shi.ten_god_stem,
    ]);
    expect(facts.cycles.findIndex((c) => c.current)).toBe(item.da_yun.index);
    expect(facts.cycleSpan).toEqual({ from: item.da_yun.from, to: item.da_yun.to });
    expect(facts.forward).toBe(flow.da_yun.forward);
    expect(facts.startDate).toBe(flow.da_yun.start_date);
    expect(facts.approximate).toBe(false);
    // the 小运 is a column of its own layer
    const xy = stackFacts(flow, item, 'xiaoyun', factWords);
    expect(xy.flow.map((p) => p.id)).toEqual(['xiaoyun']);
    expect(xy.flow[0]?.ganzhi).toBe(item.xiao_yun?.ganzhi);
  });

  it('without a birth time there is no hour pillar in the table or the picture, and the 起运 is approximate', () => {
    const { natal, facts } = scenes(noTime, noTimeItem, 'liuri');
    expect(facts.natal.map((p) => p.id)).toEqual(['year', 'month', 'day']);
    expect(facts.hourMissing).toBe(true);
    expect(facts.vary).toBeInstanceOf(Array);
    expect(facts.approximate).toBe(true);
    const keys = sceneKeys(natal);
    expect(keys.some((k) => k.startsWith('bazi.pillar.hour'))).toBe(false);
    expect(keys).toContain('bazi.pillar.day');
    // no fact of a pillar that was not asked for is in the description either
    expect(natal.desc).not.toContain('Hour');
    // a 小运 needs a time
    expect(noTimeItem.xiao_yun).toBeNull();
    expect(flowScene(noTime, noTimeItem, COLUMNS_OF.xiaoyun, words)).toBeNull();
  });
});

describe('the flowing pillars are not the natal ones', () => {
  const { flow: pic } = scenes(flow, item, 'liushi');
  const nodes = nodesOf(pic as Scene);
  it('every key is in the lab’s namespace; the builder’s keys are not', () => {
    const keys = sceneKeys(pic as Scene);
    expect(keys.length).toBeGreaterThan(40);
    for (const k of keys) expect(k.startsWith('learn.bz.flow.'), k).toBe(true);
    for (const n of nodes)
      for (const l of n.links ?? []) expect(l.startsWith('learn.bz.flow.'), l).toBe(true);
  });
  it('carries no glossary term: a flow column is not the year pillar of the glossary', () => {
    for (const n of nodes) expect(n.term, n.key).toBeUndefined();
  });
  it('has no 日主 frame: the third column is drawn like the others', () => {
    const frames = nodes.filter((n) => n.type === 'rect' && n.key.endsWith('.frame'));
    expect(frames).toHaveLength(4);
    for (const f of frames) {
      if (f.type !== 'rect') continue;
      expect(f.width, f.key).toBe(1);
      expect(f.tone, f.key).toBe('line.strong');
    }
    for (const n of nodes) if (n.type === 'text') expect(n.weight, n.key).toBeUndefined();
  });
  it('shows the column heads of the layers, in order, and the row labels once', () => {
    const t = texts(pic as Scene);
    expect(
      ['liunian', 'liuyue', 'liuri', 'liushi'].map((c) => t.get(`learn.bz.flow.${c}.name`)),
    ).toEqual([
      en['learn.bz.col.liunian'],
      en['learn.bz.col.liuyue'],
      en['learn.bz.col.liuri'],
      en['learn.bz.col.liushi'],
    ]);
    expect(t.get('learn.bz.flow.row.god')).toBeTruthy();
  });
  it('the stack grows downwards: 流月 has two columns, 流年 one, the 小运 one of its own, the 大运 none', () => {
    const cols = (layer: LayerId) =>
      sceneKeys(scenes(flow, item, layer).flow ?? { layers: [] }).filter(
        (k) => /^learn\.bz\.flow\.[a-z]+$/.test(k) && k !== 'learn.bz.flow.background',
      );
    expect(cols('liunian')).toEqual(['learn.bz.flow.liunian']);
    expect(cols('liuyue')).toEqual(['learn.bz.flow.liunian', 'learn.bz.flow.liuyue']);
    expect(cols('xiaoyun')).toEqual(['learn.bz.flow.xiaoyun']);
    expect(cols('dayun')).toEqual([]);
  });
  it('the picture ends under its last frame', () => {
    const s = scenes(flow, item, 'liunian').flow as Scene;
    const bottom = Math.max(
      ...nodesOf(s).flatMap((n) =>
        n.type === 'rect' && n.role !== 'background' ? [n.y + n.h] : [],
      ),
    );
    expect(s.height).toBe(Math.ceil(bottom) + 16);
  });
});

describe('golden files: the natal picture, and the flowing pillars of each layer', () => {
  it('natal, with a birth time', async () => {
    const svg = sceneToSvg(natalScene(flow, item, words) as Scene, {
      mode: 'file',
      theme: 'light',
    });
    await expect(svg).toMatchFileSnapshot(join(GOLDEN, 'm85-bazi-natal.light.svg'));
  });
  it('natal, without a birth time: three pillars', async () => {
    const svg = sceneToSvg(natalScene(noTime, noTimeItem, words) as Scene, {
      mode: 'file',
      theme: 'light',
    });
    await expect(svg).toMatchFileSnapshot(join(GOLDEN, 'm85-bazi-natal-no-time.light.svg'));
  });
  for (const layer of LAYER_IDS.filter((l) => l !== 'dayun')) {
    it(`${layer}`, async () => {
      const { flow: pic } = scenes(flow, item, layer);
      const svg = sceneToSvg(pic as Scene, { mode: 'file', theme: 'light' });
      await expect(svg).toMatchFileSnapshot(join(GOLDEN, `m85-bazi-${layer}.light.svg`));
      // Same input, same bytes.
      expect(scenes(flow, item, layer).flow).toEqual(pic);
    });
  }
  for (const layer of LAYER_IDS) {
    it(`${layer}: the table twin as text`, async () => {
      const { facts } = scenes(flow, item, layer);
      const row = (p: PillarFact) =>
        `${p.id} | ${p.ganzhi} | ${p.god} | ${p.hidden.map((h) => `${h.stem}${h.god ? ` ${h.god}` : ''}`).join('、')} | ${p.elements} | ${p.nayin} | ${p.stage}${p.from ? ` | ${p.from} | ${p.to}` : ''}`;
      const lines = [
        `layer ${layer}`,
        `起运: ${facts.forward ? 'forward' : 'backward'}, age ${facts.startAge}, ${facts.start.years}y ${facts.start.months}m ${facts.start.days}d ${facts.start.hours}h, ${facts.startDate}${facts.approximate ? ' (approximate)' : ''}`,
        'natal',
        ...facts.natal.map(row),
        'cycles',
        ...facts.cycles.map(
          (c) =>
            `${c.index + 1}${c.current ? ' *' : ''} | ${c.ganzhi} | ${c.god} | ${c.ages} | ${c.years}`,
        ),
        `cycle span: ${facts.cycleSpan ? `${facts.cycleSpan.from} -> ${facts.cycleSpan.to}` : (facts.phase ?? 'none')}`,
        'flow',
        ...facts.flow.map(row),
      ];
      await expect(`${lines.join('\n')}\n`).toMatchFileSnapshot(
        join(GOLDEN, `m85-bazi-${layer}.table.txt`),
      );
    });
  }
});

describe('the key snapshot (A10 as a rule)', () => {
  it('the scene keys of the stack’s layers are the lessons’ vocabulary: a rename shows up as a diff of this file', async () => {
    const natal = natalScene(flow, item, words) as Scene;
    const noHour = natalScene(noTime, noTimeItem, words) as Scene;
    const part = (title: string, s: Scene | null) => [
      `# ${title}`,
      ...(s ? [...sceneKeys(s)].sort() : ['(none)']),
    ];
    const lines = [
      ...part('natal, with a birth time', natal),
      ...part('natal, without a birth time', noHour),
      ...LAYER_IDS.flatMap((l) => part(`flowing pillars, layer ${l}`, scenes(flow, item, l).flow)),
    ];
    await expect(`${lines.join('\n')}\n`).toMatchFileSnapshot(join(GOLDEN, 'm85-bazi-keys.txt'));
  });

  it('no builder emits a key of the reserved `learn.*` namespace; the lab’s nodes all do', () => {
    const builder = buildBaziPillarsScene(
      {
        ...(JSON.parse(JSON.stringify(flow)) as BaziFlow),
        pillars: { ...flow.pillars, hour: flow.pillars.hour ?? flow.pillars.day },
        element_counts: { visible: {} as never, with_hidden_stems: {} as never },
        liu_nian: { ...item.liu_nian },
      } as never,
      { strings: BAZI_STRINGS_EN },
    );
    for (const k of sceneKeys(builder as Scene)) expect(k.startsWith('learn.'), k).toBe(false);
    for (const k of sceneKeys(natalScene(flow, item, words) as Scene))
      expect(k.startsWith('learn.'), k).toBe(false);
  });
});
