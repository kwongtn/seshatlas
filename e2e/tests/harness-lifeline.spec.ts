// The harness cleans up after itself (harness/lifeline.mjs): 149 servers once outlived a run whose tests timed out while theirs was starting.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { expect, test } from '@playwright/test';
import { REPO } from '../harness/paths.js';
import { newDataDir, removeDir } from '../harness/server.js';

const SERVER = new URL('../harness/server.ts', import.meta.url).href;

test('a server shuts itself down when the process that started it is killed', async () => {
  const dataDir = await newDataDir();
  const script = `const { startServer } = await import(${JSON.stringify(SERVER)});
    console.log((await startServer({ dataDir: ${JSON.stringify(dataDir)} })).url);`;
  const owner = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
    cwd: REPO,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const [line] = await once(owner.stdout, 'data');
  const url = String(line).trim();
  const up = () =>
    fetch(url).then(
      () => true,
      () => false,
    );
  expect(await up()).toBe(true);
  owner.kill('SIGKILL');
  await expect.poll(up, { timeout: 15_000 }).toBe(false);
  await removeDir(dataDir);
});
