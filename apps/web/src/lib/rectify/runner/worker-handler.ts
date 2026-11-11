// MRE.2b R1 (docs/handoffs/mre-contracts.md 7.2, 7.5): what the derive worker does with a message. It lives apart from the worker
// entry (`derive.worker.ts`) so a test can drive it with no Worker, a fake clock and a fake derive.
import {
  type Benchmark,
  DeriveError,
  type DeriveInput,
  type DeriveResult,
  derive,
  measureChartMs,
  RUNNER_TIMING,
  type RunHooks,
  type RunnerErrorCode,
  runBenchmark,
  type WorkerEvent,
  WorkerRequest,
} from '@seshatlas/core';

/**
 * The on-device benchmark runs in the worker, so the page never freezes for it and the costs are the ones a derive pays there.
 * It is not part of the shared `WorkerRequest` (types.ts is frozen): this pair is private to the browser runner.
 */
export type BenchRequest = { type: 'benchmark'; id: number; chart: boolean };
export type BenchEvent =
  | { type: 'benchmark'; id: number; benchmark: Benchmark }
  | { type: 'benchmark_failed'; id: number };
export type WorkerOut = WorkerEvent | BenchEvent;

export interface WorkerEnv {
  post(event: WorkerOut): void;
  now(): number;
  /** Resolves after the event loop had a turn (a `cancel` message can be read). */
  turn(): Promise<void>;
  /** Tests inject a fake; the worker uses the engine's own. */
  derive?: (input: DeriveInput, hooks: RunHooks) => Promise<DeriveResult>;
}

/** Progress is posted at most this often inside one phase; a new phase and the last step of a phase always go. */
const PROGRESS_EVERY_MS = 100;

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

/** A short technical word for the page, never data (contracts 7.2). */
function failure(e: unknown): { code: RunnerErrorCode; detail?: string } {
  if (e instanceof DeriveError) return { code: e.code, ...(e.detail ? { detail: e.detail } : {}) };
  return { code: 'INTERNAL', detail: e instanceof Error ? e.name.slice(0, 40) : 'unknown' };
}

export function createHandler(env: WorkerEnv): (data: unknown) => Promise<void> {
  const run = env.derive ?? derive;
  let active: { job: string; cancelled: boolean } | null = null;

  async function start(job: string, input: DeriveInput): Promise<void> {
    const me = { job, cancelled: false };
    active = me;
    const t0 = env.now();
    let lastMessage = t0;
    let lastProgress = Number.NEGATIVE_INFINITY;
    let lastPhase = '';
    const hooks: RunHooks = {
      progress(p) {
        const t = env.now();
        if (p.phase === lastPhase && p.done < p.total && t - lastProgress < PROGRESS_EVERY_MS)
          return;
        lastPhase = p.phase;
        lastProgress = lastMessage = t;
        env.post({ type: 'progress', job, progress: p });
      },
      async checkpoint() {
        await env.turn();
        if (me.cancelled) throw new DeriveError('CANCELLED');
        const t = env.now();
        if (t - lastMessage >= RUNNER_TIMING.heartbeat_ms) {
          lastMessage = t;
          env.post({ type: 'heartbeat', job, at_ms: Math.round(t - t0) });
        }
      },
    };
    try {
      env.post({ type: 'result', job, result: await run(input, hooks) });
    } catch (e) {
      env.post({ type: 'error', job, ...failure(e) });
    } finally {
      active = null;
    }
  }

  async function bench(id: number, chart: boolean): Promise<void> {
    try {
      // The kernels are timed first, cold, as a fresh derive would meet them; `measureChartMs` leaves its iztro import out of its figure.
      const base = runBenchmark({ runner: 'browser-worker', now: env.now });
      const chart_ms = chart ? await measureChartMs({ now: env.now }) : base.costs.chart_ms;
      env.post({
        type: 'benchmark',
        id,
        benchmark: { ...base, costs: { ...base.costs, chart_ms } },
      });
    } catch {
      env.post({ type: 'benchmark_failed', id });
    }
  }

  return async (data) => {
    if (!isRecord(data)) return;
    if (data.type === 'cancel') {
      if (active && data.job === active.job) active.cancelled = true;
      return;
    }
    if (data.type === 'benchmark') {
      const { id, chart } = data;
      if (typeof id !== 'number') return;
      if (active) env.post({ type: 'benchmark_failed', id });
      else await bench(id, chart === true);
      return;
    }
    const job = typeof data.job === 'string' ? data.job : null;
    if (data.type !== 'start' || !job) return;
    const req = WorkerRequest.safeParse(data);
    if (!req.success || req.data.type !== 'start') {
      env.post({ type: 'error', job, code: 'INPUT_INVALID', detail: 'schema' });
      return;
    }
    if (active) {
      env.post({ type: 'error', job, code: 'INTERNAL', detail: 'busy' });
      return;
    }
    await start(job, req.data.input);
  };
}
