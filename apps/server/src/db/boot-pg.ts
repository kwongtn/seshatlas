// The PostgreSQL half of the boot (ADR-0148). In order: wait until the server answers; take the one-server lock (the
// server only); the guards that need the database ((f) and (a)); migrate; check that the runtime login may read the tables; open the
// pool; write the storage marker (the server only). It talks to
// PostgreSQL through `pg` and refuses with errors that are safe to print: a SQLSTATE or socket code and a fixed hint,
// never the server's message (it can quote a value), the SQL or the connection string.
//
// Nothing here calls assertBackend(): db/open.ts checks the configuration against the tables the process loaded, then
// hands over. A database NEWER than the code (its journal holds migrations this build does not have) is accepted, as on
// SQLite, so an older build can start on a database a newer one migrated: `pending` below is false for it.
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import pg from 'pg';
import { type DatabaseConfig, storageSummary } from '../config.js';
import type { Paths } from '../context.js';
import type { Logger } from '../log.js';
import { type Db, DbError, isRetryable } from './exec.js';
import { MigrationError, migratePg, pgMigrationsDir } from './migrate-pg.js';
import { openPgDb } from './pg.js';
import { MIGRATE_LOCK_KEY, SERVER_LOCK_KEY } from './pg-locks.js';
import {
  assertNoUnmigratedSqlite,
  assertPostgresNotReplaced,
  MARKER_FILE,
  StorageGuardError,
  type StorageOptions,
  StorageUnavailableError,
  writeMarker,
} from './storage-guards.js';

const WAIT_MS = 60_000;
const STEP_MS = 2000;
const CONNECT_TIMEOUT_MS = 5000;

// A code is a token such as `28P01` or `ECONNREFUSED`; anything else is dropped rather than trusted.
const codeOf = (e: unknown): string | undefined => {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === 'string' && /^[A-Z0-9_]{1,40}$/.test(code) ? code : undefined;
};

// Reaching PostgreSQL failed in a way that waiting can mend: it is starting up, restarting or ended our session (57P01 to
// 57P05), it is out of connections, memory or disk (class 53), a connection exception (08...), or the network has not answered yet.
const TRANSIENT =
  /^(?:ECONNREFUSED|ECONNRESET|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|ENOTFOUND|EAI_AGAIN|EPIPE|57P0[1-5]|53[0-9A-Z]{3}|08[0-9A-Z]{3})$/;

// What `pg` itself says, with no code, of a connection that did not come up or went away (pg/lib/client.js). Any other
// codeless error is a bug, which waiting does not mend: a loose word such as "ended" in a TypeError must not match.
const DRIVER_OUTAGE =
  /^(?:timeout expired|Connection terminated(?: unexpectedly)?|Query read timeout|Client has encountered a connection error and is not queryable)$/;

const TLS_CODE = /CERT|TLS|SSL|SIGNATURE|ISSUER/;
// `pg` words a server that refuses the TLS handshake without a code (pg/lib/connection.js)
const TLS_TEXT =
  /^(?:The server does not support SSL connections|There was an error establishing an SSL connection)$/;

const messageOf = (e: unknown): string => String((e as { message?: unknown } | null)?.message);

/** True for an outage (wait and try again); false for a refusal that waiting cannot mend (login, database name, TLS). */
export function isTransient(e: unknown): boolean {
  const code = codeOf(e);
  return code !== undefined ? TRANSIENT.test(code) : DRIVER_OUTAGE.test(messageOf(e));
}

/**
 * A failure of the driver or of the connection it made: an error the server sent (`pg.DatabaseError`, SQLSTATE), an outage,
 * a TLS refusal. A code alone does not make one: `EACCES` of a file, `ERR_MODULE_NOT_FOUND` of a bug are not the connection's.
 */
function isDriverError(e: unknown): boolean {
  if (e instanceof pg.DatabaseError || isTransient(e)) return true;
  const code = codeOf(e);
  return code !== undefined ? TLS_CODE.test(code) : TLS_TEXT.test(messageOf(e));
}

