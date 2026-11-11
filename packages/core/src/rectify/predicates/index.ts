// MRE predicates/ (brief E1, docs/handoffs/mre-contracts.md section 2): the twelve hard predicate kinds as interval sets, and the margin rules.
export { KERNEL_CACHE_MAX_WEIGHT, KernelCache } from './cache.js';
export {
  acceptsValue,
  evaluateHard,
  type InertReason,
  inertReason,
  PredicateError,
  type PredicateErrorCode,
  predicateRequires,
} from './evaluate.js';
export { DEFAULT_MARGINS, resolveMargin } from './margins.js';
