// Proves in the REAL image that the built-in Numerology and Gematria packs ship and compute (SPEC 12.15 and 12.16, MM.3c): runs the image
// as the deploy docs do (read-only root, all capabilities dropped), checks that `numerology-default` and `gematria-default` are built-in
// method packs, that neither system is in a person's charts while `charts.numerology.enabled` and `charts.gematria.enabled` are unset,
// and that switching them on gives (every value below is COMPUTED by this project's own working, status 8, and is not a published value,
// except the birth number 18 and 9, the birthday 17 and 8 and the word total 38 and 11 that Balliett 1908 prints, and the standard totals
// 18, 376 and 611 that sources print for the Hebrew words below): for a person born 1993-01-29 with the spelling "Tobias Hale" and the
// Hebrew spelling shalom the life path 7 (34), the birthday 11 (29), the expression 11 (38), the soul urge 22, the personality 7 (16),
// the maturity 9, no karmic debt, the lessons 4 and 7, four pinnacles with their ages, the challenges and two bridges, and the five
// cipher values 376, 936, 52, 16 and 112. A pointed Hebrew spelling is saved without its points; a spelling that is not Hebrew is
// refused. The spelling appears nowhere in a payload, a stored text of any language or a stored snapshot. Then: an unknown school and a
// bad option are refused; the Chaldean school and the options move the numbers; clearing every option gives the first payloads back
// byte for byte; a person with nothing typed gets the typed states; and switching off removes the states and gives the settings back
// as they were.
//   docker build -f deploy/Dockerfile -t seshatlas:mm3c .
//   node scripts/docker-numerology-smoke.mjs --image seshatlas:mm3c [--port 18798]
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18798;
const NAME = `seshatlas-numerology-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0012';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';
const NUM_FOOTER = 'Computed by numerology v1. This is a calculation, not an interpretation.';
const GEM_FOOTER = 'Computed by gematria v1. This is a calculation, not an interpretation.';
/** What the page and the text may never say (P2): a judgement, a score, a forecast. */
const REFUSED =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|fortune|forecast|verdict|remedy|destiny|compatib\w+)\b/i;
/** Any Hebrew letter: none may reach a payload, a text or a snapshot. */
const HEBREW_LETTER = /[א-ת]/;

const LATIN = 'Tobias Hale';
const SHALOM = 'שלום';
const POINTED_SHALOM = 'שָׁלוֹם';
const CHAI = 'חי';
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
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-numerology-smoke-'));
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

const stateOf = async (id, provider) =>
  (await call('GET', `/api/entities/${id}/charts`)).charts.find((c) => c.provider_id === provider);
const num = (body) => call('PATCH', '/api/settings/charts', { numerology: body });
const gem = (body) => call('PATCH', '/api/settings/charts', { gematria: body });
/** The call is refused: the answer names the code. */
const refusedWith = async (run, code) => {
  let message = '';
  try {
    await run();
  } catch (e) {
    message = e instanceof Error ? e.message : String(e);
  }
  if (!message.includes(code)) fail(`was not refused with ${code}: ${message || 'accepted'}`);
  return message;
};
const person = (name, over) => call('POST', '/api/entities', { type: 'person', name, ...over });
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
      chart: 'numerology-pinnacles',
      format: 'svg',
      theme: 'light',
      header: 'minimal',
      as_of: '2026-06-15',
      language: 'en',
      options: {},
      text_mode: 'live',
      preview: true,
      ...body,
    }),
  });
  return { status: res.status, text: await res.text() };
}
const faces = (svg) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);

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

  // 1. The two built-in packs are in the image (a folder the build does not copy is missing here).
  const { items } = await call('GET', '/api/methods');
  for (const adapter of ['numerology', 'gematria']) {
    const packs = items.filter((m) => m.adapter === adapter).map((m) => `${m.id}@${m.version}`);
    console.log(`${adapter} packs in the container: ${packs.join(', ') || '(none)'}`);
    if (!packs.some((p) => p.startsWith(`${adapter}-default@`)))
      fail(`GET /api/methods does not list ${adapter}-default with adapter ${adapter}`);
  }

  // 2. Made-up entities. Neither system is there until it is switched on.
  const ming = await person('Smoke Ming', {
    gender: 'male',
    birth: wall('1993-01-29T12:00:00+08:00'),
    spellings: { latin: LATIN, hebrew: POINTED_SHALOM },
  });
  const chai = await person('Smoke Chai', { spellings: { hebrew: CHAI } });
  const yara = await person('Smoke Yara', { spellings: { latin: 'Yara Rey' } });
  const bare = await person('Smoke Bare', {});
  const original = await call('GET', '/api/settings/charts');
  if (
    !same(original.numerology, {
      enabled: false,
      school: null,
      master_numbers: null,
      y_rule: null,
      life_path_method: null,
    }) ||
    !same(original.gematria, { enabled: false, school: null })
  )
    fail(
      `charts.numerology and charts.gematria should start off and empty, got ${JSON.stringify([original.numerology, original.gematria])}`,
    );
  for (const e of [ming, chai, yara, bare])
    for (const provider of ['numerology', 'gematria'])
      if (await stateOf(e.id, provider)) fail(`a ${provider} state exists for ${e.name} while off`);
  console.log('switches unset: no numerology and no gematria state for anyone');

  // The points of the pasted Hebrew are removed at save; a spelling that is not Hebrew is refused with the code.
  const saved = (await call('GET', `/api/entities/${ming.id}`)).entity.spellings;
  if (!same(saved, { latin: LATIN, hebrew: SHALOM }))
    fail(`the spellings were saved as ${JSON.stringify(saved)}, not the points removed`);
  await refusedWith(
    () => person('Smoke Bad', { spellings: { hebrew: 'shalom' } }),
    'SPELLING_INVALID',
  );
  console.log(
    'a pointed Hebrew spelling is saved without its points; "shalom" is refused (SPELLING_INVALID)',
  );

  // 3. Switched on: the numbers of the person (status 8: computed, not a published value).
  await num({ enabled: true });
  await gem({ enabled: true });
  const n = await stateOf(ming.id, 'numerology');
  if (n?.status !== 'ok') fail(`ming: expected numerology ok, got ${JSON.stringify(n)}`);
  const p = n.payload;
  const want = {
    life_path: { number: 7, compound: 34 },
    birthday: { number: 11, compound: 29 },
    expression: { number: 11, compound: 38 },
    soul_urge: { number: 22, compound: 22 },
    personality: { number: 7, compound: 16 },
    maturity: { number: 9, compound: 18 },
    karmic_debt: [],
    karmic_lessons: [4, 7],
    pinnacles: [
      { number: 3, compound: 12, first_age: 0, last_age: 29 },
      { number: 33, compound: 33, first_age: 30, last_age: 38 },
      { number: 9, compound: 36, first_age: 39, last_age: 47 },
      { number: 5, compound: 23, first_age: 48, last_age: null },
    ],
    challenges: [1, 2, 1, 3],
    bridges: [
      { between: ['life_path', 'expression'], number: 5 },
      { between: ['soul_urge', 'personality'], number: 3 },
    ],
  };
  for (const [key, value] of Object.entries(want))
    if (!same(p[key], value))
      fail(`ming ${key} is ${JSON.stringify(p[key])}, not ${JSON.stringify(value)}`);
  if (
    p.options.school !== 'pythagorean' ||
    p.options.master_numbers !== 'three' ||
    p.options.y_rule !== 'consonant' ||
    p.options.life_path_method !== 'reduce-parts' ||
    !same(p.options.master_list, [11, 22, 33])
  )
    fail(`the options in force are ${JSON.stringify(p.options)}`);
  if (!String(p.pack?.pack).startsWith('numerology-default@'))
    fail(`the answer did not come from the built-in pack: ${JSON.stringify(p.pack)}`);
  if (!n.rendered_text?.en?.trimEnd().endsWith(NUM_FOOTER))
    fail(`the English text does not end with the footer: ...${n.rendered_text?.en?.slice(-120)}`);
  console.log(
    'numerology on: 1993-01-29 and the typed spelling -> life path 7 (34), birthday 11 (29), expression 11 (38), soul urge 22, personality 7 (16), maturity 9, lessons 4 and 7, pinnacles 3, 33, 9, 5, challenges 1, 2, 1, 3, bridges 5 and 3',
  );
  const g = await stateOf(ming.id, 'gematria');
  if (g?.status !== 'ok') fail(`ming: expected gematria ok, got ${JSON.stringify(g)}`);
  const wantValues = { standard: 376, 'with-finals': 936, ordinal: 52, small: 16, atbash: 112 };
  if (!same(g.payload.values, wantValues))
    fail(`gematria values ${JSON.stringify(g.payload.values)}, not ${JSON.stringify(wantValues)}`);
  if (!String(g.payload.pack?.pack).startsWith('gematria-default@'))
    fail(
      `the gematria answer did not come from the built-in pack: ${JSON.stringify(g.payload.pack)}`,
    );
  if (!g.rendered_text?.en?.trimEnd().endsWith(GEM_FOOTER))
    fail(
      `the English gematria text does not end with the footer: ...${g.rendered_text?.en?.slice(-120)}`,
    );
  const c = await stateOf(chai.id, 'gematria');
  if (
    !same(c?.payload?.values, {
      standard: 18,
      'with-finals': 18,
      ordinal: 18,
      small: 9,
      atbash: 100,
    })
  )
    fail(`chai: ${JSON.stringify(c?.payload?.values)}`);
  console.log(
    'gematria on: the five ciphers of the Hebrew spelling 376, 936, 52, 16, 112; chai 18, 18, 18, 9, 100',
  );

  // 4. The spelling is nowhere in what the server computes or stores: a payload, a text of any language, a snapshot.
  const detail = await call('GET', `/api/entities/${ming.id}`);
  for (const [what, value] of [
    ['the numerology chart row', n],
    ['the gematria chart row', g],
    ['the stored snapshots', detail.derived_charts],
  ]) {
    const text = JSON.stringify(value);
    if (/tobias|hale/i.test(text) || HEBREW_LETTER.test(text))
      fail(`${what} holds the spelling or a Hebrew letter`);
    if (REFUSED.test(text)) fail(`${what} carries a word the product refuses`);
  }
  for (const row of [n, g]) {
    const langs = Object.keys(row.rendered_text ?? {}).sort();
    if (!same(langs, ['en', 'zh-CN', 'zh-TW'])) fail(`rendered_text languages ${langs.join(',')}`);
  }
  if (!detail.derived_charts.some((s) => s.provider_id === 'numerology'))
    fail('no stored numerology snapshot for the entry');
  console.log(
    'no spelling, no letter breakdown in the payloads, the texts of three languages or the snapshots',
  );

  // 4b. MM.D wave 2: the pinnacles and challenges picture (the date alone). The file holds the four pinnacles with their ages, the life path
  // and the four challenges, and nothing that comes from the typed spelling: no name number, no bridge, no spelling, no Hebrew letter.
  const {
    ics_feed_url: _f,
    updated_at: _u,
    providers: _p,
    ...doc
  } = await call('GET', '/api/settings');
  await call('PUT', '/api/settings', {
    ...doc,
    redaction_defaults: { clipboard: 'none', file: 'none' },
  });
  const pic = await picture(ming.id, { options: { density: 'full' } });
  const face = faces(pic.text);
  if (pic.status !== 200 || !pic.text.startsWith('<svg')) fail(`pinnacles picture: ${pic.status}`);
  for (const w of ['Life path', 'Pinnacle', 'Challenge'])
    if (!face.some((t) => t.includes(w))) fail(`the picture lacks the word ${w}`);
  for (const [i, [number, compound]] of [
    [3, 12],
    [33, 33],
    [9, 36],
    [5, 23],
  ].entries())
    if (!face.includes(String(number)) || !face.includes(String(compound)))
      fail(`the picture lacks pinnacle ${i + 1} (${number}, compound ${compound})`);
  if (
    /tobias|hale|Expression|Soul|Personality|Maturity|Bridge|Smoke|1993-01-29/i.test(
      face.join(' '),
    ) ||
    HEBREW_LETTER.test(pic.text)
  )
    fail('the pinnacles picture carries the spelling, a name number, the name or the date');
  // 22 is not tested: it is a master number the school names at the density full, and the soul urge 22 shares it.
  if (face.includes('16') || face.includes('18'))
    fail('the pinnacles picture carries a number worked out from the spelling');
  if ((await picture(ming.id, { options: { density: 'full' } })).text !== pic.text)
    fail('the pinnacles picture is not the same bytes twice');
  console.log(
    'wave 2 picture: life path 7 (34), pinnacles 3, 33, 9, 5 with their ages and four challenges in the file; no spelling, name number, name or date; the same bytes twice',
  );

  // 5. Typed states: a person with nothing typed, and a spelling alone.
  const noBirth = await stateOf(bare.id, 'numerology');
  if (noBirth?.status !== 'not_computable' || noBirth.code !== 'BIRTH_REQUIRED')
    fail(`bare numerology: ${JSON.stringify(noBirth)}`);
  const noHebrew = await stateOf(bare.id, 'gematria');
  if (
    noHebrew?.status !== 'not_computable' ||
    noHebrew.code !== 'SPELLING_REQUIRED' ||
    noHebrew.reason !== 'spelling_missing'
  )
    fail(`bare gematria: ${JSON.stringify(noHebrew)}`);
  const y = await stateOf(yara.id, 'numerology');
  if (
    y?.status !== 'ok' ||
    !same(y.payload.expression, { number: 3, compound: 39 }) ||
    !same(y.payload.life_path, { status: 'unavailable', reason: 'birth_required' })
  )
    fail(`a spelling alone: ${JSON.stringify(y?.payload)}`);
  console.log(
    'typed states: BIRTH_REQUIRED and SPELLING_REQUIRED (spelling_missing); a spelling alone gives the name numbers',
  );

  // 6. Options: refused when they are not real, and in force when they are.
  await refusedWith(() => num({ school: 'no-such-school' }), 'CHART_SCHOOL_UNKNOWN');
  await refusedWith(() => gem({ school: 'no-such-school' }), 'CHART_SCHOOL_UNKNOWN');
  await refusedWith(() => num({ y_rule: 'sometimes' }), 'VALIDATION_FAILED');
  await refusedWith(() => num({ life_path_method: 'guess' }), 'VALIDATION_FAILED');
  const first = {
    ming: JSON.stringify((await stateOf(ming.id, 'numerology')).payload),
    yara: JSON.stringify((await stateOf(yara.id, 'numerology')).payload),
    gem: JSON.stringify((await stateOf(ming.id, 'gematria')).payload),
  };
  await num({ school: 'chaldean' });
  const chaldean = (await stateOf(ming.id, 'numerology')).payload;
  if (
    !same(chaldean.expression, { number: 5, compound: 32 }) ||
    !same(chaldean.soul_urge, { number: 6, compound: 15 }) ||
    !same(chaldean.personality, { number: 8, compound: 17 }) ||
    !same(chaldean.karmic_lessons, [6, 8]) ||
    chaldean.pack.school !== 'chaldean'
  )
    fail(`the Chaldean school: ${JSON.stringify(chaldean)}`);
  await num({
    school: null,
    master_numbers: 'two',
    y_rule: 'vowel',
    life_path_method: 'sum-digits',
  });
  const o = (await stateOf(yara.id, 'numerology')).payload;
  if (
    !same(o.soul_urge, { number: 3, compound: 21 }) ||
    !same(o.personality, { number: 9, compound: 18 }) ||
    o.options.life_path_method !== 'sum-digits' ||
    !same(o.options.master_list, [11, 22])
  )
    fail(`Y a vowel and masters 11 and 22: ${JSON.stringify(o)}`);
  console.log(
    'Chaldean: expression 5 (32), soul urge 6 (15), personality 8 (17); Y a vowel: soul urge 3 (21), personality 9 (18)',
  );

  // 7. Every option cleared: the first payloads come back byte for byte.
  await num({ school: null, master_numbers: null, y_rule: null, life_path_method: null });
  await gem({ school: null });
  const cleared = await call('GET', '/api/settings/charts');
  if (
    !same(cleared.numerology, {
      enabled: true,
      school: null,
      master_numbers: null,
      y_rule: null,
      life_path_method: null,
    }) ||
    !same(cleared.gematria, { enabled: true, school: null })
  )
    fail(`options cleared: ${JSON.stringify([cleared.numerology, cleared.gematria])}`);
  for (const [key, id, provider] of [
    ['ming', ming.id, 'numerology'],
    ['yara', yara.id, 'numerology'],
    ['gem', ming.id, 'gematria'],
  ]) {
    const back = JSON.stringify((await stateOf(id, provider)).payload);
    if (back !== first[key])
      fail(
        `options cleared: the payload of ${key} differs from the first one:\n${back}\n${first[key]}`,
      );
  }
  console.log('options cleared: the payloads are the first payloads again, byte for byte');

  // 8. A spelling edited: the numbers follow (the cache key holds a hash of the spelling, so the stored chart is recomputed).
  await call('PATCH', `/api/entities/${ming.id}`, {
    spellings: { latin: 'Tobias Lindqvist', hebrew: CHAI },
  });
  const edited = await stateOf(ming.id, 'numerology');
  if (!same(edited.payload.expression, { number: 3, compound: 66 }))
    fail(`the edited spelling: ${JSON.stringify(edited.payload.expression)}`);
  if (!same((await stateOf(ming.id, 'gematria')).payload.values.standard, 18))
    fail('the edited Hebrew spelling did not change the gematria value');
  await call('PATCH', `/api/entities/${ming.id}`, { spellings: { latin: LATIN, hebrew: SHALOM } });
  if (JSON.stringify((await stateOf(ming.id, 'numerology')).payload) !== first.ming)
    fail('the spelling put back did not give the first payload back');
  console.log(
    'a spelling edited: the numbers follow, and put back they are the first numbers again',
  );

  // 9. Switched off again: the states are gone and the settings are as they were.
  await num({ enabled: false });
  await gem({ enabled: false });
  for (const e of [ming, chai, yara, bare])
    for (const provider of ['numerology', 'gematria'])
      if (await stateOf(e.id, provider))
        fail(`a ${provider} state is still there for ${e.name} after switching off`);
  const left = await call('GET', `/api/entities/${ming.id}`);
  if (left.derived_charts.some((s) => ['numerology', 'gematria'].includes(s.provider_id)))
    fail('a stored snapshot of a system that is off is still read');
  const end = await call('GET', '/api/settings/charts');
  if (!same(end.numerology, original.numerology) || !same(end.gematria, original.gematria))
    fail(`settings after switching off ${JSON.stringify([end.numerology, end.gematria])}`);
  console.log(
    'switched off: no numerology or gematria state, no snapshot, settings as at the start',
  );
  console.log('OK');
} catch (e) {
  console.error(`FAIL: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
