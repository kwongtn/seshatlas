#!/usr/bin/env node
// A throwaway PostgreSQL 19 for the test suites and for development (M11; ADR-0142; docs/ideas/m11-postgres.md 6.4).
//   corepack pnpm pg:up | pg:down | pg:status | pg:psql [psql args] | pg:url | pg:reset
//   node scripts/pg.mjs <up|down|status|psql|url|reset>
// One container, `seshatlas-pg-test`, image `postgres:19` (the major only), published ONLY on 127.0.0.1:55433
// (SESHATLAS_PG_PORT overrides it). Progress goes to stderr and the URL to stdout, so `url=$(corepack pnpm -s pg:up)` works.
//
// TEST ONLY. Everything below that trades safety for speed (data on tmpfs, fsync=off, synchronous_commit=off,
// full_page_writes=off, max_connections=200) must never reach a database that holds a diary, and the password is a
// throwaway written down on purpose: the server listens on loopback and its data lives in RAM. Operators use
// deploy/docker-compose.postgres.yml, which has none of this.
//
// The container needs `docker` on a reachable daemon (kiri on this Mac; the `kiri` context is the active one).
// Only the pure helpers are unit-tested (scripts/pg.test.ts); Docker itself is exercised by running the script.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import net from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

export const CONTAINER = 'seshatlas-pg-test';
export const IMAGE = 'postgres:19';
export const DEFAULT_PORT = 55433;
export const DB_USER = 'seshatlas';
export const DB_PASSWORD = 'seshatlas-test';
export const DB_NAME = 'postgres';
// Text compares in byte order, like SQLite's BINARY. 19 has no `lc_collate` setting any more: read pg_database.
// datcollate and datctype keep the image's libc locale (en_US.utf8); the builtin provider never consults them
// (checked: the same results with libc `C`), so they are left alone.
export const INITDB_ARGS = '--locale-provider=builtin --builtin-locale=C.UTF-8 --encoding=UTF8';
export const SERVER_SETTINGS = [
  'fsync=off',
  'synchronous_commit=off',
  'full_page_writes=off',
  'max_connections=200',
];
// The 18+ images keep PGDATA in /var/lib/postgresql/<major>/docker and declare /var/lib/postgresql as the volume,
// so that is the directory to put on tmpfs (mounting .../data would leave the data on the container layer).
export const DATA_MOUNT = '/var/lib/postgresql';
export const COMMANDS = ['up', 'down', 'status', 'psql', 'url', 'reset'];
export const LABEL = 'seshatlas.pg-test';
export const READY_TIMEOUT_MS = 60_000;

/** A failure with a plain message; `exitCode` is 2 for a wrong command line and 1 for everything else. */
export class PgError extends Error {
  constructor(message, exitCode = 1) {
    super(message);
    this.exitCode = exitCode;
  }
}

export function usage() {
  return `Usage: node scripts/pg.mjs <command>      (or: corepack pnpm pg:<command>)
  up       create or start the test PostgreSQL 19 container, wait until it answers, print its URL
  down     remove the container (its data lives in RAM and goes with it)
  status   report the container's state; exit code 0 only when it is up and answering
  psql     run psql inside the container, for example: corepack pnpm pg:psql -c 'select 1'
  url      print the connection URL (the test harness exports it as SESHATLAS_TEST_DATABASE_URL)
  reset    drop every database except postgres, template0 and template1
SESHATLAS_PG_PORT picks the port published on 127.0.0.1 (default ${DEFAULT_PORT}; 55440-55442 belong to the build agents).`;
}

export function parsePort(raw) {
  if (raw === undefined || raw === '') return DEFAULT_PORT;
  const port = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
  if (!(port >= 1 && port <= 65535))
    throw new PgError(`SESHATLAS_PG_PORT must be a port number from 1 to 65535, got "${raw}".`, 2);
  return port;
}

/** `{ command, args, port }`; throws PgError (usage text included) on anything it does not understand. */
export function parseArgs(argv, env = {}) {
  const [command, ...rest] = argv;
  if (command === undefined || ['help', '--help', '-h'].includes(command))
    return { command: 'help', args: [], port: DEFAULT_PORT };
  if (!COMMANDS.includes(command))
    throw new PgError(`Unknown command "${command}".\n${usage()}`, 2);
  const port = parsePort(env.SESHATLAS_PG_PORT);
  // `pnpm pg:psql -- -c 'select 1'` may reach us with the separator; psql would take what follows it as a database name.
  const args = command === 'psql' && rest[0] === '--' ? rest.slice(1) : rest;
  if (command !== 'psql' && args.length > 0)
    throw new PgError(`"${command}" takes no arguments (got: ${args.join(' ')}).\n${usage()}`, 2);
  return { command, args, port };
}

