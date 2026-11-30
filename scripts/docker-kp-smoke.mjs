// Proves in the REAL image that the built-in KP pack ships and computes (SPEC 12.17, MM.5c): runs the image as the deploy docs do
// (read-only root, all capabilities dropped), checks that `kp-default` is a built-in method pack, that the system is absent from a
// person's charts while `charts.kp.enabled` is unset, and that switching it on gives, for the probe (status 7.3, Ayodhya, 1990-01-15
// 12:00 IST; every value COMPUTED on the Swiss backend, not a published value): the nine bodies with their sign, star, sub and sub-sub
// lords (the Moon in row 98: Purva Phalguni, Venus, Jupiter, Venus) and the twelve Placidus cusps (cusp 1 at 9.1200 degrees, Mars, Ketu,
// Jupiter, Rahu). Then: a cusp just above a sub boundary belongs to the later part (status 7.4, Coimbatore, the mean node); inside the
// polar circle the cusps are Porphyry and say so; a birth with no place keeps the nine bodies and says `location_required` for the
// cusps; a date-only birth is the typed state for BIRTH_TIME_UNKNOWN; the options reach the payload (the mean node, the sub-sub level
// off) and an unknown school, a value outside a closed list and a key that is not an option (the ayanamsa, the house system) are
// refused; clearing them gives the first payload back byte for byte; and switching off removes the state and gives the settings back.
// Since MM.D wave 3 the same run asks the one export route for the KP sub lord picture: the nine planets and, with the birth place, the
// twelve cusps with the lords pinned below; without the place, or with the place withheld, the planets only and no cusp mark.
//   docker build -f deploy/Dockerfile -t seshatlas:mm5c .
//   node scripts/docker-kp-smoke.mjs --image seshatlas:mm5c [--port 18797]
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18797;
const NAME = `seshatlas-kp-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0010';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';
const FOOTER = 'Computed by kp v1. This is a calculation, not an interpretation.';
const AS_OF = '2026-06-15';

/** The probe of status 7.3: a place chosen as a coordinate pair (Ayodhya), not a person's place. */
const PROBE = {
  calendar: 'solar',
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: { name: 'Ayodhya', lat: 26.7922, lon: 82.1998 },
};
const NO_PLACE = { ...PROBE, location: undefined };
const DATE_ONLY = { ...PROBE, datetime: '1990-01-15T00:00:00+05:30', time_known: 'date_only' };
/** The instant and place of F1 of status 7.4 (Coimbatore, a coordinate pair): cusp 1 lies 0.09 arcsecond above a sub boundary. */
const F1 = {
  calendar: 'solar',
  datetime: '2024-02-05T00:31:13.322+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: { name: 'Coimbatore', lat: 11.020085773931049, lon: 76.98319647719487 },
};
/** Tromso (a coordinate pair): inside the polar circle, where Placidus is undefined. */
const POLAR = { ...PROBE, location: { name: 'Tromso', lat: 69.65, lon: 18.96 } };

// The nine bodies (server pins of kp-vectors.test.ts, computed, not published values): body, longitude (4 places), rashi, nakshatra,
// then the sign lord, the star lord, the sub lord and the sub-sub lord.
const BODIES = [
  ['sun', '271.2203', 'makara', 'uttara-ashadha', 'saturn', 'sun', 'rahu', 'mars'],
  ['moon', '141.0062', 'simha', 'purva-phalguni', 'sun', 'venus', 'jupiter', 'venus'],
  ['mars', '236.1214', 'vrischika', 'jyeshtha', 'mars', 'mercury', 'jupiter', 'jupiter'],
  ['mercury', '257.8890', 'dhanu', 'purva-ashadha', 'jupiter', 'venus', 'mars', 'venus'],
  ['jupiter', '69.7684', 'mithuna', 'ardra', 'mercury', 'rahu', 'jupiter', 'venus'],
  ['venus', '277.1969', 'makara', 'uttara-ashadha', 'saturn', 'sun', 'ketu', 'sun'],
  ['saturn', '263.6629', 'dhanu', 'purva-ashadha', 'jupiter', 'venus', 'saturn', 'rahu'],
  ['rahu', '292.9481', 'makara', 'shravana', 'saturn', 'moon', 'sun', 'jupiter'],
  ['ketu', '112.9481', 'karka', 'ashlesha', 'moon', 'mercury', 'moon', 'mercury'],
];
const CUSPS = [
  ['1', '9.1200', 'mesha', 'ashvini', 'mars', 'ketu', 'jupiter', 'rahu'],
  ['2', '39.9458', 'vrishabha', 'krittika', 'venus', 'sun', 'venus', 'ketu'],
  ['3', '64.8771', 'mithuna', 'mrigashira', 'mercury', 'mars', 'venus', 'ketu'],
  ['4', '88.7383', 'mithuna', 'punarvasu', 'mercury', 'jupiter', 'venus', 'ketu'],
  ['5', '115.4947', 'karka', 'ashlesha', 'moon', 'mercury', 'rahu', 'venus'],
  ['6', '148.9221', 'simha', 'uttara-phalguni', 'sun', 'sun', 'mars', 'mercury'],
  ['7', '189.1200', 'tula', 'swati', 'venus', 'rahu', 'jupiter', 'saturn'],
  ['8', '219.9458', 'vrischika', 'anuradha', 'mars', 'saturn', 'venus', 'mercury'],
  ['9', '244.8771', 'dhanu', 'mula', 'jupiter', 'ketu', 'mars', 'rahu'],
  ['10', '268.7383', 'dhanu', 'uttara-ashadha', 'jupiter', 'sun', 'mars', 'saturn'],
  ['11', '295.4947', 'makara', 'dhanishta', 'saturn', 'mars', 'rahu', 'venus'],
  ['12', '328.9221', 'kumbha', 'purva-bhadrapada', 'saturn', 'jupiter', 'sun', 'rahu'],
];

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-kp-smoke-'));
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

/** A POST whose answer is not JSON (a picture): the status, the headers and the text. */
async function picture(id, body) {
  const res = await fetch(`${BASE}/api/entities/${id}/charts/export`, {
    method: 'POST',
    headers: {
      origin: BASE,
      cookie: cookies,
      'x-csrf-token': csrf,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      chart: 'kp-sublords',
      format: 'svg',
      theme: 'light',
      header: 'minimal',
      as_of: AS_OF,
      language: 'en',
      options: { density: 'full' },
      text_mode: 'live',
      preview: true,
      ...body,
    }),
  });
  const bytes = Buffer.from(await res.arrayBuffer());
  return { status: res.status, bytes, text: bytes.toString('utf8') };
}
/** The settings as the API holds them now, without what a PUT must not carry, with the redaction of a file and of the clipboard. */
async function redact(defaults, options = {}) {
  const {
    ics_feed_url: _f,
    updated_at: _u,
    providers: _p,
    ...fresh
  } = await call('GET', '/api/settings');
  await call('PUT', '/api/settings', {
    ...fresh,
    redaction_defaults: defaults,
    redaction_options: { ...fresh.redaction_options, ...options },
  });
}
const cap = (w) => w[0].toUpperCase() + w.slice(1);

const stateOf = async (id) =>
  (await call('GET', `/api/entities/${id}/charts?as_of=${AS_OF}`)).charts.find(
    (c) => c.provider_id === 'kp',
  );
const kp = (body) => call('PATCH', '/api/settings/charts', { kp: body });
const refusedWith = async (body) => {
  try {
    await kp(body);
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  return '';
};
/** A row of the payload as `[longitude (4 places), rashi, nakshatra, sign, star, sub, sub-sub]`, with the body or cusp first. */
const cells = (key, r) => [
  String(key),
  r.longitude.toFixed(4),
  r.rashi,
  r.nakshatra,
  r.sign_lord,
  r.star_lord,
  r.sub_lord,
  r.sub_sub_lord,
];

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
  const packs = items.filter((m) => m.adapter === 'kp').map((m) => `${m.id}@${m.version}`);
  console.log(`kp packs in the container: ${packs.join(', ') || '(none)'}`);
  if (!packs.some((p) => p.startsWith('kp-default@')))
    fail('GET /api/methods does not list kp-default with adapter kp');
  const eph = await call('GET', '/api/ephemeris');
  console.log(`ephemeris backend: ${eph.backend}`);
  if (eph.backend !== 'swiss')
    fail('the sidereal zodiac, the nodes and the houses need the Swiss backend');

  // 2. Made-up people: the probe, the same birth with no place, the same day with no time, F1 and the polar place. Off until switched on.
  const mk = (name, birth) =>
    call('POST', '/api/entities', { type: 'person', name, gender: 'female', birth });
  const person = await mk('Smoke Person', PROBE);
  const bare = await mk('Smoke Noplace', NO_PLACE);
  const dateOnly = await mk('Smoke Dateonly', DATE_ONLY);
  const f1 = await mk('Smoke Coimbatore', F1);
  const polar = await mk('Smoke Polar', POLAR);
  const original = (await call('GET', '/api/settings/charts')).kp;
  if (!same(original, { enabled: false, node: 'true', sub_sub: true, school: null }))
    fail(`charts.kp should start off with the defaults, got ${JSON.stringify(original)}`);
  if (await stateOf(person.id)) fail('a kp state exists while the switch is unset');
  console.log(`switch unset: no kp state (settings ${JSON.stringify(original)})`);

  // 3. Switched on: the probe of status 7.3.
  await kp({ enabled: true });
  const on = await stateOf(person.id);
  if (on?.status !== 'ok') fail(`switched on: expected status ok, got ${JSON.stringify(on)}`);
  const p = on.payload;
  console.log(
    `on: Moon ${p.planets[1]?.nakshatra}, lords ${p.planets[1]?.sign_lord}/${p.planets[1]?.star_lord}/${p.planets[1]?.sub_lord}/${p.planets[1]?.sub_sub_lord}, cusp 1 ${p.cusps.rows?.[0]?.longitude}, pack ${p.pack?.pack}`,
  );
  if (
    !same(Object.keys(p), [
      'planets',
      'cusps',
      'library',
      'options',
      'pack',
      'approximate_time',
      'table',
      'labels',
    ])
  )
    fail(`payload keys are ${JSON.stringify(Object.keys(p))}`);
  if (
    !same(p.options, {
      ayanamsa: 'krishnamurti',
      ayanamsa_degrees: 23.624602,
      node: 'true',
      sub_sub: true,
      house_system: 'placidus',
    })
  )
    fail(`options are ${JSON.stringify(p.options)}`);
  if (p.planets.length !== 9) fail(`${p.planets.length} bodies, not 9`);
  for (const [i, [body, lon, ...rest]] of BODIES.entries()) {
    const g = p.planets[i];
    if (g?.body !== body || !same(cells(body, g).slice(1), [lon, ...rest]))
      fail(`body ${body}: ${JSON.stringify(g)}`);
  }
  if (
    p.cusps.status !== 'ok' ||
    p.cusps.system !== 'placidus' ||
    p.cusps.used !== 'placidus' ||
    p.cusps.fallback !== null
  )
    fail(`cusps are ${JSON.stringify(p.cusps).slice(0, 200)}`);
  if (p.cusps.rows.length !== 12) fail(`${p.cusps.rows.length} cusps, not 12`);
  for (const [i, [n, lon, ...rest]] of CUSPS.entries()) {
    const c = p.cusps.rows[i];
    if (c?.cusp !== i + 1 || !same(cells(n, c).slice(1), [lon, ...rest]))
      fail(`cusp ${n}: ${JSON.stringify(c)}`);
  }
  if (JSON.stringify(p).match(/"(row|house|retrograde|significators?|ruling\w*)":/))
    fail(
      'the payload carries a row number, a house, a retrograde flag, a significator or a ruling planet',
    );
  if (!String(p.pack?.pack).startsWith('kp-default@') || p.pack.school !== 'default')
    fail(`the answer did not come from the built-in pack: pack ${JSON.stringify(p.pack)}`);
  if (typeof p.library?.swisseph !== 'string') fail(`library is ${JSON.stringify(p.library)}`);
  const text = on.rendered_text?.en ?? '';
  if (!text.trimEnd().endsWith(FOOTER))
    fail(`the English text does not end with the footer: ...${text.slice(-120)}`);
  for (const line of [
    '| Moon | 141.0062 | Simha | 21.0062 | Purva Phalguni | Sun | Venus | Jupiter | Venus |',
    '| 1 | 9.1200 | Mesha | 9.1200 | Ashvini | Mars | Ketu | Jupiter | Rahu |',
    'Ayanamsa: Krishnamurti, 23.624602',
  ])
    if (!text.includes(line)) fail(`the English text lacks: ${line}`);
  if (text.includes('[phone]')) fail('the English text holds [phone]');
  if (
    /\b(good|bad|auspicious|inauspicious|lucky|unlucky|benefic|malefic|favou?rable|significators?|ruling)\b/i.test(
      text,
    )
  )
    fail('the text carries a word the product refuses');
  console.log(
    'on: nine bodies and twelve Placidus cusps with their four lords, the text with the footer, no [phone]',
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

  // 5. No place: the nine bodies stay; the cusps say why they are not shown.
  const np = (await stateOf(bare.id))?.payload;
  if (!np) fail('a birth with no place gave no chart');
  if (!same(np.planets, p.planets)) fail('no place: the planets differ');
  if (!same(np.cusps, { status: 'unavailable', reason: 'location_required' }))
    fail(`no place: cusps are ${JSON.stringify(np.cusps)}`);
  console.log('no place: the nine bodies kept; cusps: location_required');

  // 5b. MM.D wave 3: the sub lord picture through the one export route. The lords of the nine planets and of the twelve cusps are the pinned
  // ones above (the file says them in its description, in the order sign, star, sub and sub-sub). Without the birth place the nine planets
  // stay, no cusp is drawn and the file says why; with the place withheld by the redaction setting the file is the same as for a birth
  // with no place at all and says nothing of a place. (`redact` reads the settings afresh: a PUT of an older copy would put the chart
  // settings back as they were.)
  await redact({ clipboard: 'none', file: 'none' });
  const lordLines = (rows, word) =>
    rows.map(([n, , , , ...lords]) => `${word(n)}: ${lords.map(cap).join(', ')}`);
  const planetLines = lordLines(BODIES, cap);
  const cuspLines = lordLines(CUSPS, (n) => `Cusp ${n}`);
  const open = await picture(person.id, {});
  if (
    open.status !== 200 ||
    !open.text.startsWith('<svg') ||
    !open.text.includes('KP sub lord table')
  )
    fail(`kp-sublords: ${open.status} ${open.text.slice(0, 200)}`);
  for (const line of [...planetLines, ...cuspLines])
    if (!open.text.includes(line)) fail(`the picture does not say: ${line}`);
  if (!/id="houses"/.test(open.text)) fail('with the place: no cusp marks');
  const free = await picture(bare.id, {});
  for (const line of planetLines) if (!free.text.includes(line)) fail(`no place: lacks ${line}`);
  if (
    free.status !== 200 ||
    /Cusp \d|id="houses"/.test(free.text) ||
    !free.text.includes('No cusps: the birth place is not known.')
  )
    fail('no place: the file holds a cusp or does not say why there is none');
  for (const [name, t] of [
    ['place', open.text],
    ['no place', free.text],
  ])
    if (/Smoke|Ayodhya|26\.7922|82\.1998|1990-01-15|Asia\/|\+05:30/.test(t))
      fail(`${name}: the picture carries the person, the date or the place`);
  if ((await picture(person.id, {})).text !== open.text)
    fail('kp-sublords is not the same bytes twice');
  const png = (await picture(person.id, { format: 'png', png_size: 1200, text_mode: undefined }))
    .bytes;
  if (
    png.subarray(1, 4).toString() !== 'PNG' ||
    Math.max(png.readUInt32BE(16), png.readUInt32BE(20)) !== 1200
  )
    fail('the KP PNG is not a 1200 px PNG');
  await redact(
    { clipboard: 'pseudonymize', file: 'pseudonymize' },
    { keep_birth_data: true, keep_locations: false, coarsen_dates: null },
  );
  const held = await picture(person.id, {});
  const noneHeld = await picture(bare.id, {});
  if (held.status !== 200 || /Cusp \d|id="houses"/.test(held.text) || held.text !== noneHeld.text)
    fail('place withheld: the file holds a cusp, or differs from the one of a birth with no place');
  await redact({ clipboard: 'strip', file: 'strip' });
  const stripped = await picture(person.id, {});
  if (stripped.status !== 409 || !stripped.text.includes('CHARTS_WITHHELD'))
    fail(`under strip: expected 409 CHARTS_WITHHELD, got ${stripped.status}`);
  await redact({ clipboard: 'none', file: 'none' });
  const noTime = await picture(dateOnly.id, {});
  if (noTime.status !== 422 || !noTime.text.includes('CHART_NOT_COMPUTABLE'))
    fail(`date-only birth: expected 422 CHART_NOT_COMPUTABLE, got ${noTime.status}`);
  const keptFile = await picture(person.id, { preview: false });
  const records = (await call('GET', `/api/entities/${person.id}`)).left_system.exports;
  if (
    keptFile.status !== 200 ||
    records.filter((r) => r.chart_ref?.view === 'kp-sublords').length !== 1
  )
    fail(`kp-sublords: a saved file wrote ${records.length} records (${keptFile.status})`);
  console.log(
    'wave 3 picture: nine planets and twelve cusps with the pinned lords in the file, the same bytes twice, a 1200 px PNG; no place: the planets only, no cusp mark, the file says why; place withheld: the same file as no place, no cusp; strip 409; date-only 422; one record',
  );

  // 6. The boundary case (status 7.4; computed, not a published value): cusp 1 of F1 lies 0.09 arcsecond above the sub boundary 201 deg
  // 46'40" and belongs to the later part. And inside the polar circle the cusps are Porphyry, said so, never refused.
  await kp({ node: 'mean' });
  const c1 = (await stateOf(f1.id))?.payload?.cusps?.rows?.[0];
  if (
    !c1 ||
    !(c1.longitude > 201.777778 && c1.longitude < 201.777807) ||
    !same(
      [c1.rashi, c1.sign_lord, c1.star_lord, c1.sub_lord, c1.sub_sub_lord],
      ['tula', 'venus', 'jupiter', 'saturn', 'saturn'],
    )
  )
    fail(`F1 cusp 1 (boundary case) is ${JSON.stringify(c1)}`);
  await kp({ node: 'true' });
  const pc = (await stateOf(polar.id))?.payload?.cusps;
  if (
    pc?.status !== 'ok' ||
    pc.system !== 'placidus' ||
    pc.used !== 'porphyry' ||
    pc.fallback !== 'polar_latitude' ||
    pc.rows.length !== 12
  )
    fail(`the polar cusps are ${JSON.stringify(pc)?.slice(0, 200)}`);
  if (!(await stateOf(polar.id)).rendered_text.en.includes('Porphyry'))
    fail('the polar text does not say Porphyry');
  console.log(
    'boundary: cusp 1 on the later part (Saturn, Saturn); polar: Porphyry with fallback polar_latitude',
  );

  // 7. The options reach the payload; what the provider does not offer is refused and changes nothing.
  await kp({ node: 'mean' });
  const mean = (await stateOf(person.id)).payload;
  const r = mean.planets[7];
  if (
    !same(
      [r.nakshatra, r.sign_lord, r.star_lord, r.sub_lord, r.sub_sub_lord],
      ['dhanishta', 'saturn', 'mars', 'mars', 'moon'],
    )
  )
    fail(`mean node: Rahu is ${JSON.stringify(r)}`);
  if (mean.options.node !== 'mean') fail('the mean node is not recorded');
  await kp({ node: 'true', sub_sub: false });
  const flat = (await stateOf(person.id)).payload;
  if (flat.options.sub_sub !== false) fail('sub_sub off is not recorded');
  for (const x of [...flat.planets, ...flat.cusps.rows])
    if (x.sub_sub_lord !== null) fail(`sub_sub off: ${JSON.stringify(x)}`);
  if (!(await stateOf(person.id)).rendered_text.en.includes('Sub-sub level: off'))
    fail('the text does not say the sub-sub level is off');
  console.log(
    'options: mean node (Rahu in Dhanishta, sub lord Mars), sub-sub level off (null, left out)',
  );
  const before = (await call('GET', '/api/settings/charts')).kp;
  const refusals = [
    [{ node: 'sideways' }, ''],
    [{ sub_sub: 'maybe' }, ''],
    [{ ayanamsa: 'lahiri' }, ''],
    [{ house_system: 'whole-sign' }, ''],
    [{ school: 'no-such-school' }, 'CHART_SCHOOL_UNKNOWN'],
  ];
  for (const [body, want] of refusals) {
    const msg = await refusedWith(body);
    if (msg === '' || !msg.includes(want))
      fail(
        `${JSON.stringify(body)} was not refused${want ? ` with ${want}` : ''}: ${msg || 'accepted'}`,
      );
    console.log(`refused ${JSON.stringify(body)}: ${msg.slice(0, 100)}`);
  }
  if (!same((await call('GET', '/api/settings/charts')).kp, before))
    fail('a refused option changed the settings');

  // 8. The options cleared: the first payload comes back byte for byte.
  await kp({ node: null, sub_sub: null, school: null });
  const back = await stateOf(person.id);
  if (JSON.stringify(back?.payload) !== JSON.stringify(p))
    fail(
      `options cleared: the payload differs from the first one:\n${JSON.stringify(back?.payload)}\n${JSON.stringify(p)}`,
    );
  console.log('options cleared: the payload is the first payload again, byte for byte');

  // 9. Switched off again: the state is gone and the settings are as they were.
  await kp({ enabled: false });
  if (await stateOf(person.id)) fail('a kp state is still there after switching off');
  const after = (await call('GET', '/api/settings/charts')).kp;
  if (!same(after, { ...original }))
    fail(`settings after switching off ${JSON.stringify(after)}, were ${JSON.stringify(original)}`);
  console.log('switched off: no kp state, settings as at the start');
  for (const over of [{ preview: false }, { preview: true }]) {
    const off = await picture(person.id, over);
    if (off.status !== 422 || !off.text.includes('CHART_SYSTEM_OFF'))
      fail(`switched off: kp-sublords answered ${off.status} ${off.text.slice(0, 160)}`);
  }
  console.log('switched off: the sub lord picture is refused CHART_SYSTEM_OFF (file and preview)');
  console.log('OK');
} catch (e) {
  console.error(`FAIL: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
