// The production image runs from `dist/`, where @seshatlas/packs resolves its folders next to the bundle:
// a pack folder the build script does not copy makes the server crash at boot (found in Docker after M5
// added `methods/`). Every folder the packs package exports must be in the build's copy list.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { decksDir, methodsDir, promptsDir, spreadsDir } from '@seshatlas/packs';
import { expect, it } from 'vitest';

it('the server build copies every built-in pack folder into dist', () => {
  const script = readFileSync(new URL('../../scripts/build.mjs', import.meta.url), 'utf8');
  for (const dir of [decksDir, spreadsDir, methodsDir, promptsDir])
    expect(script, `build.mjs must copy '${basename(dir)}'`).toContain(`'${basename(dir)}'`);
});
