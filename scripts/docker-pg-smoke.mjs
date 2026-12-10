// Proves in the REAL image that Seshatlas boots and runs on PostgreSQL 19 (M11, ADR-0148): the image boots read-only against a
// postgres:19 container (the same initdb settings and password file as deploy/docker-compose.postgres.yml), the first account is
// written and survives a restart of the app, a stopped database gives 503 with Retry-After and the server serves again when the
// database does (without a restart), a second server on the same database and a data folder whose URL was dropped are refused
// with exit 78, and the one-server lock is held again after the outage.
//   docker build -f deploy/Dockerfile -t seshatlas:m11 .
//   node scripts/docker-pg-smoke.mjs --image seshatlas:m11 [--reading]
// It does not save a reading unless you pass --reading: until M11.2 builds the search tables, saving a reading (or a person, or an
// interpretation) answers 500 on PostgreSQL (`relation "readings_fts" does not exist`; the server-pg test project hides it with
// stand-in tables). Run it with --reading once M11.2 has landed: the reading must then survive the restart and the outage too.
// Needs docker (the kiri context on this Mac). Everything it starts is named seshatlas-pg-smoke-<port>-* and removed at the end,
// with its volumes and network; secrets are throwaway values for containers that live for a few minutes on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18791;
const WITH_READING = args.includes('--reading');
const PG_IMAGE = args.includes('--pg-image') ? args[args.indexOf('--pg-image') + 1] : 'postgres:19';
const PREFIX = `seshatlas-pg-smoke-${PORT}`;
const NET = `${PREFIX}-net`;
const PG = `${PREFIX}-pg`;
const APP = `${PREFIX}-app`;
const DATA = `${PREFIX}-data`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0011';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-pg-smoke-'));
const secret = join(dir, 'session_secret');
const password = join(dir, 'database_password');
writeFileSync(secret, 'smoke-session-secret-'.padEnd(64, 'x'), { mode: 0o444 });
writeFileSync(password, 'smoke-database-password-0123456789abcdef', { mode: 0o444 });

/** The flags the compose file gives the app, plus the PostgreSQL settings of deploy/docker-compose.postgres.yml. */
const appFlags = (name, { publish, url = true, volume = DATA } = {}) => [
  'run',
  '-d',
  '--name',
  name,
  '--network',
  NET,
  '--read-only',
  '--tmpfs',
  '/tmp',
  '--cap-drop',
  'ALL',
  '--security-opt',
  'no-new-privileges:true',
  ...(publish ? ['-p', `127.0.0.1:${PORT}:8787`] : []),
  '-v',
  `${volume}:/data`,
  '-v',
  `${secret}:/run/secrets/session_secret:ro`,
  '-v',
  `${password}:/run/secrets/database_password:ro`,
  '-e',
  'SESHATLAS_SESSION_SECRET_FILE=/run/secrets/session_secret',
  '-e',
  `SESHATLAS_PUBLIC_URL=${BASE}`,
  '-e',
  `SESHATLAS_SETUP_TOKEN=${SETUP_CODE}`,
  ...(url
    ? [
        '-e',
        `SESHATLAS_DATABASE_URL=postgres://seshatlas@${PG}:5432/seshatlas`,
        '-e',
        'SESHATLAS_DATABASE_PASSWORD_FILE=/run/secrets/database_password',
        '-e',
        'SESHATLAS_DATABASE_SSL=off',
      ]
    : []),
  IMAGE,
];

let cookies = '';
let csrf = '';
/** One request with the cookie jar of the session; never throws on a status, so the outage can be looked at. */
async function request(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      origin: BASE,
      ...(cookies ? { cookie: cookies } : {}),
      ...(csrf && method !== 'GET' ? { 'x-csrf-token': csrf } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const jar = new Map(
    cookies
      .split('; ')
      .filter(Boolean)
      .map((c) => [c.split('=')[0], c]),
  );
  for (const line of res.headers.getSetCookie()) {
    const pair = line.split(';')[0];
    jar.set(pair.split('=')[0], pair);
  }
  cookies = [...jar.values()].join('; ');
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    // an empty or non-JSON body (readyz)
  }
  if (data?.csrf_token) csrf = data.csrf_token;
  return { status: res.status, headers: res.headers, data };
}
async function call(method, path, body, want = 200) {
  const r = await request(method, path, body);
  if (r.status !== want)
    fail(`${method} ${path} -> ${r.status} ${JSON.stringify(r.data).slice(0, 300)}`);
  return r.data;
}
async function until(what, ok, tries = 120) {
  for (let i = 0; ; i++) {
    if (i > tries) fail(`timed out waiting for ${what}`);
    try {
      if (await ok()) return;
    } catch {
      // not up yet
    }
    await sleep(500);
  }
}
const ready = async () => (await fetch(`${BASE}/readyz`)).status === 200;
const exitOf = async (name) => {
  await until(
    `${name} to exit`,
    () => docker('inspect', '-f', '{{.State.Running}}', name).stdout.trim() === 'false',
    120,
  );
  return Number(docker('inspect', '-f', '{{.State.ExitCode}}', name).stdout.trim());
};
const lastLog = (name) =>
  docker('logs', '--tail', '3', name).stderr.trim().split('\n').pop()?.slice(0, 240) ?? '';

