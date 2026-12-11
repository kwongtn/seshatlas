// The PostgreSQL 19 side of the `Db` facade (ADR-0138): a `pg.Pool`, one Drizzle instance, and the same gate, frames
// and watchdog as SQLite (`db/facade.ts`). A transaction owns one pooled client from BEGIN to COMMIT; a statement
// outside a transaction takes any. Opening does not migrate and takes no server lock: `db/migrate-pg.ts` and
// `db/pg-locks.ts` do (ADR-0143).
import { AsyncLocalStorage } from 'node:async_hooks';
import { DrizzleQueryError, type SQL } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import {
  type Builders,
  type Changes,
  type Db,
  DbError,
  type DbErrorKind,
  misuse,
  readOnlyWrite,
} from './exec.js';
import { createDb, type Driver } from './facade.js';
import { type TxWatch, watchFromEnv } from './mutex.js';
import { TX_LOCK_KEYS } from './pg-locks.js';

/** The pool, or the one client a transaction owns. */
type Session = pg.Pool | pg.PoolClient;
/** A Drizzle builder in its PostgreSQL form: a select or a `returning()` gives rows, anything else the driver's result. */
interface Built {
  execute(): Promise<unknown[] | pg.QueryResult>;
}

const KINDS: Record<string, DbErrorKind> = {
  '23505': 'unique',
  '23503': 'foreign_key',
  '23502': 'not_null',
  '23514': 'check',
  '40001': 'busy', // serialization failure
  '40P01': 'busy', // deadlock
  '55P03': 'busy', // lock not available
  '57P01': 'unavailable', // the server is shutting down, or the backend was terminated
  '57P02': 'unavailable',
  '57P03': 'unavailable', // starting up
  '53300': 'unavailable', // too many connections
};

// Anchored: a codec's own error (a JSON parse error quotes the text it choked on) must never match by accident.
const LOST =
  /^(Connection terminated|Client has encountered a connection error|Client was closed|timeout exceeded when trying to connect|timeout expired|Query read timeout)/;

/**
 * A `pg` or Drizzle error becomes a `DbError`. Drizzle's own error carries the statement and its parameters, and
 * PostgreSQL puts values into `detail` and into some messages (`22P02`): none of that is kept. The server's message
 * survives only where it names identifiers and nothing else, class 23 (constraints) and class 42 (the statement does
 * not fit the schema). Anything that is not a driver error comes back unchanged, but for a SyntaxError (a stored JSON text
 * that will not parse), which comes back with a message of our own: V8's quotes the text.
 */
export function mapPgError(thrown: unknown): unknown {
  const wrapped = thrown instanceof DrizzleQueryError;
  const e: unknown = wrapped ? thrown.cause : thrown;
  if (e instanceof DbError) return e;
  if (e instanceof pg.DatabaseError) {
    const code = e.code ?? 'XX000';
    if (code === '25006') return readOnlyWrite('pg'); // cannot execute INSERT in a read-only transaction
    // "Key (provider, subject)=(...) already exists.": the column names, never the values after them
    const key = /^Key \((.+?)\)=/.exec(e.detail ?? '')?.[1]?.split(', ');
    return new DbError({
      kind: KINDS[code] ?? (code.startsWith('08') ? 'unavailable' : 'other'),
      code,
      backend: 'pg',
      message: /^(23|42)/.test(code) ? e.message : `PostgreSQL error ${code}`,
      table: e.table,
      columns: e.column ? [e.column] : key?.every((c) => /^\w+$/.test(c)) ? key : undefined,
      constraint: e.constraint,
    });
  }
  // No SQLSTATE: the connection itself failed, with a socket error or one of pg's own messages
  const code = (e as { code?: unknown } | null)?.code;
  const socket = typeof code === 'string' && /^E[A-Z_]+$/.test(code);
  if (e instanceof Error && (socket || LOST.test(e.message)))
    return new DbError({
      kind: 'unavailable',
      code: socket ? (code as string) : 'CONNECTION',
      backend: 'pg',
      message: 'The PostgreSQL server cannot be reached.',
    });
  // A stored JSON text that will not parse (the codec of pg-codecs.ts): V8's message quotes a piece of it, and a person wrote it
  if (e instanceof SyntaxError) return new SyntaxError('A stored JSON text could not be read.');
  if (!wrapped) return thrown;
  return new DbError({
    kind: 'other',
    code: 'DRIVER',
    backend: 'pg',
    message: 'A PostgreSQL statement failed in the driver.',
  });
}

/**
 * A connection lost after something that commits was sent (a COMMIT, or a write outside a transaction): the server may have
 * committed it or not, and nothing can ask it now (ADR-0155). `outcome_unknown`, never the retryable `unavailable`: a retry could
 * write twice. Undefined for any other failure.
 */
