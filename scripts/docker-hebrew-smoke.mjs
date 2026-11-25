// Proves in the REAL image that the built-in Hebrew pack ships and computes (SPEC 12.10, MM.3b): runs the image as the deploy docs do
// (read-only root, all capabilities dropped), checks that `hebrew-default` is a built-in method pack, that the system is absent from a
// person's charts while `charts.hebrew.enabled` is unset, that switching it on gives 8 Kislev 5787 for 2026-11-18 (no Omer day, no name
// dated) with the pack the answer came from and the fixed footer, that `day_begins: sunset` keeps that date for a birth before the local
// sunset, that `angel_dating: quinaries` dates one of the 72 names (or answers a typed refusal), and that switching off removes the state.
//   docker build -f deploy/Dockerfile --build-arg WITH_WEB=0 -t seshatlas:mm3b .
//   node scripts/docker-hebrew-smoke.mjs --image seshatlas:mm3b
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18792;
const NAME = `seshatlas-hebrew-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0006';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';
const FOOTER = 'Computed by hebrew v1. This is a calculation, not an interpretation.';

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-hebrew-smoke-'));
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

const stateOf = async (id) =>
  (await call('GET', `/api/entities/${id}/charts?as_of=2026-06-15`)).charts.find(
    (c) => c.provider_id === 'hebrew',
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
  const packs = items.filter((m) => m.adapter === 'hebrew').map((m) => `${m.id}@${m.version}`);
  console.log(`hebrew packs in the container: ${packs.join(', ') || '(none)'}`);
  if (!packs.some((p) => p.startsWith('hebrew-default@')))
    fail('GET /api/methods does not list hebrew-default with adapter hebrew');

  // 2. A made-up person born on 2026-11-18 at 10:00 in Jerusalem (well before the local sunset); the system is off until switched on.
  const person = await call('POST', '/api/entities', {
    type: 'person',
    name: 'Smoke Person',
    gender: 'female',
    birth: {
      calendar: 'solar',
      datetime: '2026-11-18T10:00:00+02:00',
      tz: 'Asia/Jerusalem',
      time_known: 'exact',
      location: { name: 'Jerusalem', lat: 31.7683, lon: 35.2137 },
    },
  });
  const before = await call('GET', '/api/settings/charts');
  if (before.hebrew?.enabled !== false)
    fail(`charts.hebrew.enabled should start off, got ${JSON.stringify(before.hebrew)}`);
  if (await stateOf(person.id)) fail('a hebrew state exists while the switch is unset');
  console.log('switch unset: no hebrew state');

  // 3. Switched on (midnight, no dating): the date, no Omer day, no name, the pack, the fixed footer.
  await call('PATCH', '/api/settings/charts', { hebrew: { enabled: true } });
  const on = await stateOf(person.id);
  if (on?.status !== 'ok') fail(`switched on: expected status ok, got ${JSON.stringify(on)}`);
  const p = on.payload;
  console.log(
    `on: date ${JSON.stringify(p?.date)}, omer ${JSON.stringify(p?.omer)}, angel ${JSON.stringify(p?.angel)}, pack ${p?.pack?.pack}`,
  );
  const is8Kislev = (d) => d?.year === 5787 && d?.month === 'kislev' && d?.day === 8;
  if (!is8Kislev(p?.date)) fail(`date is ${JSON.stringify(p?.date)}, not 8 kislev 5787`);
  if (p?.omer !== null) fail(`omer is ${JSON.stringify(p?.omer)}, not null`);
  if (p?.angel !== null)
    fail(`angel is ${JSON.stringify(p?.angel)}, not null (option default none)`);
  if (!String(p?.pack?.pack).startsWith('hebrew-default@'))
    fail(`the answer did not come from the built-in pack: pack ${JSON.stringify(p?.pack)}`);
  if (!on.rendered_text?.en?.endsWith(FOOTER))
    fail(`the English text does not end with the footer: ...${on.rendered_text?.en?.slice(-120)}`);

  // 4. The day begins at sunset: a birth before the local sunset is still 8 Kislev; then the dating of a name.
  await call('PATCH', '/api/settings/charts', { hebrew: { day_begins: 'sunset' } });
  const sunset = await stateOf(person.id);
  if (sunset?.status !== 'ok')
    fail(`day_begins sunset: expected ok, got ${JSON.stringify(sunset)}`);
  if (!is8Kislev(sunset.payload?.date))
    fail(`day_begins sunset: date is ${JSON.stringify(sunset.payload?.date)}, not 8 kislev 5787`);
  console.log('day_begins sunset: still 8 Kislev 5787 before the sunset');

  await call('PATCH', '/api/settings/charts', { hebrew: { angel_dating: 'quinaries' } });
  const dated = await stateOf(person.id);
  if (dated?.status === 'ok') {
    const a = dated.payload?.angel;
    if (!Number.isInteger(a?.index) || a.index < 1 || a.index > 72)
      fail(`angel_dating quinaries: angel is ${JSON.stringify(a)}, not an index 1 to 72`);
    if (!is8Kislev(dated.payload?.date))
      fail(`angel_dating quinaries: date is ${JSON.stringify(dated.payload?.date)}, not 8 kislev`);
    console.log(`angel_dating quinaries: name ${a.index} of 72 (${a.key})`);
  } else {
    // The Swiss data files may be missing: a typed refusal is the answer, never a guess.
    if (
      dated?.status !== 'not_computable' ||
      typeof dated.code !== 'string' ||
      dated.payload !== null
    )
      fail(`angel_dating quinaries: neither ok nor a typed refusal: ${JSON.stringify(dated)}`);
    console.log(
      `angel_dating quinaries: typed refusal ${dated.code} (${dated.reason}): ${dated.message}`,
    );
  }

  // 5. Switched off again: the state is gone.
  await call('PATCH', '/api/settings/charts', { hebrew: { enabled: false } });
  if (await stateOf(person.id)) fail('a hebrew state is still there after switching off');
  console.log('switched off: no hebrew state');
  console.log('OK');
} catch (e) {
  console.error(`FAIL: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
