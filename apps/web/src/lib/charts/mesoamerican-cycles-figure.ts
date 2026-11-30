// The pure parts of the Mesoamerican cycles picture (MM.D, wave 3): the marks (the 260 cells of the Tzolk'in table, the 19 periods of the
// Haab ring and the two entries of the Calendar Round, in the order the scene draws them) and where an arrow key leads. No DOM and no i18n
// module: the words are core's own table and the names come from the payload, so a mark says what its row says (names and numbers only, P2).
import {
  type MesoamericanBirthMark,
  mesoamericanBirthNavigate,
  type Scene,
  walkNodes,
} from '@seshatlas/core/chartviz';
import type { Box, MarkSpec } from './figure.js';

/** The box round a path of straight segments: the ring segments of the Haab are polylines, their vertices on the two arcs in steps of 3.5 degrees. */
function pathBox(d: string): Box | null {
  const n = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  const xs = n.filter((_, i) => i % 2 === 0);
  const ys = n.filter((_, i) => i % 2 === 1);
  if (xs.length === 0 || xs.length !== ys.length) return null;
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/**
 * The focusable marks: every group of the layer `grid` with the role `cell`, in the order the scene writes them (the 260 positions of the
 * table row by row, the 19 periods in the order of the year, the two entries of the Round). A cell has its frame rectangle for a hit area;
 * a period is a ring segment, so its box and its exact shape are the ones of its path. A mark's text is the group's own, its row of the tables.
 * `navigate` is the nearest cell by where the cells sit (as the birth picture's), Home the first and End the last.
 */
export function mesoamericanCyclesMarks(scene: Pick<Scene, 'layers'>) {
  const rects = new Map<string, Box>();
  const paths = new Map<string, { d: string; box: Box }>();
  for (const n of walkNodes(scene.layers)) {
    if (!n.key.endsWith('.frame')) continue;
    const key = n.key.slice(0, -'.frame'.length);
    if (n.type === 'rect') rects.set(key, { x: n.x, y: n.y, w: n.w, h: n.h });
    else if (n.type === 'path') {
      const box = pathBox(n.d);
      if (box) paths.set(key, { d: n.d, box });
    }
  }
  const specs: MarkSpec[] = [];
  const boxed: MesoamericanBirthMark[] = [];
  for (const layer of scene.layers)
    if (layer.name === 'grid')
      for (const n of layer.nodes) {
        if (n.type !== 'g' || n.role !== 'cell') continue;
        const label = n.title ?? n.label ?? n.key;
        const rect = rects.get(n.key);
        const path = paths.get(n.key);
        const box = rect ?? path?.box;
        if (!box) continue;
        boxed.push({ key: n.key, label, term: n.term, box });
        specs.push(
          path && !rect
            ? { key: n.key, label, box, shape: { kind: 'path', d: path.d } }
            : { key: n.key, label },
        );
      }
  return { specs, navigate: mesoamericanBirthNavigate(boxed) };
}
