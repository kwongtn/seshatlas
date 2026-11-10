// The picture's data from the flow (M8.5 L6a, ADR-0097): one layer of one flow item, or one 流分/流秒 slice, as a `ResolvedLayer`, and the
// payload the M7 builder draws it from. The server sends the natal chart (`ZiweiFlow.natal`) and the layers; this puts the layer into
// `horoscope[period]` (byte-identical to what `ziweiFacts` gives, tested in core), appends the layer's 流耀 as extra 杂曜 to a COPY,
// and finds where each of the four 四化 stars sits (飞化). No iztro, no calendar: names, indexes and lookups (P2).
import type {
  FlowStar,
  Slice,
  ZiweiAstrolabe,
  ZiweiFlow,
  ZiweiFlowItem,
  ZiweiFlowLayer,
  ZiweiPalace,
  ZiweiPayload,
  ZiweiPeriod,
  ZiweiStar,
} from '@seshatlas/core';
import type { MutagenKind } from '@seshatlas/core/chartviz';
import { isSliceLayer, type LayerId, PERIOD_OF, type SliceLayerId } from './layers.js';

export const MUTAGEN_KINDS = ['lu', 'quan', 'ke', 'ji'] as const satisfies readonly MutagenKind[];

/** Where one of the layer's four 四化 stars sits in the natal chart. */
export interface Landing {
  kind: MutagenKind;
  /** The star's zh-CN name (its key). */
  star: string;
  /** The star's name in the payload language (what the picture and the table write). */
  name: string;
  /** Natal palace index (0 is 寅) holding the star; null when the chart lacks it. */
  palace: number | null;
  /** The star sits in the layer's own 命宫 palace (自化). */
  self: boolean;
}

/** A layer of a flow item or a slice, in one shape. */
export interface ResolvedLayer {
  id: LayerId;
  /** iztro's name for the layer (大限, 童限, 小限, 流年 ...), or the extension's. */
  name: string;
  /** Natal palace index (0 is 寅) the layer's 命宫 falls in. */
  index: number;
  /** The layer's stem and branch as zh-CN characters. */
  stem: string;
  branch: string;
  /** The same in the payload language (what the builder writes). */
  heavenlyStem: string;
  earthlyBranch: string;
  palaceNames: string[];
  palaceKeys: string[];
  /** The four 四化 stars, in the order 禄 权 科 忌, payload language. */
  mutagen: string[];
  /** 飞化 of the layer's stem: always four, in the order 禄 权 科 忌. */
  landings: Landing[];
  /** 流耀 per natal palace; none for the 小限 and for the slices (iztro's stop at the 流时). */
  stars: FlowStar[][] | undefined;
  nominalAge?: number;
  /** The span: RFC 3339 for a layer of the flow, clock readings (`YYYY-MM-DDTHH:mm:ss`) for a slice. */
  from: string;
  to: string;
  /** Slices only: the position in the parent. */
  ordinal?: number;
  count?: number;
}

export type Resolution =
  | { ok: true; layer: ResolvedLayer }
  /** A 大限 or 小限 that does not exist at the moment (before the birth year, after the last year the library lists), or a slice not given. */
  | { ok: false; phase: 'before_birth' | 'after_last' | 'unavailable' };

const starKey = (s: ZiweiStar) => s.key ?? s.name;
/** Every natal star of a palace: 主星, 辅星, 杂曜. */
export const natalStars = (p: ZiweiPalace): ZiweiStar[] => [
  ...p.majorStars,
  ...p.minorStars,
  ...p.adjectiveStars,
];

/** The natal palace holding a star (named in the payload language, or by its key); null when the chart lacks it. */
export function palaceOfStar(natal: ZiweiAstrolabe, name: string): number | null {
  const at = natal.palaces.findIndex((p) =>
    natalStars(p).some((s) => s.name === name || starKey(s) === name),
  );
  return at < 0 ? null : at;
}

export function landingsOf(natal: ZiweiAstrolabe, mutagen: string[], index: number): Landing[] {
  return MUTAGEN_KINDS.map((kind, n) => {
    const name = mutagen[n] ?? '';
    const palace = palaceOfStar(natal, name);
    const held = palace === null ? undefined : natal.palaces[palace];
    const star = held
      ? natalStars(held).find((s) => s.name === name || starKey(s) === name)
      : undefined;
    return { kind, star: star ? starKey(star) : name, name, palace, self: palace === index };
  });
}

function fromLayer(
  flow: ZiweiFlow,
  id: LayerId,
  l: ZiweiFlowLayer & { nominalAge?: number },
): ResolvedLayer {
  // The server's 飞化 is the authority for the six layers; a table without the stem gives none (then the lookup stands in).
  const landings: Landing[] = l.fly
    ? l.fly.fly.map((f, n) => ({
        kind: f.kind,
        star: f.star,
        name: l.mutagen[n] ?? f.star,
        palace: f.palace,
        self: f.self,
      }))
    : landingsOf(flow.natal, l.mutagen, l.index);
  return {
    id,
    name: l.name,
    index: l.index,
    stem: l.stem_key,
    branch: l.branch_key,
    heavenlyStem: l.heavenlyStem,
    earthlyBranch: l.earthlyBranch,
    palaceNames: l.palaceNames,
    palaceKeys: l.palaceKeys,
    mutagen: l.mutagen,
    landings,
    stars: l.stars,
    ...(l.nominalAge === undefined ? {} : { nominalAge: l.nominalAge }),
    from: l.from,
    to: l.to,
  };
}

