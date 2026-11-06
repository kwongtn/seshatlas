// What the server gathers for one bundle (SPEC §10.1). Everything is data: no I/O, no clock. Pack text
// arrives as i18n values and is resolved here against `locale_chain`; record text arrives as stored and
// is redacted here. Lists are rendered in the order given unless noted.

import type { FollowUpOutcome } from '../domain/enums.js';
import type { BundleToggles, BundleVariant, RedactionProfile } from '../domain/export.js';
import type { Author } from '../domain/interpretation.js';
import type { OrientationModel } from '../domain/orientation-model.js';
import type { Placement, Reading } from '../domain/reading.js';
import type { ResolvedMeaning } from '../meanings/resolve.js';
import type { MethodData } from '../methods/types.js';
import type { I18N, Lenient, PromptBlock, PromptTemplate } from '../packs/types.js';
import type { TemplateObject } from '../prompts/template.js';
import type { RedactableEntity, RedactionOptions } from '../redaction/types.js';

export type BundleReading = Pick<
  Reading,
  | 'id'
  | 'kind'
  | 'method'
  | 'occurred_at'
  | 'tz'
  | 'location'
  | 'querent'
  | 'question'
  | 'question_category'
  | 'context_notes'
  | 'tags'
  | 'revision'
  | 'deck_ref'
  | 'spread_ref'
> & {
  /** `iching`: the six cast values (the adapter's input; the note is user text and never shown). */
  cast?: Reading['cast'] | undefined;
};

export interface BundleDeck {
  /** `<id>@<version>`. */
  ref: string;
  name: I18N;
  default_locale?: string | null | undefined;
  /** The deck's own model (cards may override it per placement). */
  orientation_model: OrientationModel;
  /** `export_policy.meanings_in_bundle` (default true). */
  meanings_in_bundle: boolean;
}

/** An expanded position (engine `expandSpread` output fits). */
export interface BundlePosition {
  key: string;
  order: number;
  label?: I18N | undefined;
  meaning?: I18N | undefined;
  /** Grid cell, house and free-layout centre (the `lenormand` facts read them). */
  row?: number | undefined;
  col?: number | undefined;
  house?: number | undefined;
  x?: number | undefined;
  y?: number | undefined;
}

export interface BundleSpread {
  ref: string;
  name: I18N;
  default_locale?: string | null | undefined;
  positions: readonly BundlePosition[];
}

/** Deck card data the bundle shows and the tarot facts read (`CardView` fits). */
export interface BundleCard {
  key: string;
  canonical: string | null;
  name: I18N;
  default_locale?: string | null | undefined;
  arcana?: string | null | undefined;
  suit?: string | null | undefined;
  rank?: string | null | undefined;
  number?: number | null | undefined;
  correspondences?: Readonly<Record<string, unknown>> | undefined;
}

export type BundlePlacement = Pick<
  Placement,
  | 'id'
  | 'role'
  | 'position_key'
  | 'clarifies'
  | 'card_ref'
  | 'deck_override'
  | 'rotation_deg'
  | 'orientation_key'
  | 'sequence'
  | 'face_down'
  | 'note'
> & {
  /** Null when the pinned deck version is gone or lacks the key; the bundle then shows `card_ref`. */
  card: BundleCard | null;
  /** The effective model for this card (engine `orientationModelFor`). */
  orientation_model: OrientationModel;
  /** `resolveMeaning(...)` with `spread: { id, position_key }` for position cards; null if unavailable. */
  meaning: Lenient<ResolvedMeaning> | null;
};

export interface RelatedCard {
  name: I18N;
  orientation_key: string;
}

/** A compact earlier reading for `## Related readings` (accepted interpretations' data only). */
export interface RelatedReading {
  id: string;
  occurred_at: string;
  tz: string;
  question: string;
  spread_name: I18N | null;
  /** In `sequence` order. */
  cards: readonly RelatedCard[];
  /** The latest follow-up, if any. */
  outcome: { outcome: FollowUpOutcome; text: string } | null;
  /** That follow-up's rating ("how useful in hindsight", the user's own judgement). */
  rating: number | null;
}

/** A ContextSnapshot's `rendered_text`, already resolved for the locale chain. */
export interface ContextText {
  provider_id: string;
  provider_version: string;
  text: string;
}

export interface BundleAttachment {
  /** File name as shown (never the bytes; images are never embedded). */
  name: string;
  caption: string | null;
}

export interface PreviousInterpretation {
  id: string;
  created_at: string;
  author: Author;
  body_markdown: string;
  /** The trailer's `summary`, when it had one. */
  summary: string | null;
}

export interface BundlePrompt {
  template: Lenient<PromptTemplate>;
  /** Every block available to the template (its own pack first). */
  blocks: readonly Lenient<PromptBlock>[];
}

export interface BundleInput {
  /** Null only for the `history` variant. */
  reading: BundleReading | null;
  deck: BundleDeck | null;
  spread: BundleSpread | null;
  /** Any order; the renderer orders positions by spread `order`, extras by `sequence`. */
  placements: readonly BundlePlacement[];
  /** The entity querent's record; null for `self`/`anonymous` (or an entity without data). */
  querent: RedactableEntity | null;
  /** Mentioned entities other than the querent. */
  entities: readonly RedactableEntity[];
  /**
   * Entities named in `related` or `previous` but not in this reading: never rendered, but their
   * names are redacted and their consent applies.
   */
  related_entities: readonly RedactableEntity[];
  /** Most recent first, at most 20; the renderer keeps the first `toggles.history`. */
  related: readonly RelatedReading[];
  /** `lunar`, `moon` snapshots: always shown when present. */
  calendar: readonly ContextText[];
  /** Planet snapshots: shown with `toggles.astro`. */
  astro: readonly ContextText[];
  /** The querent's derived charts: shown with `toggles.charts`. */
  charts: readonly ContextText[];
  attachments: readonly BundleAttachment[];
  prompt: BundlePrompt;
  /** `continue`: the accepted interpretation to recap. */
  previous: PreviousInterpretation | null;
  /** `history`: a short human description of the filter, used as the title. */
  history_label: string | null;
  /** Content locale chain, e.g. `["zh-CN", "zh-TW", "en"]`. */
  locale_chain: readonly string[];
  user: { name: string; locale: string };
  /** RFC 3339; only `{{now}}` reads it, so templates without it stay byte-stable. */
  now: string;
  redaction: {
    /** `settings.redaction_defaults[destination]` (clipboard for previews; MCP client default later). */
    destination_default: RedactionProfile;
    options?: RedactionOptions | undefined;
  };
  /** Extra template variables from providers, e.g. `{ ziwei: { yearly: "…" } }`. */
  variables?: TemplateObject | undefined;
  /** The method pack's merged data (`mergeMethodData`); the `iching` facts need the hexagram table. */
  method_data?: MethodData | undefined;
  /** Pack names the person wrote themselves (personal annotations): redacted like record text. */
  own_wording?: ReadonlySet<string> | undefined;
}

/** The person's choices (the parsed `BundleOptions` body fits). */
export interface RenderOptions {
  variant?: BundleVariant | undefined;
  toggles?: Readonly<BundleToggles> | undefined;
  /** Default 8000. */
  max_tokens?: number | undefined;
  /** A floor on top of the destination default and consents. */
  redaction_profile?: RedactionProfile | undefined;
  /** `continue`: the new follow-up question. */
  question?: string | undefined;
}
