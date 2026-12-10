// The backend-neutral half of the `Db` facade (ADR-0138): entry points that resolve their builder source when they are
// called, statements that pass through the gate of the frame they belong to, and the named adapter operations. A
// backend supplies a `Driver`; `db/sqlite.ts` is one, the PostgreSQL one drops in beside it.
import { clearTimeout, setTimeout } from 'node:timers';
import { type SQL, sql } from 'drizzle-orm';
import {
  type Builders,
  type Changes,
  type Db,
  DbError,
  type Exec,
  misuse,
  type TxOptions,
} from './exec.js';
import { type Frame, type TxOps, TxScope, type TxWatch } from './mutex.js';

type Maybe<T> = T | Promise<T>;

// The real timers, held from module load so that a test's fake timers do not reach the retry of `checkpoint` (as in db/mutex.ts).
const later = setTimeout;
const cancel = clearTimeout;

/**
 * What a backend supplies. `S` is a session: SQLite's one connection, or on PostgreSQL the pool (`root`) and the one
 * client a transaction owns. `q` is a Drizzle builder made by `builders(session)`.
 */
// Every function is called unbound: a driver is an object of closures, not a class.
export interface Driver<S> extends TxOps<S> {
  /** What statements outside any transaction run on. */
  readonly root: S;
  builders(session: S): Builders;
  all(session: S, q: unknown): Maybe<unknown[]>;
  get(session: S, q: unknown): Maybe<unknown>;
  run(session: S, q: unknown): Maybe<Changes>;
  rawAll(session: S, q: SQL): Maybe<unknown[]>;
  rawGet(session: S, q: SQL): Maybe<unknown>;
  rawRun(session: S, q: SQL): Maybe<Changes>;
  close(): Maybe<void>;
  /**
   * True when the log is empty; false when a reader holds it back (never a throw for that). It waits a moment for that reader,
   * or, `patient`, the handle's whole busy_timeout (the last attempt, at `close()`).
   */
  checkpoint(patient?: boolean): Maybe<boolean>;
  /** Milliseconds to wait before each retry of a checkpoint that answered false: the schedule is the whole of the retrying. */
  readonly checkpointRetryMs?: readonly number[] | undefined;
  backupTo(file: string): Maybe<void>;
  integrityCheck(): Maybe<string[]>;
}

type Op<S, A, R> = (session: S, arg: A) => Maybe<R>;
const isPromise = <T>(v: Maybe<T>): v is Promise<T> =>
  typeof (v as { then?: unknown } | null | undefined)?.then === 'function';

class Engine<S> {
  readonly scope: TxScope<S>;

  constructor(
    readonly driver: Driver<S>,
    watch: TxWatch,
  ) {
    this.scope = new TxScope(driver, watch);
  }

  /**
   * Where a builder must come from right now: the transaction the caller is in, else the root. Building never throws,
   * also for a finished transaction (a throw in a timer callback would take the process down): running it does.
   */
  source(own: Frame<S> | undefined): Builders {
    const frame = this.scope.peek(own);
    return this.driver.builders(frame ? frame.session : this.driver.root);
  }

  /** Runs one statement in the caller's frame, in arrival order behind whatever holds that frame's gate. */
  statement<A, R>(own: Frame<S> | undefined, op: Op<S, A, R>, arg: A): Promise<R> {
    let frame: Frame<S> | undefined;
    try {
      frame = this.scope.resolve(own);
    } catch (e) {
      return Promise.reject(e);
    }
    const gate = frame ? frame.gate : this.scope.root;
    if (gate.tryTake()) return this.run(frame, op, arg);
    return gate.wait().then(() => this.run(frame, op, arg));
  }

  /** The caller owns the gate. A synchronous driver (SQLite) costs one resolved Promise and nothing else. */
  private run<A, R>(frame: Frame<S> | undefined, op: Op<S, A, R>, arg: A): Promise<R> {
    const gate = frame ? frame.gate : this.scope.root;
    let out: Maybe<R>;
    try {
      this.scope.check(frame);
      out = op(frame ? frame.session : this.driver.root, arg);
    } catch (e) {
      gate.release();
      return Promise.reject(this.failed(frame, e));
    }
    if (!isPromise(out)) {
      gate.release();
      return Promise.resolve(out);
    }
    return out.then(
      (value) => {
        gate.release();
        return value;
      },
      (e) => {
        gate.release();
        throw this.failed(frame, e);
      },
    );
  }

  /**
   * A failed statement dooms its transaction: that is what PostgreSQL does, so SQLite is held to it too. The facade's own
   * refusals (a finished or doomed frame, a closed database) do not; a refused write in a read-only transaction does.
   */
  private failed(frame: Frame<S> | undefined, e: unknown): unknown {
    const err = this.driver.mapError(e);
    if (frame && err instanceof DbError && (err.kind !== 'misuse' || err.code === 'TX_READ_ONLY'))
      frame.failed = true;
    return err;
  }

  /** An operation on the whole database: never inside a transaction, and in turn behind the open one. */
  whole<R>(what: string, op: () => Maybe<R>): Promise<R> {
    try {
      if (this.scope.resolve(undefined))
        throw misuse(this.driver.kind, 'IN_TX', `${what} cannot run inside a transaction.`);
    } catch (e) {
      return Promise.reject(e);
    }
    return this.statement(undefined, op, undefined);
  }
}

