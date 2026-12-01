// Proves in the REAL image that the Human Design centres and channels picture (MM.D wave 4, ADR-0136) ships and answers: runs the image as the
// deploy docs do (read-only root, all capabilities dropped), checks that the built-in guide `human-design-glossary` is listed and served (a
// folder the build does not copy would be missing here), switches Human Design on, and for the Brussels test vector (a test vector from an MIT
// test file, not a published value; the defined centres and channels are computed, not published values) saves the picture as an editable SVG and
// as a PNG: the title, the key, 36 channel lines of one tone and one width (33 dashed), no hue (only the seven neutral tones), no name, birth date
// or place, the same bytes twice, the same bytes for the same birth with no place, the file name, one record for each file and none for a preview.
// Then the gates: the place withheld still saves (only the header `full` is refused), strip is CHARTS_WITHHELD, the switch off is
// CHART_SYSTEM_OFF, a date without a time is CHART_NOT_COMPUTABLE, and a chart calculated with another chart-data pack (a copy of the standard one
// under another id, imported through the real route) is 422 CHART_NOT_COMPUTABLE, with nothing recorded; the standard pack draws again when chosen
// back. Settings are re-read before each PUT (a PUT with an old copy resets the chart settings).
//   docker build -f deploy/Dockerfile -t seshatlas:wave4 .
//   node scripts/docker-wave4-smoke.mjs --image seshatlas:wave4 [--port 18810] [--name seshatlas-wave4-smoke]
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1. No dependency: the
// pack zip is a stored (uncompressed) zip written here.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18810;
const NAME = args.includes('--name')
  ? args[args.indexOf('--name') + 1]
  : `seshatlas-wave4-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0004';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';
const KIND = 'human-design-centres';
const AS_OF = '2026-06-15';
const STANDARD = new URL('../packages/packs/methods/human-design-default/', import.meta.url);
/** The seven neutral tones of the default style, light (packages/core/src/chartviz/tones.ts). */
const NEUTRAL = ['#f4ecdf', '#fbf7f0', '#2a2420', '#5b5147', '#8a7e70', '#ddd2c0', '#837462'];
/** What a file or a refusal must never carry of the person. */
const SECRET =
  /Smoke Person|Orchid|Brussels|1992-12-0|1992|00:35|50\.8467|4\.3525|Europe\/|\+01:00/;

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-wave4-smoke-'));
writeFileSync(join(dir, 'session_secret'), 'smoke-session-secret-'.padEnd(64, 'x'), {
  mode: 0o444,
});

// ---- a stored zip (local headers, the central directory and the end record) ----
function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nm = Buffer.from(name, 'utf8');
    const data = Buffer.from(text, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(33, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nm.length, 26);
    local.writeUInt16LE(0, 28);
    parts.push(local, nm, data);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(0, 10);
    c.writeUInt16LE(0, 12);
    c.writeUInt16LE(33, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(data.length, 20);
    c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(nm.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(c, nm);
    offset += 30 + nm.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cd, end]);
}
/** The standard Human Design pack, copied under another id with the name of one table changed (so that its content differs). */
function copyOfTheStandardPack() {
  const files = {};
  for (const e of readdirSync(STANDARD, { withFileTypes: true })) {
    if (!e.isFile()) continue;
    let text = readFileSync(new URL(e.name, STANDARD), 'utf8');
    if (e.name === 'method.yaml')
      text = text
        .replace('id: human-design-default', 'id: human-design-alt')
        .replace('publisher: builtin\n', '');
    if (e.name === 'centres.yaml')
      text = text.replace('name: { en: "Nine centres" }', 'name: { en: "Nine centres (copy)" }');
    files[e.name] = text;
  }
  return zip(files);
}

// ---- the session ----
let cookies = '';
let csrf = '';
async function request(method, path, { json, form } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      origin: BASE,
      ...(cookies ? { cookie: cookies } : {}),
      ...(csrf && method !== 'GET' ? { 'x-csrf-token': csrf } : {}),
      ...(json ? { 'content-type': 'application/json' } : {}),
    },
    ...(json ? { body: JSON.stringify(json) } : {}),
    ...(form ? { body: form } : {}),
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
  return res;
}
/** A call that must succeed, answered as JSON. */
async function call(method, path, json) {
  const res = await request(method, path, { json });
  const data = await res.json();
  if (data?.csrf_token) csrf = data.csrf_token;
  if (!res.ok) fail(`${method} ${path} -> ${res.status} ${JSON.stringify(data).slice(0, 300)}`);
  return data;
}
/** The export route: the status, the headers and the bytes (a refusal is not a failure here). */
async function exportOf(id, over = {}) {
  const res = await request('POST', `/api/entities/${id}/charts/export`, {
    json: {
      chart: KIND,
      format: 'svg',
      theme: 'light',
      header: 'minimal',
      as_of: AS_OF,
      language: 'en',
      options: {},
      text_mode: 'live',
      ...over,
    },
  });
  return { res, status: res.status, bytes: Buffer.from(await res.arrayBuffer()) };
}
const textOf = (r) => r.bytes.toString('utf8');
const codes = (r) => {
  try {
    return (JSON.parse(textOf(r)).errors ?? []).map((e) => e.code);
  } catch {
    return [];
  }
};
const detailOf = (r, code) => JSON.parse(textOf(r)).errors?.find((e) => e.code === code)?.detail;
const setSettings = async (patch) => {
  const {
    ics_feed_url: _a,
    updated_at: _b,
    providers: _c,
    ...doc
  } = await call('GET', '/api/settings');
  return call('PUT', '/api/settings', { ...doc, ...patch });
};
const exportsOf = async (id) => (await call('GET', `/api/entities/${id}`)).left_system.exports;
/** The text nodes of a saved file, in order. */
const faces = (svg) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1].trim());
const colours = (svg) => [
  ...new Set([...svg.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0].toLowerCase())),
];
const check = (ok, what) => {
  if (!ok) fail(what);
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
  const eph = await call('GET', '/api/ephemeris');
  console.log(`ephemeris backend: ${eph.backend}`);
  if (eph.backend !== 'swiss')
    fail('the Swiss ephemeris is not the backend: the chart would be a typed state');

  // 1. The built-in guide ships: listed as built in with its scope and four terms, served in both written languages.
  const list = await call('GET', '/api/guides');
  const guide = list.items.find((g) => g.id === 'human-design-glossary');
  console.log(
    `guide: ${JSON.stringify({ id: guide?.id, builtin: guide?.builtin, source: guide?.source, scope: guide?.scope, terms: guide?.counts?.terms })}`,
  );
  check(
    guide?.builtin &&
      guide.source === 'builtin' &&
      guide.scope === 'human-design' &&
      guide.counts.terms === 4,
    'human-design-glossary is not listed as a built-in guide of the scope human-design with its four terms',
  );
  const ids = [
    'human-design:centre',
    'human-design:channel',
    'human-design:gate',
    'human-design:defined',
  ];
  for (const [locale, want] of [
    ['en', ['Centre', 'Channel', 'Gate', 'Defined']],
    ['zh-CN', ['中心', '通道', '门', '已定义']],
  ]) {
    const view = await call('GET', `/api/guides/scopes/human-design?locale=${locale}`);
    const got = ids.map((id) => view.terms[id]?.term);
    const notBuiltIn = ids.filter(
      (id) =>
        !view.terms[id]?.from?.builtin || view.terms[id].from.guide !== 'human-design-glossary',
    );
    console.log(`scope human-design (${locale}): ${got.join(', ')}`);
    check(
      JSON.stringify(got) === JSON.stringify(want) && notBuiltIn.length === 0,
      `scope human-design (${locale}) did not answer the four ids from the built-in guide`,
    );
  }

  // 2. The people: the Brussels vector with its place, the same birth with no place, a date alone. Charts leave under the file profile `none`.
  await setSettings({ redaction_defaults: { clipboard: 'none', file: 'none' } });
  const brussels = {
    calendar: 'solar',
    datetime: '1992-12-09T00:35:00+01:00',
    tz: 'Europe/Brussels',
    time_known: 'exact',
    location: { name: 'Brussels', lat: 50.8467, lon: 4.3525 },
  };
  const { location: _place, ...noPlace } = brussels;
  const person = await call('POST', '/api/entities', {
    type: 'person',
    name: 'Smoke Person',
    pseudonym: 'Orchid Smoke',
    gender: 'female',
    birth: brussels,
  });
  const placeless = await call('POST', '/api/entities', {
    type: 'person',
    name: 'Smoke Placeless',
    pseudonym: 'Orchid Placeless',
    gender: 'female',
    birth: noPlace,
  });
  const dateOnly = await call('POST', '/api/entities', {
    type: 'person',
    name: 'Smoke Dateonly',
    pseudonym: 'Orchid Dateonly',
    gender: 'female',
    birth: { ...brussels, datetime: '1992-12-09T00:00:00+01:00', time_known: 'date_only' },
  });

  // 3. Off until switched on: the typed refusal with its fixed sentence, nothing computed or recorded.
  const off = await exportOf(person.id, { preview: true });
  check(
    off.status === 422 && codes(off).includes('CHART_SYSTEM_OFF'),
    `the system is off: expected 422 CHART_SYSTEM_OFF, got ${off.status} ${textOf(off).slice(0, 200)}`,
  );
  check(
    detailOf(off, 'CHART_SYSTEM_OFF') === 'The Human Design chart is switched off in Settings.',
    'the off sentence is not the fixed one',
  );
  console.log('off: 422 CHART_SYSTEM_OFF, "The Human Design chart is switched off in Settings."');
  await call('PATCH', '/api/settings/charts', { human_design: { enabled: true } });

  // 4. The picture, as an editable SVG: the title, the key, the channel lines, no hue, nothing of the person, deterministic, place-free.
  const full = { options: { density: 'full' } };
  const a = await exportOf(person.id, full);
  check(a.status === 200, `the SVG: ${a.status} ${textOf(a).slice(0, 300)}`);
  const svg = textOf(a);
  const said = faces(svg).join(' ').replace(/\s+/g, ' ');
  check(
    a.res.headers.get('content-type')?.startsWith('image/svg+xml'),
    `the SVG content type is ${a.res.headers.get('content-type')}`,
  );
  check(
    /seshatlas-human-design-centres-\d{4}-\d{2}-\d{2}-[0-9a-f]{6}\.svg/.test(
      a.res.headers.get('content-disposition') ?? '',
    ),
    `the file name is ${a.res.headers.get('content-disposition')}`,
  );
  for (const word of [
    'Human Design centres and channels',
    'Second ring: a defined centre',
    'Solid line: a defined channel',
    'Dashed line: a channel that is not defined',
  ])
    check(said.includes(word), `the file does not say "${word}"`);
  check(!SECRET.test(svg), 'the file carries a name, a birth date or a place');
  check(
    !/<script|href|\sdata-|<metadata|<image/i.test(svg),
    'the file carries markup that moves, links or hides data',
  );
  const bad = colours(svg).filter((c) => !NEUTRAL.includes(c));
  check(bad.length === 0, `colours that are not the neutral tones: ${bad.join(', ')}`);
  const lines = [...svg.matchAll(/<line[^>]*>/g)].map((m) => m[0]);
  const dashed = lines.filter((l) => /stroke-dasharray/.test(l));
  const tone = new Set(lines.map((l) => /stroke="(#[0-9a-f]{6})"/i.exec(l)?.[1]));
  const width = new Set(lines.map((l) => /stroke-width="([^"]+)"/.exec(l)?.[1]));
  check(
    lines.length >= 36 && dashed.length >= 33,
    `${lines.length} lines, ${dashed.length} dashed: expected 36 channels and 33 dashed`,
  );
  check(
    tone.size === 1 && width.size === 1,
    `the channel lines have ${tone.size} tones and ${width.size} widths`,
  );
  console.log(
    `SVG ${svg.length} bytes: title, key, ${lines.length} lines (${dashed.length} dashed, one tone, one width), only the seven neutral tones, no name, date or place`,
  );
  const again = await exportOf(person.id, full);
  check(again.bytes.equals(a.bytes), 'the same request is not the same bytes');
  const nothere = await exportOf(placeless.id, full);
  check(
    nothere.status === 200 && nothere.bytes.equals(a.bytes),
    'the same birth with no place is not the same bytes (the picture reads no place)',
  );
  console.log('the same bytes twice, and the same bytes for the same birth with no place saved');

  // 5. Other languages and details: zh-CN says its title, zh-TW is the converted words, outlined text has no <text>; a PNG is a PNG.
  const zh = await exportOf(person.id, { language: 'zh-CN' });
  check(
    zh.status === 200 && faces(textOf(zh)).join('\n').includes('人类图：中心与通道'),
    'zh-CN: the title is not in the file',
  );
  const tw = await exportOf(person.id, { language: 'zh-TW' });
  const twSaid = faces(textOf(tw)).join('\n');
  check(
    tw.status === 200 &&
      twSaid.includes('人類圖：中心與通道') &&
      twSaid.includes('內環：已定義的中心') &&
      !/已定义/.test(twSaid),
    'zh-TW: the words are not the converted ones',
  );
  for (const language of ['en', 'zh-CN', 'zh-TW'])
    for (const density of ['glyphs', 'labelled', 'full']) {
      const o = await exportOf(person.id, { language, text_mode: undefined, options: { density } });
      check(
        o.status === 200 && !/<text|font-family/.test(textOf(o)),
        `${language} ${density}: outlined text is not outlined (${o.status})`,
      );
    }
  console.log(
    'zh-CN title, zh-TW converted words, outlined text in three languages and three details',
  );
  for (const size of [1200, 2400]) {
    const png = await exportOf(person.id, {
      format: 'png',
      png_size: size,
      text_mode: undefined,
      ...full,
    });
    const ok =
      png.status === 200 &&
      png.res.headers.get('content-type') === 'image/png' &&
      png.bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
      Math.max(png.bytes.readUInt32BE(16), png.bytes.readUInt32BE(20)) === size;
    check(ok, `the PNG at ${size}: ${png.status} ${png.res.headers.get('content-type')}`);
    console.log(`PNG at ${size}: ${(png.bytes.length / 1024).toFixed(0)} KB`);
  }

  // 6. Records: one for each file, none for a preview, and nothing of the picture, the name or the place in them.
  const before = (await exportsOf(person.id)).filter((r) => r.chart_ref?.view === KIND).length;
  await exportOf(person.id, { preview: true });
  check(
    (await exportsOf(person.id)).filter((r) => r.chart_ref?.view === KIND).length === before,
    'a preview left a record',
  );
  const records = (await exportsOf(person.id)).filter((r) => r.chart_ref?.view === KIND);
  // The files saved above: the SVG twice, zh-CN, zh-TW, nine outlined ones and two PNGs.
  check(
    records.length === 15 &&
      records.every((r) => r.chart_ref.style === 'chart-style-default@1.0.0'),
    `the records do not name the kind and the style (${records.length} of 15)`,
  );
  check(
    !/Smoke Person|Orchid|Brussels|1992/.test(JSON.stringify(records)),
    'a record carries a name, a date or a place',
  );
  console.log(`records: ${records.length} files recorded under ${KIND}, none for a preview`);

  // 7. The place withheld still saves: birth data kept, places not; only the header `full` (which writes the place name) is refused.
  await setSettings({
    redaction_defaults: { clipboard: 'none', file: 'pseudonymize' },
    redaction_options: {
      keep_birth_data: true,
      keep_locations: false,
      coarsen_dates: null,
      redact_unlinked_names: true,
    },
  });
  for (const id of [person.id, placeless.id]) {
    for (const header of ['minimal', 'label']) {
      const r = await exportOf(id, { preview: true, header });
      check(
        r.status === 200,
        `place withheld, header ${header}: ${r.status} ${textOf(r).slice(0, 200)}`,
      );
    }
    const f = await exportOf(id, { preview: true, header: 'full' });
    check(
      f.status === 409 && codes(f).includes('HEADER_WITHHELD'),
      `place withheld, header full: expected 409 HEADER_WITHHELD, got ${f.status}`,
    );
  }
  console.log(
    'place withheld: minimal and label save (200), the header full is 409 HEADER_WITHHELD, for a person with and without a place',
  );

  // 8. The chart gate: strip refuses with CHARTS_WITHHELD and names no one.
  await setSettings({ redaction_defaults: { clipboard: 'strip', file: 'strip' } });
  for (const over of [{}, { preview: true }]) {
    const r = await exportOf(person.id, over);
    check(
      r.status === 409 && codes(r).includes('CHARTS_WITHHELD'),
      `strip: expected 409 CHARTS_WITHHELD, got ${r.status}`,
    );
    check(!SECRET.test(textOf(r)), 'a refusal under strip names the person');
  }
  await setSettings({ redaction_defaults: { clipboard: 'none', file: 'none' } });
  console.log('strip: 409 CHARTS_WITHHELD, nothing of the person in the answer');

  // 9. A date without a time is the provider's own refusal, never a picture from a guess.
  const noTime = await exportOf(dateOnly.id, { preview: true });
  check(
    noTime.status === 422 && codes(noTime).includes('CHART_NOT_COMPUTABLE'),
    `date only: expected 422 CHART_NOT_COMPUTABLE, got ${noTime.status}`,
  );
  check(
    detailOf(noTime, 'CHART_NOT_COMPUTABLE') ===
      'This chart needs the time of birth (exact or approximate); it is not computed from a guess.',
    'the date-only sentence is not the fixed one',
  );
  console.log('date only: 422 CHART_NOT_COMPUTABLE, "needs the time of birth"');

  // 10. Another chart-data pack than the standard one: a copy under another id, imported through the real route and chosen.
  const form = new FormData();
  form.set('file', new Blob([copyOfTheStandardPack()], { type: 'application/zip' }), 'pack.zip');
  const imported = await request('POST', '/api/packs/import', { form });
  check(
    imported.status < 300,
    `the copy of the pack was not imported: ${imported.status} ${(await imported.text()).slice(0, 300)}`,
  );
  const recordsBefore = (await exportsOf(person.id)).length;
  await setSettings({ method_packs: { active: { 'human-design': 'human-design-alt' } } });
  const chart = (await call('GET', `/api/entities/${person.id}/charts?as_of=${AS_OF}`)).charts.find(
    (c) => c.provider_id === 'human-design',
  );
  check(
    chart?.payload?.pack?.pack === 'human-design-alt@1.0.0',
    `the chart was not calculated with the copy: ${chart?.payload?.pack?.pack}`,
  );
  for (const over of [{}, { preview: true }, { format: 'png', text_mode: undefined }]) {
    const r = await exportOf(person.id, over);
    check(
      r.status === 422 && codes(r).includes('CHART_NOT_COMPUTABLE'),
      `another pack: expected 422 CHART_NOT_COMPUTABLE, got ${r.status} ${textOf(r).slice(0, 200)}`,
    );
    check(
      JSON.parse(textOf(r)).errors.find((e) => e.code === 'CHART_NOT_COMPUTABLE')?.pointer ===
        '/body/chart',
      'the refusal does not point at /body/chart',
    );
  }
  check((await exportsOf(person.id)).length === recordsBefore, 'a refused picture left a record');
  console.log(
    'another chart-data pack (human-design-alt@1.0.0): 422 CHART_NOT_COMPUTABLE for the file, the preview and the PNG, nothing recorded',
  );
  await setSettings({ method_packs: { active: {} } });
  const back = await exportOf(person.id, { preview: true });
  check(back.status === 200, `the standard pack chosen back: ${back.status}`);
  console.log('the standard pack chosen back: the picture is drawn again (200)');

  // 11. Switched off again: refused once more, and the settings answer as they did at the start.
  await call('PATCH', '/api/settings/charts', { human_design: { enabled: false } });
  const gone = await exportOf(person.id, { preview: true });
  check(
    gone.status === 422 && codes(gone).includes('CHART_SYSTEM_OFF'),
    `switched off: expected 422 CHART_SYSTEM_OFF, got ${gone.status}`,
  );
  console.log('switched off again: 422 CHART_SYSTEM_OFF');
  console.log('OK');
} catch (e) {
  console.error(`FAIL: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
