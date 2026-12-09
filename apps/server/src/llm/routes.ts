// The LLM loop (SPEC §10, M2): bundle preview and export (P7: every export is recorded), paste-back
// and written interpretations (P2: the server stores text, never writes it), predictions, follow-ups.
import {
  AppError,
  defaultCheckInAt,
  detectLanguage,
  type ExportRecord,
  epochMs,
  exportContent,
  extractTrailer,
  initialInterpretationStatus,
  newId,
  predictionStatusForOutcome,
  resolveHorizon,
  shortId,
} from '@seshatlas/core';
import { type AnyColumn, and, desc, eq, isNotNull, isNull } from 'drizzle-orm';
import type { Exec } from '../db/exec.js';
import {
  auditEvents,
  exportRecords,
  followups,
  interpretations,
  predictions,
} from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { loadReading, reindexReading } from '../readings/store.js';
import {
  acceptedInterpretations,
  followupView,
  interpretationView,
  predictionView,
} from '../readings/views.js';
import { settingsDoc } from '../settings/store.js';
import { reqNow } from '../time.js';
import { renderReadingBundle } from './bundle.js';
import { checkinsFeed, openLoops } from './loops.js';
import {
  acceptedPredictionRows,
  assertPredictionOfReading,
  liveReadingOf,
  ownFollowUp,
  ownInterpretation,
  ownPrediction,
  syncPredictionStatus,
} from './records.js';

async function liveReading(req: Req, id: string) {
  await liveReadingOf(req, id);
  const r = await loadReading(req.app.db, id);
  if (!r) throw new AppError('NOT_FOUND');
  return r;
}

function exportView(row: typeof exportRecords.$inferSelect): ExportRecord {
  const { user_id: _u, ...rest } = row;
  return rest as ExportRecord;
}

const anchorOf = (r: { occurred_at: string; tz: string }) => ({
  occurred_at: r.occurred_at,
  tz: r.tz,
});

/**
 * Trashes or restores one row as a claim: the state it must leave is in the WHERE, so a second request for the same row (a double
 * click) updates nothing and answers 404, as `ownInterpretation` and `ownFollowUp` do in serial order.
 */
async function softDelete(
  db: Exec,
  table: 'interpretations' | 'followups',
  id: string,
  deleted: boolean,
  now: string,
) {
  const set = { deleted_at: deleted ? now : null, updated_at: now };
  const from = (col: AnyColumn) => (deleted ? isNull(col) : isNotNull(col));
  const hit =
    table === 'interpretations'
      ? await db.exec(
          db
            .update(interpretations)
            .set(set)
            .where(and(eq(interpretations.id, id), from(interpretations.deleted_at))),
        )
      : await db.exec(
          db
            .update(followups)
            .set(set)
            .where(and(eq(followups.id, id), from(followups.deleted_at))),
        );
  if (hit.changes !== 1)
    throw notFound(table === 'interpretations' ? 'Interpretation' : 'Follow-up');
  return { id, deleted_at: set.deleted_at };
}

