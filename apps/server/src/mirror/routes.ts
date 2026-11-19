// Plain-file mirror (SPEC §14.3, Appendix C, ADR-0009).
import type { Handlers } from '../http/handlers.js';
import { uid } from '../http/util.js';
import { runMirror } from '../jobs/run.js';
import { exportMe } from '../me/export.js';

export const mirrorHandlers = {
  'GET /api/me/export': (_i, req) => exportMe(req),
  'POST /api/mirror/export': (_i, req) => runMirror(req.app, 'manual', undefined, uid(req)),
} satisfies Partial<Handlers>;
