// MRE engine/ (E2b): the one error `derive` raises on its own. A runner maps `code` to a `WorkerEvent` error; `detail` is a short
// technical word, never an answer, a name, a place or a window (contracts 7.2).
import type { RunnerErrorCode } from '../types.js';

export class DeriveError extends Error {
  readonly code: RunnerErrorCode;
  readonly detail: string | undefined;
  constructor(code: RunnerErrorCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'DeriveError';
    this.code = code;
    this.detail = detail;
  }
}