export const llmHandlers = {
  'POST /api/readings/:id/bundle-preview': async ({ params, body }, req) => {
    const reading = await liveReading(req, params.id);
    return (await renderReadingBundle(req.app, uid(req), reading, body, 'clipboard')).render;
  },

  'POST /api/readings/:id/exports': async ({ params, body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const reading = await liveReading(req, params.id);
    const { destination, format, ...options } = body;
    const r = await renderReadingBundle(app, userId, reading, options, destination);
    const out = exportContent(r.render, format);
    const now = await reqNow(req);
    const row = {
      id: newId(),
      user_id: userId,
      reading_id: reading.id,
      reading_revision: reading.revision,
      entity_ids: r.entity_ids,
      variant: r.render.prompt_ref.bundle_variant,
      redaction_profile: r.render.redaction_profile,
      destination,
      bundle_hash: r.render.bundle_hash,
      bytes: Buffer.byteLength(out.content, 'utf8'),
      prompt_ref: r.render.prompt_ref,
      chart_ref: null,
      created_at: now,
    };
    await app.db.tx(async (tx) => {
      // scope: row is built above with user_id: userId
      await tx.exec(tx.insert(exportRecords).values(row));
      await tx.exec(
        tx.insert(auditEvents).values({
          id: newId(),
          user_id: userId,
          actor: 'user',
          action: 'export.create',
          target_type: 'reading',
          target_id: reading.id,
          details: {
            export_record_id: row.id,
            destination,
            variant: row.variant,
            redaction_profile: row.redaction_profile,
            bundle_hash: row.bundle_hash,
            bytes: row.bytes,
          },
          created_at: now,
        }),
      );
    });
    return {
      export_record: exportView(row),
      content: out.content,
      content_type: out.content_type,
      filename: `seshatlas-${shortId(reading.id)}-${row.variant}.${out.extension}`,
      bundle_hash: row.bundle_hash,
    };
  },

  'GET /api/readings/:id/exports': async ({ params }, req) => {
    await liveReadingOf(req, params.id);
    // scope: by reading id after liveReadingOf(req, id)
    return (
      await req.app.db.rows(
        req.app.db
          .select()
          .from(exportRecords)
          .where(eq(exportRecords.reading_id, params.id))
          .orderBy(desc(exportRecords.created_at), desc(exportRecords.id)),
      )
    ).map(exportView);
  },

  'GET /api/readings/:id/interpretations': async ({ params }, req) => {
    const reading = await liveReading(req, params.id);
    return (await acceptedInterpretations(req.app.db, reading.id)).map((i) =>
      interpretationView(req.app, reading, i),
    );
  },

  'POST /api/readings/:id/interpretations': async ({ params, body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const reading = await liveReading(req, params.id);
    const now = await reqNow(req);
    const status = initialInterpretationStatus(body.channel);
    let row: typeof interpretations.$inferInsert;
    if (body.channel === 'manual') {
      row = {
        id: newId(),
        reading_id: reading.id,
        reading_revision: reading.revision,
        author: { type: 'human', name: (await settingsDoc(app, userId)).name },
        author_type: 'human',
        provider: null,
        channel: 'manual',
        status,
        status_changed_at: null,
        body_markdown: body.body_markdown,
        structured: null,
        trailer_error: null,
        prompt_ref: null,
        export_record_id: null,
        language: body.language ?? detectLanguage(body.body_markdown),
        rating: null,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
    } else {
      const t = extractTrailer(body.body_markdown);
      let exportRow: typeof exportRecords.$inferSelect | undefined;
      if (body.export_record_id) {
        // scope: by id; the next lines require exportRow.reading_id to be the caller's reading
        exportRow = await app.db.row(
          app.db.select().from(exportRecords).where(eq(exportRecords.id, body.export_record_id)),
        );
        if (!exportRow || exportRow.reading_id !== reading.id)
          throw new AppError('REFERENCE_INVALID', {
            errors: [
              {
                code: 'EXPORT_UNKNOWN',
                detail: 'Not an export of this reading',
                pointer: '/body/export_record_id',
              },
            ],
          });
      }
      row = {
        id: newId(),
        reading_id: reading.id,
        reading_revision: exportRow?.reading_revision ?? reading.revision,
        author: {
          type: 'llm',
          name: body.author.name ?? body.author.model,
          provider: body.author.provider,
          model: body.author.model,
          client_id: null,
        },
        author_type: 'llm',
        provider: body.author.provider,
        channel: 'paste',
        status,
        status_changed_at: null,
        body_markdown: t.body,
        structured: t.structured,
        trailer_error: t.trailer_error,
        prompt_ref: exportRow?.prompt_ref ?? null,
        export_record_id: exportRow?.id ?? null,
        language: body.language ?? detectLanguage(t.body),
        rating: null,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
    }
    // P10: predictions only for an accepted interpretation.
    const preds =
      status === 'accepted'
        ? acceptedPredictionRows(row.id as string, reading, row.structured ?? null, now)
        : [];
    await app.db.tx(async (tx) => {
      await tx.exec(tx.insert(interpretations).values(row));
      if (preds.length) await tx.exec(tx.insert(predictions).values(preds));
      await reindexReading(app, tx, reading.id);
    });
    const stored = await app.db.row(
      app.db
        .select()
        .from(interpretations)
        .where(eq(interpretations.id, row.id as string)),
    );
    if (!stored) throw new AppError('INTERNAL');
    return {
      interpretation: interpretationView(app, reading, stored),
      predictions: preds.map(predictionView),
    };
  },

  'PATCH /api/interpretations/:id': async ({ params, body }, req) => {
    const { app } = req;
    const i = await ownInterpretation(req, params.id);
    if (body.body_markdown !== undefined && i.channel !== 'manual')
      throw new AppError('INTERPRETATION_IMMUTABLE');
    const set = {
      ...(body.rating !== undefined ? { rating: body.rating } : {}),
      ...(body.language !== undefined ? { language: body.language } : {}),
      ...(body.body_markdown !== undefined ? { body_markdown: body.body_markdown } : {}),
      updated_at: await reqNow(req),
    };
    await app.db.tx(async (tx) => {
      await tx.exec(tx.update(interpretations).set(set).where(eq(interpretations.id, i.id)));
      if (body.body_markdown !== undefined) await reindexReading(app, tx, i.reading_id);
    });
    const reading = await liveReading(req, i.reading_id);
    return interpretationView(app, reading, { ...i, ...set });
  },

  // The trash (or restore) and the search row are one transaction (H-H4b-04, H-H4b-05): they commit together or not at all.
  'DELETE /api/interpretations/:id': async ({ params }, req) => {
    const i = await ownInterpretation(req, params.id);
    const now = await reqNow(req);
    return await req.app.db.tx(async (tx) => {
      const out = await softDelete(tx, 'interpretations', i.id, true, now);
      await reindexReading(req.app, tx, i.reading_id);
      return out;
    });
  },

  'POST /api/interpretations/:id/restore': async ({ params }, req) => {
    const i = await ownInterpretation(req, params.id, 'trashed');
    const now = await reqNow(req);
    return await req.app.db.tx(async (tx) => {
      const out = await softDelete(tx, 'interpretations', i.id, false, now);
      await reindexReading(req.app, tx, i.reading_id);
      return out;
    });
  },

  'POST /api/interpretations/:id/predictions': async ({ params, body }, req) => {
    const { app } = req;
    const i = await ownInterpretation(req, params.id);
    const reading = await liveReading(req, i.reading_id);
    const horizon = resolveHorizon(body.horizon, anchorOf(reading));
    const check_in_at =
      body.check_in_at === undefined
        ? defaultCheckInAt(horizon, anchorOf(reading))
        : body.check_in_at;
    const now = await reqNow(req);
    const row = {
      id: newId(),
      interpretation_id: i.id,
      reading_id: reading.id,
      text: body.text,
      horizon,
      confidence: body.confidence,
      check_in_at,
      check_in_ms: check_in_at === null ? null : epochMs(check_in_at),
      status: 'open' as const,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
    await app.db.exec(app.db.insert(predictions).values(row));
    return predictionView(row);
  },

  'PATCH /api/predictions/:id': async ({ params, body }, req) => {
    const { app } = req;
    const p = await ownPrediction(req, params.id);
    const reading = await liveReading(req, p.reading_id);
    const horizon = body.horizon ? resolveHorizon(body.horizon, anchorOf(reading)) : undefined;
    const check_in_at =
      body.check_in_at !== undefined
        ? body.check_in_at
        : horizon
          ? defaultCheckInAt(horizon, anchorOf(reading))
          : undefined;
    // Only the fields the body carries (H-H4b-09): the row read above is stale by now, and writing it back would undo a status
    // or a text another request committed since. The row the UPDATE returns is the answer.
    const set = {
      ...(body.text !== undefined ? { text: body.text } : {}),
      ...(body.confidence !== undefined ? { confidence: body.confidence } : {}),
      ...(body.status !== undefined ? { status: body.status } : {}),
      ...(horizon ? { horizon } : {}),
      ...(check_in_at !== undefined
        ? { check_in_at, check_in_ms: check_in_at === null ? null : epochMs(check_in_at) }
        : {}),
      updated_at: await reqNow(req),
    };
    const row = await app.db.row(
      app.db
        .update(predictions)
        .set(set)
        .where(and(eq(predictions.id, p.id), isNull(predictions.deleted_at)))
        .returning(),
    );
    if (!row) throw notFound('Prediction');
    return predictionView(row);
  },

  'POST /api/readings/:id/followups': async ({ params, body }, req) => {
    const { app } = req;
    const now = await reqNow(req);
    const recorded_at = body.recorded_at ?? now;
    const row = {
      id: newId(),
      reading_id: params.id,
      prediction_id: body.prediction_id,
      recorded_at,
      recorded_ms: epochMs(recorded_at),
      outcome: body.outcome,
      text: body.text,
      rating: body.rating,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
    const prediction = await app.db.tx(async (tx) => {
      // The checks are the first statements of the transaction: a reading trashed and purged between them and the insert
      // would fail on the foreign key (a 500) where serial order answers 404 (the same method as the entity links).
      await liveReadingOf(req, params.id, tx);
      if (body.prediction_id)
        await assertPredictionOfReading(req, body.prediction_id, params.id, tx);
      await tx.exec(tx.insert(followups).values(row));
      if (!body.prediction_id) return null;
      // Recording an outcome is the person's explicit judgement, so it applies even to a withdrawn one.
      await tx.exec(
        tx
          .update(predictions)
          .set({ status: predictionStatusForOutcome(body.outcome), updated_at: now })
          .where(eq(predictions.id, body.prediction_id)),
      );
      return (
        (await tx.row(
          tx.select().from(predictions).where(eq(predictions.id, body.prediction_id)),
        )) ?? null
      );
    });
    return {
      followup: followupView(row),
      prediction: prediction ? predictionView(prediction) : null,
    };
  },

  'PATCH /api/followups/:id': async ({ params, body }, req) => {
    const { app } = req;
    const f = await ownFollowUp(req, params.id);
    const now = await reqNow(req);
    // Only the fields the body carries, on the row as it is when the UPDATE runs (H-H4b-08): the row read above is stale by now,
    // and writing it back would undo a change or a trash another request committed since (a trashed follow-up answers 404).
    const set = {
      ...(body.recorded_at !== undefined
        ? { recorded_at: body.recorded_at, recorded_ms: epochMs(body.recorded_at) }
        : {}),
      ...(body.outcome !== undefined ? { outcome: body.outcome } : {}),
      ...(body.text !== undefined ? { text: body.text } : {}),
      ...(body.rating !== undefined ? { rating: body.rating } : {}),
      updated_at: now,
    };
    const { row, prediction } = await app.db.tx(async (tx) => {
      const row = await tx.row(
        tx
          .update(followups)
          .set(set)
          .where(and(eq(followups.id, f.id), isNull(followups.deleted_at)))
          .returning(),
      );
      if (!row) throw notFound('Follow-up');
      return {
        row,
        prediction: row.prediction_id
          ? await syncPredictionStatus(tx, row.prediction_id, now)
          : null,
      };
    });
    return {
      followup: followupView(row),
      prediction: prediction ? predictionView(prediction) : null,
    };
  },

  // The trash (or restore) and the prediction status that follows from it are one transaction (H-H4b-06, H-H4b-07).
  'DELETE /api/followups/:id': async ({ params }, req) => {
    const f = await ownFollowUp(req, params.id);
    const now = await reqNow(req);
    return await req.app.db.tx(async (tx) => {
      const out = await softDelete(tx, 'followups', f.id, true, now);
      if (f.prediction_id) await syncPredictionStatus(tx, f.prediction_id, now);
      return out;
    });
  },

  'POST /api/followups/:id/restore': async ({ params }, req) => {
    const f = await ownFollowUp(req, params.id, 'trashed');
    const now = await reqNow(req);
    return await req.app.db.tx(async (tx) => {
      const out = await softDelete(tx, 'followups', f.id, false, now);
      if (f.prediction_id) await syncPredictionStatus(tx, f.prediction_id, now);
      return out;
    });
  },

  'GET /api/open-loops': async ({ query }, req) => await openLoops(req, query),

  'GET /api/feeds/checkins.ics': async ({ query }, req) => await checkinsFeed(req, query.token),
} satisfies Partial<Handlers>;
