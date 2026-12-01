// Proves in the REAL image that chart PNGs need no fonts (ADR-0074, M7.6): runs the image as the deploy docs do (read-only root,
// all capabilities dropped), sets the instance up through the API, creates a person with a birth chart, asks for PNGs and checks
// that the glyph pixels are where the words are. The image (node:24-bookworm-slim) has no fonts at all.
//   docker build -f deploy/Dockerfile -t seshatlas:m76 .
//   corepack pnpm exec tsx scripts/docker-chart-png-smoke.mjs --image seshatlas:m76
// Needs docker (OrbStack on this Mac) and the repository's dependencies (it imports the pixel check of the route test).
// The secrets here are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { inkShares, textBoxes, viewSize } from '../apps/server/src/test/png-ink.ts';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18787;
// `--name <container>` is optional (the default is the old name), so that a run can be kept apart from another container on the machine.
const NAME = args.includes('--name')
  ? args[args.indexOf('--name') + 1]
  : `seshatlas-png-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0001';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-smoke-'));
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
  const data = res.headers.get('content-type')?.includes('json')
    ? await res.json()
    : await res.text();
  if (data?.csrf_token) csrf = data.csrf_token;
  if (!res.ok) fail(`${method} ${path} -> ${res.status} ${JSON.stringify(data).slice(0, 300)}`);
  return data;
}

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
    '-e',
    'SESHATLAS_PROVIDERS=lunar,moon,western-astrology',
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
  console.log(
    `image ${IMAGE}: ${(Number(docker('image', 'inspect', '-f', '{{.Size}}', IMAGE).stdout) / 1e6).toFixed(1)} MB; booted read-only, healthy`,
  );

  // 1. The image has no fonts.
  const fonts = docker(
    'exec',
    NAME,
    'sh',
    '-c',
    "(command -v fc-list >/dev/null && fc-list | head -3); ls /usr/share/fonts /usr/local/share/fonts ~/.fonts 2>/dev/null; find / \\( -iname '*.ttf' -o -iname '*.otf' -o -iname '*.ttc' -o -iname '*.woff*' -o -iname '*.pfb' \\) -not -path '*/node_modules/*' 2>/dev/null | head -3; echo done",
  ).stdout.trim();
  console.log(
    `fonts in the image: ${fonts === 'done' ? 'none (no fc-list, no font directory, no font file)' : fonts}`,
  );
  if (fonts !== 'done') fail('the image has fonts: this check proves nothing');
  // Control: the image's own sharp draws LIVE text as nothing or as boxes, because there is no font.
  const live = docker(
    'exec',
    NAME,
    'node',
    '-e',
    `
    const sharp = require('/app/server/node_modules/sharp');
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="100"><rect width="400" height="100" fill="#fff"/><text x="10" y="70" font-size="60" fill="#000">紫微斗数 ABC</text></svg>';
    sharp(Buffer.from(svg)).raw().toBuffer({ resolveWithObject: true }).then(({ data, info }) => {
      let ink = 0; for (let i = 0; i < data.length; i += info.channels) if (data[i] < 128) ink++;
      console.log(ink);
    });`,
  ).stdout.trim();
  console.log(
    `control, live <text> rasterised inside the image: ${live} dark pixels (0 or boxes: there is no font to draw it)`,
  );

  // 2. Set up, create a person with a birth chart, let the file profile carry charts.
  await call('GET', '/api/session');
  await call('POST', '/api/setup', {
    name: 'Smoke',
    passphrase: PASSPHRASE,
    tz: 'Asia/Kuala_Lumpur',
    ui_locale: 'en',
    setup_code: SETUP_CODE,
  });
  const settings = await call('GET', '/api/settings');
  const { ics_feed_url: _a, updated_at: _b, providers: _c, ...doc } = settings;
  await call('PUT', '/api/settings', {
    ...doc,
    redaction_defaults: { clipboard: 'none', file: 'none' },
  });
  // The Vedic squares (MM.5f), the calendar and cycle pictures (MM.D), the pictures of wave 2 (the dasha bars, the nakshatra ring, the
  // numerology pinnacles, the Hebrew year) and of wave 3 (the Ashtakavarga grid, which needs its block on, the KP bars, the counts grid, the
  // facing ring, the Mesoamerican cycles) come out of the same route; each system is off until switched on.
  await call('PATCH', '/api/settings/charts', {
    vedic: { enabled: true, ashtakavarga: true },
    kp: { enabled: true },
    mesoamerican: { enabled: true },
    feng_shui: { enabled: true },
    numerology: { enabled: true },
    hebrew: { enabled: true },
    human_design: { enabled: true },
  });
  const person = await call('POST', '/api/entities', {
    type: 'person',
    name: 'Smoke Person',
    pseudonym: 'Orchid Smoke',
    gender: 'female',
    birth: {
      calendar: 'solar',
      datetime: '2000-08-16T04:00:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'exact',
      location: { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 },
    },
  });

  // MM.D: one property that also has a gender and a birth gives the three calendar and cycle pictures (the compass from the Kua number,
  // the plate from the facing 180 and the period 9, the birth page from the civil date): none of them reads a place.
  const house = await call('POST', '/api/entities', {
    type: 'property',
    name: 'Smoke House',
    pseudonym: 'Orchid House',
    gender: 'female',
    birth: {
      calendar: 'solar',
      datetime: '2000-08-16T04:00:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'exact',
    },
    property: { facing_degrees: 180, period: 9 },
  });
  // Wave 3: the facing ring reads the facing of the house, the cycles the civil date of its birth: neither reads a place.
  const CYCLES = [
    'mesoamerican-birth',
    'fengshui-mansions',
    'fengshui-plate',
    'fengshui-facing',
    'mesoamerican-cycles',
  ];
  // MM.D wave 2: the person's own date of birth gives the four of them (the dasha and the ring read the Moon, the pinnacles the date, the
  // Hebrew year the civil date: none reads the place).
  const WAVE2 = ['vedic-dasha', 'vedic-nakshatra', 'numerology-pinnacles', 'hebrew-year'];
  // MM.D wave 3: the counts grid reads the signs of the bodies; the Ashtakavarga (counted from the Ascendant) and the KP cusps need the
  // birth place, which the person has.
  const WAVE3 = ['western-counts', 'kp-sublords'];
  // MM.D wave 4: the Human Design centres and channels reads the birth date and time of the person, and no place.
  const WAVE4 = ['human-design-centres'];

  // 3. PNGs, and the check: ink where the words are.
  let failed = 0;
  for (const [chart, language, size] of [
    ['bazi-pillars', 'zh-CN', 2400],
    ['bazi-pillars', 'zh-TW', 2400],
    ['ziwei', 'zh-CN', 2400],
    ['ziwei', 'zh-TW', 1200],
    ['western', 'en', 2400],
    ['bazi-sky', 'en', 4096],
    // MM.5f: the Vedic squares, at the full detail (the degrees and, in South, the sign names make enough words to count ink under).
    ['vedic-north', 'zh-CN', 2400],
    ['vedic-south', 'en', 1200],
    // MM.D: the Mesoamerican birth day (zh-CN, the longest words), the compass (en) and the plate (zh-TW), at the full detail.
    ['mesoamerican-birth', 'zh-CN', 2400],
    ['fengshui-mansions', 'en', 1200],
    ['fengshui-plate', 'zh-TW', 1200],
    // MM.D wave 2: the dasha bars (zh-CN), the nakshatra ring (en), the pinnacles (zh-TW) and the Hebrew year (zh-CN), at the full detail.
    ['vedic-dasha', 'zh-CN', 2400],
    ['vedic-nakshatra', 'en', 2400],
    ['numerology-pinnacles', 'zh-TW', 1200],
    ['hebrew-year', 'zh-CN', 1200],
    // MM.D wave 3: the Ashtakavarga grid (en), the KP bars with their twelve cusps (zh-CN, the longest words), the counts grid (zh-TW and en),
    // the facing ring (zh-CN, then zh-TW) and the Mesoamerican cycles (zh-TW, then en, the two tables of most words), at the full detail.
    ['vedic-ashtakavarga', 'en', 2400],
    ['kp-sublords', 'zh-CN', 2400],
    ['western-counts', 'zh-TW', 1200],
    ['western-counts', 'en', 2400],
    ['fengshui-facing', 'zh-CN', 1200],
    ['fengshui-facing', 'zh-TW', 2400],
    ['mesoamerican-cycles', 'zh-TW', 2400],
    ['mesoamerican-cycles', 'en', 1200],
    // MM.D wave 4: the Human Design centres and channels (en, then zh-TW, the converted words), at the full detail.
    ['human-design-centres', 'en', 2400],
    ['human-design-centres', 'zh-TW', 1200],
  ]) {
    const body = {
      chart,
      theme: 'light',
      header: 'label',
      as_of: '2026-06-15',
      language,
      preview: true,
      ...(chart.startsWith('vedic') ||
      CYCLES.includes(chart) ||
      WAVE2.includes(chart) ||
      WAVE3.includes(chart) ||
      WAVE4.includes(chart)
        ? { options: { density: 'full' } }
        : {}),
    };
    const entity = CYCLES.includes(chart) ? house : person;
    const svgRes = await call(
      'POST',
      `/api/entities/${entity.id}/charts/export`,
      { ...body, format: 'svg', text_mode: 'live' },
      true,
    );
    const t0 = performance.now();
    const pngRes = await call(
      'POST',
      `/api/entities/${entity.id}/charts/export`,
      { ...body, format: 'png', png_size: size },
      true,
    );
    if (!svgRes.ok || !pngRes.ok)
      fail(
        `${chart} ${language}: ${svgRes.status} ${pngRes.status} ${(await pngRes.text()).slice(0, 200)}`,
      );
    const liveSvg = await svgRes.text();
    const png = Buffer.from(await pngRes.arrayBuffer());
    const ms = Math.round(performance.now() - t0);
    const meta = await sharp(png).metadata();
    const boxes = textBoxes(liveSvg);
    const shares = await inkShares(png, viewSize(liveSvg), boxes);
    const inked = shares.filter((x) => x >= 0.04).length;
    const ok =
      pngRes.headers.get('content-type') === 'image/png' &&
      Math.max(meta.width, meta.height) === size &&
      !meta.exif &&
      !meta.xmp &&
      boxes.length > 20 &&
      inked / boxes.length > 0.95;
    if (!ok) failed++;
    console.log(
      `${ok ? 'ok  ' : 'FAIL'} ${chart.padEnd(19)} ${language}  ${meta.width}x${meta.height}  ${(png.length / 1024).toFixed(0)} KB  ${ms} ms  words ${boxes.length}, with ink ${inked}`,
    );
  }
  if (failed) fail(`${failed} PNG(s) failed the glyph check`);
  console.log('PASS: PNGs made inside the font-less image carry glyph pixels where the words are.');
} finally {
  docker('rm', '-f', '-v', NAME);
  rmSync(dir, { recursive: true, force: true });
}
