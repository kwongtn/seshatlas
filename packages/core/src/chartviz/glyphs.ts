// Our own drawn glyph set (CC0, see glyph-data.ts) placed into a scene as plain path data. A glyph is scaled
// and moved when the scene is built, so the file needs no `<use>`, no `<defs>` and no transform on the element.
import { GLYPH_DATA } from './glyph-data.js';
import { transformPathData } from './path-data.js';

/** The glyph box is 24 x 24 and its lines are this wide in that box. */
export const GLYPH_BOX = 24;
export const GLYPH_STROKE = 1.8;

export const GLYPH_KEYS: readonly string[] = Object.keys(GLYPH_DATA);
export const hasGlyph = (key: string): boolean => Object.hasOwn(GLYPH_DATA, key);

/** The glyph's path data with its box centred on (cx, cy) and `size` units wide. */
export function glyphPath(key: string, cx: number, cy: number, size: number): string {
  const d = GLYPH_DATA[key];
  if (d === undefined || !hasGlyph(key)) throw new Error(`unknown glyph ${key}`);
  const s = size / GLYPH_BOX;
  return transformPathData(d, s, cx - size / 2, cy - size / 2);
}

/** Line width that keeps the drawn weight of a glyph of this size. */
export const glyphStroke = (size: number): number =>
  Math.round(((size * GLYPH_STROKE) / GLYPH_BOX) * 100) / 100;
