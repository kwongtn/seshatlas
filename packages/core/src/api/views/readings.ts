// Reading, search and browse responses. Everything a surface reads about interpretations is
// `accepted` only (P10); the server filters, the shapes do not carry other statuses.
import { z } from 'zod';
import {
  CanonicalKey,
  CardRef,
  IsoDate,
  JsonObject,
  PackIdOrRef,
  PackRef,
  PlacementOrientationKey,
  ruleIssue,
  Timestamp,
} from '../../domain/common.js';
import {
  FollowUpOutcome,
  PlacementRole,
  Privacy,
  ReadingKind,
  ReadingStatus,
} from '../../domain/enums.js';
import { filterRules, readingFilterShape } from '../../domain/filter.js';
import { Interpretation } from '../../domain/interpretation.js';
import { FollowUp, Prediction } from '../../domain/prediction.js';
import { Placement, Querent, Reading } from '../../domain/reading.js';
import { Attachment, Tag } from '../../domain/records.js';
import { count, flag, many } from '../../domain/wire.js';
import { Id } from '../../ids.js';
import {
  CardView,
  PackLabel,
  PositionView,
  ReadingWarning,
  ResolvedMeaningView,
  SpreadDetail,
} from './packs.js';

export const pageQueryShape = {
  /** Opaque; from a previous page's `next_cursor`. Carries the sort and filter it was made with. */
  cursor: z.string().min(1).max(512).optional(),
  limit: count(1, 100).default(30),
};

/** Cursor page: `{ items, next_cursor }` (null on the last page). */
export function page<T extends z.ZodType>(item: T) {
  return z.object({ items: z.array(item), next_cursor: z.string().nullable() });
}

export const ReadingListQuery = z
  .strictObject({
    ...readingFilterShape,
    ...pageQueryShape,
    /** `relevance` needs `q`. */
    sort: z.enum(['occurred_desc', 'occurred_asc', 'relevance']).default('occurred_desc'),
    /** `only` lists the trash (restore and purge). */
    deleted: z.enum(['exclude', 'only']).default('exclude'),
  })
  .superRefine((q, ctx) => {
    filterRules(q, ctx);
    if (q.sort === 'relevance' && !q.q)
      ruleIssue(ctx, 'QUERY_REQUIRED', 'relevance needs q', ['sort']);
  });

/** One placement in a list row. */
export const CardChip = z.object({
  placement_id: Id,
  role: PlacementRole,
  position_key: z.string().nullable(),
  card_ref: CardRef,
  name: z.string(),
  orientation_key: z.string(),
  orientation_label: z.string().nullable(),
  thumb_url: z.string().nullable(),
});

/**
 * Plain-text search excerpt with match ranges (UTF-16 offsets, end exclusive). Never HTML: the UI
 * wraps the ranges itself, so user or model text is never injected as markup.
 */
export const Snippet = z.object({
  /** `entities`: the querent's, reader's or a mentioned entity's name or alias. */
  field: z.enum(['question', 'context_notes', 'interpretation', 'tags', 'card', 'entities']),
  text: z.string(),
  highlights: z.array(z.tuple([z.int().min(0), z.int().min(0)])),
});

export const ReadingSummary = z.object({
  id: Id,
  kind: ReadingKind,
  status: ReadingStatus,
  method: z.string(),
  occurred_at: Timestamp,
  tz: z.string(),
  question: z.string(),
  question_category: z.string().nullable(),
  privacy: Privacy,
  revision: z.int().min(1),
  querent: Querent,
  /** Entity name for an entity querent; null otherwise (the UI names `self`, `anonymous` uses its label). */
  querent_name: z.string().nullable(),
  deck: PackLabel.nullable(),
  spread: PackLabel.nullable(),
  /** In `sequence` order. */
  cards: z.array(CardChip),
  /** The I Ching cast (M5), for a hexagram label in lists: `describeCast(cast.lines, methodData)`. Always sent. */
  cast: JsonObject.nullable().optional(),
  tags: z.array(z.string()),
  photo_count: z.int().min(0),
  /** Thumbnail of the first photo. */
  thumb_url: z.string().nullable(),
  interpretation_count: z.int().min(0),
  open_prediction_count: z.int().min(0),
  latest_outcome: FollowUpOutcome.nullable(),
  /** Set when the list was filtered with `q`. */
  snippet: Snippet.nullable(),
  created_at: Timestamp,
  updated_at: Timestamp,
  deleted_at: Timestamp.nullable(),
});
export type ReadingSummary = z.infer<typeof ReadingSummary>;
export const ReadingPage = page(ReadingSummary);

export const PlacementView = z.object({
  ...Placement.shape,
  /** The deck the card comes from: `deck_override ?? reading.deck_ref`. */
  deck_ref: z.string(),
  /** Null when the pinned deck version is not installed or lacks the key ("key missing" badge). */
  card: CardView.nullable(),
  orientation_label: z.string().nullable(),
  /** The spread position for a `position` card; null otherwise or when the spread is unavailable. */
  position: PositionView.nullable(),
});
export type PlacementView = z.infer<typeof PlacementView>;

export const AttachmentView = z.object({
  ...Attachment.shape,
  url: z.string(),
  thumb_url: z.string(),
});
export type AttachmentView = z.infer<typeof AttachmentView>;

