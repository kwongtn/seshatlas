// Diagram packs (CP phase 2, ADR-0134): the loader and validator, the evaluator, the credit line and the closed limits. The barrel line in
// `chartviz/index.ts` is added by the integration phase; import from here until then.

export { type ArtResult, checkedPath, parseDiagramArt, segmentCount } from './art.js';
export { buildDiagramScene, type DiagramResult, evaluateDiagram } from './build.js';
export {
  type CreditOptions,
  diagramCreditLine,
  diagramShareable,
  readCredits,
} from './credits.js';
export { evalExpr, nameText, readPointer, textProblem } from './expr.js';
export {
  chartDiagramProblems,
  type ParseOptions,
  type ParseResult,
  parseChartDiagram,
} from './load.js';
export { derivedReadsPlace, PLACE_GATED_PROVIDERS, placeFreePatterns } from './place.js';
export {
  ART_LIMITS,
  ART_SCHEMA,
  type ArtItem,
  type ArtPath,
  CREDIT_USE,
  CREDIT_WHAT,
  type Credit,
  DIAGRAM_FAMILIES,
  DIAGRAM_LIBRARY_VERSION,
  DIAGRAM_LIMITS,
  DIAGRAM_PROVIDERS,
  DIAGRAM_ROLES,
  DIAGRAM_SCHEMA,
  type DiagramArt,
  type DiagramBuildOptions,
  DiagramError,
  type DiagramErrorCode,
  type DiagramFamily,
  type DiagramOption,
  type DiagramPack,
  type DiagramProvider,
  type DiagramRow,
  FMT_MODES,
  FUNCTIONS,
  PLACE_LAYERS,
  RESERVED_LAYERS,
} from './types.js';
