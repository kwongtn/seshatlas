// The server process, started for real (ADR-0148): `node --import tsx src/main.ts` in a scrubbed environment, so what is
// tested is main.ts's wiring of the opener, the guards, the exit codes, /readyz and the shutdown, which the unit tests
// cannot reach. SQLite always. PostgreSQL when SESHATLAS_TEST_DATABASE_URL is set (the shared test container; nothing
// here stops it, and the one backend a case ends is the lock's own session in the case's scratch database). The
// destructive cases, which stop and start PostgreSQL, run only when SESHATLAS_TEST_OUTAGE_CONTAINER names a container of
// this test's own (never name one that anybody else uses; docs/handoffs/m11-boot.md). Its login and port are read from the
// container (test/pg-cluster.ts).
import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import pg from 'pg';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Cluster, outageCluster } from '../test/pg-cluster.js';
import { prefixFromEnv } from '../test/pg-scratch.js';
import { SERVER_LOCK_KEY } from './pg-locks.js';
import { MARKER_FILE, writeMarker } from './storage-guards.js';

const here = import.meta.dirname;
const serverDir = join(here, '../..');
const MAIN = join(here, '../main.ts');
const OPEN_DATA_DIR = join(here, '../test/open-data-dir.ts');
const run = promisify(execFile);

/** seshatctl's way in (lib.ts openDataDir) as a process of its own, in a scrubbed environment. */
async function seshatctl(dataDir: string, env: Record<string, string> = {}) {
  try {
    const out = await run(process.execPath, ['--import', 'tsx', OPEN_DATA_DIR, dataDir], {
      cwd: serverDir,
      env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', ...env },
    });
    return { code: 0, ...out };
  } catch (e) {
    const failed = e as { code: number; stdout: string; stderr: string };
    return { code: failed.code, stdout: failed.stdout, stderr: failed.stderr };
  }
}

interface Exit {
  code: number | null;
  signal: NodeJS.Signals | null;
}

/** One server process. Its environment is built here: nothing of the test run's (SESHATLAS_DATABASE_*, SESHATLAS_TX_*) leaks in. */
class Server {
  readonly lines: Record<string, unknown>[] = [];
  stderr = '';
  result: Exit | undefined;
  readonly exited: Promise<Exit>;
  private readonly proc: ChildProcess;
  private buffer = '';

  constructor(dataDir: string, env: Record<string, string>) {
    this.proc = spawn(process.execPath, ['--import', 'tsx', MAIN], {
      cwd: serverDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        PATH: process.env.PATH ?? '',
        HOME: process.env.HOME ?? '',
        SESHATLAS_ENV: 'test',
        SESHATLAS_PORT: '0',
        SESHATLAS_LOG_LEVEL: 'info',
        SESHATLAS_DATA_DIR: dataDir,
        ...env,
      },
    });
    this.proc.stdout?.setEncoding('utf8').on('data', (chunk: string) => {
      this.buffer += chunk;
      for (let nl = this.buffer.indexOf('\n'); nl >= 0; nl = this.buffer.indexOf('\n')) {
        const line = this.buffer.slice(0, nl);
        this.buffer = this.buffer.slice(nl + 1);
        try {
          this.lines.push(JSON.parse(line) as Record<string, unknown>);
        } catch {
          this.lines.push({ msg: line });
        }
      }
    });
    this.proc.stderr?.setEncoding('utf8').on('data', (chunk: string) => {
      this.stderr += chunk;
    });
    this.exited = new Promise((resolve) =>
      this.proc.on('exit', (code, signal) => {
        this.result = { code, signal };
        resolve(this.result);
      }),
    );
  }

  /** The port it listens on; fails with what it printed if it exits first. */
  async listening(): Promise<number> {
    const deadline = Date.now() + 90_000;
    for (;;) {
      const line = this.lines.find((l) => l.msg === 'listening');
      if (line) return Number(line.port);
      if (this.result)
        throw new Error(
          `the server exited with ${this.result.code} before it listened:\n${this.stderr}`,
        );
      if (Date.now() > deadline) throw new Error('the server did not listen in time');
      await sleep(100);
    }
  }

  async get(path: string): Promise<Response> {
    return fetch(`http://127.0.0.1:${await this.listening()}${path}`, {
      signal: AbortSignal.timeout(20_000),
    });
  }

  /** Sends a signal and returns at once: the caller watches what the process does with it. */
  signal(signal: NodeJS.Signals): void {
    this.proc.kill(signal);
  }

  stop(signal: NodeJS.Signals = 'SIGTERM'): Promise<Exit> {
    if (!this.result) this.proc.kill(signal);
    return this.exited;
  }

  has(msg: RegExp): number {
    return this.lines.filter((l) => msg.test(String(l.msg))).length;
  }
}

