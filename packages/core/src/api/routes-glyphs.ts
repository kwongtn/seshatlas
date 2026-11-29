// Glyph sets (the Mesoamerican tab's pictures). Spread into `routes` (routes.ts). Instance-wide (not per user), from the data
// directory; the built-in set is a static file of the web build and has no route. Listing and pictures are for any session; the
// upload, its validate-only twin and the delete are for an administrator (CP-3, T1).
import { z } from 'zod';
import {
  GlyphInstallBody,
  GlyphInstalled,
  GlyphReview,
  GlyphSetDeleted,
  GlyphSetIdParams,
  GlyphValidateBody,
} from '../glyphs/glyph-upload.js';
import { GlyphFileParams, GlyphSetList } from './views/glyphs.js';

const read = { auth: 'session', csrf: false } as const;
const adminWrite = { auth: 'session', access: 'admin', csrf: true } as const;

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
  'POST /api/glyph-sets/validate': {
    summary:
      "Review a glyph set's zip without installing it: writes nothing. Answers the manifest's id, name, licence, attribution and source, the file count and bytes, and every refusal as a typed finding (a code, a fixed sentence and, for a plain file name, the file; never what a file holds). `needs_ack` is always true: installing needs the acknowledgement. A refused zip is still a 200 with findings.",
    ...adminWrite,
    body: GlyphValidateBody,
    bodyType: 'multipart',
    response: GlyphReview,
    errors: ['ADMIN_ONLY', 'UNSUPPORTED_MEDIA_TYPE'],
  },
  'POST /api/glyph-sets': {
    summary:
      'Install a glyph set from a zip (multipart: `file`, `ack=true` and optionally `replace=true`), instance-wide, into the data directory. The zip is checked again exactly as the validate route does; a finding answers 422 VALIDATION_FAILED with the findings as `errors`. An id that exists answers 422 `GLYPH_SET_EXISTS` unless `replace=true`. Writes an audit event with the set id, the licence, the sha256 of the zip and `acknowledged: true`.',
    ...adminWrite,
    body: GlyphInstallBody,
    bodyType: 'multipart',
    response: GlyphInstalled,
    status: 201,
    errors: ['ADMIN_ONLY', 'UNSUPPORTED_MEDIA_TYPE', 'DISK_LOW'],
  },
  'DELETE /api/glyph-sets/:id': {
    summary:
      'Delete an installed glyph set (its folder in the data directory) and write an audit event. The built-in set cannot be deleted (422 `GLYPH_SET_BUILTIN`). People who chose the set see no pictures until they choose another.',
    ...adminWrite,
    params: GlyphSetIdParams,
    response: GlyphSetDeleted,
    errors: ['ADMIN_ONLY'],
  },
} as const;
