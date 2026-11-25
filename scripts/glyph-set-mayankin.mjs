#!/usr/bin/env node
// Generator for the LOCAL "mayankin" glyph-set plugin (docs/GLYPH-SETS.md). Run it yourself, on your own machine.
//
// RIGHTS: the artwork at https://mayankin.com/daily-tzolkin/ is "All Rights Reserved" and the site's Terms
// (https://mayankin.com/terms-of-service/, section 2) bar copying without written permission. Seshatlas never
// bundles, fetches or ships it: nothing in the build, the tests or the Docker image touches that site. Only YOU,
// by typing the accept flag below, can make this script download it, into YOUR OWN data folder, which is kept out
// of git and out of the Docker image.
//
// The art is "Dreamspell" seal art. Dreamspell is a modern renaming, NOT Maya tradition. The 20 seals are mapped
// to the 20 Tzolk'in day signs BY POSITION ONLY (seal 1 = Imix ... seal 20 = Ajaw); the names do not correspond.
//
// Usage:
//   node scripts/glyph-set-mayankin.mjs                       dry run (default): prints the notice and the plan, writes and fetches nothing
//   ... --out <dir>                                            target folder (default <SESHATLAS_DATA_DIR or ./.data>/glyph-sets/mayankin)
//   ... --write-manifest                                       write ONLY set.yaml and README.txt (no image)
//   ... --fetch --set A|B --i-accept-the-site-terms-and-take-responsibility
//                                                              also download the 20 PNGs (A = 75 px, B = 100 px, default B)
// --fetch refuses in CI or Docker, and refuses a target that git does not ignore or a Docker build would copy.
// The server never fetches these images; this script is the only code that can, and only when you ask it to.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ACCEPT = '--i-accept-the-site-terms-and-take-responsibility';
export const MAX_BYTES = 256 * 1024;
const USER_AGENT = 'glyph-set-fetch/1 (one-off personal download)';
const ROOT = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '..'));

// [Tzolk'in day-sign key of day-signs.yaml, Dreamspell seal slug of the site]. Position order. The manifest key of a
// glyph is the pack's `glyph` value: `tzolkin-<day-sign key>`.
const PAIRS = [
  ['imix', 'red-dragon'],
  ['ik', 'white-wind'],
  ['akbal', 'blue-night'],
  ['kan', 'yellow-seed'],
  ['chikchan', 'red-serpent'],
  ['kimi', 'white-world-bridger'],
  ['manik', 'blue-hand'],
  ['lamat', 'yellow-star'],
  ['muluk', 'red-moon'],
  ['ok', 'white-dog'],
  ['chuwen', 'blue-monkey'],
  ['eb', 'yellow-human'],
  ['ben', 'red-skywalker'],
  ['ix', 'white-wizard'],
  ['men', 'blue-eagle'],
  ['kib', 'yellow-warrior'],
  ['kaban', 'red-earth'],
  ['etznab', 'white-mirror'],
  ['kawak', 'blue-storm'],
  ['ajaw', 'yellow-sun'],
];
export const GLYPHS = PAIRS.map(([sign, seal], i) => ({
  key: `tzolkin-${sign}`,
  file: `${sign}.png`,
  seal,
  nn: String(i + 1).padStart(2, '0'),
}));

const NAME = 'mayankin-marielamaya-bridgingworlds-tzolkin';
// Set A (75 px) and Set B (100 px) URL patterns, from the collector's notes of 2026-11-25. Only red-dragon / 01 was
// actually retrieved there; the other 38 URLs are derived from the same pattern and are not verified.
export const SETS = {
  A: {
    px: 75,
    url: (g) => `https://mayankin.com/wp-content/dtrebuild/images/glyphs/${NAME}-${g.seal}.png`,
  },
  B: {
    px: 100,
    url: (g) =>
      `https://mayankin.com/wp-content/uploads/2020/04/${g.nn}-${NAME}-${g.seal}-glyph.png`,
  },
};

