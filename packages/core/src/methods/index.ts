// Method adapters (SPEC §6.6, §12.7). Owner: methods (M5).
export { adapterSpread, mergeMethodData, resolvePlacements } from './common.js';
export { chebyshev, isAdjacent, isDiagonal, isKnight, layoutCells, manhattan } from './grid.js';
export {
  CAST_NOTE_MAX,
  CAST_TECHNIQUES,
  type CastTechnique,
  castLinesValid,
  describeCast,
  type HexagramRef,
  type IChingFacts,
  type TrigramRef,
} from './iching.js';
export { type DataProblem, ichingDataProblems, kingWenLines } from './iching-data.js';
export {
  type CastLine,
  CHANGING_LINES,
  type ChangingLines,
  castFromTyped,
  ENTRY_FROM,
  type EntryFrom,
  storedLine,
  type TypedField,
  type TypedKind,
  type TypedOptions,
  type TypedRead,
} from './iching-input.js';
export {
  HEXAGRAM_ORDERS,
  type HexagramOrder,
  hexagramBits,
  hexagramNumber,
} from './iching-order.js';
export {
  type Regroup,
  type RegroupHalf,
  type RegroupPair,
  regroup,
  TRIGRAM_KEYS,
  type TrigramKey,
} from './iching-regroup.js';
export type { LenormandCard, LenormandFacts, Pair } from './lenormand.js';
export type { OracleFacts } from './oracle.js';
export {
  activeMethodPack,
  defaultMethodPack,
  type MethodPackChoice,
  type MethodPackResolution,
  type MethodPackWish,
  methodPackRef,
  resolveMethodPack,
} from './pack-choice.js';
export type { PlayingCardsFacts } from './playing-cards.js';
export {
  type AdapterId,
  adapterIds,
  adapters,
  deriveFacts,
  getAdapter,
  renderBundleSection,
  validateReading,
} from './registry.js';
export type { RunesFacts } from './runes.js';
export type {
  AdapterContext,
  AdapterSpread,
  FactPlacement,
  FactsInput,
  MethodAdapter,
  MethodBundleOptions,
  MethodData,
  ReadingLike,
  SpreadCell,
  StatsHooks,
  ValidationIssue,
  ValidationResult,
} from './types.js';
