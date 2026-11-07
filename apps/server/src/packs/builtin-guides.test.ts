// Built-in guides at boot (ADR-0082): they install through the same path as built-in decks and methods, as
// `source: builtin`, once, and an update arrives as a new version beside the old one. This file uses a copy of
// a fixture guide and the `roots` argument of `installBuiltins`, so it tests the mechanism, not the content of
// any shipped guide (that is `packages/packs/guides.test.ts` and the tarot glossary test of the server).
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { GuideList, GuideTermsView } from '@seshatlas/core';
import { guidesDir } from '@seshatlas/packs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { BUILTIN_ROOTS, installBuiltins } from './builtin.js';

let s: TestServer;
let c: TestClient;
let root: string;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  root = await mkdtemp(join(tmpdir(), 'seshatlas-builtin-guides-'));
  const dir = join(root, 'probe-guide');
  await mkdir(join(dir, 'terms'), { recursive: true });
  const fixture = join(import.meta.dirname, '../../../../fixtures/packs/valid/guide-terms');
  for (const file of ['guide.yaml', 'terms/en.yaml', 'terms/zh-CN.yaml']) {
    const text = (await readFile(join(fixture, file), 'utf8')).replaceAll(
      'tarot-terms',
      'probe-guide',
    );
    await writeFile(join(dir, file), text);
  }
}, 60_000);
afterAll(async () => {
  await s.close();
  await rm(root, { recursive: true, force: true });
});

const list = () => c.ok<GuideList>(c.get('/api/guides'));

describe('built-in guides', () => {
  it('the guides folder is one of the boot roots, last, and every folder in it installs as a built-in guide', async () => {
    expect(BUILTIN_ROOTS.at(-1)).toBe(guidesDir);
    const folders = (await readdir(guidesDir, { withFileTypes: true }))
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
    const built = (await list()).items.filter((g) => g.builtin);
    expect(built.map((g) => g.id).sort()).toEqual(folders.sort());
    for (const g of built) expect(g.source).toBe('builtin');
  });

  it('a second boot installs nothing new, and rows and files are left as they were', async () => {
    const rows = () =>
      s.ctx.packs.ofKind('guide').map((r) => [`${r.pack_id}@${r.version}`, r.checksum]);
    const before = rows();
    expect(await installBuiltins(s.ctx)).toEqual([]);
    expect(rows()).toEqual(before);
  });

  it('a folder of a new guide installs as source builtin and shows as builtin in the list and the scope view', async () => {
    expect(await installBuiltins(s.ctx, [root])).toEqual(['probe-guide@1.0.0']);
    const probe = (await list()).items.find((g) => g.id === 'probe-guide');
    expect(probe).toMatchObject({ builtin: true, source: 'builtin', version: '1.0.0' });
    expect(await installBuiltins(s.ctx, [root])).toEqual([]); // idempotent
  });

  it('a new version installs beside the old one and becomes the latest; the old files stay', async () => {
    const file = join(root, 'probe-guide', 'guide.yaml');
    await writeFile(
      file,
      (await readFile(file, 'utf8')).replace('version: 1.0.0', 'version: 1.1.0'),
    );
    expect(await installBuiltins(s.ctx, [root])).toEqual(['probe-guide@1.1.0']);
    const probe = (await list()).items.find((g) => g.id === 'probe-guide');
    expect(probe).toMatchObject({ version: '1.1.0', builtin: true, latest: true });
    expect(s.ctx.packs.ofKind('guide').filter((r) => r.pack_id === 'probe-guide')).toHaveLength(2);
    expect((await c.get('/api/guides/probe-guide/1.0.0/terms/en')).status).toBe(200);
  });

  it('changed content under the same version replaces the installed built-in at the next boot', async () => {
    const file = join(root, 'probe-guide', 'terms', 'en.yaml');
    await writeFile(file, (await readFile(file, 'utf8')).replace('"Arcana"', '"Arcana, reworded"'));
    expect(await installBuiltins(s.ctx, [root])).toEqual(['probe-guide@1.1.0']);
    const terms = await c.ok<GuideTermsView>(c.get('/api/guides/probe-guide/1.1.0/terms/en'));
    expect(terms.terms['tarot:arcana']?.term).toBe('Arcana, reworded');
    expect(s.ctx.packs.ofKind('guide').filter((r) => r.pack_id === 'probe-guide')).toHaveLength(2);
  });
});
