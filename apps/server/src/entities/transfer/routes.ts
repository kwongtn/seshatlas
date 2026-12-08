// Entity transfer, the export half (ET.1, ADR-0117; docs/handoffs/et-contracts.md section 3). Access `own`: the owner's own file
// action, never an MCP tool (P7). A trashed root works, as the subject-access export does.
import type { Handlers } from '../../http/handlers.js';
import { uid } from '../../http/util.js';
import { ownEntity } from '../store.js';
import { exportTransfer } from './export.js';
import { relatedOf, travellingAttachments, travellingInterpretations } from './related.js';

export const transferExportHandlers = {
  'GET /api/entities/:id/transfer/related': /*@m11*/async ({ params }, req) => {
    const root = await ownEntity(req, params.id);
    const { app } = req;
    const { entities, readings, sessionsExcluded } = await relatedOf(app, uid(req), root, true);
    const ids = readings.map((r) => r.id);
    const interpretations = (await travellingInterpretations(app, ids)).map((i) => i.id);
    return {
      entities,
      readings: ids.length,
      sessions_excluded: sessionsExcluded,
      attachments: (await travellingAttachments(app, uid(req), ids, interpretations)).length,
    };
  },

  'POST /api/entities/:id/transfer/export': async ({ params, body }, req) =>
    exportTransfer(req, await ownEntity(req, params.id), body),
} satisfies Partial<Handlers>;
