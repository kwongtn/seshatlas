// AGPL section 13 needs the licence text next to the running server. The image runs from `dist/`, so the
// build script must copy LICENSE there (like it copies the packs), and the Dockerfile must ship it too.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');

it('the server build copies LICENSE into dist and the image ships it', () => {
  expect(read('../scripts/build.mjs')).toMatch(
    /cp\(join\(root, '\.\.\/\.\.\/LICENSE'\), join\(dist, 'LICENSE'\)\)/,
  );
  const dockerfile = read('../../../deploy/Dockerfile');
  expect(dockerfile).toContain('/app/LICENSE');
  expect(dockerfile).toContain('org.opencontainers.image.licenses="AGPL-3.0-or-later"');
  expect(dockerfile).toContain('org.opencontainers.image.source=');
});
