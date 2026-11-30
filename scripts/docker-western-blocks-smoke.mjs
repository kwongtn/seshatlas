// Proves in the REAL image that the extra Western blocks ship and compute (SPEC 12.4 and 12.8, MM.4b): runs the image as the deploy docs do
// (read-only root, all capabilities dropped), checks that the built-in `western-astrology` pack answers with its lot sets and sect rules
// (so the image carries `lots.yaml` and `patterns.yaml`), that a made-up chart has no `lots`, `patterns` or `parallels` while the options
// are unset, that switching the three options on gives the lots (Fortune at about 327.22 degrees for 2000-01-01 12:00 UT at Greenwich,
// Placidus, tropical), the patterns and the declination parallels (mean obliquity near 23.44) with the fixed footer, and that clearing
// the options (null) gives back the very same payload and text. Then the fixed stars (MM.4b, ADR-0124): the image holds the bundled
// sefstars.txt with the pinned sha256 and `GET /api/ephemeris` names it, the pack carries its two star sets, `fixed_stars` switched
// on gives an `ok` block that holds at least the conjunctions below (royal, then behenian), and clearing the two keys gives back
// the very same payload and text again.
//   docker build -f deploy/Dockerfile --build-arg WITH_WEB=0 -t seshatlas:mm4b .   (or without the build argument, for the web app too)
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
// The star file of the image: /app/server/ephemeris-data/sefstars.txt, the Swiss Ephemeris repository's `ephe` folder at commit
// cae9ecd4b201544d85e411aced17660932514d43 (apps/server/ephemeris-data/SHA256SUMS, ADR-0124).
const STAR_FILE_IN_IMAGE = '/app/server/ephemeris-data/sefstars.txt';
const STAR_FILE_SHA256 = '18b0dcafbe5b7240773daba2c038a325f5b3fc4163f61e0a7f4e92abd4f517c6';
// COMPUTED, NOT A PUBLISHED VALUE: computed once with the repo's own Swiss backend and the bundled files (a throw-away script, 2026-11-26)
// for this person (2000-01-01 12:00 UT at Greenwich, tropical): `star/body` -> [the star's longitude of date, the body minus the star].
// The image must give at least these rows (the stars and bodies are in the order of the pack's set).
const STARS_ROYAL = {
  'antares/pluto': [249.75, 1.7],
  'fomalhaut/mars': [333.85, -5.89],
};
// The behenian set adds these (the same computation), and keeps the Antares row.
const STARS_BEHENIAN = {
  'alphecca/moon': [222.29, 1.03],
  'antares/pluto': [249.75, 1.7],
  'vega/sun': [285.3, -4.93],
};
const STAR_TOLERANCE = 0.02;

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
const setStars = (western) => call('PATCH', '/api/settings/charts', { western });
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

  // 4b. MM.D wave 3: the counts grid (the elements in rows, the modalities in columns) through the export route. Every body of the natal
  // chart (here twelve, the nodes included) is counted once, by its sign: the element is the sign's place in the zodiac order modulo 4,
  // the modality modulo 3, so the file must say the numbers worked out here from the payload's own signs. A body's sign does not depend on
  // the place, so a birth with no place and the same birth with the place withheld give the very same bytes.
  const SIGNS = [
    'aries',
    'taurus',
    'gemini',
    'cancer',
    'leo',
    'virgo',
    'libra',
    'scorpio',
    'sagittarius',
    'capricorn',
    'aquarius',
    'pisces',
  ];
  const ELEMENTS = ['Fire', 'Earth', 'Air', 'Water'];
  const MODALITIES = ['Cardinal', 'Fixed', 'Mutable'];
  const picture = async (id, over = {}) => {
    const res = await fetch(`${BASE}/api/entities/${id}/charts/export`, {
      method: 'POST',
      headers: {
        origin: BASE,
        cookie: cookies,
        'x-csrf-token': csrf,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        chart: 'western-counts',
        format: 'svg',
        theme: 'light',
        header: 'minimal',
        as_of: '2026-06-15',
        language: 'en',
        options: { density: 'full' },
        text_mode: 'live',
        preview: true,
        ...over,
      }),
    });
    return { status: res.status, text: await res.text() };
  };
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
  await redact({ clipboard: 'none', file: 'none' });
  const cells = ELEMENTS.flatMap((_, e) =>
    MODALITIES.map((_, m) => SIGNS.filter((_, i) => i % 4 === e && i % 3 === m)[0]),
  );
  const want = cells.map((sign) => base.payload.natal.bodies.filter((b) => b.sign === sign).length);
  if (want.reduce((x, y) => x + y, 0) !== base.payload.natal.bodies.length)
    fail(`the counts worked out here do not add up to the bodies: ${want}`);
  const grid = await picture(person.id);
  const gridWords = [...grid.text.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
  if (grid.status !== 200 || !grid.text.startsWith('<svg'))
    fail(`western-counts: ${grid.status} ${grid.text.slice(0, 200)}`);
  for (const w of [...ELEMENTS, ...MODALITIES])
    if (!gridWords.includes(w)) fail(`the counts grid lacks the word ${w}`);
  if (gridWords.filter((t) => /^\d+$/.test(t)).join() !== want.join())
    fail(`the counts are ${gridWords.filter((t) => /^\d+$/.test(t))}, not ${want}`);
  const said = ELEMENTS.flatMap((el, e) =>
    MODALITIES.map((mo, m) => `${el}, ${mo}: ${want[e * 3 + m]}`),
  );
  if (!said.every((line) => grid.text.includes(line)))
    fail('the description of the counts grid does not say the counts');
  if (/Smoke|2000-01-01|Greenwich|51\.4779|Europe\//.test(grid.text))
    fail('the counts grid carries the person, the date or the place');
  if ((await picture(person.id)).text !== grid.text)
    fail('the counts grid is not the same bytes twice');
  const noPlace = await call('POST', '/api/entities', {
    type: 'person',
    name: 'Smoke Noplace',
    gender: 'female',
    birth: { ...person.birth, location: undefined },
  });
  if ((await picture(noPlace.id)).text !== grid.text)
    fail('the counts grid of a birth with no place is not the same file');
  await redact(
    { clipboard: 'pseudonymize', file: 'pseudonymize' },
    { keep_birth_data: true, keep_locations: false, coarsen_dates: null },
  );
  if ((await picture(person.id)).text !== grid.text)
    fail('the counts grid with the place withheld is not the same file');
  await redact({ clipboard: 'none', file: 'none' });
  console.log(
    `wave 3 counts grid: the twelve cells ${want.join(' ')} equal the signs of the ${base.payload.natal.bodies.length} bodies, the words of the rows and columns, no person, date or place; the same file for a birth with no place and with the place withheld`,
  );

  // 5. The fixed stars (MM.4b). The image holds the pinned star file, the status names it, and the pack carries its star sets.
  const sum = docker('exec', NAME, 'sha256sum', STAR_FILE_IN_IMAGE);
  if (sum.status !== 0) fail(`${STAR_FILE_IN_IMAGE} is not in the image: ${sum.stderr}`);
  if (!sum.stdout.startsWith(`${STAR_FILE_SHA256}  `))
    fail(`${STAR_FILE_IN_IMAGE} has the wrong sha256: ${sum.stdout.trim()}`);
  const eph = await call('GET', '/api/ephemeris');
  if (
    eph.star_file?.name !== 'sefstars.txt' ||
    eph.star_file.source !== 'bundled' ||
    eph.star_file.status !== 'used'
  )
    fail(
      `GET /api/ephemeris does not report the star file as in use: ${JSON.stringify(eph.star_file)}`,
    );
  if (eph.data_files.some((f) => f.name === 'sefstars.txt'))
    fail('the star file is listed among the data_files; it is reported as star_file');
  const starSets = ids(view.data?.star_sets);
  if (!starSets.includes('royal') || !starSets.includes('behenian'))
    fail(
      `the pack data has no star_sets royal and behenian (fixed-stars.yaml missing?): ${JSON.stringify(view.data?.star_sets)}`,
    );
  console.log(
    `star file: sha256 ${STAR_FILE_SHA256.slice(0, 12)}..., ${eph.star_file.source}, ${eph.star_file.status}; star_sets: ${starSets.join(', ')}`,
  );

  // 6. Switched on through the API: the block is `available`/ok and holds at least the computed conjunctions; the footer stays the last line.
  const starsOf = async (set) => {
    await setStars({ fixed_stars: true, star_set: set });
    const w = await stateOf(person.id);
    if (w?.status !== 'ok')
      fail(`fixed stars on (${set}): chart status ${JSON.stringify(w)?.slice(0, 300)}`);
    const b = w.payload?.natal?.fixed_stars;
    if (b?.status !== 'ok')
      fail(
        `fixed stars on (${set}): the block is ${JSON.stringify(b)?.slice(0, 300)}, not status ok`,
      );
    if (b.star_set !== set) fail(`fixed stars on: star_set is ${b.star_set}, not ${set}`);
    return { w, b };
  };
  const expectRows = (b, want, set) => {
    for (const [key, [lon, diff]] of Object.entries(want)) {
      const row = b.conjunctions?.find((c) => `${c.star}/${c.body}` === key);
      if (!row)
        fail(
          `fixed stars (${set}): no row ${key} in ${JSON.stringify(b.conjunctions)?.slice(0, 400)}`,
        );
      if (!near(row.longitude, lon, STAR_TOLERANCE) || !near(row.difference, diff, STAR_TOLERANCE))
        fail(
          `fixed stars (${set}): ${key} is ${JSON.stringify(row)}, not about ${lon} and ${diff}`,
        );
      if (!near(row.orb, Math.abs(row.difference), 0.005))
        fail(`fixed stars (${set}): ${key} orb ${row.orb} is not |difference| ${row.difference}`);
    }
  };
  const royal = await starsOf('royal');
  expectRows(royal.b, STARS_ROYAL, 'royal');
  if (!/^### Fixed stars$/m.test(royal.w.rendered_text?.en ?? ''))
    fail('the English text has no "### Fixed stars" section');
  if (!royal.w.rendered_text?.en?.endsWith(FOOTER))
    fail(
      `the English text does not end with the footer: ...${royal.w.rendered_text?.en?.slice(-120)}`,
    );
  for (const k of BLOCKS)
    if (k in royal.w.payload.natal)
      fail(`natal.${k} came with the fixed stars (only they were switched on)`);
  const behenian = await starsOf('behenian');
  expectRows(behenian.b, STARS_BEHENIAN, 'behenian');
  console.log(
    `fixed stars on: royal ${royal.b.conjunctions.map((c) => `${c.star}/${c.body} ${c.difference}`).join(', ')}; behenian ${behenian.b.conjunctions.length} row(s), computed, not a published value`,
  );

  // 7. Cleared (null, both keys): the payload and the text are the ones of step 2 again, byte for byte.
  await setStars({ fixed_stars: null, star_set: null });
  const after = await stateOf(person.id);
  if (after?.status !== 'ok')
    fail(`fixed stars cleared: chart status ${JSON.stringify(after)?.slice(0, 300)}`);
  if ('fixed_stars' in after.payload.natal)
    fail('natal.fixed_stars is still there after clearing the option');
  if (JSON.stringify(after.payload) !== JSON.stringify(base.payload))
    fail('the payload after clearing the fixed stars is not the payload of step 2');
  if (JSON.stringify(after.rendered_text) !== JSON.stringify(base.rendered_text))
    fail('the text after clearing the fixed stars is not the text of step 2');
  console.log('fixed stars cleared: the payload and text equal those of step 2');
  console.log('OK');
} catch (e) {
  console.error(`FAIL: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