function lostAfterSend(e: unknown, message: string): DbError | undefined {
  const lost = mapPgError(e);
  if (!(lost instanceof DbError) || lost.kind !== 'unavailable') return undefined;
  return new DbError({ kind: 'outcome_unknown', code: lost.code, backend: 'pg', message });
}

/**
 * A statement outside a transaction that only reads, told by its first keyword. Drizzle's select starts with `select`, and no
 * SELECT run outside a transaction here writes (the one function call that does, seshatctl's `setval`, is idempotent). Anything
 * else counts as a write, a raw statement and a WITH included, so that a doubt never becomes a retry invitation.
 */
const READ = /^\s*(select|show)\b/i;
const LOST_COMMIT =
  'The connection to PostgreSQL was lost during COMMIT: the transaction may or may not have been committed.';
const LOST_WRITE =
  'The connection to PostgreSQL was lost after a statement outside a transaction was sent: it may or may not have been applied.';

// SQLite hands every integer over as a JavaScript number, so PostgreSQL does too: int8 (also what count() returns)
// and numeric (what sum() of a bigint returns). An int8 beyond 2^53 is refused, never rounded.
const PARSERS: Record<number, (value: string) => number> = {
  20: (value) => {
    const n = Number(value);
    if (Number.isSafeInteger(n)) return n;
    throw new DbError({
      kind: 'other',
      code: 'INT8_RANGE',
      backend: 'pg',
      message: 'A bigint beyond 2^53 cannot be read as a JavaScript number.',
    });
  },
  1700: Number,
};

// A backend that dies between two statements makes its client emit `error`; unhandled, that ends the process. The
// next statement on that client fails and is mapped.
const ignore = (): void => {};

/** Options of `openPgDb`: the transaction watch of every backend, and the one bound of this one. */
export type PgOptions = TxWatch & {
  /**
   * The longest a transaction waits for each of its named locks, in milliseconds (ADR-0149): per lock name, so a transaction that
   * names two can wait twice that. A tighter `lock_timeout` that the operator set on the database or role is kept (the smaller of
   * the two applies; 0 is none). Default 5000, as SQLite's `busy_timeout`.
   */
  lockWaitMs?: number | undefined;
};

const LOCK_WAIT_MS = 5000;

