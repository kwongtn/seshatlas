// The pictures of the 八字 stack (plan 5.2), made from the M7.3 pillars builder and nothing else (ADR-0096: A9 is not adopted). The
// natal picture is the builder's own: four pillars and the 大运 strip with the current cycle marked, without the element bars and the foot.
// The flowing pillars are the same builder fed the layers' pillars in its four slots, then: the slots not used are dropped, every key
// moves to the `learn.bz.flow.*` namespace (the builders emit no `learn.*` key, ADR-0096 A10), the terms are dropped (a flow column is not
// the "year pillar" of the glossary), and the heavy 日主 frame the builder puts on its third slot is reset. Pure: no Svelte, no clock.
import type { BaziFlow, BaziFlowItem, BaziPayload, BaziPillar } from '@seshatlas/core';
import {
  type BaziStrings,
  buildBaziPillarsScene,
  type Layer,
  makeScene,
  type Scene,
  type SceneNode,
  walkNodes,
} from '@seshatlas/core/chartviz';
import type { FlowColumn } from './layers.js';

export interface PictureWords {
  /** The builder's words (the chart language's); the flow columns' names replace its four position names. */
  strings: BaziStrings;
  /** `zh-CN`, `zh-TW` or `en`: the characters and the glosses of the scene. */
  language: string;
  /** The calculation's own characters in the chart language. */
  zh: (s: string) => string;
  /** The column heads of the flowing pillars. */
  names: Record<FlowColumn, string>;
  natal: { title: string; desc: string };
  flow: { title: string; desc: string };
}

const SLOTS = ['year', 'month', 'day', 'hour'] as const;
type Slot = (typeof SLOTS)[number];
const ZERO = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 } as const;
const FIELD = {
  liunian: 'liu_nian',
  liuyue: 'liu_yue',
  liuri: 'liu_ri',
  liushi: 'liu_shi',
} as const;

/** The pillar a flow column shows (小运 may be missing). */
export function pillarOf(item: BaziFlowItem, column: FlowColumn): BaziPillar | null {
  return column === 'xiaoyun' ? item.xiao_yun : item[FIELD[column]];
}

function payloadOf(
  head: BaziFlow,
  item: BaziFlowItem,
  pillars: BaziPayload['pillars'],
  cycles: boolean,
): BaziPayload {
  const { as_of_tz: _zone, ...options } = head.options;
  const { approximate: _approx, ...yun } = head.da_yun;
  return {
    library: head.library,
    options: { ...options, as_of: item.at },
    birth: {
      local: head.birth.local,
      tz: head.birth.tz,
      time_known: head.birth.time_known === 'exact' ? 'exact' : 'approximate',
      approximate_time: head.birth.approximate_time,
    },
    gender_used: head.gender_used,
    pillars,
    day_master: head.day_master,
    element_counts: { visible: { ...ZERO }, with_hidden_stems: { ...ZERO } },
    da_yun: cycles ? yun : { ...yun, cycles: [] },
    liu_nian: {
      year: item.liu_nian.year,
      ganzhi: item.liu_nian.ganzhi,
      ten_god_stem: item.liu_nian.ten_god_stem,
      age: item.liu_nian.age,
      da_yun_index: item.liu_nian.da_yun_index,
    },
  };
}

type Visit = (n: SceneNode, above: readonly string[]) => SceneNode | null;

/** The nodes of a layer, children included, rebuilt through `f` (return null to drop one); `above` holds the keys of the groups around a node. */
function mapNodes(
  nodes: readonly SceneNode[],
  f: Visit,
  above: readonly string[] = [],
): SceneNode[] {
  const out: SceneNode[] = [];
  for (const n of nodes) {
    const m = f(n, above);
    if (!m) continue;
    out.push(m.type === 'g' ? { ...m, children: mapNodes(m.children, f, [...above, n.key]) } : m);
  }
  return out;
}

/** The lowest edge of the cells and frames drawn, so the picture can end under them. */
function bottomOf(layers: readonly Layer[]): number {
  let bottom = 0;
  for (const n of walkNodes(layers))
    if (n.type === 'rect' && n.role !== 'background') bottom = Math.max(bottom, n.y + n.h);
  return bottom;
}

function assemble(
  built: Scene,
  keep: readonly string[],
  f: Visit,
  text: { title: string; desc: string },
): Scene {
  const layers: Layer[] = built.layers
    .filter((l) => keep.includes(l.name))
    .map((l) => ({ ...l, nodes: mapNodes(l.nodes, f) }));
  const height = Math.ceil(bottomOf(layers)) + 16;
  const sized = layers.map((l) =>
    l.name === 'background'
      ? { ...l, nodes: l.nodes.map((n) => (n.type === 'rect' ? { ...n, h: height } : n)) }
      : l,
  );
  return makeScene({
    width: built.width,
    height,
    title: text.title,
    desc: text.desc,
    density: built.density,
    layers: sized,
  });
}

