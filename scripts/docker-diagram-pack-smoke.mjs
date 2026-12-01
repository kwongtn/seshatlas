// Proves in the REAL image that diagram packs and a person's own glyph sets work end to end (CP phase 3, ADR-0134, ADR-0135, SPEC 12.18 and
// 14.3): runs the image as the deploy docs do (read-only root, all capabilities dropped, the image's own /data volume), sets the instance up,
// and checks that
//   1. nothing is installed at boot (no example pack is built in) and the example packs are NOT in the image's pack list;
//   2. each of the three example packs (packages/packs/examples/diagram/: our own geometry, CC0) is reviewed through
//      POST /api/chart-diagrams/validate (credits, the responsibility key, needs_ack), refused without the acknowledgement
//      (POST /api/packs/import -> 422 DIAGRAM_ACK_REQUIRED, nothing installed) and installed with `ack=true`; a pack that does not read is a
//      200 review with findings and installing it is refused;
//   3. installing chooses nothing; the kinds are chosen through the settings (`chart_diagrams`), and only then does a picture of a pack kind leave;
//   4. each pack kind is exported as SVG (live text: the footer and the <desc> carry the credit line, no name, date or place) and as PNG (the
//      words of the footer carry ink inside the font-less image), the records carry the kind and the pack's checksum;
//   5. the gates: DIAGRAM_PACK_UNKNOWN for a pack that is not installed, CONSENT_REQUIRED (CHARTS_WITHHELD) under the strip profile;
//   6. the mirror (POST /api/mirror/export) leaves out the files of a pack with a personal-use credit and writes NOT-SHARED.yaml with its
//      credits in their place, copies the shared packs whole, and the pack is still installed and draws;
//   7. the glyph-set routes (admin): validate (credits, size, needs_ack), install refused without ack and with a hostile SVG, install with ack,
//      list, serve one picture with the sandbox headers, replace needs `replace=true`, delete;
//   then stops the container, removes its volume and the scratch data.
//   docker build -f deploy/Dockerfile -t seshatlas:cp3 .
//   corepack pnpm exec tsx scripts/docker-diagram-pack-smoke.mjs --image seshatlas:cp3 [--port 18801]
// Needs docker (OrbStack on this Mac) and the repository's dependencies (it imports the pixel check of the route test and sharp).
// The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { crc32 } from 'node:zlib';
import sharp from 'sharp';
import { inkShares, textBoxes, viewSize } from '../apps/server/src/test/png-ink.ts';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18801;
// `--name <container>` is optional (the default is the old name), so that a run can be kept apart from another container on the machine.
const NAME = args.includes('--name')
  ? args[args.indexOf('--name') + 1]
  : `seshatlas-diagram-pack-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0021';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';
const EXAMPLES = join(import.meta.dirname, '../packages/packs/examples/diagram');

const PACKS = [
  {
    dir: 'feng-shui-compass',
    id: 'diagram-eight-sectors',
    kind: 'pack:diagram-eight-sectors/eight-sectors',
    line: 'diagram diagram-eight-sectors@1.0.0 layout CC0-1.0 Layout by the Seshatlas project, CC0',
  },
  {
    dir: 'maya-numerals',
    id: 'diagram-maya-numerals',
    kind: 'pack:diagram-maya-numerals/long-count-numerals',
    line: 'diagram diagram-maya-numerals@1.0.0 layout CC0-1.0 Layout by the Seshatlas project, CC0; art CC0-1.0 Shell drawn by the Seshatlas project, CC0',
  },
  {
    dir: 'human-design-centres',
    id: 'diagram-nine-centres',
    kind: 'pack:diagram-nine-centres/nine-centres',
    line: 'diagram diagram-nine-centres@1.0.0 layout CC0-1.0 Layout by the Seshatlas project, CC0',
  },
];

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-diagram-pack-smoke-'));
writeFileSync(join(dir, 'session_secret'), 'smoke-session-secret-'.padEnd(64, 'x'), {
  mode: 0o444,
});

// ---- a stored (uncompressed) zip, so the script needs no dependency: local headers, the central directory and the end record ----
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
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // flags: UTF-8 names
    local.writeUInt16LE(0, 8); // stored
    local.writeUInt16LE(0, 10); // time
    local.writeUInt16LE(33, 12); // date: 1980-01-01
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
/** The text files of a folder (a pack of ours), keyed by path, with `edit` applied. */
function folder(root, edit = (_p, t) => t) {
  const files = {};
  const walk = (rel) => {
    for (const e of readdirSync(join(root, rel), { withFileTypes: true })) {
      const path = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path);
      else files[path] = edit(path, readFileSync(join(root, path), 'utf8'));
    }
  };
  walk('');
  return files;
}
const packZip = (p, edit) => zip(folder(join(EXAMPLES, p.dir), edit));
const personal = (path, text) =>
  path === 'diagram.yaml' ? text.replaceAll('use: shared', 'use: personal') : text;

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
/** A call that may be refused: the status, the headers and the bytes. */
async function raw(method, path, json) {
  const res = await request(method, path, { json });
  return { res, bytes: Buffer.from(await res.arrayBuffer()) };
}
/** A multipart call that may be refused: the status and the parsed body. */
async function upload(path, buffer, fields = {}) {
  const form = new FormData();
  form.set('file', new Blob([buffer], { type: 'application/zip' }), 'pack.zip');
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  const res = await request('POST', path, { form });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, text };
}
const codes = (body) => (body?.errors ?? []).map((e) => e.code);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const exportOf = (id, chart, over = {}) =>
  raw('POST', `/api/entities/${id}/charts/export`, {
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
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The words of the footer group of a saved file, its wrapped lines joined with a space. */
const footerOf = (svg) =>
  [...(/<g id="footer">([\s\S]*?)<\/g>/.exec(svg)?.[1] ?? '').matchAll(/<text\b[^>]*>([^<]*)</g)]
    .map((m) => m[1])
    .join(' ');
const setSettings = async (patch) => {
  const {
    ics_feed_url: _a,
    updated_at: _b,
    providers: _c,
    ...doc
  } = await call('GET', '/api/settings');
  return call('PUT', '/api/settings', { ...doc, ...patch });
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
  console.log(`image ${IMAGE}: booted read-only, all capabilities dropped, healthy`);

  await call('GET', '/api/session');
  await call('POST', '/api/setup', {
    name: 'Smoke',
    passphrase: PASSPHRASE,
    tz: 'Asia/Kuala_Lumpur',
    ui_locale: 'en',
    setup_code: SETUP_CODE,
  });

  // 1. Nothing diagram-shaped is built in; the image has the built-in packs.
  if ((await call('GET', '/api/chart-diagrams')).items.length !== 0)
    fail(
      'GET /api/chart-diagrams lists a pack on a fresh image: the examples must not be installed at boot',
    );
  const methods = (await call('GET', '/api/methods')).items;
  if (methods.some((m) => m.adapter === 'chart-diagram'))
    fail('a chart-diagram method pack is listed at boot');
  if (!methods.some((m) => m.id === 'feng-shui-default')) fail('the built-in packs are missing');
  console.log(`boot: no diagram pack installed; ${methods.length} built-in method packs listed`);

  // 2. The review, the acknowledgement and the install of each example.
  for (const p of PACKS) {
    const review = await upload('/api/chart-diagrams/validate', packZip(p));
    const r = review.body;
    if (review.status !== 200 || !r.ok || r.diagram !== true || r.needs_ack !== true)
      fail(`${p.id}: validate -> ${review.status} ${review.text.slice(0, 300)}`);
    if (
      r.summary.id !== p.id ||
      r.summary.credits.length < 1 ||
      !r.summary.credits.every((c) => c.use === 'shared')
    )
      fail(`${p.id}: the review summary is ${JSON.stringify(r.summary).slice(0, 300)}`);
    if (r.responsibility !== 'diagrams.import.responsible')
      fail(`${p.id}: no responsibility key in the review: ${r.responsibility}`);
    if ((await call('GET', '/api/chart-diagrams')).items.some((i) => i.id === p.id))
      fail(`${p.id}: validate installed the pack`);
    const noAck = await upload('/api/packs/import', packZip(p));
    if (noAck.status !== 422 || !codes(noAck.body).includes('DIAGRAM_ACK_REQUIRED'))
      fail(`${p.id}: import without ack -> ${noAck.status} ${noAck.text.slice(0, 300)}`);
    if (/Mansions|Long Count|centres/i.test(noAck.text))
      fail(`${p.id}: the refusal carries pack text`);
    const ok = await upload('/api/packs/import', packZip(p), { ack: 'true' });
    if (ok.status >= 300 || ok.body.installed?.[0]?.ref !== `${p.id}@1.0.0`)
      fail(`${p.id}: import with ack -> ${ok.status} ${ok.text.slice(0, 300)}`);
    console.log(
      `${p.id}: reviewed (${r.summary.credits.length} credit${r.summary.credits.length === 1 ? '' : 's'}, needs_ack), 422 DIAGRAM_ACK_REQUIRED without ack, installed with ack`,
    );
  }
  const broken = await upload(
    '/api/chart-diagrams/validate',
    packZip(PACKS[0], (path, text) =>
      path === 'diagram.yaml' ? text.replace('provider: feng-shui', 'provider: moon') : text,
    ),
  );
  if (broken.status !== 200 || broken.body.ok !== false || broken.body.problems?.length < 1)
    fail(`a pack that does not read: validate -> ${broken.status} ${broken.text.slice(0, 300)}`);
  console.log(
    `a pack that does not read: 200 review with ${broken.body.problems.length} finding(s), no summary`,
  );
  const listed = (await call('GET', '/api/chart-diagrams')).items;
  if (!same(listed.map((i) => i.id).sort(), PACKS.map((p) => p.id).sort()))
    fail(`the list holds ${listed.map((i) => i.id)}`);
  if ((await call('GET', '/api/settings')).chart_diagrams?.kinds?.length)
    fail('installing chose a kind for the person');
  console.log(
    'installing chose nothing: the list holds three packs and chart_diagrams.kinds is empty',
  );
  const audit = docker(
    'exec',
    NAME,
    'node',
    '-e',
    `const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync('/data/db.sqlite', { readOnly: true }); console.log(JSON.stringify(db.prepare("SELECT target_id, details FROM audit_events WHERE action = 'pack.import'").all()))`,
  );
  const events = audit.status === 0 ? JSON.parse(audit.stdout.trim()) : [];
  if (events.length !== 3 || !events.every((e) => JSON.parse(e.details).acknowledged === true))
    fail(`the audit events of the import: ${audit.stdout || audit.stderr}`);
  console.log('audit: three pack.import events, each with acknowledged: true');

  // 3. A person with a chart in each of the three systems.
  await call('PATCH', '/api/settings/charts', {
    feng_shui: { enabled: true },
    mesoamerican: { enabled: true },
    human_design: { enabled: true },
  });
  const person = await call('POST', '/api/entities', {
    type: 'person',
    name: 'Smoke Person',
    pseudonym: 'Orchid Smoke',
    gender: 'female',
    birth: {
      calendar: 'solar',
      datetime: '2012-12-21T10:00:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'exact',
      location: { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 },
    },
  });
  await setSettings({ redaction_defaults: { clipboard: 'none', file: 'none' } });
  // 4. The kinds are the person's choice, for the pages and the picker; the route draws an installed pack kind whether or not it was chosen.
  const unchosen = await exportOf(person.id, PACKS[0].kind, { preview: true });
  if (unchosen.res.status !== 200)
    fail(
      `an installed kind that nobody chose: ${unchosen.res.status} ${unchosen.bytes.toString().slice(0, 200)}`,
    );
  console.log(
    'before any choice: the route draws an installed pack kind (200); the choice is for the pages and the picker',
  );
  await setSettings({ chart_diagrams: { kinds: PACKS.map((p) => p.kind) } });
  if (
    !same(
      (await call('GET', '/api/settings')).chart_diagrams.kinds,
      PACKS.map((p) => p.kind),
    )
  )
    fail('chart_diagrams.kinds was not saved');
  console.log(`chosen through the settings: ${PACKS.length} pack kinds`);

  let failed = 0;
  for (const p of PACKS) {
    const svgRes = await exportOf(person.id, p.kind);
    if (svgRes.res.status !== 200)
      fail(`${p.kind}: SVG -> ${svgRes.res.status} ${svgRes.bytes.toString().slice(0, 300)}`);
    const svg = svgRes.bytes.toString('utf8');
    if (!footerOf(svg).includes(p.line))
      fail(`${p.kind}: the footer does not carry the credit line: ${footerOf(svg)}`);
    if (!new RegExp(`<desc[^>]*>[^<]*${escapeRe(p.line)}`).test(svg))
      fail(`${p.kind}: the <desc> does not carry the credit line`);
    for (const [what, re] of [
      ['a script', /<script/i],
      ['a link', /href/i],
      ['the name', /Smoke Person|Orchid Smoke/],
      ['the birth date', /2012-12-21/],
      ['the birth place', /Kuala|Lumpur|3\.139|101\.68/],
    ])
      if (re.test(svg)) fail(`${p.kind}: the file carries ${what}`);
    const outlined = await exportOf(person.id, p.kind, { text_mode: undefined, preview: true });
    if (outlined.res.status !== 200 || /<text|font-family/.test(outlined.bytes.toString()))
      fail(`${p.kind}: the outlined file has <text> or a font (${outlined.res.status})`);
    if (!new RegExp(`<desc[^>]*>[^<]*${escapeRe(p.line)}`).test(outlined.bytes.toString()))
      fail(`${p.kind}: the outlined file lacks the credit line in its <desc>`);
    const pngRes = await exportOf(person.id, p.kind, {
      format: 'png',
      png_size: 2400,
      text_mode: undefined,
    });
    if (pngRes.res.status !== 200)
      fail(`${p.kind}: PNG -> ${pngRes.res.status} ${pngRes.bytes.toString().slice(0, 300)}`);
    const meta = await sharp(pngRes.bytes).metadata();
    const boxes = textBoxes(svg);
    const shares = await inkShares(pngRes.bytes, viewSize(svg), boxes);
    const inked = shares.filter((x) => x >= 0.04).length;
    const footerBoxes = boxes.filter((b) => b.y > viewSize(svg).height - 60);
    const footerInked = footerBoxes.filter((b) => shares[boxes.indexOf(b)] >= 0.04).length;
    const ok =
      pngRes.res.headers.get('content-type') === 'image/png' &&
      Math.max(meta.width, meta.height) === 2400 &&
      !meta.exif &&
      !meta.xmp &&
      boxes.length > 4 &&
      inked / boxes.length > 0.9 &&
      footerBoxes.length > 0 &&
      footerInked === footerBoxes.length;
    if (!ok) failed++;
    console.log(
      `${ok ? 'ok  ' : 'FAIL'} ${p.kind}: SVG footer and <desc> carry the credit line; PNG ${meta.width}x${meta.height}, ${(pngRes.bytes.length / 1024).toFixed(0)} KB, words ${boxes.length}, with ink ${inked}, footer words ${footerBoxes.length}, with ink ${footerInked}`,
    );
  }
  if (failed) fail(`${failed} PNG(s) failed the glyph check`);
  const records = (await call('GET', `/api/entities/${person.id}`)).left_system.exports;
  const hashes = Object.fromEntries(
    await Promise.all(
      PACKS.map(async (p) => [
        p.kind,
        (await call('GET', `/api/chart-diagrams/${p.id}@1.0.0`)).hash,
      ]),
    ),
  );
  for (const p of PACKS) {
    const own = records.filter((r) => r.chart_ref?.view === p.kind);
    if (
      own.length < 2 ||
      !own.every((r) => r.chart_ref.pack?.id === p.id && r.chart_ref.pack.hash === hashes[p.kind])
    )
      fail(`${p.kind}: the records are ${JSON.stringify(own.map((r) => r.chart_ref))}`);
  }
  console.log(
    `records: ${records.length} files recorded, each with the pack kind, id, version and checksum`,
  );

  // 5. The gates.
  const unknown = await exportOf(person.id, 'pack:nobody/nothing');
  if (unknown.res.status !== 422 || !unknown.bytes.toString().includes('DIAGRAM_PACK_UNKNOWN'))
    fail(`an unknown pack: ${unknown.res.status} ${unknown.bytes.toString().slice(0, 200)}`);
  await setSettings({ redaction_defaults: { clipboard: 'strip', file: 'strip' } });
  const held = await exportOf(person.id, PACKS[1].kind);
  if (held.res.status !== 409 || !held.bytes.toString().includes('CHARTS_WITHHELD'))
    fail(`under strip: expected 409 CHARTS_WITHHELD, got ${held.res.status}`);
  await setSettings({ redaction_defaults: { clipboard: 'none', file: 'none' } });
  const recordsAfter = (await call('GET', `/api/entities/${person.id}`)).left_system.exports.length;
  if (recordsAfter !== records.length) fail('a refused request wrote a record');
  console.log(
    'gates: DIAGRAM_PACK_UNKNOWN for a pack that is not there, 409 CHARTS_WITHHELD under strip, nothing recorded',
  );

  // 6. A pack with a personal-use credit: installed beside the others (the id is taken, so it is a new copy under another id).
  const mine = {
    ...PACKS[0],
    id: 'diagram-eight-sectors-personal',
  };
  const personalFiles = folder(join(EXAMPLES, PACKS[0].dir), (path, text) =>
    path === 'method.yaml'
      ? text.replace('id: diagram-eight-sectors', `id: ${mine.id}`)
      : personal(path, text),
  );
  const own = await upload('/api/packs/import', zip(personalFiles), { ack: 'true' });
  if (own.status >= 300) fail(`the personal-use pack: ${own.status} ${own.text.slice(0, 300)}`);
  const listing = (await call('GET', '/api/chart-diagrams')).items.find((i) => i.id === mine.id);
  if (listing?.shareable !== false)
    fail(`the personal-use pack is shareable: ${JSON.stringify(listing)}`);
  const mirror = await call('POST', '/api/mirror/export', {});
  const copy = join(dir, 'mirror');
  const cp = docker('cp', `${NAME}:/data/mirror`, copy);
  if (cp.status !== 0) fail(`docker cp of the mirror failed: ${cp.stderr}`);
  const all = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true }))
      e.isDirectory() ? walk(join(d, e.name)) : all.push(relative(copy, join(d, e.name)));
  };
  walk(copy);
  const inPack = (id) => all.filter((f) => f.startsWith('packs/') && f.includes(`${id}@1.0.0/`));
  const stubFiles = inPack(mine.id).map((f) => f.split('/').at(-1));
  if (!same(stubFiles, ['NOT-SHARED.yaml']))
    fail(`the personal-use pack's folder in the mirror holds ${stubFiles}`);
  for (const p of PACKS) {
    const names = inPack(p.id).map((f) => f.split('/').at(-1));
    if (!['method.yaml', 'diagram.yaml'].every((n) => names.includes(n)))
      fail(`${p.id} (shared) is not copied whole: ${names}`);
  }
  const stub = readFileSync(join(copy, inPack(mine.id)[0]), 'utf8');
  if (
    !stub.includes(`ref: ${mine.id}@1.0.0`) ||
    !stub.includes('reason: personal_use') ||
    !stub.includes('use: personal') ||
    !stub.includes('Layout by the Seshatlas project, CC0')
  )
    fail(`the stub is:\n${stub}`);
  const everything = all
    .filter(
      (f) => f.startsWith('packs/') && /\.(ya?ml|json|md)$/.test(f) && !f.includes(`${mine.id}@`),
    )
    .map((f) => readFileSync(join(copy, f), 'utf8'))
    .join('\n');
  if (stub.includes('Mansions by direction') || /diagram-eight-sectors-personal/.test(everything))
    fail('something of the personal-use pack is in the mirror besides its stub');
  const index = readFileSync(join(copy, 'index.yaml'), 'utf8');
  if ((index.match(/shared: false/g) ?? []).length !== 1)
    fail('index.yaml does not mark exactly one pack shared: false');
  const stillThere = docker('exec', NAME, 'ls', `/data/packs/method/${mine.id}@1.0.0`);
  if (!stillThere.stdout.includes('diagram.yaml'))
    fail('the personal-use pack is gone from the data directory');
  const drawn = await exportOf(person.id, mine.kind.replace('diagram-eight-sectors', mine.id));
  if (drawn.res.status !== 200)
    fail(
      `the personal-use pack no longer draws: ${drawn.res.status} ${drawn.bytes.toString().slice(0, 200)}`,
    );
  console.log(
    `mirror (${mirror.counts?.packs ?? '?'} packs): ${mine.id} is a NOT-SHARED.yaml stub (reason personal_use, credits, no other text) and index.yaml says shared: false; the shared packs are copied whole; the pack is still installed and draws (the files stay for the backup)`,
  );

  // 7. The glyph-set routes.
  const KEYS = [
    'imix',
    'ik',
    'akbal',
    'kan',
    'chikchan',
    'kimi',
    'manik',
    'lamat',
    'muluk',
    'ok',
    'chuwen',
    'eb',
    'ben',
    'ix',
    'men',
    'kib',
    'kaban',
    'etznab',
    'kawak',
    'ajaw',
  ].map((n) => `tzolkin-${n}`);
  const svgOf = (key, hostile) =>
    key === 'tzolkin-ik' && hostile
      ? '<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'
      : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M1 1L9 9M9 1L1 9" stroke="#000" stroke-width="1" fill="none"/></svg>';
  const setZip = (id, hostile = false) => {
    const files = {
      'set.yaml': [
        `id: ${id}`,
        'name: "Smoke Day Signs"',
        'adapter: mesoamerican',
        'kind: tzolkin-day-signs',
        'licence: "CC0-1.0"',
        'attribution: "Drawn for this smoke test, CC0"',
        'monochrome: true',
        'glyphs:',
        ...KEYS.map((k) => `  ${k}: ${k.replace('tzolkin-', '')}.svg`),
      ].join('\n'),
    };
    for (const k of KEYS) files[`${k.replace('tzolkin-', '')}.svg`] = svgOf(k, hostile);
    return zip(files);
  };
  const rev = await upload('/api/glyph-sets/validate', setZip('smoke-mine'));
  if (
    rev.status !== 200 ||
    rev.body.ok !== true ||
    rev.body.needs_ack !== true ||
    rev.body.files !== 21 ||
    rev.body.licence !== 'CC0-1.0'
  )
    fail(`glyph validate -> ${rev.status} ${rev.text.slice(0, 300)}`);
  const bad = await upload('/api/glyph-sets/validate', setZip('smoke-bad', true));
  if (bad.status !== 200 || bad.body.ok !== false || bad.body.findings.length < 1)
    fail(`a hostile set: ${bad.status} ${bad.text.slice(0, 300)}`);
  if ((await upload('/api/glyph-sets', setZip('smoke-bad', true), { ack: 'true' })).status !== 422)
    fail('a hostile set was installed');
  const noAckSet = await upload('/api/glyph-sets', setZip('smoke-mine'));
  if (noAckSet.status !== 422) fail(`install without ack -> ${noAckSet.status}`);
  if ((await call('GET', '/api/glyph-sets')).items.length !== 0)
    fail('a set is listed before it is installed');
  const inst = await upload('/api/glyph-sets', setZip('smoke-mine'), { ack: 'true' });
  if (inst.status !== 201 || inst.body.id !== 'smoke-mine' || inst.body.replaced !== false)
    fail(`install -> ${inst.status} ${inst.text.slice(0, 300)}`);
  const sets = (await call('GET', '/api/glyph-sets')).items;
  if (
    !same(
      sets.map((s) => [s.id, s.name, s.licence]),
      [['smoke-mine', 'Smoke Day Signs', 'CC0-1.0']],
    )
  )
    fail(`the list holds ${JSON.stringify(sets)}`);
  const pic = await raw('GET', '/api/glyph-sets/smoke-mine/tzolkin-ajaw');
  if (
    pic.res.status !== 200 ||
    pic.res.headers.get('content-type') !== 'image/svg+xml' ||
    !String(pic.res.headers.get('content-security-policy')).includes('sandbox') ||
    pic.res.headers.get('x-content-type-options') !== 'nosniff'
  )
    fail(
      `serving a picture: ${pic.res.status} ${pic.res.headers.get('content-type')} ${pic.res.headers.get('content-security-policy')}`,
    );
  const again = await upload('/api/glyph-sets', setZip('smoke-mine'), { ack: 'true' });
  if (again.status !== 422 || !codes(again.body).includes('GLYPH_SET_EXISTS'))
    fail(`the same id again -> ${again.status} ${again.text.slice(0, 200)}`);
  const repl = await upload('/api/glyph-sets', setZip('smoke-mine'), {
    ack: 'true',
    replace: 'true',
  });
  if (repl.status >= 300 || repl.body.replaced !== true)
    fail(`replace -> ${repl.status} ${repl.text.slice(0, 200)}`);
  const del = await raw('DELETE', '/api/glyph-sets/smoke-mine');
  if (
    del.res.status !== 200 ||
    (await raw('GET', '/api/glyph-sets/smoke-mine/tzolkin-ajaw')).res.status !== 404 ||
    (await call('GET', '/api/glyph-sets')).items.length !== 0
  )
    fail(`delete -> ${del.res.status}`);
  const glyphAudit = docker(
    'exec',
    NAME,
    'node',
    '-e',
    `const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync('/data/db.sqlite', { readOnly: true }); console.log(JSON.stringify(db.prepare("SELECT action FROM audit_events WHERE action LIKE 'glyph_set.%' ORDER BY created_at").all().map((r) => r.action)))`,
  );
  if (
    !same(JSON.parse(glyphAudit.stdout.trim()), [
      'glyph_set.install',
      'glyph_set.replace',
      'glyph_set.delete',
    ])
  )
    fail(`the glyph audit: ${glyphAudit.stdout || glyphAudit.stderr}`);
  console.log(
    'glyph sets: validate (21 files, needs_ack), a hostile SVG refused with findings, install needs ack, listed, served with the sandbox headers, replace needs replace=true, delete; audit install, replace, delete',
  );
  console.log('OK');
} catch (e) {
  console.error(`FAIL: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
} finally {
  docker('rm', '-f', '-v', NAME);
  rmSync(dir, { recursive: true, force: true });
}
