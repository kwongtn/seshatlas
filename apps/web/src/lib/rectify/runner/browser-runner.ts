// MRE.2b R1 (docs/handoffs/mre-contracts.md 7.2, 7.5): the client of the browser runner. One module Web Worker at a time per tab;
// progress by message; cancel is `terminate()`; a watchdog declares the worker lost after `RUNNER_TIMING.silence_ms` without a message.
// Derive is pure, so a cancelled or lost job leaves nothing to undo and the previous result stays as it was.
import {
  Benchmark,
  type DeriveInput,
  type DeriveResult,
  type Progress,
  RUNNER_TIMING,
  type RunnerErrorCode,
  WorkerEvent,
  type WorkerRequest,
} from '@seshatlas/core';
import type { BenchRequest } from './worker-handler.js';

/** A job ended without a result. `code` is the runner's (types.ts `RUNNER_ERROR_CODES`); `detail` is a short technical word, never data. */
export class RunnerError extends Error {
  readonly code: RunnerErrorCode;
  readonly detail: string | undefined;
  constructor(code: RunnerErrorCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'RunnerError';
    this.code = code;
    this.detail = detail;
  }
}

/** The part of a `Worker` the runner uses; tests pass a shim. */
export interface WorkerLike {
  postMessage(message: WorkerRequest | BenchRequest): void;
  terminate(): void;
  onmessage: ((e: MessageEvent) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
  onmessageerror: ((e: MessageEvent) => void) | null;
}

export interface BrowserRunnerOptions {
  createWorker?: () => WorkerLike;
  /** Tests only. */
  silenceMs?: number;
}

export interface DeriveRun {
  readonly job: string;
  /** Settles once: the result, or a `RunnerError` (`CANCELLED`, `WORKER_LOST`, ...). */
  readonly result: Promise<DeriveResult>;
  cancel(): void;
}

// The literal `new Worker(new URL(...))` form is what Vite looks for to build the worker as a chunk of its own.
const viteWorker = (): WorkerLike =>
  new Worker(new URL('./derive.worker.ts', import.meta.url), { type: 'module' });

interface Live {
  worker: WorkerLike;
  ready: boolean;
  /** Callers of `warm()` waiting for the worker's `ready`. */
  waiting: { ok(): void; fail(e: RunnerError): void }[];
}
interface ActiveJob {
  id: string;
  progress: ((p: Progress) => void) | undefined;
  resolve(r: DeriveResult): void;
  reject(e: RunnerError): void;
  /** Settles (never rejects) when the job is over, however it ended. */
  settled: Promise<unknown>;
}
interface ActiveBench {
  id: number;
  ok(b: Benchmark): void;
  fail(e: RunnerError): void;
}

/** The benchmark is taken once per session (contracts 7.3), not once per runner or per case; `chart` also answers a plain request. */
const session: { plain?: Promise<Benchmark>; chart?: Promise<Benchmark> } = {};
/** Tests only. */
export function forgetSessionBenchmark(): void {
  delete session.plain;
  delete session.chart;
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

export class BrowserRunner {
  private readonly create: () => WorkerLike;
  private readonly silenceMs: number;
  private live: Live | null = null;
  private job: ActiveJob | null = null;
  private bench: ActiveBench | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private seq = 0;

  constructor(options: BrowserRunnerOptions = {}) {
    this.create = options.createWorker ?? viteWorker;
    this.silenceMs = options.silenceMs ?? RUNNER_TIMING.silence_ms;
  }

  /** True while a job runs. */
  get running(): boolean {
    return this.job !== null;
  }

  /** Creates the worker now (on entering a case) and resolves when it says `ready`. */
  async warm(): Promise<void> {
    const live = this.worker();
    if (live.ready) return;
    await new Promise<void>((ok, fail) => {
      live.waiting.push({ ok, fail });
      this.rearm();
    });
  }

  /** Starts a derive. One at a time: a job already running is cancelled first (its `result` rejects with `CANCELLED`). */
  start(input: DeriveInput, on: { progress?: (p: Progress) => void } = {}): DeriveRun {
    if (this.job || this.bench) this.drop(new RunnerError('CANCELLED'));
    const id = `job-${++this.seq}`;
    let resolve!: (r: DeriveResult) => void;
    let reject!: (e: RunnerError) => void;
    const result = new Promise<DeriveResult>((ok, fail) => {
      resolve = ok;
      reject = fail;
    });
    // The caller owns the rejection; this only keeps an ignored one from being reported as unhandled.
    const settled = result.then(
      () => undefined,
      () => undefined,
    );
    this.job = { id, progress: on.progress, resolve, reject, settled };
    try {
      this.worker().worker.postMessage({ type: 'start', job: id, input });
      this.rearm();
    } catch (e) {
      this.drop(e instanceof RunnerError ? e : new RunnerError('INTERNAL', 'post'));
    }
    return { job: id, result, cancel: () => this.cancel(id) };
  }

  /** The unit costs of this device, measured once per session in the worker. `chart` also times a 紫微 chart (loads `iztro`). */
  benchmark(opts: { chart?: boolean } = {}): Promise<Benchmark> {
    const chart = opts.chart === true;
    const hit = chart ? session.chart : (session.chart ?? session.plain);
    if (hit) return hit;
    const slot = chart ? 'chart' : 'plain';
    const p: Promise<Benchmark> = this.measure(chart).catch((e: unknown) => {
      if (session[slot] === p) delete session[slot]; // a failure is not remembered
      throw e;
    });
    session[slot] = p;
    return p;
  }

  /** Leaving the case: terminate the worker. A job in flight rejects with `CANCELLED`. */
  dispose(): void {
    this.drop(new RunnerError('CANCELLED'));
  }

  private cancel(id: string): void {
    if (this.job?.id === id) this.drop(new RunnerError('CANCELLED'));
  }

  private worker(): Live {
    if (this.live) return this.live;
    let worker: WorkerLike;
    try {
      worker = this.create();
    } catch {
      throw new RunnerError('UNAVAILABLE', 'no_worker');
    }
    const live: Live = { worker, ready: false, waiting: [] };
    worker.onmessage = (e) => this.onMessage(live, e.data);
    worker.onerror = () => this.lose(live, 'WORKER_LOST', 'worker_error');
    worker.onmessageerror = () => this.lose(live, 'INTERNAL', 'message_error');
    this.live = live;
    return live;
  }

  private async measure(chart: boolean): Promise<Benchmark> {
    // A benchmark beside a running derive would measure the derive.
    while (this.job) await this.job.settled;
    const live = this.worker();
    return new Promise<Benchmark>((ok, fail) => {
      const id = ++this.seq;
      this.bench = { id, ok, fail };
      live.worker.postMessage({ type: 'benchmark', id, chart });
      this.rearm();
    });
  }

  private onMessage(live: Live, data: unknown): void {
    if (this.live !== live) return; // a worker that was terminated or replaced
    try {
      if (isRecord(data) && (data.type === 'benchmark' || data.type === 'benchmark_failed')) {
        const bench = this.bench;
        if (!bench || data.id !== bench.id) return;
        this.bench = null;
        const parsed = Benchmark.safeParse(data.benchmark);
        if (data.type === 'benchmark' && parsed.success) bench.ok(parsed.data);
        else bench.fail(new RunnerError('INTERNAL', 'benchmark'));
        return;
      }
      const parsed = WorkerEvent.safeParse(data);
      if (!parsed.success) return;
      const e = parsed.data;
      if (e.type === 'ready') {
        live.ready = true;
        for (const w of live.waiting.splice(0)) w.ok();
        return;
      }
      const job = this.job;
      if (!job || e.job !== job.id) return; // a late message of a job that is over
      if (e.type === 'progress') job.progress?.(e.progress);
      else if (e.type === 'result') {
        this.job = null;
        job.resolve(e.result);
      } else if (e.type === 'error') {
        this.job = null;
        job.reject(new RunnerError(e.code, e.detail));
      }
    } finally {
      this.rearm(); // any message from the worker is a sign of life
    }
  }

  /** The watchdog: runs while something waits on the worker, and is re-armed by every message. */
  private rearm(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const live = this.live;
    if (!live || !(this.job || this.bench || live.waiting.length > 0)) return;
    this.timer = setTimeout(() => this.lose(live, 'WORKER_LOST', 'silence'), this.silenceMs);
  }

  private lose(live: Live, code: RunnerErrorCode, detail: string): void {
    if (this.live === live) this.drop(new RunnerError(code, detail));
  }

  /** Terminates the worker and fails everything that waited on it with `err`. */
  private drop(err: RunnerError): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const { live, job, bench } = this;
    this.live = null;
    this.job = null;
    this.bench = null;
    if (live) {
      live.worker.onmessage = live.worker.onerror = live.worker.onmessageerror = null;
      live.worker.terminate();
      for (const w of live.waiting.splice(0)) w.fail(err);
    }
    job?.reject(err);
    bench?.fail(err);
  }
}
