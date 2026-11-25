// Proves in the REAL image that the extra Western blocks ship and compute (SPEC 12.4 and 12.8, MM.4b): runs the image as the deploy docs do
// (read-only root, all capabilities dropped), checks that the built-in `western-astrology` pack answers with its lot sets and sect rules
// (so the image carries `lots.yaml` and `patterns.yaml`), that a made-up chart has no `lots`, `patterns` or `parallels` while the options
// are unset, that switching the three options on gives the lots (Fortune at about 327.22 degrees for 2000-01-01 12:00 UT at Greenwich,
// Placidus, tropical), the patterns and the declination parallels (mean obliquity near 23.44) with the fixed footer, and that clearing
// the options (null) gives back the very same payload and text.
//   docker build -f deploy/Dockerfile --build-arg WITH_WEB=0 -t seshatlas:mm4b .
//   node scripts/docker-western-blocks-smoke.mjs --image seshatlas:mm4b
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18793;
const NAME = `seshatlas-western-blocks-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0007';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';
const FOOTER = 'Computed by western-astrology v1. This is a calculation, not an interpretation.';
const BLOCKS = ['lots', 'patterns', 'parallels'];
// docs/handoffs/mm-4b-status.md section 5, fixture LA (and packages/core/src/providers/western-lots.test.ts, toBeCloseTo(..., 1)).
const FORTUNE = 327.2177;
const SPIRIT = 81.3081;
const LOT_TOLERANCE = 0.05;
const OBLIQUITY = 23.4393; // mean obliquity of date at J2000 (IAU 2006), rounded to 0.0001
const OBLIQUITY_TOLERANCE = 0.01;

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-western-blocks-smoke-'));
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
    (c) => c.provider_id === 'western-astrology',
  );
const setBlocks = (v) =>
  call('PATCH', '/api/settings/charts', { western: Object.fromEntries(BLOCKS.map((k) => [k, v])) });
const near = (x, want, tol) => typeof x === 'number' && Math.abs(x - want) <= tol;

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

  // 1. The built-in pack is in the image and carries the new tables (a file the build does not copy is missing here).
  const { items } = await call('GET', '/api/methods');
  const packs = items.filter((m) => m.adapter === 'western-astrology');
  console.log(
    `western packs in the container: ${packs.map((m) => `${m.id}@${m.version}`).join(', ') || '(none)'}`,
  );
  const pack = packs.find((m) => m.id === 'western-astrology');
  if (!pack) fail('GET /api/methods does not list western-astrology with that adapter');
  const view = await call('GET', `/api/methods/${encodeURIComponent(pack.id)}/data`);
  const ids = (xs) => (Array.isArray(xs) ? xs.map((x) => x.id) : []);
  const lotSets = ids(view.data?.lot_sets);
  const sectRules = ids(view.data?.sect_rules);
  console.log(
    `lot_sets: ${lotSets.join(', ') || '(none)'}; sect_rules: ${sectRules.join(', ') || '(none)'}`,
  );
  if (!lotSets.includes('reversed') || !lotSets.includes('ptolemy-lilly'))
    fail(
      `the pack data has no lot_sets reversed and ptolemy-lilly (lots.yaml missing?): ${JSON.stringify(view.data?.lot_sets)}`,
    );
  if (!sectRules.includes('sun-house') || !sectRules.includes('sun-horizon'))
    fail(
      `the pack data has no sect_rules sun-house and sun-horizon: ${JSON.stringify(view.data?.sect_rules)}`,
    );

  // 2. A made-up person born 2000-01-01 12:00 UT at Greenwich; the options are unset, so the chart is the one there was before.
  const person = await call('POST', '/api/entities', {
    type: 'person',
    name: 'Smoke Person',
    gender: 'female',
    birth: {
      calendar: 'solar',
      datetime: '2000-01-01T12:00:00+00:00',
      tz: 'Europe/London',
      time_known: 'exact',
      location: { name: 'Greenwich', lat: 51.4779, lon: -0.0015 },
    },
  });
  const settings = await call('GET', '/api/settings/charts');
  for (const k of BLOCKS)
    if (settings.western?.[k])
      fail(`charts.western.${k} should start off, got ${JSON.stringify(settings.western)}`);
  const base = await stateOf(person.id);
  if (base?.status !== 'ok')
    fail(`western chart: expected status ok, got ${JSON.stringify(base)?.slice(0, 300)}`);
  if (base.payload?.natal?.status !== 'ok')
    fail(
      `western natal: expected status ok, got ${JSON.stringify(base.payload?.natal)?.slice(0, 300)}`,
    );
  for (const k of BLOCKS)
    if (k in base.payload.natal) fail(`natal.${k} is present while the option is unset`);
  console.log('options unset: natal has no lots, patterns or parallels');

  // 3. Switched on: each block says ok, the lots and the obliquity match the status file, the footer is the fixed one.
  await setBlocks(true);
  const on = await stateOf(person.id);
  if (on?.status !== 'ok')
    fail(`options on: expected status ok, got ${JSON.stringify(on)?.slice(0, 300)}`);
  const n = on.payload?.natal;
  for (const k of BLOCKS)
    if (n?.[k]?.status !== 'ok')
      fail(`options on: natal.${k} is ${JSON.stringify(n?.[k])?.slice(0, 300)}, not status ok`);
  const lotAt = (id) => n.lots.lots?.find((l) => l.lot === id);
  const fortune = lotAt('fortune');
  const spirit = lotAt('spirit');
  if (!near(fortune?.longitude, FORTUNE, LOT_TOLERANCE))
    fail(`Fortune is ${JSON.stringify(fortune)}, not about ${FORTUNE}`);
  if (!near(spirit?.longitude, SPIRIT, LOT_TOLERANCE))
    fail(`Spirit is ${JSON.stringify(spirit)}, not about ${SPIRIT}`);
  if (n.lots.sect?.chart !== 'day')
    fail(`the chart is a day chart, got sect ${JSON.stringify(n.lots.sect)}`);
  if (!Array.isArray(n.patterns.found))
    fail(`natal.patterns.found is not a list: ${JSON.stringify(n.patterns)?.slice(0, 300)}`);
  if (!near(n.parallels.obliquity, OBLIQUITY, OBLIQUITY_TOLERANCE))
    fail(`obliquity is ${JSON.stringify(n.parallels.obliquity)}, not about ${OBLIQUITY}`);
  console.log(
    `on: Fortune ${fortune.longitude} (${fortune.sign} ${fortune.degree}, house ${fortune.house}), Spirit ${spirit.longitude}, ${n.patterns.found.length} pattern(s), ${n.parallels.pairs?.length ?? '?'} parallel pair(s), obliquity ${n.parallels.obliquity}`,
  );
  for (const [h, re] of [
    ['Lots', /^### Lots$/m],
    ['Aspect patterns', /^### Aspect patterns$/m],
    ['Declination parallels', /^### Declination parallels$/m],
  ])
    if (!re.test(on.rendered_text?.en ?? '')) fail(`the English text has no "### ${h}" section`);
  if (!on.rendered_text?.en?.endsWith(FOOTER))
    fail(`the English text does not end with the footer: ...${on.rendered_text?.en?.slice(-120)}`);

  // 4. Cleared (null): the keys are gone and the payload and text are the ones of step 2, byte for byte.
  await setBlocks(null);
  const off = await stateOf(person.id);
  if (off?.status !== 'ok')
    fail(`options cleared: expected status ok, got ${JSON.stringify(off)?.slice(0, 300)}`);
  for (const k of BLOCKS)
    if (k in off.payload.natal) fail(`natal.${k} is still there after clearing the option`);
  if (JSON.stringify(off.payload) !== JSON.stringify(base.payload))
    fail('the payload after clearing the options is not the payload of step 2');
  if (JSON.stringify(off.rendered_text) !== JSON.stringify(base.rendered_text))
    fail('the text after clearing the options is not the text of step 2');
  console.log('options cleared: the payload and text equal those of step 2');
  console.log('OK');
} catch (e) {
  console.error(`FAIL: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
