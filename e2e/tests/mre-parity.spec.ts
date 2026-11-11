// MRE.0 B1: the kernels of the Reverse engineer milestone (interval algebra, sun, civil time, pillars, 农历/起运, ASC/MC and Moon signs,
// 紫微 charts) bundled for a browser worker with esbuild and run in a real engine against the results Node computes from the same files.
// Whole-second boundaries must be exactly equal, root-found edges within PARITY.root_found_tolerance_ms (1000 ms), angles within 1e-6 degrees.
// Also reports the bundle size per chunk and a prototype of R3's on-device benchmark (and the same under 4x CPU throttle in Chromium).
// Engines: Chromium always; WebKit with E2E_WEBKIT=1; Firefox with E2E_FIREFOX=1 (`playwright install firefox`). A project that is not
// selected prints "not run" in `engine coverage`; it is never reported as passed.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { BenchResult } from '../harness/mre-parity/bench.js';
import { type Bundle, buildBundle, serve } from '../harness/mre-parity/bundle.js';
import { type Battery, buildBattery, CASES_PER_KERNEL } from '../harness/mre-parity/cases.js';
import { compareResults } from '../harness/mre-parity/compare.js';
import { KERNELS, type Kernel, runCase, TOLERANCE } from '../harness/mre-parity/kernels.js';

interface Mre {
  ready(): Promise<{ startupMs: number; userAgent: string; cores: number }>;
  run(kernel: Kernel, cases: unknown[]): Promise<{ results: unknown[]; ms: number }>;
  bench(): Promise<{ bench: BenchResult }>;
  benchMain(): Promise<{ bench: BenchResult }>;
  failure(): string | null;
}
declare global {
  interface Window {
    __mre: Mre;
  }
}

test.describe.configure({ mode: 'serial', timeout: 240_000 });

let battery: Battery;
let golden: Record<Kernel, unknown[]>;
let bundle: Bundle;
let server: { url: string; close: () => Promise<void> };
let dir: string;
let baseline: { startupMs: number; bench: BenchResult } | null = null;
const nodeMs: Partial<Record<Kernel, number>> = {};

test.beforeAll(async () => {
  test.setTimeout(300_000);
  battery = buildBattery();
  golden = {} as Record<Kernel, unknown[]>;
  for (const k of KERNELS) {
    const t0 = performance.now();
    golden[k] = [];
    for (const c of battery[k]) golden[k].push(await runCase(k, c));
    nodeMs[k] = Math.round(performance.now() - t0);
  }
  dir = mkdtempSync(join(tmpdir(), 'mre-parity-'));
  bundle = await buildBundle(dir);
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
  const info = await page.evaluate(() => window.__mre.ready());
  expect(problems, 'the worker started without errors').toEqual([]);
  test.info().annotations.push({ type: 'engine', description: info.userAgent });
});

test('engine coverage: which engines this run covers', ({ browserName }) => {
  const line = `MRE engines: chromium=${browserName === 'chromium' ? 'run' : 'other project'} webkit=${process.env.E2E_WEBKIT === '1' ? 'selected' : 'not run (set E2E_WEBKIT=1)'} firefox=${process.env.E2E_FIREFOX === '1' ? 'selected' : 'not run (set E2E_FIREFOX=1)'}; this project: ${browserName}`;
  console.log(line);
  test.info().annotations.push({ type: 'coverage', description: line });
});

