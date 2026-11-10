// 流分 and 流秒 in the browser (plan 5.4, 6.3): derived with the pure core function `sliceAt` from the 流时 item and the response's
// `slice_tables`; the server is never asked. An EXTENSION BY ANALOGY, with no classical source, said wherever it is shown. The rule is
// clock-only: it takes no place, no sunrise and no latitude, and it reads the same civil clock the 流时 items are read on. There is no
// slice arithmetic here: where a slice starts and ends comes from `sliceAt`, and a move to another slice follows its `from` and `to`.
import {
  DEFAULT_SLICE_RULE,
  epochMs,
  type Slice,
  type SliceRule,
  sliceAt,
  toOffsetTimestamp,
  type ZiweiFlow,
  type ZiweiFlowItem,
} from '@seshatlas/core';
import type { SliceLayerId } from './layers.js';

export const SLICE_RULE: SliceRule = DEFAULT_SLICE_RULE;
export const SLICE_IDS: Record<SliceLayerId, string> = { liu_fen: 'liu_fen', liu_miao: 'liu_miao' };

/** The civil clock reading (`YYYY-MM-DDTHH:mm:ss`) of an instant in a zone. */
export const clockOf = (ms: number, tz: string): string => toOffsetTimestamp(ms, tz).slice(0, 19);

/** The 流分 and 流秒 holding the instant, or undefined when the instant is outside the item's 时辰 (the item is not the one for it). */
export function slicesAt(
  flow: ZiweiFlow,
  item: ZiweiFlowItem,
  ms: number,
  tz: string,
): Slice[] | undefined {
  try {
    return sliceAt(
      {
        clock: clockOf(ms, tz),
        start: item.hourly.shichen.from_clock,
        index: item.hourly.index,
        stem: item.hourly.stem_key,
      },
      flow.slice_tables,
      SLICE_RULE,
    );
  } catch {
    return undefined;
  }
}

const layerAt = (slices: readonly Slice[], layer: SliceLayerId) =>
  slices.find((s) => s.layer === layer);

/**
 * The instant at which slice `ordinal` of `layer` begins inside the parent that holds `ms`, found only by asking `sliceAt` for the slice
 * that starts where the previous one ends. Undefined when the ordinal is not in the parent. A difference of two clock readings is the
 * elapsed time unless the clock itself jumps inside the 时辰 (a daylight-saving change at night): the rule is clock-only, and says so.
 */
export function startOfSlice(
  flow: ZiweiFlow,
  item: ZiweiFlowItem,
  ms: number,
  tz: string,
  layer: SliceLayerId,
  ordinal: number,
): number | undefined {
  const now = slicesAt(flow, item, ms, tz);
  const here = now && layerAt(now, layer);
  if (!now || !here || ordinal < 0 || ordinal >= here.count) return undefined;
  const parentStart =
    layer === 'liu_fen' ? item.hourly.shichen.from_clock : (layerAt(now, 'liu_fen')?.from ?? '');
  const at = (reading: string) => {
    const s = sliceAt(
      {
        clock: reading,
        start: item.hourly.shichen.from_clock,
        index: item.hourly.index,
        stem: item.hourly.stem_key,
      },
      flow.slice_tables,
      SLICE_RULE,
    );
    return layerAt(s, layer);
  };
  let cur = at(parentStart);
  for (let k = 0; cur && k < ordinal; k++) cur = at(cur.to);
  if (!cur) return undefined;
  return ms + (epochMs(`${cur.from}Z`) - epochMs(`${clockOf(ms, tz)}Z`));
}
