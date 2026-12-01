// The pure parts of the Human Design centres picture (MM.D, wave 4): the marks (the nine centres, then the 36 channels, in the order of the
// two tables beneath it), where an arrow key leads, and which picture the Save dialog must grey out. No DOM and no i18n module: the words are
// core's own table, so a mark says what its row in the table twin says (names and numbers only, P2). The gate numbers are not marks: each is
// drawn at the end of its channel and belongs to that channel's mark.
import type { ChartExportKind, HumanDesignPayload } from '@seshatlas/core';
import {
  HD_CENTRE_COUNT,
  HD_CHANNEL_IDS,
  HD_FRAME,
  hdCentrePoint,
  hdChannelLine,
  humanDesignCentresOf,
  type Scene,
  walkNodes,
} from '@seshatlas/core/chartviz';
import { linearNavigate } from './cycles-figure.js';
import type { Box, MarkSpec } from './figure.js';

export const hdCentreKey = (n: number) => `hd.centre.${n}`;
export const hdChannelKey = (id: string) => `hd.channel.${id}`;

const round2 = (n: number) => Math.round(n * 100) / 100;
/** A circle as two arcs, in the closed path grammar of core (absolute commands, plain numbers): the exact hit shape of a centre. */
const circlePath = (cx: number, cy: number, r: number) =>
  `M ${round2(cx - r)} ${round2(cy)} A ${r} ${r} 0 1 0 ${round2(cx + r)} ${round2(cy)} A ${r} ${r} 0 1 0 ${round2(cx - r)} ${round2(cy)} Z`;
/** Half the side of the box a channel's tooltip stands in, at the middle of the line. */
const TIP = 12;
/** The hit width of a channel, in scene units: channels that join the same two centres are 9 apart, so a wider hit would overlap its neighbour. */
const HIT = 8;

/**
 * The focusable marks: the nine centres in order, then the 36 channels in the order of the standard pack. A mark's label is the title of
 * its group (`Centre 3, Defined`, `Channel 11-56, Not defined`): the word is the one of its row in the table twin.
 */
export function hdMarks(scene: Pick<Scene, 'layers'>): { specs: MarkSpec[]; keys: string[] } {
  const text = new Map<string, string>();
  for (const n of walkNodes(scene.layers))
    if (n.type === 'g') text.set(n.key, n.title ?? n.label ?? n.key);
  const specs: MarkSpec[] = [];
  const R = HD_FRAME.centre;
  for (let n = 1; n <= HD_CENTRE_COUNT; n++) {
    const key = hdCentreKey(n);
    const label = text.get(key);
    if (label === undefined) continue;
    const c = hdCentrePoint(n);
    const box: Box = { x: c.x - R, y: c.y - R, w: 2 * R, h: 2 * R };
    specs.push({ key, label, box, shape: { kind: 'path', d: circlePath(c.x, c.y, R) } });
  }
  for (const id of HD_CHANNEL_IDS) {
    const key = hdChannelKey(id);
    const label = text.get(key);
    const line = hdChannelLine(id);
    if (label === undefined || !line) continue;
    const [a, b] = line.ends;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    specs.push({
      key,
      label,
      box: { x: mx - TIP, y: my - TIP, w: 2 * TIP, h: 2 * TIP },
      shape: { kind: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y, width: HIT },
    });
  }
  return { specs, keys: specs.map((s) => s.key) };
}

/** `navigate` of SceneFigure over the marks above: the centres, then the channels, in the order of the tables. */
export const hdNavigate = (keys: readonly string[]) => linearNavigate(keys);

/**
 * The picture a Human Design chart cannot have, for the Save dialog: a chart calculated with another chart-data pack than the standard one
 * (`pack_not_standard`) is greyed out with core's sentence instead of asking the server for a picture it must refuse. A payload that is not a
 * Human Design payload is left to the server.
 */
export const hdMissing = (p: HumanDesignPayload | null): ChartExportKind[] =>
  p && humanDesignCentresOf(p)?.status === 'pack_not_standard' ? ['human-design-centres'] : [];
