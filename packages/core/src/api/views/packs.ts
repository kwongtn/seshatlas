// Pack catalog responses (decks, cards, meanings, spreads, prompts, overlays). Display text is
// resolved by the server in the user's locale chain; `*_i18n` carries the raw object where the UI
// needs every locale (type-ahead). URLs are built by the server from the route table.
import { z } from 'zod';
import {
  BlockId,
  CanonicalKey,
  CardKey,
  CardRef,
  I18nObject,
  JsonObject,
  Locale,
  MethodId,
  OrientationKey,
  PackId,
  PackRef,
  PlacementOrientationKey,
  PositionKey,
  ruleIssue,
  Semver,
  TemplateId,
  Timestamp,
} from '../../domain/common.js';
import { BundleVariant } from '../../domain/export.js';
import { OrientationModel, OrientationType } from '../../domain/orientation-model.js';
import { PackInstall } from '../../domain/records.js';
import { count, many } from '../../domain/wire.js';

const packBase = {
  ref: PackRef,
  id: PackId,
  version: Semver,
  name: z.string(),
  name_i18n: I18nObject,
  description: z.string().nullable(),
  source: PackInstall.shape.source,
  enabled: z.boolean(),
  /** The newest installed version of this pack id. */
  latest: z.boolean(),
  private: z.boolean(),
  license_spdx: z.string(),
};

/** Display reference to a pinned pack (`installed: false` when that version is gone). */
export const PackLabel = z.object({ ref: PackRef, name: z.string(), installed: z.boolean() });
export type PackLabel = z.infer<typeof PackLabel>;

export const DeckSummary = z.object({
  ...packBase,
  system: MethodId,
  structure_type: z.enum(['tarot-78', 'numbered', 'suits-ranks', 'freeform']),
  card_count: z.int().min(0),
  orientation_type: OrientationType,
  share_pack: z.boolean(),
  images_in_bundle: z.boolean(),
  /** May a client report show the card images (M9 D12)? Always sent; optional so older copies parse. */
  images_in_report: z.boolean().optional(),
  back_image_url: z.string().nullable(),
  /** Locales the deck has text in (the card-language select offers them). */
  locales: z.array(Locale).default([]),
});
export type DeckSummary = z.infer<typeof DeckSummary>;

export const CardView = z.object({
  key: CardKey,
  card_ref: CardRef,
  canonical: CanonicalKey.nullable(),
  name: z.string(),
  name_i18n: I18nObject,
  number: z.int().nullable(),
  arcana: z.enum(['major', 'minor']).nullable(),
  suit: z.string().nullable(),
  rank: z.string().nullable(),
  reversible: z.boolean(),
  /** Effective model (engine `orientationModelFor`): the card override or the deck's; `none` if not reversible. */
  orientation_model: OrientationModel,
  image_url: z.string().nullable(),
  thumb_url: z.string().nullable(),
  correspondences: JsonObject,
  tags: z.array(z.string()),
});
export type CardView = z.infer<typeof CardView>;

export const DeckDetail = z.object({
  ...DeckSummary.shape,
  orientation_model: OrientationModel,
  /** Resolved label for every orientation key of the deck model and of card overrides. */
  orientation_labels: z.record(z.string(), z.string()),
  /** Resolved suit names (`structure.suit_names`), for the picker's suit groups. */
  suit_names: z.record(z.string(), z.string()),
  locales: z.array(Locale),
  default_locale: Locale.nullable(),
  reading_conventions: z.object({
    reversals: z.boolean().nullable(),
    combination_based: z.boolean().nullable(),
    notes: z.string().nullable(),
  }),
  cards: z.array(CardView),
});
export type DeckDetail = z.infer<typeof DeckDetail>;

export const ImageQuery = z.strictObject({ size: z.enum(['full', 'thumb']).default('full') });

export const MeaningQuery = z
  .strictObject({
    orientation: PlacementOrientationKey.default('upright'),
    /** Spread id (any version) for the position-specific note. */
    spread: PackId.optional(),
    position: PositionKey.optional(),
    /** Overrides the settings locale chain. */
    locales: many(Locale, 10).optional(),
  })
  .superRefine((q, ctx) => {
    if (q.position && !q.spread)
      ruleIssue(ctx, 'SPREAD_REQUIRED', 'position needs spread', ['spread']);
  });

const MeaningLayerView = z.object({
  kind: z.enum(['deck', 'base', 'overlay', 'personal']),
  id: z.string(),
  version: z.string(),
  locale: z.string().exactOptional(),
});