test('the battery is seeded: the same cases twice, 500 per kernel, golden is JSON-clean', ({
  browserName,
}, testInfo) => {
  expect(JSON.stringify(buildBattery())).toBe(JSON.stringify(battery));
  for (const k of KERNELS) {
    expect(battery[k]).toHaveLength(CASES_PER_KERNEL);
    expect(golden[k]).toHaveLength(CASES_PER_KERNEL);
  }
  // A case that throws in Node would "agree" with every engine that throws too, and prove nothing.
  const errors = KERNELS.flatMap((k) => golden[k].map((g, i) => ({ k, i, g }))).filter(
    (x) => (x.g as { error?: string } | null)?.error,
  );
  console.log(
    `MRE node golden (project ${browserName}) ms ${JSON.stringify(nodeMs)}; cases that throw in Node: ${errors.length}`,
  );
  expect(errors.slice(0, 5), 'cases that throw in Node').toEqual([]);
  expect(
    golden.tz.filter((g) => !(g as { selfConsistent: boolean }).selfConsistent).length,
    'Node tz segments that disagree with Node Intl',
  ).toBe(0);
  void testInfo.attach('node-golden-ms.json', {
    body: JSON.stringify(nodeMs),
    contentType: 'application/json',
  });
});

test('bundle: no node: import, iztro is a lazy chunk, sizes per chunk', ({
  browserName,
}, testInfo) => {
  const table = bundle.chunks.map((c) => ({
    file: c.file,
    load: c.load,
    raw_kb: +(c.bytes / 1024).toFixed(1),
    gzip_kb: +(c.gzip / 1024).toFixed(1),
    brotli_kb: +(c.brotli / 1024).toFixed(1),
    top: c.top.map((t) => `${t.name} ${(t.bytes / 1024).toFixed(0)}k`).join(', '),
  }));
  const sum = (load: string, f: 'bytes' | 'gzip') =>
    bundle.chunks.filter((c) => c.load === load).reduce((s, c) => s + c[f], 0);
  const summary = {
    worker_static_raw_kb: +(sum('worker', 'bytes') / 1024).toFixed(1),
    worker_static_gzip_kb: +(sum('worker', 'gzip') / 1024).toFixed(1),
    lazy_raw_kb: +(sum('lazy', 'bytes') / 1024).toFixed(1),
    lazy_gzip_kb: +(sum('lazy', 'gzip') / 1024).toFixed(1),
  };
  console.log(`MRE bundle (project ${browserName}) ${JSON.stringify({ summary, table })}`);
  void testInfo.attach('bundle.json', {
    body: JSON.stringify({ summary, table }, null, 2),
    contentType: 'application/json',
  });
  expect(
    bundle.chunks.some((c) => c.load === 'lazy' && c.top.some((t) => t.name === 'iztro')),
    'iztro sits in a chunk the worker does not load at once',
  ).toBe(true);
  expect(
    bundle.chunks
      .filter((c) => c.load === 'worker')
      .some((c) => c.top.some((t) => t.name === 'iztro')),
    'iztro is not in the worker first load',
  ).toBe(false);
});