let dir = '';
const dirs: string[] = [];
const running: Server[] = [];
/** A data folder of its own; the first one a test makes is `dir`. */
function folder(): string {
  const made = mkdtempSync(join(tmpdir(), 'seshatlas-proc-'));
  dirs.push(made);
  dir ||= made;
  return made;
}
function start(env: Record<string, string> = {}, dataDir = dir): Server {
  const server = new Server(dataDir, env);
  running.push(server);
  return server;
}
async function killAll(): Promise<void> {
  for (const s of running.splice(0)) if (!s.result) await s.stop('SIGKILL');
}
afterEach(async () => {
  await killAll();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  dir = '';
});

describe('on SQLite', () => {
  it('boots, answers /readyz without a marker, and exits 0 on SIGTERM after saying so', async () => {
    folder();
    const server = start();
    expect((await server.get('/readyz')).status).toBe(200);
    expect(existsSync(join(dir, MARKER_FILE))).toBe(false);
    expect(await server.stop()).toEqual({ code: 0, signal: null });
    expect(server.lines.some((l) => l.msg === 'shutting down' && l.reason === 'SIGTERM')).toBe(
      true,
    );
    expect(server.lines.find((l) => l.msg === 'listening')?.storage).toEqual({ backend: 'sqlite' });
  }, 90_000);

  it('refuses a data folder marked as used with PostgreSQL: exit 78, its message, no database file', async () => {
    folder();
    writeMarker(dir);
    const server = start();
    expect((await server.exited).code, server.stderr).toBe(78);
    expect(server.stderr).toMatch(/last used with PostgreSQL/);
    expect(server.has(/^listening$/)).toBe(0);
    expect(existsSync(join(dir, 'db.sqlite'))).toBe(false);
  }, 90_000);

  it('seshatctl opens the folder on SQLite, and refuses one marked as used with PostgreSQL', async () => {
    folder();
    const opened = await seshatctl(dir);
    expect(opened.code).toBe(0);
    expect(JSON.parse(opened.stdout)).toEqual({ ok: true, kind: 'sqlite' });
    writeMarker(dir);
    const refused = await seshatctl(dir);
    expect(refused.code).toBe(1);
    expect(refused.stderr).toMatch(/^StorageGuardError: .*last used with PostgreSQL/);
  }, 90_000);

  it('exits at once on a second SIGTERM while the first still waits for a request in flight', async () => {
    folder();
    const server = start();
    const port = await server.listening();
    // a request whose header block never ends: the server counts it as in flight, so closing the listener keeps waiting
    const stuck = connect(port, '127.0.0.1');
    stuck.on('error', () => {});
    await once(stuck, 'connect');
    stuck.write('GET /healthz HTTP/1.1\r\nHost: localhost\r\n');
    await sleep(500);
    server.signal('SIGTERM');
    await vi.waitFor(() => expect(server.has(/^shutting down$/)).toBe(1), { timeout: 10_000 });
    await sleep(1500);
    expect(server.result, server.stderr).toBeUndefined(); // the first signal is still waiting for the request
    const t0 = Date.now();
    server.signal('SIGTERM');
    expect((await server.exited).code).toBe(1);
    expect(Date.now() - t0).toBeLessThan(4000); // the hard stop of the first signal is 10 s after it
    expect(server.has(/^a second signal: exiting at once$/)).toBe(1);
    stuck.destroy();
  }, 90_000);

  it('keeps exit 78 and the message for a configuration error', async () => {
    folder();
    const server = start({ SESHATLAS_PORT: 'not-a-port' });
    expect((await server.exited).code, server.stderr).toBe(78);
    expect(server.stderr).toContain('SESHATLAS_PORT');
  }, 90_000);
});

