// Lookups for interpretations, predictions and follow-ups that every M2 route shares. P10: a record
// is reachable only when its interpretation is accepted and nothing up the chain is deleted.
import {
  AppError,
  epochMs,
  newId,
  type PredictionStatus,
  predictionDrafts,
  predictionStatusForOutcome,
  type Trailer,
} from '@seshatlas/core';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Exec } from '../db/exec.js';
import { followups, interpretations, predictions, readings } from '../db/schema.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';

export type InterpretationRow = typeof interpretations.$inferSelect;
export type PredictionRow = typeof predictions.$inferSelect;
export type FollowUpRow = typeof followups.$inferSelect;

/** The same 404 for another account's id as for an unknown one: a failed parent lookup is reported as the child (MU.0b). */
async function asChild<T>(what: string, find: () => Promise<T>): Promise<T> {
  try {
    return await find();
  } catch (e) {
    if (e instanceof AppError && e.code === 'NOT_FOUND') throw notFound(what);
    throw e;
  }
}

export /*@m11*/async function liveReadingOf(req: Req, readingId: string) {
  // scope: by id; the owner is compared on the next line
  const r = await req.app.db.row(req.app.db.select().from(readings).where(eq(readings.id, readingId)));
  if (!r || r.user_id !== uid(req) || r.deleted_at !== null) throw notFound('Reading');
  return r;
}

/** An accepted interpretation of a live reading of the user; `deleted` to reach trashed ones (restore). */
export /*@m11*/async function ownInterpretation(
  req: Req,
  id: string,
  deleted: 'live' | 'trashed' = 'live',
): Promise<InterpretationRow> {
  const i = await req.app.db.row(req.app.db.select().from(interpretations).where(eq(interpretations.id, id)));
  if (i?.status !== 'accepted' || (deleted === 'live') !== (i.deleted_at === null))
    throw notFound('Interpretation');
  await asChild('Interpretation', async () => await liveReadingOf(req, i.reading_id));
  return i;
}

export /*@m11*/async function ownPrediction(req: Req, id: string): Promise<PredictionRow> {
  const p = await req.app.db.row(req.app.db.select().from(predictions).where(eq(predictions.id, id)));
  if (!p || p.deleted_at !== null) throw notFound('Prediction');
  await asChild('Prediction', async () => await ownInterpretation(req, p.interpretation_id));
  return p;
}

export /*@m11*/async function ownFollowUp(
  req: Req,
  id: string,
  deleted: 'live' | 'trashed' = 'live',
): Promise<FollowUpRow> {
  const f = await req.app.db.row(req.app.db.select().from(followups).where(eq(followups.id, id)));
  if (!f || (deleted === 'live') !== (f.deleted_at === null)) throw notFound('Follow-up');
  await asChild('Follow-up', async () => await liveReadingOf(req, f.reading_id));
  return f;
}

/**
 * A prediction's status after its follow-ups change: the latest remaining follow-up's outcome, else
 * `open`. A withdrawn prediction stays withdrawn (the person's explicit choice).
 */
export /*@m11*/async function syncPredictionStatus(
  db: Exec,
  predictionId: string,
  at: string,
): Promise<PredictionRow | null> {
  const p = await db.row(db.select().from(predictions).where(eq(predictions.id, predictionId)));
  if (!p) return null;
  if (p.status === 'withdrawn') return p;
  const latest = await db.row(db
    .select()
    .from(followups)
    .where(and(eq(followups.prediction_id, predictionId), isNull(followups.deleted_at)))
    .orderBy(desc(followups.recorded_ms), desc(followups.id)));
  const status: PredictionStatus = latest ? predictionStatusForOutcome(latest.outcome) : 'open';
  if (status === p.status) return p;
  await db.exec(db.update(predictions)
    .set({ status, updated_at: at })
    .where(eq(predictions.id, predictionId)));
  return { ...p, status, updated_at: at };
}

export /*@m11*/async function assertPredictionOfReading(
  req: Req,
  predictionId: string,
  readingId: string,
): Promise<PredictionRow> {
  const p = await req.app.db.row(req.app.db.select().from(predictions).where(eq(predictions.id, predictionId)));
  if (!p || p.deleted_at !== null || p.reading_id !== readingId)
    throw new AppError('REFERENCE_INVALID', {
      errors: [
        {
          code: 'PREDICTION_UNKNOWN',
          detail: 'Not a prediction of this reading',
          pointer: '/body/prediction_id',
        },
      ],
    });
  const i = await req.app.db.row(req.app.db
    .select()
    .from(interpretations)
    .where(eq(interpretations.id, p.interpretation_id)));
  if (i?.status !== 'accepted' || i.deleted_at !== null)
    throw new AppError('REFERENCE_INVALID', {
      errors: [
        {
          code: 'PREDICTION_UNKNOWN',
          detail: 'Not a prediction of this reading',
          pointer: '/body/prediction_id',
        },
      ],
    });
  return p;
}

/**
 * The Prediction rows an accepted interpretation creates from its trailer (SPEC §10.2 rule 4). The one
 * place trailer predictions become records: paste-back calls it when it saves an accepted item, and
 * the pending queue calls it when the person accepts an agent's item (P10: never for a pending one).
 */
export function acceptedPredictionRows(
  interpretationId: string,
  reading: { id: string; occurred_at: string; tz: string },
  structured: Trailer | null,
  now: string,
) {
  if (!structured) return [];
  return predictionDrafts(structured, { occurred_at: reading.occurred_at, tz: reading.tz }).map(
    (d) => ({
      id: newId(),
      interpretation_id: interpretationId,
      reading_id: reading.id,
      text: d.text,
      horizon: d.horizon,
      confidence: d.confidence,
      check_in_at: d.check_in_at,
      check_in_ms: epochMs(d.check_in_at),
      status: 'open' as const,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    }),
  );
}
