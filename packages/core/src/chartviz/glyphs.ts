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
// A style's replacement glyphs (ADR-0075), set only while a builder runs. shortcut: scoped module state, because the builders are
// synchronous and have many glyph call sites; thread the overrides through the calls if a builder ever becomes async.
let replaced: Readonly<Record<string, string>> | undefined;

/** Runs `build` with `glyphs` (key -> path data in the 24 box) drawn instead of the built-in ones. */
export function withGlyphs<T>(
  glyphs: Readonly<Record<string, string>> | undefined,
  build: () => T,
): T {
  const before = replaced;
  replaced = glyphs && Object.keys(glyphs).length ? glyphs : undefined;
  try {
    return build();
  } finally {
    replaced = before;
  }
}

export function glyphPath(key: string, cx: number, cy: number, size: number): string {
  const d = replaced?.[key] ?? GLYPH_DATA[key];
  if (d === undefined || !hasGlyph(key)) throw new Error(`unknown glyph ${key}`);
  const s = size / GLYPH_BOX;
  return transformPathData(d, s, cx - size / 2, cy - size / 2);
}

/** Line width that keeps the drawn weight of a glyph of this size. */
export const glyphStroke = (size: number): number =>
  Math.round(((size * GLYPH_STROKE) / GLYPH_BOX) * 100) / 100;
