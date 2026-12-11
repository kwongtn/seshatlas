// Proves in the REAL image that a person can use Seshatlas on PostgreSQL 19 (M11, ADR-0148, ADR-0153): boot, save, search, restart, outage,
// back up, purge. The happy path is the deployment's own: `docker compose -f deploy/docker-compose.yml -f deploy/docker-compose.postgres.yml`
// starts postgres:19, runs the roles job (deploy/postgres-init/apply-roles.sh, as root, with the three secret files) and starts the app as the
// least-privilege login `seshatlas_app`, migrating as `seshatlas_owner`, with every setting of those two files. A third file, written to a temp
// directory, changes only what a throwaway run needs: the image to use (never built here), the published 127.0.0.1 port, the public URL, a
// known setup code, the secret file paths, and container, network and volume names (all `seshatlas-pg-smoke-<port>-*`). Caddy is not started.
// What it checks, in order:
//   - the roles: the app logs in as `seshatlas_app` (not a superuser, no CREATE, MAINTAIN on the tables), the tables belong to `seshatlas_owner`
//     and no session of the owner is left after the boot; `GET /api/settings/storage` says postgres 19, tls off, lock held;
//   - the first account; a reading with a question, a card draw, an accepted interpretation (by hand) and a pending one (through MCP, the only
//     way an agent's text arrives); search finds the words of the question and of the accepted text with a snippet, and NOT the pending one (P10);
//   - a second server on the same database and a data folder whose URL was dropped are refused with exit 78 (these two containers replay the
//     environment of the compose app; they are the one place the compose files are not used);
//   - a restart of the app: the account, the reading and the search are still there;
//   - PostgreSQL stopped: 503 with Retry-After; started: served again WITHOUT an app restart, search works, the one-server lock is held again;
//   - a backup through the app, read from the volume: the manifest is the last member, every size and sha256 is recomputed here;
//   - a purge: the answer is 200, the touched tables got new files (REPACK ran as `seshatlas_app`), search finds nothing, the account still
//     works, and the app logged no error-level line; a rewrite that was held back is accepted only once the log says it was done (ADR-0157).
// Nothing the person wrote is printed (counts, status codes and ids only); the logs carry no secret (ADR-0154).
//   docker build -f deploy/Dockerfile -t seshatlas:m11 .
//   node scripts/docker-pg-smoke.mjs --image seshatlas:m11 [--port 18791] [--pg-image postgres:19]
// (`--reading` is accepted and does nothing: the reading is always saved now that PostgreSQL has its search tables.) The app comes from
// --image; the compose files and the roles job come from this checkout. Needs docker with compose (kiri on this Mac). Everything it starts
// is removed at the end, also on failure; a run that was killed leaves `docker ps -a --filter name=seshatlas-pg-smoke-<port>-` to look at.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const IMAGE = flag('--image') ?? 'seshatlas:latest';
const PORT = Number(flag('--port')) || 18791;
const PG_IMAGE = flag('--pg-image') ?? 'postgres:19';
const PREFIX = `seshatlas-pg-smoke-${PORT}`;
const PG = `${PREFIX}-pg`;
const ROLES = `${PREFIX}-roles`;
const APP = `${PREFIX}-app`;
const EXTRA = [`${PREFIX}-second`, `${PREFIX}-second-b`, `${PREFIX}-nourl`];
const NET = `${PREFIX}-default`;
const NET_DB = `${PREFIX}-database`;
const DATA = `${PREFIX}-data`;
const DATA2 = `${PREFIX}-data-second`;
const PGDATA = `${PREFIX}-pgdata`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0011';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';
// Nonsense words that occur nowhere else (not in a card name, a tag or the other texts), so a hit or a miss is about one text only.
const WORD = { question: 'brindlewick', accepted: 'harbinquil', pending: 'oxterpine' };
const BOOT_SECONDS = 180;
const t0 = Date.now();

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const fail = (m) => {
  throw new Error(m);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DEPLOY = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'deploy');
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-pg-smoke-'));
const file = (name, text, mode = 0o444) => {
  writeFileSync(join(dir, name), text, { mode });
  return join(dir, name);
};
// Throwaway secrets for containers that live for a few minutes on a private network. The URL password has no character that needs escaping.
const OWNER_PASSWORD = 'smoke-owner-password-0123456789abcdef';
const secrets = {
  session_secret: file('session_secret', 'smoke-session-secret-'.padEnd(64, 'x')),
  database_admin_password: file('database_admin_password', 'smoke-admin-password-0123456789abcdef'),
  database_owner_password: file('database_owner_password', OWNER_PASSWORD),
  database_app_password: file('database_app_password', 'smoke-app-password-0123456789abcdef'),
  database_migrate_url: file(
    'database_migrate_url',
    `postgres://seshatlas_owner:${OWNER_PASSWORD}@postgres:5432/seshatlas`,
  ),
};
// `--env-file` also keeps a deploy/.env of the operator out of the run.
const envFile = file('compose.env', `SESHATLAS_DOMAIN=smoke.invalid\nPOSTGRES_IMAGE=${PG_IMAGE}\n`);
const overrideFile = file(
  'override.yml',
  `${[
    'services:',
    '  postgres:',
    `    container_name: ${PG}`,
    '  postgres-roles:',
    `    container_name: ${ROLES}`,
    '  seshatlas:',
    `    container_name: ${APP}`,
    `    image: ${IMAGE}`,
    '    pull_policy: never',
    '    ports:',
    `      - "127.0.0.1:${PORT}:8787"`,
    '    environment:',
    `      SESHATLAS_PUBLIC_URL: ${BASE}`,
    `      SESHATLAS_SETUP_TOKEN: ${SETUP_CODE}`,
    'secrets:',
    ...Object.entries(secrets).flatMap(([name, path]) => [
      `  ${name}:`,
      `    file: ${JSON.stringify(path)}`,
    ]),
    'networks:',
    `  default: { name: ${NET} }`,
    `  database: { name: ${NET_DB} }`,
    'volumes:',
    `  seshatlas-data: { name: ${DATA} }`,
    `  postgres-data: { name: ${PGDATA} }`,
  ].join('\n')}\n`,
);
const compose = (...a) =>
  docker(
    'compose',
    '-p',
    PREFIX,
    '--env-file',
    envFile,
    '-f',
    join(DEPLOY, 'docker-compose.yml'),
    '-f',
    join(DEPLOY, 'docker-compose.postgres.yml'),
    '-f',
    overrideFile,
    ...a,
  );

