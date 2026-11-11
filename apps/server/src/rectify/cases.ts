// MRE case routes (docs/handoffs/mre-contracts.md section 6, ADR-0103): list, create, get, autosave and answer undo. The trash, versions and
// summary are D2's files, adopt is A2's. A case is reached only through `ownCase`/`uid`, so another user's case is a plain 404.
import type { Handlers } from '../http/handlers.js';
import { uid } from '../http/util.js';
import { caseView, createCase, listCases, ownCase, patchCase, undoAnswer } from './store.js';

export const casesHandlers = {
  'GET /api/rectify/cases': ({ query }, req) => listCases(req.app, uid(req), query),

  'POST /api/rectify/cases': ({ body }, req) => createCase(req.app, uid(req), body),

  'GET /api/rectify/cases/:id': async ({ params }, req) =>
    caseView(req.app, await ownCase(req, params.id)),

  'PATCH /api/rectify/cases/:id': async ({ params, body }, req) => {
    const row = await ownCase(req, params.id, { live: true });
    return patchCase(req.app, uid(req), row.id, body);
  },

  'POST /api/rectify/cases/:id/answers/:key/undo': async ({ params }, req) => {
    const row = await ownCase(req, params.id, { live: true });
    return undoAnswer(req.app, uid(req), row.id, params.key);
  },
} satisfies Partial<Handlers>;
