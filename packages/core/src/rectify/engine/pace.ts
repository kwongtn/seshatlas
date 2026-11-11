// MRE engine/ (E2b): progress and checkpoints without a clock. `derive` reads no clock (contracts 7.1), so "at least every 100 ms" is kept
// by WEIGHT: each kernel call adds its estimated cost (laptop milliseconds, see evaluate.ts) and a checkpoint is awaited whenever the
// sum passes `CHECKPOINT_COST_MS`. The same input therefore yields the same checkpoints on every runner.
import type { JobPhase, RunHooks } from '../types.js';

/** About a fifth of `RUNNER_TIMING.checkpoint_ms`: a phone that runs the kernels five times slower still checkpoints in 100 ms. */
export const CHECKPOINT_COST_MS = 15;

export class Pacer {
  private phase: JobPhase | null = null;
  private total = 0;
  private cost = 0;
  done = 0;

  constructor(private readonly hooks: RunHooks) {}

  private report(): void {
    if (this.phase) this.hooks.progress({ phase: this.phase, done: this.done, total: this.total });
  }

  /** Starts a phase (a phase with nothing to do is never begun). Awaits a checkpoint, so a cancelled job stops at once. */
  async begin(phase: JobPhase, total: number): Promise<void> {
    this.phase = phase;
    this.total = total;
    this.done = 0;
    this.cost = 0;
    this.report();
    await this.hooks.checkpoint();
  }

  /** One unit finished; `cost` is its estimated work in laptop milliseconds. */
  async work(cost: number, units = 1): Promise<void> {
    this.advance(units);
    this.cost += cost;
    if (this.cost < CHECKPOINT_COST_MS) return;
    this.cost = 0;
    this.report();
    await this.hooks.checkpoint();
  }

  /** Counts units that were planned but skipped (an empty chunk), without a checkpoint. */
  advance(units: number): void {
    this.done = Math.min(this.total, this.done + Math.max(0, units));
  }

  async end(): Promise<void> {
    this.done = this.total;
    this.report();
    await this.hooks.checkpoint();
  }

  checkpoint(): Promise<void> {
    return this.hooks.checkpoint();
  }
}