export function parseArgs(argv) {
  const o = { out: null, set: 'B', writeManifest: false, fetch: false, accept: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out' || a === '--set') {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`);
      if (a === '--out') o.out = v;
      else if (v === 'A' || v === 'B') o.set = v;
      else throw new Error('--set must be A or B');
    } else if (a === '--write-manifest') o.writeManifest = true;
    else if (a === '--fetch') o.fetch = true;
    else if (a === ACCEPT) o.accept = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else throw new Error(`unknown argument: ${a}`);
  }
  if (o.fetch && !o.accept)
    throw new Error(`--fetch needs ${ACCEPT} (you take responsibility for the site's Terms)`);
  if (o.accept && !o.fetch) throw new Error(`${ACCEPT} only goes with --fetch`);
  return o;
}

export function renderManifest() {
  const q = JSON.stringify; // a JSON string is a valid YAML double-quoted scalar
  return [
    "# Dreamspell seal art, mapped to the Tzolk'in day signs BY POSITION ONLY. Dreamspell is a modern renaming, not Maya tradition.",
    '# A personal local copy of third-party art: it must never be committed, published or put in a Docker image.',
    'id: mayankin',
    `name: ${q('Day-sign art from mayankin.com (personal local copy)')}`,
    'adapter: mesoamerican',
    'kind: tzolkin-day-signs',
    `licence: ${q('All rights reserved by the site owner; personal local copy, not redistributed')}`,
    `attribution: ${q('Glyph art: mayankin.com (all rights reserved)')}`,
    `source: ${q('https://mayankin.com/daily-tzolkin/')}`,
    'monochrome: false',
    'glyphs:',
    ...GLYPHS.map((g) => `  ${g.key}: ${g.file}`),
    '',
  ].join('\n');
}

export function renderReadme() {
  return `mayankin glyph set (a personal local copy; written by scripts/glyph-set-mayankin.mjs)

This folder holds a glyph set for the Mesoamerican chart: set.yaml lists the 20 image files that belong here.
Put the 20 PNG files named in set.yaml (imix.png ... ajaw.png) in this folder. Nothing else here is ever served.

The artwork belongs to mayankin.com, which states "All Rights Reserved" and whose Terms bar copying without written
permission. Keep this folder out of git and out of any Docker image: never commit it, never publish it, never share it.
It is only for your own use on your own machine, at your own responsibility. To remove it, delete this folder.

The art is Dreamspell seal art. Dreamspell is a modern renaming, not Maya tradition: each seal is shown for the
Tzolk'in day sign at the same position (seal 1 for Imix ... seal 20 for Ajaw), by position only.

With Docker, copy this folder into the data volume (/data/glyph-sets/mayankin), never into the image.
Choose the set in Settings, Charts, Mesoamerican, "Day-sign glyphs".
`;
}

export function isPng(buf) {
  return (
    buf.length > 8 &&
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  );
}

const HINTS = [
  'CI',
  'GITHUB_ACTIONS',
  'GITLAB_CI',
  'BUILDKITE',
  'JENKINS_URL',
  'TF_BUILD',
  'DOCKER',
  'DOCKER_BUILD',
  'DOCKER_CONTAINER',
  'KUBERNETES_SERVICE_HOST',
];
/** The first CI or Docker hint that is set, or null. */
export function envHint(env, inDocker = false) {
  if (inDocker) return '/.dockerenv';
  return HINTS.find((k) => env[k] && env[k] !== '0' && env[k] !== 'false') ?? null;
}

// shortcut: dockerignore subset (`*`, `?`, `**`, `!`, parent directories), no [..] classes; enough for this check.
function patternRegex(p) {
  let re = '';
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === '*' && p[i + 1] === '*') {
      if (p[i + 2] === '/') {
        re += '(?:.*/)?';
        i += 2;
      } else {
        re += '.*';
        i += 1;
      }
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}
/** True when a Docker build would leave `relPath` (relative to the context root, `/` separators) out. */
export function dockerIgnored(text, relPath) {
  const parts = relPath.split('/');
  const prefixes = parts.map((_, i) => parts.slice(0, i + 1).join('/'));
  let ignored = false;
  for (let line of text.split('\n')) {
    line = line.trim();
    if (!line || line.startsWith('#')) continue;
    const neg = line.startsWith('!');
    const re = patternRegex((neg ? line.slice(1) : line).replace(/^\/+/, '').replace(/\/+$/, ''));
    if (prefixes.some((p) => re.test(p))) ignored = !neg;
  }
  return ignored;
}

