// The glyph-set upload and the input rule (ADR-0156, after review R2): the manifest of a set is YAML a person wrote, so an escape in it
// spells a NUL or an unpaired surrogate once parsed. The licence the person acknowledged goes into an audit row (JSON) and the name and
// the licence are shown with the set. Portable: SQLite (`server`) and PostgreSQL 19 (`server-pg`), on the RAW rows.
import { GLYPH_KEYS, type GlyphSetList } from '@seshatlas/core';
import { zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { rowsOf } from '../test/raw.js';

const FFFD = '�';
const HONEST = 'pair \u{1F600} 灯塔 café';
const ESCAPE = /\\u(?:0000|d[89a-f][0-9a-f]{2})/i;

let srv: TestServer;
let admin: TestClient;
beforeAll(async () => {
  srv = await testServer();
  admin = srv.client;
  await admin.setup();
}, 60_000);
afterAll(() => srv.close());

const enc = (t: string) => new TextEncoder().encode(t);
const svg = (n: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 ${n}h10v1z"/></svg>`;
/** A set whose name and licence are YAML double-quoted scalars, so `\0` and `\ud800` are escapes in the file. */
const set = (id: string, name: string, licence: string) =>
  zipSync({
    'set.yaml': enc(
      [
        `id: ${id}`,
        `name: "${name}"`,
        'adapter: mesoamerican',
        'kind: tzolkin-day-signs',
        `licence: "${licence}"`,
        'monochrome: true',
        'glyphs:',
        ...GLYPH_KEYS.map((k) => `  ${k}: ${k}.svg`),
      ].join('\n'),
    ),
    ...Object.fromEntries(GLYPH_KEYS.map((k, i) => [`${k}.svg`, enc(svg(i))])),
  });
const install = (bytes: Uint8Array) => {
  const form = new FormData();
  form.set(
    'file',
    new File([bytes as Uint8Array<ArrayBuffer>], 'set.zip', { type: 'application/zip' }),
  );
  form.set('ack', 'true');
  return admin.request('POST', '/api/glyph-sets', { form });
};
const audit = async (id: string) =>
  (
    await rowsOf<{ details: string }>(
      srv.ctx.db,
      'SELECT details FROM audit_events WHERE target_type = ? AND target_id = ?',
      'glyph_set',
      id,
    )
  )[0]?.details;

describe('a glyph set whose manifest holds an escape of a NUL or an unpaired surrogate', () => {
  it('is installed with a clean licence in the audit row and a clean name in the list', async () => {
    const res = await install(set('nul-set', 'My\\0 signs\\ud800', 'a\\0b\\ud800c'));
    expect(res.status, await res.clone().text()).toBeLessThan(300);
    const details = await audit('nul-set');
    expect(details).toBeTypeOf('string');
    expect(details).not.toContain('\u0000');
    expect(details).not.toMatch(ESCAPE);
    expect(JSON.parse(details as string)).toMatchObject({ licence: `ab${FFFD}c` });
    const listed = (await admin.ok<GlyphSetList>(admin.get('/api/glyph-sets'))).items;
    expect(listed.find((s) => s.id === 'nul-set')).toMatchObject({ name: `My signs${FFFD}` });
  });

  it('keeps an honest name and licence as they were written', async () => {
    const res = await install(set('honest-set', HONEST, HONEST));
    expect(res.status, await res.clone().text()).toBeLessThan(300);
    expect(JSON.parse((await audit('honest-set')) as string)).toMatchObject({ licence: HONEST });
  });
});
