// MRE engine/ (E2a): limits that are a function of the case settings, and the one error class of the helpers.
import { type CaseSettings, type DeriveLimits, RECTIFY_LIMITS } from '../types.js';

/** Questions offered after a derive (contracts 3: `limitsOf`). */
const NEXT_QUESTIONS = 5;

/** `settings` -> the knobs of a derive. A function of the settings, so it is not part of `input_hash` (contracts 4.9). */
export function limitsOf(settings: CaseSettings): DeriveLimits {
  return {
    max_charts: settings.max_charts,
    max_listed_windows: RECTIFY_LIMITS.max_listed_windows,
    next_questions: NEXT_QUESTIONS,
  };
}

/** A `RangeError` with a stable code: the server maps it to `VALIDATION_FAILED`, the web words it. The message carries no case data. */
export class RectifyRangeError extends RangeError {
  readonly code: 'VARIANTS_TOO_MANY' | 'RANGE_OUT_OF_SPAN';
  constructor(code: RectifyRangeError['code'], message: string) {
    super(message);
    this.name = 'RectifyRangeError';
    this.code = code;
  }
}
