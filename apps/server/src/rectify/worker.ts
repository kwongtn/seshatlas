// MRE R2a: the server runner's worker (docs/handoffs/mre-contracts.md 7.2 and 7.5, ADR-0107). A `worker_threads` entry that speaks
// `WorkerRequest` / `WorkerEvent` and runs the pure `derive` of core. One job per worker: `runner.ts` makes a fresh worker for each
// job and ends it after the answer, so a job's memory and the cold-start cost are the same every time. Nothing here reads a case,
// a database or a log: the input arrives by message and `detail` of an error is a stable word.
import { parentPort, workerData } from 'node:worker_threads';
import {
  DeriveError,
  DeriveInput,
  derive,
  effectiveCapabilities,
  RUNNER_ERROR_CODES,
  RUNNER_TIMING,
  type RunHooks,
  type RunnerErrorCode,
  type WorkerEvent,
} from '@seshatlas/core';
import { installSwissBackend } from './swiss-backend.js';

/** `workerData` of a job worker. The tag keeps this file inert when something else imports it. */
export interface WorkerConfig {
  tag: 'rectify-job';
  /** Folders with Swiss Ephemeris data files, in search order; used only for a job that needs `ephemeris.swiss`. */
  ephemerisDirs: readonly string[];
}

const isConfig = (x: unknown): x is WorkerConfig =>
  typeof x === 'object' && x !== null && (x as { tag?: unknown }).tag === 'rectify-job';

const codeOf = (e: unknown): { code: RunnerErrorCode; detail?: string } => {
  const code = (e as { code?: unknown } | null)?.code;
  if (e instanceof DeriveError || RUNNER_ERROR_CODES.includes(code as RunnerErrorCode)) {
    const d = (e as DeriveError).detail;
    return { code: code as RunnerErrorCode, ...(d ? { detail: d.slice(0, 80) } : {}) };
  }
  return { code: 'INTERNAL', detail: e instanceof Error ? e.name.slice(0, 80) : 'error' };
};

function serve(port: NonNullable<typeof parentPort>, cfg: WorkerConfig): void {
  let current: { job: string; cancelled: boolean } | null = null;

  async function run(job: string, raw: unknown, state: { cancelled: boolean }): Promise<void> {
    const t0 = performance.now();
    let last = t0;
    const send = (e: WorkerEvent): void => {
      last = performance.now();
      port.postMessage(e);
    };
    const fail = (code: RunnerErrorCode, detail?: string): void =>
      send({ type: 'error', job, code, ...(detail ? { detail } : {}) });

    const parsed = DeriveInput.safeParse(raw);
    if (!parsed.success) return fail('INPUT_INVALID', 'schema');
    const input = parsed.data;
    if (
      effectiveCapabilities(input).includes('ephemeris.swiss') &&
      !(await installSwissBackend(cfg.ephemerisDirs))
    )
      return fail('UNAVAILABLE', 'ephemeris.swiss');

    const hooks: RunHooks = {
      progress: (progress) => send({ type: 'progress', job, progress }),
      // The engine calls this at least every RUNNER_TIMING.checkpoint_ms of work; a turn of the event loop lets a `cancel` message in.
      async checkpoint() {
        if (state.cancelled) throw new DeriveError('CANCELLED');
        if (performance.now() - last >= RUNNER_TIMING.heartbeat_ms)
          send({ type: 'heartbeat', job, at_ms: Math.round(performance.now() - t0) });
        await new Promise<void>((r) => setImmediate(r));
        if (state.cancelled) throw new DeriveError('CANCELLED');
      },
    };
    try {
      send({ type: 'result', job, result: await derive(input, hooks) });
    } catch (e) {
      const { code, detail } = codeOf(e);
      fail(code, detail);
    }
  }

  port.on('message', (m: unknown) => {
    const { type, job } = (m ?? {}) as { type?: unknown; job?: unknown };
    if (typeof job !== 'string' || job === '') {
      port.postMessage({ type: 'error', job: '-', code: 'INPUT_INVALID', detail: 'message' });
      return;
    }
    if (type === 'cancel') {
      if (current?.job === job) current.cancelled = true;
      return;
    }
    if (type !== 'start' || current) {
      port.postMessage({ type: 'error', job, code: 'INTERNAL', detail: 'protocol' });
      return;
    }
    const state = { job, cancelled: false };
    current = state;
    void run(job, (m as { input?: unknown }).input, state);
  });
  port.postMessage({ type: 'ready' } satisfies WorkerEvent);
}

if (parentPort && isConfig(workerData)) serve(parentPort, workerData);
