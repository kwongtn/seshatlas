// Proves in the REAL image that the built-in Mesoamerican pack ships and computes (SPEC 12.9, MM.3a): runs the image as the deploy docs do
// (read-only root, all capabilities dropped), checks that `mesoamerican-default` is a built-in method pack, that the system is absent from a
// person's charts while `charts.mesoamerican.enabled` is unset, that switching it on gives the Long Count 13.0.0.0.0 and the Calendar Round
// 4 Ajaw 3 K'ank'in for 2012-12-21, with the pack the answer came from and the fixed footer, and that switching it off removes it again.
//   docker build -f deploy/Dockerfile --build-arg WITH_WEB=0 -t seshatlas:mm3a .
//   node scripts/docker-mesoamerican-smoke.mjs --image seshatlas:mm3a
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18791;
const NAME = `seshatlas-mesoamerican-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0005';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';
const FOOTER = 'Computed by mesoamerican v1. This is a calculation, not an interpretation.';

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-mesoamerican-smoke-'));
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

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const stateOf = async (id) =>
  (await call('GET', `/api/entities/${id}/charts?as_of=2026-06-15`)).charts.find(
    (c) => c.provider_id === 'mesoamerican',
  );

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

  // 1. The built-in pack is in the image (a folder the build does not copy is missing here).
  const { items } = await call('GET', '/api/methods');
  const packs = items
    .filter((m) => m.adapter === 'mesoamerican')
    .map((m) => `${m.id}@${m.version}`);
  console.log(`mesoamerican packs in the container: ${packs.join(', ') || '(none)'}`);
  if (!packs.some((p) => p.startsWith('mesoamerican-default@')))
    fail('GET /api/methods does not list mesoamerican-default with adapter mesoamerican');

  // 2. A made-up person born on the end of the 13th baktun; the system is off until it is switched on.
  const person = await call('POST', '/api/entities', {
    type: 'person',
    name: 'Smoke Person',
    gender: 'female',
    birth: {
      calendar: 'solar',
      datetime: '2012-12-21T12:00:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'exact',
    },
  });
  const before = await call('GET', '/api/settings/charts');
  if (before.mesoamerican?.enabled !== false)
    fail(
      `charts.mesoamerican.enabled should start off, got ${JSON.stringify(before.mesoamerican)}`,
    );
  if (await stateOf(person.id)) fail('a mesoamerican state exists while the switch is unset');
  console.log('switch unset: no mesoamerican state');

  // 3. Switched on: the facts of that day, the pack they came from, the fixed footer.
  await call('PATCH', '/api/settings/charts', { mesoamerican: { enabled: true } });
  const on = await stateOf(person.id);
  if (on?.status !== 'ok') fail(`switched on: expected status ok, got ${JSON.stringify(on)}`);
  const p = on.payload;
  const lc = { baktun: 13, katun: 0, tun: 0, winal: 0, kin: 0 };
  const round = { tzolkin: { number: 4, sign: 'ajaw' }, haab: { day: 3, month: 'kankin' } };
  console.log(
    `on: long_count ${Object.values(p?.long_count ?? {}).join('.')}, calendar_round ${JSON.stringify(p?.calendar_round)}, pack ${p?.pack?.pack}`,
  );
  if (!same(p?.long_count, lc))
    fail(`long_count is ${JSON.stringify(p?.long_count)}, not 13.0.0.0.0`);
  if (!same(p?.calendar_round, round))
    fail(`calendar_round is ${JSON.stringify(p?.calendar_round)}, not 4 ajaw 3 kankin`);
  if (!String(p?.pack?.pack).startsWith('mesoamerican-default@'))
    fail(`the answer did not come from the built-in pack: pack ${JSON.stringify(p?.pack)}`);
  if (!on.rendered_text?.en?.endsWith(FOOTER))
    fail(`the English text does not end with the footer: ...${on.rendered_text?.en?.slice(-120)}`);

  // 4. Switched off again: the state is gone.
  await call('PATCH', '/api/settings/charts', { mesoamerican: { enabled: false } });
  if (await stateOf(person.id)) fail('a mesoamerican state is still there after switching off');
  console.log('switched off: no mesoamerican state');
  console.log('OK');
} catch (e) {
  console.error(`FAIL: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
