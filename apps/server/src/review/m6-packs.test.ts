// sqlite-only: raw SQLite handle (sqliteClient)
// M6 independent review of pluggable method packs (ADR-0045): ids, collisions, the human-only choice, a gone pack.
import { access, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { BundleRender, ReadingDetail } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { ALL_SCOPES, localToken, rpc } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

const FIXTURES = join(import.meta.dirname, '../../../../fixtures/packs/valid');
let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

async function importAlt(id: string, version = '1.0.0', edit?: (hex: string) => string) {
  const files = await readPackDir(join(FIXTURES, 'iching-alt'));
  if (edit)
    files.set(
      'hexagrams.yaml',
      new TextEncoder().encode(edit(new TextDecoder().decode(files.get('hexagrams.yaml')))),
    );
  const yaml = new TextDecoder().decode(files.get('method.yaml'));
  files.set(
    'method.yaml',
    new TextEncoder().encode(
      yaml
        .replace('id: fixture/iching-alt', `id: ${id}`)
        .replace('version: 1.0.0', `version: ${version}`),
    ),
  );
  const form = new FormData();
  form.set(
    'file',
    new File([zipSync(Object.fromEntries(files)) as Uint8Array<ArrayBuffer>], 'p.zip', {
      type: 'application/zip',
    }),
  );
  return c.request('POST', '/api/packs/import', { form });
}
const cast = (over: Record<string, unknown> = {}) =>
  c.post(
    '/api/readings',
    threeCard({
      method: 'iching',
      deck_ref: null,
      spread_ref: 'iching-cast@1.0.0',
      placements: [],
      tags: [],
      question: 'Should I wait?',
      cast: { technique: 'three-coin', lines: [7, 7, 7, 7, 7, 7] },
      ...over,
    }),
  );

describe('pack ids', () => {
  it('refuses ids that are paths, and writes nothing outside the packs directory', async () => {
    const before = (await readdir(s.dir)).sort();
    for (const id of [
      '../../evil',
      'a/../b',
      '..',
      'fixture/../../x',
      'A/B',
      'x'.repeat(300),
      'fixture/%2e%2e',
      'fixture\\x',
    ]) {
      const r = await importAlt(id);
      expect([409, 415, 422], `${id.slice(0, 20)} ${r.status}`).toContain(r.status);
    }
    expect((await readdir(s.dir)).sort()).toEqual(before);
    await expect(access(join(s.dir, '..', 'evil'))).rejects.toThrow();
  });

  it('a method pack under the id of an installed deck does not touch the deck', async () => {
    const r = await importAlt('rws-1909');
    expect(r.status, await r.clone().text()).toBeLessThan(500);
    const deck = await c.get('/api/decks/rws-1909');
    expect(deck.status).toBe(200);
    expect(((await deck.json()) as { cards: unknown[] }).cards.length).toBe(78);
    const rd = await c.post('/api/readings', threeCard());
    expect(rd.status).toBe(201);
  });
});

describe('a second pack of the same adapter still passes the King Wen check', () => {
  it('refuses another numbering, swapped lines and a duplicate number (the built-in is untouched)', async () => {
    const swap = (hex: string) => hex.replace('number: 1\n', 'number: 99\n');
    const lines = (hex: string) =>
      hex.replace('lines: [1, 1, 1, 1, 1, 1]', 'lines: [0, 0, 0, 0, 0, 0]');
    const dup = (hex: string) => hex.replace('number: 2\n', 'number: 1\n');
    for (const [name, edit] of [
      ['number 99', swap],
      ['lines', lines],
      ['duplicate', dup],
    ] as const) {
      const r = await importAlt('fixture/hostile-numbering', '1.0.0', edit);
      expect(r.status, name).toBe(422);
    }
    const list = await c.ok<{ items: { id: string }[] }>(c.get('/api/methods'));
    expect(list.items.map((m) => m.id)).not.toContain('fixture/hostile-numbering');
  });
});

describe("the active pack is the person's choice only", () => {
  it('no MCP tool and no bearer token can change settings', async () => {
    const { token } = await localToken(c, { scopes: ALL_SCOPES });
    const tools = await rpc(s.app, token, 'tools/list');
    const listed = (tools.message?.result ?? {}) as { tools?: { name: string }[] };
    const names = (listed.tools ?? []).map((x) => x.name);
    expect(names.filter((n) => /setting|method|pack|prefer/i.test(n))).toEqual([]);
    const res = await s.app.request('/api/settings', {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        origin: 'http://localhost',
      },
      body: JSON.stringify({ method_packs: { active: { iching: 'fixture/iching-alt' } } }),
    });
    expect([401, 403]).toContain(res.status);
    const r2 = await rpc(s.app, token, 'tools/call', {
      name: 'set_active_method_pack',
      arguments: {},
    });
    const outcome = (r2.message?.result ?? {}) as { isError?: boolean };
    expect(r2.message?.error ?? outcome.isError).toBeTruthy();
  });

  it('an active pack that is not installed (a hostile or stale mirror) never breaks a reading or a bundle', async () => {
    const cur = await c.ok<{ id?: string }>(c.get('/api/settings'));
    expect(cur).toBeTruthy();
    const row = sqliteClient(s.ctx.db).prepare('SELECT data FROM settings').get() as {
      data: string;
    };
    const data = JSON.parse(row.data) as Record<string, unknown>;
    data.method_packs = { active: { iching: 'ghost/pack' } };
    sqliteClient(s.ctx.db).prepare('UPDATE settings SET data = ?').run(JSON.stringify(data));
    const made = await cast();
    expect(made.status, await made.clone().text()).toBe(201);
    const d = (await made.json()) as ReadingDetail;
    const got = await c.get(`/api/readings/${d.reading.id}`);
    expect(got.status).toBe(200);
    const b = await c.post(`/api/readings/${d.reading.id}/bundle-preview`, {});
    expect(b.status).toBe(200);
    expect(((await b.json()) as BundleRender).markdown).toContain('Heaven; the strong');
    const methods = await c.get('/api/methods');
    expect(methods.status).toBe(200);
  });
});
