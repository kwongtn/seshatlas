// Statistics input (SPEC §5.14): the minimal shape the server assembles per reading. Descriptive only;
// nothing here picks, suggests or predicts a card.
import type { FollowUpOutcome, InterpretationStatus, PlacementRole } from '../domain/enums.js';

/** Deck data for a placement's card, from the deck manifest and its `correspondences`. */
export interface StatsCard {
  arcana?: string | null | undefined;
  suit?: string | null | undefined;
  rank?: string | null | undefined;
  /** `correspondences.element`; tarot falls back to the suit's default element. */
  element?: string | null | undefined;
}

export interface StatsPlacement {
  role: PlacementRole;
  /** `<deck-id>/<card-key>`. */
  card_ref: string;
  /** The deck the card came from (`deck_override`'s id, else the reading's). */
  deck_id: string;
  /** Cards in that deck version (the physical deck, extras included). */
  deck_size: number;
  /** Resolved canonical key, null when the deck has none for this card. */
  canonical: string | null;
  orientation_key: string;
  /** Null when the card is missing from the installed deck. */
  card: StatsCard | null;
  /** Grid cell from `expandSpread` (grid spreads only). */
  row?: number | null | undefined;
  col?: number | null | undefined;
  /** Lenormand house number of the position, when the spread has houses. */
  house?: number | null | undefined;
}

export interface StatsInterpretation {
  id: string;
  /** Only `accepted` counts (P10); others are ignored here as well as by the server's query. */
  status: InterpretationStatus;
  author: { type: 'human' } | { type: 'llm'; provider: string; model: string };
  prompt_ref: { template_id: string; template_version: number } | null;
  rating: number | null;
}

export interface StatsFollowUp {
  /** The interpretation whose prediction this follows up; null for a whole-reading follow-up. */
  interpretation_id: string | null;
  outcome: FollowUpOutcome;
}

/** One non-deleted reading with its placements, accepted interpretations and follow-ups. */
export interface StatsReading {
  id: string;
  method: string;
  /** The reading's deck id (no version), null for deckless methods. */
  deck_id: string | null;
  /** `self`, `anonymous`, or the querent entity's id. */
  querent: string;
  occurred_at: string;
  tz: string;
  question_category: string | null;
  tags: readonly string[];
  placements: readonly StatsPlacement[];
  interpretations: readonly StatsInterpretation[];
  followups: readonly StatsFollowUp[];
}

/** SPEC §5.14 filter. Lists must all match; `from` inclusive, `to` exclusive (on `occurred_at`). */
export interface StatsFilter {
  method?: string | undefined;
  deck?: string | undefined;
  /** Readings whose included placements contain every listed canonical key. */
  canonical?: readonly string[] | undefined;
  /** `self`, `anonymous` or an entity id. */
  querent?: string | undefined;
  date_range?: { from?: string | undefined; to?: string | undefined } | undefined;
  tags?: readonly string[] | undefined;
  /** Default `['position']`. */
  include_roles?: readonly PlacementRole[] | undefined;
}

/** Shared by every result row: counts and the share of the total they are part of. */
export interface CountRow {
  key: string;
  count: number;
  /** `count / total`, 0 when the total is 0. */
  share: number;
}
