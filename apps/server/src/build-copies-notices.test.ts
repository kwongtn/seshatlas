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
  // The fixed-star file (MM.4b) is credited with its sources and the SIMBAD acknowledgement.
  expect(text).toContain(
    'sefstars.txt (Astrodienst AG), compiled from S. Moshier, V. Abramov, D. Koch and the',
  );
  expect(text).toContain(
    'This research has made use of the SIMBAD database, operated at CDS, Strasbourg,',
  );
  expect(text).not.toContain(root); // no local paths in a file that ships
  // The outlined chart text is cut from Noto Sans (OFL 1.1, ADR-0074): the licence ships with it, in the notices file.
  expect(text).toMatch(/Noto Sans SC and Noto Sans TC outlines/);
  expect(text).toMatch(/SIL OPEN FONT LICENSE Version 1\.1/);
  expect(text).toMatch(/Copyright \(c\) 2014-2021 Adobe/);
});

it('the server bundle holds the outline data, which the image needs because it has no fonts', async () => {
  // Bundled code, not a copied folder, so nothing is missing from dist as the pack folders once were; the build must still reach it.
  const r = await build({
    stdin: {
      contents:
        "import { createOutliner } from '@seshatlas/core/chartviz/outlines'; console.log(createOutliner);",
      resolveDir: root,
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    logLevel: 'silent',
    outfile: join(root, 'scripts/outlines-probe.tmp.mjs'),
  });
  const code = r.outputFiles[0]?.text ?? '';
  expect(code).toContain('OUTLINE_MISSING_GLYPH');
  expect(code.length).toBeGreaterThan(300_000); // the path data is in it
});