// ---- the app, over HTTP ----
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
/** One MCP tool call the way an agent makes it: a bearer token, no Origin, the reply as JSON or as one SSE event. */
async function mcpTool(token, name, toolArgs) {
  const res = await fetch(`${BASE}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-06-18',
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: toolArgs },
    }),
  });
  const raw = (await res.text()).trim();
  const json = raw.startsWith('{')
    ? raw
    : raw
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim())
        .join('\n');
  if (res.status !== 200 || !json) fail(`MCP ${name} -> ${res.status} ${raw.slice(0, 200)}`);
  const result = JSON.parse(json).result;
  if (result?.isError)
    fail(`MCP ${name} answered an error: ${result.content?.[0]?.text.slice(0, 200)}`);
  return JSON.parse(result.content[0].text);
}
async function until(what, ok, seconds = 60) {
  const deadline = Date.now() + seconds * 1000;
  for (;;) {
    try {
      if (await ok()) return;
    } catch {
      // not up yet
    }
    if (Date.now() > deadline) fail(`timed out after ${seconds} s waiting for ${what}`);
    await sleep(500);
  }
}
const ready = async () => (await fetch(`${BASE}/readyz`)).status === 200;

// ---- containers, logs, the database ----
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
const tail = (name, n = 40) => {
  const l = docker('logs', '--tail', String(n), name);
  return `${l.stdout}${l.stderr}`.trim();
};
/** The log lines so far, stdout (JSON lines of the server) and stderr (a refused start, a crash) apart. */
const logLines = (name) => {
  const l = docker('logs', name);
  const lines = (s) => s.split('\n').filter(Boolean);
  return { out: lines(l.stdout), err: lines(l.stderr) };
};
const hasLog = (name, text) => logLines(name).out.some((l) => l.includes(text));
/** A query as the bootstrap superuser, through the trusted socket inside the container: `-A -t` gives `a|b` rows. */
const psql = (query) => {
  const r = docker(
    'exec',
    PG,
    'psql',
    '-U',
    'postgres',
    '-d',
    'seshatlas',
    '-X',
    '-A',
    '-t',
    '-c',
    query,
  );
  if (r.status !== 0) fail(`psql failed: ${r.stderr.trim().slice(0, 300)}`);
  return r.stdout.trim();
};
/** A server that must be refused: the compose app's environment (minus the database settings when `withUrl` is false) on a data folder of its own. */
const refused = async (name, { volume, withUrl = true }, want) => {
  const imageEnv = JSON.parse(
    docker('image', 'inspect', '-f', '{{json .Config.Env}}', IMAGE).stdout,
  );
  const appEnv = JSON.parse(docker('inspect', '-f', '{{json .Config.Env}}', APP).stdout).filter(
    (e) => !imageEnv.includes(e) && (withUrl || !e.startsWith('SESHATLAS_DATABASE_')),
  );
  const r = docker(
    'run',
    '-d',
    '--name',
    name,
    '--network',
    NET_DB,
    '--read-only',
    '--tmpfs',
    '/tmp',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges:true',
    '-v',
    `${volume}:/data`,
    ...['session_secret', 'database_app_password', 'database_migrate_url'].flatMap((n) => [
      '-v',
      `${secrets[n]}:/run/secrets/${n}:ro`,
    ]),
    ...appEnv.flatMap((e) => ['-e', e]),
    IMAGE,
  );
  if (r.status !== 0) fail(`docker run ${name} failed: ${r.stderr}`);
  const code = await exitOf(name);
  const line = lastLog(name);
  if (code !== 78 || !want.test(line)) fail(`${name} exited ${code}, not the refusal: ${line}`);
  docker('rm', '-f', '-v', name);
  return line;
};

// ---- what the person does, and what must hold after each step ----
let userId;
let readingId;
/** P10 and the search: the words of the question and of the accepted text find the reading, with a snippet that shows the word; the pending one finds nothing. */
async function searchHolds(when) {
  const shows = async (word, label) => {
    const hit = (await call('GET', `/api/search?q=${word}`)).readings.items.find(
      (i) => i.id === readingId,
    );
    const [from, to] = hit?.snippet?.highlights?.[0] ?? [];
    if (!hit || hit.snippet.text.slice(from, to).toLowerCase() !== word)
      fail(`${when}: search does not find the reading by a word of its ${label}, with a snippet`);
  };
  await shows(WORD.question, 'question');
  await shows(WORD.accepted, 'accepted interpretation');
  const listed = await call('GET', `/api/readings?q=${WORD.question}`);
  if (!listed.items.some((i) => i.id === readingId && i.snippet))
    fail(`${when}: the text filter of the reading list does not find the reading`);
  const pending = (await call('GET', `/api/search?q=${WORD.pending}`)).readings.items.length;
  const pendingListed = (await call('GET', `/api/readings?q=${WORD.pending}`)).items.length;
  if (pending || pendingListed)
    fail(`${when}: the pending interpretation is searchable (${pending}, ${pendingListed}): P10`);
}
/** What must be the same after a restart and after an outage: the account, the reading, accepted interpretations only, and search. */
async function readBack(when) {
  const me = (await call('GET', '/api/session')).user?.id;
  if (me !== userId) fail(`the account is not the same ${when}: ${me}`);
  const detail = await call('GET', `/api/readings/${readingId}`);
  if (detail.reading.id !== readingId || detail.interpretations.length !== 1)
    fail(`the reading, or its accepted interpretation, is not the same ${when}`);
  await searchHolds(when);
}
/** The tables of the reading purge that hold text, and one that must stay as it is, with the file each one is stored in now. */
const FILES = `SELECT relname || '=' || pg_relation_filenode(oid) FROM pg_class WHERE relkind = 'r'
  AND relnamespace = 'public'::regnamespace AND relname IN ('readings_search', 'readings', 'interpretations',
  'revisions', 'placements', 'users') ORDER BY relname`;

// A run that is not ours must not be touched: the names, volumes and networks of this port have to be free.
const taken = [
  docker('ps', '-a', '--format', '{{.Names}}', '--filter', `name=${PREFIX}-`).stdout,
  docker('volume', 'ls', '-q', '--filter', `name=${PREFIX}-`).stdout,
  docker('network', 'ls', '--format', '{{.Name}}', '--filter', `name=${PREFIX}-`).stdout,
]
  .join('')
  .trim();
if (taken) {
  console.error(
    `something named ${PREFIX}-* exists already (another run, or what a killed one left): ${taken.replaceAll('\n', ' ')}`,
  );
  rmSync(dir, { recursive: true, force: true });
  process.exit(1);
}
if (docker('image', 'inspect', IMAGE).status !== 0) {
  console.error(`no image ${IMAGE}: docker build -f deploy/Dockerfile -t ${IMAGE} .`);
  rmSync(dir, { recursive: true, force: true });
  process.exit(1);
}

try {
  // 1. The deployment's own files: postgres:19, the roles job, then the app. Compose waits for each (healthy, completed successfully).
  const up = compose('up', '-d', '--no-build', 'seshatlas');
  if (up.status !== 0) fail(`docker compose up failed:\n${up.stderr.slice(-1500)}`);
  await until('the app to be ready', ready, BOOT_SECONDS).catch((e) =>
    fail(`${e.message}\n--- last 40 lines of ${APP}\n${tail(APP, 40)}`),
  );
  console.log(
    `${PG_IMAGE} (${docker('exec', PG, 'postgres', '--version').stdout.trim()}), ${IMAGE}: booted by docker compose, /readyz 200`,
  );

  // 2. The roles: the job ran and exited 0, the app is the least-privilege login, the owner made the tables and holds no session.
  const job = docker('inspect', '-f', '{{.State.Status}} {{.State.ExitCode}}', ROLES).stdout.trim();
  if (job !== 'exited 0') fail(`the roles job is "${job}", not "exited 0"`);
  const roles =
    psql(`SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls
    FROM pg_roles WHERE rolname IN ('seshatlas_app', 'seshatlas_owner') ORDER BY 1`);
  if (roles !== 'seshatlas_app|f|f|f|f|f\nseshatlas_owner|f|f|f|f|f')
    fail(`the two logins are not plain, unprivileged roles: ${roles.replaceAll('\n', ' ')}`);
  const sessions = psql(`SELECT DISTINCT usename FROM pg_stat_activity WHERE datname = 'seshatlas'
    AND backend_type = 'client backend' AND usename IS NOT NULL AND usename <> 'postgres'`);
  if (sessions !== 'seshatlas_app')
    fail(`the sessions of the app are not only seshatlas_app: ${sessions.replaceAll('\n', ' ')}`);
  const owners = psql(
    `SELECT DISTINCT tableowner FROM pg_tables WHERE schemaname IN ('public', 'drizzle')`,
  );
  if (owners !== 'seshatlas_owner') fail(`the tables do not all belong to the owner: ${owners}`);
  const grants = psql(`SELECT has_schema_privilege('seshatlas_app', 'public', 'CREATE'),
    has_table_privilege('seshatlas_app', 'public.readings_search', 'MAINTAIN'),
    has_table_privilege('seshatlas_app', 'public.readings_search', 'TRUNCATE')`);
  if (grants !== 'f|t|f')
    fail(`the grants of seshatlas_app are ${grants}, not f|t|f (CREATE, MAINTAIN, TRUNCATE)`);
  console.log(
    'roles: the job exited 0; the app is seshatlas_app (no superuser, no CREATE, MAINTAIN on the tables); seshatlas_owner made the tables and holds no session',
  );

  // 3. The first account, and the built-in guides that the boot installs.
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
  userId = (await call('GET', '/api/session')).user?.id;
  if (!userId) fail('the session after setup names no user');
  const guides = await call('GET', '/api/guides');
  if (!guides.items.some((g) => g.builtin)) fail('no built-in guide is installed on PostgreSQL');
  const storage = await call('GET', '/api/settings/storage');
  if (
    storage.backend !== 'postgres' ||
    storage.tls !== 'off' ||
    storage.reachable !== true ||
    storage.server_lock_held !== true ||
    !String(storage.server_version).startsWith('19.') ||
    !(storage.migrations > 0)
  )
    fail(
      `the storage block is not PostgreSQL 19 as the compose file sets it up: ${JSON.stringify(storage)}`,
    );
  console.log(
    `setup + ${guides.items.length} guides; storage: postgres ${storage.server_version} at ${storage.host}:${storage.port}/${storage.database}, tls ${storage.tls}, ${storage.migrations} migrations, lock held`,
  );

  // 4. A reading with a question, a card draw, an accepted interpretation and a pending one: the search tables of M11.2.
  const made = await call(
    'POST',
    '/api/readings',
    {
      kind: 'reading',
      method: 'tarot',
      occurred_at: '2026-10-31T17:48:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      question: `Does ${WORD.question} survive a restart on PostgreSQL?`,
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
    },
    201,
  );
  readingId = made.reading.id;
  const accepted = await call(
    'POST',
    `/api/readings/${readingId}/interpretations`,
    { channel: 'manual', body_markdown: `My own note: ${WORD.accepted} stays.` },
    201,
  );
  if (accepted.interpretation.status !== 'accepted')
    fail('a manual interpretation is not accepted');
  // The pending one: an agent's text. MCP is off until the person switches it on (one account: one switch), then a personal token.
  await call('PUT', '/api/mcp/enabled', { enabled: true });
  const { token } = await call(
    'POST',
    '/api/connected-apps/local-tokens',
    { name: 'Smoke agent', scopes: ['readings:read', 'interpretations:write'], expires_in_days: 1 },
    201,
  );
  const sent = await mcpTool(token, 'add_interpretation', {
    reading_id: readingId,
    body_markdown: `An agent suggests ${WORD.pending}.`,
    author: { provider: 'anthropic', model: 'claude-smoke-1', name: 'Smoke agent' },
  });
  if (sent.status !== 'pending')
    fail(`the agent's interpretation is "${sent.status}", not pending`);
  if ((await call('GET', '/api/pending/count')).count !== 1) fail('the pending count is not 1');
  await readBack('after saving');
  console.log(
    'reading saved with an accepted and a pending interpretation; search finds the question and the accepted text with a snippet, never the pending one (P10)',
  );

  // 5. A second server on the same database is refused, naming the reason (exit 78).
  console.log(
    `second server: refused, exit 78: ${await refused(EXTRA[0], { volume: DATA2 }, /already running/)}`,
  );

  // 6. A restart of the app: the account, the reading and search are still there.
  docker('restart', APP);
  await until('the app after the restart', ready, BOOT_SECONDS);
  await readBack('after the restart');
  console.log('restart: the account, the reading and search are still there');

  // 7. The database stops: 503 with Retry-After, never a hang or a 500; it starts again: the server serves again by itself.
  docker('stop', '-t', '10', PG);
  await until('/readyz to say 503', async () => (await fetch(`${BASE}/readyz`)).status === 503, 60);
  const down = await request('GET', '/api/readings');
  const retry = down.headers.get('retry-after');
  if (down.status !== 503 || !retry || down.data?.code !== 'SERVICE_UNAVAILABLE')
    fail(
      `the outage answered ${down.status} retry-after=${retry} ${JSON.stringify(down.data).slice(0, 200)}`,
    );
  console.log(`database stopped: ${down.status} ${down.data.code}, Retry-After ${retry}`);
  const start = docker('start', PG);
  if (start.status !== 0) fail(`docker start postgres failed: ${start.stderr}`);
  await until('the app to serve again', ready, BOOT_SECONDS);
  await readBack('after the outage');
  console.log('database started again: /readyz 200 without a restart, the reads and search work');

  // 8. The one-server lock was taken again after the outage: a second server is still refused. The lock is free from the outage until
  // the first server asks again (once a second, ADR-0148), and a server that starts in that gap gets it: wait for the first one.
  await until('the first server to hold the lock again', () =>
    hasLog(APP, 'the one-server lock is held again'),
  );
  if ((await call('GET', '/api/settings/storage')).server_lock_held !== true)
    fail('the storage block does not show the lock held after the outage');
  await refused(EXTRA[1], { volume: DATA2 }, /already running/);
  console.log('after the outage the second server is still refused (the lock was taken again): OK');

  // 9. A backup through the app (the image has no seshatctl), read from the volume: the manifest is the last member and says what is in it.
  const made2 = await call('POST', '/api/backups/run', undefined, 201);
  if (made2.encrypted !== false || !made2.name)
    fail(`the backup answered ${JSON.stringify(made2)}`);
  if (!(await call('GET', '/api/backups')).items.some((b) => b.name === made2.name))
    fail('the backup is not in the list of backups');
  const archive = join(dir, 'backup', made2.name);
  const unpacked = join(dir, 'backup', 'files');
  mkdirSync(unpacked, { recursive: true });
  const copy = docker('cp', `${APP}:/data/backups/${made2.name}`, archive);
  if (copy.status !== 0) fail(`docker cp of the backup failed: ${copy.stderr.trim()}`);
  const members = spawnSync('tar', ['-tzf', archive], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const names = members.stdout.split('\n').filter(Boolean);
  if (members.status !== 0 || names.at(-1) !== 'backup-manifest.json')
    fail(`the manifest is not the last member of the archive: ${names.at(-1)}`);
  if (spawnSync('tar', ['-xzf', archive, '-C', unpacked]).status !== 0)
    fail('tar could not read the archive');
  const manifest = JSON.parse(readFileSync(join(unpacked, 'backup-manifest.json'), 'utf8'));
  if (manifest.format !== 'seshatlas-backup' || manifest.backend !== 'pg')
    fail(`the manifest is "${manifest.format}" of "${manifest.backend}", not a PostgreSQL dump`);
  for (const f of manifest.files) {
    const bytes = readFileSync(join(unpacked, f.path));
    if (bytes.length !== f.bytes || createHash('sha256').update(bytes).digest('hex') !== f.sha256)
      fail(`a member of the backup does not match its manifest entry: ${f.path}`);
  }
  const onDisk = readdirSync(unpacked, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => relative(unpacked, join(d.parentPath, d.name)))
    .sort();
  const listed = [...manifest.files.map((f) => f.path), 'backup-manifest.json'].sort();
  if (onDisk.join('\n') !== listed.join('\n'))
    fail(`the archive holds ${onDisk.length} files and the manifest lists ${listed.length}`);
  const rows = Object.fromEntries(manifest.tables.map((t) => [t.name, t.rows]));
  if (!(rows.readings >= 1) || !(rows.users >= 1))
    fail(`the dump holds ${rows.readings} readings and ${rows.users} users`);
  rmSync(join(dir, 'backup'), { recursive: true, force: true }); // it holds the person's text
  console.log(
    `backup ${made2.files} files, ${made2.bytes} bytes: ${manifest.files.length} members + the manifest, every size and sha256 recomputed; dump of ${manifest.tables.length} tables (${rows.readings} reading, ${rows.users} user)`,
  );

  // 10. A purge: trash, then hard delete with the typed confirmation. The delete commits, then the touched tables are rewritten (ADR-0157).
  const filesBefore = psql(FILES);
  const mark = logLines(APP);
  await call('DELETE', `/api/readings/${readingId}`);
  const purged = await call(
    'POST',
    `/api/readings/${readingId}/purge`,
    { confirm: readingId.slice(0, 8).toLowerCase() },
    200,
  );
  if (purged.id !== readingId || purged.purged.interpretations !== 2)
    fail(`the purge answered ${JSON.stringify(purged)}`);
  // The first attempt has finished when the answer comes: it logs a warning only when it failed. A held-back one (an autovacuum worker's
  // snapshot, a lock) is retried after 1, 3 and 10 s; a missing privilege, a time limit or a full disk never are. REPACK gives a table a
  // new file, so "rewritten" is read from the catalog, not from a log line: the five tables that held the reading moved, `users` did not.
  const STILL = 'is still in the files of'; // the common words of the REWRITE_HELD lines (db/purge-rewrite.ts), whichever reason
  const RETRY_DONE = 'the tables of an earlier purge are rewritten now';
  const state = () => {
    const out = logLines(APP).out.slice(mark.out.length);
    const stuck =
      out.find((l) => l.includes(STILL) && /MAINTAIN|statement_timeout|ran out of disk/.test(l)) ??
      out.find((l) => l.includes('are still not rewritten'));
    const was = filesBefore.split('\n');
    const moved = psql(FILES)
      .split('\n')
      .filter((l, i) => l !== was[i])
      .map((l) => l.split('=')[0]);
    return {
      stuck,
      held: out.filter((l) => l.includes(STILL)).length,
      retried: out.some((l) => l.includes(RETRY_DONE)),
      moved: moved.join(),
    };
  };
  const MOVED = 'interpretations,placements,readings,readings_search,revisions';
  let rewrite = state();
  await until(
    'the purge rewrite',
    () => {
      rewrite = state();
      return (
        Boolean(rewrite.stuck) || (rewrite.moved === MOVED && (!rewrite.held || rewrite.retried))
      );
    },
    30,
  ).catch(() => undefined); // what is wrong is said below
  if (rewrite.stuck)
    fail(
      `the purge rewrite cannot finish: ${rewrite.stuck.replace(/^.*"msg":"/, '').slice(0, 200)}`,
    );
  if (rewrite.moved !== MOVED)
    fail(`the tables that moved to new files are "${rewrite.moved}", not "${MOVED}"`);
  if (rewrite.held && !rewrite.retried)
    fail('the rewrite was held back and the log never says it was done');
  for (const w of Object.values(WORD)) {
    if ((await call('GET', `/api/search?q=${w}`)).readings.items.length)
      fail('search still finds the purged reading');
  }
  if ((await request('GET', `/api/readings/${readingId}`)).status !== 404)
    fail('the purged reading is still served');
  if ((await call('GET', '/api/session')).user?.id !== userId)
    fail('the session after the purge is not the account');
  if ((await call('GET', '/api/settings/storage')).reachable !== true)
    fail('the storage block after the purge');
  const after = logLines(APP);
  const isError = (l) => {
    try {
      return JSON.parse(l).level >= 50;
    } catch {
      return true; // a line that is not the server's JSON is not a quiet one
    }
  };
  const errors = [
    ...after.out.slice(mark.out.length).filter(isError),
    ...after.err.slice(mark.err.length),
  ];
  if (errors.length) fail(`the app logged ${errors.length} error-level line(s) during the purge`);
  const { held } = rewrite;
  console.log(
    `purge: 200 (${purged.purged.interpretations} interpretations), the 5 tables got new files (REPACK as seshatlas_app${held ? `, held back ${held} time(s) and retried` : ', first attempt'}), search finds nothing, the account works, no error-level line`,
  );

  // 11. The data folder says PostgreSQL: starting it without the URL is refused (exit 78), not an empty SQLite journal.
  docker('stop', '-t', '10', APP);
  console.log(
    `data folder without the URL: refused, exit 78: ${await refused(EXTRA[2], { volume: DATA, withUrl: false }, /last used with PostgreSQL/)}`,
  );
  docker('start', APP);
  await until('the app after the last start', ready, BOOT_SECONDS);
  if ((await call('GET', '/api/session')).user?.id !== userId)
    fail('the account is gone after the last start');
  console.log(`OK in ${Math.round((Date.now() - t0) / 1000)} s`);
} catch (e) {
  // the containers' own logs are the evidence of why a request failed; they are gone once the finally block has run
  console.error(`--- last lines of ${APP}\n${tail(APP, 40)}`);
  const job = docker('inspect', '-f', '{{.State.Status}} {{.State.ExitCode}}', ROLES);
  if (job.status === 0 && job.stdout.trim() !== 'exited 0')
    // the roles job logs the failing statement of a bad one, and a statement carries the passwords: only the lines that do not
    console.error(
      `--- roles job (${job.stdout.trim()})\n${tail(ROLES, 10)
        .split('\n')
        .filter((l) => !/password/i.test(l))
        .join('\n')}`,
    );
  throw e;
} finally {
  // the refusal containers sit on the database network: they go first, then the project, then whatever it could not remove
  for (const n of EXTRA) docker('rm', '-f', '-v', n);
  compose('down', '-v', '--remove-orphans', '-t', '5');
  for (const n of [APP, ROLES, PG]) docker('rm', '-f', '-v', n);
  docker('volume', 'rm', '-f', DATA, DATA2, PGDATA);
  docker('network', 'rm', NET, NET_DB);
  rmSync(dir, { recursive: true, force: true });
  const left = [
    docker('ps', '-a', '--format', '{{.Names}}', '--filter', `name=${PREFIX}-`).stdout,
    docker('volume', 'ls', '-q', '--filter', `name=${PREFIX}-`).stdout,
    docker('network', 'ls', '--format', '{{.Name}}', '--filter', `name=${PREFIX}-`).stdout,
  ]
    .join('')
    .trim();
  if (left) {
    console.error(`cleanup left ${left.replaceAll('\n', ' ')}`);
    process.exitCode = 1;
  } else console.log(`cleanup: nothing named ${PREFIX}-* is left`);
}
