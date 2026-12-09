// The FIFO gate and the transaction scope behind the `Db` facade (ADR-0138, docs/handoffs/m11-contracts.md section 4).
// One rule covers the root and every nesting level: a statement passes through the gate of the frame it belongs to, and
// an open transaction holds the gate of its parent for as long as it lives. The root's gate is what serialises
// transactions; a frame's own gate is what keeps two sibling savepoints, or a statement beside a savepoint, apart.
import { AsyncLocalStorage } from 'node:async_hooks';
import { clearImmediate, clearTimeout, setImmediate, setTimeout } from 'node:timers';
import { type DbError, misuse, TX_LOCKS, type TxLock, type TxOptions } from './exec.js';

// The real clock and timers, held from module load so that a test's fake timers do not reach the watchdog.
const later = setTimeout;
const cancel = clearTimeout;
const nextTurn = setImmediate;
const cancelTurn = clearImmediate;
const now = performance.now.bind(performance);

/** A FIFO async mutex with a synchronous fast path. A release hands the gate straight to the oldest waiter: no barging. */
export class Gate {
  held = false;
  private queue: (() => void)[] = [];
  private head = 0;

  /** Takes the gate if it is free. */
  tryTake(): boolean {
    if (this.held) return false;
    this.held = true;
    return true;
  }

  /** Resolves, in arrival order, once the caller owns the gate. Call it only after `tryTake()` returned false. */
  wait(): Promise<void> {
    return new Promise((resolve) => this.queue.push(resolve));
  }

  release(): void {
    const next = this.queue[this.head];
    if (!next) {
      this.held = false;
      return;
    }
    // a moving head instead of shift(): a long queue stays linear
    if (++this.head === this.queue.length) {
      this.queue = [];
      this.head = 0;
    }
    next();
  }

  get waiting(): number {
    return this.queue.length - this.head;
  }
}

/** One open transaction or savepoint. `session` is what its statements run on. */
export class Frame<S> {
  /** Set at COMMIT, ROLLBACK or RELEASE. Nothing runs in a finished frame, or under one. */
  done = false;
  /** A statement failed in this frame: PostgreSQL has aborted it, so it may only roll back (on both backends). */
  failed = false;
  /** The event loop turned while the transaction was open (outermost frame, strict mode). */
  yielded = false;
  readonly gate = new Gate();

  constructor(
    readonly session: S,
    readonly parent: Frame<S> | undefined,
    readonly depth: number,
    /** Opened read-only, or inside a read-only transaction (ADR-0149). */
    readonly readOnly = false,
  ) {}

  get live(): boolean {
    for (let f: Frame<S> | undefined = this; f; f = f.parent) if (f.done) return false;
    return true;
  }
}

type Maybe<T> = T | Promise<T>;

/** What a backend supplies to open and close transactions. SQLite answers synchronously, PostgreSQL with Promises. */
export interface TxOps<S> {
  readonly kind: 'sqlite' | 'pg';
  /** BEGIN (`readOnly`: a read-only snapshot, ADR-0149); returns the session the transaction's statements run on. */
  begin(readOnly: boolean): Maybe<S>;
  /**
   * The named locks of `tx(fn, { lock })`, already in the global order and without repeats, taken on the transaction's
   * session before its body runs and released by its end. SQLite: nothing to take.
   */
  lock(session: S, names: readonly TxLock[]): Maybe<void>;
  commit(session: S): Maybe<void>;
  /** Must not throw when the transaction is already gone. */
  rollback(session: S): Maybe<void>;
  savepoint(session: S, depth: number): Maybe<void>;
  release(session: S, depth: number): Maybe<void>;
  /** ROLLBACK TO and RELEASE. */
  rollbackTo(session: S, depth: number): Maybe<void>;
  /** A driver error becomes a `DbError`; anything else comes back unchanged. */
  mapError(e: unknown): unknown;
}

export interface SlowTx {
  /** Milliseconds since BEGIN. */
  ms: number;
  /** `open`: still running when `txSlowMs` passed (a body that never settles is only ever seen this way). */
  state: 'open' | 'committed' | 'rolled_back';
  /** Where `tx` was called. */
  stack: string;
}

export interface TxWatch {
  /** A transaction open longer than this is reported to `onSlowTx`. Default 500; 0 turns it off. */
  txSlowMs?: number | undefined;
  onSlowTx?: ((t: SlowTx) => void) | undefined;
  /**
   * Tests: a transaction held longer than this fails with `TX_HELD_TOO_LONG`, at commit time, or by a timer when the
   * body never settles (the transaction is rolled back and the gate freed, so the suite does not hang).
   */
  txFailMs?: number | undefined;
  /**
   * Tests, SQLite: a transaction fails with `TX_YIELDED` at commit time when the event loop turned while it was open.
   * SQLite statements resolve without leaving the microtask queue, so a turn means the body awaited something that is
   * not a statement (a file, a hash, a timer): exact, where a time limit can only guess.
   */
  txStrict?: boolean | undefined;
}

