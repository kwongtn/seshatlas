// MRE engine/: the E2a helpers (docs/handoffs/mre-contracts.md section 2). E2b takes this barrel over and adds the derive pipeline.
export {
  activeHardQuestions,
  effectiveCapabilities,
  liveAnswers,
  requiredCapabilities,
} from './capabilities.js';
export { canonicalJson, deriveInputHash } from './hash.js';
export { buildDeriveInput } from './input.js';
export { limitsOf, RectifyRangeError } from './limits.js';
export { effectiveRange } from './range.js';
export { variantKey, variantsOf } from './variants.js';
