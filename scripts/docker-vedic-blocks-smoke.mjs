// Proves in the REAL image that the three Vedic blocks ship and compute (SPEC 12.13 and 12.8, MM.5b and MM.5d, ADR-0130): runs the image as the
// deploy docs do (read-only root, all capabilities dropped), checks that the built-in `vedic-default` pack holds its three new files
// (`vargas.yaml`, `ashtakavarga.yaml`, `rules.yaml`, listed by `method.yaml` and answered by `GET /api/methods/:id/data` as four lists of
// choices), that a made-up chart of the probe has no key of a block while the options are unset, that switching the three options on gives,
// for the probe (mm-5a-status.md 7.4, Ayodhya, 1990-01-15 12:00 IST; every value COMPUTED on the Swiss backend, not a published value):
// the Navamsa row of mm-5b-status.md 7.6 (the Ascendant in Mithuna, the Moon in Tula), the points of mm-5d-status.md 7.2 (the totals 48, 49,
// 39, 54, 56, 52, 39 and 49, the seven added adding to 337) and the Mars line (house 8 from the Ascendant, house 4 from the Moon) with the
// footer last; that the choices of the pack change the chart (the Dashavarga, the other points table, the widest rules), that an unknown id is
// refused, that a birth with no place says `location_required` for the Ascendant parts, and that clearing the options (null) gives back the
// very same payload and texts as before, byte for byte.
//   docker build -f deploy/Dockerfile -t seshatlas:mm5bd .
//   node scripts/docker-vedic-blocks-smoke.mjs --image seshatlas:mm5bd [--port 18799]
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18799;
const NAME = `seshatlas-vedic-blocks-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0011';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';
const FOOTER = 'Computed by vedic v1. This is a calculation, not an interpretation.';
/** Every API read of a chart is as of this day, so the `running` chain does not move with the clock. */
const AS_OF = '2026-06-15';
const PACK_DIR = '/app/server/methods/vedic-default';
const NEW_FILES = ['vargas.yaml', 'ashtakavarga.yaml', 'rules.yaml'];
const BLOCKS = ['vargas', 'ashtakavarga', 'rule_held'];
const MD_HEADING = {
  vargas: '### Divisional charts',
  ashtakavarga: '### Ashtakavarga',
  rule_held: '### Rule held',
};
const KEYS = [
  'vargas',
  'varga_set',
  'varga_rules',
  'ashtakavarga',
  'ashtakavarga_table',
  'rule_held',
  'rule_set',
];
/** The keys of the payload of MM.5a, in order: a block adds one while it is on. */
const BASE_KEYS = [
  'grahas',
  'lagna',
  'houses',
  'dasha',
  'panchang',
  'library',
  'options',
  'pack',
  'approximate_time',
  'labels',
];

/** The probe of mm-5a-status.md 7.4: a place chosen as a coordinate pair (Ayodhya), not a person's place. */
const PROBE = {
  calendar: 'solar',
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: { name: 'Ayodhya', lat: 26.7922, lon: 82.1998 },
};
const NO_PLACE = { ...PROBE, location: undefined };

// COMPUTED, NOT PUBLISHED VALUES (mm-5b-status.md 7.6 and mm-5d-status.md 7.2, the server pins of vedic-blocks-vectors.test.ts).
const D9 = {
  lagna: 'mithuna',
  grahas: {
    sun: 'makara',
    moon: 'tula',
    mars: 'kumbha',
    mercury: 'kanya',
    jupiter: 'dhanu',
    venus: 'meena',
    saturn: 'vrischika',
    rahu: 'karka',
    ketu: 'makara',
  },
};
const VARGAS = [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60];
const TARGETS = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'];
const TARGET_TOTALS = [48, 49, 39, 54, 56, 52, 39];
const LAGNA_TOTAL = 49;
const SAV = [34, 28, 29, 23, 28, 34, 32, 29, 22, 26, 31, 21];
const SAV_LIBRARIES = [33, 29, 29, 23, 28, 34, 32, 29, 22, 26, 30, 22];
const SEARCHED = ['mars-with-2', 'seven-in-arc', 'saturn-moon-3'];
const MARS_LAGNA =
  'Mars is in house 8 from the Ascendant, counted by signs (pack vedic-default@1.0.0, rule mars-with-2, source: PyJHora, vedic-astrology-toolkit; read 2026-11-26)';

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
let checks = 0;
const must = (cond, msg) => {
  checks++;
  if (!cond) fail(msg);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-vedic-blocks-smoke-'));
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
  (await call('GET', `/api/entities/${id}/charts?as_of=${AS_OF}`)).charts.find(
    (c) => c.provider_id === 'vedic',
  );
const vedic = (body) => call('PATCH', '/api/settings/charts', { vedic: body });
const clear = () => vedic(Object.fromEntries(KEYS.map((k) => [k, null])));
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

  // 1. The built-in pack is in the image with its three new files (a file the build does not copy is missing here), and the view lists the choices.
  const { items } = await call('GET', '/api/methods');
  const pack = items.find((m) => m.adapter === 'vedic' && m.id === 'vedic-default');
  must(pack, 'GET /api/methods does not list vedic-default with adapter vedic');
  const ls = docker('exec', NAME, 'ls', PACK_DIR);
  must(ls.status === 0, `${PACK_DIR} is not in the image: ${ls.stderr}`);
  const files = ls.stdout.split('\n').filter(Boolean);
  for (const f of NEW_FILES)
    must(files.includes(f), `${PACK_DIR}/${f} is not in the image: ${files}`);
  const method = docker('exec', NAME, 'cat', `${PACK_DIR}/method.yaml`).stdout;
  for (const f of NEW_FILES) must(method.includes(`./${f}`), `method.yaml does not list ./${f}`);
  const view = await call('GET', `/api/methods/${encodeURIComponent(pack.id)}/data`);
  const ids = (xs) => (Array.isArray(xs) ? xs.map((x) => x.id) : []);
  const lists = {
    varga_sets: ids(view.data?.varga_sets),
    varga_tables: ids(view.data?.varga_tables),
    ashtakavarga_tables: ids(view.data?.ashtakavarga_tables),
    rule_sets: ids(view.data?.rule_sets),
  };
  for (const [k, v] of Object.entries(lists)) must(v.length > 0, `the pack data has no ${k}`);
  must(
    same(lists.varga_sets, ['shodasavarga', 'dashavarga', 'saptavarga', 'shadvarga']) &&
      same(lists.varga_tables, ['bphs', 'd60-from-aries', 'd2-parivritti']) &&
      same(lists.ashtakavarga_tables, ['pvr-form', 'libraries-form']) &&
      same(lists.rule_sets, ['with-2', 'core', 'wide']),
    `the pack lists are not the built-in ones: ${JSON.stringify(lists)}`,
  );
  console.log(
    `pack ${pack.id}@${pack.version}: ${files.length} files (${NEW_FILES.join(', ')} among them); ${Object.entries(
      lists,
    )
      .map(([k, v]) => `${k} ${v.length}`)
      .join(', ')}`,
  );
  const eph = await call('GET', '/api/ephemeris');
  must(eph.backend === 'swiss', 'the sidereal zodiac and the nodes need the Swiss backend');

  // 2. Made-up people: the probe and the same birth with no place. The options are unset: the chart is the one MM.5a gave.
  const mk = (name, birth) =>
    call('POST', '/api/entities', { type: 'person', name, gender: 'female', birth });
  const person = await mk('Smoke Person', PROBE);
  const bare = await mk('Smoke Noplace', NO_PLACE);
  await vedic({ enabled: true });
  const settings0 = (await call('GET', '/api/settings/charts')).vedic;
  for (const k of KEYS)
    must(!(k in settings0), `charts.vedic.${k} should start unset: ${JSON.stringify(settings0)}`);
  const base = await stateOf(person.id);
  must(
    base?.status === 'ok',
    `vedic on: expected status ok, got ${JSON.stringify(base)?.slice(0, 300)}`,
  );
  must(
    same(Object.keys(base.payload), BASE_KEYS),
    `the payload keys are ${Object.keys(base.payload)}`,
  );
  for (const k of KEYS)
    must(!(k in base.payload.options), `options.${k} is there while the blocks are off`);
  for (const b of BLOCKS)
    must(
      !base.rendered_text.en.includes(MD_HEADING[b]),
      `the text has the ${b} section while the block is off`,
    );
  console.log('blocks unset: the payload has the keys of MM.5a and no section');

  // 3. The three options on: the Navamsa, the points and the Mars line of the probe.
  await vedic({ vargas: true, ashtakavarga: true, rule_held: true });
  const on = await stateOf(person.id);
  must(
    on?.status === 'ok',
    `blocks on: expected status ok, got ${JSON.stringify(on)?.slice(0, 300)}`,
  );
  const p = on.payload;
  must(
    same(Object.keys(p), [...BASE_KEYS.slice(0, 5), ...BLOCKS, ...BASE_KEYS.slice(5)]),
    `blocks on: the payload keys are ${Object.keys(p)}`,
  );
  must(
    p.vargas?.status === 'ok' && p.vargas.set === 'shodasavarga' && p.vargas.rules === 'bphs',
    `vargas: ${JSON.stringify(p.vargas)?.slice(0, 200)}`,
  );
  must(
    same(
      p.vargas.rows.map((r) => r.varga),
      VARGAS,
    ),
    `the divisions are ${p.vargas.rows.map((r) => r.varga)}`,
  );
  const d9 = p.vargas.rows.find((r) => r.varga === 9);
  must(d9?.lagna === D9.lagna && same(d9.grahas, D9.grahas), `D9 is ${JSON.stringify(d9)}`);
  const a = p.ashtakavarga;
  must(
    a?.status === 'ok' && a.table === 'pvr-form',
    `ashtakavarga: ${JSON.stringify(a)?.slice(0, 200)}`,
  );
  must(
    same(
      a.bav.map((b) => b.target),
      TARGETS,
    ),
    `the targets are ${a.bav.map((b) => b.target)}`,
  );
  must(
    same(
      a.bav.map((b) => sum(b.points)),
      TARGET_TOTALS,
    ) && sum(a.lagna.points) === LAGNA_TOTAL,
    `the row totals are ${a.bav.map((b) => sum(b.points))} and ${sum(a.lagna.points)}`,
  );
  must(same(a.sav, SAV) && sum(a.sav) === 337, `the seven added are ${a.sav} (sum ${sum(a.sav)})`);
  const r = p.rule_held;
  must(
    r?.status === 'ok' && r.set === 'with-2' && same(r.searched, SEARCHED),
    `rule_held: ${JSON.stringify(r)?.slice(0, 300)}`,
  );
  must(
    same(r.held, [
      { rule: 'mars-with-2', kind: 'house-from', subject: 'mars', reference: 'lagna', house: 8 },
      { rule: 'mars-with-2', kind: 'house-from', subject: 'mars', reference: 'moon', house: 4 },
    ]) && same(r.not_searched, []),
    `the lines held are ${JSON.stringify(r.held)}`,
  );
  const text = on.rendered_text?.en ?? '';
  for (const h of [
    '### Divisional charts',
    '### Ashtakavarga (pack vedic-default@1.0.0, table pvr-form)',
    '### Rule held (pack vedic-default@1.0.0, set with-2)',
  ])
    must(text.includes(h), `the English text has no "${h}" section`);
  must(
    text.includes(`- ${MARS_LAGNA}`),
    'the English text has no line for Mars in house 8 from the Ascendant',
  );
  must(
    text.includes('| D9 | Navamsa | Mithuna | Makara | Tula |'),
    'the English text has no Navamsa row',
  );
  must(
    text.includes('| Mesha | 3 | 6 | 3 | 4 | 6 | 7 | 5 | 4 | 34 |'),
    'the English text has no Mesha row of points',
  );
  must(
    text.trimEnd().endsWith(FOOTER),
    `the English text does not end with the footer: ...${text.slice(-120)}`,
  );
  must(!text.includes('[phone]'), 'the English text holds [phone]');
  console.log(
    `blocks on: D9 Moon ${d9.grahas.moon}, Ascendant ${d9.lagna}; points sum ${sum(a.sav)} (${a.bav.map((b) => sum(b.points)).join(', ')}, Ascendant ${sum(a.lagna.points)}); ${r.held.length} line(s) held (computed, not published values)`,
  );

  // 4. The choices of the pack change the chart; an unknown id is refused and nothing changes.
  await vedic({
    varga_set: 'dashavarga',
    varga_rules: 'd60-from-aries',
    ashtakavarga_table: 'libraries-form',
    rule_set: 'wide',
  });
  const alt = (await stateOf(person.id)).payload;
  must(
    same(
      alt.vargas.rows.map((x) => x.varga),
      [1, 2, 3, 7, 9, 10, 12, 16, 30, 60],
    ),
    'the Dashavarga is not the ten divisions',
  );
  must(alt.vargas.rules === 'd60-from-aries', `the rules are ${alt.vargas.rules}`);
  must(
    same(alt.ashtakavarga.sav, SAV_LIBRARIES) && sum(alt.ashtakavarga.sav) === 337,
    `the libraries' seven added are ${alt.ashtakavarga.sav}`,
  );
  must(
    same(alt.rule_held.searched, ['mars-wide', 'seven-in-arc', 'saturn-moon-5']),
    `the wide set searched ${alt.rule_held.searched}`,
  );
  const before = JSON.stringify((await call('GET', '/api/settings/charts')).vedic);
  for (const [body, code] of [
    [{ varga_set: 'no-such-set' }, 'CHART_VARGA_SET_UNKNOWN'],
    [{ varga_rules: 'no-such-table' }, 'CHART_VARGA_RULES_UNKNOWN'],
    [{ ashtakavarga_table: 'no-such-table' }, 'OPTION_INVALID'],
    [{ rule_set: 'no-such-set' }, 'OPTION_INVALID'],
  ]) {
    const why = await refusedWith(body);
    must(
      why.includes(code),
      `${JSON.stringify(body)} was not refused with ${code}: ${why.slice(0, 200)}`,
    );
  }
  must(
    JSON.stringify((await call('GET', '/api/settings/charts')).vedic) === before,
    'a refused save changed the settings',
  );
  console.log(
    'choices: Dashavarga, Shashtiamsa from Aries, the libraries points table and the wide rules change the chart; unknown ids refused',
  );

  // 5. No place: the Ascendant parts say so and the planets keep their divisions.
  await clear();
  await vedic({ vargas: true, ashtakavarga: true, rule_held: true });
  const nb = (await stateOf(bare.id)).payload;
  must(
    same(nb.vargas.lagna, { status: 'unavailable', reason: 'location_required' }),
    `no place: vargas.lagna is ${JSON.stringify(nb.vargas.lagna)}`,
  );
  must(
    nb.vargas.rows.every((x) => x.lagna === null),
    'no place: a division has an Ascendant',
  );
  must(
    same(nb.vargas.rows.find((x) => x.varga === 9).grahas, D9.grahas),
    'no place: the planets lost their Navamsa',
  );
  must(
    same(nb.ashtakavarga, { status: 'unavailable', reason: 'location_required' }),
    `no place: ashtakavarga is ${JSON.stringify(nb.ashtakavarga)}`,
  );
  must(
    same(nb.rule_held.not_searched, [
      { rule: 'mars-with-2', reference: 'lagna', reason: 'location_required' },
    ]) &&
      same(
        nb.rule_held.held.map((h) => h.reference),
        ['moon'],
      ),
    `no place: rule_held is ${JSON.stringify(nb.rule_held)?.slice(0, 300)}`,
  );
  console.log(
    'no place: location_required for the Ascendant column, the points and the Ascendant rule; the Moon line stays',
  );

  // 6. Cleared (null): the keys are gone and the payload and the texts are the first ones, byte for byte.
  await clear();
  const off = await stateOf(person.id);
  must(
    off?.status === 'ok',
    `options cleared: expected status ok, got ${JSON.stringify(off)?.slice(0, 300)}`,
  );
  const settings1 = (await call('GET', '/api/settings/charts')).vedic;
  for (const k of KEYS) must(!(k in settings1), `charts.vedic.${k} is still set after clearing`);
  must(
    JSON.stringify(off.payload) === JSON.stringify(base.payload),
    'the payload after clearing the options is not the first payload',
  );
  must(
    JSON.stringify(off.rendered_text) === JSON.stringify(base.rendered_text),
    'the text after clearing the options is not the first text',
  );
  console.log('options cleared: the payload and the texts equal the first ones, byte for byte');
  console.log(`OK (${checks} checks)`);
} catch (e) {
  console.error(`FAIL: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
