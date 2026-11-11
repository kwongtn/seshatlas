// MRE engine/: the E2a helpers and the E2b derive pipeline (docs/handoffs/mre-contracts.md section 2, ADR-0106).
export {
  activeHardQuestions,
  effectiveCapabilities,
  liveAnswers,
  requiredCapabilities,
} from './capabilities.js';
export { type DeriveOptions, derive } from './derive.js';
export { DeriveError } from './error.js';
export { canonicalJson, deriveInputHash } from './hash.js';
export { buildDeriveInput } from './input.js';
export { limitsOf, RectifyRangeError } from './limits.js';
export { effectiveRange, TZ_PAD_DAYS } from './range.js';
export { runSoftStage, type SoftStageResult } from './soft-stage.js';
export { variantKey, variantsOf } from './variants.js';
