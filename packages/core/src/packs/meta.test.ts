// Guards that keep generated files, docs and the browser bundle honest.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { PACK_ISSUE_CODES } from './issues.js';
import { PATTERN_DESCRIPTIONS } from './schema.js';

const pkg = join(import.meta.dirname, '../..');
const repo = join(pkg, '../..');

test('types.generated.ts and validators.generated.ts match /schemas', () => {
  // Throws (exit 1) when stale: run `corepack pnpm --filter @seshatlas/core gen`.
  expect(() =>
    execFileSync(process.execPath, ['scripts/gen-types.mjs', '--check'], {
      cwd: pkg,
      stdio: 'pipe',
    }),
  ).not.toThrow();
}, 30_000);

test('every pattern in the pack schemas has a plain-language description', () => {
  const patterns = new Set<string>();
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node)) {
      if (k === 'pattern' && typeof v === 'string') patterns.add(v);
      else walk(v);
    }
  };
  for (const f of [
    'common',
    'deck',
    'meanings',
    'overlay',
    'spread',
    'method',
    'prompts',
    'guide',
    'guideterms',
    'guidebackground',
  ]) {
    walk(JSON.parse(readFileSync(join(repo, 'schemas', `${f}.v1.json`), 'utf8')));
  }
  expect([...patterns].filter((p) => !(p in PATTERN_DESCRIPTIONS))).toEqual([]);
});

describe('issue codes', () => {
  const codes = Object.keys(PACK_ISSUE_CODES);
  test('are UPPER_SNAKE', () => {
    for (const c of codes) expect(c).toMatch(/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/);
  });
  test('are all documented in packages/core/README.md', () => {
    const readme = readFileSync(join(pkg, 'README.md'), 'utf8');
    expect(codes.filter((c) => !readme.includes(`\`${c}\``))).toEqual([]);
  });
  test('are all exercised by a test or fixture', () => {
    const sources = [
      ...readdirSync(join(pkg, 'src/packs'))
        .filter((f) => f.endsWith('.test.ts') && f !== 'meta.test.ts')
        .map((f) => join(pkg, 'src/packs', f)),
      ...readdirSync(join(pkg, 'src/node'))
        .filter((f) => f.endsWith('.test.ts'))
        .map((f) => join(pkg, 'src/node', f)),
      ...readdirSync(join(repo, 'fixtures/packs/invalid')).map((d) =>
        join(repo, 'fixtures/packs/invalid', d, 'expect.json'),
      ),
    ];
    const text = sources.map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(codes.filter((c) => !text.includes(c))).toEqual([]);
  });
});

// The browser build must not pull Node built-ins: walk the static import graph of src/index.ts
// (everything except @seshatlas/core/node) and check every bare import.
test('the main entry is browser-safe', () => {
  const ALLOWED =
    /^(?:zod|uuid|yaml|fflate|lunar-typescript|astronomy-engine|iztro|semver\/(?:functions|ranges)\/[a-z-]+\.js|ajv-formats\/dist\/formats\.js|@noble\/hashes\/(?:sha2|utils)\.js)$/;
  const seen = new Set<string>();
  const bad: string[] = [];
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(
      /^\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|^\s*import\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/gm,
    )) {
      const spec = m[1] ?? m[2] ?? m[3] ?? '';
      if (spec.startsWith('.')) {
        const target = resolve(dirname(file), spec.replace(/\.js$/, '.ts'));
        if (existsSync(target) && statSync(target).isFile()) visit(target);
        else bad.push(`${file}: unresolved ${spec}`);
      } else if (!ALLOWED.test(spec)) bad.push(`${file.slice(pkg.length + 1)} imports ${spec}`);
    }
  };
  visit(join(pkg, 'src/index.ts'));
  expect(seen.has(join(pkg, 'src/node.ts'))).toBe(false);
  expect(bad).toEqual([]);
});