function hintFor(e: unknown): string {
  const code = codeOf(e);
  if (code === '28P01' || code === '28000')
    return 'the login was refused: check the user and the password (SESHATLAS_DATABASE_URL, and SESHATLAS_DATABASE_MIGRATE_URL if it is set)';
  if (code === '3D000')
    return 'the database does not exist: create it, or fix the name in SESHATLAS_DATABASE_URL';
  if (code !== undefined ? TLS_CODE.test(code) : TLS_TEXT.test(messageOf(e)))
    return 'the TLS handshake failed: check SESHATLAS_DATABASE_SSL and SESHATLAS_DATABASE_CA_FILE';
  return 'the connection failed';
}

/** The refusal for a driver error: its code and a fixed hint, nothing else of it. */
function refusal(where: string, e: unknown): StorageUnavailableError {
  const code = codeOf(e);
  return new StorageUnavailableError(
    `${where} could not be used${code ? ` (${code})` : ''}: ${hintFor(e)}`,
  );
}

const isOurs = (e: unknown): boolean =>
  e instanceof StorageGuardError || e instanceof StorageUnavailableError || e instanceof DbError;

/**
 * What a failed boot throws: our own errors as they are, a failed migration as an unavailable storage with its message,
 * a driver error (the server's, a lost connection, a TLS refusal) as a refusal that names the code only, and anything else
 * (a missing migrations folder, a file error, a bug) as it is: it holds no value.
 */
function safe(where: string, e: unknown): unknown {
  // its message is the migration, the code and a fixed hint: safe to print as it is
  if (e instanceof MigrationError) return new StorageUnavailableError(e.message);
  return isOurs(e) || !isDriverError(e) ? e : refusal(where, e);
}

/** The login in the form `pg` takes it; `as: 'migrate'` is the migration role when the deployment has one. */
export function clientConfig(
  d: DatabaseConfig,
  as: 'runtime' | 'migrate' = 'runtime',
  application = 'seshatlas',
): pg.ClientConfig {
  const who = as === 'migrate' && d.migrate ? d.migrate : d;
  return {
    host: d.host,
    port: d.port,
    database: d.database,
    user: who.user,
    password: who.password,
    ssl:
      d.ssl === 'off'
        ? false
        : { rejectUnauthorized: true, ...(d.caFile ? { ca: readFileSync(d.caFile, 'utf8') } : {}) },
    // Without a limit an unreachable host holds a connect for as long as the kernel allows
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    application_name: application,
  };
}

/**
 * The lock's own connection (ADR-0148 decision 4). Nothing else talks on it, so a half-open socket (a failover, a NAT that
 * dropped its mapping) would go unnoticed for the operating system's two hours: TCP keepalive starts after 30 s, and no
 * query waits longer than 10 s, which bounds the heartbeat and the unlock at close.
 */
export function lockClientConfig(d: DatabaseConfig): pg.ClientConfig {
  return {
    ...clientConfig(d, 'runtime', 'seshatlas-lock'),
    keepAlive: true,
    keepAliveInitialDelayMillis: 30_000,
    query_timeout: 10_000,
  };
}

export interface WaitOptions {
  windowMs?: number;
  stepMs?: number;
}

/**
 * Runs `attempt` until it succeeds and returns what it returned. An outage is retried every `stepMs` for `windowMs` (a line
 * in the log per attempt); a refusal that waiting cannot mend (wrong password, no such database, TLS) and any error of our
 * own fail at once, as `safe` words them. The one error of ours that is waited on is a retryable `DbError` (an outage or no
 * free connection met by the pool).
 */