export const buildUrl = (port = DEFAULT_PORT) =>
  `postgres://${DB_USER}:${DB_PASSWORD}@127.0.0.1:${port}/${DB_NAME}`;

/** The `docker run` that creates the container. Loopback only, data on tmpfs, the test-only settings as `-c`. */
export function runArgs(port = DEFAULT_PORT) {
  return [
    'run',
    '-d',
    '--name',
    CONTAINER,
    '--label',
    `${LABEL}=1`,
    '-p',
    `127.0.0.1:${port}:5432`,
    '--shm-size',
    '256m',
    '--tmpfs',
    `${DATA_MOUNT}:rw,size=2g,mode=1777`,
    '-e',
    `POSTGRES_USER=${DB_USER}`,
    '-e',
    `POSTGRES_PASSWORD=${DB_PASSWORD}`,
    '-e',
    `POSTGRES_DB=${DB_NAME}`,
    '-e',
    `POSTGRES_INITDB_ARGS=${INITDB_ARGS}`,
    IMAGE,
    ...SERVER_SETTINGS.flatMap((setting) => ['-c', setting]),
  ];
}

// DROP DATABASE refuses a template, so a harness template (IS_TEMPLATE true) is demoted first. \gexec runs each row.
export const RESET_SQL = `select format('alter database %I is_template false', datname) from pg_database where datistemplate and datname not in ('template0', 'template1') \\gexec
select format('drop database %I with (force)', datname) from pg_database where datname not in ('postgres', 'template0', 'template1') \\gexec
`;
export const LIST_USER_DATABASES_SQL =
  "select datname from pg_database where datname not in ('postgres', 'template0', 'template1') order by datname";

// The first line of docker's output without its own "docker: Error response from daemon:" lead-in.
const firstLine = (output) =>
  (output ?? '')
    .split('\n')
    .map((line) =>
      line
        .trim()
        .replace(/^docker:\s*/, '')
        .replace(/^Error response from daemon:\s*/, ''),
    )
    .find(Boolean) ?? '';

export const MESSAGES = {
  noDocker:
    'The `docker` command was not found on your PATH. Install kiri (the container runtime this project uses) or another Docker-compatible runtime, then run this again.',
  daemonDown: (output) =>
    `The Docker daemon is not reachable. Start kiri, then check that \`docker context ls\` marks the \`kiri\` context as active (\`docker context use kiri\`).\n  docker said: ${firstLine(output)}`,
  portTaken: (port, output) =>
    `Port ${port} on 127.0.0.1 is already taken (docker said: ${firstLine(output)}). Free it, or pick another one with SESHATLAS_PG_PORT, for example SESHATLAS_PG_PORT=${port + 1} (avoid 55440-55442, the build agents use them).`,
  portMismatch: (have, want) =>
    `The container ${CONTAINER} already exists and publishes port ${have}, but SESHATLAS_PG_PORT asks for ${want}. Run \`corepack pnpm pg:down\` first, or use SESHATLAS_PG_PORT=${have}.`,
  notOurs: `A container named ${CONTAINER} exists but this script did not create it (no ${LABEL} label). Remove or rename it yourself; the script leaves it alone.`,
  pullFailed: `Could not pull ${IMAGE}. Check the network (and kiri's proxy settings), then run this again.`,
  notRunning: `${CONTAINER} is not running. Start it with: corepack pnpm pg:up`,
  timeout: (seconds, logs) =>
    `PostgreSQL did not answer within ${seconds} s. Last lines of its log:\n${logs}\nTry \`corepack pnpm pg:down\` and \`corepack pnpm pg:up\`; \`docker logs ${CONTAINER}\` has the rest.`,
  stopped: (code, logs) =>
    `${CONTAINER} stopped while starting (exit code ${code}). Last lines of its log:\n${logs}`,
};

/** Docker's own error text for a failed run or start, turned into advice; null when we have nothing better to say. */
export function explainDockerFailure(output, port = DEFAULT_PORT) {
  if (/port is already allocated|address already in use|ports are not available/i.test(output))
    return MESSAGES.portTaken(port, output);
  if (
    /pull access denied|manifest unknown|failed to resolve reference|no such host|i\/o timeout/i.test(
      output,
    )
  )
    return MESSAGES.pullFailed;
  return null;
}

/** The fields of `docker inspect` this script cares about. */
export function parseContainer(json) {
  const [c] = JSON.parse(json);
  return {
    status: c.State?.Status,
    exitCode: c.State?.ExitCode,
    port: Number(c.HostConfig?.PortBindings?.['5432/tcp']?.[0]?.HostPort) || null,
    ours: c.Config?.Labels?.[LABEL] === '1',
  };
}

