// Entity transfer, the export half (ET.1, ADR-0117; docs/handoffs/et-contracts.md section 3). Access `own`: the owner's own file
// action, never an MCP tool (P7). A trashed root works, as the subject-access export does.
import type { Handlers } from '../../http/handlers.js';
import { uid } from '../../http/util.js';
import { ownEntity } from '../store.js';
import { exportTransfer } from './export.js';
import { relatedOf, travellingAttachments, travellingInterpretations } from './related.js';

export const transferExportHandlers = {
  'GET /api/entities/:id/transfer/related': ({ params }, req) => {
    const root = ownEntity(req, params.id);
    const { app } = req;
    const { entities, readings, sessionsExcluded } = relatedOf(app, uid(req), root, true);
    const ids = readings.map((r) => r.id);
    const interpretations = travellingInterpretations(app, ids).map((i) => i.id);
    return {
      entities,
      readings: ids.length,
      sessions_excluded: sessionsExcluded,
      attachments: travellingAttachments(app, uid(req), ids, interpretations).length,
    };
  },

  'POST /api/entities/:id/transfer/export': ({ params, body }, req) =>
    exportTransfer(req, ownEntity(req, params.id), body),
} satisfies Partial<Handlers>;
