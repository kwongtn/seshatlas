// Proves in the REAL image that the built-in Human Design pack ships and computes (SPEC 12.12, MM.6): runs the image as the deploy docs
// do (read-only root, all capabilities dropped), checks that `human-design-default` is a built-in method pack, that the system is absent
// from a person's charts while `charts.human_design.enabled` is unset, and that switching it on gives, for the Brussels test vector
// (status 7.4 and 7.6: gate.line cells from an MIT test file, not published values; the design instant and the derived items computed,
// not published values), the design instant, the 26 cells, the defined centres and channels, the type, the authority, the profile, the
// definition and the cross. Then: `node` and `school` change the payload's options and a school the pack lacks is refused; clearing
// them gives the first payload back byte for byte; a date-only birth is the typed state for BIRTH_TIME_UNKNOWN; and switching off
// removes the state and gives the settings back as they were.
//   docker build -f deploy/Dockerfile -t seshatlas:mm6 .
//   node scripts/docker-human-design-smoke.mjs --image seshatlas:mm6 [--port 18795]
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18795;
// `--name <container>` is optional (the default is the old name), so that a run can be kept apart from another container on the machine.
const NAME = args.includes('--name')
  ? args[args.indexOf('--name') + 1]
  : `seshatlas-human-design-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0009';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';
const FOOTER = 'Computed by human-design v1. This is a calculation, not an interpretation.';

// Brussels, 1992-12-09 00:35 (UTC 1992-12-08T23:35Z). Gate.line in the order sun, earth, moon, north node, south node, mercury to pluto.
const BODIES = [
  'sun',
  'earth',
  'moon',
  'north_node',
  'south_node',
  'mercury',
  'venus',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
];
const BIRTH = '26.1 45.1 20.5 26.5 45.5 14.3 60.5 56.1 48.2 13.1 54.2 54.3 43.6'.split(' ');
const DESIGN = '47.3 22.3 63.4 11.5 12.5 64.5 48.5 15.2 6.2 19.6 38.5 54.2 43.2'.split(' ');
const DESIGN_INSTANT = '1992-09-11T15:51:17.044Z';

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-human-design-smoke-'));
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
    (c) => c.provider_id === 'human-design',
  );
const hd = (body) => call('PATCH', '/api/settings/charts', { human_design: body });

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
    .filter((m) => m.adapter === 'human-design')
    .map((m) => `${m.id}@${m.version}`);
  console.log(`human-design packs in the container: ${packs.join(', ') || '(none)'}`);
  if (!packs.some((p) => p.startsWith('human-design-default@')))
    fail('GET /api/methods does not list human-design-default with adapter human-design');
  const eph = await call('GET', '/api/ephemeris');
  console.log(`ephemeris backend: ${eph.backend}`);

  // 2. Made-up people: the Brussels test vector, and the same day with no time of birth. The system is off until switched on.
  const brussels = {
    calendar: 'solar',
    datetime: '1992-12-09T00:35:00+01:00',
    tz: 'Europe/Brussels',
    time_known: 'exact',
    location: { name: 'Brussels', lat: 50.8467, lon: 4.3525 },
  };
  const person = await call('POST', '/api/entities', {
    type: 'person',
    name: 'Smoke Person',
    gender: 'female',
    birth: brussels,
  });
  const dateOnly = await call('POST', '/api/entities', {
    type: 'person',
    name: 'Smoke Dateonly',
    gender: 'female',
    birth: { ...brussels, datetime: '1992-12-09T00:00:00+01:00', time_known: 'date_only' },
  });
  const original = (await call('GET', '/api/settings/charts')).human_design;
  if (original?.enabled !== false)
    fail(`charts.human_design.enabled should start off, got ${JSON.stringify(original)}`);
  if (await stateOf(person.id)) fail('a human-design state exists while the switch is unset');
  console.log(`switch unset: no human-design state (settings ${JSON.stringify(original)})`);

  // 3. Switched on: the design instant, the 26 cells, the derived items, the pack, the fixed footer.
  await hd({ enabled: true });
  const on = await stateOf(person.id);
  if (on?.status !== 'ok') fail(`switched on: expected status ok, got ${JSON.stringify(on)}`);
  const p = on.payload;
  console.log(
    `on: design ${p?.design_instant}, type ${p?.type_id}, authority ${p?.authority_id}, profile ${p?.profile}, ${p?.definition_id}, cross ${JSON.stringify(p?.cross)}, pack ${p?.pack?.pack}`,
  );
  if (p?.design_instant !== DESIGN_INSTANT)
    fail(`design instant is ${p?.design_instant}, not ${DESIGN_INSTANT}`);
  for (const [set, want] of [
    ['birth', BIRTH],
    ['design', DESIGN],
  ]) {
    const rows = p?.[set];
    if (!Array.isArray(rows) || rows.length !== 13) fail(`${set} has ${rows?.length} rows, not 13`);
    rows.forEach((r, i) => {
      if (r.body !== BODIES[i]) fail(`${set}[${i}] is ${r.body}, not ${BODIES[i]}`);
      if (`${r.gate}.${r.line}` !== want[i])
        fail(`${set} ${r.body}: ${r.gate}.${r.line}, not ${want[i]}`);
      for (const [k, max] of [
        ['colour', 6],
        ['tone', 6],
        ['base', 5],
      ])
        if (!(r[k] >= 1 && r[k] <= max)) fail(`${set} ${r.body}: ${k} ${r[k]} is out of 1..${max}`);
    });
  }
  // The Sun's own cells (status 7.1 and 7.2: computed, not published values).
  const cell = (r) => `${r.gate}.${r.line}.${r.colour}.${r.tone}.${r.base}`;
  if (cell(p.birth[0]) !== '26.1.1.6.5') fail(`birth Sun is ${cell(p.birth[0])}, not 26.1.1.6.5`);
  if (cell(p.design[0]) !== '47.3.2.5.4')
    fail(`design Sun is ${cell(p.design[0])}, not 47.3.2.5.4`);
  if (!same(p.centres, ['centre-1', 'centre-2', 'centre-3', 'centre-7']))
    fail(`centres are ${JSON.stringify(p.centres)}`);
  if (!same(p.channels, ['11-56', '12-22', '47-64']))
    fail(`channels are ${JSON.stringify(p.channels)}`);
  if (p.type_id !== 'type-4') fail(`type is ${p.type_id}, not type-4`);
  if (p.authority_id !== 'authority-1') fail(`authority is ${p.authority_id}, not authority-1`);
  if (p.profile !== '1/3') fail(`profile is ${p.profile}, not 1/3`);
  if (p.definition_id !== 'definition-1') fail(`definition is ${p.definition_id}`);
  if (!same(p.cross, { angle_id: 'angle-1', gates: [26, 45, 47, 22] }))
    fail(`cross is ${JSON.stringify(p.cross)}`);
  if (!same(p.options, { node: 'true', school: 'default' }))
    fail(`options are ${JSON.stringify(p.options)}`);
  if (!String(p.pack?.pack).startsWith('human-design-default@'))
    fail(`the answer did not come from the built-in pack: pack ${JSON.stringify(p.pack)}`);
  if (!on.rendered_text?.en?.endsWith(FOOTER))
    fail(`the English text does not end with the footer: ...${on.rendered_text?.en?.slice(-120)}`);
  if (/Rave|bodygraph|incarnation/i.test(JSON.stringify(on)))
    fail('the chart carries a word the product refuses');
  console.log(
    'on: design instant, 26 cells, centres, channels, type-4, authority-1, 1/3, definition-1, angle-1 [26, 45, 47, 22]',
  );

  // 4. A date-only birth is the typed state, never a guess.
  const typed = await stateOf(dateOnly.id);
  if (
    typed?.status !== 'not_computable' ||
    typed.code !== 'BIRTH_TIME_UNKNOWN' ||
    typed.reason !== 'birth_time_unknown' ||
    typed.payload !== null
  )
    fail(`date-only birth: expected BIRTH_TIME_UNKNOWN, got ${JSON.stringify(typed)}`);
  console.log('date-only birth: not_computable, BIRTH_TIME_UNKNOWN');

  // 5. node and school reach the payload; a school the pack lacks is refused and changes nothing.
  await hd({ node: 'mean', school: 'type-narrow' });
  const opts = await stateOf(person.id);
  if (opts?.status !== 'ok') fail(`node mean, school type-narrow: not ok: ${JSON.stringify(opts)}`);
  if (!same(opts.payload.options, { node: 'mean', school: 'type-narrow' }))
    fail(`options are ${JSON.stringify(opts.payload.options)}`);
  if (opts.payload.pack?.school !== 'type-narrow')
    fail(`pack school is ${opts.payload.pack?.school}, not type-narrow`);
  if (opts.payload.design_instant !== DESIGN_INSTANT || opts.payload.type_id !== 'type-4')
    fail('the school or the node moved the design instant or the type of the Brussels chart');
  console.log(`node mean, school type-narrow: options ${JSON.stringify(opts.payload.options)}`);
  let refused = '';
  try {
    await hd({ school: 'no-such-school' });
  } catch (e) {
    refused = e instanceof Error ? e.message : String(e);
  }
  if (!refused.includes('CHART_SCHOOL_UNKNOWN'))
    fail(`an unknown school was not refused: ${refused || 'accepted'}`);
  if ((await call('GET', '/api/settings/charts')).human_design?.school !== 'type-narrow')
    fail('a refused school changed the setting');
  console.log(`unknown school refused: ${refused.slice(0, 120)}`);

  // 6. The options cleared: the first payload comes back byte for byte.
  await hd({ node: 'true', school: null });
  const back = await stateOf(person.id);
  if (JSON.stringify(back?.payload) !== JSON.stringify(p))
    fail(
      `options cleared: the payload differs from the first one:\n${JSON.stringify(back?.payload)}\n${JSON.stringify(p)}`,
    );
  console.log('options cleared: the payload is the first payload again, byte for byte');

  // 7. Switched off again: the state is gone and the settings are as they were.
  await hd({ enabled: false });
  if (await stateOf(person.id)) fail('a human-design state is still there after switching off');
  const after = (await call('GET', '/api/settings/charts')).human_design;
  if (!same(after, original))
    fail(`settings after switching off ${JSON.stringify(after)}, were ${JSON.stringify(original)}`);
  console.log('switched off: no human-design state, settings as at the start');
  console.log('OK');
} catch (e) {
  console.error(`FAIL: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
