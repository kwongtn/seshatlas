// Builds the web app the servers serve. Vite's build takes a couple of seconds, so it simply runs
// every time; E2E_SKIP_BUILD=1 reuses apps/web/build as it is (quick reruns while debugging).
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { REPO, WEB_BUILD } from './paths.js';

export default function globalSetup(): void {
  if (process.env.E2E_SKIP_BUILD === '1' && existsSync(join(WEB_BUILD, 'index.html'))) return;
  execFileSync('corepack', ['pnpm', '--filter', '@seshatlas/web', 'build'], {
    cwd: REPO,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}
