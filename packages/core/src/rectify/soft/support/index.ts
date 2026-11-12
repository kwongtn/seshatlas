// MRE soft/support: support, shifted-window control and hold-out (brief SO5, docs/handoffs/mre-SO5-status.md). Replaces SO1's stub whole.
// `engine/soft-stage.ts` (`runSoftStage`) is the caller: it prepares the 紫微 charts, scores each window, its shifted copies and the
// hold-out, and returns the SAME time ranges with `support` filled.
export {
  CONTROL_SHIFTS_MIN,
  CONTROL_STEP_MIN,
  CONTROL_STEPS_PER_SIDE,
  shiftedWindow,
} from './control.js';
export { HOLDOUT_DROP, HOLDOUT_MIN_EVENTS, holdoutStable } from './holdout.js';
export { type FoldedRules, foldOutcomes, type RuleCount, ruleCounts } from './outcome.js';
export {
  type RuleOutcome,
  type ScoredEvent,
  type ScoreEnv,
  scoreWindow,
  softPredicates,
  type WindowScore,
} from './score.js';
