// Proves in the REAL image that the built-in Mesoamerican pack ships and computes (SPEC 12.9, MM.3a): runs the image as the deploy docs do
// (read-only root, all capabilities dropped), checks that `mesoamerican-default` is a built-in method pack, that the system is absent from a
// person's charts while `charts.mesoamerican.enabled` is unset, that switching it on gives the Long Count 13.0.0.0.0 and the Calendar Round
// 4 Ajaw 3 K'ank'in for 2012-12-21, with the pack the answer came from and the fixed footer, and that switching it off removes it again.
// The glyph sets (docs/GLYPH-SETS.md) are proven too: the built-in set is in the image (so the web build is needed: no WITH_WEB=0), a LOCAL
// set mounted read-only at /data/glyph-sets is listed and served with its safety headers, a hostile one is absent, an unknown set is
// refused, and the chart does not change with the setting.
//   docker build -f deploy/Dockerfile -t seshatlas:mm3a .
//   node scripts/docker-mesoamerican-smoke.mjs --image seshatlas:mm3a
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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

// Two glyph sets for the data directory, made before boot: `smoke-set` is valid (20 copies of one real 1x1 PNG) and `smoke-bad` has
// one SVG with a script in it. The keys are the `glyph` of the 20 Maya signs in packages/packs/methods/mesoamerican-default/day-signs.yaml.
const KEYS = [
  ...'imix ik akbal kan chikchan kimi manik lamat muluk ok chuwen eb ben ix men kib kaban etznab kawak ajaw'.split(
    ' ',
  ),
].map((k) => `tzolkin-${k}`);
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10v10z"/></svg>';
const sets = join(dir, 'glyph-sets');
function makeSet(id, monochrome, ext, art) {
  const d = join(sets, id);
  mkdirSync(d, { recursive: true });
  const manifest = [
    `id: ${id}`,
    'name: "Smoke test set"',
    'adapter: mesoamerican',
    'kind: tzolkin-day-signs',
    'licence: "CC0-1.0"',
    `monochrome: ${monochrome}`,
    'glyphs:',
    ...KEYS.map((k) => `  ${k}: ${k}.${ext}`),
    '',
  ].join('\n');
  const files = [['set.yaml', manifest], ...KEYS.map((k) => [`${k}.${ext}`, art(k)])];
  // the container's user is not the owner here: the folders and files must be readable by anyone, whatever the umask
  for (const [name, data] of files) {
    writeFileSync(join(d, name), data);
    chmodSync(join(d, name), 0o644);
  }
  for (const p of [sets, d]) chmodSync(p, 0o755);
}
makeSet('smoke-set', false, 'png', () => PNG);
makeSet('smoke-bad', true, 'svg', (k) =>
  k === 'tzolkin-ajaw' ? SVG.replace('</svg>', '<script>alert(1)</script></svg>') : SVG,
);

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

