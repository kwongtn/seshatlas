// Pack document types. The manifest shapes are generated from SPEC Appendix A (ADR-0002);
// this file adds the loaded-pack shapes returned by `parsePack`.
import type {
  DeckManifest,
  GuideBackgroundFile,
  GuideManifest,
  GuideTermsFile,
  MeaningsFile,
  MethodManifest,
  OverlayManifest,
  PromptsManifest,
  SpreadManifest,
} from './types.generated.js';

export type {
  CardMeaning,
  DeckCard,
  DeckImages,
  DeckManifest,
  DeckStructure,
  ExportPolicy,
  GuideBackgroundFile,
  GuideEntry,
  GuideEntryTarget,
  GuideManifest,
  GuidePackTarget,
  GuideReview,
  GuideSource,
  GuideTerm,
  GuideTermsFile,
  I18N,
  License,
  MeaningsFile,
  MethodManifest,
  OrientationBand,
  OrientationModel,
  OverlayCardPatch,
  OverlayManifest,
  PromptBlock,
  PromptsManifest,
  PromptTemplate,
  ReadingConventions,
  Requires,
  SpreadHouses,
  SpreadLayout,
  SpreadManifest,
  SpreadPosition,
} from './types.generated.js';

/**
 * `T` as it arrives from JSON or a Zod-inferred API type: optional fields may also be `undefined`
 * and arrays may be readonly. Public engine functions accept this so callers need no casts under
 * `exactOptionalPropertyTypes`.
 */
export type Lenient<T> = T extends readonly (infer U)[]
  ? readonly Lenient<U>[]
  : T extends object
    ? { [K in keyof T]: undefined extends T[K] ? Lenient<T[K]> | undefined : Lenient<T[K]> }
    : T;

export type PackKind = 'deck' | 'overlay' | 'spread' | 'method' | 'prompts' | 'guide';

export const PACK_KINDS: readonly PackKind[] = [
  'deck',
  'overlay',
  'spread',
  'method',
  'prompts',
  'guide',
];

/** `{ x, y, w, h }` in pixels of the atlas image. */
export interface AtlasRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface LoadedBase {
  /** Manifest path inside the file map. */
  path: string;
  /** Directory the manifest's relative references resolve against ('' = root). */
  base: string;
}

export interface LoadedDeck extends LoadedBase {
  kind: 'deck';
  manifest: DeckManifest;
  /** One entry per `meanings/<locale>.yaml` found, in `locales` order. */
  meanings: MeaningsFile[];
  /** Card key -> image path in the file map (files mode), when the file exists. */
  images: Record<string, string>;
  back?: string;
  /** Atlas mode: image path plus the per-card rectangles. */
  atlas?: { image: string; map: Record<string, AtlasRect> };
}

export interface LoadedOverlay extends LoadedBase {
  kind: 'overlay';
  manifest: OverlayManifest;
}

export interface LoadedSpread extends LoadedBase {
  kind: 'spread';
  manifest: SpreadManifest;
}

export interface LoadedPrompts extends LoadedBase {
  kind: 'prompts';
  manifest: PromptsManifest;
}

export interface LoadedMethod extends LoadedBase {
  kind: 'method';
  manifest: MethodManifest;
  /** Parsed `data[]` files, keyed by the reference as written in the manifest. */
  data: Record<string, unknown>;
  cast_schema?: unknown;
  bundle_template?: string;
}

/** A guide pack (SPEC §6.10): the validated `terms/<locale>.yaml` and `background/<locale>.yaml` files, in `locales` order. */
export interface LoadedGuide extends LoadedBase {
  kind: 'guide';
  manifest: GuideManifest;
  terms: GuideTermsFile[];
  background: GuideBackgroundFile[];
}

export type LoadedPack =
  | LoadedDeck
  | LoadedOverlay
  | LoadedSpread
  | LoadedPrompts
  | LoadedMethod
  | LoadedGuide;
