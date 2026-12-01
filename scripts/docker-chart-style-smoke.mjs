// Proves in the REAL image that the built-in chart styles ship (ADR-0075, M7.7): runs the image as the deploy docs do (read-only root, all
// capabilities dropped), lists the styles through the API, chooses the print style for the Western wheel, draws the sample preview and
// an exported SVG in it, and reads the grey palette, the footer tag and the export record's style from the bytes.
//   docker build -f deploy/Dockerfile -t seshatlas:m77 .
//   node scripts/docker-chart-style-smoke.mjs --image seshatlas:m77
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18788;
// `--name <container>` is optional (the default is the old name), so that a run can be kept apart from another container on the machine.
const NAME = args.includes('--name')
  ? args[args.indexOf('--name') + 1]
  : `seshatlas-style-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0002';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-style-smoke-'));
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
  console.log(`image ${IMAGE}: booted read-only, healthy`);

  await call('GET', '/api/session');
  await call('POST', '/api/setup', {
    name: 'Smoke',
    passphrase: PASSPHRASE,
    tz: 'Asia/Kuala_Lumpur',
    ui_locale: 'en',
    setup_code: SETUP_CODE,
  });

  // 1. The built-in styles are installed in the running container.
  const { items } = await call('GET', '/api/methods');
  const styles = items
    .filter((m) => m.adapter === 'chart-style')
    .map((m) => `${m.id}@${m.version}`)
    .sort();
  console.log(`chart styles in the container: ${styles.join(', ')}`);
  const want = [
    'chart-style-default@1.0.0',
    'chart-style-high-contrast@1.0.0',
    'chart-style-print@1.0.0',
  ];
  if (JSON.stringify(styles) !== JSON.stringify(want)) fail(`expected ${want.join(', ')}`);

  // 2. Choose print for the Western wheel; the preview is drawn in it.
  const {
    ics_feed_url: _a,
    updated_at: _b,
    providers: _c,
    ...doc
  } = await call('GET', '/api/settings');
  await call('PUT', '/api/settings', {
    ...doc,
    redaction_defaults: { clipboard: 'none', file: 'none' },
    chart_styles: {
      western: 'chart-style-print',
      vedic: 'chart-style-print',
      cycles: 'chart-style-print',
    },
  });
  const preview = await call(
    'GET',
    '/api/chart-styles/preview?family=western&style=chart-style-print&theme=light',
    undefined,
    true,
  );
  const sample = await preview.text();
  if (!preview.ok || !sample.startsWith('<svg')) fail(`preview: ${preview.status}`);
  console.log(`preview: ${sample.length} bytes of SVG`);
  // The Vedic family (MM.5f): the built-in styles draw its sample (the North chart of a made-up payload) in light and dark.
  for (const [style, theme] of [
    ['chart-style-print', 'light'],
    ['chart-style-default', 'dark'],
  ]) {
    const vp = await call(
      'GET',
      `/api/chart-styles/preview?family=vedic&style=${style}&theme=${theme}`,
      undefined,
      true,
    );
    const vsample = await vp.text();
    if (
      !vp.ok ||
      !vsample.startsWith('<svg') ||
      !vsample.includes('Vedic chart, North Indian layout')
    )
      fail(`vedic preview ${style} ${theme}: ${vp.status} ${vsample.slice(0, 120)}`);
    console.log(`vedic preview ${style} ${theme}: ${vsample.length} bytes of SVG`);
  }

  // The cycles family (MM.D): the built-in styles draw its sample (the Mesoamerican birth picture of a made-up payload, which carries
  // the Dreamspell label and no person) in light and dark; the two themes differ and the same request twice is the same bytes.
  const cyclesPreview = async (style, theme) => {
    const cp = await call(
      'GET',
      `/api/chart-styles/preview?family=cycles&style=${style}&theme=${theme}`,
      undefined,
      true,
    );
    const csample = await cp.text();
    if (
      !cp.ok ||
      !csample.startsWith('<svg') ||
      !csample.includes('Dreamspell count (modern, 1990), not the traditional count')
    )
      fail(`cycles preview ${style} ${theme}: ${cp.status} ${csample.slice(0, 120)}`);
    return csample;
  };
  const cLight = await cyclesPreview('chart-style-default', 'light');
  const cDark = await cyclesPreview('chart-style-default', 'dark');
  const cPrint = await cyclesPreview('chart-style-print', 'light');
  if (
    cLight === cDark ||
    cLight === cPrint ||
    cLight !== (await cyclesPreview('chart-style-default', 'light'))
  )
    fail('the cycles previews are not two different pictures that repeat');
  console.log(
    `cycles preview: light ${cLight.length}, dark ${cDark.length}, print ${cPrint.length} bytes of SVG; light and dark differ, the same request is the same bytes`,
  );

  // 3. An export is drawn in it: grey palette, the footer tag, the headers, the record.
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
  const res = await call(
    'POST',
    `/api/entities/${person.id}/charts/export`,
    {
      chart: 'western',
      format: 'svg',
      theme: 'light',
      header: 'minimal',
      as_of: '2026-06-15',
      language: 'en',
      options: {},
      text_mode: 'live',
    },
    true,
  );
  const svg = await res.text();
  const greys = [...svg.matchAll(/#([0-9a-f]{6})/g)].map((m) => m[1]);
  const allGrey =
    greys.length > 20 &&
    greys.every((h) => h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6));
  const detail = await call('GET', `/api/entities/${person.id}`);
  const recorded = detail.left_system.exports[0]?.chart_ref?.style;
  console.log(
    `export: x-chart-style ${res.headers.get('x-chart-style')}, ${greys.length} colours, all grey: ${allGrey}, footer: ${svg.includes('style chart-style-print@1.0.0')}, record: ${recorded}`,
  );
  if (
    !res.ok ||
    res.headers.get('x-chart-style') !== 'chart-style-print@1.0.0' ||
    !allGrey ||
    !svg.includes('style chart-style-print@1.0.0') ||
    recorded !== 'chart-style-print@1.0.0'
  )
    fail('the exported picture is not drawn in the print style');

  // 4. The Vedic pictures take the style of their own family: a file of the North square (MM.5f), of the dasha bars and of the nakshatra
  // ring (MM.D wave 2), of the Ashtakavarga grid (its block on), of the KP bars (the family `vedic` too) and of the Western counts grid (wave
  // 3, the family `western`, chosen print above) in the print style, and its record.
  await call('PATCH', '/api/settings/charts', {
    vedic: { enabled: true, ashtakavarga: true },
    kp: { enabled: true },
  });
  for (const chart of [
    'vedic-north',
    'vedic-dasha',
    'vedic-nakshatra',
    'vedic-ashtakavarga',
    'kp-sublords',
    'western-counts',
  ]) {
    const vres = await call(
      'POST',
      `/api/entities/${person.id}/charts/export`,
      {
        chart,
        format: 'svg',
        theme: 'light',
        header: 'minimal',
        as_of: '2026-06-15',
        language: 'en',
        options: {},
        text_mode: 'live',
      },
      true,
    );
    const vsvg = await vres.text();
    const vgreys = [...vsvg.matchAll(/#([0-9a-f]{6})/g)].map((m) => m[1]);
    const vGrey =
      vgreys.length > 5 &&
      vgreys.every((h) => h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6));
    const vdetail = await call('GET', `/api/entities/${person.id}`);
    const vrecord = vdetail.left_system.exports.find((r) => r.chart_ref?.view === chart);
    console.log(
      `${chart} export: x-chart-style ${vres.headers.get('x-chart-style')}, ${vgreys.length} colours, all grey: ${vGrey}, footer: ${vsvg.includes('style chart-style-print@1.0.0')}, record: ${vrecord?.chart_ref?.style}`,
    );
    if (
      !vres.ok ||
      vres.headers.get('x-chart-style') !== 'chart-style-print@1.0.0' ||
      !vGrey ||
      !vsvg.includes('style chart-style-print@1.0.0') ||
      vrecord?.chart_ref?.style !== 'chart-style-print@1.0.0'
    )
      fail(`the exported ${chart} picture is not drawn in the print style`);
  }

  // 5. The calendar and cycle pictures (MM.D) take the style of their own family: a file of each kind in the print style, and its record.
  await call('PATCH', '/api/settings/charts', {
    mesoamerican: { enabled: true },
    feng_shui: { enabled: true },
  });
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
  // Wave 3 adds the facing ring and the Mesoamerican cycles.
  for (const chart of [
    'mesoamerican-birth',
    'fengshui-mansions',
    'fengshui-plate',
    'fengshui-facing',
    'mesoamerican-cycles',
  ]) {
    const cres = await call(
      'POST',
      `/api/entities/${house.id}/charts/export`,
      {
        chart,
        format: 'svg',
        theme: 'light',
        header: 'minimal',
        as_of: '2026-06-15',
        language: 'en',
        options: {},
        text_mode: 'live',
      },
      true,
    );
    const csvg = await cres.text();
    const cgreys = [...csvg.matchAll(/#([0-9a-f]{6})/g)].map((m) => m[1]);
    const cGrey =
      cgreys.length > 5 &&
      cgreys.every((h) => h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6));
    const cdetail = await call('GET', `/api/entities/${house.id}`);
    const crecord = cdetail.left_system.exports.find((r) => r.chart_ref?.view === chart);
    console.log(
      `${chart} export: x-chart-style ${cres.headers.get('x-chart-style')}, ${cgreys.length} colours, all grey: ${cGrey}, footer: ${csvg.includes('style chart-style-print@1.0.0')}, record: ${crecord?.chart_ref?.style}`,
    );
    if (
      !cres.ok ||
      cres.headers.get('x-chart-style') !== 'chart-style-print@1.0.0' ||
      !cGrey ||
      !csvg.includes('style chart-style-print@1.0.0') ||
      crecord?.chart_ref?.style !== 'chart-style-print@1.0.0'
    )
      fail(`the exported ${chart} picture is not drawn in the print style`);
  }
  // 6. The numerology pinnacles and the Hebrew year (MM.D wave 2) take the style of the `cycles` family too: a file of each in the print
  // style, and its record (the person's own birth date is all either reads).
  // Wave 4 adds the Human Design centres and channels (the person's own birth date and time; no place): the same family, the same check.
  await call('PATCH', '/api/settings/charts', {
    numerology: { enabled: true },
    hebrew: { enabled: true },
    human_design: { enabled: true },
  });
  for (const chart of ['numerology-pinnacles', 'hebrew-year', 'human-design-centres']) {
    const cres = await call(
      'POST',
      `/api/entities/${person.id}/charts/export`,
      {
        chart,
        format: 'svg',
        theme: 'light',
        header: 'minimal',
        as_of: '2026-06-15',
        language: 'en',
        options: {},
        text_mode: 'live',
      },
      true,
    );
    const csvg = await cres.text();
    const cgreys = [...csvg.matchAll(/#([0-9a-f]{6})/g)].map((m) => m[1]);
    const cGrey =
      cgreys.length > 5 &&
      cgreys.every((h) => h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6));
    const cdetail = await call('GET', `/api/entities/${person.id}`);
    const crecord = cdetail.left_system.exports.find((r) => r.chart_ref?.view === chart);
    console.log(
      `${chart} export: x-chart-style ${cres.headers.get('x-chart-style')}, ${cgreys.length} colours, all grey: ${cGrey}, footer: ${csvg.includes('style chart-style-print@1.0.0')}, record: ${crecord?.chart_ref?.style}`,
    );
    if (
      !cres.ok ||
      cres.headers.get('x-chart-style') !== 'chart-style-print@1.0.0' ||
      !cGrey ||
      !csvg.includes('style chart-style-print@1.0.0') ||
      crecord?.chart_ref?.style !== 'chart-style-print@1.0.0'
    )
      fail(`the exported ${chart} picture is not drawn in the print style`);
  }
  console.log('OK');
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
