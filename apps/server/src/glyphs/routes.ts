// The glyph-set routes (the contract is core's api/routes-glyphs.ts). Instance-wide: a set belongs to the data directory, not to a
// user. `GET /api/glyph-sets` and `GET /api/glyph-sets/:set/:key` need a session and read no user row; a set or key that is unknown,
// or a set that fails a check, is the plain 404 with no detail (nothing says WHY, and nothing about the person's files is logged).
// The upload (validate, install) and the delete are for an administrator; the dispatcher refuses anyone else before this file runs.
import { AppError, type GlyphFinding, readGlyphZip } from '@seshatlas/core';
import { assertDiskRoom } from '../attachments/files.js';
import type { Handlers } from '../http/handlers.js';
import { uid } from '../http/util.js';
import { deleteGlyphSet, installGlyphSet } from './install.js';
import { glyphPicture, listGlyphSets } from './sets.js';

const bytesOf = async (file: File) => new Uint8Array(await file.arrayBuffer());
const detail = (f: GlyphFinding) => ({
  code: f.code,
  detail: f.detail,
  pointer: '/body/file',
  ...(f.file ? { file: f.file } : {}),
});

export const glyphHandlers = {
  'GET /api/glyph-sets': (_i, req) => ({ items: listGlyphSets(req.app.paths.glyphSets) }),

  // Writes nothing: the answer is the review, findings included (a refused zip is a 200).
  'POST /api/glyph-sets/validate': async ({ body }) =>
    readGlyphZip(await bytesOf(body.file)).review,

  // The zip is read again here, whatever the validate route said: nothing the client claims is believed.
  'POST /api/glyph-sets': async ({ body }, req) => {
    await assertDiskRoom(req.app);
    const zip = await bytesOf(body.file);
    const { review, set } = readGlyphZip(zip);
    if (!set) throw new AppError('VALIDATION_FAILED', { errors: review.findings.map(detail) });
    return installGlyphSet(req.app, uid(req), set, zip, body.replace === 'true');
  },

  'DELETE /api/glyph-sets/:id': /*@m11*/async ({ params }, req) => {
    await deleteGlyphSet(req.app, uid(req), params.id);
    return { id: params.id, deleted: true as const };
  },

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
