// MRE.2b B2: `derive` and `buildDeriveInput` in real browsers, against Node. 30 golden people (E5a) through the real
// `rectification-default` pack, each degraded to two answer sets (whole-second kinds, and root-found kinds: sun, Moon, ASC, MC). Node runs
// the in-process `derive` as the SERVER runner; the engine runs the same files, bundled with B1's esbuild setup, as a BROWSER-WORKER runner.
// What must hold: `input_hash` equal; windows identical (ids too) for the whole-second sets and within PARITY.root_found_tolerance_ms
// (1000 ms) for the root-found ones; the true instant inside a listed window. That is the SPEC acceptance sentence "the browser and server
// runners give identical candidate sets". Engines: Chromium always; WebKit with E2E_WEBKIT=1; Firefox with E2E_FIREFOX=1. A project that
// is not selected prints "not run" in `engine coverage`; it is never reported as passed.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { buildDeriveInput, deriveInputHash } from '../../packages/core/src/rectify/engine/index.js';
import { DeriveResult } from '../../packages/core/src/rectify/types.js';
import {
  buildDeriveBundle,
  type DeriveBundle,
  serve,
} from '../harness/mre-parity/derive/bundle.js';
import {
  buildDeriveBattery,
  type DeriveBattery,
  type DeriveCase,
  forBrowser,
  PEOPLE,
} from '../harness/mre-parity/derive/cases.js';
import { compareRoot, compareWhole } from '../harness/mre-parity/derive/compare.js';
import { type DeriveParams, runDerive } from '../harness/mre-parity/derive/run.js';

type Out =
  | { id: number; ok: true; input_hash: string; json: string; ms: number }
  | { id: number; ok: false; message: string };
interface MreDerive {
  ready(): Promise<{ userAgent: string }>;
  derive(params: DeriveParams): Promise<Out>;
  failure(): string | null;
}
declare global {
  interface Window {
    __mreDerive: MreDerive;
  }
}

test.describe.configure({ mode: 'serial', timeout: 300_000 });

let battery: DeriveBattery;
const golden = new Map<string, { input_hash: string; json: string; ms: number }>();
let bundle: DeriveBundle;
let server: { url: string; close: () => Promise<void> };
let dir: string;

const parse = (json: string) => DeriveResult.parse(JSON.parse(json));
const inside = (c: DeriveCase, json: string) =>
  parse(json).windows.some((w) => w.start <= c.truth && c.truth < w.end);

