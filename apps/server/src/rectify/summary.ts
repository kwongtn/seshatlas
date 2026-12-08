// MRE summary cache (docs/handoffs/mre-contracts.md section 6.1, brief D2): the browser writes back the small result of a search. The server
// cannot check the numbers (it is the person's own recomputable cache); it refuses another engine version and an oversized body.
import { AppError, RECTIFY_ENGINE_VERSION, RECTIFY_LIMITS } from '@seshatlas/core';
import { and, eq, isNull } from 'drizzle-orm';
import { rectificationCases } from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import { ownCase } from './store.js';

export const summaryHandlers = {
  // `updated_at` is the case's own last-edit time, unchanged: a cache write is not an edit (it must not reorder the list or touch the mirror).
  'PUT /api/rectify/cases/:id/summary': async ({ params, body }, req) => {
    const row = await ownCase(req, params.id, { live: true });
    if (body.engine_version !== RECTIFY_ENGINE_VERSION)
      throw new AppError('VALIDATION_FAILED', {
        errors: [
          {
            code: 'SUMMARY_STALE',
            detail: 'This summary was computed by another engine version.',
            pointer: '/body/engine_version',
          },
        ],
      });
    // The schema's bounds keep a valid summary far below the cap; this holds if they ever grow.
    if (Buffer.byteLength(JSON.stringify(body)) > RECTIFY_LIMITS.max_summary_bytes)
      throw new AppError('PAYLOAD_TOO_LARGE');
    // scope: by id after ownCase(req, id, { live: true })
    await req.app.db.exec(
      req.app.db
        .update(rectificationCases)
        .set({ summary: body, input_hash: body.input_hash })
        .where(and(eq(rectificationCases.id, row.id), isNull(rectificationCases.deleted_at))),
    );
    return { updated_at: row.updated_at };
  },
} satisfies Partial<Handlers>;