const shared = process.env.SESHATLAS_TEST_DATABASE_URL;

describe.skipIf(!shared)('on PostgreSQL 19', () => {
  const cluster = new Cluster(shared ?? 'postgres://x@localhost/postgres');
  /** Databases made with a clause of their own (the name has the prefix, so the sweep of test/pg-scratch.ts collects what a killed run leaves). */
  const odd: string[] = [];
  afterEach(async () => {
    await killAll(); // a server keeps its connections: stop it before its database goes
    await cluster.dropAll();
    for (const name of odd.splice(0))
      await cluster.ask('postgres', `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  });
  const against = (name: string) => ({ SESHATLAS_DATABASE_URL: cluster.urlOf(name) });
  /** Ends the lock's own session `pid` in `name`: the statement names its pid, database and application, nothing else on the cluster. */
  async function endLock(name: string, pid: number | undefined): Promise<void> {
    const rows = await cluster.ask(
      name,
      `SELECT pg_terminate_backend(pid) AS ended FROM pg_stat_activity
         WHERE pid = $1 AND datname = $2 AND application_name = 'seshatlas-lock'`,
      [pid, name],
    );
    expect(rows).toEqual([{ ended: true }]);
  }

  it('boots, migrates, answers /readyz, holds one lock, remembers the folder, and frees the lock on SIGTERM', async () => {
    folder();
    const name = await cluster.create();
    const server = start(against(name));
    expect((await server.get('/readyz')).status).toBe(200);
    expect(server.lines.find((l) => l.msg === 'listening')?.storage).toMatchObject({
      backend: 'postgres',
      database: name,
    });
    expect(server.has(/^applied the PostgreSQL migrations$/)).toBe(1);
    expect(readFileSync(join(dir, MARKER_FILE), 'utf8')).toBe('postgres\n');
    expect(await cluster.holders(name)).toHaveLength(1);
    expect(await server.stop()).toEqual({ code: 0, signal: null });
    await vi.waitFor(async () => expect(await cluster.holders(name)).toEqual([]), {
      timeout: 10_000,
    });
    // the folder now says PostgreSQL: the same folder without the URL does not start on an empty SQLite journal
    const forgotten = start();
    expect((await forgotten.exited).code, forgotten.stderr).toBe(78);
    expect(forgotten.stderr).toMatch(/last used with PostgreSQL/);
    expect(existsSync(join(dir, 'db.sqlite'))).toBe(false);
  }, 120_000);

  it('refuses a second server on the same database with exit 78 and its message, while the first keeps serving', async () => {
    folder();
    const name = await cluster.create();
    const first = start(against(name));
    await first.listening();
    const second = start(against(name), folder());
    expect((await second.exited).code, second.stderr).toBe(78);
    expect(second.stderr).toMatch(/already running on this PostgreSQL database/);
    expect(second.has(/^listening$/)).toBe(0);
    expect((await first.get('/readyz')).status).toBe(200);
    expect(await cluster.holders(name)).toHaveLength(1);
  }, 120_000);

  it('guard (a): an empty database beside a SQLite journal is exit 78, and nothing is written to it', async () => {
    folder();
    writeFileSync(join(dir, 'db.sqlite'), 'a journal with a diary in it');
    const name = await cluster.create();
    const server = start(against(name));
    expect((await server.exited).code, server.stderr).toBe(78);
    expect(server.stderr).toContain('seshatctl db migrate');
    const [seen] = await cluster.ask(
      name,
      `SELECT to_regclass('drizzle.__drizzle_migrations') AS journal, to_regclass('public.users') AS users`,
    );
    expect(seen).toEqual({ journal: null, users: null });
    expect(existsSync(join(dir, MARKER_FILE))).toBe(false);
  }, 90_000);

  it("guard (f): a folder marked as PostgreSQL's and a database without tables is exit 78 that names the file to delete", async () => {
    folder();
    writeMarker(dir);
    const name = await cluster.create(); // empty: made again, or another database
    const server = start(against(name));
    expect((await server.exited).code, server.stderr).toBe(78);
    expect(server.stderr).toContain(`delete ${join(dir, MARKER_FILE)}`);
    expect(server.has(/^listening$/)).toBe(0);
    const [seen] = await cluster.ask(
      name,
      `SELECT to_regclass('drizzle.__drizzle_migrations') AS journal, to_regclass('public.users') AS users`,
    );
    expect(seen).toEqual({ journal: null, users: null }); // nothing was written to it
    expect(readFileSync(join(dir, MARKER_FILE), 'utf8')).toBe('postgres\n');
    const refused = await seshatctl(dir, against(name));
    expect(refused.code).toBe(1);
    expect(refused.stderr).toMatch(
      /^StorageGuardError: .*has no tables.*delete .*\.storage-backend/s,
    );
    // the way out the message names
    rmSync(join(dir, MARKER_FILE));
    const again = start(against(name));
    expect((await again.get('/readyz')).status).toBe(200);
    expect(readFileSync(join(dir, MARKER_FILE), 'utf8')).toBe('postgres\n');
  }, 120_000);

  it('guard (f) does not fire on a restart before the first account: the marker is written at the first start, the account only at setup', async () => {
    folder();
    const name = await cluster.create();
    const first = start(against(name));
    expect((await first.get('/readyz')).status).toBe(200);
    expect(readFileSync(join(dir, MARKER_FILE), 'utf8')).toBe('postgres\n');
    expect(await first.stop()).toEqual({ code: 0, signal: null });
    const [users] = await cluster.ask(name, 'SELECT count(*)::int AS n FROM users');
    expect(users).toEqual({ n: 0 }); // nobody has set up: the table is there, with no row in it
    const second = start(against(name));
    expect((await second.get('/readyz')).status, second.stderr).toBe(200);
    expect(second.has(/^applied the PostgreSQL migrations$/)).toBe(0);
  }, 120_000);

  it('refuses a database that is not UTF8 with exit 78 and how to make one, and writes nothing to it', async () => {
    folder();
    const name = `${prefixFromEnv()}${process.pid}_${Date.now().toString(36)}_ascii`;
    await cluster.ask(
      'postgres',
      `CREATE DATABASE "${name}" TEMPLATE template0 ENCODING 'SQL_ASCII' LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C'`,
    );
    odd.push(name);
    const server = start(against(name));
    expect((await server.exited).code, server.stderr).toBe(78);
    expect(server.stderr).toMatch(/not UTF8 encoded/);
    expect(server.stderr).toContain(`CREATE DATABASE "${name}" TEMPLATE template0 ENCODING 'UTF8'`);
    expect(server.stderr).not.toContain('seshatlas-test');
    expect(server.has(/^listening$/)).toBe(0);
    const [seen] = await cluster.ask(
      name,
      `SELECT to_regclass('drizzle.__drizzle_migrations') AS journal, to_regclass('public.users') AS users`,
    );
    expect(seen).toEqual({ journal: null, users: null });
    expect(existsSync(join(dir, MARKER_FILE))).toBe(false);
  }, 90_000);

  it('seshatctl opens the database beside a running server without taking its lock, and writes no marker', async () => {
    folder();
    const name = await cluster.create();
    const server = start(against(name));
    await server.listening();
    const elsewhere = folder(); // seshatctl may run from another data folder, even another machine
    const opened = await seshatctl(elsewhere, against(name));
    expect(opened.code).toBe(0);
    expect(JSON.parse(opened.stdout)).toEqual({ ok: true, kind: 'pg' });
    expect(existsSync(join(elsewhere, MARKER_FILE))).toBe(false); // only the server marks a folder
    expect(await cluster.holders(name)).toHaveLength(1); // still only the server's
    expect((await server.get('/readyz')).status).toBe(200);
  }, 120_000);

  it('seshatctl obeys guard (a) and shows no connection string when it is refused', async () => {
    folder();
    writeFileSync(join(dir, 'db.sqlite'), 'a journal with a diary in it');
    const name = await cluster.create();
    const refused = await seshatctl(dir, against(name));
    expect(refused.code).toBe(1);
    expect(refused.stderr).toMatch(/^StorageGuardError: .*seshatctl db migrate/);
    expect(refused.stderr).not.toContain('seshatlas-test');
  }, 90_000);

  it('a wrong password is exit 1 with the code, without the password, and without waiting', async () => {
    folder();
    const name = await cluster.create();
    const server = start({ SESHATLAS_DATABASE_URL: cluster.urlOf(name, 'not-the-password') });
    const t0 = Date.now();
    expect((await server.exited).code, server.stderr).toBe(1);
    expect(Date.now() - t0).toBeLessThan(40_000);
    expect(server.stderr).toContain('28P01');
    expect(server.stderr).not.toContain('not-the-password');
    expect(server.has(/not reachable yet/)).toBe(0);
  }, 90_000);

  it('takes the lock again when its backend is ended, keeps answering, and still refuses a second server', async () => {
    folder();
    const name = await cluster.create();
    const first = start(against(name));
    await first.listening();
    const [before] = await cluster.holders(name);
    await endLock(name, before);
    await vi.waitFor(
      async () => {
        const now = await cluster.holders(name);
        expect(now).toHaveLength(1);
        expect(now[0]).not.toBe(before);
      },
      { timeout: 15_000, interval: 200 },
    );
    expect(first.has(/^the one-server lock is held again$/)).toBe(1);
    expect((await first.get('/readyz')).status).toBe(200);
    const second = start(against(name), folder());
    expect((await second.exited).code, second.stderr).toBe(78);
    expect(first.result).toBeUndefined();
  }, 120_000);

  it('exits 1 when another server takes the lock in the gap', async () => {
    folder();
    const name = await cluster.create();
    const server = start(against(name));
    await server.listening();
    const [before] = await cluster.holders(name);
    const thief = new pg.Client({ connectionString: cluster.urlOf(name) });
    await thief.connect();
    try {
      await endLock(name, before);
      await vi.waitFor(
        async () => {
          const got = await thief.query('SELECT pg_try_advisory_lock($1) AS ok', [SERVER_LOCK_KEY]);
          expect(got.rows[0]?.ok).toBe(true);
        },
        { timeout: 5000, interval: 10 },
      );
      expect((await server.exited).code, server.stderr).toBe(1);
      expect(server.has(/^the one-server lock was lost$/)).toBe(1);
      expect(server.has(/^shutting down$/)).toBe(1);
    } finally {
      await thief.end();
    }
  }, 120_000);
});

