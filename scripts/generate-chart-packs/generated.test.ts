// The committed chart-data packs are exactly what the generator writes (so they cannot drift from iztro and lunar-typescript).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { baziFiles } from './bazi';
import { ziweiFiles } from './ziwei';

const OUT = join(import.meta.dirname, '..', '..', 'packages', 'packs', 'methods');

test.each([
  ['ziwei-default', ziweiFiles],
  ['bazi-default', baziFiles],
] as const)('%s matches the generator', (dir, files) => {
  for (const [name, text] of Object.entries(files()))
    expect(readFileSync(join(OUT, dir, name), 'utf8'), `${dir}/${name}`).toBe(text);
});