for (const kernel of KERNELS) {
  test(`parity: ${kernel} (${CASES_PER_KERNEL} cases, tolerance ${TOLERANCE[kernel]})`, async ({
    page,
    browserName,
  }, testInfo) => {
    const run = await page.evaluate(
      ([k, cases]) => window.__mre.run(k as Kernel, cases as unknown[]),
      [kernel, battery[kernel]] as const,
    );
    const cmp = compareResults(
      kernel,
      battery[kernel].map((c) => c.id),
      run.results,
      golden[kernel],
      TOLERANCE[kernel],
    );
    console.log(
      `MRE parity ${browserName} ${kernel}: ${cmp.checked} cases, ${cmp.mismatches.length} mismatches, max diff ${cmp.maxDiff}, engine ${Math.round(run.ms)} ms, node ${nodeMs[kernel]} ms`,
    );
    // tz reads each engine's own ICU, whose tz data can differ from Node's by a day at an old transition (found: WebKit, Sao Paulo 1966). That is a
    // data difference, the reason the tz segments are an explicit input (contract 7.5), not a kernel fault: what must hold in EVERY engine is that
    // the segments the kernel built agree with the engine's own Intl at the first and last second of each. Differences from Node are listed.
    let mismatches = cmp.mismatches;
    if (kernel === 'tz') {
      const own = (m: { index: number }) =>
        (run.results[m.index] as { selfConsistent?: boolean } | undefined)?.selfConsistent === true;
      const notOwn = run.results
        .map((r, index) => ({
          index,
          ok: (r as { selfConsistent?: boolean }).selfConsistent === true,
        }))
        .filter((x) => !x.ok);
      expect(
        notOwn.map((x) => battery.tz[x.index]?.id),
        `${browserName}: tz segments that disagree with the engine's own Intl`,
      ).toEqual([]);
      const findings = cmp.mismatches.filter(own);
      console.log(
        `MRE finding ${browserName} tz: ${findings.length} of ${cmp.checked} cases differ from Node's ICU data (self-consistent): ${findings.map((m) => `${m.id} ${String(battery.tz[m.index]?.args.tz)}`).join(', ')}`,
      );
      void testInfo.attach('tz-data-differences.json', {
        body: JSON.stringify(findings.slice(0, 50), null, 2),
        contentType: 'application/json',
      });
      mismatches = cmp.mismatches.filter((m) => !own(m));
    }
    if (mismatches.length) {
      void testInfo.attach(`mismatches-${kernel}.json`, {
        body: JSON.stringify(mismatches.slice(0, 50), null, 2),
        contentType: 'application/json',
      });
      const sample = mismatches
        .slice(0, 5)
        .map(
          (m) =>
            `${m.id}${m.path}: got ${JSON.stringify(m.got)} want ${JSON.stringify(m.want)} (engine said ${m.result})`,
        );
      expect(
        mismatches.length,
        `${kernel} differs from Node in ${browserName}: ${sample.join(' | ')}`,
      ).toBe(0);
    }
    expect(cmp.checked).toBe(CASES_PER_KERNEL);
  });
}

test('benchmark prototype: unit costs in this engine, in the worker', async ({
  page,
  browserName,
}, testInfo) => {
  const info = await page.evaluate(() => window.__mre.ready());
  const { bench } = await page.evaluate(() => window.__mre.bench());
  for (const v of Object.values(bench)) expect(Number.isFinite(v) && v > 0).toBe(true);
  baseline = { startupMs: info.startupMs, bench };
  const line = {
    engine: browserName,
    startup_ms: +info.startupMs.toFixed(1),
    ...Object.fromEntries(Object.entries(bench).map(([k, v]) => [k, +v.toFixed(2)])),
  };
  console.log(`MRE bench ${JSON.stringify(line)}`);
  void testInfo.attach('bench.json', {
    body: JSON.stringify(line),
    contentType: 'application/json',
  });
});

test('benchmark under 4x CPU throttle (Chromium, CDP)', async ({ page, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium', 'CDP CPU throttling is Chromium only');
  const base = baseline ?? {
    startupMs: (await page.evaluate(() => window.__mre.ready())).startupMs,
    bench: (await page.evaluate(() => window.__mre.bench())).bench,
  };
  const main0 = (await page.evaluate(() => window.__mre.benchMain())).bench;
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const slowWorker = (await page.evaluate(() => window.__mre.bench())).bench;
  const slowMain = (await page.evaluate(() => window.__mre.benchMain())).bench;
  await client.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const ratio = (a: BenchResult, b: BenchResult) =>
    Object.fromEntries(
      (Object.keys(a) as (keyof BenchResult)[]).map((k) => [k, +(a[k] / b[k]).toFixed(2)]),
    );
  const out = {
    worker_ratio_vs_unthrottled: ratio(slowWorker, base.bench),
    main_thread_ratio_vs_unthrottled: ratio(slowMain, main0),
    worker_throttled: slowWorker,
    main_throttled: slowMain,
    main_unthrottled: main0,
  };
  console.log(`MRE bench-throttle ${JSON.stringify(out)}`);
  void testInfo.attach('bench-throttle.json', {
    body: JSON.stringify(out, null, 2),
    contentType: 'application/json',
  });
  expect(
    slowMain.pillar_segment_us / main0.pillar_segment_us,
    'the main thread is slowed by the throttle',
  ).toBeGreaterThan(1.5);
});
