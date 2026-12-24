// Starts a real Seshatlas server (production mode, serving the web build) on a free localhost port
// with its own throwaway data directory. One per test: nothing is shared, so tests run in parallel.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REPO, WEB_BUILD } from './paths.js';
import { adminUrl, databaseName, databaseUrl, dropDatabase, ensureDatabase } from './pg.js';

/** Operator-chosen setup code (SESHATLAS_SETUP_TOKEN, ADR-0014): the production path, not a bypass. */
export const SETUP_CODE = 'e2e-setup-code-0001';
/** Throwaway; never a real secret. */
const SESSION_SECRET = 'e2e-session-secret-not-for-production-use';

export interface Server {
  url: string;
  dataDir: string;
  /** The PostgreSQL database of this server (E2E_PG=1, `harness/pg.ts`); null on SQLite. */
  database: string | null;
  /** Every line the server printed (pino JSON), for failure reports. */
  logs: string[];
  stop(): Promise<void>;
}

/** What the `listening` line says about storage (`apps/server/src/main.ts`): SQLite, or PostgreSQL and the database. */
type Storage = { backend?: string; database?: string };

const tsxCli = createRequire(import.meta.url).resolve('tsx/cli');
const LIFELINE = new URL('./lifeline.mjs', import.meta.url).href;

export async function newDataDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'seshatlas-e2e-'));
}

export async function startServer(
  opts: { dataDir?: string; env?: Record<string, string> } = {},
): Promise<Server> {
  const dataDir = opts.dataDir ?? (await newDataDir());
  // E2E_PG=1: the server's own database, made before its first start (one that exists is reused: a restart on the same directory).
  const database = adminUrl() === null ? null : databaseName(dataDir);
  if (database !== null) await ensureDatabase(dataDir);
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? '',
    HOME: process.env.HOME ?? '',
    SESHATLAS_ENV: 'production',
    SESHATLAS_HOST: '127.0.0.1',
    SESHATLAS_PORT: '0',
    SESHATLAS_DATA_DIR: dataDir,
    SESHATLAS_SESSION_SECRET: SESSION_SECRET,
    SESHATLAS_SETUP_TOKEN: SETUP_CODE,
    SESHATLAS_WEB_DIR: WEB_BUILD,
    SESHATLAS_LOG_LEVEL: 'info',
    // M9: the key a client's contact is encrypted with (32 bytes, base64). Throwaway and fixed, built from a literal (no randomness
    // in tests, scripts/check-no-randomness); a test that needs a server without a key passes `SESHATLAS_FIELD_KEY: ''` via `serverEnv`.
    SESHATLAS_FIELD_KEY: Buffer.from('seshatlas-e2e-field-key-0001'.padEnd(32, 'x')).toString(
      'base64',
    ),
    ...(database === null ? {} : { SESHATLAS_DATABASE_URL: databaseUrl(dataDir) }),
    ...opts.env,
  };
  const child = spawn(process.execPath, [tsxCli, '--import', LIFELINE, 'src/main.ts'], {
    cwd: join(REPO, 'apps/server'),
    env,
    stdio: ['pipe', 'pipe', 'pipe'], // stdin is the lifeline: never written to, closed by the system when this process ends
  });
  const logs: string[] = [];
  const seen: { storage: Storage | undefined } = { storage: undefined }; // set from the callback below
  const port = await new Promise<number>((resolve, reject) => {
    let buf = '';
    const onData = (chunk: Buffer) => {
      buf += chunk.toString('utf8');
      let nl = buf.indexOf('\n');
      while (nl >= 0) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        logs.push(line);
        try {
          const entry = JSON.parse(line) as { msg?: string; port?: number; storage?: Storage };
          if (entry.msg === 'listening' && typeof entry.port === 'number') {
            seen.storage = entry.storage;
            resolve(entry.port);
          }
        } catch {
          // not JSON (a stack trace on stderr): kept in logs
        }
        nl = buf.indexOf('\n');
      }
    };
    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);
    child.once('exit', (code) =>
      reject(new Error(`server exited (${code}) before listening:\n${logs.join('\n')}`)),
    );
  });
  const server = {
    url: `http://127.0.0.1:${port}`,
    dataDir,
    database,
    logs,
    stop: () => stop(child),
  };
  // Under E2E_PG=1 every spec of the list relies on this: a server that quietly fell back to SQLite would make the run a false green.
  if (
    database !== null &&
    (seen.storage?.backend !== 'postgres' || seen.storage.database !== database)
  ) {
    await server.stop();
    throw new Error(
      `E2E_PG=1 but the server did not start on its PostgreSQL database ${database} (it reports: ${seen.storage?.backend ?? 'no storage'})`,
    );
  }
  return server;
}

function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    child.once('exit', () => resolve());
    child.kill('SIGTERM');
  });
}

/** Removes a data directory and, under E2E_PG=1, the database of that directory: a test that failed keeps both, never called for it. */
export async function removeDir(dir: string): Promise<void> {
  try {
    await dropDatabase(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Runs `seshatctl <args>` from source (packages/cli), as an operator would. Throws on a non-zero exit. */
export function seshatctl(args: string[], dataDir: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [tsxCli, 'src/main.ts', ...args, '--data-dir', dataDir], {
      cwd: join(REPO, 'packages/cli'),
      env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    child.stdout?.on('data', (c: Buffer) => {
      out += c.toString('utf8');
    });
    child.stderr?.on('data', (c: Buffer) => {
      out += c.toString('utf8');
    });
    child.once('exit', (code) =>
      code === 0
        ? resolve(out)
        : reject(new Error(`seshatctl ${args.join(' ')} exited ${code}:\n${out}`)),
    );
  });
}

/** Runs `seshatctl <args>` without a data directory (for commands that do not open one, like `backup decrypt`). */
export function seshatctlRaw(args: string[], env: Record<string, string> = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [tsxCli, 'src/main.ts', ...args], {
      cwd: join(REPO, 'packages/cli'),
      env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    for (const stream of [child.stdout, child.stderr])
      stream?.on('data', (c: Buffer) => {
        out += c.toString('utf8');
      });
    child.once('exit', (code) =>
      code === 0
        ? resolve(out)
        : reject(new Error(`seshatctl ${args.join(' ')} exited ${code}:\n${out}`)),
    );
  });
}