/** SPEC §5.7 `ResolvedMeaning`; the engine's `resolveMeaning` result is returned as is (parity-tested). */
export const ResolvedMeaningView = z.object({
  card_key: z.string(),
  orientation_key: z.string(),
  /** The `by_orientation` key whose text is shown (the key, its band fallback, or `upright`). */
  orientation_text_key: z.string().exactOptional(),
  keywords: z.array(z.string()),
  text: z.string().exactOptional(),
  orientation_text: z.string().exactOptional(),
  position_text: z.string().exactOptional(),
  correspondences: JsonObject,
  notes: z.array(
    z.object({ text: z.string(), layer: MeaningLayerView, date: z.string().exactOptional() }),
  ),
  sources: z.array(
    z.object({
      field: z.enum([
        'keywords',
        'text',
        'orientation_text',
        'position_text',
        'correspondences',
        'notes',
      ]),
      layer: MeaningLayerView,
      op: z.enum(['set', 'replace', 'add', 'remove', 'merge', 'append']),
    }),
  ),
});
export type ResolvedMeaningView = z.infer<typeof ResolvedMeaningView>;

export const SpreadSummary = z.object({
  ...packBase,
  systems: z.array(z.string()),
  layout_type: z.enum(['free', 'grid', 'none']),
  position_count: z.int().min(0),
  min_cards: z.int().nullable(),
  max_cards: z.int().nullable(),
  allow_extra_cards: z.boolean(),
  /** The positions' meanings await the owner's confirmation (SPEC §17 Q4); the UI shows a note. */
  needs_owner_review: z.boolean().default(false),
});
export type SpreadSummary = z.infer<typeof SpreadSummary>;

/** An expanded position (engine `expandSpread`): listed, grid-generated or `line-N`. */
export const PositionView = z.object({
  key: PositionKey,
  order: z.int().min(1),
  /** Resolved; falls back to the key. */
  label: z.string(),
  meaning: z.string().nullable(),
  /** Card centre and width as fractions of the layout; null where the layout has no geometry. */
  x: z.number().nullable(),
  y: z.number().nullable(),
  w: z.number().nullable(),
  /** Visual rotation in degrees (e.g. the crossing card). */
  rotation: z.number(),
  optional: z.boolean(),
  allow_stack: z.boolean(),
  group: z.string().nullable(),
  row: z.int().nullable(),
  col: z.int().nullable(),
  house: z.int().nullable(),
  generated: z.boolean(),
});
export type PositionView = z.infer<typeof PositionView>;

export const SpreadQuery = z.strictObject({
  /** For `min_cards`/`max_cards` lines: how many positions to expand (default `max_cards`). */
  cards: count(1, 999).optional(),
});

export const SpreadDetail = z.object({
  ...SpreadSummary.shape,
  instructions: z.string().nullable(),
  layout: z.object({
    type: z.enum(['free', 'grid', 'none']),
    aspect: z.number().nullable(),
    cols: z.int().nullable(),
    rows: z.int().nullable(),
  }),
  positions: z.array(PositionView),
});
export type SpreadDetail = z.infer<typeof SpreadDetail>;

export const PromptCategory = z.enum([
  'persona',
  'method',
  'context',
  'question',
  'output',
  'guardrail',
]);

export const PromptCatalog = z.object({
  blocks: z.array(
    z.object({
      id: BlockId,
      category: PromptCategory,
      title: z.string(),
      body: z.string().nullable(),
      toggle: z.string().nullable(),
      methods: z.array(z.string()),
      pack_ref: PackRef,
    }),
  ),
  templates: z.array(
    z.object({
      id: TemplateId,
      version: z.int().min(1),
      name: z.string(),
      description: z.string().nullable(),
      blocks: z.array(BlockId),
      order_mode: z.enum(['category', 'manual']),
      default_toggles: JsonObject,
      default_variant: BundleVariant,
      variables: z.record(z.string(), z.string()),
      pack_ref: PackRef,
    }),
  ),
});
export type PromptCatalog = z.infer<typeof PromptCatalog>;

/** One card patch (SPEC §6.4 merge semantics; schemas/overlay.v1.json `$defs/patch`). */
const PersonalPatch = z.strictObject({
  keywords: z.array(z.string().max(100)).max(50).optional(),
  keywords_add: z.array(z.string().max(100)).max(50).optional(),
  keywords_remove: z.array(z.string().max(100)).max(50).optional(),
  text: z.string().max(20_000).optional(),
  by_orientation: z.record(OrientationKey, z.string().max(20_000)).optional(),
  notes: z.string().max(20_000).optional(),
  correspondences: JsonObject.optional(),
});

