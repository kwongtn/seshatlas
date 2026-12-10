// The PostgreSQL half of the boot (ADR-0148). The first half needs no database: the retry, the refusals and the lock's
// re-take loop run against fakes. The second half runs when SESHATLAS_TEST_DATABASE_URL is set (the shared test container,
// `corepack pnpm --silent pg:url`): every case gets a scratch database of its own, and none of them stops the server. The
// cases that end the lock's backend end that one session, found by its pid, its database and its application name, and no other.
import { EventEmitter } from 'node:events';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseConfig } from '../config.js';
import { createLogger } from '../log.js';
import { prefixFromEnv } from '../test/pg-scratch.js';
import {
  clientConfig,
  isTransient,
  type LockClient,
  lockClientConfig,
  openPostgres,
  ServerLock,
  waitForPg,
  warnWithoutMaintain,
} from './boot-pg.js';
import { type Db, DbError } from './exec.js';
import { MigrationError, migratePg, pgMigrationsDir } from './migrate-pg.js';
import { openPgDb } from './pg.js';
import { MIGRATE_LOCK_KEY, SERVER_LOCK_KEY } from './pg-locks.js';
import { PURGE_TABLE_NAMES } from './purge-tables.js';
import {
  MARKER_FILE,
  readMarker,
  StorageGuardError,
  StorageUnavailableError,
  writeMarker,
} from './storage-guards.js';

/** A SQLSTATE comes from the server as a `pg.DatabaseError`; a socket or TLS code, or no code, is a plain Error, as `pg` raises it. */
const failure = (code: string | undefined, message = 'driver text with SECRET-VALUE'): Error => {
  const e =
    code && /^[0-9A-Z]{5}$/.test(code)
      ? new pg.DatabaseError(message, 0, 'error')
      : new Error(message);
  return code ? Object.assign(e, { code }) : e;
};

/** A logger that keeps its lines as objects. */
const capture = () => {
  const lines: Record<string, unknown>[] = [];
  const log = createLogger('info', {
    write: (m: string) => void lines.push(JSON.parse(m) as Record<string, unknown>),
  });
  return { log, lines };
};

const login = (over: Partial<DatabaseConfig> = {}): DatabaseConfig => ({
  host: 'db.example',
  port: 5432,
  database: 'seshatlas',
  user: 'app',
  password: 'p4ss-never-logged',
  ssl: 'off',
  caFile: null,
  poolMax: 4,
  migrate: null,
  ...over,
});

describe('which failures wait for PostgreSQL', () => {
  it.each([
    'ECONNREFUSED',
    'ECONNRESET',
    'ETIMEDOUT',
    'ENOTFOUND',
    'EAI_AGAIN',
    '57P01',
    '57P03',
    '57P04',
    '57P05',
    '53000',
    '53100',
    '53200',
    '53300',
    '53400',
    '08006',
  ])('waits on %s', (code) => expect(isTransient(failure(code))).toBe(true));

  it.each(['28P01', '28000', '3D000', '42501', 'DEPTH_ZERO_SELF_SIGNED_CERT'])(
    'does not wait on %s',
    (code) => expect(isTransient(failure(code))).toBe(false),
  );

  it.each([
    'Connection terminated unexpectedly',
    'Connection terminated',
    'timeout expired',
    'Query read timeout',
    'Client has encountered a connection error and is not queryable',
  ])('waits on the driver text %j, which has no code', (text) =>
    expect(isTransient(failure(undefined, text))).toBe(true),
  );

  it('does not wait on a bug whose text holds a word the driver uses', () => {
    expect(isTransient(new TypeError('x is not a function'))).toBe(false);
    expect(
      isTransient(new TypeError("Cannot read properties of undefined (reading 'ended')")),
    ).toBe(false);
    expect(isTransient(new Error('the job timeout was set to a string'))).toBe(false);
    expect(isTransient(new Error('migration terminated by the check'))).toBe(false);
  });
});

describe('the connection settings', () => {
  it('keep the lock connection alive on both ends and bound what a question may wait', () => {
    expect(lockClientConfig(login())).toMatchObject({
      keepAlive: true,
      keepAliveInitialDelayMillis: 30_000,
      query_timeout: 10_000,
      application_name: 'seshatlas-lock',
      user: 'app',
    });
  });

  it('give the runtime login, or the migration login when the deployment has one', () => {
    const d = login({ migrate: { user: 'owner', password: 'owner-pass' } });
    expect(clientConfig(d)).toMatchObject({ user: 'app', password: 'p4ss-never-logged' });
    expect(clientConfig(d, 'migrate', 'seshatlas-migrate')).toMatchObject({
      host: 'db.example',
      port: 5432,
      database: 'seshatlas',
      user: 'owner',
      password: 'owner-pass',
      application_name: 'seshatlas-migrate',
    });
    expect(clientConfig(login(), 'migrate')).toMatchObject({ user: 'app' }); // no separate role: the login migrates
  });

  it('check the certificate under verify-full and plain TCP only when asked', () => {
    expect(clientConfig(login()).ssl).toBe(false);
    expect(clientConfig(login({ ssl: 'verify-full' })).ssl).toEqual({ rejectUnauthorized: true });
    expect(clientConfig(login()).connectionTimeoutMillis).toBeGreaterThan(0);
  });
});