/** Test hooks (docs/handoffs/m11-contracts.md section 4.3): an explicit option wins over the environment. */
export function watchFromEnv(opts: TxWatch): TxWatch {
  const failMs = Number(process.env.SESHATLAS_TX_FAIL_MS);
  return {
    ...opts,
    txFailMs: opts.txFailMs ?? (failMs > 0 ? failMs : undefined),
    txStrict: opts.txStrict ?? process.env.SESHATLAS_TX_STRICT === '1',
  };
}

/** The names of `lock` without repeats, in the one global order of `TX_LOCKS`; a name outside the closed list is a bug. */
function orderedLocks(lock: TxOptions['lock']): TxLock[] {
  const wanted: readonly string[] =
    lock === undefined ? [] : typeof lock === 'string' ? [lock] : lock;
  if (wanted.some((name) => !(TX_LOCKS as readonly string[]).includes(name)))
    throw new Error('db.tx: lock names are a closed list (TX_LOCKS in db/exec.ts)');
  return TX_LOCKS.filter((name) => wanted.includes(name));
}

export class TxScope<S> {
  /** Serialises transactions, and root statements against them. */
  readonly root = new Gate();
  closed = false;
  private readonly store = new AsyncLocalStorage<Frame<S>>();
  private readonly slowMs: number;
  private readonly watched: boolean;

  constructor(
    private readonly ops: TxOps<S>,
    private readonly watch: TxWatch = {},
  ) {
    this.slowMs = watch.onSlowTx ? (watch.txSlowMs ?? 500) : 0;
    this.watched = this.slowMs > 0 || !!watch.txFailMs || !!watch.txStrict;
  }

  /**
   * The frame a call belongs to: the innermost open transaction of the calling async context, else the one its handle
   * was made for, else none (the root). A finished frame throws: a continuation that outlived its transaction must
   * neither run on a closed transaction nor fall back to the root.
   */
  resolve(own: Frame<S> | undefined): Frame<S> | undefined {
    const here = this.store.getStore();
    if (own && !own.live) throw this.finished();
    if (!here) return own;
    if (!here.live) throw this.finished();
    return own && own.depth > here.depth ? own : here;
  }

  /** For building, which runs nothing: the live frame of the caller, or none. Never throws. */
  peek(own: Frame<S> | undefined): Frame<S> | undefined {
    const here = this.store.getStore();
    const frame = here && own ? (own.depth > here.depth ? own : here) : (here ?? own);
    return frame?.live ? frame : undefined;
  }

  /**
   * Again after a wait at a gate: the frame may have finished and the database may have closed meanwhile. A frame
   * in which a statement failed takes nothing more: PostgreSQL refuses there (`25P02`), so both backends do.
   */
  check(frame: Frame<S> | undefined): void {
    if (frame ? !frame.live : this.closed) throw frame ? this.finished() : this.closedError();
    if (frame?.failed) throw this.aborted();
  }

  /** Stops context tracking once the database is closed. */
  dispose(): void {
    this.store.disable();
  }

  async tx<T>(
    own: Frame<S> | undefined,
    body: (frame: Frame<S>) => Promise<T>,
    opts: TxOptions = {},
  ): Promise<T> {
    const parent = this.resolve(own);
    const { readOnly, locks } = this.options(parent, opts);
    const site = this.watched && !parent ? new Error('transaction opened here') : undefined;
    const gate = parent ? parent.gate : this.root;
    if (!gate.tryTake()) await gate.wait();
    let frame: Frame<S>;
    try {
      this.check(parent);
      if (parent) {
        frame = new Frame(parent.session, parent, parent.depth + 1, readOnly);
        await this.ops.savepoint(frame.session, frame.depth);
      } else frame = new Frame(await this.ops.begin(readOnly), undefined, 0, readOnly);
    } catch (e) {
      gate.release();
      throw this.ops.mapError(e);
    }

    const t0 = now();
    let abort: ((e: DbError) => void) | undefined;
    let slow: ReturnType<typeof later> | undefined;
    let fail: ReturnType<typeof later> | undefined;
    let turn: ReturnType<typeof nextTurn> | undefined;
    if (site) {
      const { txFailMs, txStrict } = this.watch;
      if (this.slowMs)
        slow = later(() => this.report(now() - t0, 'open', site), this.slowMs).unref();
      if (txFailMs) fail = later(() => abort?.(this.heldTooLong(txFailMs)), txFailMs).unref();
      if (txStrict)
        turn = nextTurn(() => {
          frame.yielded = true;
        });
    }

    // The locks are the first thing the body's own scope does, so a failed one takes the ordinary road: rollback, gate,
    // mapped error. The watchdog reports a wait that is too long but cannot end it (the ROLLBACK queues behind the lock
    // on the same session): the backend's own bound does, and the body does not start on a transaction the watchdog ended.
    const entered = locks.length
      ? async (f: Frame<S>): Promise<T> => {
          try {
            await this.ops.lock(f.session, locks);
          } catch (e) {
            throw this.ops.mapError(e);
          }
          this.check(f);
          return await body(f);
        }
      : body;

    let failure: { error: unknown } | undefined;
    let value: T | undefined;
    try {
      const run = this.store.run(frame, entered, frame);
      const aborted = fail && new Promise<never>((_, reject) => (abort = reject));
      value = await (aborted ? Promise.race([run, aborted]) : run);
    } catch (error) {
      failure = { error };
    }
    // Dead from here, before COMMIT or ROLLBACK is issued: a floating statement that wakes up while the transaction
    // is ending must not run on the connection right after it, outside any transaction.
    frame.done = true;
    cancel(slow);
    cancel(fail);
    cancelTurn(turn);

    const ms = now() - t0;
    const why = failure ? undefined : this.refusal(frame, ms);
    if (why) failure = { error: why };
    if (!failure)
      try {
        if (!parent) await this.ops.commit(frame.session);
        else {
          this.check(parent);
          await this.ops.release(frame.session, frame.depth);
        }
      } catch (e) {
        failure = { error: this.ops.mapError(e) };
      }
    if (failure)
      try {
        if (!parent) await this.ops.rollback(frame.session);
        // under a finished parent the savepoint is gone, and the connection may already serve someone else
        else if (parent.live) await this.ops.rollbackTo(frame.session, frame.depth);
      } catch {
        // The first error is the one to report. A transaction is gone either way; a savepoint that could not be
        // rolled back is still in its parent, which therefore must not commit.
        if (parent) parent.failed = true;
      }
    gate.release();
    if (site && this.slowMs && ms >= this.slowMs)
      this.report(ms, failure ? 'rolled_back' : 'committed', site);
    if (failure) throw failure.error;
    return value as T;
  }