export async function waitForPg<T = void>(
  attempt: () => Promise<T>,
  where: string,
  log: Logger,
  o: WaitOptions = {},
): Promise<T> {
  const windowMs = o.windowMs ?? WAIT_MS;
  const stepMs = o.stepMs ?? STEP_MS;
  const deadline = Date.now() + windowMs;
  for (let n = 1; ; n++) {
    try {
      return await attempt();
    } catch (e) {
      // a DbError of kind busy or unavailable is what the pool step (openPgDb's ping) makes of an outage: wait on it too
      if (!isRetryable(e) && (isOurs(e) || !isTransient(e))) throw safe(where, e);
      const code = codeOf(e);
      if (Date.now() + stepMs > deadline)
        throw new StorageUnavailableError(
          `${where} did not answer within ${Math.round(windowMs / 1000)} s${code ? ` (${code})` : ''}: is it running, and are the host and port right?`,
        );
      log.warn(
        { attempt: n, code, retryInMs: stepMs },
        'PostgreSQL is not reachable yet; trying again',
      );
      await sleep(stepMs);
    }
  }
}

/** Connects and asks one question: a login that cannot do that is no use to anything after it. */
async function connectOnce(login: pg.ClientConfig): Promise<void> {
  const client = new pg.Client(login);
  client.on('error', () => {}); // a backend that dies between statements is reported by the next query
  try {
    await client.connect();
    await client.query('SELECT 1');
  } finally {
    await client.end().catch(() => {});
  }
}

/** What the server-lock connection needs of `pg.Client`; the tests pass a fake. */
export interface LockClient {
  connect(): Promise<unknown>;
  query(text: string, values?: unknown[]): Promise<{ rows: { ok?: unknown }[] }>;
  end(): Promise<void>;
  on(event: 'error' | 'end', listener: () => void): unknown;
}

/**
 * What the lock session sets on itself, each settable by any login (checked on PostgreSQL 19): a database or a provider may
 * end idle sessions (`idle_session_timeout`), and the server notices a dead peer by keepalive within 30 + 3 x 10 s.
 * A setting this platform does not know is skipped.
 */
const SESSION_SETTINGS = [
  'idle_session_timeout = 0',
  'tcp_keepalives_idle = 30',
  'tcp_keepalives_interval = 10',
  'tcp_keepalives_count = 3',
];

/** `p`, or a rejection after `ms` with the text `pg` gives a query that timed out. */
function within<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Query read timeout')), ms);
    timer.unref();
    p.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/**
 * The one-server lock (ADR-0143 `SERVER_LOCK_KEY`): a session advisory lock on a connection of its own, held until
 * `release()`. A pool would close the idle connection that holds it after ten seconds.
 *
 * When that connection drops (a restart of PostgreSQL, a dropped network) the lock is gone with it. The lock is taken
 * again, once a second, for as long as it takes: if PostgreSQL is down the server keeps answering 503 meanwhile and the
 * database refuses everyone alike; if the lock is free it is held again and nothing else happens; if another server holds
 * it, or the retry fails for a reason waiting cannot mend, `onLost` is called once and the process stops. A second
 * server could have started in the gap (the retry interval plus the outage); it is then the one that holds the lock.
 */
export class ServerLock {
  private client: LockClient | undefined;
  private released = false;
  private beat: NodeJS.Timeout | undefined;
  private beating = false;
  private reported = false;

  constructor(
    private readonly o: {
      make: () => LockClient;
      log: Logger;
      onLost: (why: string) => void;
      retryMs?: number;
      /** How often the held connection is asked a question, and how long it has to answer (defaults 15 s and 10 s). */
      heartbeatMs?: number;
      heartbeatTimeoutMs?: number;
    },
  ) {}

  /** True when this process holds the lock now, false when another one does. Throws when PostgreSQL cannot be reached. */
  acquire(): Promise<boolean> {
    return this.take();
  }

