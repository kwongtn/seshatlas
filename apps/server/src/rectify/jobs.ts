// MRE R2a: the registry of server derive jobs and the server's benchmark (docs/handoffs/mre-contracts.md 7.5, ADR-0107). In memory on
// purpose: a derive is a pure function of its input, so a job that dies with the process loses nothing the person cannot ask for again.
// R2b owns the HTTP handlers and the per-user quotas; this file owns the process-wide cap (`compute.max_concurrent`) because it is a
// property of the threads, not of a person. Nothing here logs or stores a case: a record holds ids, counts, progress and the result.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  AppError,
  type Benchmark,
  type DeriveInput,
  type DeriveResult,
  type Estimate,
  type JobState,
  measureChartMs,
  newId,
  type Progress,
  type RunnerErrorCode,
  runBenchmark,
} from '@seshatlas/core';
import type { AppContext } from '../context.js';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { type Run, type RunOptions, startRun } from './runner.js';

/** Finished jobs stay readable this long (a result is returned once and again until then), then they are dropped. */
export const FINISHED_KEEP_MS = 10 * 60_000;
/** What `Retry-After` says when the process is at its cap. shortcut: a fixed 5 s, not the remaining time of the running job; refine if the web polls too hard. */
const BUSY_RETRY_MS = 5000;

// ---------------------------------------------------------------------------------------------------- benchmark

let benchmark: Benchmark | null = null;
let chartMs: number | null = null;
const now = (): number => performance.now();

/**
 * The server's benchmark (R3's `runBenchmark`, about 200 ms of the real kernels), run once and cached for the life of the process.
 * Call it at boot so the first estimate does not pay for it; a call before that runs it then. It runs on the main thread: a job
 * worker is cold, and the cold excess is already in `costs.startup_ms`.
 */
export function serverBenchmark(): Benchmark {
  benchmark ??= runBenchmark({ runner: 'server', now });
  return benchmark;
}

/** Milliseconds per 紫微 chart on this server, measured on first use and cached (it imports iztro, so only a 紫微 technique asks). */
export async function serverChartMs(): Promise<number> {
  chartMs ??= await measureChartMs({ now });
  return chartMs;
}

// ---------------------------------------------------------------------------------------------------- jobs

export interface JobRecord {
  id: string;
  caseId: string;
  userId: string;
  /** `queued` is never used: a job starts at once or is refused (`COMPUTE_BUSY`). */
  state: JobState;
  progress: Progress | null;
  estimate: Estimate;
  startedMs: number;
  finishedMs: number | null;
  result: DeriveResult | null;
  error: RunnerErrorCode | null;
}

export interface JobsOptions
  extends Pick<RunOptions, 'workerFile' | 'silenceMs' | 'maxOldGenerationSizeMb'> {}

interface Entry {
  rec: JobRecord;
  run: Run;
  finished: Promise<JobRecord>;
}

export class RectifyJobs {
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly app: AppContext,
    private readonly opts: JobsOptions = {},
  ) {}

  /** Folders with Swiss data files: the owner's `<data dir>/ephemeris` first, then the set that ships with the server (as `initEphemeris`). */
  private ephemerisDirs(): string[] {
    const own = join(this.app.paths.data, 'ephemeris');
    return [own, bundledEphemerisDir()].filter((d): d is string => !!d && existsSync(d));
  }

  private sweep(): void {
    const t = this.app.clock();
    for (const [id, e] of this.entries)
      if (e.rec.finishedMs !== null && t - e.rec.finishedMs >= FINISHED_KEEP_MS)
        this.entries.delete(id);
  }

  /** Jobs running now, of one person or of the whole process (the per-user quota of R2b reads the first). */
  running(userId?: string): number {
    let n = 0;
    for (const { rec } of this.entries.values())
      if (rec.state === 'running' && (userId === undefined || rec.userId === userId)) n++;
    return n;
  }

  /**
   * Starts the worker at once. `COMPUTE_BUSY` (429, `Retry-After`) while `compute.max_concurrent` jobs run. The caller has already
   * checked that compute is available, the quotas and the estimate gate. `finished` settles when the thread is gone; it never rejects.
   */
  start(a: { userId: string; caseId: string; input: DeriveInput; estimate: Estimate }): {
    rec: JobRecord;
    finished: Promise<JobRecord>;
  } {
    this.sweep();
    const cfg = this.app.config.compute;
    if (this.running() >= cfg.max_concurrent) {
      const e = new AppError('COMPUTE_BUSY') as AppError & { retryAfterS?: number };
      e.retryAfterS = Math.ceil(BUSY_RETRY_MS / 1000);
      throw e;
    }
    const rec: JobRecord = {
      id: newId(),
      caseId: a.caseId,
      userId: a.userId,
      state: 'running',
      progress: null,
      estimate: a.estimate,
      startedMs: this.app.clock(),
      finishedMs: null,
      result: null,
      error: null,
    };
    const run = startRun(rec.id, a.input, {
      ...this.opts,
      maxJobMs: cfg.max_job_seconds * 1000,
      ephemerisDirs: this.ephemerisDirs(),
      onProgress: (p) => {
        rec.progress = p;
      },
    });
    const finished = run.done.then((out) => {
      rec.finishedMs = this.app.clock();
      if (out.ok) {
        rec.state = 'done';
        rec.result = out.result;
      } else {
        rec.state = out.code === 'CANCELLED' ? 'cancelled' : 'failed';
        rec.error = out.code;
      }
      return rec;
    });
    this.entries.set(rec.id, { rec, run, finished });
    return { rec, finished };
  }

  /** `NOT_FOUND` for an unknown, dropped, or another person's or another case's job (never a 403). */
  get(userId: string, caseId: string, jobId: string): JobRecord {
    this.sweep();
    const e = this.entries.get(jobId);
    if (!e || e.rec.userId !== userId || e.rec.caseId !== caseId) throw new AppError('NOT_FOUND');
    return e.rec;
  }

  /** Terminates a running job and returns the record once the thread is gone (so the slot is free). A finished job is returned unchanged. */
  async cancel(userId: string, caseId: string, jobId: string): Promise<JobRecord> {
    const rec = this.get(userId, caseId, jobId);
    const e = this.entries.get(jobId);
    if (e && rec.state === 'running') {
      e.run.cancel();
      await e.finished;
    }
    return rec;
  }
}

const registries = new WeakMap<AppContext, RectifyJobs>();

/** The registry of this app (one per process in production). */
export function jobsOf(app: AppContext): RectifyJobs {
  let r = registries.get(app);
  if (!r) {
    r = new RectifyJobs(app);
    registries.set(app, r);
  }
  return r;
}