describe('waiting for PostgreSQL at boot', () => {
  const where = 'PostgreSQL at db.example:5432';

  it('retries an outage and logs each attempt with its code and nothing else', async () => {
    const { log, lines } = capture();
    const attempt = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(failure('ECONNREFUSED'))
      .mockRejectedValueOnce(failure('57P03'))
      .mockResolvedValueOnce(undefined);
    await waitForPg(attempt, where, log, { windowMs: 1000, stepMs: 5 });
    expect(attempt).toHaveBeenCalledTimes(3);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ attempt: 1, code: 'ECONNREFUSED', retryInMs: 5 });
    expect(lines[1]).toMatchObject({ attempt: 2, code: '57P03' });
    expect(JSON.stringify(lines)).not.toContain('SECRET-VALUE');
  });

  it('gives up when the window has passed, with a plain message', async () => {
    const { log } = capture();
    const attempt = vi.fn().mockRejectedValue(failure('ECONNREFUSED'));
    const refused = await waitForPg(attempt, where, log, { windowMs: 60, stepMs: 20 }).catch(
      (e) => e,
    );
    expect(refused).toBeInstanceOf(StorageUnavailableError);
    expect(refused.message).toMatch(/PostgreSQL at db\.example:5432 did not answer within/);
    expect(refused.message).toContain('ECONNREFUSED');
    expect(attempt.mock.calls.length).toBeGreaterThan(1);
  });

  it('fails at once on a refusal that waiting cannot mend, and never repeats the driver text', async () => {
    const { log, lines } = capture();
    const attempt = vi.fn().mockRejectedValue(failure('28P01'));
    const refused = await waitForPg(attempt, where, log, { windowMs: 5000, stepMs: 5 }).catch(
      (e) => e,
    );
    expect(attempt).toHaveBeenCalledTimes(1);
    expect(lines).toHaveLength(0);
    expect(refused).toBeInstanceOf(StorageUnavailableError);
    expect(refused.message).toContain('28P01');
    expect(refused.message).toContain('check the user and the password');
    expect(refused.message).not.toContain('SECRET-VALUE');
  });

  it('hands back what the attempt returned, and lets an error of our own through as it is', async () => {
    const { log, lines } = capture();
    const attempt = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(failure('53300'))
      .mockResolvedValueOnce('opened');
    expect(await waitForPg(attempt, where, log, { windowMs: 1000, stepMs: 5 })).toBe('opened');
    expect(lines[0]).toMatchObject({ attempt: 1, code: '53300' });
    // its message holds a word the driver's own timeouts use: still not an outage
    const ours = new StorageGuardError('the connection ended up in the wrong place and timeout');
    const again = vi.fn().mockRejectedValue(ours);
    await expect(waitForPg(again, where, log, { windowMs: 1000, stepMs: 5 })).rejects.toBe(ours);
    expect(again).toHaveBeenCalledTimes(1);
  });

  it('waits on a DbError that is an outage or contention, and fails at once on one that is a bug', async () => {
    const { log, lines } = capture();
    const dbError = (kind: 'unavailable' | 'busy' | 'misuse') =>
      new DbError({ kind, code: 'ECONNREFUSED', backend: 'pg', message: 'the database failed' });
    const attempt = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(dbError('unavailable'))
      .mockRejectedValueOnce(dbError('busy'))
      .mockResolvedValueOnce('opened');
    expect(await waitForPg(attempt, where, log, { windowMs: 1000, stepMs: 5 })).toBe('opened');
    expect(lines).toHaveLength(2);
    const bug = dbError('misuse');
    const again = vi.fn().mockRejectedValue(bug);
    await expect(waitForPg(again, where, log, { windowMs: 1000, stepMs: 5 })).rejects.toBe(bug);
    expect(again).toHaveBeenCalledTimes(1);
  });

  it('waits on a COMMIT whose outcome is unknown, as the attempts it is given can be run again, and gives up with its code', async () => {
    const { log, lines } = capture();
    const unknown = () =>
      new DbError({
        kind: 'outcome_unknown',
        code: '57P01',
        backend: 'pg',
        message:
          'The connection to PostgreSQL was lost during COMMIT: it may or may not have landed.',
      });
    const attempt = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(unknown())
      .mockResolvedValueOnce('opened');
    expect(await waitForPg(attempt, where, log, { windowMs: 1000, stepMs: 5 })).toBe('opened');
    expect(attempt).toHaveBeenCalledTimes(2);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ attempt: 1, code: '57P01', retryInMs: 5 });
    expect(JSON.stringify(lines)).not.toContain('COMMIT'); // the code is logged, the facade's words are not
    const stuck = vi.fn().mockRejectedValue(unknown());
    const refused = await waitForPg(stuck, where, log, { windowMs: 60, stepMs: 20 }).catch(
      (e) => e,
    );
    expect(refused).toBeInstanceOf(StorageUnavailableError);
    expect(refused.message).toMatch(/did not answer within/);
    expect(refused.message).toContain('57P01');
    expect(refused.message).not.toContain('COMMIT');
    expect(stuck.mock.calls.length).toBeGreaterThan(1);
  });

  it('waits on a migration that failed with no code (a connection that went away, a COMMIT whose reply was lost), not on one the server refused', async () => {
    const { log, lines } = capture();
    const hint = 'the database stays at the last migration that completed';
    const attempt = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new MigrationError('0001_x', undefined, hint))
      .mockResolvedValueOnce('opened');
    expect(await waitForPg(attempt, where, log, { windowMs: 1000, stepMs: 5 })).toBe('opened');
    expect(lines).toHaveLength(1);
    for (const code of ['42501', '42P07']) {
      const again = vi.fn().mockRejectedValue(new MigrationError('0001_x', code, hint));
      const refused = await waitForPg(again, where, log, { windowMs: 1000, stepMs: 5 }).catch(
        (e) => e,
      );
      expect(again).toHaveBeenCalledTimes(1);
      expect(refused).toBeInstanceOf(StorageUnavailableError);
      expect(refused.message).toContain(code);
    }
  });

  it('waits on the pool step too: openPgDb answers an unreachable server with an unavailable DbError', async () => {
    const { log, lines } = capture();
    const refused = await waitForPg(
      () => openPgDb({ host: '127.0.0.1', port: 1, user: 'x', database: 'x' }),
      where,
      log,
      { windowMs: 300, stepMs: 20 },
    ).catch((e) => e);
    expect(refused).toBeInstanceOf(StorageUnavailableError);
    expect(refused.message).toMatch(/did not answer within/);
    expect(lines.length).toBeGreaterThan(1); // it tried again; it did not end the start at the first refusal
  });

  it('does not call a file error or a bug a connection failure, and does not wait on it', async () => {
    const { log, lines } = capture();
    for (const [code, syscall] of [
      ['EACCES', 'open'],
      ['ENOSPC', 'write'],
      ['ERR_MODULE_NOT_FOUND', undefined],
    ] as const) {
      const bug = Object.assign(new Error('a message with SECRET-VALUE in it'), { code, syscall });
      const attempt = vi.fn().mockRejectedValue(bug);
      await expect(waitForPg(attempt, where, log, { windowMs: 1000, stepMs: 5 })).rejects.toBe(bug);
      expect(attempt).toHaveBeenCalledTimes(1);
    }
    expect(lines).toHaveLength(0);
  });

  it('names the TLS settings for a server that refuses the handshake without a code', async () => {
    const { log } = capture();
    const refused = await waitForPg(
      () => Promise.reject(new Error('The server does not support SSL connections')),
      where,
      log,
    ).catch((e) => e);
    expect(refused).toBeInstanceOf(StorageGuardError); // a TLS refusal is a refused start (exit 78), ADR-0153
    expect(refused.message).toContain('SESHATLAS_DATABASE_SSL');
  });

  it('names the TLS settings for a certificate failure', async () => {
    const { log } = capture();
    const refused = await waitForPg(
      () => Promise.reject(failure('DEPTH_ZERO_SELF_SIGNED_CERT')),
      where,
      log,
    ).catch((e) => e);
    expect(refused.message).toContain('SESHATLAS_DATABASE_CA_FILE');
  });
});

type Plan = {
  connect?: Error;
  held?: boolean;
  /** The connect waits for this before it answers. */
  gate?: Promise<void>;
  /** What the heartbeat's question meets: an error, or no answer at all. */
  beat?: 'fail' | 'hang';
};

/** A connection that only records what it was asked; `plan` says whether it connects and whether the lock is free. */
class FakeClient extends EventEmitter implements LockClient {
  ended = false;
  queries: string[] = [];
  constructor(private readonly plan: Plan) {
    super();
  }
  async connect() {
    await this.plan.gate;
    if (this.plan.connect) throw this.plan.connect;
  }
  async query(text: string) {
    this.queries.push(text);
    if (text === 'SELECT 1' && this.plan.beat === 'hang') return new Promise<never>(() => {});
    if (text === 'SELECT 1' && this.plan.beat === 'fail')
      throw failure(undefined, 'Query read timeout');
    return { rows: [{ ok: this.plan.held ?? true }] };
  }
  async end() {
    this.ended = true;
    this.emit('end'); // what `pg` does
  }
}