/**
 * True when something on host:port answers like PostgreSQL: send the 8-byte SSLRequest and wait for its one-byte
 * reply, `S` or `N`. A bare TCP connect can succeed with nothing behind it (some runtimes' port forwarders accept
 * first and hang up later), so it is not evidence.
 */
export function probePostgres(port, host = '127.0.0.1', timeoutMs = 2000) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.once('error', () => done(false));
    socket.once('close', () => done(false));
    socket.once('connect', () => socket.write(Buffer.from([0, 0, 0, 8, 0x04, 0xd2, 0x16, 0x2f])));
    socket.once('data', (data) => done(data[0] === 0x53 || data[0] === 0x4e));
  });
}

// ---- Docker, below this line (not unit-tested) ----

const log = (message) => console.error(message);
const docker = (args, options = {}) => spawnSync('docker', args, { encoding: 'utf8', ...options });
const text = (result) => `${result.stderr ?? ''}${result.stdout ?? ''}`.trim();
// `docker exec` only passes stdin on to the command with -i; without it psql reads an empty script and succeeds.
const inContainer = (args, options) =>
  docker(['exec', ...(options?.input === undefined ? [] : ['-i']), CONTAINER, ...args], options);

function ensureDocker() {
  const result = docker(['info', '--format', '{{.ServerVersion}}']);
  if (result.error?.code === 'ENOENT') throw new PgError(MESSAGES.noDocker);
  if (result.error) throw new PgError(`Could not run docker: ${result.error.message}`);
  if (result.status !== 0) throw new PgError(MESSAGES.daemonDown(text(result)));
}

/** null when there is no container of that name; refuses one this script did not create. */
function findContainer() {
  const result = docker(['inspect', '--type', 'container', CONTAINER]);
  if (result.status !== 0) {
    if (/no such (object|container)/i.test(text(result))) return null;
    throw new PgError(`docker inspect failed:\n${text(result)}`);
  }
  const container = parseContainer(result.stdout);
  if (!container.ours) throw new PgError(MESSAGES.notOurs);
  return container;
}

const logTail = () => text(docker(['logs', '--tail', '20', CONTAINER]));

/** pg_isready over TCP (the init-time server only listens on the socket) and a real query, both inside the container. */
function answers() {
  const target = ['-h', '127.0.0.1', '-U', DB_USER, '-d', DB_NAME];
  if (inContainer(['pg_isready', ...target]).status !== 0) return false;
  const query = inContainer(['psql', ...target, '-Atqc', 'select 1']);
  return query.status === 0 && query.stdout.trim() === '1';
}

async function waitReady(port) {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  for (;;) {
    const container = findContainer();
    if (container?.status !== 'running')
      throw new PgError(MESSAGES.stopped(container?.exitCode ?? '?', logTail()));
    if (answers() && (await probePostgres(port))) return;
    if (Date.now() > deadline)
      throw new PgError(MESSAGES.timeout(READY_TIMEOUT_MS / 1000, logTail()));
    await sleep(500);
  }
}

function ensureImage() {
  if (docker(['image', 'inspect', IMAGE]).status === 0) return;
  log(`Pulling ${IMAGE} (first run only)...`);
  // Progress to our stderr, so stdout stays clean for the URL.
  if (docker(['pull', IMAGE], { stdio: ['ignore', 2, 2] }).status !== 0)
    throw new PgError(MESSAGES.pullFailed);
}

/** true when this call created the container; false when another `up` created it first. */
function createContainer(port) {
  ensureImage();
  const result = docker(runArgs(port));
  if (result.status === 0) return true;
  if (/container name .* is already in use/i.test(text(result))) return false;
  // A failed start (the port) leaves an Exited container behind; it holds nothing, so it goes.
  docker(['rm', '-f', '-v', CONTAINER]);
  throw new PgError(
    explainDockerFailure(text(result), port) ?? `docker run failed:\n${text(result)}`,
  );
}

async function up(port) {
  let container = findContainer();
  let created = false;
  let restarted = false;
  if (!container) {
    created = createContainer(port);
    container = findContainer();
  }
  if (container.port !== port) throw new PgError(MESSAGES.portMismatch(container.port, port));
  if (!created && container.status === 'paused') {
    docker(['unpause', CONTAINER]);
  } else if (!created && container.status !== 'running') {
    const result = docker(['start', CONTAINER]);
    if (result.status !== 0)
      throw new PgError(
        explainDockerFailure(text(result), port) ?? `docker start failed:\n${text(result)}`,
      );
    restarted = true;
  } else if (!created) {
    log(`${CONTAINER} is already running.`);
  }
  await waitReady(port);
  log(`${CONTAINER} is ready on 127.0.0.1:${port}.`);
  if (restarted)
    log(
      'It had stopped, and its data lives in RAM: this is a new, empty cluster (only the postgres database).',
    );
  console.log(buildUrl(port));
  return 0;
}

