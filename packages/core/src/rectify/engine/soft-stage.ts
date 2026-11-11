// MRE engine/ (E2b): the seam of the soft stage. A STUB: SO5 replaces this file whole (contracts 17) and keeps the signature.
// `derive` calls it with the survivors of the hard stage in `windows` and an `input` whose `technique_ids` are the techniques this
// runner can run (the others are already listed as unavailable). It returns the same time ranges with `support` filled (counts only:
// a soft rule never changes a start or an end), the audit rows of the events it scored, and the 紫微 charts made or skipped.
import type { AuditRow, DeriveInput, RunHooks, TimeWindow } from '../types.js';

export interface SoftStageResult {
  windows: TimeWindow[];
  audit: AuditRow[];
  charts: { made: number; skipped: number };
}

export async function runSoftStage(
  _input: DeriveInput,
  windows: readonly TimeWindow[],
  _hooks: RunHooks,
): Promise<SoftStageResult> {
  return { windows: [...windows], audit: [], charts: { made: 0, skipped: 0 } };
}