test.beforeAll(async () => {
  test.setTimeout(300_000);
  battery = await buildDeriveBattery(PEOPLE);
  for (const c of battery.cases) {
    const t0 = performance.now();
    const r = await runDerive(c.params);
    golden.set(c.id, { ...r, ms: performance.now() - t0 });
  }
  dir = mkdtempSync(join(tmpdir(), 'mre-derive-parity-'));
  bundle = await buildDeriveBundle(dir);
  server = await serve(dir);
});
test.afterAll(async () => {
  await server?.close();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

test.beforeEach(async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  await page.goto(server.url);
  const info = await page.evaluate(() => window.__mreDerive.ready());
  expect(problems, 'the derive worker started without errors').toEqual([]);
  test.info().annotations.push({ type: 'engine', description: info.userAgent });
});

test('engine coverage: which engines this run covers', ({ browserName }) => {
  const line = `MRE derive engines: chromium=${browserName === 'chromium' ? 'run' : 'other project'} webkit=${process.env.E2E_WEBKIT === '1' ? 'selected' : 'not run (set E2E_WEBKIT=1)'} firefox=${process.env.E2E_FIREFOX === '1' ? 'selected' : 'not run (set E2E_FIREFOX=1)'}; this project: ${browserName}`;
  console.log(line);
  test.info().annotations.push({ type: 'coverage', description: line });
});

test('the battery: 30 people x 2 sets through the real pack, seeded, the truth inside in Node', async () => {
  const again = await buildDeriveBattery(PEOPLE);
  expect(JSON.stringify(again.cases)).toBe(JSON.stringify(battery.cases));
  expect(battery.cases).toHaveLength(PEOPLE * 2);
  expect(battery.pack.ref).toBe('rectification-default@1.0.0');
  expect(battery.pack.questions.length).toBeGreaterThanOrEqual(17);
  // The root-found set must really hold root-found kinds for every person (a person with none would test nothing).
  expect(battery.cases.filter((c) => c.kind === 'root' && !c.hasRoot).map((c) => c.id)).toEqual([]);
  expect(battery.cases.filter((c) => c.kind === 'whole' && c.hasRoot)).toEqual([]);
  const outside: string[] = [];
  const unlisted: string[] = [];
  let windows = 0;
  for (const c of battery.cases) {
    const g = golden.get(c.id);
    if (!g) throw new Error(c.id);
    const r = parse(g.json); // a valid DeriveResult
    windows += r.windows_total;
    if (r.windows_total > r.windows.length) unlisted.push(c.id);
    else if (!inside(c, g.json)) outside.push(c.id);
    // buildDeriveInput is the one constructor and the hash does not depend on the runner kind.
    const asServer = deriveInputHash(buildDeriveInput({ stage: 'hard', ...c.params }));
    const asBrowser = deriveInputHash(buildDeriveInput({ stage: 'hard', ...forBrowser(c) }));
    expect(asBrowser, c.id).toBe(asServer);
    expect(g.input_hash, c.id).toBe(asServer);
    expect(r.input_hash, c.id).toBe(asServer);
  }
  console.log(
    `MRE derive node golden: ${battery.cases.length} cases, ${windows} windows in all, ${Math.round([...golden.values()].reduce((s, g) => s + g.ms, 0))} ms`,
  );
  expect(unlisted, 'cases with more windows than are listed (the truth could be unlisted)').toEqual(
    [],
  );
  expect(outside, 'cases whose true instant is outside every window in Node').toEqual([]);
});

test('bundle: derive and buildDeriveInput build for a browser (no node: import), sizes', ({
  browserName,
}, testInfo) => {
  const kb = (n: number) => +(n / 1024).toFixed(1);
  const sum = (f: 'bytes' | 'gzip') =>
    kb(bundle.chunks.filter((c) => c.load === 'worker').reduce((s, c) => s + c[f], 0));
  const out = {
    worker_static_raw_kb: sum('bytes'),
    worker_static_gzip_kb: sum('gzip'),
    chunks: bundle.chunks.map((c) => `${c.file} ${c.load} ${kb(c.bytes)}k/${kb(c.gzip)}k`),
  };
  console.log(`MRE derive bundle (project ${browserName}) ${JSON.stringify(out)}`);
  void testInfo.attach('derive-bundle.json', {
    body: JSON.stringify(out, null, 2),
    contentType: 'application/json',
  });
  expect(bundle.chunks.some((c) => c.load === 'worker')).toBe(true);
});

test('the comparators are not vacuous: a 1 ms difference fails whole, 500 ms passes root, 5 s fails root', () => {
  const c = battery.cases.find((x) => x.kind === 'root') as DeriveCase;
  const g = golden.get(c.id) as { json: string };
  const shifted = (ms: number) => {
    const r = JSON.parse(g.json) as { windows: { id: string; start: number; end: number }[] };
    const w = r.windows[0] as { id: string; start: number; end: number };
    w.start += ms;
    w.id = `${w.start}-${w.end}`;
    return JSON.stringify(r);
  };
  expect(compareWhole(g.json, g.json).mismatches).toEqual([]);
  expect(compareRoot(g.json, g.json).mismatches).toEqual([]);
  expect(compareWhole(shifted(1), g.json).mismatches.length).toBeGreaterThan(0);
  expect(compareRoot(shifted(500), g.json).mismatches).toEqual([]);
  expect(compareRoot(shifted(5000), g.json).mismatches.length).toBeGreaterThan(0);
  // A different answer is a different input: the hash, and so the cache key of a case, must change.
  const other = {
    ...c.params,
    answers: { ...c.params.answers, weekday: Object.values(c.params.answers)[0] as never },
  };
  expect(deriveInputHash(buildDeriveInput({ stage: 'hard', ...other }))).not.toBe(
    golden.get(c.id)?.input_hash,
  );
});

for (const kind of ['whole', 'root'] as const) {
  test(`parity: ${kind === 'whole' ? 'whole-second' : 'root-found'} sets, browser worker against the Node server runner`, async ({
    page,
    browserName,
  }, testInfo) => {
    const cases = battery.cases.filter((c) => c.kind === kind);
    const problems: string[] = [];
    const used: Record<string, number> = {};
    let ms = 0;
    let nodeMs = 0;
    let windows = 0;
    for (const c of cases) {
      const g = golden.get(c.id);
      if (!g) throw new Error(c.id);
      const out = await page.evaluate((p) => window.__mreDerive.derive(p), forBrowser(c));
      if (!out.ok) {
        problems.push(`${c.id}: the engine threw: ${out.message}`);
        continue;
      }
      ms += out.ms;
      nodeMs += g.ms;
      if (out.input_hash !== g.input_hash) problems.push(`${c.id}: input_hash differs`);
      const cmp = kind === 'whole' ? compareWhole(out.json, g.json) : compareRoot(out.json, g.json);
      for (const [k, v] of Object.entries(cmp.used)) used[k] = Math.max(used[k] ?? 0, v);
      for (const m of cmp.mismatches.slice(0, 3))
        problems.push(
          `${c.id}${m.path}: got ${JSON.stringify(m.got)} want ${JSON.stringify(m.want)}`,
        );
      const r = parse(out.json);
      windows += r.windows_total;
      if (r.windows_total > r.windows.length) problems.push(`${c.id}: windows not all listed`);
      else if (!inside(c, out.json))
        problems.push(`${c.id}: the true instant is outside every window`);
      if (r.input_hash !== out.input_hash) problems.push(`${c.id}: result.input_hash differs`);
    }
    const summary = {
      engine: browserName,
      kind,
      cases: cases.length,
      windows,
      engine_ms: Math.round(ms),
      node_ms: Math.round(nodeMs),
      tolerance_used: used,
    };
    console.log(`MRE derive parity ${JSON.stringify(summary)}`);
    void testInfo.attach(`derive-parity-${kind}.json`, {
      body: JSON.stringify({ summary, problems }, null, 2),
      contentType: 'application/json',
    });
    expect(problems.slice(0, 8), `${kind} sets differ from Node in ${browserName}`).toEqual([]);
    expect(cases).toHaveLength(PEOPLE);
  });
}
