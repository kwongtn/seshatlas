// The 紫微 payload of one window's flow, as the chart page's picture reads it: the natal chart and ALL six periods read at the first item,
// like the server's `ziweiFacts` payload (`ZiweiChart` reads decadal, age, yearly, monthly and daily; a payload with only the natal chart
// throws). Built from the learners' own `scenePayload` and `resolveLayer`, so no period is worked out here.
import type { ZiweiFlow, ZiweiPayload } from '@seshatlas/core';
import { FLOW_LAYERS } from '../../learn/ziwei/layers.js';
import { resolveLayer, scenePayload } from '../../learn/ziwei/payload.js';

/** Null when the flow has no item, or a period does not exist at the moment (the chart is then left out, not drawn half). */
export function ziweiPayload(flow: ZiweiFlow): ZiweiPayload | null {
  const item = flow.items[0];
  if (!item) return null;
  const payload = scenePayload(flow, item, null, false);
  for (const id of FLOW_LAYERS) {
    const r = resolveLayer(flow, item, id, undefined, () => id);
    if (!r.ok) return null;
    Object.assign(payload.horoscope, scenePayload(flow, item, r.layer, false).horoscope);
  }
  return payload;
}
