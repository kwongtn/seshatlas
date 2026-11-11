// The run store of one open case (MRE.3 U0b, ADR-0109): everything between "the answers are saved" and "a result is on screen".
//  - It reads the case from the case store (U0a), loads the pack and the capabilities, resolves the civil-time data (R1), builds the
//    input with `buildDeriveInput`, plans the runner (R4), estimates (R3 in the browser, `GET estimate` on the server) and decides the level.
//  - `auto` runs by itself after a short pause; `run` and `confirm` wait for the person (`confirm` needs `run({ confirmed: true })`).
//  - A cancelled, lost or failed run never touches the previous result or the answers: derive is pure, nothing is half-written.
//  - A browser run writes the small summary cache back (`PUT summary`); a server run is written by the server.
//  - The input is a pure function of the saved case, so a result is "current" exactly when its hash is the hash of today's input.
import {
  type Benchmark,
  buildDeriveInput,
  type CaseSettings,
  type CaseSummaryCache,
  type CaseView,
  countUnits,
  type DeriveInput,
  type DerivePlan,
  type DeriveResponse,
  type DeriveResult,
  deriveInputHash,
  type Estimate,
  type EstimateLevel,
  effectiveRange,
  estimateNotes,
  estimate as estimateOf,
  isAppError,
  type JobView,
  type Progress,
  planDerive,
  type QuestionPack,
  type RectifyCapabilities,
  RectifyRangeError,
  type RunnerKind,
  requiredCapabilities,
  type ServerOff,
  type TzSet,
  type Unavailable,
} from '@seshatlas/core';
import { getContext, setContext } from 'svelte';
import { call } from '../../api/client.svelte.js';
import { BrowserRunner, type DeriveRun, RunnerError } from '../runner/browser-runner.js';
import { type ResolvedTz, resolveTz as resolveTzDefault } from '../runner/tz-source.js';

/** What the store reads of the case store (U0a's `CaseStore` fits). */
export interface CaseSource {
  readonly id: string;
  /** The server's copy, with the full answers. */
  readonly case: CaseView | null;
  /** Edits that are not on the server yet. */
  readonly unsaved?: boolean;
  flush(): Promise<boolean>;
  patchSettings(change: Partial<CaseSettings>): void;
}

/** The part of `BrowserRunner` (R1) the store uses; tests pass a fake. */
export interface RunnerLike {
  warm(): Promise<void>;
  start(input: DeriveInput, on?: { progress?: (p: Progress) => void }): DeriveRun;
  benchmark(opts?: { chart?: boolean }): Promise<Benchmark>;
  dispose(): void;
}

/** The calls the store makes. The app uses `apiRunClient`; tests pass a fake. */
export interface RunClient {
  pack(ref: string | undefined): Promise<{ pack: QuestionPack | null }>;
  capabilities(): Promise<RectifyCapabilities>;
  estimate(id: string): Promise<Estimate>;
  /** `tz` is the civil-time data the browser resolved: with it both runners hash the same input (R2b, decision 5). */
  derive(id: string, tz: TzSet): Promise<DeriveResponse>;
  job(id: string, job: string): Promise<JobView>;
  cancelJob(id: string, job: string): Promise<unknown>;
  putSummary(id: string, summary: CaseSummaryCache): Promise<unknown>;
}

export const apiRunClient: RunClient = {
  pack: (ref) => call('GET /api/rectify/pack', { query: ref ? { ref } : {} }),
  capabilities: () => call('GET /api/rectify/capabilities'),
  estimate: (id) =>
    call('GET /api/rectify/cases/:id/estimate', { params: { id }, query: { stage: 'hard' } }),
  derive: (id, tz) =>
    call('POST /api/rectify/cases/:id/derive', { params: { id }, body: { stage: 'hard', tz } }),
  job: (id, job) => call('GET /api/rectify/cases/:id/derive/:job', { params: { id, job } }),
  cancelJob: (id, job) =>
    call('DELETE /api/rectify/cases/:id/derive/:job', { params: { id, job } }),
  putSummary: (id, body) => call('PUT /api/rectify/cases/:id/summary', { params: { id }, body }),
};

/** `blocked` carries a reason (`blockedBy`); `failed` carries `failure`; `done` means the result is the one for today's input. */
export type RunStatus = 'preparing' | 'ready' | 'running' | 'done' | 'failed' | 'blocked';
export type BlockedBy =
  | 'unsaved'
  | 'no_pack'
  | 'no_runner'
  | 'range_out_of_span'
  | 'too_many_variants'
  | 'prepare_failed';

