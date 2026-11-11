// MRE engine/ (E2a): the ONE constructor of a `DeriveInput`, used by the server runner and the web (contracts 3).
import {
  type AnswersMap,
  type CaseSettings,
  type DeriveInput,
  type DeriveStage,
  type QuestionPack,
  RECTIFY_ENGINE_VERSION,
  RUNNER_PROVIDES,
  type RunnerKind,
  type TimeWindow,
  type TzSet,
} from '../types.js';
import { limitsOf } from './limits.js';

/** The capabilities are what the runner provides (sorted); `derive` narrows them with `effectiveCapabilities`. */
export function buildDeriveInput(a: {
  stage: DeriveStage;
  settings: CaseSettings;
  answers: AnswersMap;
  pack: QuestionPack;
  tz: TzSet;
  runner: RunnerKind;
  windows?: TimeWindow[];
  technique_ids?: string[];
}): DeriveInput {
  return {
    stage: a.stage,
    engine_version: RECTIFY_ENGINE_VERSION,
    settings: a.settings,
    answers: a.answers,
    pack: a.pack,
    tz: a.tz,
    capabilities: [...RUNNER_PROVIDES[a.runner]].sort(),
    limits: limitsOf(a.settings),
    ...(a.windows ? { windows: a.windows } : {}),
    ...(a.technique_ids ? { technique_ids: a.technique_ids } : {}),
  };
}
