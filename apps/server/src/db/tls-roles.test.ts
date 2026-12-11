// sqlite-only: it starts a PostgreSQL 19 container of its own (TLS, two roles) and does not use the test database of the run
// TLS that fails closed, and the owner and runtime roles (ADR-0153), against a real PostgreSQL 19. The container is made, and
// removed, by this test, so it runs only when SESHATLAS_TEST_TLS_CONTAINER names one that nobody uses (the name is refused when a
// container of that name exists, and `docker rm -f -v` runs on it when the file ends). SESHATLAS_TEST_TLS_PORT names its port on
// 127.0.0.1; without it Docker picks one. It has no bind mounts: the throwaway certificates (made here with `openssl` in a temp
// folder, never committed), the roles script and the secrets go in with `docker cp`. The server takes TLS only (`hostssl` in
// pg_hba.conf); the roles are made by deploy/postgres-init/apply-roles.sh, the script of the compose service `postgres-roles`.
import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { sql } from 'drizzle-orm';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { type DatabaseConfig, loadConfig } from '../config.js';
import { createLogger } from '../log.js';
import { clientConfig, openPostgres } from './boot-pg.js';
import { StorageGuardError, StorageUnavailableError } from './storage-guards.js';

const NAME = process.env.SESHATLAS_TEST_TLS_CONTAINER ?? '';
// the host port on 127.0.0.1; empty lets Docker pick one, which can be a port that another run has been given: name yours
const HOST_PORT = process.env.SESHATLAS_TEST_TLS_PORT ?? '';
const run = promisify(execFile);
const docker = (...args: string[]) => run('docker', args, { maxBuffer: 1 << 24 });

const DB = 'seshatlas';
const OWNER = 'seshatlas_owner';
const APP = 'seshatlas_app';
// throwaway passwords of a container that listens on 127.0.0.1 for the length of this test; they are what the leak checks look for
const ADMIN_PW = 'admin-pw-of-the-throwaway-container';
const OWNER_PW = 'owner-pw-of-the-throwaway-container';
const APP_PW = 'app-pw-of-the-throwaway-container';
const ROTATED_PW = 'app-pw-rotated'; // the runtime password of the test that changes it
const SECRETS = [ADMIN_PW, OWNER_PW, APP_PW];
const ALL_PWS = [...SECRETS, ROTATED_PW];

const MAIN = join(import.meta.dirname, '../main.ts');
const SERVER_DIR = join(import.meta.dirname, '../..');
const ROLES_DIR = join(import.meta.dirname, '../../../../deploy/postgres-init');

/** What a server that takes TLS only needs: no plain entry for anything but its own loopback (the job and `psql` inside it). */
const HBA = `local all all trust
host all all 127.0.0.1/32 trust
host all all ::1/128 trust
hostssl all all all scram-sha-256
`;

/** The official image's entrypoint, behind a step that puts the key (0600, owned by postgres), the certificate and the hba file in place. */
const WRAPPER = `mkdir -p /etc/seshatlas-tls &&
  install -o postgres -g postgres -m 0600 /tls-src/server.key /etc/seshatlas-tls/server.key &&
  install -o postgres -g postgres -m 0644 /tls-src/server.crt /etc/seshatlas-tls/server.crt &&
  install -o postgres -g postgres -m 0644 /tls-src/pg_hba.conf /etc/seshatlas-tls/pg_hba.conf &&
  exec docker-entrypoint.sh "$@"`;

interface Fixture {
  dir: string;
  port: number;
  ca: string;
  otherCa: string;
}
const fx = {} as Fixture;
let owned = false;
const procs: ChildProcess[] = [];

/** A CA, a second CA that signed nothing, and a server certificate for `localhost` (and not for 127.0.0.1). */
async function makeCertificates(dir: string): Promise<void> {
  const openssl = (...args: string[]) => run('openssl', args, { cwd: dir });
  const ca = (file: string, cn: string) =>
    openssl(
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-sha256',
      '-subj',
      `/CN=${cn}`,
      '-addext',
      'basicConstraints=critical,CA:TRUE',
      '-addext',
      'keyUsage=critical,keyCertSign,cRLSign',
      '-keyout',
      `${file}.key`,
      '-out',
      `${file}.crt`,
    );
  await ca('ca', 'seshatlas test CA');
  await ca('otherca', 'seshatlas other CA');
  writeFileSync(
    join(dir, 'server.cnf'),
    'subjectAltName=DNS:localhost\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature\nextendedKeyUsage=serverAuth\n',
  );
  await openssl(
    'req',
    '-new',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-subj',
    '/CN=localhost',
    '-keyout',
    'server.key',
    '-out',
    'server.csr',
  );
  await openssl(
    'x509',
    '-req',
    '-in',
    'server.csr',
    '-CA',
    'ca.crt',
    '-CAkey',
    'ca.key',
    '-CAcreateserial',
    '-days',
    '1',
    '-sha256',
    '-extfile',
    'server.cnf',
    '-out',
    'server.crt',
  );
  writeFileSync(join(dir, 'pg_hba.conf'), HBA);
}

/** One `psql` of the superuser inside the container, by the trusted loopback line. */
async function admin(...commands: string[]): Promise<string> {
  const args = [
    'exec',
    NAME,
    'psql',
    '-X',
    '-h',
    '127.0.0.1',
    '-U',
    'postgres',
    '-d',
    DB,
    '-v',
    'ON_ERROR_STOP=1',
    '-At',
    '-F',
    '|',
  ];
  for (const c of commands) args.push('-c', c);
  return (await docker(...args)).stdout.trim();
}

type SecretOverrides = Partial<Record<'admin' | 'owner' | 'app', string>>;