export const InterpretationView = z.object({
  ...Interpretation.shape,
  /** `cards_referenced` entries that match no card of the draw in any locale (SPEC §10.2 rule 3). */
  invented_cards: z.array(z.string()),
});
export type InterpretationView = z.infer<typeof InterpretationView>;

/** The method pack a reading is shown with. Load its tables with `GET /api/methods/<shown>/data`. */
export const ReadingMethodPack = z.object({
  /** What the reading recorded at save; null when nothing was recorded (saved before packs were recorded). */
  recorded: PackRef.nullable(),
  /** The installed pack used for this view; null when no pack serves the method. */
  shown: PackRef.nullable(),
  shown_name: z.string().nullable(),
  /** The recorded pack is not installed: `shown` stands in, and the page must say so ("recorded with X, showing Y"). */
  substituted: z.boolean(),
});
export type ReadingMethodPack = z.infer<typeof ReadingMethodPack>;

export const ReadingDetail = z.object({
  reading: Reading,
  querent_name: z.string().nullable(),
  deck: PackLabel.nullable(),
  /** The pinned spread, expanded for this reading; null without a spread or when not installed. */
  spread: SpreadDetail.nullable(),
  /** In `sequence` order. */
  placements: z.array(PlacementView),
  attachments: z.array(AttachmentView),
  /** Accepted only, oldest first. */
  interpretations: z.array(InterpretationView),
  /** Of the accepted interpretations; group by `interpretation_id`. */
  predictions: z.array(Prediction),
  followups: z.array(FollowUp),
  revision_count: z.int().min(1),
  /**
   * Adapter facts (M5, ADR-0037) as in the bundle sidecar: `{ adapter, ...facts }`; null when the method has none.
   * Always sent; optional in the type so older fixtures and copies in the offline cache still parse.
   */
  facts: z.looseObject({ adapter: z.string() }).nullable().optional(),
  /** Non-blocking adapter findings (duplicate card, data not installed). Always sent. */
  warnings: z.array(ReadingWarning).optional(),
  /** Which method pack served this view (ADR-0045); null for methods without method data. */
  method_pack: ReadingMethodPack.nullable().optional(),
});
export type ReadingDetail = z.infer<typeof ReadingDetail>;

/** A soft delete or a restore: `deleted_at` is null after a restore. */
export const SoftDeleteState = z.object({ id: Id, deleted_at: Timestamp.nullable() });

/** Typed confirmation: `shortId(reading.id)` (the first 8 hex digits). */
export const PurgeBody = z.strictObject({ confirm: z.string().max(100) });
export const PurgeResult = z.object({
  id: Id,
  purged: z.object({
    revisions: z.int().min(0),
    interpretations: z.int().min(0),
    predictions: z.int().min(0),
    followups: z.int().min(0),
    attachments: z.int().min(0),
  }),
});

export const AttachmentUploadBody = z.strictObject({
  file: z.file().min(1),
  caption: z.string().trim().max(500).optional(),
  /** Keep non-GPS metadata (GPS is always stripped). */
  keep_metadata: flag().optional(),
});

export const SearchQuery = z.strictObject({
  q: z.string().trim().min(1).max(200),
  limit: count(1, 50).default(10),
});

export const TagCount = z.object({ ...Tag.shape, count: z.int().min(0) });
export type TagCount = z.infer<typeof TagCount>;

export const CardHit = z.object({
  card_ref: CardRef,
  canonical: CanonicalKey.nullable(),
  name: z.string(),
  deck: PackLabel,
  thumb_url: z.string().nullable(),
});

/** Global search. More readings: `GET /api/readings?q=…&sort=relevance&cursor=…`. */
export const SearchResult = z.object({
  readings: ReadingPage,
  cards: z.array(CardHit),
  tags: z.array(TagCount),
});
export type SearchResult = z.infer<typeof SearchResult>;

export const CardPageQuery = z.strictObject({
  /** Deck to resolve against; default: the settings default deck, else the newest deck with the card. */
  deck: PackIdOrRef.optional(),
  orientation: PlacementOrientationKey.optional(),
  ...pageQueryShape,
});

/** `GET /api/cards/:card` (card = canonical key or card ref). */
export const CardPage = z.object({
  card: CardView,
  deck: PackLabel,
  meaning: ResolvedMeaningView,
  /** Keys of the card's orientation model with their labels and how often each was recorded. */
  orientations: z.array(
    z.object({ key: z.string(), label: z.string().nullable(), count: z.int().min(0) }),
  ),
  /** Readings containing the card (canonical match across decks, else card_ref). */
  readings: ReadingPage,
  total: z.int().min(0),
});
export type CardPage = z.infer<typeof CardPage>;

/** Days are local dates in each reading's own tz. Span at most 400 days. */
export const CalendarQuery = z
  .strictObject({ from: IsoDate, to: IsoDate, kind: many(ReadingKind, 3).optional() })
  .superRefine((q, ctx) => {
    const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
    if (days < 0 || days > 400)
      ruleIssue(ctx, 'RANGE_INVALID', 'from..to must be 0 to 400 days', ['to']);
  });
export const CalendarDays = z.object({
  days: z.array(z.object({ date: IsoDate, count: z.int().min(1) })),
});

export const OpenLoopsQuery = z.strictObject({
  /** Include check-ins due before this instant (default: now + 7 days). Overdue ones always show. */
  until: Timestamp.optional(),
  ...pageQueryShape,
});
