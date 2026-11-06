// Reading filter (SPEC §5.14, §8.5). One schema for the reading list query, saved filters (Settings)
// and the `history` bundle variant, so a saved filter is always a valid query.
import { z } from 'zod';
import { Id } from '../ids.js';
import { compareTimestamps } from '../time.js';
import {
  CanonicalKey,
  CardRef,
  MethodId,
  PackId,
  PlacementOrientationKey,
  ruleIssue,
  TagName,
  Timestamp,
} from './common.js';
import { AuthorType, FollowUpOutcome, ReadingKind, ReadingStatus } from './enums.js';
import { flag, many } from './wire.js';

/**
 * Lists of `canonical`, `card_ref` and `tags` must all match; lists of `kind` and `outcome` match any.
 * `from` is inclusive and `to` exclusive, on `occurred_at`. Only accepted interpretations count for
 * `q`, `author_type` and `provider` (P10).
 */
export const readingFilterShape = {
  /** Full text over question, notes, accepted interpretation bodies, tags and card names. */
  q: z.string().trim().min(1).max(200).optional(),
  kind: many(ReadingKind, 3).optional(),
  status: ReadingStatus.optional(),
  method: MethodId.optional(),
  deck_id: PackId.optional(),
  spread_id: PackId.optional(),
  canonical: many(CanonicalKey).optional(),
  card_ref: many(CardRef).optional(),
  /** Any placement with this orientation key. */
  orientation_key: PlacementOrientationKey.optional(),
  /** `self`, `anonymous`, or an entity id. */
  querent: z.union([z.enum(['self', 'anonymous']), Id]).optional(),
  mentions_entity_id: Id.optional(),
  /** The entity is the querent, the reader or mentioned (entity pages). */
  entity_id: Id.optional(),
  tags: many(TagName).optional(),
  question_category: z.string().trim().min(1).max(64).optional(),
  from: Timestamp.optional(),
  to: Timestamp.optional(),
  has_photo: flag().optional(),
  has_followup: flag().optional(),
  outcome: many(FollowUpOutcome, 4).optional(),
  author_type: AuthorType.optional(),
  provider: z.string().trim().min(1).max(64).optional(),
};

export function filterRules(
  f: { from?: string | undefined; to?: string | undefined },
  ctx: z.RefinementCtx,
) {
  if (f.from && f.to && compareTimestamps(f.from, f.to) >= 0)
    ruleIssue(ctx, 'RANGE_INVALID', '`from` must be before `to`', ['to']);
}

export const ReadingFilter = z.strictObject(readingFilterShape).superRefine(filterRules);
export type ReadingFilter = z.output<typeof ReadingFilter>;
