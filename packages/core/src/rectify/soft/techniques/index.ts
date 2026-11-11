// MRE soft/techniques: reading the technique tables of a pack and the scoring types (brief SO1, ADR-0110).
export { NO_SCORE, type SoftEvent, softEvents, sumSoftScores } from './scoring.js';
export {
  chosenTechniques,
  defaultTechniqueIds,
  type EventPrecision,
  eventWhen,
  orbFor,
  ruleCitation,
  ruleSpecs,
  rulesForEvent,
} from './tables.js';
export {
  parseSignificator,
  SIGNIFICATOR_VOCABULARY,
  techniqueIssues,
} from './vocabulary.js';
