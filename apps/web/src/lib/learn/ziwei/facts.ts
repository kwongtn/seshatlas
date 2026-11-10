// The text twin of a layer's picture (plan 5.2, 7): every fact the picture shows, as rows. Pure, from the same `ResolvedLayer` and the
// same natal chart the picture is drawn from, so the two cannot differ (a test reads the picture's scene and compares). Names, indexes and
// 干支 only (P2): which role a palace has in the layer, which stars it holds, which 四化 star lands where. Nothing says what it means.
import type { ZiweiFlow } from '@seshatlas/core';
import type { MutagenKind } from '@seshatlas/core/chartviz';
import { type Landing, natalStars, type ResolvedLayer } from './payload.js';

export interface HuaMark {
  /** The arrow number 1 to 4 (禄 权 科 忌). */
  n: number;
  kind: MutagenKind;
  /** The star carrying the 四化 (payload language). */
  star: string;
}

export interface PalaceFact {
  /** Natal palace index (0 is 寅). */
  index: number;
  /** The palace's natal 干支. */
  ganzhi: string;
  /** The role the palace has in the NATAL chart, and the one it has in the layer. */
  natalRole: string;
  role: string;
  /** The layer's 命宫 palace: where the arrows start. */
  origin: boolean;
  /** 主星, 辅星 and 杂曜 of the natal chart, and the layer's 流耀 appended to them in the picture. */
  stars: string[];
  flowing: string[];
  /** The 四化 of the layer that land in this palace. */
  hua: HuaMark[];
}

export interface ArrowFact {
  n: number;
  kind: MutagenKind;
  star: string;
  /** The palace the arrow starts from (the layer's 命宫) and the one it ends in; null when the chart lacks the star. */
  from: { index: number; ganzhi: string; role: string };
  to: { index: number; ganzhi: string; role: string } | null;
  self: boolean;
}

export interface LayerFacts {
  /** One row per palace, in the order of the layer's own roles (命宫 first). */
  palaces: PalaceFact[];
  arrows: ArrowFact[];
}

export function layerFacts(flow: ZiweiFlow, layer: ResolvedLayer): LayerFacts {
  const natal = flow.natal;
  const order = flow.slice_tables.roles;
  const where = (i: number) => {
    const p = natal.palaces[i];
    return {
      index: i,
      ganzhi: `${p?.heavenlyStem ?? ''}${p?.earthlyBranch ?? ''}`,
      role: layer.palaceNames[i] ?? '',
    };
  };
  const marks = (i: number): HuaMark[] =>
    layer.landings
      .map((l: Landing, k) => ({ l, k }))
      .filter(({ l }) => l.palace === i)
      .map(({ l, k }) => ({ n: k + 1, kind: l.kind, star: l.name }));
  const palaces = natal.palaces
    .map(
      (p, i): PalaceFact => ({
        index: i,
        ganzhi: `${p.heavenlyStem}${p.earthlyBranch}`,
        natalRole: p.name,
        role: layer.palaceNames[i] ?? '',
        origin: i === layer.index,
        stars: natalStars(p).map((s) => s.name),
        flowing: (layer.stars?.[i] ?? []).map((s) => s.name),
        hua: marks(i),
      }),
    )
    .sort((a, b) => {
      const ra = order.indexOf(a.role);
      const rb = order.indexOf(b.role);
      return (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb) || a.index - b.index;
    });
  const arrows = layer.landings.map(
    (l, k): ArrowFact => ({
      n: k + 1,
      kind: l.kind,
      star: l.name,
      from: where(layer.index),
      to: l.palace === null ? null : where(l.palace),
      self: l.self,
    }),
  );
  return { palaces, arrows };
}