/** The three secret files of the job, copied into the container (at `to`, by default a folder of its own): where they are. */
async function stageSecrets(over: SecretOverrides = {}, to?: string): Promise<string> {
  const dir = mkdtempSync(join(fx.dir, 'secrets-'));
  for (const [who, pw] of [
    ['admin', ADMIN_PW],
    ['owner', OWNER_PW],
    ['app', APP_PW],
  ] as const)
    writeFileSync(join(dir, `database_${who}_password`), over[who] ?? pw, { mode: 0o600 });
  const target = to ?? `/run/job-${dir.slice(-6)}`;
  await docker('cp', `${dir}/.`, `${NAME}:${target}`);
  return target;
}

/** `docker exec` of the job as the compose service runs it: the connection from the environment, nothing of a secret in it. */
const jobArgs = (env: Record<string, string>) => [
  'exec',
  ...Object.entries({
    PGHOST: '127.0.0.1',
    PGUSER: 'postgres',
    PGDATABASE: DB,
    PGCONNECT_TIMEOUT: '10',
    ...env,
  }).flatMap(([k, v]) => ['-e', `${k}=${v}`]),
  NAME,
  '/bin/sh',
  '/postgres-init/apply-roles.sh',
];

/** The roles job: the script of the compose service, with the three secrets as files, in the container itself. */
async function applyRoles(
  over: SecretOverrides = {},
  env: Record<string, string> = {},
): Promise<string> {
  const target = await stageSecrets(over);
  try {
    const { stdout, stderr } = await docker(...jobArgs({ SECRETS_DIR: target, ...env }));
    return `${stdout}${stderr}`;
  } finally {
    await docker('exec', NAME, 'rm', '-rf', target).catch(() => {});
  }
}

const sslIs = async (on: boolean) => {
  await admin(`ALTER SYSTEM SET ssl = ${on ? 'on' : 'off'}`, 'SELECT pg_reload_conf()');
  for (let i = 0; i < 50 && (await admin('SHOW ssl')) !== (on ? 'on' : 'off'); i++)
    await sleep(100);
};

const urlOf = (user: string, host = 'localhost', password = '') =>
  `postgres://${user}${password ? `:${password}` : ''}@${host}:${fx.port}/${DB}`;

/** The settings of the runtime login (and the migration login), as the server reads them; `over` changes or, with '', unsets one. */
function settings(over: Record<string, string> = {}): DatabaseConfig {
  const env = {
    SESHATLAS_ENV: 'test',
    SESHATLAS_DATABASE_URL: urlOf(APP),
    SESHATLAS_DATABASE_PASSWORD: APP_PW,
    SESHATLAS_DATABASE_MIGRATE_URL: urlOf(OWNER, 'localhost', OWNER_PW),
    SESHATLAS_DATABASE_SSL: 'verify-full',
    SESHATLAS_DATABASE_CA_FILE: fx.ca,
    ...over,
  };
  const d = loadConfig(env).database;
  if (!d) throw new Error('no database settings');
  return d;
}

/** A session with the login of `settings(over)`: true when it is TLS, as the server says. Throws what the connection throws. */
async function sslOf(
  over: Record<string, string>,
  as: 'runtime' | 'migrate' = 'runtime',
): Promise<boolean> {
  const client = new pg.Client(clientConfig(settings(over), as));
  client.on('error', () => {});
  await client.connect();
  try {
    const { rows } = await client.query('SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()');
    return rows[0]?.ssl === true;
  } finally {
    await client.end().catch(() => {});
  }
}

const logLines: string[] = [];
const log = createLogger('info', { write: (m: string) => void logLines.push(m) });
const paths = () => {
  const data = mkdtempSync(join(fx.dir, 'data-'));
  return { data, db: join(data, 'db.sqlite') };
};

/** `openPostgres` the way the server does it, and what it threw; a failure that waiting could mend does not wait for long. */
async function open(over: Record<string, string> = {}, server = true) {
  try {
    return {
      db: await openPostgres(settings(over), paths(), log, { server, waitMs: 20_000 }),
      error: undefined,
    };
  } catch (error) {
    return { db: undefined, error: error as Error };
  }
}

/** Nothing of a message may carry a password, the user of a URL or a URL. */
function expectNoSecrets(text: string) {
  for (const secret of [...SECRETS, 'postgres://']) expect(text).not.toContain(secret);
}

/** An attempt that is refused: the error, and that it says what to check without saying anything it must not. */
async function refused(
  over: Record<string, string>,
  kind: typeof StorageGuardError | typeof StorageUnavailableError,
) {
  const { db, error } = await open(over, false);
  await db?.close();
  expect(error, 'it should have been refused').toBeInstanceOf(kind);
  expect(error?.message).toContain('SESHATLAS_DATABASE_SSL');
  expectNoSecrets(error?.message ?? '');
  expectNoSecrets(logLines.join('\n'));
  return error?.message ?? '';
}

/** A server process (`node --import tsx src/main.ts`) in a scrubbed environment, for the one with the roles and TLS of this container. */
class Server {
  readonly lines: Record<string, unknown>[] = [];
  stderr = '';
  readonly exited: Promise<{ code: number | null }>;
  private readonly proc: ChildProcess;
  private buffer = '';
  result: { code: number | null } | undefined;

  constructor(env: Record<string, string>) {
    this.proc = spawn(process.execPath, ['--import', 'tsx', MAIN], {
      cwd: SERVER_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        PATH: process.env.PATH ?? '',
        HOME: process.env.HOME ?? '',
        SESHATLAS_ENV: 'test',
        SESHATLAS_PORT: '0',
        SESHATLAS_LOG_LEVEL: 'info',
        ...env,
      },
    });
    procs.push(this.proc);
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
      this.proc.on('exit', (code) => {
        this.result = { code };
        resolve(this.result);
      }),
    );
  }

  async listening(): Promise<number> {
    for (const deadline = Date.now() + 120_000; ; await sleep(100)) {
      const line = this.lines.find((l) => l.msg === 'listening');
      if (line) return Number(line.port);
      if (this.result)
        throw new Error(
          `the server exited with ${this.result.code} before it listened:\n${this.stderr}`,
        );
      if (Date.now() > deadline) throw new Error('the server did not listen in time');
    }
  }

  stop(): Promise<{ code: number | null }> {
    if (!this.result) this.proc.kill('SIGTERM');
    return this.exited;
  }
}

