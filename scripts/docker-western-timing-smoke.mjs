// Proves in the REAL image that the Western timing view ships and answers (SPEC 12.8 and 12.11, MM.4a): runs the image as the deploy docs do
// (read-only root, all capabilities dropped), checks that the built-in `western-astrology` pack serves its `year-lengths.yaml` rows
// (tropical and julian) and its `rulerships.yaml` sets (traditional and modern) through the data view, that the route
// `GET /api/entities/:id/charts/timing` answers 404 like an unknown path while the switch is off, 200 once it is on, that a solar return
// of a made-up birth (1990-06-15 12:00 UT at 51.5 N, 0 E) falls on 2026-06-15 04:53:41 UT to one minute (docs/handoffs/mm-4a-status.md
// 5.2: COMPUTED ONLY, not a published value), that the profection of the year 2020 is age 30, house 7, Pisces, Jupiter (traditional) or
// Neptune (modern) (status 5.3, worked by hand), that a request with no target is the typed state `target_required` and not a default,
// that every answer is `Cache-Control: private, no-store`, and that clearing the switch gives the 404 again.
//   docker build -f deploy/Dockerfile --build-arg WITH_WEB=0 -t seshatlas:mm4a .
//   node scripts/docker-western-timing-smoke.mjs --image seshatlas:mm4a
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18794;
const NAME = `seshatlas-western-timing-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0008';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';
const FOOTER = 'Computed by western-timing v1. This is a calculation, not an interpretation.';
const SOLAR_RETURN_2026 = Date.parse('2026-06-15T04:53:41Z'); // status 5.2, Swiss; Sun crossings agree to a minute across engines
const SOLAR_RETURN_TOLERANCE_MS = 60_000;

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-western-timing-smoke-'));
writeFileSync(join(dir, 'session_secret'), 'smoke-session-secret-'.padEnd(64, 'x'), {
  mode: 0o444,
});

let cookies = '';
let csrf = '';
/** One request; the answer is never an exception, so a 404 can be checked. */
async function raw(method, path, body) {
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
  return { status: res.status, ok: res.ok, headers: res.headers, data };
}
async function call(method, path, body) {
  const r = await raw(method, path, body);
  if (!r.ok) fail(`${method} ${path} -> ${r.status} ${JSON.stringify(r.data).slice(0, 300)}`);
  return r.data;
}

const timingPath = (id, q) => `/api/entities/${id}/charts/timing?${new URLSearchParams(q)}`;
const setTiming = (group) => call('PATCH', '/api/settings/charts', { western_timing: group });
const noStore = (r, what) => {
  const cc = r.headers.get('cache-control') ?? '';
  if (!/no-store/.test(cc)) fail(`${what}: Cache-Control is "${cc}", not no-store`);
};
/** The answer of an `ok` request, with the headers checked. */
async function ok(id, q, what) {
  const r = await raw('GET', timingPath(id, q));
  if (r.status !== 200 || r.data?.status !== 'ok')
    fail(`${what}: expected 200 ok, got ${r.status} ${JSON.stringify(r.data).slice(0, 300)}`);
  noStore(r, what);
  return r.data;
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

  // 1. The built-in pack is in the image and carries the timing tables (a file the build does not copy is missing here).
  const { items } = await call('GET', '/api/methods');
  const packs = items.filter((m) => m.adapter === 'western-astrology');
  console.log(
    `western packs in the container: ${packs.map((m) => `${m.id}@${m.version}`).join(', ') || '(none)'}`,
  );
  const pack = packs.find((m) => m.id === 'western-astrology');
  if (!pack) fail('GET /api/methods does not list western-astrology with that adapter');
  const view = await call('GET', `/api/methods/${encodeURIComponent(pack.id)}/data`);
  const yearLengths = view.data?.year_lengths ?? [];
  const rulerSets = view.data?.rulership_sets ?? [];
  console.log(
    `year_lengths: ${yearLengths.map((x) => `${x.id}=${x.days}`).join(', ') || '(none)'}; rulership_sets: ${rulerSets.map((x) => x.id).join(', ') || '(none)'}`,
  );
  if (yearLengths.map((x) => x.id).join() !== 'tropical,julian')
    fail(
      `the pack data has no year_lengths tropical and julian (year-lengths.yaml missing?): ${JSON.stringify(yearLengths)}`,
    );
  const tropical = yearLengths.find((x) => x.id === 'tropical');
  if (tropical?.days !== 365.2422 || tropical?.default !== true)
    fail(`the default year length is not tropical 365.2422: ${JSON.stringify(tropical)}`);
  if (yearLengths.find((x) => x.id === 'julian')?.days !== 365.25)
    fail(`the julian year length is not 365.25: ${JSON.stringify(yearLengths)}`);
  for (const id of ['traditional', 'modern'])
    if (!rulerSets.some((x) => x.id === id))
      fail(
        `the pack data has no rulership set ${id} (rulerships.yaml missing?): ${JSON.stringify(rulerSets)}`,
      );
  if (rulerSets.find((x) => x.id === 'traditional')?.default !== true)
    fail(`the traditional rulership set is not the default: ${JSON.stringify(rulerSets)}`);

  // 2. A made-up person born 1990-06-15 12:00 UT at 51.5 N, 0 E (fixture birth B, a test value).
  const person = await call('POST', '/api/entities', {
    type: 'person',
    name: 'Smoke Person',
    gender: 'female',
    birth: {
      calendar: 'solar',
      datetime: '1990-06-15T12:00:00+00:00',
      tz: 'UTC',
      time_known: 'exact',
      location: { lat: 51.5, lon: 0 },
    },
  });
  const settings = await call('GET', '/api/settings/charts');
  if (settings.western_timing?.enabled)
    fail(
      `charts.western_timing.enabled should start off, got ${JSON.stringify(settings.western_timing)}`,
    );

  // 3. Off: the route does not exist (the answer of an unknown path), and the same for any query.
  const q = { technique: 'solar-return', target: '2026' };
  const off = await raw('GET', timingPath(person.id, q));
  const nope = await raw('GET', `/api/entities/${person.id}/charts/nope`);
  if (off.status !== 404 || off.data?.code !== 'NOT_FOUND')
    fail(
      `switch off: expected 404 NOT_FOUND, got ${off.status} ${JSON.stringify(off.data).slice(0, 300)}`,
    );
  if (nope.status !== 404) fail(`an unknown path should be 404, got ${nope.status}`);
  console.log('switch off: the route answers 404 NOT_FOUND');

  // 4. On: a solar return and a profection, both with the footer and no-store.
  await setTiming({ enabled: true });
  const sr = await ok(person.id, q, 'solar return 2026');
  const at = Date.parse(sr.payload?.technique?.instant ?? '');
  if (!(Math.abs(at - SOLAR_RETURN_2026) <= SOLAR_RETURN_TOLERANCE_MS))
    fail(
      `the solar return of 2026 is ${sr.payload?.technique?.instant}, not about 2026-06-15T04:53:41Z`,
    );
  if (sr.provider_id !== 'western-timing') fail(`provider_id is ${sr.provider_id}`);
  if (!sr.rendered_text?.en?.endsWith(FOOTER))
    fail(`the English text does not end with the footer: ...${sr.rendered_text?.en?.slice(-120)}`);
  console.log(
    `on: solar return 2026 at ${sr.payload.technique.instant}, text ends with the footer`,
  );

  const prof = await ok(person.id, { technique: 'profection', target: '2020' }, 'profection 2020');
  const want = { age: 30, house: 7, sign: 'pisces', ruler: 'jupiter' };
  if (JSON.stringify(prof.payload?.technique?.profection) !== JSON.stringify(want))
    fail(
      `profection 2020 is ${JSON.stringify(prof.payload?.technique?.profection)}, not ${JSON.stringify(want)}`,
    );
  await setTiming({ profection_rulers: 'modern' });
  const modern = await ok(
    person.id,
    { technique: 'profection', target: '2020' },
    'profection 2020, modern',
  );
  if (modern.payload?.technique?.profection?.ruler !== 'neptune')
    fail(
      `the modern ruler of Pisces is ${modern.payload?.technique?.profection?.ruler}, not neptune`,
    );
  await setTiming({ profection_rulers: null });
  console.log('profection 2020: age 30, house 7, Pisces, Jupiter (traditional) / Neptune (modern)');

  // 5. No target: a typed state, never a default; this answer is not cached either.
  const none = await raw('GET', timingPath(person.id, { technique: 'solar-return' }));
  if (
    none.status !== 200 ||
    none.data?.status !== 'not_computable' ||
    none.data?.code !== 'TARGET_REQUIRED'
  )
    fail(
      `no target: expected 200 not_computable TARGET_REQUIRED, got ${none.status} ${JSON.stringify(none.data).slice(0, 300)}`,
    );
  noStore(none, 'no target');
  console.log('no target: not_computable TARGET_REQUIRED, Cache-Control no-store');

  // 6. Switched off again: the 404 is back (null clears the key).
  await setTiming({ enabled: null });
  const again = await raw('GET', timingPath(person.id, q));
  if (again.status !== 404) fail(`switch cleared: expected 404, got ${again.status}`);
  console.log('switch cleared: the route answers 404 again');
  console.log('OK');
} catch (e) {
  console.error(`FAIL: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
