// Method adapter contract (SPEC §6.6, §12.7). Adapters are pure: deck, spread and method data are
// passed in through `AdapterContext`, there is no file or database access, and nothing here draws,
// casts or interprets (P1, P2). Facts are counts and positions over what the person recorded.
import type { BundlePlacement } from '../bundle/input.js';
import type { PlacementRole } from '../domain/enums.js';
import type { DeckManifest, Lenient } from '../packs/types.js';

/** The part of a stored `Reading` or a validated `ReadingDraft` that adapters read (both fit). */
export interface ReadingLike {
  method: string;
  deck_ref: string | null;
  spread_ref: string | null;
  cast: Readonly<Record<string, unknown>> | null;
  placements: readonly {
    role: PlacementRole;
    position_key?: string | null | undefined;
    card_ref: string;
    deck_override?: string | null | undefined;
    rotation_deg?: number | undefined;
    sequence: number;
    face_down?: boolean | undefined;
    /** Derived by the server; computed from `rotation_deg` when absent (drafts). */
    orientation_key?: string | undefined;
  }[];
}

/** A cell of the reading's spread (`expandSpread` output fits; bundle positions fit too). */
export interface SpreadCell {
  key: string;
  order: number;
  /** Grid layouts: 1-based. */
  row?: number | undefined;
  col?: number | undefined;
  /** Lenormand house of the position, when the spread has houses. */
  house?: number | undefined;
  /** Free layouts: centre in [0, 1]. */
  x?: number | undefined;
  y?: number | undefined;
  allow_stack?: boolean | undefined;
}

export interface AdapterSpread {
  id: string;
  systems?: readonly string[] | undefined;
  allow_extra_cards: boolean;
  min_cards?: number | undefined;
  max_cards?: number | undefined;
  positions: readonly SpreadCell[];
}

/**
 * Parsed method-pack data files, merged: each file's top-level arrays are concatenated under their
 * key (`hexagrams`, `trigrams`). `mergeMethodData` builds it from `LoadedMethod.data`.
 */
export type MethodData = Readonly<Record<string, unknown>>;

export interface AdapterContext {
  /** Deck manifests by deck id (the pinned version the reading uses). */
  decks: Readonly<Record<string, Lenient<DeckManifest>>>;
  /** The reading's spread, expanded (`adapterSpread`); null when it has none or is not installed. */
  spread?: AdapterSpread | null | undefined;
  /** The method pack's data files (the `iching` adapter needs the hexagram and trigram tables). */
  method?: MethodData | null | undefined;
}

export interface ValidationIssue {
  severity: 'error' | 'warning';
  /** Stable code; never changes meaning. */
  code: string;
  /** JSON pointer into the reading, e.g. `/placements/2/position_key`. */
  pointer: string;
  /** Plain, safe to show: never echoes what the person typed. */
  message: string;
}

export interface ValidationResult {
  /** True when there is no `error` (warnings do not block). */
  ok: boolean;
  issues: ValidationIssue[];
}

/** Named `MethodBundleOptions` because `BundleOptions` is the bundle request body (domain/export). */
export interface MethodBundleOptions {
  /** Content locale chain, most preferred first (default `['en']`). */
  locale_chain?: readonly string[] | undefined;
  /** `iching`: list the nuclear hexagram (default true). */
  include_nuclear?: boolean | undefined;
}

/** What `derive` reads: placements already resolved against deck data (bundle input fits). */
export type FactPlacement = Pick<
  BundlePlacement,
  'role' | 'position_key' | 'card_ref' | 'sequence' | 'face_down' | 'orientation_key' | 'card'
> & {
  /** Facts read only the model's type (`none` cannot be reversed). */
  orientation_model: Pick<BundlePlacement['orientation_model'], 'type'>;
};

export interface FactsInput {
  /** In table order: positions by spread order, then extras by sequence. */
  placements: readonly FactPlacement[];
  spread: readonly SpreadCell[];
  cast: Readonly<Record<string, unknown>> | null;
  method: MethodData | null;
}

/** Hooks for `stats/` (descriptive only). */
export interface StatsHooks {
  /** Orthogonal neighbours (left/right, above/below) on a grid. */
  areAdjacent?: (a: { row: number; col: number }, b: { row: number; col: number }) => boolean;
}

export interface MethodAdapter<Facts = unknown> {
  id: string;
  inputKind: 'cards' | 'cast' | 'chart' | 'freeform' | 'none';
  /** Placements and/or cast against deck, spread and method data. */
  validate(reading: ReadingLike, ctx: AdapterContext): ValidationResult;
  /** Deterministic derived facts; null when there are none (freeform) or the cast is unusable. */
  deriveFacts(reading: ReadingLike, ctx: AdapterContext): Facts | null;
  /** The same from placements the caller already resolved (the bundle does). */
  derive(input: FactsInput): Facts | null;
  /** Markdown body for `## Method facts` (no heading); deterministic for the same inputs. */
  renderBundleSection(
    reading: Pick<ReadingLike, 'method'>,
    facts: Facts,
    opts: MethodBundleOptions,
  ): string;
  stats?: StatsHooks;
}
