// MRE.2b B2: what one derive case runs. Isomorphic by design, like B1's kernels.ts: Node (the golden results, the "server runner" of
// the contract: the in-process `derive`) and the browser worker bundle import this same file, so a difference is the engine's.
// `buildDeriveInput` is the ONE constructor both runners use (contracts section 3); only the runner kind differs, and the kind is not
// part of `input_hash`.
import {
  buildDeriveInput,
  derive,
  deriveInputHash,
} from '../../../../packages/core/src/rectify/engine/index.js';
import type {
  AnswersMap,
  CaseSettings,
  QuestionPack,
  RunnerKind,
  TzSet,
} from '../../../../packages/core/src/rectify/types.js';

export interface DeriveParams {
  runner: RunnerKind;
  settings: CaseSettings;
  answers: AnswersMap;
  pack: QuestionPack;
  tz: TzSet;
}

/** The result as JSON text (so nothing depends on a structured-clone detail between engines), plus the hash computed on the side. */
export async function runDerive(p: DeriveParams): Promise<{ input_hash: string; json: string }> {
  const input = buildDeriveInput({ stage: 'hard', ...p });
  const result = await derive(input);
  return { input_hash: deriveInputHash(input), json: JSON.stringify(result) };
}
