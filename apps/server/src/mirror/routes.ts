// Plain-file mirror (SPEC §14.3, Appendix C, ADR-0009).
import type { Handlers } from '../http/handlers.js';
import { runMirror } from '../jobs/run.js';

export const mirrorHandlers = {
  'POST /api/mirror/export': (_i, req) => runMirror(req.app, 'manual'),
} satisfies Partial<Handlers>;