  private async take(): Promise<boolean> {
    const c = this.o.make();
    c.on('error', () => this.lost(c)); // without a listener an 'error' would end the process
    c.on('end', () => this.lost(c));
    let held = false;
    try {
      await c.connect();
      for (const setting of SESSION_SETTINGS)
        await c.query(`SET ${setting}`).catch(() => {
          this.o.log.warn(
            { setting: setting.split(' ')[0] },
            'the lock session could not be given a setting',
          );
        });
      const { rows } = await c.query('SELECT pg_try_advisory_lock($1) AS ok', [SERVER_LOCK_KEY]);
      held = rows[0]?.ok === true;
    } finally {
      if (held) {
        this.client = c;
        this.startBeat(c);
      } else await c.end().catch(() => {});
    }
    return held;
  }

  /** `onLost` at most once: the process is stopping. */
  private report(why: string): void {
    if (this.reported) return;
    this.reported = true;
    this.o.onLost(why);
  }

  private lost(c: LockClient): void {
    if (c !== this.client || this.released) return; // a discarded connection, or the end of a release
    this.client = undefined;
    this.stopBeat();
    void this.retake();
  }

  private startBeat(c: LockClient): void {
    this.stopBeat();
    this.beat = setInterval(() => void this.heartbeat(c), this.o.heartbeatMs ?? 15_000);
    this.beat.unref(); // a pending beat never keeps the process alive
  }

  private stopBeat(): void {
    clearInterval(this.beat);
    this.beat = undefined;
  }

  /** A connection that answers nothing is as good as lost: end it and take the lock again, rather than find out in hours. */
  private async heartbeat(c: LockClient): Promise<void> {
    if (c !== this.client || this.beating) return;
    this.beating = true;
    try {
      await within(c.query('SELECT 1'), this.o.heartbeatTimeoutMs ?? 10_000);
    } catch {
      if (c === this.client) {
        this.o.log.warn('the one-server lock connection does not answer; ending it');
        void c.end().catch(() => {});
        this.lost(c);
      }
    } finally {
      this.beating = false;
    }
  }

  private async retake(): Promise<void> {
    const { log, retryMs = 1000 } = this.o;
    log.warn('the connection that holds the one-server lock was lost; taking the lock again');
    try {
      for (;;) {
        await sleep(retryMs, undefined, { ref: false }); // a pending retry never keeps the process alive
        if (this.released) return;
        try {
          const held = await this.take();
          if (this.released) {
            await this.release(); // release() ran while the connection was being made
            return;
          }
          if (held) {
            log.warn('the one-server lock is held again');
            return;
          }
          return this.report('another server holds the lock now');
        } catch (e) {
          if (isTransient(e)) continue; // PostgreSQL is down or restarting: keep trying
          return this.report(
            `the lock could not be taken again${codeOf(e) ? ` (${codeOf(e)})` : ''}`,
          );
        }
      }
    } catch (e) {
      // a retake that broke has not taken the lock: the server must not go on without it
      log.error({ err: e }, 'the one-server lock could not be handled');
      this.report('the one-server lock could not be handled');
    }
  }

  /** Ends the session, which frees the lock. Idempotent. */
  async release(): Promise<void> {
    this.released = true;
    this.stopBeat();
    const c = this.client;
    this.client = undefined;
    // unlocking first keeps the lock from outliving us behind a session pooler; ending the session frees it anyway
    await c?.query('SELECT pg_advisory_unlock($1)', [SERVER_LOCK_KEY]).catch(() => {});
    await c?.end().catch(() => {});
  }
}

export interface Inspection {
  /** No `users` table, or no row in it: nobody has used this database yet. */
  empty: boolean;
  /** No `users` table at all: never migrated, or made again. A migrated database that nobody has set up has the table and no row. */
  noUsersTable: boolean;
  /** The code has migrations the journal lacks, or the login may not read the journal (then `migratePg` says why). */
  pending: boolean;
  /**
   * A session holds the one-server lock: a server is running on this database (our own session when `server` is set).
   * Read from `pg_locks`, which takes nothing: a try-lock would hold the lock for an instant, and a server that starts in
   * that instant would be refused.
   */
  serverRunning: boolean;
}

