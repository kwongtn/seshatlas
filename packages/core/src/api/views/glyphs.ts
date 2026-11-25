// Glyph sets (the Mesoamerican tab's pictures): a person's own sets in `<data dir>/glyph-sets/`, listed and served read-only.
// The built-in set is not listed here: it ships with the web build (`/glyphs/mesoamerican-daysign/`).
import { z } from 'zod';
import { GLYPH_LIMITS, GLYPH_SET_ID_RE, GlyphKeyShape } from '../../glyphs/glyph-set.js';

/** One valid set: its manifest's display fields (a set that fails its checks is not listed) and how many files it serves. */
export const GlyphSetView = z.strictObject({
  id: z.string().regex(GLYPH_SET_ID_RE),
  name: z.string(),
  licence: z.string(),
  attribution: z.string().nullable(),
  source: z.string().nullable(),
  monochrome: z.boolean(),
  /** The number of picture files the manifest serves (20 for a set that passed `glyphSetProblems`). */
  files: z.number().int().min(0).max(GLYPH_LIMITS.files_per_set),
});
export type GlyphSetView = z.infer<typeof GlyphSetView>;

export const GlyphSetList = z.strictObject({
  items: z.array(GlyphSetView).max(GLYPH_LIMITS.sets_listed),
});
export type GlyphSetList = z.infer<typeof GlyphSetList>;

/** `:set` is a set id and `:key` a glyph key of the pack (`tzolkin-imix`); the shapes only, the manifest decides what exists. */
export const GlyphFileParams = z.strictObject({
  set: z.string().regex(GLYPH_SET_ID_RE),
  key: GlyphKeyShape,
});
export type GlyphFileParams = z.infer<typeof GlyphFileParams>;