try {
  let r = docker('network', 'create', NET);
  if (r.status !== 0) fail(`docker network create: ${r.stderr}`);
  r = docker(
    'run',
    '-d',
    '--name',
    PG,
    '--network',
    NET,
    '--shm-size',
    '256m',
    '-e',
    'POSTGRES_USER=seshatlas',
    '-e',
    'POSTGRES_DB=seshatlas',
    '-e',
    'POSTGRES_PASSWORD_FILE=/run/secrets/database_password',
    '-e',
    'POSTGRES_INITDB_ARGS=--locale-provider=builtin --builtin-locale=C.UTF-8 --encoding=UTF8',
    '-v',
    `${password}:/run/secrets/database_password:ro`,
    PG_IMAGE,
  );
  if (r.status !== 0) fail(`docker run postgres failed: ${r.stderr}`);
  // over TCP on purpose: while the image sets up an empty volume, a temporary server answers on the socket only
  await until(
    'postgres',
    () =>
      docker('exec', PG, 'pg_isready', '-h', '127.0.0.1', '-U', 'seshatlas', '-d', 'seshatlas')
        .status === 0,
  );
  console.log(`${PG_IMAGE}: up (${docker('exec', PG, 'postgres', '--version').stdout.trim()})`);

  r = docker(...appFlags(APP, { publish: true }));
  if (r.status !== 0) fail(`docker run failed: ${r.stderr}`);
  await until('the app to be ready', ready, 120).catch((e) =>
    fail(`${e.message}\n${docker('logs', APP).stderr.slice(-1500)}`),
  );
  console.log(`image ${IMAGE}: booted read-only on PostgreSQL, /readyz 200`);

  // 1. The first account, on PostgreSQL, and the built-in guides that the boot installs.
  await call('GET', '/api/session');
  await call(
    'POST',
    '/api/setup',
    {
      name: 'Smoke',
      passphrase: PASSPHRASE,
      tz: 'Asia/Kuala_Lumpur',
      ui_locale: 'en',
      setup_code: SETUP_CODE,
    },
    201,
  );
  const userId = (await call('GET', '/api/session')).user?.id;
  if (!userId) fail('the session after setup names no user');
  const body = {
    kind: 'reading',
    method: 'tarot',
    occurred_at: '2026-10-31T17:48:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    question: 'Does the diary survive a restart on PostgreSQL?',
    deck_ref: 'rws-1909@1.0.0',
    spread_ref: 'three-card@1.0.0',
    tags: ['smoke'],
    placements: [
      { role: 'position', position_key: 'p1', card_ref: 'rws-1909/pentacles-08', sequence: 1 },
      {
        role: 'position',
        position_key: 'p2',
        card_ref: 'rws-1909/swords-02',
        rotation_deg: 180,
        sequence: 2,
      },
      { role: 'position', position_key: 'p3', card_ref: 'rws-1909/major-18', sequence: 3 },
    ],
  };
  // Until M11.2 this answers 500 on PostgreSQL (see the header), so it is opt-in.
  const readingId = WITH_READING ? (await call('POST', '/api/readings', body, 201)).id : undefined;
  const guides = await call('GET', '/api/guides');
  if (!guides.items.some((g) => g.builtin)) fail('no built-in guide is installed on PostgreSQL');
  /** What must be the same after a restart and after an outage: the account, a plain read, and the reading when there is one. */
  const readBack = async (when) => {
    const me = (await call('GET', '/api/session')).user?.id;
    if (me !== userId) fail(`the account is not the same ${when}: ${me}`);
    await call('GET', '/api/readings');
    if (readingId && (await call('GET', `/api/readings/${readingId}`)).id !== readingId)
      fail(`the reading is gone ${when}`);
  };
  console.log(
    `setup + ${guides.items.length} guides (built-in ones installed at boot)${readingId ? ` + reading ${readingId}` : ''}: OK`,
  );

  // 2. A second server on the same database is refused, naming the reason (exit 78).
  const second = `${PREFIX}-second`;
  r = docker(...appFlags(second, { volume: `${DATA}-second` }));
  if (r.status !== 0) fail(`docker run (second) failed: ${r.stderr}`);
  let code = await exitOf(second);
  if (code !== 78)
    fail(`a second server on the database exited ${code}, not 78: ${lastLog(second)}`);
  console.log(`second server: refused, exit 78: ${lastLog(second)}`);
  docker('rm', '-f', '-v', second);

  // 3. A restart of the app: the account and the session are still there.
  docker('restart', APP);
  await until('the app after the restart', ready, 120);
  await readBack('after the restart');
  console.log('restart: the account, the session and the reads are still there');

  // 4. The database stops: 503 with Retry-After, never a hang or a 500; it starts again: the server serves again by itself.
  docker('stop', '-t', '10', PG);
  await until('/readyz to say 503', async () => (await fetch(`${BASE}/readyz`)).status === 503, 60);
  const down = await request('GET', '/api/readings');
  const retry = down.headers.get('retry-after');
  if (down.status !== 503 || !retry || down.data?.code !== 'SERVICE_UNAVAILABLE')
    fail(
      `the outage answered ${down.status} retry-after=${retry} ${JSON.stringify(down.data).slice(0, 200)}`,
    );
  console.log(`database stopped: ${down.status} ${down.data.code}, Retry-After ${retry}`);
  r = docker('start', PG);
  if (r.status !== 0) fail(`docker start postgres failed: ${r.stderr}`);
  await until('the app to serve again', ready, 240);
  await readBack('after the outage');
  console.log('database started again: /readyz 200 without a restart, the reads work');

  // 5. The one-server lock was taken again after the outage: a second server is still refused. The lock is free from the outage until
  // the first server asks again (once a second, ADR-0148), and a server that starts in that gap gets it: wait for the first one.
  await until('the first server to hold the lock again', () => {
    const l = docker('logs', APP);
    return `${l.stdout}${l.stderr}`.includes('the one-server lock is held again');
  });
  r = docker(...appFlags(`${second}-b`, { volume: `${DATA}-second` }));
  if (r.status !== 0) fail(`docker run (second b) failed: ${r.stderr}`);
  code = await exitOf(`${second}-b`);
  if (code !== 78)
    fail(`after the outage a second server exited ${code}, not 78: ${lastLog(`${second}-b`)}`);
  console.log('after the outage the second server is still refused (the lock was taken again): OK');
  docker('rm', '-f', '-v', `${second}-b`);

  // 6. The data folder says PostgreSQL: starting it without the URL is refused (exit 78), not an empty SQLite journal.
  docker('stop', '-t', '10', APP);
  const lone = `${PREFIX}-nourl`;
  r = docker(...appFlags(lone, { url: false }));
  if (r.status !== 0) fail(`docker run (no url) failed: ${r.stderr}`);
  code = await exitOf(lone);
  if (code !== 78)
    fail(
      `the folder of a PostgreSQL diary without the URL exited ${code}, not 78: ${lastLog(lone)}`,
    );
  console.log(`data folder without the URL: refused, exit 78: ${lastLog(lone)}`);
  docker('rm', '-f', '-v', lone);

  docker('start', APP);
  await until('the app after the last start', ready, 120);
  console.log('OK');
} catch (e) {
  // the container's own log is the evidence of why a request failed; it is gone once the finally block has run
  const logs = docker('logs', '--tail', '40', APP);
  console.error(`--- last lines of ${APP}\n${logs.stdout}${logs.stderr}`);
  throw e;
} finally {
  for (const n of [APP, `${PREFIX}-second`, `${PREFIX}-second-b`, `${PREFIX}-nourl`, PG])
    docker('rm', '-f', '-v', n);
  docker('volume', 'rm', '-f', DATA, `${DATA}-second`);
  docker('network', 'rm', NET);
  rmSync(dir, { recursive: true, force: true });
}