const FACTS_SEP = (words: PictureWords) => words.strings.sep;

/** The natal picture: the four pillars (the hour pillar only with a birth time) and the 大运 strip, the current cycle marked. */
export function natalScene(head: BaziFlow, item: BaziFlowItem, words: PictureWords): Scene | null {
  const { year, month, day, hour } = head.pillars;
  const built = buildBaziPillarsScene(
    payloadOf(head, item, { year, month, day, hour: hour ?? day }, true),
    {
      strings: words.strings,
      language: words.language,
      density: 'labelled',
    },
  );
  if (!built) return null;
  const sep = FACTS_SEP(words);
  const shown = hour ? SLOTS : SLOTS.slice(0, 3);
  const facts = shown
    .map((k) => `${words.strings.positions[k]} ${words.zh((head.pillars[k] as BaziPillar).ganzhi)}`)
    .join(sep);
  const cycles = head.da_yun.cycles.map((c) => words.zh(c.ganzhi)).join(sep);
  return assemble(
    built,
    ['background', 'pillars', 'cycles'],
    (n) =>
      n.key.startsWith('bazi.foot.') || (!hour && n.key.startsWith('bazi.pillar.hour')) ? null : n,
    {
      title: words.natal.title,
      desc: `${words.natal.desc} ${facts}. ${words.strings.luck}: ${cycles}.`,
    },
  );
}

/** The key of a flow column's node (the group), and of the parts under it: `learn.bz.flow.<column>`, `learn.bz.flow.<column>.stem`. */
export const flowKey = (column: FlowColumn) => `learn.bz.flow.${column}`;

/** The flowing pillars of the columns, side by side from the left; null when there are none (the 大运 layer) or the 小运 is missing. */
export function flowScene(
  head: BaziFlow,
  item: BaziFlowItem,
  columns: readonly FlowColumn[],
  words: PictureWords,
): Scene | null {
  const pillars = columns.map((c) => pillarOf(item, c));
  const first = pillars[0];
  if (!first || pillars.some((p) => p === null)) return null;
  const slot = (i: number): BaziPillar => (pillars[i] ?? first) as BaziPillar;
  const strings: BaziStrings = {
    ...words.strings,
    positions: {
      year: words.names[columns[0] as FlowColumn],
      month: words.names[columns[1] ?? (columns[0] as FlowColumn)],
      day: words.names[columns[2] ?? (columns[0] as FlowColumn)],
      hour: words.names[columns[3] ?? (columns[0] as FlowColumn)],
    },
  };
  const built = buildBaziPillarsScene(
    payloadOf(head, item, { year: slot(0), month: slot(1), day: slot(2), hour: slot(3) }, false),
    { strings, language: words.language, density: 'labelled' },
  );
  if (!built) return null;
  const columnOf = (k: string): FlowColumn | undefined => columns[SLOTS.indexOf(k as Slot)];
  const rekey = (key: string): string => {
    const m = /^bazi\.pillar\.(year|month|day|hour)(.*)$/s.exec(key);
    if (m) {
      const c = columnOf(m[1] as string);
      return c ? `${flowKey(c)}${m[2]}` : `learn.bz.flow.unused.${m[1]}${m[2]}`;
    }
    return key.replace(/^bazi\./, 'learn.bz.flow.');
  };
  const f: Visit = (n, above) => {
    if (n.key.startsWith('bazi.foot.')) return null;
    const m = /^bazi\.pillar\.(year|month|day|hour)(?:\.|$)/.exec(n.key);
    if (m && !columnOf(m[1] as string)) return null;
    // The third slot is the builder's 日主 column: a heavy frame, a bold head. A flow column is not one.
    let out: SceneNode = n;
    if (n.key === 'bazi.pillar.day' || above.includes('bazi.pillar.day')) {
      if (out.type === 'rect' && out.key === 'bazi.pillar.day.frame')
        out = { ...out, tone: 'line.strong', fill: 'face', width: 1 };
      else if (out.type === 'text') {
        const { weight: _w, ...rest } = out;
        out = out.key === 'bazi.pillar.day.name' ? { ...rest, tone: 'muted' } : rest;
      }
    }
    const { term: _term, ...bare } = out;
    return {
      ...bare,
      key: rekey(n.key),
      ...(n.links ? { links: n.links.map(rekey) } : {}),
    } as SceneNode;
  };
  const shown = columns.map(
    (c) => `${words.names[c]} ${words.zh((pillarOf(item, c) as BaziPillar).ganzhi)}`,
  );
  return assemble(built, ['background', 'pillars'], f, {
    title: words.flow.title,
    desc: `${words.flow.desc} ${shown.join(words.strings.sep)}.`,
  });
}
