// The pack import and the input rule (ADR-0156, after review R2): a pack is a zip that a person hands in, and its manifest and the
// text it carries are stored as JSON in `packs.manifest` and `packs.loaded`. An escape in the YAML or JSON of the pack spells a NUL or
// an unpaired surrogate only once parsed, so no cleaner at the request boundary sees it. Portable: SQLite (`server`) and PostgreSQL 19
// (`server-pg`), on the RAW stored JSON text.
import { strToU8, zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { rowsOf } from '../test/raw.js';

const FFFD = '�';
const ESCAPE = /\\u(?:0000|d[89a-f][0-9a-f]{2})/i;
const HONEST = 'pair \u{1F600} 灯塔 café';

let srv: TestServer;
let c: TestClient;
beforeAll(async () => {
  srv = await testServer();
  c = srv.client;
  await c.setup();
}, 60_000);
afterAll(() => srv.close());

/** A prompts pack whose title and body are YAML double-quoted scalars, so `\0` and `\ud800` are escapes in the file. */
const promptsPack = (id: string, title: string, body: string) =>
  zipSync({
    'prompts.yaml': strToU8(
      [
        'schema: seshatlas/prompts/v1',
        `id: ${id}`,
        'version: 1.0.0',
        'name: { en: "Fixture prompt blocks" }',
        'license: { spdx: "CC0-1.0" }',
        'blocks:',
        '  - id: persona.reflective-reader',
        '    category: persona',
        `    title: { en: "${title}" }`,
        `    body: "${body}"`,
        'templates:',
        '  - id: tpl.standard-tarot',
        '    version: 1',
        '    name: { en: "Standard tarot reading" }',
        '    blocks: [persona.reflective-reader]',
        '    defaults:',
        '      toggles: {}',
        '      variant: full',
        '',
      ].join('\n'),
    ),
  });

const install = (bytes: Uint8Array) => {
  const form = new FormData();
  form.set(
    'file',
    new File([bytes as Uint8Array<ArrayBuffer>], 'pack.zip', { type: 'application/zip' }),
  );
  return c.request('POST', '/api/packs/import', { form });
};
const stored = async (id: string) =>
  (
    await rowsOf<{ manifest: string; loaded: string }>(
      srv.ctx.db,
      'SELECT manifest, loaded FROM packs WHERE pack_id = ?',
      id,
    )
  )[0];

describe('a pack whose text holds an escape of a NUL or an unpaired surrogate', () => {
  it('is installed clean: the manifest and the loaded form hold the repaired text', async () => {
    const res = await install(promptsPack('nul-prompts', 'a\\0b\\ud800c', 'x\\0y\\udc00z'));
    expect(res.status, await res.clone().text()).toBeLessThan(300);
    const row = await stored('nul-prompts');
    expect(row, 'the pack is installed').toBeDefined();
    for (const json of [row?.manifest, row?.loaded]) {
      expect(json).toBeTypeOf('string');
      expect(json).not.toMatch(ESCAPE);
      expect(json).not.toContain('\u0000');
      expect(json).toContain(`ab${FFFD}c`);
      expect(json).toContain(`xy${FFFD}z`);
    }
  });

  it('keeps an honest title as it was written', async () => {
    const res = await install(promptsPack('honest-prompts', HONEST, 'plain'));
    expect(res.status, await res.clone().text()).toBeLessThan(300);
    expect((await stored('honest-prompts'))?.manifest).toContain(HONEST);
  });
});