function lockWith(plans: Plan[], more: { heartbeatMs?: number; heartbeatTimeoutMs?: number } = {}) {
  const made: FakeClient[] = [];
  const lost = vi.fn<(why: string) => void>();
  const { log, lines } = capture();
  const lock = new ServerLock({
    make: () => {
      const c = new FakeClient(plans[made.length] ?? { held: true });
      made.push(c);
      return c;
    },
    log,
    onLost: lost,
    retryMs: 5,
    ...more,
  });
  return { lock, made, lost, lines };
}
const drop = (c: FakeClient) => c.emit('error', failure('57P01'));
const settle = () => new Promise((r) => setTimeout(r, 60));

describe('the warning about MAINTAIN', () => {
  it('never fails the start: a check that cannot be made is one warning with the code and no value', async () => {
    const { log, lines } = capture();
    const db = { rawRows: () => Promise.reject(failure('22023')) } as unknown as Db;
    await expect(warnWithoutMaintain(db, log)).resolves.toBeUndefined();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ level: 40, code: '22023' });
    expect(JSON.stringify(lines)).not.toContain('SECRET-VALUE');
  });

  it('says nothing when the login may rewrite every table', async () => {
    const { log, lines } = capture();
    const db = { rawRows: () => Promise.resolve([]) } as unknown as Db;
    await warnWithoutMaintain(db, log);
    expect(lines).toEqual([]);
  });
});

describe('the one-server lock', () => {
  it('is held when granted; when another process holds it the connection is closed and acquire says no', async () => {
    const a = lockWith([{ held: true }]);
    expect(await a.lock.acquire()).toBe(true);
    expect(a.made[0]?.ended).toBe(false);
    const b = lockWith([{ held: false }]);
    expect(await b.lock.acquire()).toBe(false);
    expect(b.made[0]?.ended).toBe(true);
  });

  it('is taken again when its connection drops, without anyone being told', async () => {
    const { lock, made, lost, lines } = lockWith([{}, {}]);
    await lock.acquire();
    drop(made[0] as FakeClient);
    await vi.waitFor(() => expect(lines.map((l) => l.msg)).toHaveLength(2));
    expect(made).toHaveLength(2);
    expect(lost).not.toHaveBeenCalled();
    expect(lines[1]?.msg).toMatch(/held again/);
    await lock.release();
  });

  it('keeps trying while PostgreSQL is down', async () => {
    const down = { connect: failure('ECONNREFUSED') };
    const { lock, made, lost } = lockWith([{}, down, down, down, {}]);
    await lock.acquire();
    drop(made[0] as FakeClient);
    await vi.waitFor(() => expect(made).toHaveLength(5));
    await settle();
    expect(lost).not.toHaveBeenCalled();
    await lock.release();
  });

  it('is given up for good when another server holds it by then, and says so once', async () => {
    const { lock, made, lost } = lockWith([{}, { held: false }]);
    await lock.acquire();
    drop(made[0] as FakeClient);
    await vi.waitFor(() => expect(lost).toHaveBeenCalledTimes(1));
    await settle();
    expect(lost.mock.calls[0]?.[0]).toMatch(/another server holds the lock/);
    expect(made).toHaveLength(2); // no third attempt
    expect(made[1]?.ended).toBe(true);
  });

  it('is given up when the retry fails for a reason waiting cannot mend', async () => {
    const { lock, made, lost } = lockWith([{}, { connect: failure('28P01') }]);
    await lock.acquire();
    drop(made[0] as FakeClient);
    await vi.waitFor(() => expect(lost).toHaveBeenCalledTimes(1));
    expect(lost.mock.calls[0]?.[0]).toContain('28P01');
    expect(lost.mock.calls[0]?.[0]).not.toContain('SECRET-VALUE');
  });

  it('starts one retry for one lost connection, however many events it raises', async () => {
    const { lock, made } = lockWith([{}, {}]);
    await lock.acquire();
    drop(made[0] as FakeClient);
    made[0]?.emit('end');
    made[0]?.emit('error', failure('ECONNRESET'));
    await settle();
    expect(made).toHaveLength(2);
    await lock.release();
  });

  it('is released by release(): unlocked, closed, and a later event starts nothing', async () => {
    const { lock, made, lost } = lockWith([{}]);
    await lock.acquire();
    await lock.release();
    await lock.release(); // idempotent
    expect(made[0]?.queries.at(-1)).toMatch(/pg_advisory_unlock/);
    expect(made[0]?.ended).toBe(true);
    made[0]?.emit('end');
    await settle();
    expect(made).toHaveLength(1);
    expect(lost).not.toHaveBeenCalled();
  });

  it('sets what keeps the session up before it asks for the lock', async () => {
    const { lock, made } = lockWith([{}]);
    await lock.acquire();
    expect(made[0]?.queries).toEqual([
      'SET idle_session_timeout = 0',
      'SET tcp_keepalives_idle = 30',
      'SET tcp_keepalives_interval = 10',
      'SET tcp_keepalives_count = 3',
      expect.stringContaining('pg_try_advisory_lock'),
    ]);
    await lock.release();
  });

  it('asks the held connection a question, and takes the lock again when the question fails', async () => {
    const { lock, made, lost, lines } = lockWith([{ beat: 'fail' }, {}], { heartbeatMs: 5 });
    await lock.acquire();
    await vi.waitFor(() => expect(made).toHaveLength(2));
    await vi.waitFor(() =>
      expect(lines.map((l) => l.msg)).toContain('the one-server lock is held again'),
    );
    expect(lines.map((l) => l.msg)).toContain(
      'the one-server lock connection does not answer; ending it',
    );
    expect(made[0]?.ended).toBe(true);
    expect(lost).not.toHaveBeenCalled();
    await lock.release();
  });

  it('does the same when the question is never answered', async () => {
    const { lock, made, lost } = lockWith([{ beat: 'hang' }, {}], {
      heartbeatMs: 5,
      heartbeatTimeoutMs: 20,
    });
    await lock.acquire();
    await vi.waitFor(() => expect(made).toHaveLength(2));
    expect(made[0]?.ended).toBe(true);
    expect(lost).not.toHaveBeenCalled();
    await lock.release();
  });

  it('stops asking at release(), and never starts for a connection that was refused the lock', async () => {
    const { lock, made } = lockWith([{ held: true }], { heartbeatMs: 5 });
    await lock.acquire();
    await vi.waitFor(() => expect(made[0]?.queries).toContain('SELECT 1'));
    await lock.release();
    const asked = made[0]?.queries.length;
    await settle();
    expect(made[0]?.queries).toHaveLength(asked as number);
    const refused = lockWith([{ held: false }], { heartbeatMs: 5 });
    await refused.lock.acquire();
    await settle();
    expect(refused.made[0]?.queries).not.toContain('SELECT 1');
  });

  it('gives the lock back when release() lands while the retake is connecting', async () => {
    let open: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    const { lock, made, lost } = lockWith([{}, { gate }]);
    await lock.acquire();
    drop(made[0] as FakeClient);
    await vi.waitFor(() => expect(made).toHaveLength(2)); // the retake is connecting, the client is not the lock's yet
    await lock.release();
    open(); // the connection comes up, and the lock is granted to a server that has closed
    await vi.waitFor(() => expect(made[1]?.ended).toBe(true));
    expect(made[1]?.queries.some((q) => /pg_advisory_unlock/.test(q))).toBe(true);
    expect(lost).not.toHaveBeenCalled();
  });

  it('tells the process to stop, once, when the retake itself breaks', async () => {
    const made: FakeClient[] = [];
    const lost = vi.fn<(why: string) => void>();
    const { log } = capture();
    const lock = new ServerLock({
      make: () => {
        const c = new FakeClient({});
        made.push(c);
        return c;
      },
      log,
      onLost: lost,
      retryMs: 'soon' as unknown as number, // a timer that refuses its delay: something no test of ours can otherwise break
    });
    await lock.acquire();
    drop(made[0] as FakeClient);
    await vi.waitFor(() => expect(lost).toHaveBeenCalledTimes(1));
    expect(lost.mock.calls[0]?.[0]).toMatch(/could not be handled/);
    await settle();
    expect(lost).toHaveBeenCalledTimes(1);
  });

  it('stops a retry that release() meets half way', async () => {
    const { lock, made, lost } = lockWith([{}, {}]);
    await lock.acquire();
    drop(made[0] as FakeClient);
    await lock.release(); // while the retry sleeps
    await settle();
    expect(made).toHaveLength(1);
    expect(lost).not.toHaveBeenCalled();
  });
});

