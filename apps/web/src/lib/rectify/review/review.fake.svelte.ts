// Test only (MRE.3 U6): a run store with the surface the Review screen reads, as plain fields the test sets.
import type { DeriveResult, EstimateLevel, QuestionPack, RunnerKind } from '@seshatlas/core';
import type { RunStatus } from '../run/run.svelte.js';
import type { ReviewRun } from './review.js';

export class FakeRun implements ReviewRun {
  pack = $state.raw<QuestionPack | null>(null);
  result = $state.raw<DeriveResult | null>(null);
  resultCurrent = $state(false);
  level = $state.raw<EstimateLevel | null>('auto');
  status = $state.raw<RunStatus>('done');
  ranOn = $state.raw<RunnerKind | null>(null);
  runs: ({ confirmed?: boolean } | undefined)[] = [];

  async run(opts?: { confirmed?: boolean }): Promise<boolean> {
    this.runs.push(opts);
    return true;
  }

  /** A result for the answers as they are now, as the run store delivers one. */
  deliver(result: DeriveResult, ranOn: RunnerKind = 'browser-worker'): void {
    this.result = result;
    this.resultCurrent = true;
    this.status = 'done';
    this.ranOn = ranOn;
  }
}
