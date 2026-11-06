// Structured trailer (SPEC §10.2). Mirrors schemas/trailer.v1.json exactly (a parity test runs both);
// no rules beyond the schema, because a trailer is LLM output and parsing must never block a save.
// Finding and extracting the trailer is ../trailer (LLM-core).
import { z } from 'zod';
import { IsoDate } from './common.js';
import { HorizonKind } from './enums.js';

export const TrailerHorizon = z.strictObject({
  kind: HorizonKind.optional(),
  from: IsoDate.optional(),
  to: IsoDate.optional(),
  relative: z.string().optional(),
});

export const TrailerPrediction = z.strictObject({
  text: z.string(),
  horizon: TrailerHorizon.optional(),
  confidence: z.number().min(0).max(1).optional(),
  check_in_after_days: z.int().min(1).optional(),
});
export type TrailerPrediction = z.infer<typeof TrailerPrediction>;

export const TrailerFlag = z.enum([
  'sensitive_topic',
  'needs_professional_referral',
  'insufficient_context',
]);

export const Trailer = z.strictObject({
  seshatlas_trailer: z.literal(1),
  // JSON Schema maxLength counts code points, not UTF-16 units.
  summary: z
    .string()
    .refine((s) => [...s].length <= 800, 'At most 800 characters')
    .optional(),
  themes: z.array(z.string()).optional(),
  card_notes: z
    .array(z.strictObject({ position: z.string().optional(), card: z.string(), note: z.string() }))
    .optional(),
  advice: z.array(z.string()).optional(),
  predictions: z.array(TrailerPrediction).optional(),
  questions_for_querent: z.array(z.string()).optional(),
  cards_referenced: z.array(z.string()).optional(),
  flags: z.array(TrailerFlag).optional(),
});
export type Trailer = z.infer<typeof Trailer>;