/** A run that ended without a result. `code` is a runner code (`WORKER_LOST`, `TIME_BUDGET`, ...) or an API code (`COMPUTE_TOO_LARGE`, ...). */
export interface RunFailure {
  code: string;
  /** A stable word of the server's finding (`OPERATOR_DISABLED`, `PERSON_DISABLED`), never data. */
  detail?: string;
  runner: RunnerKind;
}

export interface RunDeps {
  cases: CaseSource;
  client?: RunClient;
  runner?: RunnerLike;
  resolveTz?: typeof resolveTzDefault;
  /** Whether this browser has Web Workers. */
  browser?: boolean;
  /** The pause before an automatic estimate and run after the case changed (ms). */
  debounceMs?: number;
  /** How often a server job is asked for (ms). */
  pollMs?: number;
  /** Monotonic milliseconds (`performance.now`). */
  clock?: () => number;
  /** An RFC 3339 instant for `computed_at`. */
  nowIso?: () => string;
}

/** Everything one estimate and one run need, for one saved copy of the case. */
interface Prepared {
  /** `hash|runner`: the same input on another runner is another run (another estimate). */
  key: string;
  hash: string;
  runner: RunnerKind;
  input: DeriveInput;
  estimate: Estimate;
  tzDiffers: boolean;
  snapshot: CaseView;
}

interface Running {
  hash: string;
  cancel(): void;
  done: Promise<void>;
}

const sameSource = (a: CaseSettings['tz_source'], b: NonNullable<CaseSettings['tz_source']>) =>
  a !== null && a.kind === b.kind && a.hash === b.hash && a.data_version === b.data_version;

function failureOf(e: unknown): { code: string; detail?: string } {
  if (e instanceof RunnerError)
    return e.detail ? { code: e.code, detail: e.detail } : { code: e.code };
  if (isAppError(e)) {
    const detail = e.errors[0]?.code;
    return detail ? { code: e.code, detail } : { code: e.code };
  }
  return { code: 'INTERNAL' };
}

/** The three narrowest windows, as the case list shows them. */
function summaryOf(result: DeriveResult, runner: RunnerKind, computedAt: string): CaseSummaryCache {
  const best = [...result.windows]
    .sort((a, b) => a.end - a.start - (b.end - b.start) || a.start - b.start)
    .slice(0, 3)
    .map((w) => ({ start: w.start, end: w.end }));
  return {
    input_hash: result.input_hash,
    engine_version: result.engine_version,
    stage: result.stage,
    runner,
    capabilities: result.capabilities_used,
    computed_at: computedAt,
    measure: result.measure_after,
    best,
    conflicts: Math.min(20, result.conflicts.length),
  };
}

export class RunStore {
  readonly #cases: CaseSource;
  readonly #client: RunClient;
  readonly #runner: RunnerLike;
  readonly #resolveTz: typeof resolveTzDefault;
  readonly #debounceMs: number;
  readonly #pollMs: number;
  readonly #clock: () => number;
  readonly #nowIso: () => string;

  #pack = $state.raw<QuestionPack | null>(null);
  #packAsked: string | null = null;
  #caps = $state.raw<RectifyCapabilities | null>(null);
  #capsTried = $state(false);
  /** The browser has no usable worker (none, or it failed to start). */
  #browserOk = $state(true);
  /** The server was asked and did not answer: it is left out of the plan until the next refresh. */
  #serverDown = false;
  /** The server told us (COMPUTE_DISABLED) that it is off, whatever the capabilities said. */
  #forcedOff = $state.raw<ServerOff>(null);
  /** The person's one-off choice of where to run, for this visit (the strong confirmation offers the server). */
  #preferred = $state.raw<RunnerKind | null>(null);

  #prepared = $state.raw<Prepared | null>(null);
  #plan = $state.raw<DerivePlan | null>(null);
  #preparing = $state(false);
  #blocked = $state.raw<BlockedBy | null>(null);
  #running = $state.raw<Running | null>(null);
  #result = $state.raw<DeriveResult | null>(null);
  /** The hash of the input of `#result`. */
  #ranHash = $state<string | null>(null);
  #ranOn = $state.raw<RunnerKind | null>(null);
  #failure = $state.raw<(RunFailure & { hash: string; key: string }) | null>(null);
  /** The person pressed Cancel on this run: it does not start again by itself. */
  #cancelledKey: string | null = null;
  #progress = $state.raw<Progress | null>(null);
  #remainingMs = $state.raw<number | null>(null);
  #phase: { name: string; at: number; done: number } | null = null;