  /**
   * What a transaction really is: read-only when asked, or when the one around it is (a savepoint cannot be downgraded,
   * and `readOnly: false` inside a read-only one is refused); a lock needs a write transaction, because a snapshot taken
   * before the lock was granted cannot see what the previous holder committed, and the outermost one, because the order of
   * `TX_LOCKS` is only a global order for the locks one call takes first (ADR-0149).
   */
  private options(
    parent: Frame<S> | undefined,
    opts: TxOptions,
  ): { readOnly: boolean; locks: TxLock[] } {
    const locks = orderedLocks(opts.lock);
    if (parent?.readOnly && opts.readOnly === false)
      throw misuse(
        this.ops.kind,
        'TX_READ_ONLY',
        'A write transaction cannot be opened inside a read-only one.',
      );
    const readOnly = parent ? parent.readOnly : opts.readOnly === true;
    if (locks.length && (readOnly || opts.readOnly === true))
      throw misuse(
        this.ops.kind,
        'TX_LOCK_READONLY',
        'A lock cannot be taken on a read-only transaction: its snapshot is older than the lock.',
      );
    if (locks.length && parent)
      throw misuse(
        this.ops.kind,
        'IN_TX',
        'A lock is taken by the outermost transaction: name it there, not in a transaction nested inside another one.',
      );
    return { readOnly, locks };
  }

  /** Why a body that returned normally may still not commit. */
  private refusal(frame: Frame<S>, ms: number): DbError | undefined {
    const { kind } = this.ops;
    if (frame.failed) return this.aborted();
    if (frame.gate.held)
      return misuse(
        kind,
        'TX_UNFINISHED',
        'The transaction body returned while a nested transaction it started was still open: await it.',
      );
    if (frame.parent) return undefined;
    if (frame.yielded)
      return misuse(
        kind,
        'TX_YIELDED',
        'The transaction body awaited something that is not a database statement (a file, a hash, a timer, a request). Do that before or after the transaction.',
      );
    const { txFailMs } = this.watch;
    return txFailMs && ms > txFailMs ? this.heldTooLong(txFailMs) : undefined;
  }

  private heldTooLong(limit: number): DbError {
    return misuse(
      this.ops.kind,
      'TX_HELD_TOO_LONG',
      `A transaction was held longer than ${limit} ms. A transaction body may await database statements only.`,
    );
  }

  private aborted(): DbError {
    return misuse(
      this.ops.kind,
      'TX_ABORTED',
      'A statement failed inside this transaction and the error was swallowed. PostgreSQL cannot continue such a transaction: let the error propagate, or run the statement that may fail in a nested tx.',
    );
  }

  private finished(): DbError {
    return misuse(
      this.ops.kind,
      'TX_FINISHED',
      'A statement was issued for a transaction that has finished: a promise, timer or handle from inside a db.tx body outlived it. Await everything inside the body, and start nothing there that runs later.',
    );
  }

  private closedError(): DbError {
    return misuse(this.ops.kind, 'DB_CLOSED', 'The database is closed.');
  }

  private report(ms: number, state: SlowTx['state'], site: Error): void {
    try {
      this.watch.onSlowTx?.({ ms, state, stack: site.stack ?? '' });
    } catch {
      // a failing reporter must not change the outcome of a transaction
    }
  }
}