function driver(pool: pg.Pool, lockWaitMs: number): Driver<Session> {
  // Drizzle binds a builder to the client it was made with. Here every builder is made with this stand-in, which
  // sends each query to the session its statement was issued for: the same builder runs on the pool or inside a
  // transaction, whichever handle built it. It also sets the type parsers per query, because Drizzle's session
  // overrides `types` on every query and falls back to the global parsers, so a parser set on the pool never applies.
  const target = new AsyncLocalStorage<Session>();
  const orm = drizzle({
    client: {
      query: (config: pg.QueryConfig, values?: unknown[]) => {
        const types = config.types ?? pg.types;
        const getTypeParser = (oid: number, format?: 'text' | 'binary') =>
          (format !== 'binary' && PARSERS[oid]) || types.getTypeParser(oid, format as 'text');
        const q = { ...config, types: { getTypeParser } as pg.CustomTypesConfig };
        const s = target.getStore() ?? pool;
        return s === pool ? alone(q, values) : s.query(q, values);
      },
    } as unknown as pg.Pool,
  });
  const built = (s: Session, q: unknown) => target.run(s, () => (q as Built).execute());
  // execute(sql) is lazy: it sends nothing until someone calls then(), which therefore has to happen in here
  const raw = (s: Session, q: SQL) => target.run(s, () => orm.execute(q).then((r) => r));
  const changes = (r: unknown[] | pg.QueryResult): Changes => ({
    changes: Array.isArray(r) ? r.length : (r.rowCount ?? 0),
  });
  const say = async (client: Session, text: string): Promise<void> => {
    await client.query(text);
  };
  const done = (client: pg.PoolClient, broken?: boolean): void => {
    client.removeListener('error', ignore);
    client.release(broken); // a broken client is destroyed, not reused
  };
  // A statement outside a transaction commits on its own. Its client is taken here, not by `pool.query`, so that a failure is
  // known to come before the statement was sent (no client: nothing was done, `unavailable`, retryable) or after it: then a write
  // may have committed, and a lost connection is `outcome_unknown` (ADR-0155). A read keeps `unavailable`: reading again is harmless.
  const alone = async (q: pg.QueryConfig, values?: unknown[]): Promise<pg.QueryResult> => {
    const client = await pool.connect();
    client.on('error', ignore);
    try {
      const r = await client.query(q, values);
      done(client);
      return r;
    } catch (e) {
      done(client, true); // as pool.query does: a client that failed is not reused
      throw (READ.test(q.text) ? undefined : lostAfterSend(e, LOST_WRITE)) ?? e;
    }
  };
  return {
    kind: 'pg',
    root: pool,
    builders: () => orm as unknown as Builders,
    all: (s, q) => built(s, q) as Promise<unknown[]>,
    get: async (s, q) => ((await built(s, q)) as unknown[])[0],
    run: async (s, q) => changes(await built(s, q)),
    rawAll: async (s, q) => (await raw(s, q)).rows,
    rawGet: async (s, q) => (await raw(s, q)).rows[0],
    rawRun: async (s, q) => changes(await raw(s, q)),
    // Always explicit: a named lock relies on READ COMMITTED (a statement after the lock sees every commit before the
    // grant), and a server whose default is another level must not change that. A read-only transaction is one snapshot.
    begin: async (readOnly) => {
      const client = await pool.connect();
      client.on('error', ignore);
      try {
        await client.query(
          readOnly
            ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'
            : 'BEGIN ISOLATION LEVEL READ COMMITTED',
        );
      } catch (e) {
        done(client, true);
        throw e;
      }
      return client;
    },
    // Held by the transaction, released by its end (never by the caller); a failure here rolls the transaction back.
    // The wait is bounded, as SQLite's busy_timeout bounds its own: a holder that hangs or is suspended would otherwise keep
    // this transaction, its connection and the process's whole gate for as long as it lives, and the watchdog cannot end the
    // wait (its ROLLBACK queues behind the lock on the same client). The bound is `lock_timeout` for the locks only (local to
    // the transaction): the smaller of `lockWaitMs` and the operator's own, when it has one (0 is none), so that a tighter setting
    // is never loosened. Put back before the body so that its own row-lock waits keep the server's setting. 55P03 is `busy`.
    lock: async (s, names) => {
      const row = (await s.query(`SELECT setting FROM pg_settings WHERE name = 'lock_timeout'`))
        .rows[0];
      const was = Number(row?.setting ?? 0); // milliseconds, whatever unit the operator wrote
      const set = (ms: number) =>
        s.query(`SELECT set_config('lock_timeout', $1, true)`, [`${ms}ms`]);
      await set(was > 0 ? Math.min(was, lockWaitMs) : lockWaitMs);
      for (const name of names)
        await s.query('SELECT pg_advisory_xact_lock($1)', [TX_LOCK_KEYS[name]]);
      await set(was);
    },
    // When this throws, the facade calls rollback(), which gives the client back.
    commit: async (s) => {
      let command: string;
      try {
        ({ command } = await s.query('COMMIT'));
      } catch (e) {
        throw lostAfterSend(e, LOST_COMMIT) ?? e;
      }
      // PostgreSQL answers the COMMIT of an aborted transaction with ROLLBACK and no error
      if (command === 'ROLLBACK')
        throw misuse(
          'pg',
          'TX_ABORTED',
          'PostgreSQL rolled the transaction back at COMMIT: a statement had failed inside it.',
        );
      done(s as pg.PoolClient);
    },
    rollback: async (s) => {
      try {
        await s.query('ROLLBACK');
        done(s as pg.PoolClient);
      } catch {
        done(s as pg.PoolClient, true);
      }
    },
    savepoint: (s, depth) => say(s, `SAVEPOINT s${depth}`),
    release: (s, depth) => say(s, `RELEASE SAVEPOINT s${depth}`),
    rollbackTo: (s, depth) =>
      say(s, `ROLLBACK TO SAVEPOINT s${depth}; RELEASE SAVEPOINT s${depth}`),
    mapError: mapPgError,
    close: () => pool.end(),
    checkpoint: () => true, // nothing of ours to empty
    backupTo: () => {
      throw new Error('backupTo() is SQLite only: on PostgreSQL the portable dump is the backup.');
    },
    integrityCheck: () => [],
  };
}

/**
 * The facade over one pool; resolves once the server has answered. `config` is what `pg.Pool` takes (host, port,
 * database, user, password, ssl, max). The schema must already be there (`migratePg`).
 */
export async function openPgDb(config: pg.PoolConfig, opts: PgOptions = {}): Promise<Db> {
  // Without a limit an unreachable host holds the gate, and every request behind it, until the kernel gives up.
  const pool = new pg.Pool({ connectionTimeoutMillis: 5000, ...config });
  pool.on('error', ignore); // an idle client lost its backend: the pool has already dropped it
  // txStrict has no meaning here: every PostgreSQL statement turns the event loop
  const db = createDb(driver(pool, opts.lockWaitMs ?? LOCK_WAIT_MS), {
    ...watchFromEnv(opts),
    txStrict: false,
  });
  try {
    await db.ping();
  } catch (e) {
    await pool.end();
    throw e;
  }
  return db;
}
