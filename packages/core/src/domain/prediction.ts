// Prediction and FollowUp (SPEC §5.11, §8.7). Predictions come from accepted interpretations (trailer)
// or are added by hand; follow-ups record what happened, in the person's own judgement.
import { z } from 'zod';
import { Id } from '../ids.js';
import { IsoDate, Markdown, Rating, ruleIssue, Timestamp } from './common.js';
import { FollowUpOutcome, HorizonKind, PredictionStatus } from './enums.js';

/** `relative` keeps the original phrase ("4-6 weeks"); `from`/`to` are dates parsed from it or given. */
export const Horizon = z.object({
  kind: HorizonKind,
  from: IsoDate.nullable(),
  to: IsoDate.nullable(),
  relative: z.string().nullable(),
});
export type Horizon = z.infer<typeof Horizon>;

/** absolute needs a date; relative needs its phrase; open has no dates; from <= to. */
export const HorizonInput = z
  .strictObject({
    kind: HorizonKind,
    from: IsoDate.nullable().default(null),
    to: IsoDate.nullable().default(null),
    relative: z.string().trim().min(1).max(100).nullable().default(null),
  })
  .superRefine((h, ctx) => {
    if (h.kind === 'absolute' && !h.from && !h.to)
      ruleIssue(ctx, 'HORIZON_DATE_REQUIRED', 'An absolute horizon needs from or to', ['to']);
    if (h.kind === 'relative' && !h.relative)
      ruleIssue(ctx, 'HORIZON_RELATIVE_REQUIRED', 'A relative horizon needs its phrase', [
        'relative',
      ]);
    if (h.kind === 'open' && (h.from || h.to))
      ruleIssue(ctx, 'HORIZON_OPEN_HAS_DATES', 'An open horizon has no dates', ['from']);
    if (h.from && h.to && h.from > h.to)
      ruleIssue(ctx, 'RANGE_INVALID', '`from` must not be after `to`', ['to']);
  });
export type HorizonInput = z.input<typeof HorizonInput>;

export const Prediction = z.object({
  id: Id,
  interpretation_id: Id,
  reading_id: Id,
  text: z.string(),
  horizon: Horizon,
  confidence: z.number().min(0).max(1).nullable(),
  /** When it shows in open loops and the ICS feed; null = no check-in. */
  check_in_at: Timestamp.nullable(),
  status: PredictionStatus,
  created_at: Timestamp,
  updated_at: Timestamp,
  deleted_at: Timestamp.nullable(),
});
export type Prediction = z.infer<typeof Prediction>;

const predictionFields = {
  text: z.string().trim().min(1).max(2000),
  horizon: HorizonInput,
  confidence: z.number().min(0).max(1).nullable(),
  /** Omit for the default (`horizon.to`, else `occurred_at + 21 days`); null for no check-in. */
  check_in_at: Timestamp.nullable().optional(),
};

/** `POST /api/interpretations/:id/predictions` (a prediction the person adds by hand). */
export const CreatePrediction = z.strictObject({
  ...predictionFields,
  horizon: predictionFields.horizon.prefault({ kind: 'open' }),
  confidence: predictionFields.confidence.default(null),
});
export type CreatePrediction = z.input<typeof CreatePrediction>;

export const PatchPrediction = z
  .strictObject({ ...predictionFields, status: PredictionStatus })
  .partial()
  .refine((p) => Object.keys(p).length > 0, {
    message: 'Nothing to change',
    params: { code: 'PATCH_EMPTY' },
  });
export type PatchPrediction = z.input<typeof PatchPrediction>;

export const FollowUp = z.object({
  id: Id,
  reading_id: Id,
  /** Null for a follow-up about the whole reading. */
  prediction_id: Id.nullable(),
  recorded_at: Timestamp,
  outcome: FollowUpOutcome,
  text: z.string(),
  /** How useful the reading was in hindsight. */
  rating: Rating.nullable(),
  created_at: Timestamp,
  updated_at: Timestamp,
  deleted_at: Timestamp.nullable(),
});
export type FollowUp = z.infer<typeof FollowUp>;

const followUpFields = {
  prediction_id: Id.nullable(),
  /** Omit for now (in the settings tz). */
  recorded_at: Timestamp,
  outcome: FollowUpOutcome,
  text: Markdown,
  rating: Rating.nullable(),
};

/** `POST /api/readings/:id/followups`. With `prediction_id`, also sets that prediction's status. */
export const CreateFollowUp = z.strictObject({
  ...followUpFields,
  prediction_id: followUpFields.prediction_id.default(null),
  recorded_at: followUpFields.recorded_at.optional(),
  text: followUpFields.text.default(''),
  rating: followUpFields.rating.default(null),
});
export type CreateFollowUp = z.input<typeof CreateFollowUp>;

export const PatchFollowUp = z
  .strictObject(followUpFields)
  .omit({ prediction_id: true })
  .partial()
  .refine((p) => Object.keys(p).length > 0, {
    message: 'Nothing to change',
    params: { code: 'PATCH_EMPTY' },
  });
export type PatchFollowUp = z.input<typeof PatchFollowUp>;

/** The prediction status a follow-up outcome records (§8.7). */
export function predictionStatusForOutcome(outcome: FollowUpOutcome): PredictionStatus {
  switch (outcome) {
    case 'happened':
      return 'confirmed';
    case 'partly':
      return 'partly';
    case 'did_not':
      return 'missed';
    case 'unclear':
      return 'unclear';
  }
}
