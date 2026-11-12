// MRE Z3: the pilot numbers. Run from the e2e folder with tsx (docs/handoffs/mre-Z3-status.md has the exact commands):
//   hard                  every hard case in Node, each in a FRESH process (the server runner's view: benchmark, estimate, first derive, warm derive)
//   browser <engine>      the same cases in a fresh module worker of chromium, webkit or firefox (the browser runner's view)
//   soft                  the soft stage against its estimate (soft.ts)
// Z3_REPEAT=3 runs each Node case in three fresh processes and keeps the best first and warm time (the machine is shared).
// Prints one line per case and the estimator bars. The clock is performance.now() and is only read here and in measure.ts.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { loadavg, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from '@playwright/test';
import { build } from 'esbuild';
import { iztroNamedExports, serve } from '../mre-parity/bundle.js';
import { HARD_CASES, hardParams, loadPack } from './cases.js';
import { type HardRow, measureHard } from './measure.js';
import { softTable } from './soft.js';

const tsxCli = createRequire(import.meta.url).resolve('tsx/cli');
const here = fileURLToPath(import.meta.url);
const pack = () => loadPack('rectification-default', 'rectification-default@1.0.0');
const REPEAT = Number(process.env.Z3_REPEAT ?? 1);

function oneInChild(index: number): Promise<HardRow> {
  return new Promise((ok, fail) => {
    const child = spawn(process.execPath, [tsxCli, here, 'hard-one', String(index)], {
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    let out = '';
    child.stdout.on('data', (d) => {
      out += d;
    });
    child.on('close', () => {
      const line = out.split('\n').find((l) => l.startsWith('ROW '));
      if (line) ok(JSON.parse(line.slice(4)) as HardRow);
      else fail(new Error(`case ${index} printed no row`));
    });
  });
}

function report(engine: string, rows: { name: string; years: number; row: HardRow }[]): void {
  const f = (n: number) => (n >= 100 ? n.toFixed(0) : n.toFixed(1));
  for (const { name, years, row: r } of rows)
    console.log(
      `Z3 ${engine} | ${name.padEnd(36)} | est ${f(r.low_ms)}/${f(r.point_ms)}/${f(r.high_ms)} ms ${r.level.padEnd(7)} | first ${f(r.first_ms)} ms | warm ${f(r.warm_ms)} ms | windows ${r.windows_total} | startup ${f(r.startup_ms)} ms | ${years} y`,
    );
  const bar = (key: 'first_ms' | 'warm_ms') => {
    const inside = rows.filter(({ row: r }) => r[key] >= r.low_ms && r[key] <= r.high_ms).length;
    const within3 = rows.every(({ row: r }) => r[key] >= r.low_ms / 3 && r[key] <= r.high_ms * 3);
    const ratios = rows.map(({ row: r }) => r[key] / r.point_ms);
    return `inside [low,high] ${inside}/${rows.length}, all within 3x of the range ${within3}, measured/point min ${Math.min(...ratios).toFixed(2)} max ${Math.max(...ratios).toFixed(2)}`;
  };
  console.log(`Z3 ${engine} BARS first: ${bar('first_ms')}`);
  console.log(`Z3 ${engine} BARS warm: ${bar('warm_ms')}`);
  console.log(
    `Z3 ${engine} load average at the end ${loadavg()
      .map((x) => x.toFixed(1))
      .join(' ')}`,
  );
}

async function inBrowser(engineName: string): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'mre-z3-'));
  const home = mkdtempSync(join(tmpdir(), 'mre-z3-home-'));
  try {
    mkdirSync(dir, { recursive: true });
    await build({
      entryPoints: {
        worker: fileURLToPath(new URL('./worker.ts', import.meta.url)),
        host: fileURLToPath(new URL('./host.ts', import.meta.url)),
      },
      outdir: dir,
      bundle: true,
      format: 'esm',
      platform: 'browser',
      target: 'es2022',
      splitting: true,
      minify: true,
      legalComments: 'none',
      chunkNames: 'chunk-[hash]',
      logLevel: 'silent',
      plugins: [iztroNamedExports],
    });
    const server = await serve(dir);
    const launcher = { chromium, webkit, firefox }[engineName as 'chromium'];
    if (!launcher) throw new Error(`engine ${engineName}`);
    // A clean HOME: Firefox cannot find its profile folder under the sandboxed one.
    const browser = await launcher.launch({
      env: { ...process.env, HOME: home } as Record<string, string>,
    });
    const page = await browser.newPage();
    await page.goto(server.url);
    await page.waitForFunction(() => '__z3' in window);
    console.log(
      `Z3 ${engineName} userAgent ${await page.evaluate(() => (window as never as { __z3: { userAgent(): string } }).__z3.userAgent())}`,
    );
    const p = await pack();
    const rows: { name: string; years: number; row: HardRow }[] = [];
    for (const spec of HARD_CASES) {
      const params = { ...(await hardParams(spec, p)), runner: 'browser-worker' as const };
      const out = await page.evaluate(
        (x) =>
          (
            window as never as {
              __z3: { run(p: unknown): Promise<{ ok: boolean; row?: unknown; message?: string }> };
            }
          ).__z3.run(x),
        params,
      );
      if (!out.ok) throw new Error(`${spec.name}: ${out.message}`);
      rows.push({ name: spec.name, years: spec.years, row: out.row as HardRow });
    }
    report(engineName, rows);
    await browser.close();
    await server.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(home, { recursive: true, force: true });
  }
}

const [mode, arg] = process.argv.slice(2);
if (mode === 'hard-one') {
  const spec = HARD_CASES[Number(arg)];
  if (!spec) throw new Error(`no case ${arg}`);
  const row = await measureHard(await hardParams(spec, await pack()), () => performance.now());
  console.log(`ROW ${JSON.stringify(row)}`);
} else if (mode === 'hard') {
  const rows = [];
  for (const [i, spec] of HARD_CASES.entries()) {
    const runs: HardRow[] = [];
    for (let k = 0; k < REPEAT; k++) runs.push(await oneInChild(i));
    const best = runs.reduce((a, b) => (b.first_ms < a.first_ms ? b : a));
    rows.push({
      name: spec.name,
      years: spec.years,
      row: { ...best, warm_ms: Math.min(...runs.map((r) => r.warm_ms)) },
    });
  }
  report('node', rows);
} else if (mode === 'soft') {
  await softTable();
} else if (mode === 'browser') {
  await inBrowser(arg ?? 'chromium');
} else {
  console.log('usage: tsx harness/mre-z3/cli.ts hard | soft | browser <chromium|webkit|firefox>');
}
