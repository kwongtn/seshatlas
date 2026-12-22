// A `rules` pack over the API (SPEC §6.6): imported like any pack, listed, and its data read back for the browser to match.
import { join } from 'node:path';
import { rulesOfMerged } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { strFromU8, strToU8, zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';

const FIXTURES = join(import.meta.dirname, '../../../../fixtures/packs');
let s: TestServer;
beforeAll(async () => {
  s = await testServer();
  await s.client.setup();
}, 60_000);
afterAll(() => s.close());

async function importPack(dir: string, version?: string) {
  const files = await readPackDir(join(FIXTURES, dir));
  files.delete('expect.json');
  const manifest = files.get('method.yaml');
  if (version && manifest)
    files.set('method.yaml', strToU8(strFromU8(manifest).replace('1.0.0', version)));
  const form = new FormData();
  const zip = zipSync(Object.fromEntries(files)) as Uint8Array<ArrayBuffer>;
  form.set('file', new File([zip], 'pack.zip', { type: 'application/zip' }));
  return s.client.request('POST', '/api/packs/import', { form });
}

type Listed = { ref: string; adapter: string; input_kind: string };
const listed = async () =>
  (await s.client.ok<{ items: Listed[] }>(s.client.get('/api/methods'))).items.filter(
    (m) => m.adapter === 'rules',
  );

describe('rules packs', () => {
  it('refuses the invalid fixtures', async () => {
    for (const name of [
      'unknown-key',
      'hexagram-65',
      'trigram-unknown',
      'empty-any',
      'too-deep',
      'input-kind',
      'duplicate-id',
      'label-long',
      'empty',
      'no-file',
    ]) {
      const res = await importPack(`invalid/rules-${name}`);
      expect(await res.json(), name).toMatchObject({ code: 'PACK_INVALID' });
    }
    expect(await listed()).toEqual([]);
  });

  it('imports, lists only the newest version and serves its rules', async () => {
    // Newest first, so "newest" is not "last installed".
    for (const version of ['1.1.0', '1.0.0'])
      expect((await importPack('valid/rules-example', version)).ok).toBe(true);
    expect(await listed()).toEqual([
      expect.objectContaining({ ref: 'rules-example@1.1.0', input_kind: 'none' }),
    ]);
    // The route merges a pack's files into `{ rules }`: `rulesOfMerged` reads that shape, as the web does.
    const { data } = await s.client.ok<{ data: Record<string, unknown> }>(
      s.client.get('/api/methods/rules-example/data'),
    );
    const rules = rulesOfMerged(data);
    expect(rules.map((r) => r.id)).toEqual([
      'career-nuclear-64-line-3',
      'example-two',
      'example-three',
      'example-four',
    ]);
  });
});
