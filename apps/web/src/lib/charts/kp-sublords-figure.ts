// The pure parts of the KP sub lord picture (MM.D, wave 3, the first picture of the KP tab): the marks (the planets drawn, then the cusps
// drawn, in the order of the rows of the table twin) and where an arrow key leads (the next mark in that order). No DOM and no i18n module:
// the words are core's own table, so a mark says what its row of the tab's tables says (names and numbers only, P2). The 249 parts of the
// table are not marks: they stay in the pointer tooltip of the picture (the scene's own titles). A planet or a cusp is a group without a
// frame rectangle, so each gets a box from its name text, where its tooltip sits.
import {
  type KpSublordsInput,
  kpSublordsRows,
  type Scene,
  walkNodes,
} from '@seshatlas/core/chartviz';
import { linearNavigate } from './cycles-figure.js';
import type { Box, MarkSpec } from './figure.js';

const bodyKey = (body: string) => `kp.sublords.body.${body}`;
const cuspKey = (n: number) => `kp.sublords.cusp.${n}`;

/**
 * The focusable marks: the planets the scene draws in the order of the table twin, then the cusps it draws (none while the payload holds
 * no place). A mark's label is the title of its group (`Sun: Saturn, Sun, Rahu, Mars`, `Cusp 1: Mars, Ketu, Jupiter, Rahu`).
 */
export function kpSublordsMarks(
  scene: Pick<Scene, 'layers'>,
  input: Extract<KpSublordsInput, { status: 'ok' }>,
): { specs: MarkSpec[]; keys: string[] } {
  const text = new Map<string, string>();
  const names = new Map<string, { x: number; y: number }>();
  for (const n of walkNodes(scene.layers)) {
    if (n.type === 'g') text.set(n.key, n.title ?? n.label ?? n.key);
    if (n.type === 'text' && n.key.endsWith('.name')) names.set(n.key, { x: n.x, y: n.y });
  }
  const boxAt = (key: string, half: number, h: number): Box | null => {
    const at = names.get(`${key}.name`);
    // The text's y is its baseline: its middle is about 3 units above.
    return at ? { x: at.x - half, y: at.y - 3 - h / 2, w: 2 * half, h } : null;
  };
  const specs: MarkSpec[] = [];
  for (const r of kpSublordsRows(input)) {
    if (!r.drawn) continue;
    const key = r.kind === 'planet' ? bodyKey(r.body as string) : cuspKey(r.cusp as number);
    const box = r.kind === 'planet' ? boxAt(key, 14, 18) : boxAt(key, 12, 16);
    if (!text.has(key) || !box) continue;
    specs.push({ key, label: text.get(key) as string, box });
  }
  return { specs, keys: specs.map((s) => s.key) };
}

/** `navigate` of SceneFigure over the marks above: the planets, then the cusps, in reading order. */
export const kpSublordsNavigate = (keys: readonly string[]) => linearNavigate(keys);
