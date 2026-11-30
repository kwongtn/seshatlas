// Proves in the REAL image that the built-in Vedic pack ships and computes (SPEC 12.13, MM.5a): runs the image as the deploy docs do
// (read-only root, all capabilities dropped), checks that `vedic-default` is a built-in method pack, that the system is absent from a
// person's charts while `charts.vedic.enabled` is unset, and that switching it on gives, for the probe (status 7.4 and 7.5, Ayodhya,
// 1990-01-15 12:00 IST; every value COMPUTED on the Swiss backend, not a published value): the Moon in Purva Phalguni pada 3, the
// Venus dasha with its balance and the dates of the first pass (sidereal year), the panchang (tithi 20, yoga 4, karana 39), the
// sunrise, sunset and next sunrise to the second, the hora, the choghadiya slot and the three day parts. Then: a birth with no place
// keeps its sidereal positions, nakshatras, dasha and panchang and says `location_required` for the Ascendant, the houses, the
// weekday under `sunrise` and the day block; a date-only birth is the typed state for BIRTH_TIME_UNKNOWN; the options reach the
// payload and an unsupported house system, a dasha system the pack lacks and an unknown school are refused; clearing them gives the
// first payload back byte for byte; and switching off removes the state and gives the settings back as they were. Since MM.5f the same
// run asks the one export route for the North and South Indian pictures (SVG and PNG): North with the Ascendant, South with and without
// it, North for a birth with no place refused CHART_NEEDS_PLACE, a record naming the kind, and a request refused CHART_SYSTEM_OFF once
// the switch is off.
//   docker build -f deploy/Dockerfile -t seshatlas:mm5a .
//   node scripts/docker-vedic-smoke.mjs --image seshatlas:mm5a [--port 18796]
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18796;
const NAME = `seshatlas-vedic-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0010';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';
const FOOTER = 'Computed by vedic v1. This is a calculation, not an interpretation.';
/** Every API read of a chart is as of this day, so the `running` chain does not move with the clock. */
const AS_OF = '2026-06-15';

/** The probe of status 7.4: a place chosen as a coordinate pair (Ayodhya), not a person's place. */
const PROBE = {
  calendar: 'solar',
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: { name: 'Ayodhya', lat: 26.7922, lon: 82.1998 },
};
const NO_PLACE = { ...PROBE, location: undefined };
const DATE_ONLY = { ...PROBE, datetime: '1990-01-15T00:00:00+05:30', time_known: 'date_only' };

// The nine grahas (server pins of vedic-vectors.test.ts, computed, not published values): body, longitude (4 places), rashi, nakshatra, pada, house, dignity.
const GRAHAS = [
  ['sun', '271.1235', 'makara', 'uttara-ashadha', 2, 10, null],
  ['moon', '140.9094', 'simha', 'purva-phalguni', 3, 5, null],
  ['mars', '236.0245', 'vrischika', 'jyeshtha', 3, 8, 'own'],
  ['mercury', '257.7921', 'dhanu', 'purva-ashadha', 2, 9, null],
  ['jupiter', '69.6715', 'mithuna', 'ardra', 1, 3, null],
  ['venus', '277.1001', 'makara', 'uttara-ashadha', 4, 10, null],
  ['saturn', '263.5660', 'dhanu', 'purva-ashadha', 4, 9, null],
  ['rahu', '292.8512', 'makara', 'shravana', 4, 10, null],
  ['ketu', '112.8512', 'karka', 'ashlesha', 2, 4, null],
];
// The first pass of the Vimshottari dasha, sidereal year (status 7.5; computed, not published values): lord, end.
const PASS = [
  ['venus', '1998-09-04T14:22:32Z'],
  ['sun', '2004-09-04T03:17:31Z'],
  ['moon', '2014-09-04T16:49:10Z'],
  ['mars', '2021-09-04T11:53:19Z'],
  ['rahu', '2039-09-05T02:38:16Z'],
  ['jupiter', '2055-09-05T05:04:54Z'],
  ['saturn', '2074-09-05T01:59:01Z'],
  ['mercury', '2091-09-05T10:34:48Z'],
  ['ketu', '2098-09-05T05:38:57Z'],
];

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-vedic-smoke-'));
writeFileSync(join(dir, 'session_secret'), 'smoke-session-secret-'.padEnd(64, 'x'), {
  mode: 0o444,
});

let cookies = '';
let csrf = '';
async function call(method, path, body, raw = false) {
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
  if (raw) return res;
  const data = await res.json();
  if (data?.csrf_token) csrf = data.csrf_token;
  if (!res.ok) fail(`${method} ${path} -> ${res.status} ${JSON.stringify(data).slice(0, 300)}`);
  return data;
}

const stateOf = async (id) =>
  (await call('GET', `/api/entities/${id}/charts?as_of=${AS_OF}`)).charts.find(
    (c) => c.provider_id === 'vedic',
  );
const vedic = (body) => call('PATCH', '/api/settings/charts', { vedic: body });
const refusedWith = async (body) => {
  try {
    await vedic(body);
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  return '';
};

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
  const packs = items.filter((m) => m.adapter === 'vedic').map((m) => `${m.id}@${m.version}`);
  console.log(`vedic packs in the container: ${packs.join(', ') || '(none)'}`);
  if (!packs.some((p) => p.startsWith('vedic-default@')))
    fail('GET /api/methods does not list vedic-default with adapter vedic');
  const eph = await call('GET', '/api/ephemeris');
  console.log(`ephemeris backend: ${eph.backend}`);
  if (eph.backend !== 'swiss') fail('the sidereal zodiac and the nodes need the Swiss backend');

  // 2. Made-up people: the probe, the same birth with no place, and the same day with no time. The system is off until switched on.
  const mk = (name, birth) =>
    call('POST', '/api/entities', { type: 'person', name, gender: 'female', birth });
  const person = await mk('Smoke Person', PROBE);
  const bare = await mk('Smoke Noplace', NO_PLACE);
  const dateOnly = await mk('Smoke Dateonly', DATE_ONLY);
  const original = (await call('GET', '/api/settings/charts')).vedic;
  if (original?.enabled !== false)
    fail(`charts.vedic.enabled should start off, got ${JSON.stringify(original)}`);
  if (await stateOf(person.id)) fail('a vedic state exists while the switch is unset');
  console.log(`switch unset: no vedic state (settings ${JSON.stringify(original)})`);

  // 3. Switched on: the probe of status 7.4 and 7.5.
  await vedic({ enabled: true });
  const on = await stateOf(person.id);
  if (on?.status !== 'ok') fail(`switched on: expected status ok, got ${JSON.stringify(on)}`);
  const p = on.payload;
  console.log(
    `on: Moon ${p.grahas[1]?.nakshatra} pada ${p.grahas[1]?.pada}, dasha ${p.dasha.birth_lord} balance ${p.dasha.balance.years}, tithi ${p.panchang.tithi.index}, yoga ${p.panchang.yoga.index}, karana ${p.panchang.karana.index}, pack ${p.pack?.pack}`,
  );
  if (
    !same(p.options, {
      ayanamsa: 'lahiri',
      ayanamsa_degrees: 23.721454,
      node: 'true',
      house_system: 'whole-sign',
      dasha_system: 'vimshottari',
      dasha_levels: 3,
      year_length: 'sidereal',
      day_begins: 'sunrise',
    })
  )
    fail(`options are ${JSON.stringify(p.options)}`);
  if (p.grahas.length !== 9) fail(`${p.grahas.length} grahas, not 9`);
  for (const [i, [body, lon, rashi, nak, pada, house, dignity]] of GRAHAS.entries()) {
    const g = p.grahas[i];
    if (
      g?.body !== body ||
      g.longitude.toFixed(4) !== lon ||
      g.rashi !== rashi ||
      g.nakshatra !== nak ||
      g.pada !== pada ||
      g.house !== house ||
      g.dignity !== dignity
    )
      fail(`graha ${body}: ${JSON.stringify(g)}`);
  }
  const moon = p.grahas[1];
  if (moon.nakshatra_lord !== 'venus' || moon.longitude !== 140.90938 || moon.retrograde)
    fail(`the Moon is ${JSON.stringify(moon)}`);
  if (
    !same(p.lagna, {
      status: 'ok',
      longitude: 9.023164,
      rashi: 'mesha',
      degree: 9.023164,
      nakshatra: 'ashvini',
      pada: 3,
      nakshatra_lord: 'ketu',
    })
  )
    fail(`lagna is ${JSON.stringify(p.lagna)}`);
  if (p.houses.status !== 'ok' || p.houses.system !== 'whole-sign' || p.houses.cusps.length !== 12)
    fail(`houses are ${JSON.stringify(p.houses)}`);
  const d = p.dasha;
  if (d.birth_lord !== 'venus' || d.balance.years !== 8.635929 || d.balance.days !== 3154.328)
    fail(`dasha birth lord and balance: ${d.birth_lord} ${JSON.stringify(d.balance)}`);
  if (!same(d.year_length, { id: 'sidereal', days: 365.256364 }))
    fail(`year length is ${JSON.stringify(d.year_length)}`);
  if (
    !same(
      d.periods.map((x) => [x.lord, x.end]),
      PASS,
    )
  )
    fail(`the first pass is ${JSON.stringify(d.periods.map((x) => [x.lord, x.end]))}`);
  if (d.periods[0].start !== '1978-09-04T11:19:15Z')
    fail(`the first period begins ${d.periods[0].start}`);
  const count = (xs, depth) =>
    depth === 0
      ? []
      : [
          xs.length,
          ...count(
            xs.flatMap((x) => x.sub ?? []),
            depth - 1,
          ),
        ];
  if (!same(count(d.periods, 4), [9, 81, 729, 0]))
    fail(
      `the stored tree has ${JSON.stringify(count(d.periods, 4))} rows by level, not 9, 81, 729`,
    );
  const chain = d.running?.chain;
  if (
    chain?.length !== 3 ||
    chain[0].lord !== 'rahu' ||
    chain[0].start !== '2021-09-04T11:53:19Z' ||
    chain[0].end !== '2039-09-05T02:38:16Z'
  )
    fail(`running chain at ${AS_OF} is ${JSON.stringify(d.running)}`);
  for (const c of chain)
    if (!(c.start <= d.running.as_of && d.running.as_of < c.end))
      fail(`running ${JSON.stringify(c)} does not hold ${d.running.as_of}`);
  const pc = p.panchang;
  if (!same(pc.tithi, { index: 20, paksha: 'krishna', name: 'panchami' }))
    fail(`tithi is ${JSON.stringify(pc.tithi)}`);
  if (!same(pc.nakshatra, { name: 'purva-phalguni', pada: 3 }))
    fail(`panchang nakshatra is ${JSON.stringify(pc.nakshatra)}`);
  if (!same(pc.yoga, { index: 4, name: 'saubhagya' })) fail(`yoga is ${JSON.stringify(pc.yoga)}`);
  if (!same(pc.karana, { index: 39, name: 'kaulava' }))
    fail(`karana is ${JSON.stringify(pc.karana)}`);
  if (!same(pc.vara, { status: 'ok', day: 'monday', basis: 'sunrise' }))
    fail(`vara is ${JSON.stringify(pc.vara)}`);
  const day = pc.day;
  if (
    day.status !== 'ok' ||
    day.sunrise !== '1990-01-15T01:21:32Z' ||
    day.sunset !== '1990-01-15T11:59:41Z' ||
    day.next_sunrise !== '1990-01-16T01:21:27Z'
  )
    fail(`sunrise, sunset, next sunrise: ${JSON.stringify(day)}`);
  if (
    !same(day.hora, {
      index: 6,
      lord: 'venus',
      start: '1990-01-15T05:47:26Z',
      end: '1990-01-15T06:40:37Z',
    })
  )
    fail(`hora is ${JSON.stringify(day.hora)}`);
  if (
    !same(day.choghadiya, {
      period: 'day',
      slot: 4,
      name: 'rog',
      start: '1990-01-15T05:20:50Z',
      end: '1990-01-15T06:40:37Z',
    })
  )
    fail(`choghadiya is ${JSON.stringify(day.choghadiya)}`);
  if (
    !same(day.parts, [
      { id: 'rahu-kaal', start: '1990-01-15T02:41:18Z', end: '1990-01-15T04:01:04Z' },
      { id: 'gulika', start: '1990-01-15T08:00:23Z', end: '1990-01-15T09:20:09Z' },
      { id: 'yamaganda', start: '1990-01-15T05:20:50Z', end: '1990-01-15T06:40:37Z' },
    ])
  )
    fail(`day parts are ${JSON.stringify(day.parts)}`);
  if (!String(p.pack?.pack).startsWith('vedic-default@'))
    fail(`the answer did not come from the built-in pack: pack ${JSON.stringify(p.pack)}`);
  if (typeof p.library?.swisseph !== 'string') fail(`library is ${JSON.stringify(p.library)}`);
  const text = on.rendered_text?.en ?? '';
  if (!text.endsWith(FOOTER))
    fail(`the English text does not end with the footer: ...${text.slice(-120)}`);
  if (
    !text.includes(
      '| Moon | 140.9094 | Simha | 20.9094 | Purva Phalguni | 3 | Venus | no | 5 | - |',
    )
  )
    fail('the English text lacks the Moon row');
  if (text.includes('[phone]')) fail('the English text holds [phone]');
  if (
    /\b(good|bad|auspicious|inauspicious|lucky|unlucky|benefic|malefic|favou?rable)\b/i.test(text)
  )
    fail('the text carries a word the product refuses');
  console.log(
    'on: nine grahas, lagna, houses, Venus dasha 8.635929 years, first pass to 2098-09-05, running Rahu, tithi 20, yoga 4, karana 39, sunrise 01:21:32Z, hora, Rog, three parts',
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

  // 5. No place: the sidereal positions, nakshatras, dasha and panchang stay; the place parts say so.
  const np = (await stateOf(bare.id))?.payload;
  if (!np) fail('a birth with no place gave no chart');
  const noHouse = (xs) => xs.map(({ house: _h, ...g }) => g);
  if (!same(noHouse(np.grahas), noHouse(p.grahas))) fail('no place: the grahas differ');
  if (np.grahas.some((g) => g.house !== null)) fail('no place: a graha has a house');
  if (!same(np.dasha, p.dasha)) fail('no place: the dasha differs');
  for (const k of ['tithi', 'nakshatra', 'yoga', 'karana'])
    if (!same(np.panchang[k], p.panchang[k])) fail(`no place: the panchang ${k} differs`);
  for (const [k, v] of [
    ['lagna', np.lagna],
    ['houses', np.houses],
    ['vara', np.panchang.vara],
    ['day', np.panchang.day],
  ])
    if (!same(v, { status: 'unavailable', reason: 'location_required' }))
      fail(`no place: ${k} is ${JSON.stringify(v)}`);
  await vedic({ day_begins: 'midnight' });
  const mid = (await stateOf(bare.id))?.payload?.panchang?.vara;
  if (!same(mid, { status: 'ok', day: 'monday', basis: 'midnight' }))
    fail(`no place, day begins at midnight: vara is ${JSON.stringify(mid)}`);
  await vedic({ day_begins: null });
  console.log(
    'no place: positions, dasha and panchang kept; lagna, houses, weekday (sunrise) and day: location_required',
  );

  // 5b. The two square pictures (MM.5f) through the one export route: the file profile may carry charts here, the place is recorded.
  const {
    ics_feed_url: _feed,
    updated_at: _upd,
    providers: _prov,
    ...doc
  } = await call('GET', '/api/settings');
  await call('PUT', '/api/settings', {
    ...doc,
    redaction_defaults: { clipboard: 'none', file: 'none' },
  });
  const pic = (id, chart, over = {}) =>
    call(
      'POST',
      `/api/entities/${id}/charts/export`,
      {
        chart,
        format: 'svg',
        theme: 'light',
        header: 'minimal',
        as_of: AS_OF,
        language: 'en',
        options: {},
        text_mode: 'live',
        ...over,
      },
      true,
    );
  const words = (svg) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
  const northRes = await pic(person.id, 'vedic-north', { preview: true });
  const north = await northRes.text();
  const southRes = await pic(person.id, 'vedic-south', { preview: true });
  const south = await southRes.text();
  if (!northRes.ok || !southRes.ok) fail(`pictures: ${northRes.status} ${southRes.status}`);
  for (const [name, svg, title] of [
    ['north', north, 'Vedic chart, North Indian layout'],
    ['south', south, 'Vedic chart, South Indian layout'],
  ]) {
    const w = words(svg);
    if (!svg.startsWith('<svg') || !svg.includes(`<title`) || !svg.includes(title))
      fail(`${name}: not the ${title} picture`);
    for (const g of ['Su', 'Mo', 'Ma', 'Me', 'Ju', 'Ve', 'Sa', 'Ra', 'Ke'])
      if (!w.includes(g)) fail(`${name}: no ${g} in the picture (${w.join(' ')})`);
    if (!w.includes('Asc')) fail(`${name}: the Ascendant mark is missing`);
    if (/Ayodhya|Priya|1990|26\.7922|82\.1998/.test(svg))
      fail(`${name}: the file carries the person or the place`);
  }
  // Deterministic: the same request, the same bytes.
  if ((await (await pic(person.id, 'vedic-north', { preview: true })).text()) !== north)
    fail('the North picture is not the same bytes twice');
  const png = Buffer.from(
    await (
      await pic(person.id, 'vedic-south', {
        format: 'png',
        png_size: 1200,
        text_mode: undefined,
        preview: true,
      })
    ).arrayBuffer(),
  );
  if (
    png.subarray(1, 4).toString() !== 'PNG' ||
    Math.max(png.readUInt32BE(16), png.readUInt32BE(20)) !== 1200
  )
    fail('the South PNG is not a 1200 px PNG');
  // A saved file writes one record naming the kind (a preview wrote none).
  const rec0 = (await call('GET', `/api/entities/${person.id}`)).left_system.exports.length;
  if (rec0 !== 0) fail(`previews left ${rec0} records`);
  const kept = await pic(person.id, 'vedic-north');
  if (
    !kept.ok ||
    !/^seshatlas-vedic-north-\d{4}-\d{2}-\d{2}-[0-9a-f]{6}\.svg$/.test(
      (kept.headers.get('content-disposition') ?? '').match(/filename="([^"]+)"/)?.[1] ?? '',
    )
  )
    fail(`the saved file is named ${kept.headers.get('content-disposition')}`);
  const recs = (await call('GET', `/api/entities/${person.id}`)).left_system.exports;
  if (recs.length !== 1 || recs[0].chart_ref?.view !== 'vedic-north')
    fail(`records: ${JSON.stringify(recs.map((r) => r.chart_ref?.view))}`);
  console.log(
    `pictures: North and South SVG (nine abbreviations and Asc each, no name, date or place), the same bytes twice, South PNG 1200, one record naming ${recs[0].chart_ref.view}, no record for a preview`,
  );
  // No place: South is drawn without the Ascendant mark, North is refused CHART_NEEDS_PLACE and nothing is written.
  const bareSouth = await (await pic(bare.id, 'vedic-south', { preview: true })).text();
  if (
    !bareSouth.startsWith('<svg') ||
    words(bareSouth).includes('Asc') ||
    /Ascendant/.test(bareSouth)
  )
    fail('no place: the South picture carries an Ascendant mark');
  if (!words(bareSouth).includes('Su')) fail('no place: the South picture lacks its grahas');
  const bareNorth = await pic(bare.id, 'vedic-north', { preview: true });
  const bareBody = await bareNorth.json();
  if (bareNorth.status !== 422 || !bareBody.errors?.some((e) => e.code === 'CHART_NEEDS_PLACE'))
    fail(`no place: North answered ${bareNorth.status} ${JSON.stringify(bareBody).slice(0, 200)}`);
  if ((await call('GET', `/api/entities/${bare.id}`)).left_system.exports.length !== 0)
    fail('no place: a refusal wrote a record');
  console.log(
    'no place: South without the Ascendant mark; North refused CHART_NEEDS_PLACE; no record',
  );

  // 5c. MM.D wave 2: the dasha bars and the nakshatra ring through the same route. The ring needs the 27 names of the pack (round R-5a2:
  // `labels.nakshatra` holds all of them), so every name is on the face of the picture; the dasha shows the lords of the first pass in
  // order; neither carries the person, the date or the place; both are the same bytes twice and a PNG is a PNG.
  const names27 = Object.values(p.labels.nakshatra);
  if (names27.length !== 27 || new Set(names27).size !== 27)
    fail(`labels.nakshatra holds ${names27.length} names (27 expected)`);
  const ringRes = await pic(person.id, 'vedic-nakshatra', {
    preview: true,
    options: { density: 'full' },
  });
  const ring = await ringRes.text();
  const dashaRes = await pic(person.id, 'vedic-dasha', {
    preview: true,
    options: { density: 'full' },
  });
  const dasha = await dashaRes.text();
  if (!ringRes.ok || !dashaRes.ok) fail(`wave 2 pictures: ${ringRes.status} ${dashaRes.status}`);
  const ringWords = words(ring).join(' ');
  for (const n of names27) if (!ringWords.includes(n)) fail(`the ring lacks the name ${n}`);
  if (!ring.includes('Vedic nakshatra ring') || !dasha.includes('Vedic dasha periods'))
    fail('the two pictures lack their titles');
  // A narrow period shows the two letters of its lord (Su, Ma, Ke), a wide one the name: either says which lord it is.
  const dashaWords = words(dasha);
  for (const [lord, short] of [
    ['Venus', 'Ve'],
    ['Sun', 'Su'],
    ['Moon', 'Mo'],
    ['Mars', 'Ma'],
    ['Rahu', 'Ra'],
    ['Jupiter', 'Ju'],
    ['Saturn', 'Sa'],
    ['Mercury', 'Me'],
    ['Ketu', 'Ke'],
  ])
    if (!dashaWords.includes(lord) && !dashaWords.includes(short))
      fail(`the dasha picture lacks the lord ${lord} (${dashaWords.join(' ')})`);
  for (const [name, svg] of [
    ['ring', ring],
    ['dasha', dasha],
  ])
    if (/Ayodhya|Priya|1990-01-15|26\.7922|82\.1998|Kolkata|\+05:30/.test(svg))
      fail(`${name}: the file carries the person, the date or the place`);
  for (const chart of ['vedic-nakshatra', 'vedic-dasha'])
    if (
      (await (
        await pic(person.id, chart, { preview: true, options: { density: 'full' } })
      ).text()) !== (chart === 'vedic-nakshatra' ? ring : dasha)
    )
      fail(`${chart} is not the same bytes twice`);
  const wpng = Buffer.from(
    await (
      await pic(person.id, 'vedic-nakshatra', {
        format: 'png',
        png_size: 1200,
        text_mode: undefined,
        preview: true,
      })
    ).arrayBuffer(),
  );
  if (
    wpng.subarray(1, 4).toString() !== 'PNG' ||
    Math.max(wpng.readUInt32BE(16), wpng.readUInt32BE(20)) !== 1200
  )
    fail('the ring PNG is not a 1200 px PNG');
  // Without a place the dasha and the ring are still drawn (neither reads it).
  for (const chart of ['vedic-dasha', 'vedic-nakshatra']) {
    const r = await pic(bare.id, chart, { preview: true });
    if (!r.ok || !(await r.text()).startsWith('<svg'))
      fail(`no place: ${chart} answered ${r.status}`);
  }
  console.log(
    'wave 2 pictures: the ring with all 27 names and the dasha with its nine lords (no name, date or place), the same bytes twice, a 1200 px PNG, both drawn without the birth place',
  );

  // 5d. MM.D wave 3: the Ashtakavarga points grid. The block is off until switched on (`charts.vedic.ashtakavarga`), and then there is no
  // table to draw: the picture is refused CHART_NOT_COMPUTABLE. Switched on, the twelve points of each `table` (the seven added, a body or
  // the Ascendant) are on the face in the order of the signs and equal the payload's; the seven added are the known 337 together. The grid
  // is counted from the Ascendant, so it needs the birth place: refused CHART_NEEDS_PLACE without it, and with it withheld by the redaction
  // setting. A table the option does not list is refused and draws nothing.
  const countsOf = (svg) =>
    words(svg)
      .filter((t) => /^\d+$/.test(t))
      .slice(-12)
      .map(Number);
  const refusedCode = async (id, over) => {
    const r = await pic(id, 'vedic-ashtakavarga', { preview: true, ...over });
    const b = await r.json();
    return `${r.status} ${b.errors?.map((e) => e.code).join(',')}`;
  };
  if ((await refusedCode(person.id, {})) !== '422 CHART_NOT_COMPUTABLE')
    fail(`block off: the Ashtakavarga picture answered ${await refusedCode(person.id, {})}`);
  await vedic({ ashtakavarga: true });
  const av = (await stateOf(person.id)).payload.ashtakavarga;
  if (av?.status !== 'ok' || av.sav.length !== 12 || av.sav.reduce((x, y) => x + y, 0) !== 337)
    fail(`the Ashtakavarga block: ${JSON.stringify(av)?.slice(0, 200)}`);
  const grid = async (table) => {
    const r = await pic(person.id, 'vedic-ashtakavarga', {
      preview: true,
      options: { density: 'full', ...(table ? { table } : {}) },
    });
    return { status: r.status, svg: await r.text() };
  };
  const seven = await grid(undefined);
  const sevenWords = words(seven.svg);
  if (seven.status !== 200 || !seven.svg.startsWith('<svg') || !sevenWords.includes('Seven added'))
    fail(`the Ashtakavarga picture: ${seven.status} ${seven.svg.slice(0, 160)}`);
  for (const sign of ['Mesha', 'Vrishabha', 'Meena'])
    if (!sevenWords.includes(sign)) fail(`the Ashtakavarga picture lacks the sign ${sign}`);
  if (!same(countsOf(seven.svg), av.sav)) fail(`the seven added are ${countsOf(seven.svg)}`);
  if ((await grid('sav')).svg !== seven.svg) fail('table sav is not the default table');
  for (const [table, word, points] of [
    ...av.bav.map((b) => [b.target, b.target[0].toUpperCase() + b.target.slice(1), b.points]),
    ['lagna', 'Ascendant', av.lagna.points],
  ]) {
    const g = await grid(table);
    if (g.status !== 200 || !words(g.svg).includes(word) || !same(countsOf(g.svg), points))
      fail(`table ${table}: ${g.status} ${countsOf(g.svg)} (want ${points} and the word ${word})`);
  }
  if ((await grid('jupiter')).svg === seven.svg) fail('another table is the same picture');
  if ((await grid('seven')).status !== 422) fail('a table that is not listed was drawn');
  if (/Ayodhya|Priya|1990-01-15|26\.7922|82\.1998|Kolkata|\+05:30/.test(seven.svg))
    fail('the Ashtakavarga file carries the person, the date or the place');
  if ((await grid(undefined)).svg !== seven.svg)
    fail('the Ashtakavarga is not the same bytes twice');
  const avPng = Buffer.from(
    await (
      await pic(person.id, 'vedic-ashtakavarga', {
        format: 'png',
        png_size: 1200,
        text_mode: undefined,
        preview: true,
      })
    ).arrayBuffer(),
  );
  if (
    avPng.subarray(1, 4).toString() !== 'PNG' ||
    Math.max(avPng.readUInt32BE(16), avPng.readUInt32BE(20)) !== 1200
  )
    fail('the Ashtakavarga PNG is not a 1200 px PNG');
  // A saved file writes one record naming the kind.
  const saved = await pic(person.id, 'vedic-ashtakavarga');
  const named = (saved.headers.get('content-disposition') ?? '').match(/filename="([^"]+)"/)?.[1];
  if (
    !saved.ok ||
    !/^seshatlas-vedic-ashtakavarga-\d{4}-\d{2}-\d{2}-[0-9a-f]{6}\.svg$/.test(named ?? '')
  )
    fail(`the saved Ashtakavarga file is named ${named} (${saved.status})`);
  const avRecs = (await call('GET', `/api/entities/${person.id}`)).left_system.exports.filter(
    (r) => r.chart_ref?.view === 'vedic-ashtakavarga',
  );
  if (avRecs.length !== 1) fail(`records of vedic-ashtakavarga: ${avRecs.length}`);
  // No place: the block says so and the picture is refused for the place; and a place the redaction setting withholds is the same refusal.
  if ((await refusedCode(bare.id, {})) !== '422 CHART_NEEDS_PLACE')
    fail(`no place: the Ashtakavarga answered ${await refusedCode(bare.id, {})}`);
  if ((await call('GET', `/api/entities/${bare.id}`)).left_system.exports.length !== 0)
    fail('no place: a refusal wrote a record');
  // (A fresh read: a PUT of the earlier `doc` would give the chart settings back as they were, the Ashtakavarga block off.)
  const redact = async (defaults, options = {}) => {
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
  };
  await redact(
    { clipboard: 'pseudonymize', file: 'pseudonymize' },
    { keep_birth_data: true, keep_locations: false, coarsen_dates: null },
  );
  if ((await refusedCode(person.id, {})) !== '422 CHART_NEEDS_PLACE')
    fail(`place withheld: the Ashtakavarga answered ${await refusedCode(person.id, {})}`);
  await redact({ clipboard: 'none', file: 'none' });
  await vedic({ ashtakavarga: null });
  console.log(
    'wave 3 Ashtakavarga: block off refused CHART_NOT_COMPUTABLE; on, the seven added (337), the seven bodies and the Ascendant equal the payload, the same bytes twice, a 1200 px PNG, one record; no place or place withheld: CHART_NEEDS_PLACE; table "seven" refused',
  );

  // 6. The options reach the payload; what the provider does not offer is refused and changes nothing.
  await vedic({ node: 'mean', house_system: 'equal', year_length: 'julian', dasha_levels: 5 });
  const o = (await stateOf(person.id)).payload;
  if (!same([o.grahas[7].nakshatra, o.grahas[7].pada], ['dhanishta', 1]))
    fail(`mean node: Rahu is ${JSON.stringify(o.grahas[7])}`);
  if (o.grahas[0].house !== 9 || o.grahas[4].house !== 3) fail('equal houses: the Sun is not in 9');
  if (o.dasha.periods[0].end !== '1998-09-04T13:03:24Z')
    fail(`Julian year: the first period ends ${o.dasha.periods[0].end}`);
  if (o.dasha.running.chain.length !== 5 || o.dasha.levels !== 5)
    fail(`levels 5: the running chain has ${o.dasha.running.chain.length} rows`);
  if (!same(count(o.dasha.periods, 4), [9, 81, 729, 0])) fail('levels 5 stored more than level 3');
  await vedic({ ayanamsa: 'j2000', node: 'true', house_system: 'whole-sign' });
  const j = (await stateOf(person.id)).payload.grahas[1];
  if (!same([j.nakshatra, j.pada], ['hasta', 2])) fail(`J2000: the Moon is ${JSON.stringify(j)}`);
  console.log(
    'options: mean node (Dhanishta 1), equal houses, Julian year, 5 levels, J2000 (Hasta 2)',
  );
  const before = (await call('GET', '/api/settings/charts')).vedic;
  const refusals = [
    [{ house_system: 'placidus' }, 'house_system'],
    [{ dasha_system: 'ashtottari' }, 'OPTION_INVALID'],
    [{ year_length: 'no-such-year' }, 'OPTION_INVALID'],
    [{ school: 'no-such-school' }, 'CHART_SCHOOL_UNKNOWN'],
  ];
  for (const [body, want] of refusals) {
    const msg = await refusedWith(body);
    if (!msg.includes(want))
      fail(`${JSON.stringify(body)} was not refused with ${want}: ${msg || 'accepted'}`);
    console.log(`refused ${JSON.stringify(body)}: ${msg.slice(0, 100)}`);
  }
  if (!same((await call('GET', '/api/settings/charts')).vedic, before))
    fail('a refused option changed the settings');

  // 7. The options cleared: the first payload comes back byte for byte.
  await vedic({
    ayanamsa: 'lahiri',
    node: 'true',
    house_system: 'whole-sign',
    dasha_system: null,
    dasha_levels: 3,
    year_length: null,
    day_begins: null,
    school: null,
  });
  const back = await stateOf(person.id);
  if (JSON.stringify(back?.payload) !== JSON.stringify(p))
    fail(
      `options cleared: the payload differs from the first one:\n${JSON.stringify(back?.payload)}\n${JSON.stringify(p)}`,
    );
  console.log('options cleared: the payload is the first payload again, byte for byte');

  // 8. Switched off again: the state is gone and the settings are as they were.
  await vedic({ enabled: false });
  if (await stateOf(person.id)) fail('a vedic state is still there after switching off');
  const after = (await call('GET', '/api/settings/charts')).vedic;
  if (!same(after, { ...original }))
    fail(`settings after switching off ${JSON.stringify(after)}, were ${JSON.stringify(original)}`);
  console.log('switched off: no vedic state, settings as at the start');
  for (const chart of [
    'vedic-north',
    'vedic-south',
    'vedic-dasha',
    'vedic-nakshatra',
    'vedic-ashtakavarga',
  ]) {
    const gone = await pic(person.id, chart, { preview: true });
    const goneBody = await gone.json();
    if (gone.status !== 422 || !goneBody.errors?.some((e) => e.code === 'CHART_SYSTEM_OFF'))
      fail(
        `switched off: ${chart} answered ${gone.status} ${JSON.stringify(goneBody).slice(0, 200)}`,
      );
  }
  console.log('switched off: all five pictures refused CHART_SYSTEM_OFF');
  console.log('OK');
} catch (e) {
  console.error(`FAIL: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