// A call that does not throw on a refusal and does not parse the body: for a status, headers and bytes.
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
  return { res, bytes: Buffer.from(await res.arrayBuffer()) };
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
    '-v',
    `${sets}:/data/glyph-sets:ro`,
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

  // 5. The glyph sets. (a) The built-in set is a static file of the web build: a missing file would answer with the app shell, so the
  // bodies are checked, not only the status.
  const yaml = await raw('GET', '/glyphs/mesoamerican-daysign/set.yaml');
  if (yaml.res.status !== 200 || !yaml.bytes.toString().startsWith('id: mesoamerican-daysign'))
    fail(`the built-in set.yaml is not served: ${yaml.res.status}`);
  const art = await raw('GET', '/glyphs/mesoamerican-daysign/tzolkin-ajaw.svg');
  if (
    art.res.status !== 200 ||
    !art.res.headers.get('content-type')?.startsWith('image/svg+xml') ||
    !/^(<svg|<\?xml)/.test(art.bytes.toString())
  )
    fail(`the built-in tzolkin-ajaw.svg is not an SVG: ${art.res.status}`);
  console.log(
    `built-in glyph set: set.yaml ${yaml.res.status} ${yaml.res.headers.get('content-type')}, tzolkin-ajaw.svg ${art.res.status} ${art.res.headers.get('content-type')} ${art.bytes.length} bytes, starts ${JSON.stringify(art.bytes.toString().slice(0, 5))}`,
  );

  // (b) A local set in the data directory is listed and served; a hostile one is neither.
  const listed = (await call('GET', '/api/glyph-sets')).items;
  const mine = listed.find((i) => i.id === 'smoke-set');
  if (mine?.files !== 20 || mine.monochrome !== false)
    fail(`GET /api/glyph-sets does not list smoke-set: ${JSON.stringify(listed)}`);
  if (listed.some((i) => i.id === 'smoke-bad')) fail('GET /api/glyph-sets lists smoke-bad');
  const pic = await raw('GET', '/api/glyph-sets/smoke-set/tzolkin-ajaw');
  const h = (n) => pic.res.headers.get(n) ?? '';
  if (
    pic.res.status !== 200 ||
    h('content-type') !== 'image/png' ||
    h('x-content-type-options') !== 'nosniff' ||
    !h('content-security-policy').includes('sandbox') ||
    !pic.bytes.equals(PNG)
  )
    fail(
      `smoke-set/tzolkin-ajaw: ${pic.res.status} ${h('content-type')} ${h('content-security-policy')}`,
    );
  for (const key of ['tzolkin-ajaw', 'tzolkin-imix']) {
    const bad = await raw('GET', `/api/glyph-sets/smoke-bad/${key}`);
    if (bad.res.status !== 404) fail(`smoke-bad/${key} answers ${bad.res.status}, not 404`);
  }
  console.log(`GET /api/glyph-sets: ${JSON.stringify(listed)}`);
  console.log(
    `GET /api/glyph-sets/smoke-set/tzolkin-ajaw: ${pic.res.status} ${h('content-type')} ${pic.bytes.length} bytes, nosniff ${h('x-content-type-options')}, csp ${h('content-security-policy')}, cache ${h('cache-control')}`,
  );
  console.log('smoke-bad/tzolkin-ajaw and smoke-bad/tzolkin-imix: 404');

  // (c) The setting takes a listed set, refuses any other id and keeps the stored value; the chart is the same either way.
  await call('PATCH', '/api/settings/charts', { mesoamerican: { enabled: true } });
  const unset = await stateOf(person.id);
  if (unset?.status !== 'ok') fail(`glyph_set unset: expected ok, got ${JSON.stringify(unset)}`);
  const chosen = (v) => v.mesoamerican?.glyph_set;
  const picked = await call('PATCH', '/api/settings/charts', {
    mesoamerican: { glyph_set: 'smoke-set' },
  });
  if (chosen(picked) !== 'smoke-set')
    fail(`glyph_set smoke-set was not stored: ${JSON.stringify(picked.mesoamerican)}`);
  for (const id of ['nope', 'smoke-bad']) {
    const no = await raw('PATCH', '/api/settings/charts', { mesoamerican: { glyph_set: id } });
    const body = JSON.parse(no.bytes.toString());
    if (no.res.status !== 422 || body.errors?.[0]?.code !== 'GLYPH_SET_UNKNOWN')
      fail(`glyph_set ${id}: expected 422 GLYPH_SET_UNKNOWN, got ${no.res.status} ${no.bytes}`);
    console.log(`PATCH glyph_set ${id}: ${no.res.status} ${JSON.stringify(body.errors)}`);
  }
  if (chosen(await call('GET', '/api/settings/charts')) !== 'smoke-set')
    fail('a refused glyph_set changed the stored value');
  const withSet = await stateOf(person.id);
  if (!same(withSet?.payload, unset.payload) || !same(withSet?.rendered_text, unset.rendered_text))
    fail('the chart changed when glyph_set was set: it must be a display option only');
  const cleared = await call('PATCH', '/api/settings/charts', {
    mesoamerican: { glyph_set: null },
  });
  if (chosen(cleared) !== undefined)
    fail(`glyph_set null did not clear it: ${JSON.stringify(cleared.mesoamerican)}`);
  const after = await stateOf(person.id);
  if (!same(after?.payload, unset.payload) || !same(after?.rendered_text, unset.rendered_text))
    fail('the chart changed when glyph_set was cleared');
  await call('PATCH', '/api/settings/charts', { mesoamerican: { enabled: false } });
  console.log(
    'glyph_set: smoke-set stored, nope and smoke-bad refused (422 GLYPH_SET_UNKNOWN), chart unchanged, null clears',
  );
  console.log('OK');
} catch (e) {
  console.error(`FAIL: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
