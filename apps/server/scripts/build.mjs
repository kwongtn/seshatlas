#!/usr/bin/env node
// Bundles the server into dist/ (ADR-0001): dist/main.js (+ lib.js), the migrations, the built-in packs
// and a package.json + package-lock.json for the native modules that stay external. `node dist/main.js`
// runs it after `npm ci --omit=dev --ignore-scripts` in dist/ (the Dockerfile does exactly that).
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { nativeLock } from './native-lock.mjs';
import { thirdPartyNotices } from './notices.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const require = createRequire(join(root, 'package.json'));
// Native addons cannot be bundled; they are installed next to the bundle.
const NATIVE = ['better-sqlite3', 'sharp', '@node-rs/argon2', 'sweph'];

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
const { metafile } = await build({
  metafile: true,
  absWorkingDir: root, // the notices read the metafile's relative paths against `root`, whatever the caller's directory
  entryPoints: {
    main: join(root, 'src/main.ts'),
    ...(existsSync(join(root, 'src/lib.ts')) ? { lib: join(root, 'src/lib.ts') } : {}),
    // The Reverse engineer's job worker (worker_threads): runner.ts starts `rectify-worker.js` next to the bundle it runs in (ADR-0107).
    'rectify-worker': join(root, 'src/rectify/worker.ts'),
  },
  outdir: dist,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: NATIVE,
  sourcemap: 'linked',
  legalComments: 'linked',
  logLevel: 'warning',
  // CommonJS dependencies inside an ESM bundle still call require().
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
});

await cp(join(root, 'drizzle'), join(dist, 'drizzle'), { recursive: true });
await cp(join(root, 'drizzle-pg'), join(dist, 'drizzle-pg'), { recursive: true }); // PostgreSQL (ADR-0143)
// @seshatlas/packs resolves its folders next to the module that imports it, which is now dist/.
const packs = dirname(require.resolve('@seshatlas/packs'));
for (const dir of ['decks', 'spreads', 'methods', 'prompts', 'guides'])
  await cp(join(packs, dir), join(dist, dir), { recursive: true });

// The Swiss Ephemeris data files (ADR-0057) are read at run time from `ephemeris-data/` next to the bundle
// (src/ephemeris/files.ts, BUNDLED_DIR_NAME). Missing from this list, the image would run without Chiron and the asteroids.
await cp(join(root, 'ephemeris-data'), join(dist, 'ephemeris-data'), { recursive: true });

// AGPL section 13: the running server offers its licence text (GET /LICENSE) and says which build it is.
await cp(join(root, '../../LICENSE'), join(dist, 'LICENSE'));
// MIT/BSD/Apache notices of the bundled dependencies travel with the bundle (M6.1 review N6).
await writeFile(
  join(dist, 'THIRD-PARTY-NOTICES.txt'),
  thirdPartyNotices(Object.keys(metafile.inputs), root),
);
const commit = process.env.SESHATLAS_COMMIT || gitCommit();
await writeFile(
  join(dist, 'build-info.json'),
  `${JSON.stringify({
    version: JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).version,
    commit: /^[0-9a-f]{7,40}$/.test(commit) ? commit : null,
  })}\n`,
);

// Pin the native modules and everything they need from the pnpm lockfile (exact versions + integrity),
// so `npm ci` in dist/ is reproducible (S8) and needs no network resolution of its own.
const { packageJson, packageLock } = nativeLock(
  await readFile(join(root, '../../pnpm-lock.yaml'), 'utf8'),
  'apps/server',
  NATIVE,
);
await writeFile(join(dist, 'package.json'), `${JSON.stringify(packageJson, null, 2)}\n`);
await writeFile(join(dist, 'package-lock.json'), `${JSON.stringify(packageLock, null, 2)}\n`);
console.log(`built ${dist} (natives: ${NATIVE.join(', ')})`);

// The Docker build has no .git: it passes SESHATLAS_COMMIT. Anything else returns '' (the commit stays unknown).
function gitCommit() {
  try {
    return execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}
