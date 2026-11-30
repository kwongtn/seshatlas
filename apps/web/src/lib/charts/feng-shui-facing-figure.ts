// The pure parts of the Feng Shui facing ring (MM.D, wave 3): the 24 mountains as marks (each span's exact shape and the box round it),
// and the arrow keys over them in the order of the circle. No DOM and no i18n module: the words are core's own table and the names come
// from the payload, so a mark says what its row says (names and numbers only, P2).
import {
  compassPoint,
  FENG_SHUI_FACING_RING,
  FENG_SHUI_MOUNTAINS,
  type FengShuiOrientation,
  fengShuiMountainKey,
  fengShuiMountainKeys,
  fengShuiMountainPath,
  type Scene,
  walkNodes,
} from '@seshatlas/core/chartviz';
import { linearNavigate } from './cycles-figure.js';
import type { Box, MarkSpec } from './figure.js';

/** The box round mountain `n` (1 to 24): its 15 degrees sampled on the inner and the outer arc, as the ring is turned. */
export function mountainBox(n: number, orientation: FengShuiOrientation): Box {
  const pts = [FENG_SHUI_FACING_RING.inner, FENG_SHUI_FACING_RING.outer].flatMap((r) =>
    Array.from({ length: 7 }, (_, k) =>
      compassPoint(r, (n - 1) * 15 - 7.5 + (k * 15) / 6, orientation),
    ),
  );
  const x = Math.min(...pts.map((p) => p.x));
  const y = Math.min(...pts.map((p) => p.y));
  return {
    x,
    y,
    w: Math.max(...pts.map((p) => p.x)) - x,
    h: Math.max(...pts.map((p) => p.y)) - y,
  };
}

/**
 * The focusable marks: the 24 mountains in the order of the circle (clockwise from North in either orientation), each with the text of
 * its group (`Mountain 3: Chou`, with the word Facing or Sitting for the two marked ones). The frame is a path, so each has its own box
 * and exact shape.
 */
export function facingMarks(
  scene: Pick<Scene, 'layers'>,
  orientation: FengShuiOrientation,
): MarkSpec[] {
  const text = new Map<string, string>();
  for (const n of walkNodes(scene.layers))
    if (n.type === 'g') text.set(n.key, n.title ?? n.label ?? n.key);
  return Array.from({ length: FENG_SHUI_MOUNTAINS }, (_, i) => i + 1).flatMap((n): MarkSpec[] => {
    const key = fengShuiMountainKey(n);
    const label = text.get(key);
    return label === undefined
      ? []
      : [
          {
            key,
            label,
            box: mountainBox(n, orientation),
            shape: { kind: 'path', d: fengShuiMountainPath(n, orientation) },
          },
        ];
  });
}

/** `navigate` of SceneFigure: the ring in order, Right and Down to the next, Left and Up to the one before, Home and End to the ends, no wrap. */
export const facingNavigate = linearNavigate(fengShuiMountainKeys());
