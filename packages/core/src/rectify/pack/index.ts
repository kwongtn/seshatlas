// MRE pack/: the rectification pack adapter (brief P1, docs/handoffs/mre-contracts.md section 4.7, ADR-0105).
export { buildQuestionPack } from './build.js';
export {
  MAX_RULES,
  MAX_STRING,
  type PackProblem,
  type ParsedRectifyData,
  parseRectifyData,
  RECTIFY_DATA_FILES,
  rectifyDataIssues,
  rectifyPackHash,
} from './parse.js';
