// Glyph sets (the Mesoamerican tab's pictures). Spread into `routes` (routes.ts). Read-only, instance-wide (not per user),
// from the data directory; the built-in set is a static file of the web build and has no route.
import { z } from 'zod';
import { GlyphFileParams, GlyphSetList } from './views/glyphs.js';

const read = { auth: 'session', csrf: false } as const;

export const glyphRoutes = {
  'GET /api/glyph-sets': {
    summary:
      "The person's own glyph sets (folders under `<data dir>/glyph-sets/`) that pass every check: id, name, licence, attribution, source, whether the art is one colour, and how many files. A folder that fails a check is left out, and nothing about it is logged. Not the built-in set.",
    ...read,
    access: 'shared',
    response: GlyphSetList,
  },
  'GET /api/glyph-sets/:set/:key': {
    summary:
      "One picture of a glyph set, by the pack's glyph key. The type is decided from the bytes (PNG, WebP or SVG), not the file name; served as an inline image with `nosniff`, `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox` and `Cache-Control: private, max-age=3600`. A set or key that is not listed answers 404.",
    ...read,
    access: 'shared',
    params: GlyphFileParams,
    response: z.instanceof(Blob),
    responseType: 'binary',
  },
} as const;
