// Paste-back: trailer extraction, card cross-check, prediction drafts, language (SPEC §10.2).
// The Trailer schema itself is ../domain/trailer.ts. Owner: LLM-core.
export {
  type CardCrossCheck,
  crossCheckCards,
  type DrawnCard,
  type InventedCardWarning,
  normalizeCardName,
} from './cross-check.js';
export { extractTrailer, MAX_TRAILER_SCAN_CHARS, type TrailerExtraction } from './extract.js';
export { detectLanguage } from './language.js';
export { MAX_PREDICTION_CHARS, type PredictionDraft, predictionDrafts } from './predictions.js';