const MISSING = new Set(['42P01', '3F000']); // the table or the schema does not exist

/** The rows of `text`, 'absent' when the table is not there, 'denied' when the role may not read it. */
async function look<T>(c: pg.Client, text: string): Promise<T[] | 'absent' | 'denied'> {
  try {
    return (await c.query(text)).rows as T[];
  } catch (e) {
    const code = codeOf(e);
    if (code !== undefined && MISSING.has(code)) return 'absent';
    if (code === '42501') return 'denied';
    throw e;
  }
}

/** `created_at` of the newest migration of the code: a journal at least this new has nothing left to apply. */
const newestMigration = (): number =>
  Math.max(
    ...readMigrationFiles({ migrationsFolder: pgMigrationsDir() }).map((m) => m.folderMillis),
  );

/** Reads the state of the database, writes nothing. The same skip rule as `migratePg`: `lastMillis >= folderMillis`. */
export async function inspect(login: pg.ClientConfig): Promise<Inspection> {
  const client = new pg.Client(login);
  client.on('error', () => {});
  await client.connect();
  try {
    const users = await look(client, 'SELECT 1 FROM users LIMIT 1');
    const last = await look<{ created_at: string }>(
      client,
      'SELECT created_at FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1',
    );
    const held = await client.query(
      `SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND objsubid = 1 AND granted
         AND database = (SELECT oid FROM pg_database WHERE datname = current_database())
         AND classid = $1 AND objid = $2 LIMIT 1`,
      [Number(SERVER_LOCK_KEY >> 32n), Number(SERVER_LOCK_KEY & 0xffffffffn)],
    );
    return {
      empty: users === 'absent' || (users !== 'denied' && users.length === 0),
      noUsersTable: users === 'absent',
      pending:
        typeof last === 'string' ||
        last.length === 0 ||
        Number(last[0]?.created_at) < newestMigration(),
      serverRunning: held.rows.length > 0,
    };
  } finally {
    await client.end().catch(() => {});
  }
}

/**
 * The runtime login has to read what the migration login made. A role that was never granted the tables starts, then
 * answers 500 to everything (42501): the boot says so, and how to mend it, before the pool and the marker.
 */
async function assertMayRead(login: pg.ClientConfig): Promise<void> {
  const client = new pg.Client(login);
  client.on('error', () => {});
  try {
    await client.connect();
    await client.query('SELECT 1 FROM users LIMIT 0');
  } catch (e) {
    if (codeOf(e) === '42501')
      throw new StorageGuardError(
        'The login of SESHATLAS_DATABASE_URL may not read the tables of the diary (42501): grant it SELECT, INSERT, UPDATE and DELETE on the tables and USAGE on the sequences that the migrations made (ALTER DEFAULT PRIVILEGES does it for the ones still to come), then start again.',
      );
    throw e;
  } finally {
    await client.end().catch(() => {});
  }
}

/**
 * `migratePg` waits for the migration lock without a limit. A migration that someone else runs is waited for here
 * with one: the lock is polled, and freed again at once, for `windowMs`.
 */
async function waitForMigrations(
  login: pg.ClientConfig,
  where: string,
  log: Logger,
  windowMs: number,
): Promise<void> {
  const client = new pg.Client(login);
  client.on('error', () => {});
  await client.connect();
  try {
    const deadline = Date.now() + windowMs;
    for (let n = 1; ; n++) {
      const { rows } = await client.query('SELECT pg_try_advisory_lock($1) AS ok', [
        MIGRATE_LOCK_KEY,
      ]);
      if (rows[0]?.ok === true) {
        await client.query('SELECT pg_advisory_unlock($1)', [MIGRATE_LOCK_KEY]);
        return;
      }
      if (Date.now() + 500 > deadline)
        throw new StorageUnavailableError(
          `another process has been migrating ${where} for over ${Math.round(windowMs / 1000)} s: wait for it to finish, then start again`,
        );
      if (n === 1) log.info('another process is migrating the PostgreSQL database; waiting for it');
      await sleep(500);
    }
  } finally {
    await client.end().catch(() => {});
  }
}