const personalFields = {
  /** Locale the person writes in (the overlay's `locale`). */
  locale: Locale,
  cards: z.record(CardKey, PersonalPatch),
  /** `{ <spread-id>: { <position-key>: { <card-key>: text } } }` */
  position_meanings: z.record(
    PackId,
    z.record(PositionKey, z.record(CardKey, z.string().max(5000))),
  ),
};

/** `PUT /api/overlays/personal/:deck_id` (whole document; always applied last). */
export const PersonalOverlayInput = z.strictObject(personalFields);
export type PersonalOverlayInput = z.input<typeof PersonalOverlayInput>;

export const PersonalOverlay = z.object({
  deck_id: PackId,
  ...personalFields,
  /** Null until first saved. */
  updated_at: Timestamp.nullable(),
});
export type PersonalOverlay = z.infer<typeof PersonalOverlay>;

export const InstalledPack = z.object({ ...PackInstall.shape, ref: PackRef, name: z.string() });
export type InstalledPack = z.infer<typeof InstalledPack>;

/** A school (ziwei, bazi) or an orb preset (western-astrology) a chart-data pack offers (ADR-0052, ADR-0054). */
export const MethodChoice = z.object({
  id: z.string(),
  /** In the person's language chain. */
  name: z.string(),
  description: z.string().nullable(),
  source: z.string().nullable(),
});
export type MethodChoice = z.infer<typeof MethodChoice>;

/** An installed method pack (M5): `GET /api/methods`. */
export const MethodSummary = z.object({
  id: PackId,
  name: z.string(),
  version: Semver,
  ref: PackRef,
  adapter: z.string(),
  input_kind: z.enum(['cards', 'cast', 'chart', 'freeform', 'questionnaire', 'none']),
  source: PackInstall.shape.source,
  /** Added in ADR-0045 for the Method packs list; always sent, optional so older copies parse. */
  description: z.string().nullable().optional(),
  license_spdx: z.string().optional(),
  /** Who published it (`builtin` or the author's own words); chart-style packs show it beside the licence. */
  publisher: z.string().nullable().optional(),
  /** Locales the pack's names come in. */
  locales: z.array(z.string()).optional(),
  /** The pack new readings of this adapter use (the person's choice, else the default). */
  active: z.boolean().optional(),
  /** The built-in's place for the adapter: what shows when nothing is chosen. */
  default: z.boolean().optional(),
  /** ziwei, bazi packs: the schools the pack offers and the one it names default (null: none). Absent for other adapters. */
  schools: z.array(MethodChoice).optional(),
  default_school: z.string().nullable().optional(),
  /** western-astrology packs: the orb presets and the default one. */
  presets: z.array(MethodChoice).optional(),
  default_preset: z.string().nullable().optional(),
});
export type MethodSummary = z.infer<typeof MethodSummary>;
export const MethodList = z.object({ items: z.array(MethodSummary) });

/** `GET /api/methods/:id/data`: the pack's data tables merged (`mergeMethodData`); `describeCast` reads them. */
export const MethodDataView = z.object({
  ...MethodSummary.shape,
  data: z.record(z.string(), z.unknown()),
});
export type MethodDataView = z.infer<typeof MethodDataView>;

/** A non-blocking adapter finding; `pointer` is relative to the reading (no `/body` prefix). */
export const ReadingWarning = z.object({
  severity: z.literal('warning'),
  code: z.string(),
  pointer: z.string(),
  message: z.string(),
});
export type ReadingWarning = z.infer<typeof ReadingWarning>;

/** A pack validator finding (engine `Issue`). */
export const PackIssueView = z.object({
  code: z.string(),
  severity: z.enum(['error', 'warning']),
  message: z.string(),
  hint: z.string().exactOptional(),
  file: z.string().exactOptional(),
  pointer: z.string().exactOptional(),
  line: z.int().exactOptional(),
  column: z.int().exactOptional(),
});

export const PackImportBody = z.strictObject({
  file: z.file().min(1),
  /** Answer to PACK_CONFLICT: replace the installed pack, or install this one under a suffixed id. */
  on_conflict: z.enum(['replace', 'rename']).optional(),
  /**
   * A `chart-diagram` pack only (CP phase 3): the importer acknowledges that they have the right to use and store it, the sentence
   * `DIAGRAM_RESPONSIBILITY_KEY` names, as `GlyphInstallBody.ack` does. The server requires it for that kind of zip and ignores it
   * for any other.
   */
  ack: z.literal('true').optional(),
});

export const PackImportResult = z.object({
  installed: z.array(InstalledPack),
  warnings: z.array(PackIssueView),
});
export type PackImportResult = z.infer<typeof PackImportResult>;
