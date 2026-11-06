// MIT, BSD and Apache-2.0 want their notice to travel with copies of the work. The server bundle holds iztro, lunar-typescript,
// dayjs, zod, hono and more; esbuild's legal comments keep none of their LICENSE files (M6.1 review N6). The build writes
// THIRD-PARTY-NOTICES.txt into dist from the files the bundle really contains; the image ships dist whole.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { expect, it } from 'vitest';
// @ts-expect-error plain .mjs build script
import { thirdPartyNotices } from '../scripts/notices.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');

it('the build writes the notices and the image ships dist whole', () => {
  expect(read('../scripts/build.mjs')).toMatch(/THIRD-PARTY-NOTICES\.txt/);
  expect(read('../../../deploy/Dockerfile')).toMatch(
    /cp -r \/src\/apps\/server\/dist \/out\/server/,
  );
});

it('the notices of a bundle that holds iztro and lunar-typescript carry their copyright and permission notices', async () => {
  const entry = join(root, 'scripts/notices-probe.tmp.mjs');
  const r = await build({
    stdin: {
      contents: "import 'iztro'; import 'lunar-typescript'; import 'astronomy-engine';",
      resolveDir: join(root, '../../packages/core'),
    },
    bundle: true,
    write: false,
    metafile: true,
    absWorkingDir: root,
    platform: 'node',
    format: 'esm',
    logLevel: 'silent',
    outfile: entry,
  });
  const text: string = thirdPartyNotices(Object.keys(r.metafile.inputs), root);
  for (const pkg of ['iztro@', 'lunar-typescript@', 'astronomy-engine@', 'dayjs@'])
    expect(text, pkg).toContain(pkg);
  expect(text).toMatch(/Permission is hereby granted, free of charge/);
  expect(text).toMatch(/Don Cross/); // astronomy-engine ships its notice in a header comment, not a file
  // The Swiss Ephemeris data files travel with their licence notice (ADR-0057).
  expect(text).toMatch(/Swiss Ephemeris data files/);
  expect(text).toMatch(/Swiss Ephemeris Professional License/);
  expect(text).not.toContain(root); // no local paths in a file that ships
});