function git(args) {
  const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  return { status: r.error ? -1 : r.status, out: r.stdout ?? '' };
}
function realResolve(p) {
  const rest = [];
  let cur = resolve(p);
  while (!existsSync(cur) && dirname(cur) !== cur) {
    rest.unshift(basename(cur));
    cur = dirname(cur);
  }
  return join(realpathSync(cur), ...rest);
}
const FIX = (rel) =>
  `Fix: pick an --out outside the repository (the data folder), or make sure git ignores it (.gitignore has /glyph-sets/ and **/glyph-sets/mayankin/) and that BOTH .dockerignore and deploy/Dockerfile.dockerignore list it (the same two patterns; BuildKit reads deploy/Dockerfile.dockerignore for deploy/Dockerfile). Target: ${rel}`;

/** Decide whether `out` is a safe place for the third-party images. Fails closed: any doubt refuses. */
export function checkTarget(out) {
  const real = realResolve(out);
  if (basename(real) !== 'mayankin')
    return {
      ok: false,
      why: 'the folder must be named "mayankin" (the manifest id equals the folder name)',
    };
  const rel0 = relative(ROOT, real);
  if (rel0 === '..' || rel0.startsWith(`..${sep}`) || isAbsolute(rel0))
    return {
      ok: true,
      real,
      note: 'outside the repository (not in git, not in the Docker build context)',
    };
  const rel = rel0.split(sep).join('/');
  const probes = [`${rel}/set.yaml`, `${rel}/${GLYPHS[0].file}`];
  const tracked = git(['ls-files', '--', rel]);
  if (tracked.status !== 0)
    return { ok: false, why: `cannot ask git (status ${tracked.status}); ${FIX(rel)}` };
  if (tracked.out.trim()) return { ok: false, why: `${rel} holds git-tracked files; ${FIX(rel)}` };
  for (const p of probes) {
    if (git(['check-ignore', '-q', '--', p]).status !== 0)
      return { ok: false, why: `git does not ignore ${p}; ${FIX(rel)}` };
  }
  const files = [
    join(ROOT, '.dockerignore'),
    join(ROOT, 'deploy', 'Dockerfile.dockerignore'),
  ].filter(existsSync);
  if (!files.length) return { ok: false, why: `no .dockerignore found; ${FIX(rel)}` };
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    for (const p of probes) {
      if (!dockerIgnored(text, p))
        return { ok: false, why: `${relative(ROOT, f)} does not exclude ${p}; ${FIX(rel)}` };
    }
  }
  return {
    ok: true,
    real,
    note: 'inside the repository, ignored by git and excluded by every .dockerignore file',
  };
}