/**
 * The PostgreSQL database `d` names, ready to use: reachable, locked to this server (when `o.server`), checked, migrated.
 * Every failure is a StorageGuardError (refused, exit 78), a StorageUnavailableError (exit 1) or a DbError, each safe to
 * print. The lock is released when anything after it fails. The whole start is inside the wait of guard (d): a PostgreSQL that
 * goes away, or has no connection to give, between two of its steps is waited for too, and the start begins again.
 */
export async function openPostgres(
  d: DatabaseConfig,
  paths: Pick<Paths, 'data' | 'db'>,
  log: Logger,
  o: StorageOptions = {},
): Promise<Db> {
  const where = d.host.startsWith('/')
    ? `PostgreSQL (socket ${d.host})`
    : `PostgreSQL at ${d.host}:${d.port}`;
  const windowMs = o.waitMs ?? WAIT_MS;
  const runtime = clientConfig(d);
  const migrator = clientConfig(d, 'migrate', 'seshatlas-migrate');
  log.info({ storage: storageSummary({ database: d }) }, 'opening PostgreSQL');
  return waitForPg(
    async () => {
      await connectOnce(runtime);
      let lock: ServerLock | undefined;
      try {
        if (o.server) {
          lock = new ServerLock({
            make: () => new pg.Client(lockClientConfig(d)),
            log,
            onLost: o.onLockLost ?? ((why) => log.error({ why }, 'the one-server lock was lost')),
          });
          if (!(await lock.acquire()))
            throw new StorageGuardError(
              'Another Seshatlas server is already running on this PostgreSQL database (it holds the one-server lock): stop it first, or give this server a database of its own.',
            );
        }
        const seen = await inspect(migrator);
        // both guards run before anything is written to the database, and (f) first: its advice (restore) is the safer one
        assertPostgresNotReplaced(paths.data, seen.noUsersTable);
        assertNoUnmigratedSqlite(paths.db, seen.empty);
        if (seen.pending) {
          // seshatctl would migrate the schema under a running server of an older build: that one is stopped first
          if (!o.server && seen.serverRunning)
            throw new StorageGuardError(
              'A migration is pending on this PostgreSQL database, and a Seshatlas server is running on it (it holds the one-server lock): stop the server first, then run seshatctl again, or start the server of this build, which migrates it.',
            );
          await waitForMigrations(migrator, where, log, windowMs);
          if ((await inspect(migrator)).pending) {
            const { applied } = await migratePg(migrator); // someone else may have finished while we waited
            log.info({ applied }, 'applied the PostgreSQL migrations');
          }
        }
        await assertMayRead(runtime);
        const db = await openPgDb({ ...runtime, max: d.poolMax });
        // Only the server marks a folder as PostgreSQL's: seshatctl run with a stray URL in its shell must not turn a SQLite folder away
        if (o.server) {
          try {
            writeMarker(paths.data);
          } catch (e) {
            await db.close().catch(() => {});
            // a file error is not the connection's: say which folder, not "PostgreSQL could not be used"
            throw new StorageUnavailableError(
              `Seshatlas could not save ${MARKER_FILE} in the data folder ${paths.data}${codeOf(e) ? ` (${codeOf(e)})` : ''}: check who owns the folder and that the disk has room, then start again.`,
            );
          }
        }
        if (lock) {
          const held = lock;
          const close = db.close.bind(db);
          db.close = async () => {
            await close(); // the pool first, then the lock: nothing is served without it
            await held.release();
          };
        }
        return db;
      } catch (e) {
        await lock?.release();
        throw e;
      }
    },
    where,
    log,
    { windowMs },
  );
}