// The builder entry points take Drizzle's own overloads from `Builders`; here they only forward.
type Entry = (...args: unknown[]) => unknown;
type Source = Record<keyof Builders, Entry>;

class Handle<S> {
  constructor(
    protected readonly engine: Engine<S>,
    private readonly frame: Frame<S> | undefined,
  ) {}

  get kind(): 'sqlite' | 'pg' {
    return this.engine.driver.kind;
  }

  private get source(): Source {
    return this.engine.source(this.frame) as unknown as Source;
  }
  select(...args: unknown[]): unknown {
    return this.source.select(...args);
  }
  selectDistinct(...args: unknown[]): unknown {
    return this.source.selectDistinct(...args);
  }
  insert(...args: unknown[]): unknown {
    return this.source.insert(...args);
  }
  update(...args: unknown[]): unknown {
    return this.source.update(...args);
  }
  delete(...args: unknown[]): unknown {
    return this.source.delete(...args);
  }

  rows(q: unknown): Promise<unknown[]> {
    return this.engine.statement(this.frame, this.engine.driver.all, q);
  }
  row(q: unknown): Promise<unknown> {
    return this.engine.statement(this.frame, this.engine.driver.get, q);
  }
  exec(q: unknown): Promise<Changes> {
    return this.engine.statement(this.frame, this.engine.driver.run, q);
  }
  rawRows(q: SQL): Promise<unknown[]> {
    return this.engine.statement(this.frame, this.engine.driver.rawAll, q);
  }
  rawRow(q: SQL): Promise<unknown> {
    return this.engine.statement(this.frame, this.engine.driver.rawGet, q);
  }
  rawExec(q: SQL): Promise<Changes> {
    return this.engine.statement(this.frame, this.engine.driver.rawRun, q);
  }

  tx<T>(fn: (tx: Exec) => Promise<T>, opts?: TxOptions): Promise<T> {
    return this.engine.scope.tx(
      this.frame,
      (frame) => fn(new Handle(this.engine, frame) as unknown as Exec),
      opts,
    );
  }
}

class Root<S> extends Handle<S> {
  private closing: Promise<void> | undefined;
  /** The pending retry of a checkpoint that a reader held back, and whether a chain of retries is under way. */
  private retry: ReturnType<typeof later> | undefined;
  private mending = false;

  constructor(engine: Engine<S>) {
    super(engine, undefined);
  }

  close(): Promise<void> {
    this.closing ??= this.engine
      .whole('close()', () => {
        this.engine.scope.closed = true;
        cancel(this.retry);
        // The retries end here, and the process may be about to exit (the CLI closes right after its purge): one last attempt,
        // waiting the handle's whole busy_timeout, as the last thing before the handle goes. It never fails the close.
        if (this.mending)
          try {
            void this.engine.driver.checkpoint(true);
          } catch {
            // the purge committed long ago and warned: closing goes on
          }
        return this.engine.driver.close();
      })
      .then(
        () => this.engine.scope.dispose(),
        (e) => {
          this.closing = undefined; // refused inside a transaction: a later close() must still work
          throw e;
        },
      );
    return this.closing;
  }
  async ping(): Promise<void> {
    await this.rawRow(sql`SELECT 1`);
  }
  /**
   * A read-only transaction that ends may be the reader that held a purge's checkpoint back, in this process or in another one that
   * has since closed (the CLI does, right after it purges): so the log is emptied here, in the background, once the read is over.
   * A transaction inside another one is a savepoint and ends nothing.
   */
  override async tx<T>(fn: (tx: Exec) => Promise<T>, opts?: TxOptions): Promise<T> {
    const sweep =
      opts?.readOnly === true &&
      !!this.engine.driver.checkpointRetryMs &&
      !this.engine.scope.peek(undefined);
    try {
      return await super.tx(fn, opts);
    } finally {
      if (sweep) void this.checkpoint().catch(() => undefined);
    }
  }
  async checkpoint(): Promise<boolean> {
    const done = await this.attempt();
    if (!done) this.mend(0);
    return done;
  }
  private attempt(): Promise<boolean> {
    return this.engine.whole('checkpoint()', () => this.engine.driver.checkpoint());
  }
  /**
   * A checkpoint that a reader held back is tried again by the driver's schedule, one chain at a time, and the chain ends when
   * one succeeds, when the schedule does, or at `close()`. The timer does not keep the process alive. Nobody awaits it.
   */
  private mend(step: number): void {
    if (step === 0 && this.mending) return;
    const wait = this.engine.driver.checkpointRetryMs?.[step];
    this.mending = wait !== undefined;
    if (wait === undefined) return;
    this.retry = later(() => {
      void this.attempt().then(
        (done) => {
          if (done) this.mending = false;
          else this.mend(step + 1);
        },
        () => {
          this.mending = false; // closed meanwhile, or the statement failed: the next purge's checkpoint does it
        },
      );
    }, wait).unref();
  }
  backupTo(file: string): Promise<void> {
    return this.engine.whole('backupTo()', () => this.engine.driver.backupTo(file));
  }
  integrityCheck(): Promise<string[]> {
    return this.engine.whole('integrityCheck()', () => this.engine.driver.integrityCheck());
  }
}

/** The facade over one backend. */
export function createDb<S>(driver: Driver<S>, watch: TxWatch = {}): Db {
  return new Root(new Engine(driver, watch)) as unknown as Db;
}