const url = process.env.SESHATLAS_TEST_DATABASE_URL;

describe.skipIf(!url)('against PostgreSQL 19', () => {
  const base = (() => {
    const u = new URL(url ?? 'postgres://x@localhost/postgres');
    return login({
      host: u.hostname,
      port: Number(u.port || 5432),
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: 'postgres',
    });
  })();
  const urlOf = (name: string) => {
    const u = new URL(url as string);
    u.pathname = `/${name}`;
    return u.toString();
  };

  // `<prefix><pid>_<time36>_...`: the name a killed run leaves behind is one the sweep of test/pg-scratch.ts collects
  const named = (tag: string) =>
    `${prefixFromEnv()}${process.pid}_${Date.now().toString(36)}_${tag}`;
  let admin: pg.Client;
  let seq = 0;
  const databases: string[] = [];
  const roles: string[] = [];
  let template = '';

  /** One statement on a session of its own, as the superuser, against `name`. */
  async function ask(name: string, text: string, values?: unknown[]) {
    const client = new pg.Client({ connectionString: urlOf(name) });
    await client.connect();
    try {
      return (await client.query(text, values)).rows as Record<string, unknown>[];
    } finally {
      await client.end();
    }
  }
  async function database(from = 'template0'): Promise<DatabaseConfig> {
    const name = named(`boot${seq++}`);
    await admin.query(`CREATE DATABASE "${name}" TEMPLATE ${from}`);
    databases.push(name);
    return { ...base, database: name };
  }
  const migrated = () => database(template);
  /**
   * The backends that hold the one-server lock in `d`, read from pg_locks: looking never takes it (a try-lock could steal it
   * between two attempts of a start that is still going).
   */
  const holders = async (d: DatabaseConfig): Promise<number[]> =>
    (
      await ask(
        d.database,
        `SELECT pid FROM pg_locks WHERE locktype = 'advisory' AND objsubid = 1 AND granted
           AND database = (SELECT oid FROM pg_database WHERE datname = $1) AND classid = $2 AND objid = $3`,
        [d.database, Number(SERVER_LOCK_KEY >> 32n), Number(SERVER_LOCK_KEY & 0xffffffffn)],
      )
    ).map((r) => Number(r.pid));
  /**
   * Ends the lock's own session `pid` in `d`'s database. The statement names the pid, the database and the application of the
   * lock (`seshatlas-lock`), so no session of anything else on this cluster can be ended by it.
   */
  async function endLock(d: DatabaseConfig, pid: number): Promise<void> {
    const rows = await ask(
      d.database,
      `SELECT pg_terminate_backend(pid) AS ended FROM pg_stat_activity
         WHERE pid = $1 AND datname = $2 AND application_name = 'seshatlas-lock'`,
      [pid, d.database],
    );
    expect(rows).toEqual([{ ended: true }]);
  }
  /** A login that may read and write every table but create none; `journal` says whether it may read the journal. */
  async function role(d: DatabaseConfig, journal: boolean): Promise<DatabaseConfig> {
    const name = named(`role${seq++}${journal ? 'j' : 'n'}`);
    const password = 'test-only-role-password';
    roles.push(name);
    await admin.query(`CREATE ROLE "${name}" LOGIN PASSWORD '${password}'`);
    const grants = [
      `GRANT CONNECT ON DATABASE "${d.database}" TO "${name}"`,
      `GRANT USAGE ON SCHEMA public TO "${name}"`,
      `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "${name}"`,
      `GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO "${name}"`,
      ...(journal
        ? [
            `GRANT USAGE ON SCHEMA drizzle TO "${name}"`,
            `GRANT SELECT ON ALL TABLES IN SCHEMA drizzle TO "${name}"`,
          ]
        : []),
    ];
    for (const g of grants) await ask(d.database, g);
    return { ...d, user: name, password };
  }

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: url });
    await admin.connect();
    template = named('btpl');
    await admin.query(`CREATE DATABASE "${template}" TEMPLATE template0`);
    databases.push(template);
    await migratePg({ connectionString: urlOf(template) });
  }, 120_000);
  afterAll(async () => {
    for (const name of databases)
      await admin?.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    for (const name of roles) await admin?.query(`DROP ROLE IF EXISTS "${name}"`);
    await admin?.end();
  });

  let dir: string;
  const paths = () => ({ data: dir, db: join(dir, 'db.sqlite') });
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'seshatlas-bootpg-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('migrates an empty database, opens it, writes the marker, and frees the lock at close', async () => {
    const d = await database();
    const { log, lines } = capture();
    const db = await openPostgres(d, paths(), log, { server: true });
    await db.ping();
    expect(readMarker(dir)).toBe('postgres');
    expect((await ask(d.database, `SELECT to_regclass('public.users') AS t`))[0]?.t).toBe('users');
    expect(await holders(d)).toHaveLength(1);
    await db.close();
    expect(await holders(d)).toEqual([]);
    expect(JSON.stringify(lines)).not.toContain(d.password as string);
  });

  it('starts again on a migrated database without migrating, and the server writes the marker when it is missing', async () => {
    const d = await migrated();
    const { log, lines } = capture();
    const db = await openPostgres(d, paths(), log, { server: true });
    await db.close();
    expect(lines.some((l) => l.applied !== undefined)).toBe(false);
    expect(readMarker(dir)).toBe('postgres');
  });

  it('writes no marker when it is not the server: seshatctl with a stray URL must not turn a SQLite folder away', async () => {
    const d = await migrated();
    const { log } = capture();
    const db = await openPostgres(d, paths(), log);
    await db.ping();
    await db.close();
    expect(readdirSync(dir)).toEqual([]);
    expect(readMarker(dir)).toBeUndefined();
  });

  it('names the data folder when the marker cannot be written, and gives the pool and the lock back', async () => {
    const d = await migrated();
    const { log } = capture();
    const nowhere = join(dir, 'missing'); // a folder that is not there: the write fails with ENOENT
    const refused = await openPostgres(d, { data: nowhere, db: join(nowhere, 'db.sqlite') }, log, {
      server: true,
    }).catch((e) => e);
    expect(refused).toBeInstanceOf(StorageUnavailableError);
    expect(refused.message).toContain(nowhere);
    expect(refused.message).toContain(MARKER_FILE);
    expect(refused.message).toContain('ENOENT');
    expect(refused.message).not.toContain('PostgreSQL at'); // it is not the connection's failure
    expect(await holders(d)).toEqual([]);
  });

  it('keeps the lock on a database that ends idle sessions after 2 s (idle_session_timeout)', async () => {
    const d = await migrated();
    await admin.query(`ALTER DATABASE "${d.database}" SET idle_session_timeout = '2s'`);
    const lostFor = vi.fn();
    const { log, lines } = capture();
    const db = await openPostgres(d, paths(), log, { server: true, onLockLost: lostFor });
    const [before] = await holders(d);
    await new Promise((r) => setTimeout(r, 5000)); // the database would have ended a session that said nothing after 2 s
    expect(await holders(d)).toEqual([before]); // the same session, never taken again
    expect(lostFor).not.toHaveBeenCalled();
    expect(lines.some((l) => /lost/.test(String(l.msg)))).toBe(false);
    await db.close();
    expect(await holders(d)).toEqual([]);
  }, 30_000);

  it('takes the lock again when the server ends its connection, and a second server is still refused', async () => {
    const d = await migrated();
    const { log } = capture();
    const lostFor = vi.fn();
    const db = await openPostgres(d, paths(), log, { server: true, onLockLost: lostFor });
    const [before] = await holders(d);
    await endLock(d, before as number);
    await vi.waitFor(
      async () => {
        const [now] = await holders(d);
        expect(now).toBeDefined();
        expect(now).not.toBe(before);
      },
      { timeout: 10_000, interval: 100 },
    );
    expect(lostFor).not.toHaveBeenCalled();
    await expect(openPostgres(d, paths(), log, { server: true })).rejects.toThrow(
      StorageGuardError,
    );
    await db.ping(); // the pool never noticed
    await db.close();
    expect(await holders(d)).toEqual([]);
  }, 30_000);

  it('tells the process to stop when another server took the lock in the gap', async () => {
    const d = await migrated();
    const { log } = capture();
    const lostFor = vi.fn();
    const db = await openPostgres(d, paths(), log, { server: true, onLockLost: lostFor });
    const [before] = await holders(d);
    const thief = new pg.Client({ connectionString: urlOf(d.database) });
    await thief.connect();
    try {
      await endLock(d, before as number);
      // the server waits a second before it asks again: the thief asks at once and keeps asking
      await vi.waitFor(
        async () => {
          const got = await thief.query('SELECT pg_try_advisory_lock($1) AS ok', [SERVER_LOCK_KEY]);
          expect(got.rows[0]?.ok).toBe(true);
        },
        { timeout: 5000, interval: 10 },
      );
      await vi.waitFor(() => expect(lostFor).toHaveBeenCalledTimes(1), { timeout: 10_000 });
      expect(lostFor.mock.calls[0]?.[0]).toMatch(/another server/);
    } finally {
      await db.close();
      await thief.end();
    }
  }, 30_000);

  it('refuses seshatctl a migration while a server holds the lock, looks without taking it, and migrates when none runs', async () => {
    const d = await database();
    const { log } = capture();
    const server = await openPostgres(d, paths(), log, { server: true }); // migrates, then holds the lock
    // what a server of an older build leaves: the journal lacks the newest migration of the code that seshatctl brings
    await ask(
      d.database,
      `DELETE FROM drizzle.__drizzle_migrations
         WHERE created_at = (SELECT max(created_at) FROM drizzle.__drizzle_migrations)`,
    );
    const rows = async () =>
      (await ask(d.database, 'SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations'))[0]?.n;
    const before = await rows();
    const [holder] = await holders(d);
    const refused = await openPostgres(d, paths(), log).catch((e) => e);
    expect(refused).toBeInstanceOf(StorageGuardError);
    expect(refused.message).toMatch(/stop the server first/);
    expect(await rows()).toBe(before); // nothing was migrated
    expect(await holders(d)).toEqual([holder]); // the server's lock, never touched: looking took nothing
    await server.close();

    rmSync(join(dir, MARKER_FILE)); // the server marked this folder; the control below is a new diary, as guard (f) lets it be
    const empty = await database(); // no server on it: seshatctl may migrate
    const cli = await openPostgres(empty, paths(), log);
    await cli.close();
    expect((await ask(empty.database, `SELECT to_regclass('public.users') AS t`))[0]?.t).toBe(
      'users',
    );
  });

  it('refuses a runtime login that may read none of the tables, with the way out, and gives the lock back', async () => {
    const d = await migrated();
    const name = named(`role${seq++}x`);
    const password = 'test-only-role-password';
    roles.push(name);
    await admin.query(`CREATE ROLE "${name}" LOGIN PASSWORD '${password}'`);
    await ask(d.database, `GRANT CONNECT ON DATABASE "${d.database}" TO "${name}"`);
    // the superuser migrates; the new role is the runtime login: it connects, holds the lock, and may read nothing
    const bare: DatabaseConfig = {
      ...d,
      user: name,
      password,
      migrate: { user: base.user, password: base.password },
    };
    const { log } = capture();
    const refused = await openPostgres(bare, paths(), log, { server: true }).catch((e) => e);
    expect(refused).toBeInstanceOf(StorageGuardError);
    expect(refused.message).toContain('42501');
    expect(refused.message).toMatch(/grant it SELECT, INSERT, UPDATE and DELETE/);
    expect(refused.message).not.toContain(password);
    expect(readMarker(dir)).toBeUndefined(); // refused before the marker
    expect(await holders(d)).toEqual([]); // and the lock went back
    // the same database with a role that was granted the tables starts
    const granted = await role(d, true);
    const db = await openPostgres(granted, paths(), log, { server: true });
    await db.ping();
    await db.close();
  });

  it('guard (e): starts on a database a newer build migrated, and runs nothing', async () => {
    const d = await migrated();
    // a journal row later than every migration this build has: what a newer build leaves behind
    await ask(
      d.database,
      `INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
         SELECT 'newer-build', max(created_at) + 86400000 FROM drizzle.__drizzle_migrations`,
    );
    const rows = async () =>
      (await ask(d.database, 'SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations'))[0]?.n;
    const before = await rows();
    const { log, lines } = capture();
    const db = await openPostgres(d, paths(), log, { server: true });
    await db.ping();
    await db.close();
    expect(lines.some((l) => l.applied !== undefined)).toBe(false);
    expect(await rows()).toBe(before);
  });

  it('guard (d): waits when PostgreSQL has no connection to give in the middle of the start, then starts', async () => {
    const d = await migrated();
    const limited = await role(d, true);
    await admin.query(`ALTER ROLE "${limited.user}" CONNECTION LIMIT 2`);
    // one slot is taken: the probe fits, the lock fits, and the question about the journal is refused with 53300
    const holder = new pg.Client(clientConfig(limited));
    holder.on('error', () => {});
    await holder.connect();
    const { log, lines } = capture();
    const opened = openPostgres(limited, paths(), log, { server: true, waitMs: 20_000 });
    opened.catch(() => {}); // a failure is reported where it is awaited
    await vi.waitFor(() => expect(lines.some((l) => l.code === '53300')).toBe(true), {
      timeout: 10_000,
      interval: 50,
    });
    expect(await holders(d)).toEqual([]); // the lock of the failed start was given back
    await holder.end();
    const db = await opened;
    await db.ping();
    expect(await holders(d)).toHaveLength(1);
    await db.close();
    expect(await holders(d)).toEqual([]);
  }, 40_000);

  it('refuses a second server on the same database, lets seshatctl in, and frees the lock at close', async () => {
    const d = await migrated();
    const { log } = capture();
    const first = await openPostgres(d, paths(), log, { server: true });
    const second = await openPostgres(d, paths(), log, { server: true }).catch((e) => e);
    expect(second).toBeInstanceOf(StorageGuardError);
    expect(second.message).toMatch(/already running on this PostgreSQL database/);
    const cli = await openPostgres(d, paths(), log); // no lock: seshatctl may run beside the server
    await cli.close();
    await first.close();
    const third = await openPostgres(d, paths(), log, { server: true });
    await third.close();
  });

  it("guard (f): a folder marked as PostgreSQL's does not start on a database without tables, and writes nothing there", async () => {
    const d = await database(); // no tables: dropped and made again, or another database
    writeMarker(dir);
    const { log } = capture();
    const refused = await openPostgres(d, paths(), log, { server: true }).catch((e) => e);
    expect(refused).toBeInstanceOf(StorageGuardError);
    expect(refused.message).toContain(`delete ${join(dir, MARKER_FILE)}`);
    const seshatctl = await openPostgres(d, paths(), log).catch((e) => e);
    expect(seshatctl).toBeInstanceOf(StorageGuardError); // seshatctl is refused as well
    const rows = await ask(
      d.database,
      `SELECT to_regclass('drizzle.__drizzle_migrations') AS journal, to_regclass('public.users') AS users`,
    );
    expect(rows[0]).toEqual({ journal: null, users: null }); // before anything was written
    expect(readMarker(dir)).toBe('postgres'); // and the marker is as it was
    expect(await holders(d)).toEqual([]); // the lock of the refused start went back
    // the way out the message names: delete the file, and the empty database is a new diary
    rmSync(join(dir, MARKER_FILE));
    const fresh = await openPostgres(d, paths(), log, { server: true });
    await fresh.close();
    expect(readMarker(dir)).toBe('postgres');
  });

  it("guard (f): a migrated database that nobody has set up yet still starts in a folder marked as PostgreSQL's", async () => {
    const d = await migrated(); // the users table is there, with no row in it: the state until POST /api/setup
    writeMarker(dir);
    const { log } = capture();
    const db = await openPostgres(d, paths(), log, { server: true });
    await db.ping();
    await db.close();
  });

  it('guard (a): refuses an empty database next to a SQLite journal, and leaves the database as it was', async () => {
    const d = await database();
    writeFileSync(join(dir, 'db.sqlite'), 'a journal with a diary in it');
    const { log } = capture();
    const refused = await openPostgres(d, paths(), log, { server: true }).catch((e) => e);
    expect(refused).toBeInstanceOf(StorageGuardError);
    expect(refused.message).toContain('seshatctl db migrate');
    const rows = await ask(
      d.database,
      `SELECT to_regclass('drizzle.__drizzle_migrations') AS journal, to_regclass('public.users') AS users`,
    );
    expect(rows[0]).toEqual({ journal: null, users: null });
    expect(readMarker(dir)).toBeUndefined();
    expect(await holders(d)).toEqual([]); // the refusal gave the lock back
  });

  it('guard (a): a migrated database without an account counts as empty, one with an account does not', async () => {
    const d = await migrated();
    writeFileSync(join(dir, 'db.sqlite'), 'a journal with a diary in it');
    const { log } = capture();
    await expect(openPostgres(d, paths(), log)).rejects.toThrow(/seshatctl db migrate/);
    await ask(
      d.database,
      `INSERT INTO users (id, created_at, updated_at, username_key) VALUES ('u1', 'a', 'b', 'k1')`,
    );
    const db = await openPostgres(d, paths(), log);
    await db.close();
  });

  it('a role that cannot create tables starts on a migrated database: nothing is pending, so nothing is run', async () => {
    const d = await migrated();
    const app = await role(d, true);
    const { log } = capture();
    const db = await openPostgres(app, paths(), log, { server: true });
    await db.ping();
    await db.close();
  });

  it('a role that cannot read the journal gets the migration hint, from the run that needs a role that can', async () => {
    const d = await migrated();
    const app = await role(d, false);
    const { log } = capture();
    const refused = await openPostgres(app, paths(), log).catch((e) => e);
    expect(refused).toBeInstanceOf(StorageUnavailableError);
    expect(refused.message).toMatch(/migration (?:\S+ )?failed \(42501\)/);
    expect(refused.message).toContain('SESHATLAS_DATABASE_MIGRATE_URL');
    // with a migration login the runtime role needs no access to the journal
    const withOwner = await openPostgres(
      { ...app, migrate: { user: base.user, password: base.password } },
      paths(),
      log,
    );
    await withOwner.close();
  });

  it('waits for a migration that someone else runs, for a bounded time, then refuses', async () => {
    const d = await database();
    const holder = new pg.Client({ connectionString: urlOf(d.database) });
    await holder.connect();
    await holder.query('SELECT pg_advisory_lock($1)', [MIGRATE_LOCK_KEY]);
    const { log } = capture();
    const t0 = Date.now();
    const refused = await openPostgres(d, paths(), log, { waitMs: 1200 }).catch((e) => e);
    expect(refused).toBeInstanceOf(StorageUnavailableError);
    expect(refused.message).toMatch(/migrating/);
    expect(Date.now() - t0).toBeLessThan(8000);
    await holder.end();
    const db = await openPostgres(d, paths(), log);
    await db.close();
  });

  it('says plainly when the server does not answer, and when the login is wrong', async () => {
    const { log } = capture();
    const nobody = await openPostgres(login({ host: '127.0.0.1', port: 1 }), paths(), log, {
      waitMs: 500,
    }).catch((e) => e);
    expect(nobody).toBeInstanceOf(StorageUnavailableError);
    expect(nobody.message).toMatch(/did not answer/);
    const d = await migrated();
    const wrong = await openPostgres({ ...d, password: 'not-the-password' }, paths(), log).catch(
      (e) => e,
    );
    expect(wrong).toBeInstanceOf(StorageUnavailableError);
    expect(wrong.message).toContain('28P01');
    expect(wrong.message).not.toContain('not-the-password');
  });

  it('leaves the marker as the only file the server boot writes in the data folder', async () => {
    const d = await migrated();
    const { log } = capture();
    const db = await openPostgres(d, paths(), log, { server: true });
    await db.close();
    expect(readdirSync(dir)).toEqual([MARKER_FILE]);
    expect(readFileSync(join(dir, MARKER_FILE), 'utf8')).toBe('postgres\n');
  });

  // ADR-0154: how the database was made, whether pg_trgm reads Chinese, and what the runtime login may touch
  const NOTHING_WRITTEN = `SELECT to_regclass('drizzle.__drizzle_migrations') AS journal, to_regclass('public.users') AS users`;
  const trigrams = (d: DatabaseConfig) =>
    ask(d.database, `SELECT cardinality(show_trgm('灯塔项目')) AS n`);
  const warnedOfTrigrams = (lines: Record<string, unknown>[]) =>
    lines.filter((l) => /pg_trgm/.test(String(l.msg)));
  /** A database made as `encoding` and `clause` say, from template0; undefined where the server cannot make that locale. */
  async function madeAs(encoding: string, clause: string): Promise<DatabaseConfig | undefined> {
    const name = named(`loc${seq++}`);
    try {
      await admin.query(
        `CREATE DATABASE "${name}" TEMPLATE template0 ENCODING '${encoding}' ${clause}`,
      );
    } catch (e) {
      if ((e as { code?: string }).code === '42809') return undefined; // the image has no en_US.utf8
      throw e;
    }
    databases.push(name);
    return { ...base, database: name };
  }
  const INITDB_ARGS =
    /export const INITDB_ARGS = '([^']+)'/.exec(
      readFileSync(join(import.meta.dirname, '../../../../scripts/pg.mjs'), 'utf8'),
    )?.[1] ?? '';

  const wrongDatabases: [why: string, encoding: string, clause: string, problem: RegExp][] = [
    ['is not UTF8', 'SQL_ASCII', "LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C'", /not UTF8 encoded/],
    [
      'sorts text by the language',
      'UTF8',
      "LOCALE_PROVIDER libc LOCALE 'en_US.utf8'",
      /not sort text in byte order/,
    ],
  ];
  it.for(wrongDatabases)(
    'refuses a database that %s with exit 78 and how to make one, before it writes anything',
    async ([, encoding, clause, problem], { skip }) => {
      const d = await madeAs(encoding, clause);
      if (!d) return skip();
      const { log } = capture();
      const refused = await openPostgres(d, paths(), log, { server: true }).catch((e) => e);
      expect(refused).toBeInstanceOf(StorageGuardError);
      expect(refused.message).toMatch(problem);
      expect(refused.message).toContain(
        `CREATE DATABASE "${d.database}" TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8'`,
      );
      expect(INITDB_ARGS).toMatch(/--builtin-locale=C\.UTF-8/); // the script was found
      expect(refused.message).toContain(`initdb ${INITDB_ARGS}`);
      expect(refused.message).not.toContain(d.password);
      expect(await ask(d.database, NOTHING_WRITTEN)).toEqual([{ journal: null, users: null }]);
      expect(await holders(d)).toEqual([]);
      expect(readMarker(dir)).toBeUndefined();
      // seshatctl is refused the same way: the database is wrong for it too
      await expect(openPostgres(d, paths(), log)).rejects.toBeInstanceOf(StorageGuardError);
    },
  );

  it.each([
    ['the builtin C locale', "LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C'"],
    ['the libc C locale', "LOCALE_PROVIDER libc LOCALE 'C'"],
  ])(
    'starts on %s, which makes no trigrams of Chinese text, and warns once: the server only, never a refusal',
    async (_name, clause) => {
      const d = (await madeAs('UTF8', clause)) as DatabaseConfig;
      const { log, lines } = capture();
      const db = await openPostgres(d, paths(), log, { server: true });
      await db.ping();
      expect(await trigrams(d)).toEqual([{ n: 0 }]); // what the check asked
      const warned = warnedOfTrigrams(lines);
      expect(warned).toHaveLength(1);
      expect(warned[0]).toMatchObject({ level: 40 });
      expect(JSON.stringify(warned)).not.toContain('灯塔');
      await db.close();
      const quiet = capture();
      const cli = await openPostgres(d, paths(), quiet.log); // seshatctl does not repeat it with every command
      await cli.close();
      expect(warnedOfTrigrams(quiet.lines)).toEqual([]);
    },
  );

  it('does not warn on the builtin C.UTF-8 database, where pg_trgm reads Chinese', async () => {
    const d = await migrated();
    expect(await trigrams(d)).toEqual([{ n: 5 }]);
    const { log, lines } = capture();
    const db = await openPostgres(d, paths(), log, { server: true });
    await db.close();
    expect(warnedOfTrigrams(lines)).toEqual([]);
  });

  it('warns with the error code, and starts, when pg_trgm is not installed in the database', async () => {
    const d = await migrated();
    await ask(d.database, 'DROP EXTENSION pg_trgm CASCADE');
    const { log, lines } = capture();
    const db = await openPostgres(d, paths(), log, { server: true });
    await db.ping();
    await db.close();
    const warned = warnedOfTrigrams(lines);
    expect(warned).toHaveLength(1);
    expect(warned[0]).toMatchObject({ level: 40, code: '42883' });
  });

  it('refuses a runtime login that lacks one privilege on one table, naming the table and nothing else, and starts once it is granted', async () => {
    const d = await migrated();
    const app = await role(d, true);
    await ask(d.database, `REVOKE UPDATE ON readings_search FROM "${app.user}"`);
    const { log } = capture();
    const refused = await openPostgres(app, paths(), log, { server: true }).catch((e) => e);
    expect(refused).toBeInstanceOf(StorageGuardError);
    expect(refused.message).toContain('(42501): readings_search (UPDATE);');
    expect(refused.message).toMatch(/grant it SELECT, INSERT, UPDATE and DELETE/);
    expect(refused.message).not.toContain(app.password);
    expect(readMarker(dir)).toBeUndefined();
    expect(await holders(d)).toEqual([]);
    // a table that a later migration adds, which nobody granted: named with all four
    await ask(d.database, `GRANT UPDATE ON readings_search TO "${app.user}"`);
    await ask(d.database, 'CREATE TABLE added_later (id integer)');
    const later = await openPostgres(app, paths(), log, { server: true }).catch((e) => e);
    expect(later).toBeInstanceOf(StorageGuardError);
    expect(later.message).toContain('(42501): added_later (SELECT, INSERT, UPDATE, DELETE);');
    await ask(d.database, `GRANT ALL ON added_later TO "${app.user}"`);
    const db = await openPostgres(app, paths(), log, { server: true });
    await db.ping();
    await db.close();
  });

  it('lists the first tables and counts the rest when the login may touch none', async () => {
    const d = await migrated();
    const name = named(`role${seq++}z`);
    roles.push(name);
    await admin.query(`CREATE ROLE "${name}" LOGIN PASSWORD 'test-only-role-password'`);
    await ask(d.database, `GRANT CONNECT ON DATABASE "${d.database}" TO "${name}"`);
    const { log } = capture();
    const refused = await openPostgres(
      {
        ...d,
        user: name,
        password: 'test-only-role-password',
        migrate: { user: base.user, password: base.password },
      },
      paths(),
      log,
    ).catch((e) => e);
    expect(refused).toBeInstanceOf(StorageGuardError);
    expect(refused.message).toMatch(
      /\(42501\): \w+ \(SELECT, INSERT, UPDATE, DELETE\)(?:, \w+ \(SELECT, INSERT, UPDATE, DELETE\)){5} and \d+ more;/,
    );
  });

  // ADR-0154, ADR-0157: a purge rewrites its tables with REPACK, which needs MAINTAIN. A login without it is warned of, once.
  const purgeTables = async (d: DatabaseConfig) =>
    (
      await ask(
        d.database,
        `SELECT relname AS name FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND relname = ANY($1::text[]) ORDER BY relname`,
        [[...PURGE_TABLE_NAMES]],
      )
    ).map((r) => String(r.name));
  const warnedOfMaintain = (lines: Record<string, unknown>[]) =>
    lines.filter((l) => /MAINTAIN/.test(String(l.msg)));

  it('warns once, naming the tables and the guide, when the login may not rewrite what a purge touches, and starts', async () => {
    const d = await migrated();
    const app = await role(d, true);
    const every = await purgeTables(d);
    expect(every).toHaveLength(PURGE_TABLE_NAMES.size); // each name of the purge lists is a table of the schema
    const { log, lines } = capture();
    const db = await openPostgres(app, paths(), log, { server: true });
    await db.ping();
    const warned = warnedOfMaintain(lines);
    expect(warned).toHaveLength(1);
    expect(warned[0]).toMatchObject({ level: 40, tables: every });
    expect(String(warned[0]?.msg)).toContain('docs/POSTGRES.md');
    expect(JSON.stringify(lines)).not.toContain(app.password);
    await db.close();
    // seshatctl does not repeat it with every command
    const quiet = capture();
    await (await openPostgres(app, paths(), quiet.log)).close();
    expect(warnedOfMaintain(quiet.lines)).toEqual([]);
  });

  it('names only the tables that still lack MAINTAIN', async () => {
    const d = await migrated();
    const app = await role(d, true);
    await ask(d.database, `GRANT MAINTAIN ON ALL TABLES IN SCHEMA public TO "${app.user}"`);
    await ask(d.database, `REVOKE MAINTAIN ON readings, rectification_cases FROM "${app.user}"`);
    const { log, lines } = capture();
    await (await openPostgres(app, paths(), log, { server: true })).close();
    expect(warnedOfMaintain(lines)).toHaveLength(1);
    expect(warnedOfMaintain(lines)[0]).toMatchObject({
      tables: ['readings', 'rectification_cases'],
    });
  });

  it('stays quiet when the login was granted MAINTAIN, is a member of pg_maintain, owns the tables, or is the superuser', async () => {
    const d = await migrated();
    const granted = await role(d, true);
    await ask(d.database, `GRANT MAINTAIN ON ALL TABLES IN SCHEMA public TO "${granted.user}"`);
    const member = await role(d, true);
    await ask(d.database, `GRANT pg_maintain TO "${member.user}"`);
    // the quick start: one login that makes the tables and runs the server, so it owns them
    const owner = named(`role${seq++}o`);
    roles.push(owner);
    await admin.query(`CREATE ROLE "${owner}" LOGIN PASSWORD 'test-only-role-password'`);
    const mine = await database();
    await admin.query(`ALTER DATABASE "${mine.database}" OWNER TO "${owner}"`);
    for (const [who, login] of [
      ['granted', { ...d, user: granted.user, password: granted.password }],
      ['member', { ...d, user: member.user, password: member.password }],
      ['superuser', d],
      ['owner', { ...mine, user: owner, password: 'test-only-role-password' }],
    ] as const) {
      rmSync(join(dir, MARKER_FILE), { force: true }); // the folder was marked by the start before: this database is another one
      const { log, lines } = capture();
      const db = await openPostgres(login, paths(), log, { server: true });
      await db.close();
      expect(warnedOfMaintain(lines), who).toEqual([]);
    }
  });

  // N2 (ADR-0154): a COMMIT whose reply is lost, for real: the COMMIT is sent (it lands) or withheld (it does not), and the reply
  // is the error `pg` raises when the socket ends. The returned function puts the driver back.
  function loseNextCommit(landed: boolean): () => void {
    const real = pg.Client.prototype.query as (...a: unknown[]) => Promise<unknown>;
    let spent = false;
    pg.Client.prototype.query = function (this: pg.Client, ...args: unknown[]) {
      if (spent || args[0] !== 'COMMIT') return real.apply(this, args);
      spent = true;
      const lost = new Error('Connection terminated unexpectedly');
      return landed
        ? real.apply(this, args).then(() => Promise.reject(lost))
        : Promise.reject(lost);
    } as unknown as typeof pg.Client.prototype.query;
    return () => {
      pg.Client.prototype.query = real as unknown as typeof pg.Client.prototype.query;
    };
  }

  it.for([
    ['landed', true],
    ['did not land', false],
  ] as const)(
    'runs an attempt again after a COMMIT whose reply was lost (it %s), and the write is there once',
    async ([, landed]) => {
      const d = await database();
      await ask(d.database, 'CREATE TABLE retried (id integer PRIMARY KEY)');
      const count = async () =>
        Number((await ask(d.database, 'SELECT count(*) AS n FROM retried'))[0]?.n);
      const db = await openPgDb({ ...clientConfig(d), max: 2 });
      const seen: number[] = [];
      const failed: unknown[] = [];
      const { log, lines } = capture();
      const restore = loseNextCommit(landed);
      try {
        await waitForPg(
          async () => {
            seen.push(await count());
            await db
              .tx((tx) => tx.rawExec(sql`INSERT INTO retried VALUES (1) ON CONFLICT DO NOTHING`))
              .catch((e) => {
                failed.push(e);
                throw e;
              });
          },
          'PostgreSQL',
          log,
          { windowMs: 5000, stepMs: 5 },
        );
      } finally {
        restore();
        await db.close();
      }
      expect(failed).toHaveLength(1);
      expect(failed[0]).toMatchObject({ kind: 'outcome_unknown' });
      expect(seen).toEqual([0, landed ? 1 : 0]); // the first attempt did or did not land: the second found out
      expect(await count()).toBe(1);
      expect(lines).toHaveLength(1);
      expect(JSON.stringify(lines)).not.toMatch(/INSERT|retried/);
    },
  );

  it.for([
    ['landed', true],
    ['did not land', false],
  ] as const)(
    'applies each migration once when the COMMIT of one lost its reply (it %s): the journal says what landed',
    async ([, landed]) => {
      const d = await database();
      const all = readMigrationFiles({ migrationsFolder: pgMigrationsDir() }).length;
      const journal = async () =>
        Number(
          (await ask(d.database, 'SELECT count(*) AS n FROM drizzle.__drizzle_migrations'))[0]?.n,
        );
      const restore = loseNextCommit(landed);
      try {
        await expect(migratePg(clientConfig(d, 'migrate'))).rejects.toBeInstanceOf(MigrationError);
      } finally {
        restore();
      }
      expect(await journal()).toBe(landed ? 1 : 0);
      const { applied } = await migratePg(clientConfig(d, 'migrate'));
      expect(applied).toHaveLength(landed ? all - 1 : all);
      expect(await journal()).toBe(all); // one journal row each: nothing applied twice
    },
  );

  it.for([
    ['landed', true],
    ['did not land', false],
  ] as const)(
    'starts on an empty database when the COMMIT of a migration lost its reply (it %s): waits, runs again, and every migration is there once',
    async ([, landed]) => {
      const d = await database();
      const all = readMigrationFiles({ migrationsFolder: pgMigrationsDir() }).length;
      const { log, lines } = capture();
      const restore = loseNextCommit(landed);
      let db: Awaited<ReturnType<typeof openPostgres>>;
      try {
        db = await openPostgres(d, paths(), log, { server: true });
      } finally {
        restore();
      }
      await db.ping();
      await db.close();
      expect(lines.filter((l) => /not reachable yet/.test(String(l.msg)))).toHaveLength(1);
      expect(
        (await ask(d.database, 'SELECT count(*) AS n FROM drizzle.__drizzle_migrations'))[0]?.n,
      ).toBe(String(all));
      expect(await holders(d)).toEqual([]);
    },
  );
});
