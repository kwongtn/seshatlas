// The PostgreSQL half of the boot (ADR-0148). The first half needs no database: the retry, the refusals and the lock's
// re-take loop run against fakes. The second half runs when SESHATLAS_TEST_DATABASE_URL is set (the shared test container,
// `corepack pnpm --silent pg:url`): every case gets a scratch database of its own and none of them stops the server.
import { EventEmitter } from 'node:events';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseConfig } from '../config.js';
import { createLogger } from '../log.js';
import {
  clientConfig,
  isTransient,
  type LockClient,
  openPostgres,
  ServerLock,
  waitForPg,
} from './boot-pg.js';
import { migratePg } from './migrate-pg.js';
import { MIGRATE_LOCK_KEY, SERVER_LOCK_KEY } from './pg-locks.js';
import {
  MARKER_FILE,
  readMarker,
  StorageGuardError,
  StorageUnavailableError,
} from './storage-guards.js';

const failure = (code: string | undefined, message = 'driver text with SECRET-VALUE'): Error =>
  Object.assign(new Error(message), code ? { code } : {});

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
    '53300',
    '08006',
  ])('waits on %s', (code) => expect(isTransient(failure(code))).toBe(true));

  it.each(['28P01', '28000', '3D000', '42501', 'DEPTH_ZERO_SELF_SIGNED_CERT'])(
    'does not wait on %s',
    (code) => expect(isTransient(failure(code))).toBe(false),
  );

  it('waits on a connection that ended or timed out without a code, not on a bug', () => {
    expect(isTransient(failure(undefined, 'Connection terminated unexpectedly'))).toBe(true);
    expect(isTransient(failure(undefined, 'timeout expired'))).toBe(true);
    expect(isTransient(new TypeError('x is not a function'))).toBe(false);
  });
});

describe('the connection settings', () => {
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

type Plan = { connect?: Error; held?: boolean };

/** A connection that only records what it was asked; `plan` says whether it connects and whether the lock is free. */
class FakeClient extends EventEmitter implements LockClient {
  ended = false;
  queries: string[] = [];
  constructor(private readonly plan: Plan) {
    super();
  }
  async connect() {
    if (this.plan.connect) throw this.plan.connect;
  }
  async query(text: string) {
    this.queries.push(text);
    return { rows: [{ ok: this.plan.held ?? true }] };
  }
  async end() {
    this.ended = true;
    this.emit('end'); // what `pg` does
  }
}

function lockWith(plans: Plan[]) {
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
  });
  return { lock, made, lost, lines };
}
const drop = (c: FakeClient) => c.emit('error', failure('57P01'));
const settle = () => new Promise((r) => setTimeout(r, 60));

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
    const name = `seshatlas_boot_${process.pid}_${Date.now().toString(36)}_${seq++}`;
    await admin.query(`CREATE DATABASE "${name}" TEMPLATE ${from}`);
    databases.push(name);
    return { ...base, database: name };
  }
  const migrated = () => database(template);
  /** Whether nobody holds `key` in `d`: a session of its own tries the lock and ends. */
  async function isFree(d: DatabaseConfig, key = SERVER_LOCK_KEY) {
    return (await ask(d.database, 'SELECT pg_try_advisory_lock($1) AS ok', [key]))[0]?.ok === true;
  }
  /** The backends that hold `key` in `d`. */
  const holders = async (d: DatabaseConfig, key = SERVER_LOCK_KEY) =>
    (
      await ask(
        d.database,
        `SELECT pid FROM pg_locks WHERE locktype = 'advisory' AND objsubid = 1 AND granted
           AND database = (SELECT oid FROM pg_database WHERE datname = $1) AND classid = $2 AND objid = $3`,
        [d.database, Number(key >> 32n), Number(key & 0xffffffffn)],
      )
    ).map((r) => Number(r.pid));
  /** A login that may read and write every table but create none; `journal` says whether it may read the journal. */
  async function role(d: DatabaseConfig, journal: boolean): Promise<DatabaseConfig> {
    const name = `seshatlas_boot_${process.pid}_${seq++}_${journal ? 'j' : 'n'}`;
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
    template = `seshatlas_boot_${process.pid}_${Date.now().toString(36)}_tpl`;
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
    expect(await isFree(d)).toBe(false);
    await db.close();
    expect(await isFree(d)).toBe(true);
    expect(JSON.stringify(lines)).not.toContain(d.password as string);
  });

  it('starts again on a migrated database without migrating, and without a marker it writes one', async () => {
    const d = await migrated();
    const { log, lines } = capture();
    const db = await openPostgres(d, paths(), log);
    await db.close();
    expect(lines.some((l) => l.applied !== undefined)).toBe(false);
    expect(readMarker(dir)).toBe('postgres');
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
    expect(await isFree(d)).toBe(true); // the refusal gave the lock back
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

  it('takes the lock again when the server ends its connection, and still refuses a second server', async () => {
    const d = await migrated();
    const lostFor = vi.fn();
    const { log } = capture();
    const db = await openPostgres(d, paths(), log, { server: true, onLockLost: lostFor });
    const [before] = await holders(d);
    await ask(d.database, 'SELECT pg_terminate_backend($1)', [before]);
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
    const lostFor = vi.fn();
    const { log } = capture();
    const db = await openPostgres(d, paths(), log, { server: true, onLockLost: lostFor });
    const [before] = await holders(d);
    const thief = new pg.Client({ connectionString: urlOf(d.database) });
    await thief.connect();
    await ask(d.database, 'SELECT pg_terminate_backend($1)', [before]);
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
    await db.close();
    await thief.end();
  }, 30_000);

  it('leaves the marker as the only file the boot writes in the data folder', async () => {
    const d = await migrated();
    const { log } = capture();
    const db = await openPostgres(d, paths(), log);
    await db.close();
    expect(readdirSync(dir)).toEqual([MARKER_FILE]);
    expect(readFileSync(join(dir, MARKER_FILE), 'utf8')).toBe('postgres\n');
  });
});
