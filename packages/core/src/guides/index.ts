// Guide packs (SPEC §6.10): the checks the pack validator runs on their text, the choice of the answering guide
// and the scope merge. Guide text is reference content, never the record: nothing under bundle/, redaction/ or the
// MCP code may import this folder (a test keeps it so, P7).
export {
  activeGuide,
  answeringGuides,
  BUILTIN_GUIDE_SCOPES,
  defaultGuide,
  type GuideChoice,
  sortScopes,
} from './choice.js';
export { type MarkdownFinding, type MarkdownFindingKind, markdownFindings } from './markdown.js';
export {
  type GuideFrom,
  type GuideInput,
  type MergedEntry,
  type MergedScope,
  type MergedTerm,
  mergeGuides,
  targetKey,
} from './merge.js';
export { P2_CATEGORY_TEXT, type P2Finding, p2Findings } from './p2.js';
export { P2_LANGUAGES, type P2Category, type P2Language, type P2Rule } from './p2-words.js';
export { type GuideDraft, guideDrafts, guideReviewCounts, type ReviewCounts } from './review.js';
