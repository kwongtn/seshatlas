// Pack formats, validation and loading (SPEC §6). Browser-safe; filesystem readers live in
// `@seshatlas/core/node`.
export { isValidCanonicalKey } from './canonical.js';
export { orientationModelIssues } from './check-orientation.js';
export { BUILTIN_ADAPTERS, type PackContext, type PackManifest } from './context.js';
export {
  DEFAULT_PACK_LIMITS,
  isIgnoredPackPath,
  normalizePackPath,
  type PackFileContent,
  type PackFileKind,
  type PackFiles,
  type PackLimits,
  packFileKind,
  sniffImage,
} from './files.js';
export {
  PACK_ISSUE_CODES,
  type PackIssue,
  type PackIssueCode,
  type PackIssueSeverity,
  PackReadError,
  type PackValidationResult,
} from './issues.js';
export { type ParsePackResult, parsePack, validatePack } from './pack.js';
export { type SchemaName as PackSchemaName, schemaIssues } from './schema.js';
// OrientationModel, OrientationBand and PackKind are exported by ../domain (Zod); the generated
// shapes stay reachable as PackSchema.*.
export type * as PackSchema from './types.generated.js';
export {
  type AtlasRect,
  type CardMeaning,
  type DeckCard,
  type DeckManifest,
  type GuideBackgroundFile,
  type GuideEntry,
  type GuideEntryTarget,
  type GuideManifest,
  type GuideSource,
  type GuideTerm,
  type GuideTermsFile,
  type Lenient,
  type LoadedDeck,
  type LoadedGuide,
  type LoadedMethod,
  type LoadedOverlay,
  type LoadedPack,
  type LoadedPrompts,
  type LoadedSpread,
  type MeaningsFile,
  type MethodManifest,
  type OverlayCardPatch,
  type OverlayManifest,
  PACK_KINDS,
  type PromptBlock,
  type PromptsManifest,
  type PromptTemplate,
  type SpreadManifest,
  type SpreadPosition,
} from './types.js';
export { parseYaml as parseSafeYaml, type YamlResult } from './yaml.js';
export {
  invalidPath,
  readPackZip,
  readZipEntries,
  stripSingleRootFolder,
  type ZipPolicy,
} from './zip.js';
