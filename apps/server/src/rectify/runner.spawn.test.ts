// MRE R2a: the worker under the tsx command line, which is how e2e starts the server (`tsx src/main.ts`, e2e/harness/server.ts). The
// vitest run covers the TypeScript worker under the test loader; the Docker image covers `node dist/main.js` (scripts/docker-mre-smoke.mjs).
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

it('runs a job under the tsx command line', () => {
  const tsx = createRequire(import.meta.url).resolve('tsx/cli');
  const script = fileURLToPath(new URL('./runner.spawn.ts', import.meta.url));
  const r = spawnSync(process.execPath, [tsx, script], {
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    encoding: 'utf8',
    timeout: 60_000,
  });
  expect(r.stderr).toBe('');
  const line = r.stdout.trim().split('\n').pop() ?? '';
  expect(JSON.parse(line)).toMatchObject({ ok: true, same: true, code: null });
  expect(JSON.parse(line).windows).toBeGreaterThan(0);
}, 90_000);
