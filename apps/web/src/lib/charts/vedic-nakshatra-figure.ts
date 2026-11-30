// The pure parts of the Vedic nakshatra picture (MM.D, wave 2): the marks (the 27 parts of the ring in order, then the grahas drawn), the
// arrow keys over them, and the rows of the table twin. No DOM and no i18n module: the words are core's own table and the names come from
// the payload, so a mark says what its row says (names and numbers only, P2).
import {
  NAKSHATRA_FRAME,
  NAKSHATRA_PART,
  nakshatraPoint,
  type Scene,
  type VedicNakshatraInput,
  vedicNakshatraRows,
  walkNodes,
} from '@seshatlas/core/chartviz';
import { linearNavigate } from './cycles-figure.js';
import type { Box, MarkSpec } from './figure.js';

type Ring = Extract<VedicNakshatraInput, { status: 'ok' }>;
const PARTS = 27;
const partKey = (i: number) => `vedic.nakshatra.part.${i}`;
const bodyKey = (body: string) => `vedic.nakshatra.body.${body}`;

/** The box round part `i` (1 to 27) of the ring, from points on both arcs. */
function partBox(i: number): Box {
  const pts: { x: number; y: number }[] = [];
  for (let k = 0; k <= 6; k++)
    for (const r of [NAKSHATRA_FRAME.rIn, NAKSHATRA_FRAME.rOut])
      pts.push(nakshatraPoint((i - 1 + k / 6) * NAKSHATRA_PART, r));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/**
 * The focusable marks of the ring: the 27 parts in the order of the circle, each with its number, its name and the grahas it holds, then the
 * grahas the picture draws, each with the part and the pada of its row.
 */
export function nakshatraMarks(
  scene: Pick<Scene, 'layers'>,
  input: Ring,
): { specs: MarkSpec[]; keys: string[] } {
  const frames = new Map<string, string>();
  const text = new Map<string, string>();
  const names = new Map<string, { x: number; y: number }>();
  for (const n of walkNodes(scene.layers)) {
    if (n.type === 'path' && n.key.endsWith('.frame')) frames.set(n.key, n.d);
    if (n.type === 'g') text.set(n.key, n.title ?? n.label ?? n.key);
    if (n.type === 'text' && n.key.endsWith('.name')) names.set(n.key, { x: n.x, y: n.y });
  }
  const specs: MarkSpec[] = [];
  for (let i = 1; i <= PARTS; i++) {
    const d = frames.get(`${partKey(i)}.frame`);
    if (d === undefined) continue;
    specs.push({
      key: partKey(i),
      label: `${i}, ${text.get(partKey(i)) ?? ''}`,
      box: partBox(i),
      shape: { kind: 'path', d },
    });
  }
  for (const g of input.grahas) {
    const at = names.get(`${bodyKey(g.body)}.name`);
    if (!at) continue;
    specs.push({
      key: bodyKey(g.body),
      label: text.get(bodyKey(g.body)) ?? g.body,
      box: { x: at.x - 14, y: at.y - 14, w: 28, h: 18 },
    });
  }
  return { specs, keys: specs.map((s) => s.key) };
}

/** `navigate` of SceneFigure over the marks above: the ring in reading order, then the grahas. */
export const nakshatraNavigate = (keys: readonly string[]) => linearNavigate(keys);

/** One cell is one number, one name or one word. A graha the payload has no usable position for has dashes. */
export type NakshatraTable = { id: 'grahas' | 'ring'; head: string[]; rows: string[][] };

/**
 * The table twin: a row for each graha (its number in the ring, name, pada, lord and longitude) and a row for each of the 27 parts (its
 * number, its name and the grahas it holds). `graha` is the name of a graha id in the chart language, the tab's own word.
 */
export function nakshatraTables(
  input: Ring,
  graha: (id: string) => string,
  head: {
    graha: string;
    number: string;
    nakshatra: string;
    pada: string;
    lord: string;
    longitude: string;
  },
): NakshatraTable[] {
  const dash = '-';
  const held = (i: number) =>
    input.grahas
      .filter((g) => g.index === i)
      .map((g) => graha(g.body))
      .join(', ') || dash;
  return [
    {
      id: 'grahas',
      head: [head.graha, head.number, head.nakshatra, head.pada, head.lord, head.longitude],
      rows: vedicNakshatraRows(input).map((r) => [
        graha(r.body),
        r.index === null ? dash : String(r.index),
        r.name ?? dash,
        r.pada === null ? dash : String(r.pada),
        r.lord ?? dash,
        r.longitude === null ? dash : r.longitude.toFixed(4),
      ]),
    },
    {
      id: 'ring',
      head: [head.number, head.nakshatra, head.graha],
      rows: input.names.map((name, i) => [String(i + 1), name, held(i + 1)]),
    },
  ];
}
