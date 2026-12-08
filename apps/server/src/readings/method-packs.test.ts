// sqlite-only: raw SQLite handle (sqliteClient)
// Several method packs per adapter (ADR-0045): they coexist, the person picks the active one, a reading
// remembers the pack that displayed it, and switching never changes what an old reading shows. Everything
// here is typed in by the test; nothing draws, casts or interprets (P1, P2).
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BundleRender, ReadingDetail } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { eq } from 'drizzle-orm';
import { zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { packs } from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { exportMirror } from '../mirror/export.js';
import { importMirror } from '../mirror/import.js';
import { installPackFiles } from '../packs/install.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

const FIXTURES = join(import.meta.dirname, '../../../../fixtures/packs/valid');
const ALT = 'fixture/iching-alt';
const ALT_REF = `${ALT}@1.0.0`;

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const importDir = async (dir: string, edit?: (files: Map<string, Uint8Array>) => void) => {
  const files = await readPackDir(join(FIXTURES, dir));
  edit?.(files);
  const form = new FormData();
  form.set(
    'file',
    new File([zipSync(Object.fromEntries(files)) as Uint8Array<ArrayBuffer>], 'p.zip', {
      type: 'application/zip',
    }),
  );
  return c.request('POST', '/api/packs/import', { form });
};
const text = (files: Map<string, Uint8Array>, path: string, edit: (t: string) => string) =>
  files.set(path, new TextEncoder().encode(edit(new TextDecoder().decode(files.get(path)))));

const iching = (lines: number[], over: Record<string, unknown> = {}) =>
  threeCard({
    method: 'iching',
    deck_ref: null,
    spread_ref: 'iching-cast@1.0.0',
    placements: [],
    tags: [],
    question: 'Should I wait?',
    cast: { technique: 'three-coin', lines },
    ...over,
  });
const cast = (lines: number[], over: Record<string, unknown> = {}) =>
  c.ok<ReadingDetail>(c.post('/api/readings', iching(lines, over)), 201);
const view = (id: string) => c.ok<ReadingDetail>(c.get(`/api/readings/${id}`));
const primary = (d: ReadingDetail) =>
  (d.facts as unknown as { primary: { name: { en: string } } }).primary.name.en;
const choose = async (id: string | null) => {
  const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  for (const k of ['updated_at', 'ics_feed_url', 'providers']) delete cur[k];
  return c.put('/api/settings', {
    ...cur,
    method_packs: id ? { active: { iching: id } } : { active: {} },
  });
};
const ids = async (q: string) =>
  (
    await c.ok<{ items: { id: string }[] }>(c.get(`/api/readings?q=${encodeURIComponent(q)}`))
  ).items.map((r) => r.id);
const dataEtag = async (ref: string) => {
  const res = await c.get(`/api/methods/${encodeURIComponent(ref)}/data`);
  expect(res.status).toBe(200);
  return res.headers.get('etag') ?? '';
};

let oldReading: ReadingDetail;
let newReading: ReadingDetail;

describe('several I Ching packs', () => {
  it('coexist: an imported pack under its own id replaces nothing, and the built-in stays the default', async () => {
    oldReading = await cast([7, 7, 7, 7, 7, 7]);
    expect((await importDir('iching-alt')).status).toBe(201);
    const list = await c.ok<{
      items: { id: string; adapter: string; active: boolean; default: boolean }[];
    }>(c.get('/api/methods'));
    // The chart-data packs (ziwei, bazi, western-astrology) are built in too: this is about the I Ching.
    expect(
      list.items.filter((m) => m.adapter === 'iching').map((m) => [m.id, m.active, m.default]),
    ).toEqual([
      [ALT, false, false],
      ['iching', true, true],
    ]);
    // Nothing changed for anyone: new readings still use the built-in.
    expect((await cast([7, 7, 7, 7, 7, 7])).reading.method_pack).toBe('iching@1.0.0');
  });

  it('refuses a pack whose table fails the adapter check, with a clear message', async () => {
    const res = await importDir('iching-alt', (files) => {
      text(files, 'method.yaml', (t) => t.replace(ALT, 'fixture/iching-bad'));
      text(files, 'hexagrams.yaml', (t) => t.replace('  - number: 2\n', '  - number: 3\n'));
    });
    const body = (await res.json()) as {
      code: string;
      errors?: { code: string; detail: string }[];
    };
    expect([res.status, body.code]).toEqual([422, 'PACK_INVALID']);
    expect(body.errors?.some((e) => e.code === 'SCHEMA' && e.detail.length > 10)).toBe(true);
    const list = await c.ok<{ items: { id: string }[] }>(c.get('/api/methods'));
    expect(list.items.map((m) => m.id)).not.toContain('fixture/iching-bad');
  });

  it('the active pack is the person’s own choice, checked against what is installed', async () => {
    for (const bad of ['fixture/nothing', 'rws-1909']) {
      const res = await choose(bad);
      const body = (await res.json()) as {
        code: string;
        errors?: { code: string; pointer: string }[];
      };
      expect([res.status, body.code, body.errors?.[0]?.code, body.errors?.[0]?.pointer]).toEqual([
        422,
        'VALIDATION_FAILED',
        'METHOD_PACK_UNKNOWN',
        '/body/method_packs/active/iching',
      ]);
    }
    const ok = await choose(ALT);
    expect(ok.status).toBe(200);
    const list = await c.ok<{ items: { id: string; adapter: string; active: boolean }[] }>(
      c.get('/api/methods'),
    );
    expect(list.items.filter((m) => m.adapter === 'iching').map((m) => [m.id, m.active])).toEqual([
      [ALT, true],
      ['iching', false],
    ]);
  });

  it('a new reading records the active pack and shows its names; the old one keeps its own', async () => {
    newReading = await cast([7, 7, 7, 7, 7, 7]);
    expect(newReading.reading.method_pack).toBe(ALT_REF);
    expect(newReading.method_pack).toMatchObject({
      recorded: ALT_REF,
      shown: ALT_REF,
      substituted: false,
    });
    expect(primary(newReading)).toBe('Alt gloss 1');

    const old = await view(oldReading.reading.id);
    expect(old.reading.method_pack).toBe('iching@1.0.0');
    expect(old.method_pack).toMatchObject({ shown: 'iching@1.0.0', substituted: false });
    expect(primary(old)).toBe('Heaven; the strong');
  });

  it('bundles follow the recorded pack', async () => {
    const facts = async (id: string) =>
      (await c.ok<BundleRender>(c.post(`/api/readings/${id}/bundle-preview`, {}))).markdown;
    expect(await facts(newReading.reading.id)).toContain('Alt gloss 1');
    const old = await facts(oldReading.reading.id);
    expect(old).toContain('Heaven; the strong');
    expect(old).not.toContain('Alt gloss');
  });

  it('search text comes from the recorded pack, so switching corrupts nothing', async () => {
    expect(await ids('Alt gloss')).toEqual([newReading.reading.id]);
    expect(await ids('Heaven')).toContain(oldReading.reading.id);
    expect(await ids('Heaven')).not.toContain(newReading.reading.id);
    await choose(null);
    expect(await ids('Alt gloss')).toEqual([newReading.reading.id]);
    expect(primary(await view(newReading.reading.id))).toBe('Alt gloss 1');
    expect(primary(await view(oldReading.reading.id))).toBe('Heaven; the strong');
    await choose(ALT);
  });

  it('editing a reading keeps its recorded pack, even while another is active', async () => {
    await choose(null);
    const cur = await view(oldReading.reading.id);
    await choose(ALT);
    await c.ok(
      c.patch(`/api/readings/${oldReading.reading.id}`, {
        expected_revision: cur.reading.revision,
        question: 'Reworded question',
      }),
    );
    const after = await view(oldReading.reading.id);
    expect(after.reading.method_pack).toBe('iching@1.0.0');
    expect(primary(after)).toBe('Heaven; the strong');
  });

  it('refuses a method_pack that is not an installed pack of the reading’s method', async () => {
    for (const bad of [{ method_pack: 'fixture/nothing@1.0.0' }, { method_pack: 'iching@9.9.9' }]) {
      const res = await c.post('/api/readings', iching([7, 7, 7, 7, 7, 7], bad));
      const body = (await res.json()) as {
        code: string;
        errors?: { code: string; pointer: string }[];
      };
      expect([res.status, body.code, body.errors?.[0]?.code]).toEqual([
        422,
        'READING_INVALID',
        'METHOD_PACK_UNKNOWN',
      ]);
    }
    const tarot = await c.post(
      '/api/readings',
      threeCard({ tags: [], method_pack: 'iching@1.0.0' }),
    );
    expect(tarot.status).toBe(422);
    // A card reading records none; naming the pack the form showed is accepted for a cast.
    expect(
      (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard({ tags: [] })), 201)).reading
        .method_pack,
    ).toBeNull();
    const named = await cast([8, 8, 8, 8, 8, 8], { method_pack: 'iching@1.0.0' });
    expect([named.reading.method_pack, primary(named)]).toEqual([
      'iching@1.0.0',
      'Earth; the yielding',
    ]);
  });

  it('a recorded pack that is not installed is shown with the active one and says so', async () => {
    sqliteClient(s.ctx.db)
      .prepare('UPDATE readings SET method_pack = ? WHERE id = ?')
      .run('gone/pack@1.0.0', newReading.reading.id);
    const d = await view(newReading.reading.id);
    expect(d.method_pack).toEqual({
      recorded: 'gone/pack@1.0.0',
      shown: ALT_REF,
      shown_name: 'I Ching, alternative glosses',
      substituted: true,
    });
    expect(primary(d)).toBe('Alt gloss 1');
    sqliteClient(s.ctx.db)
      .prepare('UPDATE readings SET method_pack = ? WHERE id = ?')
      .run(ALT_REF, newReading.reading.id);
  });

  it('a reading saved before packs were recorded shows with the default, never the active pack', async () => {
    sqliteClient(s.ctx.db)
      .prepare('UPDATE readings SET method_pack = NULL WHERE id = ?')
      .run(oldReading.reading.id);
    const d = await view(oldReading.reading.id);
    expect(d.method_pack).toMatchObject({
      recorded: null,
      shown: 'iching@1.0.0',
      substituted: false,
    });
    expect(primary(d)).toBe('Heaven; the strong');
    sqliteClient(s.ctx.db)
      .prepare('UPDATE readings SET method_pack = ? WHERE id = ?')
      .run('iching@1.0.0', oldReading.reading.id);
  });

  it('each pack has its own validator: the data route is per pack and a tag never matches another pack', async () => {
    const [a, b] = [await dataEtag('iching@1.0.0'), await dataEtag(ALT_REF)];
    expect(a).not.toBe(b);
    expect(a).toContain('iching@1.0.0');
    expect(b).toContain(ALT_REF);
    const cross = await c.get(`/api/methods/${encodeURIComponent(ALT_REF)}/data`, {
      headers: { 'if-none-match': a },
    });
    expect(cross.status).toBe(200);
    const same = await c.get(`/api/methods/${encodeURIComponent(ALT_REF)}/data`, {
      headers: { 'if-none-match': b },
    });
    expect(same.status).toBe(304);
    const bare = await c.get(`/api/methods/${encodeURIComponent(ALT)}/data`);
    expect(((await bare.json()) as { ref: string }).ref).toBe(ALT_REF);
  });

  it('the mirror carries the pack; an older mirror without it still imports', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-m6-mirror-'));
    const t = await testServer();
    try {
      await exportMirror(s.ctx, dir);
      await importMirror(t.ctx, dir);
      const row = (id: string) =>
        sqliteClient(t.ctx.db).prepare('SELECT method_pack FROM readings WHERE id = ?').get(id) as
          | { method_pack: string | null }
          | undefined;
      expect(row(newReading.reading.id)?.method_pack).toBe(ALT_REF);
      expect(row(oldReading.reading.id)?.method_pack).toBe('iching@1.0.0');
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
    }
  }, 60_000);

  it('replacing or updating a pack rebuilds the search text of the readings it serves', async () => {
    // Same id and version, other glosses, "replace": the reading recorded with it is found by the new name only.
    const res = await importDir('iching-alt', (files) =>
      text(files, 'hexagrams.yaml', (t) => t.replaceAll('Alt gloss', 'Second gloss')),
    );
    expect(res.status).toBe(409);
    const files = await readPackDir(join(FIXTURES, 'iching-alt'));
    text(files, 'hexagrams.yaml', (t) => t.replaceAll('Alt gloss', 'Second gloss'));
    // MU.3: a person's replace of a pack a reading pins is refused; only a newer build refreshing its own built-in
    // content reaches the rebuild, so the pack is marked as shipped with the app for this step.
    await expect(
      installPackFiles(s.ctx, files, { source: 'import', onConflict: 'replace' }),
    ).rejects.toMatchObject({ code: 'PACK_CONFLICT' });
    await s.ctx.db.exec(
      s.ctx.db.update(packs).set({ source: 'builtin' }).where(eq(packs.pack_id, ALT)),
    );
    await s.ctx.packs.reload();
    await installPackFiles(s.ctx, files, { source: 'builtin', onConflict: 'replace' });
    await s.ctx.db.exec(
      s.ctx.db.update(packs).set({ source: 'import' }).where(eq(packs.pack_id, ALT)),
    );
    await s.ctx.packs.reload();
    expect(await ids('Second gloss')).toEqual([newReading.reading.id]);
    expect(await ids('Alt gloss')).toEqual([]);
    expect(primary(await view(newReading.reading.id))).toBe('Second gloss 1');
    // The known M5 gap: replacing the built-in `iching` itself rebuilds the readings that use it too.
    const builtin = await readPackDir(join(FIXTURES, 'iching-alt'));
    text(builtin, 'method.yaml', (t) =>
      t.replace(ALT, 'iching').replace('publisher: fixture\n', 'publisher: builtin\n'),
    );
    text(builtin, 'hexagrams.yaml', (t) => t.replaceAll('Alt gloss', 'Renamed gloss'));
    await expect(
      installPackFiles(s.ctx, builtin, { source: 'import', onConflict: 'replace' }),
    ).rejects.toMatchObject({ code: 'PACK_CONFLICT' });
    await installPackFiles(s.ctx, builtin, { source: 'builtin', onConflict: 'replace' });
    expect(await ids('Renamed gloss')).toContain(oldReading.reading.id);
    expect(await ids('Heaven')).not.toContain(oldReading.reading.id);
    // A newer version of the alt pack changes nothing for readings recorded with 1.0.0.
    const v2 = await readPackDir(join(FIXTURES, 'iching-alt'));
    text(v2, 'method.yaml', (t) => t.replace('version: 1.0.0', 'version: 1.1.0'));
    text(v2, 'hexagrams.yaml', (t) => t.replaceAll('Alt gloss', 'Third gloss'));
    await installPackFiles(s.ctx, v2, { source: 'import', onConflict: undefined });
    expect(primary(await view(newReading.reading.id))).toBe('Second gloss 1');
    expect((await cast([7, 7, 7, 7, 7, 7])).reading.method_pack).toBe(`${ALT}@1.1.0`);
  });
});

