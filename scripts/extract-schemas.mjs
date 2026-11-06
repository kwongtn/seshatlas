#!/usr/bin/env node
// Writes the normative JSON Schemas of SPEC.md Appendix A to schemas/ (ADR-0002).
// `--check` fails when schemas/ differs from the spec instead of writing.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const spec = readFileSync('SPEC.md', 'utf8');
const re = /^### A\.\d+ `([a-z0-9.]+\.json)`[^\n]*\n+```json\n([\s\S]*?)\n```/gm;
const check = process.argv.includes('--check');
let count = 0;
let stale = 0;
mkdirSync('schemas', { recursive: true });
for (const m of spec.matchAll(re)) {
  const [, name, body] = m;
  const text = `${JSON.stringify(JSON.parse(body), null, 2)}\n`;
  const path = join('schemas', name);
  count++;
  if (check) {
    if (!existsSync(path) || readFileSync(path, 'utf8') !== text) {
      console.error(`stale: ${path}`);
      stale++;
    }
  } else writeFileSync(path, text);
}
if (count === 0) throw new Error('no Appendix A schemas found in SPEC.md');
if (stale) process.exit(1);
console.log(`${check ? 'checked' : 'wrote'} ${count} schemas`);
