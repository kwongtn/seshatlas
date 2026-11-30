// Proves in the REAL image that the built-in Feng Shui pack ships and computes (SPEC 12.14, MM.7): runs the image as the deploy docs do
// (read-only root, all capabilities dropped), checks that `feng-shui-default` is a built-in method pack, that the system is absent from
// a person's and a property's charts while `charts.feng_shui.enabled` is unset, and that switching it on gives (every value below is
// COMPUTED by this project's own arithmetic, not a published value, except the Kua of 1981 and 1973 that a page prints, status 7.1):
// the Kua number of a man born 2024-02-04 12:00 UTC+8 (before the instant of 立春, so the year 2023 and Kua 4) with its eight mansions
// by compass point, the Flying Stars of a property with a facing of 180 degrees and the period 9 typed (FS-2 of status 7.3, equal to
// the chart published in the Wikibooks book, recomputed here; the star 5 in the centre of the mountain plate), the period read from a
// date when none is typed (facing 165, begun 2005-06-15: period 8, status 7.7) and, for a typed target, the annual stars (the plate,
// star 5, the Tai Sui and the Three Killings, the month for a date). Then: the target is empty (no default) and a malformed one and an
// unknown school are refused; the year boundary moves the Kua of a birth just after 立春 (2024-02-04 17:00: lichun 2024 and Kua 3,
// lunar new year 2023 and Kua 4); clearing every option gives the first payloads back byte for byte; and switching off removes the
// state and gives the settings back as they were.
//   docker build -f deploy/Dockerfile -t seshatlas:mm7 .
//   node scripts/docker-feng-shui-smoke.mjs --image seshatlas:mm7 [--port 18797]
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18797;
const NAME = `seshatlas-feng-shui-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0011';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';
const FOOTER = 'Computed by feng-shui v1. This is a calculation, not an interpretation.';
/** What the page and the text may never say (P2): a judgement, a score, a forecast. */
const REFUSED =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|fortune|forecast|verdict|remedy)\b/i;

const wall = (datetime, time_known = 'exact') => ({
  calendar: 'solar',
  datetime,
  tz: 'Asia/Kuala_Lumpur',
  time_known,
});

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-feng-shui-smoke-'));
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

const stateOf = async (id) =>
  (await call('GET', `/api/entities/${id}/charts?as_of=2026-06-15`)).charts.find(
    (c) => c.provider_id === 'feng-shui',
  );
const fs = (body) => call('PATCH', '/api/settings/charts', { feng_shui: body });
const refusedWith = async (body, code) => {
  let message = '';
  try {
    await fs(body);
  } catch (e) {
    message = e instanceof Error ? e.message : String(e);
  }
  if (!message.includes(code))
    fail(`${JSON.stringify(body)} was not refused with ${code}: ${message || 'accepted'}`);
  return message;
};
/** A plate as the status file draws it, South at the top: rows SE S SW / E centre W / NE N NW. */
const draw = (rows, key) =>
  [0, 3, 6]
    .map((i) =>
      rows
        .slice(i, i + 3)
        .map((r) => r[key])
        .join(' '),
    )
    .join(' / ');
const ORDER = ['se', 's', 'sw', 'e', 'c', 'w', 'ne', 'n', 'nw'];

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
  const packs = items.filter((m) => m.adapter === 'feng-shui').map((m) => `${m.id}@${m.version}`);
  console.log(`feng-shui packs in the container: ${packs.join(', ') || '(none)'}`);
  if (!packs.some((p) => p.startsWith('feng-shui-default@')))
    fail('GET /api/methods does not list feng-shui-default with adapter feng-shui');

  // 2. Made-up entities. The system is off until switched on.
  const man = await call('POST', '/api/entities', {
    type: 'person',
    name: 'Smoke Man',
    gender: 'male',
    birth: wall('2024-02-04T12:00:00+08:00'),
  });
  const after = await call('POST', '/api/entities', {
    type: 'person',
    name: 'Smoke After',
    gender: 'male',
    birth: wall('2024-02-04T17:00:00+08:00'),
  });
  const house = await call('POST', '/api/entities', {
    type: 'property',
    name: 'Smoke House',
    property: { facing_degrees: 180, period: 9 },
  });
  const dated = await call('POST', '/api/entities', {
    type: 'property',
    name: 'Smoke Dated',
    property: { facing_degrees: 165 },
    birth: wall('2005-06-15T00:00:00+08:00', 'date_only'),
  });
  const bare = await call('POST', '/api/entities', { type: 'property', name: 'Smoke Bare' });
  const original = (await call('GET', '/api/settings/charts')).feng_shui;
  if (!same(original, { enabled: false, year_boundary: null, target: null, school: null }))
    fail(`charts.feng_shui should start off and empty, got ${JSON.stringify(original)}`);
  for (const e of [man, after, house, dated, bare])
    if (await stateOf(e.id))
      fail(`a feng-shui state exists for ${e.name} while the switch is unset`);
  console.log(`switch unset: no feng-shui state (settings ${JSON.stringify(original)}), no target`);

  // 3. Switched on: the Kua of the man, the plates of the house, the period read from a date.
  await fs({ enabled: true });
  const kua = await stateOf(man.id);
  if (kua?.status !== 'ok') fail(`man: expected status ok, got ${JSON.stringify(kua)}`);
  const k = kua.payload.kua;
  if (
    k.status !== 'ok' ||
    k.year !== 2023 ||
    k.year_boundary !== 'lichun' ||
    k.raw !== 4 ||
    k.number !== 4 ||
    k.converted !== false ||
    k.trigram !== 'xun' ||
    k.group !== 'east'
  )
    fail(`the man's Kua is ${JSON.stringify(k)}, not year 2023 (lichun), Kua 4, xun, east`);
  const names = k.mansions.map((m) => `${m.direction}=${m.id}`);
  const want = [
    'N=sheng-qi',
    'NE=jue-ming',
    'E=yan-nian',
    'SE=fu-wei',
    'S=tian-yi',
    'SW=wu-gui',
    'W=liu-sha',
    'NW=huo-hai',
  ];
  if (!same(names, want)) fail(`mansions are ${names.join(' ')}`);
  if (
    kua.payload.flying_stars.status !== 'unavailable' ||
    kua.payload.flying_stars.reason !== 'facing_missing'
  )
    fail(`a person has no facing: ${JSON.stringify(kua.payload.flying_stars)}`);
  if (
    kua.payload.annual.status !== 'unavailable' ||
    kua.payload.annual.reason !== 'target_required'
  )
    fail(`no target typed: ${JSON.stringify(kua.payload.annual)}`);
  if (!String(kua.payload.pack?.pack).startsWith('feng-shui-default@'))
    fail(`the answer did not come from the built-in pack: ${JSON.stringify(kua.payload.pack)}`);
  if (!kua.rendered_text?.en?.endsWith(FOOTER))
    fail(`the English text does not end with the footer: ...${kua.rendered_text?.en?.slice(-120)}`);
  if (REFUSED.test(JSON.stringify(kua))) fail('the Kua chart carries a word the product refuses');
  console.log(
    'on: man 2024-02-04 12:00 -> year 2023, Kua 4, xun, east, eight mansions in compass order',
  );

  // The Kua of 1981 (man) and 1973 (woman) are values a page prints (status 7.1).
  for (const [gender, year, number] of [
    ['male', 1981, 1],
    ['female', 1973, 6],
  ]) {
    const e = await call('POST', '/api/entities', {
      type: 'person',
      name: `Smoke ${year}`,
      gender,
      birth: {
        calendar: 'solar',
        datetime: `${year}-06-15T04:00:00+00:00`,
        tz: 'UTC',
        time_known: 'exact',
      },
    });
    const s = await stateOf(e.id);
    if (s?.payload?.kua?.number !== number || s.payload.kua.year !== year)
      fail(`${gender} ${year}: Kua ${JSON.stringify(s?.payload?.kua)}, not ${number}`);
  }
  console.log('on: 1981 man Kua 1, 1973 woman Kua 6 (values a page prints)');

  const fh = await stateOf(house.id);
  if (fh?.status !== 'ok') fail(`house: expected status ok, got ${JSON.stringify(fh)}`);
  const f = fh.payload.flying_stars;
  if (f.status !== 'ok') fail(`house flying stars: ${JSON.stringify(f)}`);
  if (
    !same(
      f.palaces.map((p) => p.palace),
      ORDER,
    )
  )
    fail(`the nine palaces are not in the drawing order: ${f.palaces.map((p) => p.palace)}`);
  if (
    f.facing.degrees !== 180 ||
    f.facing.mountain !== 'wu' ||
    f.facing.palace !== 's' ||
    f.sitting.mountain !== 'zi' ||
    f.sitting.palace !== 'n' ||
    f.period.number !== 9 ||
    f.period.source !== 'typed'
  )
    fail(
      `facing, sitting or period: ${JSON.stringify({ facing: f.facing, sitting: f.sitting, period: f.period })}`,
    );
  // FS-2 (status 7.3): the star 5 in the centre of the mountain plate; recomputed, not copied.
  if (draw(f.palaces, 'base') !== '8 4 6 / 7 9 2 / 3 5 1')
    fail(`base is ${draw(f.palaces, 'base')}`);
  if (f.mountain_plate.centre !== 5 || f.mountain_plate.direction !== 'reverse')
    fail(`mountain plate ${JSON.stringify(f.mountain_plate)}`);
  if (draw(f.palaces, 'mountain') !== '6 1 8 / 7 5 3 / 2 9 4')
    fail(`mountain plate is ${draw(f.palaces, 'mountain')}`);
  if (f.water_plate.centre !== 4 || f.water_plate.direction !== 'forward')
    fail(`water plate ${JSON.stringify(f.water_plate)}`);
  if (draw(f.palaces, 'water') !== '3 8 1 / 2 4 6 / 7 9 5')
    fail(`water plate is ${draw(f.palaces, 'water')}`);
  if (fh.payload.kua.status !== 'unavailable' || fh.payload.kua.reason !== 'birth_missing')
    fail(`a property with no birth has no Kua: ${JSON.stringify(fh.payload.kua)}`);
  if (!fh.rendered_text?.en?.includes('| centre | 9 | 5 | 4 |'))
    fail('the text lacks the centre palace row');
  if (!fh.rendered_text.en.endsWith(FOOTER)) fail('the house text does not end with the footer');
  if (REFUSED.test(JSON.stringify(fh))) fail('the house chart carries a word the product refuses');
  console.log(
    'on: house facing 180, period 9 typed: base 8 4 6 / 7 9 2 / 3 5 1, mountain centre 5 reverse, water centre 4 forward',
  );

  const fd = (await stateOf(dated.id))?.payload?.flying_stars;
  if (fd?.status !== 'ok' || fd.period.number !== 8 || fd.period.source !== 'date')
    fail(`period from the date: ${JSON.stringify(fd?.period ?? fd)}`);
  if (
    draw(fd.palaces, 'base') !== '7 3 5 / 6 8 1 / 2 4 9' ||
    draw(fd.palaces, 'mountain') !== '5 9 7 / 6 4 2 / 1 8 3' ||
    draw(fd.palaces, 'water') !== '2 7 9 / 1 3 5 / 6 8 4'
  )
    fail(
      `status 7.7 period 8 at 165 degrees: ${draw(fd.palaces, 'base')} | ${draw(fd.palaces, 'mountain')} | ${draw(fd.palaces, 'water')}`,
    );
  console.log('on: facing 165 and a date 2005-06-15: period 8 from the date, plates of status 7.7');

  const none = await stateOf(bare.id);
  if (
    none?.status !== 'not_computable' ||
    none.code !== 'FACING_REQUIRED' ||
    none.reason !== 'facing_missing' ||
    none.payload !== null
  )
    fail(`a property with nothing typed: expected FACING_REQUIRED, got ${JSON.stringify(none)}`);
  console.log('property with nothing typed: not_computable, FACING_REQUIRED, facing_missing');

  // 4. The first payloads, kept to compare byte for byte after every option is cleared.
  const first = {
    man: kua.payload,
    house: fh.payload,
    after: (await stateOf(after.id)).payload,
  };
  if (first.after.kua.year !== 2024 || first.after.kua.number !== 3)
    fail(`after 立春: year 2024 and Kua 3, got ${JSON.stringify(first.after.kua)}`);

  // 5. The target: empty until typed (no default); a year gives the annual block, a date adds the month.
  if ((await call('GET', '/api/settings/charts')).feng_shui.target !== null)
    fail('the target has a default');
  await fs({ target: '2026' });
  let a = (await stateOf(house.id)).payload.annual;
  if (
    a.status !== 'ok' ||
    a.target !== '2026' ||
    a.year !== 2026 ||
    a.centre_star !== 1 ||
    a.star_5_palace !== 's' ||
    a.month !== undefined
  )
    fail(`annual 2026: ${JSON.stringify(a)}`);
  if (
    draw(
      a.palaces.map((p) => ({ ...p })),
      'star',
    ) !== '9 5 7 / 8 1 3 / 4 6 2'
  )
    fail(`annual plate ${draw(a.palaces, 'star')}`);
  if (a.tai_sui.branch !== 'wu' || a.tai_sui.mountain !== 'wu' || a.tai_sui.palace !== 's')
    fail(`Tai Sui ${JSON.stringify(a.tai_sui)}`);
  const killings = a.three_killings.map((x) => `${x.id}=${x.branch}/${x.palace}`).join(' ');
  if (killings !== 'jie-sha=hai/nw zai-sha=zi/n sui-sha=chou/ne')
    fail(`Three Killings ${killings}`);
  console.log(
    'target 2026: centre 1, star 5 in S, Tai Sui wu (S), Three Killings hai NW, zi N, chou NE',
  );
  await fs({ target: '2026-06-15' });
  a = (await stateOf(house.id)).payload.annual;
  if (
    a.status !== 'ok' ||
    a.month?.index !== 5 ||
    a.month.branch !== 'wu' ||
    a.month.centre_star !== 4
  )
    fail(`annual month for 2026-06-15: ${JSON.stringify(a.month)}`);
  console.log('target 2026-06-15: month 5 (wu), centre star 4');
  await refusedWith({ target: '2026-13-01' }, 'VALIDATION_FAILED');
  await refusedWith({ target: '26' }, 'VALIDATION_FAILED');
  await refusedWith({ school: 'no-such-school' }, 'CHART_SCHOOL_UNKNOWN');
  if ((await call('GET', '/api/settings/charts')).feng_shui.target !== '2026-06-15')
    fail('a refused value changed the target');
  console.log('malformed target and unknown school refused; the target is unchanged');

  // 6. The year boundary: a birth just after the instant of 立春 and the lunar new year six days later.
  await fs({ year_boundary: 'lunar_new_year' });
  const lny = (await stateOf(after.id)).payload;
  if (lny.kua.year !== 2023 || lny.kua.number !== 4 || lny.kua.year_boundary !== 'lunar_new_year')
    fail(`lunar_new_year: ${JSON.stringify(lny.kua)}`);
  if (!same(lny.options.year_boundary, 'lunar_new_year'))
    fail(`options ${JSON.stringify(lny.options)}`);
  await fs({ school: 'lunar-new-year', year_boundary: null });
  const viaSchool = (await stateOf(after.id)).payload;
  if (viaSchool.kua.year !== 2023 || viaSchool.pack.school !== 'lunar-new-year')
    fail(`school lunar-new-year: ${JSON.stringify({ kua: viaSchool.kua, pack: viaSchool.pack })}`);
  console.log('year boundary: lunar new year gives 2023 and Kua 4 (the option and the school)');

  // 6b. MM.D: the compass and the plate through the one export route, as SVG and PNG. The built-in strings, terms and guides are new
  // assets too. Every value is COMPUTED by this project's own working above (Kua 4 for the man, FS-2 for the house), not published.
  const {
    ics_feed_url: _a,
    updated_at: _b,
    providers: _c,
    ...doc
  } = await call('GET', '/api/settings');
  await call('PUT', '/api/settings', {
    ...doc,
    redaction_defaults: { clipboard: 'none', file: 'none' },
  });
  const exportOf = (e, chart, over = {}) =>
    raw('POST', `/api/entities/${e.id}/charts/export`, {
      chart,
      format: 'svg',
      theme: 'light',
      header: 'minimal',
      as_of: '2026-06-15',
      language: 'en',
      options: {},
      text_mode: 'live',
      ...over,
    });
  const recordsOf = async (e) => (await call('GET', `/api/entities/${e.id}`)).left_system.exports;
  const svgOf = (r) => r.bytes.toString('utf8');
  const fileOk = (r, kind) =>
    r.res.status === 200 &&
    r.res.headers.get('content-type')?.startsWith('image/svg+xml') &&
    new RegExp(`filename="seshatlas-${kind}-\\d{4}-\\d{2}-\\d{2}-[0-9a-f]{6}\\.svg"`).test(
      r.res.headers.get('content-disposition') ?? '',
    ) &&
    svgOf(r).startsWith('<svg') &&
    !/Smoke|2024-02-04|2005-06-15|<script|href|<image/i.test(svgOf(r));
  const compass = await exportOf(man, 'fengshui-mansions');
  const compassSvg = svgOf(compass);
  if (
    !fileOk(compass, 'fengshui-mansions') ||
    ![
      'Sheng Qi',
      'Jue Ming',
      'Yan Nian',
      'Fu Wei',
      'Tian Yi',
      'Wu Gui',
      'Liu Sha',
      'Huo Hai',
      'Kua',
      'South at the top',
    ].every((w) => compassSvg.includes(w))
  )
    fail(`the compass SVG: ${compass.res.status} ${compassSvg.slice(0, 200)}`);
  const compassAgain = await exportOf(man, 'fengshui-mansions');
  if (!compassAgain.bytes.equals(compass.bytes)) fail('the compass is not deterministic');
  const northUp = await exportOf(man, 'fengshui-mansions', {
    options: { orientation: 'north_up' },
  });
  if (
    !fileOk(northUp, 'fengshui-mansions') ||
    !svgOf(northUp).includes('North at the top') ||
    northUp.bytes.equals(compass.bytes)
  )
    fail('the compass with North at the top is not another picture that says so');
  const compassPng = await exportOf(man, 'fengshui-mansions', {
    format: 'png',
    png_size: 1200,
    text_mode: undefined,
  });
  const png = (r) =>
    r.res.status === 200 && r.bytes.subarray(1, 4).equals(Buffer.from('PNG'))
      ? Math.max(r.bytes.readUInt32BE(16), r.bytes.readUInt32BE(20))
      : 0;
  if (png(compassPng) !== 1200)
    fail(`the compass PNG: ${compassPng.res.status} long side ${png(compassPng)}`);
  console.log(
    `fengshui-mansions: SVG ${compass.bytes.length} bytes with the eight names, Kua and South at the top (the same bytes twice); North at the top is another picture; PNG long side 1200`,
  );

  const natal = await exportOf(house, 'fengshui-plate');
  const natalSvg = svgOf(natal);
  if (
    !fileOk(natal, 'fengshui-plate') ||
    !natalSvg.includes('Flying Stars plate') ||
    !natalSvg.includes('Period 9') ||
    !natalSvg.includes('South at the top')
  )
    fail(`the natal plate SVG: ${natal.res.status} ${natalSvg.slice(0, 200)}`);
  const annualPlate = await exportOf(house, 'fengshui-plate', { options: { plate: 'annual' } });
  const monthlyPlate = await exportOf(house, 'fengshui-plate', {
    options: { plate: 'monthly', orientation: 'north_up' },
  });
  if (
    !fileOk(annualPlate, 'fengshui-plate') ||
    !svgOf(annualPlate).includes('annual stars plate') ||
    !svgOf(annualPlate).includes('Annual plate, year 2026')
  )
    fail('the annual plate SVG does not say so');
  if (
    !fileOk(monthlyPlate, 'fengshui-plate') ||
    !svgOf(monthlyPlate).includes('monthly stars plate') ||
    !svgOf(monthlyPlate).includes('North at the top')
  )
    fail('the monthly plate SVG does not say so');
  const platePng = await exportOf(house, 'fengshui-plate', {
    format: 'png',
    png_size: 1200,
    text_mode: undefined,
  });
  if (png(platePng) !== 1200)
    fail(`the plate PNG: ${platePng.res.status} long side ${png(platePng)}`);
  console.log(
    'fengshui-plate: the natal, annual (2026) and monthly (North at the top) plates each say so in their own title; PNG long side 1200',
  );

  // MM.D wave 3: the ring of the 24 mountains and the facing. The names are the 24 of the payload's `labels.mountain` (round R-7.2), each
  // with its number; the facing and the sitting say their mountain and the bearing (180: Wu faces, Zi sits; 165: Bing and Ren). South at
  // the top is the default and North at the top another picture that says so; a property without a facing gets the calm 200 that
  // says none is recorded (no ring, no name): a property with a birth, so that the chart exists, and no facing typed.
  const mountains = fh.payload.labels.mountain;
  if (Object.keys(mountains).length !== 24)
    fail(`labels.mountain holds ${Object.keys(mountains).length} names, not 24`);
  const ring = await exportOf(house, 'fengshui-facing');
  const ringSvg = svgOf(ring);
  const unescaped = (t) => t.replaceAll('&#39;', "'");
  if (
    !fileOk(ring, 'fengshui-facing') ||
    !ringSvg.includes('Feng Shui, twenty-four mountains and the facing') ||
    !ringSvg.includes('South at the top') ||
    !Object.values(mountains).every(
      (m) => ringSvg.includes(m.en) && ringSvg.includes(m['zh-CN']),
    ) ||
    !unescaped(ringSvg).includes('Facing: Wu (午), Bearing 180.0°. Sitting: Zi (子).')
  )
    fail(`the facing ring SVG: ${ring.res.status} ${ringSvg.slice(0, 200)}`);
  if (!(await exportOf(house, 'fengshui-facing')).bytes.equals(ring.bytes))
    fail('the facing ring is not deterministic');
  const ringNorth = await exportOf(house, 'fengshui-facing', {
    options: { orientation: 'north_up' },
  });
  if (
    !fileOk(ringNorth, 'fengshui-facing') ||
    !svgOf(ringNorth).includes('North at the top') ||
    svgOf(ringNorth).includes('South at the top') ||
    ringNorth.bytes.equals(ring.bytes)
  )
    fail('the facing ring with North at the top is not another picture that says so');
  const ringDated = svgOf(await exportOf(dated, 'fengshui-facing', { preview: true }));
  if (!unescaped(ringDated).includes('Facing: Bing (丙), Bearing 165.0°. Sitting: Ren (壬).'))
    fail('the ring of a facing of 165 does not name Bing and Ren');
  const ringPng = await exportOf(house, 'fengshui-facing', {
    format: 'png',
    png_size: 1200,
    text_mode: undefined,
  });
  if (png(ringPng) !== 1200) fail(`the ring PNG: ${ringPng.res.status} long side ${png(ringPng)}`);
  const unfaced = await call('POST', '/api/entities', {
    type: 'property',
    name: 'Smoke Unfaced',
    gender: 'female',
    birth: wall('2000-08-16T04:00:00+08:00'),
  });
  const noFacing = await exportOf(unfaced, 'fengshui-facing', { preview: true });
  const noFacingSvg = svgOf(noFacing);
  if (
    noFacing.res.status !== 200 ||
    !noFacingSvg.startsWith('<svg') ||
    !noFacingSvg.includes('Not drawn: no facing is recorded for this property') ||
    noFacingSvg.includes('Zi (') ||
    /Facing: /.test(noFacingSvg)
  )
    fail(`no facing: ${noFacing.res.status} ${noFacingSvg.slice(0, 200)}`);
  console.log(
    'fengshui-facing: the 24 names with Wu facing and Zi sitting at 180 (Bing and Ren at 165), South at the top and North at the top two pictures, the same bytes twice, PNG long side 1200; no facing: a 200 file that says none is recorded, no name',
  );

  // A property has no Kua: the compass is refused as a chart that cannot be drawn, and nothing is written for it.
  const noKua = await exportOf(house, 'fengshui-mansions');
  if (noKua.res.status !== 422 || !noKua.bytes.toString().includes('CHART_NOT_COMPUTABLE'))
    fail(`a property's compass: expected 422 CHART_NOT_COMPUTABLE, got ${noKua.res.status}`);

  // A preview records nothing; each saved file records its kind and the style, and nothing of the person.
  const manBefore = (await recordsOf(man)).length;
  const preview = await exportOf(man, 'fengshui-mansions', { preview: true });
  if (preview.res.status !== 200 || (await recordsOf(man)).length !== manBefore)
    fail('a preview wrote a record');
  const kinds = (await recordsOf(man))
    .concat(await recordsOf(house))
    .map((r) => r.chart_ref?.view)
    .sort();
  const wantKinds = [
    'fengshui-facing',
    'fengshui-facing',
    'fengshui-facing',
    'fengshui-facing',
    'fengshui-mansions',
    'fengshui-mansions',
    'fengshui-mansions',
    'fengshui-mansions',
    'fengshui-plate',
    'fengshui-plate',
    'fengshui-plate',
    'fengshui-plate',
  ];
  if (!same(kinds, wantKinds)) fail(`records: ${JSON.stringify(kinds)}`);
  if (/Smoke|2024-02-04/.test(JSON.stringify(await recordsOf(man))))
    fail('a record carries the person');
  console.log(
    'records: four files of each kind (SVG twice, North at the top and PNG for the compass and the facing ring; natal, annual, monthly and PNG for the plate), none for the preview',
  );

  // The chart gate refuses both kinds under strip (the picture is birth data).
  await call('PUT', '/api/settings', {
    ...doc,
    redaction_defaults: { clipboard: 'strip', file: 'strip' },
  });
  for (const [e, chart] of [
    [man, 'fengshui-mansions'],
    [house, 'fengshui-plate'],
    [house, 'fengshui-facing'],
  ]) {
    const held = await exportOf(e, chart);
    if (held.res.status !== 409 || !held.bytes.toString().includes('CHARTS_WITHHELD'))
      fail(`${chart} under strip: expected 409 CHARTS_WITHHELD, got ${held.res.status}`);
  }
  await call('PUT', '/api/settings', {
    ...doc,
    redaction_defaults: { clipboard: 'none', file: 'none' },
  });
  console.log('under strip: all three kinds refused 409 CHARTS_WITHHELD');

  // 7. Every option cleared: the first payloads come back byte for byte.
  await fs({ target: null, year_boundary: null, school: null });
  const cleared = (await call('GET', '/api/settings/charts')).feng_shui;
  if (!same(cleared, { enabled: true, year_boundary: null, target: null, school: null }))
    fail(`options cleared: ${JSON.stringify(cleared)}`);
  for (const [key, e] of [
    ['man', man],
    ['house', house],
    ['after', after],
  ]) {
    const back = (await stateOf(e.id)).payload;
    if (JSON.stringify(back) !== JSON.stringify(first[key]))
      fail(
        `options cleared: the payload of ${key} differs from the first one:\n${JSON.stringify(back)}\n${JSON.stringify(first[key])}`,
      );
  }
  console.log('options cleared: the payloads are the first payloads again, byte for byte');

  // 8. Switched off again: the states are gone and the settings are as they were.
  await fs({ enabled: false });
  for (const e of [man, after, house, dated, bare])
    if (await stateOf(e.id))
      fail(`a feng-shui state is still there for ${e.name} after switching off`);
  const end = (await call('GET', '/api/settings/charts')).feng_shui;
  if (!same(end, original))
    fail(`settings after switching off ${JSON.stringify(end)}, were ${JSON.stringify(original)}`);
  console.log('switched off: no feng-shui state, settings as at the start');
  // The pictures follow the switch: with the system off the file, the preview and the PNG are refused CHART_SYSTEM_OFF before anything is drawn.
  const recordsNow = (await recordsOf(man)).length + (await recordsOf(house)).length;
  for (const [e, chart] of [
    [man, 'fengshui-mansions'],
    [house, 'fengshui-plate'],
    [house, 'fengshui-facing'],
  ])
    for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
      const off = await exportOf(e, chart, over);
      if (off.res.status !== 422 || !off.bytes.toString().includes('CHART_SYSTEM_OFF'))
        fail(`${chart} switched off: expected 422 CHART_SYSTEM_OFF, got ${off.res.status}`);
    }
  if ((await recordsOf(man)).length + (await recordsOf(house)).length !== recordsNow)
    fail('a refused request wrote a record');
  console.log(
    'switched off: all three kinds refused CHART_SYSTEM_OFF (file, preview, PNG), no new record',
  );
  console.log('OK');
} catch (e) {
  console.error(`FAIL: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
