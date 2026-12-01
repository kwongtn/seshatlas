// Proves in the REAL image that the built-in guides ship (ADR-0082, M8.3 pilot): runs the image as the deploy docs do (read-only
// root, all capabilities dropped), signs in, and reads the guide catalog and the scope view for `tarot`. A folder that the server
// build does not copy would crash the boot here, which is why every new kind of built-in asset gets one run of this.
//   docker build -f deploy/Dockerfile --build-arg WITH_WEB=0 -t seshatlas:m83 .
//   node scripts/docker-guide-smoke.mjs --image seshatlas:m83
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18789;
// `--name <container>` is optional (the default is the old name), so that a run can be kept apart from another container on the machine.
const NAME = args.includes('--name')
  ? args[args.indexOf('--name') + 1]
  : `seshatlas-guide-smoke-${PORT}`;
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

  // 3. MM.D: the guides of the calendar and cycle pictures are built-in assets too (a folder the image does not carry would crash
  // the boot or leave the scope empty). Each is listed with the terms its yaml files hold (at least `min`), and every one of those ids
  // resolves in the scope view of its own scope, in both written languages, from the built-in guide.
  for (const [id, scope, namespace, min] of [
    ['mesoamerican-glossary', 'mesoamerican', 'meso', 15],
    ['feng-shui-glossary', 'feng-shui', 'fengshui', 19],
    ['vedic-glossary', 'vedic', 'vedic', 8],
    ['numerology-glossary', 'numerology', 'numerology', 8],
    ['hebrew-glossary', 'hebrew', 'hebrew', 5],
    ['kp-glossary', 'kp', 'kp', 5],
    // Wave 3 adds the four elements and the three modalities to the Western guide (its ids are not quoted in the yaml).
    ['western-astrology-glossary', 'western-astrology', '(?:element|modality)', 7],
    // Wave 4: the Human Design centres picture's four words (centre, channel, gate, defined).
    ['human-design-glossary', 'human-design', 'human-design', 4],
  ]) {
    const listed = list.items.find((g) => g.id === id);
    if (!listed?.builtin || listed.source !== 'builtin' || listed.scope !== scope)
      fail(
        `${id} is not listed as a built-in guide of the scope ${scope}: ${JSON.stringify(listed)}`,
      );
    for (const locale of ['en', 'zh-CN']) {
      const file = readFileSync(
        new URL(`../packages/packs/guides/${id}/terms/${locale}.yaml`, import.meta.url),
        'utf8',
      );
      const ids = [...file.matchAll(new RegExp(`^  "?(${namespace}:[a-z0-9-]+)"?:`, 'gm'))].map(
        (m) => m[1],
      );
      if (ids.length < min || new Set(ids).size !== ids.length)
        fail(`${id} ${locale}: ${ids.length} term ids in the yaml`);
      const view = await call('GET', `/api/guides/scopes/${scope}?locale=${locale}`);
      const missing = ids.filter(
        (t) =>
          !view.terms[t]?.term || view.terms[t].from.guide !== id || !view.terms[t].from.builtin,
      );
      if (missing.length)
        fail(`scope ${scope} (${locale}): ${missing.join(', ')} do not resolve from ${id}`);
      console.log(
        `scope ${scope} (${locale}): ${ids.length} ids of ${namespace}: all resolve from ${id} (built in); e.g. ${ids[0]} = ${view.terms[ids[0]].term}`,
      );
      if (locale === 'en' && listed.counts.terms < ids.length)
        fail(`${id} lists ${listed.counts.terms} terms, the yaml holds ${ids.length}`);
    }
  }
  console.log('OK');
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
