// Proves in the REAL image that the built-in guides ship (ADR-0082, M8.3 pilot): runs the image as the deploy docs do (read-only
// root, all capabilities dropped), signs in, and reads the guide catalog and the scope view for `tarot`. A folder that the server
// build does not copy would crash the boot here, which is why every new kind of built-in asset gets one run of this.
//   docker build -f deploy/Dockerfile --build-arg WITH_WEB=0 -t seshatlas:m83 .
//   node scripts/docker-guide-smoke.mjs --image seshatlas:m83
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18789;
const NAME = `seshatlas-guide-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0003';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-guide-smoke-'));
writeFileSync(join(dir, 'session_secret'), 'smoke-session-secret-'.padEnd(64, 'x'), {
  mode: 0o444,
});

let cookies = '';
let csrf = '';
async function call(method, path, body) {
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
  const data = await res.json();
  if (data?.csrf_token) csrf = data.csrf_token;
  if (!res.ok) fail(`${method} ${path} -> ${res.status} ${JSON.stringify(data).slice(0, 300)}`);
  return data;
}

try {
  const run = docker(
    'run',
    '-d',
    '--rm',
    '--name',
    NAME,
    '--read-only',
    '--tmpfs',
    '/tmp',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges:true',
    '-p',
    `127.0.0.1:${PORT}:8787`,
    '-v',
    `${join(dir, 'session_secret')}:/run/secrets/session_secret:ro`,
    '-e',
    'SESHATLAS_SESSION_SECRET_FILE=/run/secrets/session_secret',
    '-e',
    `SESHATLAS_PUBLIC_URL=${BASE}`,
    '-e',
    `SESHATLAS_SETUP_TOKEN=${SETUP_CODE}`,
    IMAGE,
  );
  if (run.status !== 0) fail(`docker run failed: ${run.stderr}`);
  for (let i = 0; ; i++) {
    if (i > 60) fail(`the container did not become healthy:\n${docker('logs', NAME).stderr}`);
    try {
      if ((await fetch(`${BASE}/healthz`)).ok) break;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.log(`image ${IMAGE}: booted read-only, healthy`);

  await call('GET', '/api/session');
  await call('POST', '/api/setup', {
    name: 'Smoke',
    passphrase: PASSPHRASE,
    tz: 'Asia/Kuala_Lumpur',
    ui_locale: 'en',
    setup_code: SETUP_CODE,
  });

  // 1. The built-in guide is installed in the running container and listed as built in.
  const list = await call('GET', '/api/guides');
  const guide = list.items.find((g) => g.id === 'tarot-glossary');
  console.log(
    `GET /api/guides: ${list.items.map((g) => `${g.ref} builtin=${g.builtin} source=${g.source} scope=${g.scope} terms=${g.counts.terms}`).join('; ')}`,
  );
  if (!guide?.builtin || guide.source !== 'builtin' || guide.counts.terms < 28)
    fail('tarot-glossary is not listed as a built-in guide with its terms');

  // 2. The scope view answers from it, in both written languages.
  for (const [locale, id, want] of [
    ['en', 'tarot:arcana', 'Arcana'],
    ['zh-CN', 'tarot:major-arcana', '大阿卡纳'],
  ]) {
    const view = await call('GET', `/api/guides/scopes/tarot?locale=${locale}`);
    const t = view.terms[id];
    console.log(
      `scope tarot (${locale}): ${Object.keys(view.terms).length} terms; ${id} = ${t?.term} from ${t?.from.guide} (builtin ${t?.from.builtin})`,
    );
    if (t?.term !== want || !t.from.builtin) fail(`scope view (${locale}) did not answer ${id}`);
  }
  console.log('OK');
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