const outage = process.env.SESHATLAS_TEST_OUTAGE_CONTAINER;

describe.skipIf(!outage)('in a PostgreSQL container of its own', () => {
  let cluster = new Cluster('postgres://x@localhost/postgres');
  const docker = (...args: string[]) => run('docker', args);

  /** Waits until PostgreSQL answers on the container's port again. */
  async function answering(timeoutMs = 60_000): Promise<void> {
    await vi.waitFor(async () => void (await cluster.ask('postgres', 'SELECT 1')), {
      timeout: timeoutMs,
      interval: 500,
    });
  }
  beforeAll(async () => {
    cluster = await outageCluster(outage as string);
    await answering();
  });
  afterEach(async () => {
    await killAll();
    await docker('start', outage as string).catch(() => {}); // whatever a test did, the next one finds it running
    await answering();
    await cluster.dropAll();
  });

  it('answers 503 with Retry-After while it is stopped, and serves again, with the lock back, when it is not', async () => {
    folder();
    const name = await cluster.create();
    const server = start({ SESHATLAS_DATABASE_URL: cluster.urlOf(name) });
    await server.listening();
    expect((await server.get('/readyz')).status).toBe(200);

    await docker('stop', '-t', '5', outage as string);
    await vi.waitFor(async () => expect((await server.get('/readyz')).status).toBe(503), {
      timeout: 30_000,
      interval: 500,
    });
    const ready = await server.get('/readyz');
    expect(ready.headers.get('retry-after')).toBe('5');
    expect(ready.headers.get('content-type')).toContain('application/problem+json');
    expect(await ready.json()).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      errors: [{ code: 'STORAGE_UNAVAILABLE' }],
    });
    const data = await server.get('/api/session');
    expect(data.status).toBe(503);
    expect(data.headers.get('retry-after')).toBe('5');
    expect(server.result).toBeUndefined(); // an outage does not stop the server

    await docker('start', outage as string);
    await vi.waitFor(async () => expect((await server.get('/readyz')).status).toBe(200), {
      timeout: 60_000,
      interval: 500,
    });
    expect((await server.get('/api/session')).status).toBe(200);
    await vi.waitFor(async () => expect(await cluster.holders(name)).toHaveLength(1), {
      timeout: 15_000,
      interval: 250,
    });
    expect(server.has(/^the one-server lock is held again$/)).toBe(1);
    const second = start({ SESHATLAS_DATABASE_URL: cluster.urlOf(name) }, folder());
    expect((await second.exited).code, second.stderr).toBe(78);
    expect(await server.stop()).toEqual({ code: 0, signal: null });
  }, 240_000);

  it('waits for PostgreSQL at boot for a minute, logs each attempt, then exits 1 with a plain message', async () => {
    folder();
    const name = await cluster.create();
    await docker('stop', '-t', '5', outage as string);
    const server = start({ SESHATLAS_DATABASE_URL: cluster.urlOf(name) });
    const t0 = Date.now();
    expect((await server.exited).code, server.stderr).toBe(1);
    expect(Date.now() - t0).toBeGreaterThan(55_000);
    expect(server.has(/not reachable yet/)).toBeGreaterThan(10);
    expect(server.stderr).toMatch(/did not answer within 60 s/);
    expect(server.stderr).not.toContain('seshatlas-test');
    expect(existsSync(join(dir, MARKER_FILE))).toBe(false);
  }, 240_000);

  it('writes nothing when PostgreSQL stops in the middle of a request that writes: 503, and no partial rows after it returns (ADR-0154)', async () => {
    folder();
    const name = await cluster.create();
    const server = start({ SESHATLAS_DATABASE_URL: cluster.urlOf(name) });
    const port = await server.listening();
    // what a person types: none of it may come back in the answer or reach a log line or the output of the process
    const secrets = ['Sentinel-Name-5d41c0', 'sentinel-passphrase-5d41c0-xyz'];
    const session = await server.get('/api/session');
    const cookie = session.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ');
    const post = async () => {
      const fresh = await fetch(`http://127.0.0.1:${port}/api/session`);
      const csrf = ((await fresh.json()) as { csrf_token: string }).csrf_token;
      const res = await fetch(`http://127.0.0.1:${port}/api/setup`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
          cookie: fresh.headers
            .getSetCookie()
            .map((c) => c.split(';')[0])
            .join('; '),
        },
        body: JSON.stringify({
          name: secrets[0],
          passphrase: secrets[1],
          tz: 'Asia/Kuala_Lumpur',
          ui_locale: 'en',
        }),
        signal: AbortSignal.timeout(120_000),
      });
      return {
        status: res.status,
        retryAfter: res.headers.get('retry-after'),
        body: await res.text(),
      };
    };
    expect(cookie).not.toBe(''); // the first answer gave a cookie: the instance is fresh

    // Another session holds a lock on `settings` that an INSERT waits for. Setup inserts the user first and the settings
    // after it, in one transaction, so the request stands between its two writes.
    const holder = new pg.Client({ connectionString: cluster.urlOf(name) });
    holder.on('error', () => {});
    await holder.connect();
    await holder.query('BEGIN');
    await holder.query('LOCK TABLE settings IN SHARE MODE');
    const answer = post();
    answer.catch(() => {});
    await vi.waitFor(
      async () => {
        const seen = await cluster.ask(
          name,
          `SELECT a.backend_xid IS NOT NULL AS wrote,
                  EXISTS (SELECT 1 FROM pg_locks l WHERE l.pid = a.pid AND NOT l.granted AND l.relation = 'settings'::regclass) AS waits_on_settings
             FROM pg_stat_activity a
            WHERE a.datname = $1 AND a.application_name = 'seshatlas' AND a.wait_event_type = 'Lock'`,
          [name],
        );
        expect(seen).toEqual([{ wrote: true, waits_on_settings: true }]);
      },
      { timeout: 30_000, interval: 100 },
    );

    await docker('stop', '-t', '10', outage as string);
    const stopped = await answer;
    expect(stopped.status, stopped.body).toBe(503);
    expect(stopped.retryAfter).toBe('5');
    expect(JSON.parse(stopped.body)).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      errors: [{ code: 'STORAGE_UNAVAILABLE' }],
    });
    expect(server.result).toBeUndefined(); // an outage does not stop the server

    await docker('start', outage as string);
    await answering();
    // the transaction had written a user; none of it is there, and nothing else is
    const [rows] = await cluster.ask(
      name,
      `SELECT (SELECT count(*) FROM users)::int AS users, (SELECT count(*) FROM settings)::int AS settings,
              (SELECT count(*) FROM instance_settings)::int AS instance_settings, (SELECT count(*) FROM sessions)::int AS sessions,
              (SELECT count(*) FROM audit_events)::int AS audit_events`,
    );
    expect(rows).toEqual({
      users: 0,
      settings: 0,
      instance_settings: 0,
      sessions: 0,
      audit_events: 0,
    });

    // the same request, once the server answers again, sets the instance up
    await vi.waitFor(async () => expect((await server.get('/readyz')).status).toBe(200), {
      timeout: 60_000,
      interval: 500,
    });
    const again = await post();
    expect(again.status, again.body).toBe(201);
    const [after] = await cluster.ask(
      name,
      `SELECT (SELECT count(*) FROM users)::int AS users, (SELECT count(*) FROM settings)::int AS settings`,
    );
    expect(after).toEqual({ users: 1, settings: 1 });

    const printed = JSON.stringify(server.lines) + server.stderr;
    for (const secret of secrets) {
      expect(stopped.body).not.toContain(secret);
      expect(printed).not.toContain(secret);
    }
    // the log keeps the error as the facade made it: its kind and code, no statement and no value
    expect(
      server.lines.find(
        (l) => l.msg === 'the database is busy or cannot be reached; answering 503',
      ),
    ).toMatchObject({ err: { type: 'DbError', kind: 'unavailable' } });
    expect(await server.stop()).toEqual({ code: 0, signal: null });
  }, 300_000);
});