class FetchError extends Error {
  constructor(message, fatal) {
    super(message);
    this.fatal = fatal;
  }
}
async function download(url) {
  let res;
  try {
    res = await fetch(url, {
      redirect: 'manual',
      headers: { 'user-agent': USER_AGENT, accept: 'image/png' },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    throw new FetchError(`network error (${e.name})`, true);
  }
  if (res.status >= 300 && res.status < 400)
    throw new FetchError(`HTTP ${res.status}: redirects are never followed`, true);
  if (res.status === 404) throw new FetchError('HTTP 404: no such file', false);
  if (!res.ok)
    throw new FetchError(
      `HTTP ${res.status}: the site declines this client; stopping, not retrying and not disguising it`,
      true,
    );
  if (Number(res.headers.get('content-length')) > MAX_BYTES)
    throw new FetchError('larger than 256 KiB', false);
  const chunks = [];
  let n = 0;
  for await (const c of res.body) {
    n += c.length;
    if (n > MAX_BYTES) throw new FetchError('larger than 256 KiB', false);
    chunks.push(c);
  }
  const buf = Buffer.concat(chunks);
  if (!isPng(buf)) throw new FetchError('not a PNG (magic bytes)', false);
  return buf;
}

async function writeNew(path, data) {
  try {
    await writeFile(path, data, { flag: 'wx' }); // never overwrites
    return 'written';
  } catch (e) {
    if (e.code === 'EEXIST') return 'kept';
    throw e;
  }
}

const NOTICE = `RIGHTS NOTICE: mayankin.com
  The artwork at https://mayankin.com/daily-tzolkin/ carries the footer "All Rights Reserved" and no licence grant.
  A collector's notes of 2026-11-25 report that the site's Terms of Service (https://mayankin.com/terms-of-service/,
  section 2) bar reproducing, duplicating, copying, selling, reselling or exploiting any part of the Service without
  express written permission. Read the Terms yourself; asking the owner for written permission is the clean route.
  Seshatlas does not bundle or fetch this art. This script can fetch it only into YOUR data folder, only when you
  type ${ACCEPT}, and the result is for your own use only.
  The art is Dreamspell seal art: Dreamspell is a modern renaming, not Maya tradition. The 20 seals are mapped to the
  20 Tzolk'in day signs by position only.`;

export async function main(argv, env = process.env) {
  let o;
  try {
    o = parseArgs(argv);
  } catch (e) {
    console.error(`error: ${e.message}\n(run with --help for usage)`);
    return 2;
  }
  if (o.help) {
    console.log(
      readFileSync(fileURLToPath(import.meta.url), 'utf8')
        .split('\n')
        .filter((l) => l.startsWith('//'))
        .map((l) => l.slice(3))
        .join('\n'),
    );
    return 0;
  }
  console.log(NOTICE);
  const target = resolve(
    o.out ?? join(env.SESHATLAS_DATA_DIR || '.data', 'glyph-sets', 'mayankin'),
  );
  const set = SETS[o.set];
  const check = checkTarget(target);
  const dry = !o.writeManifest && !o.fetch;
  console.log(
    `\n${dry ? 'DRY RUN (no flags): nothing is written and nothing is fetched.' : 'RUN'}`,
  );
  console.log(
    `Target folder: ${target}\nTarget check: ${check.ok ? `OK, ${check.note}` : `WOULD REFUSE, ${check.why}`}`,
  );
  console.log(
    `--write-manifest would write only set.yaml and README.txt there. --fetch (with ${ACCEPT}) would also download these ${GLYPHS.length} PNGs of set ${o.set} (${set.px} px), one per second, never overwriting:`,
  );
  if (dry) {
    for (const g of GLYPHS) console.log(`  ${g.file.padEnd(13)} <- ${set.url(g)}`);
    return 0;
  }
  if (o.fetch) {
    const hint = envHint(env, existsSync('/.dockerenv'));
    if (hint) {
      console.error(
        `\nrefused: --fetch does not run in CI or Docker (${hint} is set). Run it by hand on your own machine.`,
      );
      return 1;
    }
  }
  if (!check.ok) {
    console.error(`\nrefused: ${check.why}`);
    return 1;
  }
  await mkdir(check.real, { recursive: true });
  const tally = { written: 0, kept: 0, failed: 0 };
  for (const [name, text] of [
    ['set.yaml', renderManifest()],
    ['README.txt', renderReadme()],
  ]) {
    const r = await writeNew(join(check.real, name), text);
    console.log(`${name}: ${r}${r === 'kept' ? ' (already there, left alone)' : ''}`);
  }
  if (o.fetch) {
    for (const [i, g] of GLYPHS.entries()) {
      if (i) await sleep(1000);
      try {
        const r = await writeNew(join(check.real, g.file), await download(set.url(g)));
        tally[r]++;
        console.log(`${g.file}: ${r}`);
      } catch (e) {
        if (!(e instanceof FetchError)) throw e;
        tally.failed++;
        console.log(`${g.file}: FAILED, ${e.message}`);
        if (e.fatal) break;
      }
    }
    console.log(
      `\nSummary: ${tally.written} written, ${tally.kept} kept, ${tally.failed} failed, in ${check.real}`,
    );
    console.log('These images are third-party property: never commit, publish or share them.');
    return tally.failed ? 1 : 0;
  }
  console.log(`\nManifest written to ${check.real}. The images are NOT there: see README.txt.`);
  return 0;
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  process.exitCode = await main(process.argv.slice(2));
}
