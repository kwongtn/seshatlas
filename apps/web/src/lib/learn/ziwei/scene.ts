// The picture of a layer: the M7 builder fed the payload of `scenePayload`, with the layer's own name in the centre heading (a 童限 or a
// 流分 is not a 大限 or a 流时). The builder and its strings are the chart page's own (`scene-words.ts`), so the two pictures cannot drift.

import type { ZiweiPayload } from '@seshatlas/core';
import { buildZiweiScene, type Scene, type ZiweiPeriodName } from '@seshatlas/core/chartviz';
import { type Translate, ziweiSceneSource, ziweiStrings } from '../../charts/scene-words.js';

export function stackScene(
  payload: ZiweiPayload,
  period: ZiweiPeriodName,
  heading: string | undefined,
  t: Translate,
  chartEnglish: boolean,
): Scene | null {
  try {
    const strings = ziweiStrings(t, chartEnglish, payload.options.language);
    return buildZiweiScene(ziweiSceneSource(payload, t), {
      strings:
        heading && period !== 'natal'
          ? { ...strings, periods: { ...strings.periods, [period]: heading } }
          : strings,
      period,
      layout: 'horizontal',
      showGods: false,
    });
  } catch {
    return null;
  }
}
