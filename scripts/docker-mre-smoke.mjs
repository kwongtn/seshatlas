// Proves in the REAL image that the Reverse engineer's job worker ships and runs (ADR-0107, MRE R2a): the server build has a third entry,
// `rectify-worker.js`, that `runner.ts` starts as a `worker_threads` worker. The image is run as the deploy docs do (read-only root, all
// capabilities dropped); once it is healthy, `docker exec` starts two workers from the built file with plain `node` (no tsx, no vitest):
//   1. a hard-stage derive (a weekday over two weeks: two windows), and
//   2. a soft-stage derive whose technique REQUIRES ephemeris.swiss, which only runs if the worker loads the native Swiss Ephemeris
//      inside a worker thread with the data files the image carries (`ephemeris-data/`).
// A file the build does not emit, an import the bundle misses, or a native module that will not load in a thread fails here.
//   docker build -f deploy/Dockerfile --build-arg WITH_WEB=0 -t seshatlas:mre .
//   node scripts/docker-mre-smoke.mjs --image seshatlas:mre
// Needs docker (OrbStack on this Mac). The secrets are throwaway values for a container that lives for a minute on 127.0.0.1.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const IMAGE = args[args.indexOf('--image') + 1] ?? 'seshatlas:latest';
const PORT = Number(args[args.indexOf('--port') + 1]) || 18790;
const NAME = `seshatlas-mre-smoke-${PORT}`;
const BASE = `http://127.0.0.1:${PORT}`;
const SETUP_CODE = 'smoke-setup-code-0004';

const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  console.error(`FAIL: ${m}`);
  docker('rm', '-f', NAME);
  process.exit(1);
};
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-mre-smoke-'));
writeFileSync(join(dir, 'session_secret'), 'smoke-session-secret-'.padEnd(64, 'x'), {
  mode: 0o444,
});

// The inputs, written out by hand so nothing of the repository's TypeScript is needed here. One question (a weekday), a range of two weeks,
// no place (clocks read UTC+8), the server runner's capabilities.
const base = {
  engine_version: '1.0.0',
  settings: {
    range: { from: '2024-03-01', to: '2024-03-14', entered_as: 'solar' },
    places: [],
    gender: 'female',
    civil: [{ id: 'tz', kind: 'tz_rule' }],
    schools: [
      { id: 'common', late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
    ],
    ignored_answers: [],
    tz_source: null,
    runner_order: ['browser-worker', 'server'],
    soft: { enabled: false, techniques: [] },
    max_charts: 240,
  },
  answers: {
    weekday: {
      state: 'answered',
      value: { kind: 'weekday', weekday: 2 },
      confidence: 'certain',
      answered_at: '2026-11-12T00:00:00Z',
      history: [],
    },
  },
  pack: {
    ref: 'smoke@1.0.0',
    hash: '0123456789abcdef',
    name: { en: 'Smoke' },
    questions: [
      {
        id: 'weekday',
        category: 'date',
        strength: 'hard',
        predicate: { kind: 'weekday' },
        reliability: 0.8,
        effort: 2,
        text: { en: 'weekday' },
        why: { en: 'weekday' },
      },
    ],
    techniques: [],
    schools: [
      {
        id: 'common',
        name: { en: 'Common' },
        conventions: { late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
      },
    ],
    default_school: 'common',
    margins: {},
    warnings: [],
  },
  tz: { source: { kind: 'server' }, places: {} },
  capabilities: [
    'chart.ziwei',
    'civil.tz',
    'ephemeris.astronomy',
    'ephemeris.swiss',
    'kernel.angles',
    'kernel.pillars',
    'kernel.sun',
  ],
  limits: { max_charts: 240, max_listed_windows: 500, next_questions: 5 },
};
const technique = {
  id: 'swiss_probe',
  kind: 'western.transit_to_angle',
  tradition: 'western',
  name: { en: 'Swiss probe' },
  enabled_default: false,
  requires: ['kernel.angles', 'ephemeris.swiss'],
  orb_by_precision: { day: 1, month: 2, year: 3 },
  rules: [],
  source: 'smoke test',
};
const hard = { stage: 'hard', ...base };
const soft = {
  stage: 'soft',
  ...base,
  settings: { ...base.settings, soft: { enabled: true, techniques: [technique.id] } },
  answers: {},
  pack: { ...base.pack, techniques: [technique] },
  windows: [],
  technique_ids: [technique.id],
};

// Runs inside the container: plain node, the built worker, the data the image carries.
const inContainer = `
import { Worker } from 'node:worker_threads';
const inputs = ${JSON.stringify({ hard, soft })};
const job = (input) => new Promise((resolve) => {
  const w = new Worker('/app/server/rectify-worker.js', {
    workerData: { tag: 'rectify-job', ephemerisDirs: ['/app/server/ephemeris-data'] },
    execArgv: [], // a worker would inherit this script's --input-type
    resourceLimits: { maxOldGenerationSizeMb: 512 },
  });
  const done = (r) => { w.terminate().then(() => resolve(r)); };
  w.on('message', (m) => {
    if (m.type === 'ready') w.postMessage({ type: 'start', job: 'smoke', input });
    else if (m.type === 'result') done({ ok: true, windows: m.result.windows.length, caps: m.result.capabilities_used });
    else if (m.type === 'error') done({ ok: false, code: m.code, detail: m.detail });
  });
  w.on('error', (e) => done({ ok: false, code: 'THREAD', detail: String(e.message).slice(0, 120) }));
});
console.log(JSON.stringify({ hard: await job(inputs.hard), soft: await job(inputs.soft) }));
`;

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

  const ls = docker('exec', NAME, 'ls', '/app/server/rectify-worker.js');
  if (ls.status !== 0)
    fail('the image has no /app/server/rectify-worker.js (scripts/build.mjs third entry)');

  const exec = spawnSync('docker', ['exec', '-i', NAME, 'node', '--input-type=module', '-'], {
    input: inContainer,
    encoding: 'utf8',
    timeout: 120_000,
  });
  if (exec.status !== 0) fail(`the worker script failed:\n${exec.stderr}`);
  const out = JSON.parse(exec.stdout.trim().split('\n').pop());
  console.log(`hard stage: ${JSON.stringify(out.hard)}`);
  console.log(`soft stage (Swiss required): ${JSON.stringify(out.soft)}`);
  if (!out.hard.ok || out.hard.windows !== 2)
    fail('the hard stage did not give the two days the weekday answer allows in two weeks');
  if (!out.soft.ok)
    fail(`the soft stage with a Swiss technique failed: ${out.soft.code} ${out.soft.detail}`);
  if (!out.soft.caps.includes('ephemeris.swiss')) fail('capabilities_used lacks ephemeris.swiss');
  console.log('OK');
} finally {
  docker('rm', '-f', NAME);
  rmSync(dir, { recursive: true, force: true });
}