describe('several decks of one system', () => {
  it('a second Lenormand deck coexists with the built-in one and serves a reading', async () => {
    expect((await importDir('kipper-mini')).status).toBe(201);
    const decks = await c.ok<{ id: string; system: string; enabled: boolean }[]>(
      c.get('/api/decks'),
    );
    expect(
      decks
        .filter((d) => d.system === 'lenormand')
        .map((d) => d.id)
        .sort(),
    ).toEqual(['fixture/kipper-mini', 'petit-lenormand-36']);
    const placements = ['r1c1', 'r1c2', 'r1c3', 'r2c1'].map((position_key, i) => ({
      role: 'position',
      position_key,
      card_ref: `fixture/kipper-mini/0${i + 1}`,
      sequence: i + 1,
    }));
    const r = await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({
          method: 'lenormand',
          deck_ref: 'fixture/kipper-mini@1.0.0',
          spread_ref: 'lenormand-box-9@1.0.0',
          placements,
          tags: [],
        }),
      ),
      201,
    );
    expect(r.deck).toMatchObject({ ref: 'fixture/kipper-mini@1.0.0', installed: true });
    expect(r.placements.map((p) => p.card?.name)).toEqual(['Rider', 'Clover', 'Ship', 'House']);
    // The built-in deck is untouched and still serves its own readings.
    const builtin = await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({
          method: 'lenormand',
          deck_ref: 'petit-lenormand-36@1.0.0',
          spread_ref: 'lenormand-box-9@1.0.0',
          placements: placements.map((p, i) => ({
            ...p,
            card_ref: `petit-lenormand-36/0${i + 1}`,
          })),
          tags: [],
        }),
      ),
      201,
    );
    expect(builtin.deck?.ref).toBe('petit-lenormand-36@1.0.0');
  });
});