/** The zh-CN keys of a slice's role names: the tables know the localized order, the natal chart the key of each role. */
function keysOfRoles(flow: ZiweiFlow, names: string[]): string[] {
  const { roles } = flow.slice_tables;
  const soul = flow.slice_tables.natal_ming ?? 0;
  return names.map((name) => {
    const k = roles.indexOf(name);
    return k < 0 ? '' : (flow.natal.palaces[(soul + k) % 12]?.key ?? '');
  });
}

function fromSlice(flow: ZiweiFlow, id: SliceLayerId, s: Slice, name: string): ResolvedLayer {
  return {
    id,
    name,
    index: s.index,
    stem: s.stem,
    branch: s.branch,
    heavenlyStem: s.stem,
    earthlyBranch: s.branch,
    palaceNames: s.palaceNames,
    palaceKeys: keysOfRoles(flow, s.palaceNames),
    mutagen: s.mutagen,
    landings: landingsOf(flow.natal, s.mutagen, s.index),
    stars: undefined,
    from: s.from,
    to: s.to,
    ordinal: s.ordinal,
    count: s.count,
  };
}

/** The layer `id` at the moment of `item`; a slice layer needs the slices `sliceAt` gave for that moment. */
export function resolveLayer(
  flow: ZiweiFlow,
  item: ZiweiFlowItem,
  id: LayerId,
  slices: readonly Slice[] | undefined,
  sliceName: (id: SliceLayerId) => string,
): Resolution {
  if (isSliceLayer(id)) {
    const s = slices?.find((x) => x.layer === id);
    return s
      ? { ok: true, layer: fromSlice(flow, id, s, sliceName(id)) }
      : { ok: false, phase: 'unavailable' };
  }
  const l = item[id];
  if (l.index === null) return { ok: false, phase: l.phase };
  return { ok: true, layer: fromLayer(flow, id, l as ZiweiFlowLayer & { nominalAge?: number }) };
}

/** A flowing star as the builder's star type. Only the fields the picture reads: name, kind, scope, brightness. */
const toStar = (s: FlowStar): ZiweiStar => ({
  name: s.name,
  type: s.type,
  scope: s.scope,
  ...(s.brightness === undefined ? {} : { brightness: s.brightness }),
});

/** A COPY of the natal chart with the layer's 流耀 appended to each palace's 杂曜 (the natal chart object is not touched). */
export function withFlowStars(
  natal: ZiweiAstrolabe,
  stars: FlowStar[][] | undefined,
): ZiweiAstrolabe {
  if (!stars) return natal;
  return {
    ...natal,
    palaces: natal.palaces.map((p, i) => ({
      ...p,
      adjectiveStars: [...p.adjectiveStars, ...(stars[i] ?? []).map(toStar)],
    })),
  };
}

const period = (r: ResolvedLayer): ZiweiPeriod => ({
  index: r.index,
  name: r.name,
  heavenlyStem: r.heavenlyStem,
  earthlyBranch: r.earthlyBranch,
  palaceNames: r.palaceNames,
  palaceKeys: r.palaceKeys,
  mutagen: r.mutagen,
  ...(r.nominalAge === undefined ? {} : { nominalAge: r.nominalAge }),
});

/**
 * The payload `buildZiweiScene` draws: the flow's head and natal chart, the layer in `horoscope[PERIOD_OF[layer]]`, and (when asked) the
 * layer's 流耀 appended as 杂曜. `layer` null: the natal chart alone (a layer that does not exist). The builder reads `as_of` nowhere, so
 * none is made up; the cast says so.
 */
export function scenePayload(
  flow: ZiweiFlow,
  item: ZiweiFlowItem,
  layer: ResolvedLayer | null,
  flowingStars = true,
): ZiweiPayload {
  const { as_of_tz: _zone, ...options } = flow.options;
  const horoscope: Record<string, unknown> = {
    lunarDate: item.lunarDate,
    solarDate: item.solarDate,
  };
  if (layer) horoscope[PERIOD_OF[layer.id]] = period(layer);
  return {
    library: flow.library,
    options,
    birth: flow.birth,
    gender_used: flow.gender_used,
    astrolabe: flowingStars && layer ? withFlowStars(flow.natal, layer.stars) : flow.natal,
    horoscope,
    mutagen_table: flow.mutagen_table,
    ...(flow.chart_data ? { chart_data: flow.chart_data } : {}),
  } as unknown as ZiweiPayload;
}