/** A server on this container: the runtime login and the migration login come from files, as the compose file gives them. */
function start(over: Record<string, string> = {}): Server {
  const dir = mkdtempSync(join(fx.dir, 'proc-'));
  const secrets = join(dir, 'secrets');
  mkdirSync(secrets);
  writeFileSync(join(secrets, 'app_password'), APP_PW, { mode: 0o600 });
  writeFileSync(join(secrets, 'migrate_url'), urlOf(OWNER, 'localhost', OWNER_PW), { mode: 0o600 });
  return new Server({
    SESHATLAS_DATA_DIR: join(dir, 'data'),
    SESHATLAS_SETUP_TOKEN: 'setup-code-0123456789',
    SESHATLAS_DATABASE_URL: urlOf(APP),
    SESHATLAS_DATABASE_PASSWORD_FILE: join(secrets, 'app_password'),
    SESHATLAS_DATABASE_MIGRATE_URL_FILE: join(secrets, 'migrate_url'),
    SESHATLAS_DATABASE_SSL: 'verify-full',
    SESHATLAS_DATABASE_CA_FILE: fx.ca,
    ...over,
  });
}

/** One browser's worth of the HTTP API: the cookies, and the CSRF token the server hands out. */
class Api {
  private readonly cookies = new Map<string, string>();
  private csrf = '';
  constructor(private readonly base: string) {}

  async call<T = Record<string, unknown>>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<{ status: number; data: T | undefined }> {
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers: {
        origin: this.base,
        ...(this.cookies.size ? { cookie: [...this.cookies.values()].join('; ') } : {}),
        ...(this.csrf && method !== 'GET' ? { 'x-csrf-token': this.csrf } : {}),
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(30_000),
    });
    for (const line of res.headers.getSetCookie()) {
      const pair = line.split(';')[0] ?? '';
      this.cookies.set(pair.split('=')[0] ?? '', pair);
    }
    const text = await res.text();
    let data: T | undefined;
    try {
      data = JSON.parse(text) as T;
    } catch {
      // an empty body
    }
    const token = (data as { csrf_token?: unknown } | undefined)?.csrf_token;
    if (typeof token === 'string') this.csrf = token;
    return { status: res.status, data };
  }
}

