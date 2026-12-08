// Client lifecycle (M9 slice B3, docs/handoffs/m9-contracts.md sections 6 to 8): retention, subject access and the
// per-client audit. The logic is in retention.ts, subject-export.ts and client-audit.ts; the monthly job is in
// jobs/run.ts; the purge extension is in entities/purge.ts.
import { AppError } from '@seshatlas/core';
import { ownEntity } from '../entities/store.js';
import type { Handlers } from '../http/handlers.js';
import { uid } from '../http/util.js';
import { clientAuditPage } from './client-audit.js';
import { retentionOf } from './retention.js';
import { subjectExport } from './subject-export.js';

export const lifecycleHandlers = {
  // M9: scoped by uid
  'GET /api/clients/retention': /*@m11*/async (_i, req) => await retentionOf(req.app, uid(req)),
  // M9: scoped by uid
  'GET /api/entities/:id/subject-export': ({ params }, req) => subjectExport(req, params.id),
  // M9: scoped by uid
  'GET /api/entities/:id/audit': /*@m11*/async ({ params, query }, req) => {
    // Trashed clients keep their history until they are purged. 404 for a foreign or missing id comes first.
    const row = await ownEntity(req, params.id);
    if (!row.is_client) throw new AppError('NOT_A_CLIENT');
    return await clientAuditPage(req.app, uid(req), row.id, query);
  },
} satisfies Partial<Handlers>;
