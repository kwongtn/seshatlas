// Usage: corepack pnpm --filter @seshatlas/scripts generate:chart-packs
// Writes packages/packs/methods/{ziwei-default,bazi-default}/*.yaml from iztro and lunar-typescript. Deterministic:
// no clock, no randomness.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { baziFiles } from './bazi';
import { ziweiFiles } from './ziwei';

const OUT = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'packages',
  'packs',
  'methods',
);

for (const [dir, files] of [
  ['ziwei-default', ziweiFiles()],
  ['bazi-default', baziFiles()],
] as const) {
  for (const [name, text] of Object.entries(files)) {
    const path = join(OUT, dir, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text);
  }
}
