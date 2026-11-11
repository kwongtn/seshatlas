// MRE R2a: the server runner (docs/handoffs/mre-contracts.md 7.2 and 7.5, ADR-0107). `startRun` makes one `worker_threads` worker for one
// derive, feeds it the input, forwards progress and heartbeats, enforces the time and memory budgets and ends the worker. Cancel is
// `terminate()`: a derive is a pure function, so a stopped one leaves nothing behind. The promise `done` never rejects and settles only
// after the thread has exited, so whoever counts running jobs can free the slot when it settles.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import {
  type DeriveInput,
  type DeriveResult,
  type Progress,
  RUNNER_TIMING,
  type RunnerErrorCode,
  WorkerEvent,
} from '@seshatlas/core';
import type { WorkerConfig } from './worker.js';

/** The old-generation heap of one job worker (contracts 7.5). Beyond it the thread dies and the job is `MEMORY`. */
export const WORKER_MEMORY_MB = 512;

export type RunOutcome =
  | { ok: true; result: DeriveResult }
  | { ok: false; code: RunnerErrorCode; detail?: string };

export interface RunOptions {
  /** The time budget (`max_job_seconds` x 1000), counted from the start of the call, loading the worker included. */
  maxJobMs: number;
  ephemerisDirs?: readonly string[];
  maxOldGenerationSizeMb?: number;
  /** No message for this long while the worker runs: it is lost (`RUNNER_TIMING.silence_ms`). */
  silenceMs?: number;
  /** Tests only: a worker file that speaks the same protocol. */
  workerFile?: URL;
  onProgress?(p: Progress): void;
  onHeartbeat?(atMs: number): void;
}

export interface Run {
  readonly done: Promise<RunOutcome>;
  /** Terminates the worker; `done` then settles with `CANCELLED` (unless it had settled already). */
  cancel(): void;
}

// From source (vitest, `tsx src/main.ts`) the worker is TypeScript and needs the tsx loader; in the bundle it is `rectify-worker.js`
// (scripts/build.mjs) next to `main.js`.
const FROM_SOURCE = import.meta.url.endsWith('.ts');

function target(override: URL | undefined): { file: URL; execArgv: string[] } {
  const file =
    override ?? new URL(FROM_SOURCE ? './worker.ts' : './rectify-worker.js', import.meta.url);
  if (!file.pathname.endsWith('.ts')) return { file, execArgv: [] };
  const tsx = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;
  return { file, execArgv: ['--import', tsx] };
}

export function startRun(job: string, input: DeriveInput, o: RunOptions): Run {
  const { file, execArgv } = target(o.workerFile);
  const config: WorkerConfig = { tag: 'rectify-job', ephemerisDirs: o.ephemerisDirs ?? [] };
  const worker = new Worker(file, {
    workerData: config,
    execArgv,
    resourceLimits: { maxOldGenerationSizeMb: o.maxOldGenerationSizeMb ?? WORKER_MEMORY_MB },
  });
  let outcome: RunOutcome | null = null;
  let silence: NodeJS.Timeout | undefined;
  let budget: NodeJS.Timeout | undefined;
  let cancelNow = (): void => {};

  const done = new Promise<RunOutcome>((resolve) => {
    const finish = (out: RunOutcome): void => {
      if (outcome) return;
      outcome = out;
      clearTimeout(budget);
      clearTimeout(silence);
      worker.terminate().then(
        () => resolve(out),
        () => resolve(out),
      );
    };
    const fail = (code: RunnerErrorCode, detail?: string): void =>
      finish({ ok: false, code, ...(detail ? { detail } : {}) });
    const watch = (): void => {
      clearTimeout(silence);
      silence = setTimeout(
        () => fail('WORKER_LOST', 'silence'),
        o.silenceMs ?? RUNNER_TIMING.silence_ms,
      );
      silence.unref();
    };

    budget = setTimeout(() => fail('TIME_BUDGET'), o.maxJobMs);
    budget.unref();
    cancelNow = () => fail('CANCELLED');

    worker.on('message', (raw: unknown) => {
      const m = WorkerEvent.safeParse(raw);
      if (!m.success) return fail('INTERNAL', 'protocol');
      const e = m.data;
      if (e.type === 'ready') {
        worker.postMessage({ type: 'start', job, input });
        return watch();
      }
      if (e.job !== job) return;
      watch();
      if (e.type === 'progress') o.onProgress?.(e.progress);
      else if (e.type === 'heartbeat') o.onHeartbeat?.(e.at_ms);
      else if (e.type === 'result') finish({ ok: true, result: e.result });
      else fail(e.code, e.detail);
    });
    worker.on('error', (err: Error & { code?: string }) =>
      err.code === 'ERR_WORKER_OUT_OF_MEMORY'
        ? fail('MEMORY')
        : fail('INTERNAL', (err.code ?? err.name).slice(0, 80)),
    );
    worker.on('exit', () => fail('WORKER_LOST', 'exit'));
  });
  return { done, cancel: () => cancelNow() };
}
