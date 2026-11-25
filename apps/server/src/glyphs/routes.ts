// `GET /api/glyph-sets` and `GET /api/glyph-sets/:set/:key` (the contract is core's api/routes-glyphs.ts). Instance-wide and
// read-only: a session is needed, no user row is read. A set or key that is unknown, or a set that fails a check, is the plain
// 404 with no detail (nothing says WHY, and nothing about the person's files is logged).
import { AppError } from '@seshatlas/core';
import type { Handlers } from '../http/handlers.js';
import { glyphPicture, listGlyphSets } from './sets.js';

export const glyphHandlers = {
  'GET /api/glyph-sets': (_i, req) => ({ items: listGlyphSets(req.app.paths.glyphSets) }),

  'GET /api/glyph-sets/:set/:key': ({ params }, req) => {
    const pic = glyphPicture(req.app.paths.glyphSets, params.set, params.key);
    if (!pic) throw new AppError('NOT_FOUND');
    // The browser may draw it and nothing more: it can load nothing, run nothing, and may not guess another type. The dispatcher
    // keeps this CSP (it adds its own only when none is set).
    return new Response(new Uint8Array(pic.bytes), {
      headers: {
        'content-type': pic.contentType,
        'content-length': String(pic.bytes.length),
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        'cache-control': 'private, max-age=3600',
        'content-disposition': 'inline',
      },
    });
  },
} satisfies Partial<Handlers>;
