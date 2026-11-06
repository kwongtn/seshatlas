#!/usr/bin/env node
// P1 guard (SPEC §2, §15): no randomness in the divination domain.
// Fails on random-number calls outside an allow-list (ids, auth, salts) and on exported symbols
// named draw/shuffle/pick/random. Scans source only; node_modules and generated output are skipped.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOTS = ['apps', 'packages', 'scripts'];
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', '.svelte-kit', 'coverage', '.data']);
const SOURCE = /\.(?:[cm]?[jt]s|svelte|html)$/;
const RANDOM_CALL =
  /\b(?:Math\.random|getRandomValues|randomInt|randomUUID|randomBytes|randomFillSync)\b/;
const FORBIDDEN_EXPORT =
  /\bexport\s+(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|var|class)\s+(?:draw|shuffle|pick|random)\b|\bexport\s*\{[^}]*\bas\s+(?:draw|shuffle|pick|random)\b/;
// Ways around RANDOM_CALL: computed access on the hosts of random APIs, computed imports, code from
// strings, a whole-module handle on crypto, randomness packages. A tripwire, not a sandbox: review
// still has to catch randomness derived from ids or the clock.
const EVASION = [
  /\b(?:Math|crypto|globalThis|window|self|global)\s*\[/,
  /\b(?:import|require)\s*\(\s*(?:[^'"`\s)]|['"`][^'"`]*['"`]\s*\+|`[^`]*\$\{)/,
  /\bnew\s+Function\b|\beval\s*\(/,
  /\bimport\s+(?:\*\s+as\s+)?[\w$]+\s+from\s+['"](?:node:)?crypto['"]|\brequire\s*\(\s*['"](?:node:)?crypto['"]/,
  /['"](?:seedrandom|random-js|chance|@faker-js\/[^'"]*|lodash(?:-es)?\/(?:shuffle|sample|sampleSize|random)|lodash\.(?:shuffle|sample|samplesize|random))['"]/,
  /\bimport\s*(?:type\s+)?\{[^}]*\b(?:shuffle|sample|sampleSize)\b[^}]*\}\s*from/,
  // M5 review: an alias of Math or crypto, `const { random } = Math`, `x.random()`, id packages, a clock used as a die.
  /=\s*(?:Math|crypto|globalThis\.crypto|window\.crypto|self\.crypto)\s*(?:[;,)]|$)/,
  /\{[^}]*\brandom\b[^}]*\}\s*=\s*Math\b/,
  /\.\s*random\s*\(/,
  /\b(?:Date\.now\(\)|performance\.now\(\)|\.getTime\(\))\s*%/,
  /\bfrom\s+['"](?:uuid|nanoid|crypto-random-string)['"]|\brequire\s*\(\s*['"](?:uuid|nanoid)['"]\s*\)/,
];
/** The code part of a line: comment lines and trailing `//` comments are left out. */
const code = (line) => (/^\s*(?:\/\/|\/\*|\*)/.test(line) ? '' : line.replace(/\s\/\/.*$/, ''));
// Cryptographic randomness for IDs, tokens and salts is permitted (P1). Keep this list short.
const ALLOW = ['packages/core/src/ids.ts', 'apps/server/src/auth/', 'apps/server/src/oauth/'];

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (SOURCE.test(name)) yield p;
  }
}

export function findViolations(root) {
  const out = [];
  for (const r of ROOTS) {
    let files;
    try {
      files = [...walk(join(root, r))];
    } catch {
      continue;
    }
    for (const file of files) {
      const rel = relative(root, file).split(sep).join('/');
      if (rel.startsWith('scripts/check-no-randomness.')) continue; // the guard and its tests quote the patterns
      const allowed = ALLOW.some((a) => rel === a || (a.endsWith('/') && rel.startsWith(a)));
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        // `Math` on one line and `.random()` on the next is still one call.
        const next = lines[i + 1];
        const joined = next !== undefined && /^\s*\./.test(next) ? line + next.trim() : line;
        const direct = RANDOM_CALL.test(line) || RANDOM_CALL.test(joined);
        if (!allowed && direct) out.push(`${rel}:${i + 1}: random call outside allow-list`);
        else if (
          !allowed &&
          (EVASION.some((re) => re.test(code(line))) || EVASION.some((re) => re.test(code(joined))))
        )
          out.push(`${rel}:${i + 1}: indirect access to randomness outside allow-list`);
        if (FORBIDDEN_EXPORT.test(line))
          out.push(`${rel}:${i + 1}: exported symbol named draw/shuffle/pick/random`);
      });
    }
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const violations = findViolations(process.cwd());
  if (violations.length) {
    console.error(`P1 guard failed:\n${violations.join('\n')}`);
    process.exit(1);
  }
  console.log('P1 guard ok');
}