function down() {
  if (!findContainer()) {
    log(`No ${CONTAINER} container; nothing to remove.`);
    return 0;
  }
  const result = docker(['rm', '-f', '-v', CONTAINER]);
  if (result.status !== 0) throw new PgError(`docker rm failed:\n${text(result)}`);
  log(`Removed ${CONTAINER}; its data went with it.`);
  return 0;
}

async function status() {
  const container = findContainer();
  if (!container) {
    console.log(`${CONTAINER}: not created. Start it with: corepack pnpm pg:up`);
    return 1;
  }
  if (container.status !== 'running') {
    console.log(
      `${CONTAINER}: ${container.status} (exit code ${container.exitCode}). Its data lived in RAM and is gone; \`corepack pnpm pg:up\` starts a new cluster.`,
    );
    return 1;
  }
  const port = container.port;
  if (!answers() || !(await probePostgres(port))) {
    console.log(
      `${CONTAINER}: running but not answering yet on 127.0.0.1:${port}. Check: docker logs ${CONTAINER}`,
    );
    return 1;
  }
  const sep = '\u001f';
  const info = inContainer([
    'psql',
    '-U',
    DB_USER,
    '-d',
    DB_NAME,
    '-AtF',
    sep,
    '-c',
    `select current_setting('server_version'),
       (select case datlocprovider when 'b' then 'builtin' when 'i' then 'icu' else 'libc' end || ' ' || coalesce(datlocale, datcollate)
          from pg_database where datname = current_database()),
       coalesce((select default_version from pg_available_extensions where name = 'pg_trgm'), 'missing'),
       coalesce((select string_agg(datname, ', ' order by datname) from pg_database where datname not in ('postgres', 'template0', 'template1')), '')`,
  ]);
  const [version, locale, trgm, databases] = info.stdout.trim().split(sep);
  console.log(`${CONTAINER}: running and answering
  server     PostgreSQL ${version}
  url        ${buildUrl(port)}
  locale     ${locale} (text compares in byte order, like SQLite)
  pg_trgm    ${trgm} available (CREATE EXTENSION pg_trgm in the database that needs it)
  databases  ${databases ? `postgres, ${databases}` : 'postgres'}
  data       RAM (tmpfs): gone on \`pg:down\` and on a stop`);
  return 0;
}

function psql(args) {
  const container = findContainer();
  if (container?.status !== 'running') throw new PgError(MESSAGES.notRunning);
  const tty = process.stdin.isTTY && process.stdout.isTTY;
  const result = docker(
    [
      'exec',
      '-i',
      ...(tty ? ['-t'] : []),
      '-e',
      `PGUSER=${DB_USER}`,
      '-e',
      `PGDATABASE=${DB_NAME}`,
      CONTAINER,
      'psql',
      ...args,
    ],
    { stdio: 'inherit' },
  );
  return result.status ?? 1;
}

function reset() {
  const container = findContainer();
  if (container?.status !== 'running') throw new PgError(MESSAGES.notRunning);
  const target = ['-U', DB_USER, '-d', DB_NAME];
  const userDatabases = () => {
    const listed = inContainer(['psql', ...target, '-Atc', LIST_USER_DATABASES_SQL]);
    if (listed.status !== 0) throw new PgError(`Could not list the databases:\n${text(listed)}`);
    return listed.stdout.split('\n').filter(Boolean);
  };
  const names = userDatabases();
  if (names.length === 0) {
    log('Nothing to drop: only the system databases and postgres exist.');
    return 0;
  }
  const dropped = inContainer(['psql', ...target, '-q', '-v', 'ON_ERROR_STOP=1', '-f', '-'], {
    input: RESET_SQL,
  });
  if (dropped.status !== 0) throw new PgError(`Could not drop the databases:\n${text(dropped)}`);
  const left = userDatabases(); // trust the catalog, not the exit code
  if (left.length > 0)
    throw new PgError(`These databases are still there after reset: ${left.join(', ')}`);
  log(`Dropped ${names.length} database(s): ${names.join(', ')}`);
  return 0;
}

export async function main(argv, env) {
  try {
    const { command, args, port } = parseArgs(argv, env);
    if (command === 'help') {
      console.log(usage());
      return 0;
    }
    if (command === 'url') {
      console.log(buildUrl(port));
      return 0;
    }
    ensureDocker();
    if (command === 'up') return await up(port);
    if (command === 'down') return down();
    if (command === 'status') return await status();
    if (command === 'psql') return psql(args);
    return reset();
  } catch (error) {
    if (!(error instanceof PgError)) throw error;
    console.error(`pg: ${error.message}`);
    return error.exitCode;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2), process.env);
}