  #gen = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(deps: RunDeps) {
    this.#cases = deps.cases;
    this.#client = deps.client ?? apiRunClient;
    this.#runner = deps.runner ?? new BrowserRunner();
    this.#resolveTz = deps.resolveTz ?? resolveTzDefault;
    this.#debounceMs = deps.debounceMs ?? 400;
    this.#pollMs = deps.pollMs ?? 500;
    this.#clock = deps.clock ?? (() => performance.now());
    this.#nowIso = deps.nowIso ?? (() => new Date().toISOString());
    this.#browserOk = deps.browser ?? typeof Worker !== 'undefined';
  }

  // ---- what the screens read

  get status(): RunStatus {
    if (this.#blocked) return 'blocked';
    if (this.#running) return 'running';
    const p = this.#prepared;
    if (this.#preparing || !p) return 'preparing';
    if (this.#failure?.key === p.key) return 'failed';
    return this.#ranHash === p.hash ? 'done' : 'ready';
  }
  get blockedBy(): BlockedBy | null {
    return this.#blocked;
  }
  /** The last result, kept while a newer one is computed, after a cancel and after a failure. Check `resultCurrent` before trusting it. */
  get result(): DeriveResult | null {
    return this.#result;
  }
  /** True when `result` was computed from today's saved answers and settings. */
  get resultCurrent(): boolean {
    return (
      this.#result !== null && this.#prepared !== null && this.#ranHash === this.#prepared.hash
    );
  }
  /** The runner that produced `result`. */
  get ranOn(): RunnerKind | null {
    return this.#ranOn;
  }
  get pack(): QuestionPack | null {
    return this.#pack;
  }
  get capabilities(): RectifyCapabilities | null {
    return this.#caps;
  }
  /** The runner a Run would use now, or null when none can run here. */
  get runner(): RunnerKind | null {
    return this.#prepared?.runner ?? this.#plan?.hard ?? null;
  }
  get plan(): DerivePlan | null {
    return this.#plan;
  }
  /** Questions and techniques no usable runner serves, each with the plain reason (R4); prefer these to the engine's generic ones. */
  get unavailable(): readonly Unavailable[] {
    return this.#plan?.unavailable ?? [];
  }
  get estimate(): Estimate | null {
    return this.#prepared?.estimate ?? null;
  }
  get level(): EstimateLevel | null {
    return this.#prepared?.estimate.level ?? null;
  }
  /** True when the browser's civil-time data is not the data the case was recorded with (the "civil-time data differs" note). */
  get tzDiffers(): boolean {
    return this.#prepared?.tzDiffers ?? false;
  }
  /** Why the engine or the pack of the saved result is out of date; empty once a run for today's input has finished. */
  get stale(): ('engine' | 'pack')[] {
    if (this.resultCurrent) return [];
    const reasons = this.#cases.case?.stale ?? [];
    return reasons.filter((r): r is 'engine' | 'pack' => r !== 'no_summary');
  }
  get progress(): Progress | null {
    return this.#progress;
  }
  /** Time left in the current phase, from the rate observed so far in it; null until it can be told. */
  get remainingMs(): number | null {
    return this.#remainingMs;
  }
  get failure(): RunFailure | null {
    const f = this.#failure;
    if (!f) return null;
    return f.detail
      ? { code: f.code, detail: f.detail, runner: f.runner }
      : { code: f.code, runner: f.runner };
  }
  /** The browser's worker went silent: offer a rerun or the server. */
  get lost(): boolean {
    return this.#failure?.code === 'WORKER_LOST';
  }
  /** The server was asked for its capabilities and did not answer (offline): only the browser runs. */
  get offline(): boolean {
    return this.#capsTried && this.#caps === null;
  }
  /** Who switched the server off (`operator`, `person`), or null when it is on or unknown. */
  get serverOff(): ServerOff {
    return this.#serverOff();
  }
  get preferred(): RunnerKind | null {
    return this.#preferred;
  }

  // ---- what the screens do

  /** Warms the worker on entering the case. The estimate and the run start when the case arrives (`schedule`). */
  start(): void {
    if (!this.#browserOk) return;
    this.#runner.warm().catch(() => {
      this.#browserOk = false;
    });
  }

  /** The case changed: estimate again, and run if the estimate is small, after a short pause. */
  schedule(): void {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.#refresh(true), this.#debounceMs);
  }

  /** Estimate now (the level may start a run). Resolves when the estimate is known. */
  async refresh(): Promise<void> {
    await this.#refresh(true);
  }

  /**
   * Runs the search on the saved case. A `confirm`-level estimate needs `{ confirmed: true }` (the person repeated the estimate).
   * True when a result arrived; false when it was refused, cancelled or failed (`failure` says why).
   */
  async run(opts: { confirmed?: boolean } = {}): Promise<boolean> {
    if (this.#running) return false;
    if (!this.#fresh()) await this.#refresh(false);
    const p = this.#prepared;
    if (!p || this.#blocked || p.snapshot !== this.#cases.case) return false;
    if (p.estimate.level === 'confirm' && opts.confirmed !== true) return false;
    return this.#execute(p);
  }

  /** Stops the running search. The previous result stays; there is nothing to undo. */
  cancel(): void {
    this.#running?.cancel();
  }

  /** Prefer a runner for this visit (the server offered by the strong confirmation, or the browser after a lost worker). */
  use(runner: RunnerKind | null): void {
    this.#preferred = runner;
    void this.#refresh(true);
  }

  /** After a failure or when the connection is back: ask again for the capabilities and the pack and estimate again. */
  retry(): void {
    this.#caps = null;
    this.#capsTried = false;
    this.#forcedOff = null;
    this.#packAsked = null;
    this.#failure = null;
    this.#cancelledKey = null;
    this.#browserOk = typeof Worker !== 'undefined';
    void this.#refresh(true);
  }

  /** Leaving the case: stop the pause, the search and the worker. */
  destroy(): void {
    clearTimeout(this.#timer);
    this.#gen += 1;
    this.#running?.cancel();
    this.#runner.dispose();
  }

  // ---- inside

  #fresh(): boolean {
    return (
      !this.#preparing &&
      !this.#blocked &&
      this.#cases.unsaved !== true &&
      this.#prepared !== null &&
      this.#prepared.snapshot === this.#cases.case
    );
  }

  #serverOff(): ServerOff {
    if (this.#forcedOff) return this.#forcedOff;
    const s = this.#caps?.compute.server;
    if (!s) return null;
    return !s.operator_enabled ? 'operator' : !s.person_enabled ? 'person' : null;
  }

  async #refresh(auto: boolean): Promise<void> {
    clearTimeout(this.#timer);
    const gen = ++this.#gen;
    this.#preparing = true;
    this.#serverDown = false;
    try {
      await this.#prepare(gen, auto);
    } catch {
      if (gen === this.#gen) this.#blocked = 'prepare_failed';
    } finally {
      if (gen === this.#gen) this.#preparing = false;
    }
  }

  async #prepare(gen: number, auto: boolean): Promise<void> {
    // A pause that ends in the middle of typing leaves the draft to the case store's own pause; its save changes the case and
    // schedules this again. Only a person asking for a run sends the draft early.
    if (auto && this.#cases.unsaved === true) return;
    const saved = await this.#cases.flush();
    const c = this.#cases.case;
    if (gen !== this.#gen || !c) return; // the case store is still loading: its arrival schedules again
    if (!saved) {
      this.#blocked = 'unsaved';
      return;
    }
    const pack = await this.#loadPack(c);
    if (gen !== this.#gen) return;
    if (!pack) {
      this.#blocked = 'no_pack';
      return;
    }
    if (!this.#caps) {
      this.#caps = await this.#client.capabilities().catch(() => null);
      this.#capsTried = true;
      if (gen !== this.#gen) return;
    }

    let tz: ResolvedTz;
    try {
      tz = await this.#resolveTz({
        settings: c.settings,
        range: effectiveRange(c.settings, c.answers),
      });
    } catch (e) {
      if (gen !== this.#gen) return;
      if (!(e instanceof RectifyRangeError)) throw e;
      this.#blocked = e.code === 'RANGE_OUT_OF_SPAN' ? 'range_out_of_span' : 'too_many_variants';
      return;
    }
    if (gen !== this.#gen) return;
    // The record of where the civil-time data came from; a source that differs from the recorded one is kept as a note, not overwritten.
    if (
      !tz.differs &&
      tz.tz.source.kind !== 'manual' &&
      !sameSource(c.settings.tz_source, tz.tz.source)
    ) {
      this.#cases.patchSettings({ tz_source: tz.tz.source });
    }

    for (let attempt = 0; attempt < 4; attempt++) {
      const plan = this.#planOf(c, pack);
      this.#plan = plan;
      const runner = plan.hard;
      if (runner === null) {
        this.#prepared = null;
        this.#blocked = 'no_runner';
        return;
      }
      let input: DeriveInput;
      try {
        input = buildDeriveInput({
          stage: 'hard',
          settings: c.settings,
          answers: c.answers,
          pack,
          tz: tz.tz,
          runner,
        });
      } catch (e) {
        if (!(e instanceof RectifyRangeError)) throw e;
        this.#blocked = e.code === 'RANGE_OUT_OF_SPAN' ? 'range_out_of_span' : 'too_many_variants';
        return;
      }
      const hash = deriveInputHash(input);
      const key = `${hash}|${runner}`;
      let est: Estimate;
      try {
        est =
          this.#prepared?.key === key
            ? this.#prepared.estimate
            : await this.#estimateOn(runner, c, pack);
      } catch (e) {
        if (gen !== this.#gen) return;
        // An unusable runner is left out of the plan and the plan is made again: never a silent drop, `unavailable` says why.
        if (runner === 'server' && isAppError(e) && e.code === 'COMPUTE_DISABLED') {
          this.#forcedOff = e.errors[0]?.code === 'OPERATOR_DISABLED' ? 'operator' : 'person';
        } else if (runner === 'server') {
          this.#serverDown = true;
        } else if (e instanceof RunnerError) {
          this.#browserOk = false;
        } else throw e;
        continue;
      }
      if (gen !== this.#gen) return;
      this.#publish(
        { key, hash, runner, input, estimate: est, tzDiffers: tz.differs, snapshot: c },
        auto,
      );
      return;
    }
    throw new Error('no runner could estimate');
  }

  #planOf(c: CaseView, pack: QuestionPack): DerivePlan {
    const s = c.settings;
    const order = this.#preferred
      ? [this.#preferred, ...s.runner_order.filter((r) => r !== this.#preferred)]
      : s.runner_order;
    const techniques = s.soft.enabled
      ? pack.techniques
          .filter((t) => s.soft.techniques.includes(t.id))
          .map((t) => ({
            id: t.id,
            requires: t.requires,
            accepts: (t.accepts ?? []).map((a) => a.capability),
          }))
      : [];
    return planDerive({
      hard: requiredCapabilities({ answers: c.answers, settings: s, pack }),
      techniques,
      order,
      available: {
        'browser-worker': this.#browserOk,
        server: this.#caps !== null && !this.#serverDown,
      },
      serverOff: this.#serverOff(),
    });
  }

  async #loadPack(c: CaseView): Promise<QuestionPack | null> {
    const ref = c.packs.rectification?.ref ?? '';
    if (this.#packAsked === ref && this.#pack) return this.#pack;
    const view = await this.#client.pack(ref || undefined);
    this.#packAsked = ref;
    this.#pack = view.pack;
    return view.pack;
  }

  async #estimateOn(runner: RunnerKind, c: CaseView, pack: QuestionPack): Promise<Estimate> {
    if (runner === 'server') return this.#client.estimate(c.id);
    const bench = await this.#runner.benchmark();
    const args = { settings: c.settings, answers: c.answers, pack, stage: 'hard' } as const;
    return estimateOf({ units: countUnits(args), bench, notes: estimateNotes(args) });
  }

  #publish(p: Prepared, auto: boolean): void {
    this.#blocked = null;
    this.#prepared = p;
    // A failure belongs to the input it happened on; another input starts clean. A failure of the same input on another runner stays
    // visible (the server was off, the browser takes over).
    if (this.#failure && this.#failure.hash !== p.hash) this.#failure = null;
    // A search over answers that are gone would end with a result nobody asked for; `#execute` waits for it to stop.
    const supersedes = this.#running !== null && this.#running.hash !== p.hash;
    if (supersedes) this.#running?.cancel();
    if (
      auto &&
      (supersedes || !this.#running) &&
      p.estimate.level === 'auto' &&
      this.#ranHash !== p.hash &&
      this.#cancelledKey !== p.key &&
      this.#failure?.key !== p.key
    ) {
      void this.#execute(p);
    }
  }

  async #execute(p: Prepared): Promise<boolean> {
    const before = this.#running;
    if (before) {
      before.cancel();
      await before.done;
      if (this.#prepared !== p) return false;
    }
    let finish!: () => void;
    const done = new Promise<void>((ok) => {
      finish = ok;
    });
    let stop: () => void = () => {};
    let abort!: (e: RunnerError) => void;
    const aborted = new Promise<never>((_, reject) => {
      abort = reject;
    });
    aborted.catch(() => {});
    const run: Running = {
      hash: p.hash,
      cancel: () => {
        stop();
        abort(new RunnerError('CANCELLED'));
      },
      done,
    };
    this.#running = run;
    this.#progress = null;
    this.#remainingMs = null;
    this.#phase = null;
    this.#failure = null;
    let ok = false;
    let replan = false;
    try {
      const work =
        p.runner === 'server'
          ? this.#serverRun(p, aborted, (f) => (stop = f))
          : this.#browserRun(p, (f) => (stop = f));
      work.catch(() => {});
      const result = await Promise.race([work, aborted]);
      this.#result = result;
      this.#ranHash = p.hash;
      this.#ranOn = p.runner;
      this.#cancelledKey = null;
      ok = true;
      if (p.runner === 'browser-worker' && this.#prepared?.hash === p.hash) {
        // The cache is a convenience for the case list; a failed write is not a failed search.
        void this.#client
          .putSummary(p.snapshot.id, summaryOf(result, p.runner, this.#nowIso()))
          .catch(() => {});
      }
    } catch (e) {
      const f = failureOf(e);
      if (f.code === 'CANCELLED') this.#cancelledKey = p.key;
      else {
        this.#failure = { ...f, runner: p.runner, hash: p.hash, key: p.key };
        // The server said it is off: plan again and the browser takes over (a small estimate runs by itself, a large one waits).
        if (p.runner === 'server' && f.code === 'COMPUTE_DISABLED') {
          this.#forcedOff = f.detail === 'OPERATOR_DISABLED' ? 'operator' : 'person';
          replan = true;
        }
      }
    } finally {
      if (this.#running === run) this.#running = null;
      this.#progress = null;
      this.#remainingMs = null;
      finish();
    }
    if (replan) await this.#refresh(true);
    return ok;
  }

  #browserRun(p: Prepared, setStop: (f: () => void) => void): Promise<DeriveResult> {
    const handle = this.#runner.start(p.input, { progress: (pr) => this.#onProgress(pr) });
    setStop(() => handle.cancel());
    return handle.result;
  }

  async #serverRun(
    p: Prepared,
    aborted: Promise<never>,
    setStop: (f: () => void) => void,
  ): Promise<DeriveResult> {
    const id = p.snapshot.id;
    let cancelled = false;
    setStop(() => {
      cancelled = true;
    });
    const resp = await this.#client.derive(id, p.input.tz);
    if (resp.mode === 'inline') return resp.result;
    let job = resp.job;
    setStop(() => {
      cancelled = true;
      void this.#client.cancelJob(id, job.id).catch(() => {});
    });
    while (job.state === 'queued' || job.state === 'running') {
      if (job.progress) this.#onProgress(job.progress);
      await Promise.race([new Promise((ok) => setTimeout(ok, this.#pollMs)), aborted]);
      if (cancelled) throw new RunnerError('CANCELLED');
      job = await this.#client.job(id, job.id);
    }
    if (job.state === 'done' && job.result) return job.result;
    if (job.state === 'cancelled') throw new RunnerError('CANCELLED');
    throw new RunnerError(job.error?.code ?? 'INTERNAL');
  }

  /** The time left in a phase is told from the rate seen in that phase so far, never from the estimate (contracts 7.2). */
  #onProgress(p: Progress): void {
    const now = this.#clock();
    if (this.#phase?.name !== p.phase) this.#phase = { name: p.phase, at: now, done: p.done };
    const seen = p.done - this.#phase.done;
    const elapsed = now - this.#phase.at;
    this.#progress = p;
    this.#remainingMs =
      seen > 0 && elapsed > 0 && p.total >= p.done ? ((p.total - p.done) * elapsed) / seen : null;
  }
}

const KEY = Symbol('rectify-run-store');
/** The `[id]` layout provides the store; the run panel and the screens read it. */
export function provideRunStore(store: RunStore): RunStore {
  return setContext(KEY, store);
}
export function useRunStore(): RunStore {
  const store = getContext<RunStore | undefined>(KEY);
  if (!store) throw new Error('useRunStore needs the case layout');
  return store;
}