describe.skipIf(!NAME)('TLS and the two roles, against a PostgreSQL 19 of its own', () => {
  vi.setConfig({ testTimeout: 120_000, hookTimeout: 300_000 });

  beforeAll(async () => {
    if (
      await docker('inspect', NAME).then(
        () => true,
        () => false,
      )
    )
      throw new Error(
        `a container named ${NAME} exists already: this test makes and removes its own, name one that nobody uses`,
      );
    fx.dir = mkdtempSync(join(tmpdir(), 'seshatlas-tls-roles-'));
    await makeCertificates(fx.dir);
    fx.ca = join(fx.dir, 'ca.crt');
    fx.otherCa = join(fx.dir, 'otherca.crt');
    await docker(
      'create',
      '--name',
      NAME,
      '--label',
      'seshatlas.test=tls-roles',
      '-p',
      `127.0.0.1:${HOST_PORT}:5432`,
      '--shm-size',
      '256m',
      '-e',
      `POSTGRES_PASSWORD=${ADMIN_PW}`,
      '-e',
      `POSTGRES_DB=${DB}`,
      '-e',
      'POSTGRES_INITDB_ARGS=--locale-provider=builtin --builtin-locale=C.UTF-8 --encoding=UTF8',
      '--entrypoint',
      'sh',
      'postgres:19',
      '-c',
      WRAPPER,
      'sh',
      'postgres',
      '-c',
      'hba_file=/etc/seshatlas-tls/pg_hba.conf',
    );
    owned = true;
    await docker('cp', `${fx.dir}/.`, `${NAME}:/tls-src`);
    await docker('cp', `${ROLES_DIR}/.`, `${NAME}:/postgres-init`);
    await docker('start', NAME);
    for (let i = 0; ; i++) {
      // the entrypoint's temporary server listens on the socket only: an answer on 127.0.0.1 is the real one
      if (
        await admin('SELECT 1').then(
          (v) => v === '1',
          () => false,
        )
      )
        break;
      if (i > 240)
        throw new Error(
          `${NAME} did not come up:\n${(await docker('logs', NAME)).stderr.slice(-2000)}`,
        );
      await sleep(500);
    }
    await admin(
      "ALTER SYSTEM SET ssl_cert_file = '/etc/seshatlas-tls/server.crt'",
      "ALTER SYSTEM SET ssl_key_file = '/etc/seshatlas-tls/server.key'",
    );
    await sslIs(true);
    fx.port = Number(/:(\d+)\s*$/m.exec((await docker('port', NAME, '5432/tcp')).stdout)?.[1]);
    await applyRoles();
  }, 300_000);

  afterAll(async () => {
    for (const p of procs.splice(0)) p.kill('SIGKILL');
    if (owned) await docker('rm', '-f', '-v', NAME).catch(() => {});
    if (fx.dir) rmSync(fx.dir, { recursive: true, force: true });
  }, 60_000);

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('TLS (a server that takes TLS only)', () => {
    it('require is TLS without a look at the certificate', async () => {
      expect(
        await sslOf({ SESHATLAS_DATABASE_SSL: 'require', SESHATLAS_DATABASE_CA_FILE: '' }),
      ).toBe(true);
    });

    it('verify-full is TLS to the name in the certificate, signed by the CA it was given', async () => {
      expect(await sslOf({})).toBe(true);
      expect(await sslOf({}, 'migrate')).toBe(true);
    });

    it.each([
      [
        'a host that the certificate does not name',
        () => ({
          // the migration login must name the same host, or the settings are refused before any connection
          SESHATLAS_DATABASE_URL: urlOf(APP, '127.0.0.1'),
          SESHATLAS_DATABASE_MIGRATE_URL: urlOf(OWNER, '127.0.0.1', OWNER_PW),
        }),
      ],
      ['another CA', () => ({ SESHATLAS_DATABASE_CA_FILE: fx.otherCa })],
      [
        'no CA file, so the system roots, which do not know this one',
        () => ({ SESHATLAS_DATABASE_CA_FILE: '' }),
      ],
    ])(
      'verify-full refuses %s: a refused start (exit 78) that names the setting',
      async (_why, over) => {
        const message = await refused(over(), StorageGuardError);
        expect(message).toContain('SESHATLAS_DATABASE_CA_FILE');
        expect(message).toMatch(/\(\w+\)/); // the code, and nothing of the driver's text
      },
    );

    it('off is refused by a server that takes TLS only (28000), with the setting named', async () => {
      const message = await refused(
        { SESHATLAS_DATABASE_SSL: 'off', SESHATLAS_DATABASE_CA_FILE: '' },
        StorageUnavailableError,
      );
      expect(message).toContain('28000');
      expect(message).toContain('pg_hba.conf');
    });

    it('the environment cannot weaken it: NODE_TLS_REJECT_UNAUTHORIZED, PGSSLMODE and PGSSLROOTCERT do not count', async () => {
      vi.stubEnv('NODE_TLS_REJECT_UNAUTHORIZED', '0');
      vi.stubEnv('PGSSLMODE', 'disable');
      vi.stubEnv('PGSSLROOTCERT', fx.ca);
      await refused({ SESHATLAS_DATABASE_CA_FILE: fx.otherCa }, StorageGuardError);
      await refused({ SESHATLAS_DATABASE_CA_FILE: '' }, StorageGuardError);
      expect(
        await sslOf({ SESHATLAS_DATABASE_SSL: 'require', SESHATLAS_DATABASE_CA_FILE: '' }),
      ).toBe(true);
    });

    it('require and verify-full refuse a server that offers no TLS, and never fall back to plain', async () => {
      await sslIs(false);
      try {
        for (const mode of ['require', 'verify-full'])
          await refused(
            {
              SESHATLAS_DATABASE_SSL: mode,
              ...(mode === 'require' ? { SESHATLAS_DATABASE_CA_FILE: '' } : {}),
            },
            StorageGuardError,
          );
      } finally {
        await sslIs(true);
      }
      expect(await sslOf({})).toBe(true);
    });

    it('the server process: a certificate it does not trust is exit 78, the setting named, no password, no URL', async () => {
      const server = start({ SESHATLAS_DATABASE_CA_FILE: fx.otherCa });
      expect((await server.exited).code, server.stderr).toBe(78);
      expect(server.stderr).toContain('SESHATLAS_DATABASE_SSL');
      expectNoSecrets(server.stderr + JSON.stringify(server.lines));
      expect(server.lines.some((l) => l.msg === 'listening')).toBe(false);
    }, 120_000);
  });

  describe('the roles', () => {
    it('the job made a login for each, neither of them a superuser, and the database belongs to the owner alone', async () => {
      const flags = await admin(
        `SELECT rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls FROM pg_roles WHERE rolname IN ('${OWNER}', '${APP}') ORDER BY rolname`,
      );
      expect(flags.split('\n')).toEqual([`${APP}|t|f|f|f|f|f`, `${OWNER}|t|f|f|f|f|f`]);
      expect(
        await admin(`SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = '${DB}'`),
      ).toBe(OWNER);
      // PUBLIC lost CONNECT and TEMP (a role of this server that nobody granted anything cannot enter), the app role has CONNECT only
      await admin('CREATE ROLE m11h1a_stranger LOGIN');
      try {
        expect(
          await admin(`SELECT has_database_privilege('m11h1a_stranger', '${DB}', 'CONNECT')`),
        ).toBe('f');
        expect(await admin(`SELECT has_database_privilege('${APP}', '${DB}', 'CONNECT')`)).toBe(
          't',
        );
        expect(
          await admin(
            `SELECT has_database_privilege('${APP}', '${DB}', 'TEMP') OR has_database_privilege('${APP}', '${DB}', 'CREATE')`,
          ),
        ).toBe('f');
      } finally {
        await admin('DROP ROLE m11h1a_stranger');
      }
    });

    it('the server migrates through the owner login and then serves on the runtime login, every session TLS', async () => {
      const { db, error } = await open();
      expect(error).toBeUndefined();
      try {
        expect(
          await admin(
            "SELECT string_agg(DISTINCT tableowner, ',') FROM pg_tables WHERE schemaname IN ('public', 'drizzle')",
          ),
        ).toBe(OWNER);
        expect(
          Number(await admin("SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")),
        ).toBeGreaterThan(40);
        expect(
          await admin("SELECT extowner::regrole FROM pg_extension WHERE extname = 'pg_trgm'"),
        ).toBe(OWNER);
        expect(
          Number(await admin('SELECT count(*) FROM drizzle.__drizzle_migrations')),
        ).toBeGreaterThanOrEqual(2);
        // after the boot: the migration session is gone, what stays (the pool, the lock) is the runtime role, and all of it TLS
        const sessions = await admin(
          `SELECT a.usename, s.ssl FROM pg_stat_activity a JOIN pg_stat_ssl s USING (pid) WHERE a.datname = '${DB}' AND a.application_name LIKE 'seshatlas%' GROUP BY 1, 2`,
        );
        expect(sessions).toBe(`${APP}|t`);
        expect(await db?.rawRows(sql`SELECT current_user AS u`)).toEqual([{ u: APP }]);
      } finally {
        await db?.close();
      }
      expectNoSecrets(logLines.join('\n'));
    });

    describe('the runtime role', () => {
      /** One statement as the runtime role: the SQLSTATE it fails with, or 'ok'. */
      async function as(user: 'runtime' | 'migrate', text: string): Promise<string> {
        const client = new pg.Client(clientConfig(settings(), user));
        client.on('error', () => {});
        await client.connect();
        try {
          await client.query(text);
          return 'ok';
        } catch (e) {
          return String((e as { code?: unknown }).code);
        } finally {
          await client.end().catch(() => {});
        }
      }

      it.each([
        ['CREATE TABLE', 'CREATE TABLE m11h1a_new (id int)'],
        ['CREATE TEMP TABLE', 'CREATE TEMP TABLE m11h1a_tmp (id int)'],
        ['CREATE SCHEMA', 'CREATE SCHEMA m11h1a_schema'],
        ['CREATE EXTENSION', 'CREATE EXTENSION IF NOT EXISTS hstore'],
        ['ALTER TABLE', 'ALTER TABLE users ADD COLUMN m11h1a_extra int'],
        ['DROP TABLE', 'DROP TABLE users'],
        ['DROP EXTENSION', 'DROP EXTENSION pg_trgm'],
        ['TRUNCATE', 'TRUNCATE readings_search'],
        ['CREATE INDEX', 'CREATE INDEX m11h1a_ix ON readings_search (seq)'],
        ['CREATE ROLE', 'CREATE ROLE m11h1a_other'],
        ['ALTER ROLE', `ALTER ROLE ${APP} SUPERUSER`],
        [
          'write to the migration journal',
          "INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('x', 1)",
        ],
      ])('cannot %s (42501)', async (_what, text) => {
        expect(await as('runtime', text)).toBe('42501');
      });

      it('may read and write every table and use every sequence of the diary, the ones of a later migration included', async () => {
        // 0001_search.sql ran after the job, so its two tables are granted by the default privileges of the owner alone
        expect(
          await admin(
            `SELECT string_agg(c.relname, ',' ORDER BY c.relname) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
                AND NOT (has_table_privilege('${APP}', c.oid, 'SELECT') AND has_table_privilege('${APP}', c.oid, 'INSERT')
                         AND has_table_privilege('${APP}', c.oid, 'UPDATE') AND has_table_privilege('${APP}', c.oid, 'DELETE')
                         AND has_table_privilege('${APP}', c.oid, 'MAINTAIN'))`,
          ),
        ).toBe('');
        // and nothing more on a table: not TRUNCATE, not REFERENCES, not TRIGGER; on a sequence USAGE and SELECT, not UPDATE
        expect(
          await admin(
            `SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
                AND (has_table_privilege('${APP}', c.oid, 'TRUNCATE') OR has_table_privilege('${APP}', c.oid, 'REFERENCES')
                     OR has_table_privilege('${APP}', c.oid, 'TRIGGER'))`,
          ),
        ).toBe('0');
        expect(
          await admin(
            `SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname = 'public' AND c.relkind = 'S'
                AND (NOT (has_sequence_privilege('${APP}', c.oid, 'USAGE') AND has_sequence_privilege('${APP}', c.oid, 'SELECT'))
                     OR has_sequence_privilege('${APP}', c.oid, 'UPDATE'))`,
          ),
        ).toBe('0');
        expect(
          await admin(
            "SELECT count(*) FROM pg_class WHERE relname IN ('readings_search', 'entities_search')",
          ),
        ).toBe('2');
        expect(
          await as(
            'runtime',
            'INSERT INTO readings_search (seq, question, context_notes, tags, cards, interpretations, entities, doc) VALUES (7, $$q$$, $$n$$, $$t$$, $$c$$, $$i$$, $$e$$, $$tarot 灯塔项目$$)',
          ),
        ).toBe('ok');
        expect(
          await as(
            'runtime',
            "SELECT seq FROM readings_search WHERE doc ILIKE '%灯塔%' OR doc % 'tarot'",
          ),
        ).toBe('ok');
        expect(await as('runtime', 'UPDATE readings_search SET tags = $$x$$ WHERE seq = 7')).toBe(
          'ok',
        );
        expect(await as('runtime', 'DELETE FROM readings_search WHERE seq = 7')).toBe('ok');
        expect(await as('runtime', 'SELECT hash FROM drizzle.__drizzle_migrations LIMIT 1')).toBe(
          'ok',
        );
      });

      it('may REPACK a table it did not make (MAINTAIN, which a purge needs), and with that still cannot ALTER, DROP or CREATE', async () => {
        expect(await as('runtime', 'REPACK users')).toBe('ok');
        expect(await as('runtime', 'REPACK readings_search')).toBe('ok'); // a table of 0001_search, made after the job
        await admin(`REVOKE MAINTAIN ON users FROM ${APP}`);
        try {
          expect(await as('runtime', 'REPACK users')).toBe('42501'); // it is the grant that does it
        } finally {
          await admin(`GRANT MAINTAIN ON users TO ${APP}`);
        }
        expect(await as('runtime', 'REPACK users')).toBe('ok');
        for (const text of [
          'ALTER TABLE users ADD COLUMN m11h1a_extra int',
          'DROP TABLE users',
          'CREATE TABLE m11h1a_new (id int)',
        ])
          expect(await as('runtime', text)).toBe('42501');
      });

      it('a table that a later migration makes is granted by itself, with its sequence', async () => {
        expect(
          await as('migrate', 'CREATE TABLE m11h1a_later (id serial PRIMARY KEY, v text)'),
        ).toBe('ok');
        try {
          expect(await as('runtime', "INSERT INTO m11h1a_later (v) VALUES ('a')")).toBe('ok'); // nextval needs USAGE on the sequence
          expect(await as('runtime', "UPDATE m11h1a_later SET v = 'b'")).toBe('ok');
          expect(await as('runtime', 'DELETE FROM m11h1a_later')).toBe('ok');
          expect(await as('runtime', 'REPACK m11h1a_later')).toBe('ok'); // MAINTAIN is a default privilege too
          expect(await as('runtime', 'ALTER TABLE m11h1a_later ADD COLUMN w int')).toBe('42501');
        } finally {
          await as('migrate', 'DROP TABLE m11h1a_later');
        }
      });

      it('a table that it lacks a grant on is a refused start that says which grants to give (42501), and starts again once they are given', async () => {
        await admin(`REVOKE SELECT ON users FROM ${APP}`);
        try {
          const { db, error } = await open();
          await db?.close();
          expect(error).toBeInstanceOf(StorageGuardError);
          expect(error?.message).toMatch(/\(42501\)/);
          expect(error?.message).toContain(
            'grant it SELECT, INSERT, UPDATE and DELETE on the tables and USAGE on the sequences',
          );
          expectNoSecrets(error?.message ?? '');
        } finally {
          await admin(`GRANT SELECT ON users TO ${APP}`);
        }
        const again = await open();
        await again.db?.close();
        expect(again.error).toBeUndefined();
      });

      it('cannot apply a migration that is pending: that start is refused and changes nothing, and a start with the migration login applies it', async () => {
        const tablesAndJournal = () =>
          admin(
            "SELECT (SELECT count(*) FROM pg_tables WHERE schemaname = 'public') || '|' || (SELECT count(*) FROM drizzle.__drizzle_migrations)",
          );
        const before = await tablesAndJournal();
        // make 0001_search pending again: its journal row and its two tables (derived data) go
        await admin(
          'DROP TABLE readings_search, entities_search',
          'DELETE FROM drizzle.__drizzle_migrations WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations)',
        );
        const pending = await tablesAndJournal();
        expect(pending).not.toBe(before);
        const { db, error } = await open({ SESHATLAS_DATABASE_MIGRATE_URL: '' });
        await db?.close();
        expect(error, 'a start with the runtime login only cannot migrate').toBeInstanceOf(
          StorageUnavailableError,
        );
        expect(error?.message).toContain('(42501)');
        expect(error?.message).toContain('SESHATLAS_DATABASE_MIGRATE_URL');
        expectNoSecrets(error?.message ?? '');
        expect(await tablesAndJournal()).toBe(pending);
        const migrated = await open();
        await migrated.db?.close();
        expect(migrated.error).toBeUndefined();
        expect(await tablesAndJournal()).toBe(before);
        expect(
          await admin(`SELECT has_table_privilege('${APP}', 'readings_search', 'MAINTAIN')`),
        ).toBe('t');
      });

      it('starts without the migration login on a database that is migrated, because the journal is readable', async () => {
        const { db, error } = await open({ SESHATLAS_DATABASE_MIGRATE_URL: '' });
        expect(error).toBeUndefined();
        expect(await db?.rawRows(sql`SELECT current_user AS u`)).toEqual([{ u: APP }]);
        await db?.close();
      });
    });

    it('the job can run again: it changes the passwords and nothing else, and an empty password changes nothing at all', async () => {
      const before = await admin(
        `SELECT (SELECT count(*) FROM pg_tables WHERE schemaname = 'public') || '|' || (SELECT count(*) FROM drizzle.__drizzle_migrations)`,
      );
      expect(await applyRoles({ app: ROTATED_PW })).toContain(
        'seshatlas_app may read and write its tables',
      );
      try {
        await expect(sslOf({})).rejects.toMatchObject({ code: '28P01' }); // the old password is gone
        expect(await sslOf({ SESHATLAS_DATABASE_PASSWORD: ROTATED_PW })).toBe(true);
      } finally {
        await applyRoles();
      }
      expect(await sslOf({})).toBe(true);
      await expect(applyRoles({ owner: '' })).rejects.toMatchObject({
        stderr: expect.stringContaining('database_owner_password'),
      });
      expect(await sslOf({}, 'migrate')).toBe(true); // the owner login is as it was
      expect(
        await admin(
          `SELECT (SELECT count(*) FROM pg_tables WHERE schemaname = 'public') || '|' || (SELECT count(*) FROM drizzle.__drizzle_migrations)`,
        ),
      ).toBe(before);
    });
  });

  describe('the server process on the runtime role, over TLS', () => {
    it('boots (the migrations went through the owner login), serves, makes the first account, and holds no owner session', async () => {
      const server = start();
      const port = await server.listening();
      const api = new Api(`http://127.0.0.1:${port}`);
      expect((await api.call('GET', '/readyz')).status).toBe(200);
      await api.call('GET', '/api/session');
      const setup = await api.call('POST', '/api/setup', {
        name: 'Roles',
        passphrase: 'a passphrase that is long enough for the test',
        tz: 'Asia/Kuala_Lumpur',
        ui_locale: 'en',
        setup_code: 'setup-code-0123456789',
      });
      expect(setup.status, JSON.stringify(setup.data)).toBe(201);
      expect((await api.call('GET', '/api/readings')).status).toBe(200);
      // a write that reaches the search tables (made by the 0001 migration after the roles job), then a text search for it
      const saved = await api.call<{ reading: { id: string } }>('POST', '/api/readings', {
        kind: 'reading',
        method: 'tarot',
        occurred_at: '2026-10-31T17:48:00+08:00',
        tz: 'Asia/Kuala_Lumpur',
        question: 'Does the lighthouse keep its light on the runtime role?',
        deck_ref: 'rws-1909@1.0.0',
        spread_ref: 'three-card@1.0.0',
        tags: ['roles'],
        placements: [
          { role: 'position', position_key: 'p1', card_ref: 'rws-1909/pentacles-08', sequence: 1 },
          { role: 'position', position_key: 'p2', card_ref: 'rws-1909/swords-02', sequence: 2 },
          { role: 'position', position_key: 'p3', card_ref: 'rws-1909/major-18', sequence: 3 },
        ],
      });
      expect(saved.status, JSON.stringify(saved.data)).toBe(201);
      const found = await api.call<{ readings: { items: { id: string }[] } }>(
        'GET',
        '/api/search?q=lighthouse',
      );
      expect(found.status, JSON.stringify(found.data)).toBe(200);
      expect(found.data?.readings.items.map((r) => r.id)).toEqual([saved.data?.reading.id]);
      // the sessions of the diary: the runtime role, over TLS, none of the owner's (the migration login was closed after the migrations)
      expect(
        await admin(
          `SELECT a.usename, s.ssl FROM pg_stat_activity a JOIN pg_stat_ssl s USING (pid) WHERE a.datname = '${DB}' AND a.application_name LIKE 'seshatlas%' GROUP BY 1, 2`,
        ),
      ).toBe(`${APP}|t`);
      expect(await admin(`SELECT count(*) FROM users`)).toBe('1');
      expect(await server.stop()).toEqual({ code: 0 });
      expectNoSecrets(server.stderr + JSON.stringify(server.lines));
    }, 240_000);
  });

  describe('the roles job and the passwords', () => {
    /** The log of the server, as `docker logs` shows it (the image writes no log file), as lines. */
    const serverLog = async () => {
      const { stdout, stderr } = await docker('logs', NAME);
      return `${stdout}${stderr}`.split('\n').filter((line) => line !== '');
    };
    const mentions = (lines: string[], ...needles: string[]) =>
      lines.filter((l) => needles.some((n) => l.includes(n))).length;
    /** The lines the server wrote after `before` was taken, once `times` of them have `until` (the log reaches `docker logs` a moment late). */
    async function logSince(before: string[], until: string, times = 1): Promise<string[]> {
      for (let i = 0; ; i++) {
        const added = (await serverLog()).slice(before.length);
        if (mentions(added, until) >= times || i > 50) return added;
        await sleep(100);
      }
    }
    /** What a person with the password of the diary's superuser can use to hold a row: one session, a transaction that is not ended. */
    async function holdOwnerRole(): Promise<() => Promise<void>> {
      const child = spawn(
        'docker',
        ['exec', '-i', NAME, 'psql', '-X', '-h', '127.0.0.1', '-U', 'postgres', '-d', DB],
        { stdio: ['pipe', 'ignore', 'ignore'] },
      );
      procs.push(child);
      child.stdin.write(`BEGIN;\nALTER ROLE ${OWNER} CONNECTION LIMIT 5;\n`);
      for (let i = 0; ; i++) {
        const held = await admin(
          `SELECT count(*) FROM pg_stat_activity WHERE state = 'idle in transaction' AND query LIKE 'ALTER ROLE ${OWNER} CONNECTION LIMIT 5%'`,
        );
        if (held === '1') break;
        if (i > 100) throw new Error('the second session did not take the lock');
        await sleep(100);
      }
      return async () => {
        if (child.exitCode !== null) return;
        child.stdin.write('ROLLBACK;\n');
        child.stdin.end();
        await new Promise((resolve) => child.once('close', resolve));
      };
    }
    /** The job as a process of its own: its exit code and everything it printed, when it ends. */
    function jobProcess(args: string[]): Promise<{ code: number | null; out: string }> {
      const child = spawn('docker', args);
      procs.push(child);
      let out = '';
      const take = (d: Buffer) => {
        out += d;
      };
      child.stdout.on('data', take);
      child.stderr.on('data', take);
      return new Promise((resolve) => child.once('close', (code) => resolve({ code, out })));
    }

    it('reads /run/secrets when SECRETS_DIR is not set (the compose service sets none), and drops the line ends of the files, as the server does', async () => {
      await stageSecrets({ owner: `${OWNER_PW}\r\n`, app: `${APP_PW}\n\n` }, '/run/secrets');
      try {
        const { stdout, stderr } = await docker(...jobArgs({}));
        expect(`${stdout}${stderr}`).toContain('seshatlas_app may read and write its tables');
      } finally {
        await docker('exec', NAME, 'rm', '-rf', '/run/secrets').catch(() => {});
      }
      expect(await sslOf({})).toBe(true);
      expect(await sslOf({}, 'migrate')).toBe(true);
    });

    it('gives no password to any process while it waits for a lock, and the server log holds none of its statements when the wait is cancelled', async () => {
      const CONTROL_PW = 'control-pw-that-the-log-is-expected-to-show';
      const release = await holdOwnerRole();
      const target = await stageSecrets();
      try {
        // the control: at the defaults of the server (log_lock_waits on, log_min_error_statement error) a statement that waits and
        // is cancelled is written to the log with its text, password included: that is what the job has to keep from happening
        await expect(
          admin(`SET lock_timeout = '3s'`, `ALTER ROLE ${OWNER} PASSWORD '${CONTROL_PW}'`),
        ).rejects.toThrow(/lock timeout/);
        // (twice: the line that says it still waits, and the line of the cancellation, each followed by the statement)
        const logged = await logSince([], CONTROL_PW, 2);
        expect(mentions(logged, CONTROL_PW)).toBe(2);
        expect(mentions(logged, 'still waiting for ShareLock')).toBeGreaterThan(0);
        const before = await serverLog();

        const job = jobProcess(jobArgs({ SECRETS_DIR: target, PGOPTIONS: '-c lock_timeout=6s' }));
        for (
          let i = 0;
          (await admin('SELECT count(*) FROM pg_locks WHERE NOT granted')) === '0';
          i++
        ) {
          if (i > 150) throw new Error('the job did not wait for the lock');
          await sleep(100);
        }
        // the job is waiting now: its psql is in the process list, and nothing in it is a password
        const top = (await docker('top', NAME)).stdout.split('\n');
        expect(mentions(top, 'roles.sql')).toBe(1);
        expect(mentions(top, ...SECRETS)).toBe(0);
        // nor does the statement view of the server show the statement that waits
        expect(
          await admin(
            `SELECT state || '|' || query FROM pg_stat_activity WHERE pid IN (SELECT pid FROM pg_locks WHERE NOT granted)`,
          ),
        ).toBe('disabled|');

        const { code, out } = await job;
        expect(code).not.toBe(0);
        expect(out).toContain('lock timeout');
        expectNoSecrets(out);
        const added = await logSince(before, 'canceling statement due to lock timeout');
        expect(mentions(added, 'canceling statement due to lock timeout')).toBe(1); // the server did see the job's statement fail
        expect(mentions(added, 'still waiting', 'ALTER ROLE', 'STATEMENT:', ...ALL_PWS)).toBe(0);
      } finally {
        await release();
        await docker('exec', NAME, 'rm', '-rf', target).catch(() => {});
      }
      expect(await applyRoles()).toContain('seshatlas_app may read and write its tables');
    });

    it('a server that logs every statement and dumps every parse tree has none of the passwords in its log, from the job or from an administrator it refuses', async () => {
      const CONTROL_PW = 'control-pw-of-a-server-that-logs-it-all';
      const noisy = {
        log_statement: "'all'",
        log_min_duration_statement: '0',
        log_min_duration_sample: '0',
        log_statement_sample_rate: '1',
        log_transaction_sample_rate: '1',
        log_duration: 'on',
        debug_print_parse: 'on',
        debug_print_raw_parse: 'on',
        debug_print_rewritten: 'on',
        debug_print_plan: 'on',
      };
      const logging = async (value: string) => {
        await admin('SELECT pg_reload_conf()');
        for (let i = 0; i < 50 && (await admin('SHOW log_statement')) !== value; i++)
          await sleep(100);
      };
      await admin(
        'CREATE ROLE m11h1a_delegate LOGIN CREATEROLE',
        `GRANT CONNECT ON DATABASE ${DB} TO m11h1a_delegate`,
        ...Object.entries(noisy).map(([name, value]) => `ALTER SYSTEM SET ${name} = ${value}`),
      );
      try {
        await logging('all');
        // the control: this server does write the text of a statement that carries a password
        const start = await serverLog();
        await admin(`CREATE ROLE m11h1a_control LOGIN PASSWORD '${CONTROL_PW}'`);
        expect(mentions(await logSince(start, CONTROL_PW), CONTROL_PW)).toBeGreaterThan(0);

        const before = await serverLog();
        expect(await applyRoles()).toContain('may read and write its tables');
        const added = await logSince(before, 'SET log_min_error_statement');
        // the job was logged up to its first statements, which switch that off for its session, and not after them
        expect(mentions(added, 'SET log_min_error_statement')).toBeGreaterThan(0);
        expect(mentions(added, 'no_password', 'ALTER ROLE', ...ALL_PWS)).toBe(0);

        // an administrator that may not set those parameters is refused at the first one, before a password is sent
        const beforeRefused = await serverLog();
        await expect(applyRoles({}, { PGUSER: 'm11h1a_delegate' })).rejects.toMatchObject({
          stderr: expect.stringContaining('permission denied to set parameter'),
        });
        const refused = await logSince(beforeRefused, 'permission denied to set parameter');
        expect(mentions(refused, 'permission denied to set parameter')).toBeGreaterThan(0);
        expect(mentions(refused, 'no_password', 'ALTER ROLE', ...ALL_PWS)).toBe(0);
      } finally {
        await admin(...Object.keys(noisy).map((name) => `ALTER SYSTEM RESET ${name}`));
        await logging('none');
        await admin(
          'DROP ROLE IF EXISTS m11h1a_control',
          `REVOKE CONNECT ON DATABASE ${DB} FROM m11h1a_delegate`,
          'DROP ROLE m11h1a_delegate',
        );
      }
    });

    it('a crash of the backend that waits for the lock writes no statement of the job to the log (control: a plain ALTER ROLE is written there)', async () => {
      const CONTROL_PW = 'control-pw-of-a-backend-that-crashed';
      const target = await stageSecrets();
      /** Holds the owner role, runs `waiter` until it waits for it, kills that backend (SIGKILL), waits for the server to recover. */
      const crashed = async (waiter: () => Promise<unknown>) => {
        const before = await serverLog();
        const release = await holdOwnerRole();
        const ended = waiter().catch(() => {});
        for (
          let i = 0;
          (await admin('SELECT count(*) FROM pg_locks WHERE NOT granted')) === '0';
          i++
        ) {
          if (i > 150) throw new Error('nothing waited for the lock');
          await sleep(100);
        }
        const pid = await admin('SELECT pid FROM pg_locks WHERE NOT granted LIMIT 1');
        await docker('exec', NAME, 'kill', '-9', pid);
        await ended;
        await release();
        for (let i = 0; ; i++) {
          if (
            await admin('SELECT 1').then(
              (v) => v === '1',
              () => false,
            )
          )
            break;
          if (i > 300) throw new Error('the server did not recover from the crash');
          await sleep(200);
        }
        return logSince(before, 'terminated by signal 9');
      };
      try {
        const control = await crashed(() => admin(`ALTER ROLE ${OWNER} PASSWORD '${CONTROL_PW}'`));
        expect(mentions(control, 'Failed process was running', CONTROL_PW)).toBeGreaterThan(0);

        const job = await crashed(() => jobProcess(jobArgs({ SECRETS_DIR: target })));
        expect(mentions(job, 'terminated by signal 9')).toBeGreaterThan(0);
        expect(mentions(job, 'Failed process was running', 'ALTER ROLE', ...ALL_PWS)).toBe(0);
      } finally {
        await docker('exec', NAME, 'rm', '-rf', target).catch(() => {});
      }
      expect(await applyRoles()).toContain('seshatlas_app may read and write its tables');
    });

    it('after all of it, none of the passwords is in the log of the server', async () => {
      expect(mentions(await serverLog(), ...ALL_PWS)).toBe(0);
    });
  });
});
