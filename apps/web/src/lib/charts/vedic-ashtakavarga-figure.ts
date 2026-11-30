// The pure parts of the Vedic Ashtakavarga picture (MM.D, wave 3): the marks (the twelve boxes of the South square, Mesha first, each with
// the text of its group: `Mesha: 3`, a sign and its number of points), and where an arrow key leads (the grid as it is drawn, as the South
// square does). No DOM and no i18n module: the words are core's own table and the names come from the payload, so a mark says what its row of
// the tab's Ashtakavarga table says (names and numbers only, P2). The table twin is the tab's own table, not a table of this file.
import { type Scene, walkNodes } from '@seshatlas/core/chartviz';
import type { Direction, MarkSpec } from './figure.js';
import { southStep } from './vedic-figure.js';

/** The key of the box of sign `n` (1, Mesha, to 12, Meena) in the scene. */
export const ashtakavargaKey = (n: number) => `vedic.ashtakavarga.box.${n}`;
const KEYS = Array.from({ length: 12 }, (_, i) => ashtakavargaKey(i + 1));

/**
 * The focusable marks: the twelve boxes in the order of the signs, each labelled with the title of its group (`Mesha: 3`). A box has its own
 * frame rectangle in the scene, so it needs no `box` of its own. A box the scene does not hold is not a mark.
 */
export function ashtakavargaMarks(scene: Pick<Scene, 'layers'>): MarkSpec[] {
  const text = new Map<string, string>();
  for (const n of walkNodes(scene.layers))
    if (n.type === 'g') text.set(n.key, n.title ?? n.label ?? n.key);
  return KEYS.flatMap((key) => (text.has(key) ? [{ key, label: text.get(key) as string }] : []));
}

/** `navigate` of SceneFigure: the South grid (an arrow crosses the empty middle, a key at an edge stays), Home is the first box and End the twelfth. */
export const ashtakavargaNavigate = (active: string, d: Direction): string => {
  const at = KEYS.indexOf(active);
  if (at < 0) return active;
  if (d === 'Home') return KEYS[0] as string;
  if (d === 'End') return KEYS[11] as string;
  return KEYS[southStep(at + 1, d) - 1] as string;
};
