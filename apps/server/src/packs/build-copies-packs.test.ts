// The production image runs from `dist/`, where @seshatlas/packs resolves its folders next to the bundle:
// a pack folder the build script does not copy makes the server crash at boot (found in Docker after M5
// added `methods/`). Every folder the packs package exports must be in the build's copy list.
import { readdirSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { decksDir, guidesDir, methodsDir, promptsDir, spreadsDir } from '@seshatlas/packs';
import { expect, it } from 'vitest';

it('the server build copies every built-in pack folder into dist', () => {
  const script = readFileSync(new URL('../../scripts/build.mjs', import.meta.url), 'utf8');
  for (const dir of [decksDir, spreadsDir, methodsDir, promptsDir, guidesDir])
    expect(script, `build.mjs must copy '${basename(dir)}'`).toContain(`'${basename(dir)}'`);
});

it('the chart-style packs sit in the methods folder the build copies, each with its manifest and a palette or layout (ADR-0075)', () => {
  const styles = readdirSync(methodsDir).filter((d) => d.startsWith('chart-style-'));
  expect(styles.sort()).toEqual([
    'chart-style-default',
    'chart-style-high-contrast',
    'chart-style-print',
  ]);
  for (const id of styles) {
    const files = readdirSync(`${methodsDir}/${id}`);
    expect(files, id).toContain('method.yaml');
    expect(
      files.some((f) => f === 'palette.yaml' || f === 'layout.yaml'),
      id,
    ).toBe(true);
  }
  const script = readFileSync(new URL('../../scripts/build.mjs', import.meta.url), 'utf8');
  // `methods` is copied whole (recursive), so a new style folder needs no new line; this guards the recursion.
  expect(script).toMatch(/cp\(join\(packs, dir\), join\(dist, dir\), \{ recursive: true \}\)/);
});
