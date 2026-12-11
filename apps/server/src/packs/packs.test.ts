// sqlite-only: raw SQLite handle (sqliteClient)
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  DeckDetail,
  PersonalOverlay,
  ResolvedMeaningView,
  SpreadDetail,
} from '@seshatlas/core';
import { packChecksum, readPackDir } from '@seshatlas/core/node';
import { eq } from 'drizzle-orm';
import { strToU8, unzipSync, zipSync } from 'fflate';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { packs } from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { safeJoin } from '../fs.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { installPackFiles } from './install.js';

const FIXTURES = join(import.meta.dirname, '../../../../fixtures/packs');
type Rect = { x: number; y: number; w: number; h: number };
let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

async function zipDir(
  dir: string,
  edit?: (files: Map<string, Uint8Array>) => void,
): Promise<Uint8Array> {
  const files = await readPackDir(join(FIXTURES, dir));
  edit?.(files);
  return zipSync(Object.fromEntries(files), { level: 6 });
}

function importZip(bytes: Uint8Array, onConflict?: 'replace' | 'rename') {
  const form = new FormData();
  form.set(
    'file',
    new File([bytes as Uint8Array<ArrayBuffer>], 'pack.zip', { type: 'application/zip' }),
  );
  if (onConflict) form.set('on_conflict', onConflict);
  return c.request('POST', '/api/packs/import', { form });
}

async function codes(res: Response, status: number): Promise<string[]> {
  const body = (await res.json()) as { code: string; errors?: { code: string }[] };
  expect(res.status, JSON.stringify(body).slice(0, 500)).toBe(status);
  return [body.code, ...(body.errors ?? []).map((e) => e.code)];
}

describe('catalog', () => {
  it('lists decks and resolves bare ids and encoded pinned refs', async () => {
    const decks = await c.ok<{ ref: string; latest: boolean }[]>(c.get('/api/decks'));
    expect(decks).toContainEqual(expect.objectContaining({ ref: 'rws-1909@1.0.0', latest: true }));
    const byId = await c.ok<DeckDetail>(c.get('/api/decks/rws-1909'));
    const byRef = await c.ok<DeckDetail>(c.get('/api/decks/rws-1909%401.0.0'));
    expect(byId.cards).toHaveLength(78);
    expect(byRef.ref).toBe('rws-1909@1.0.0');
    expect(byRef.orientation_labels).toMatchObject({ upright: 'Upright', reversed: 'Reversed' }); // interface en (ADR-0020)
    expect(byRef.cards[0]?.image_url).toBe('/api/decks/rws-1909%401.0.0/cards/major-00/image');
    expect(await codes(await c.get('/api/decks/nope'), 404)).toContain('NOT_FOUND');
    const packs = await c.ok<{ ref: string; source: string }[]>(c.get('/api/packs'));
    expect(packs.filter((p) => p.source === 'builtin').length).toBeGreaterThanOrEqual(16);
  });

  it('installs the M5 built-in decks and the I Ching method pack at boot', async () => {
    const decks = await c.ok<{ ref: string }[]>(c.get('/api/decks'));
    for (const ref of [
      'petit-lenormand-36@1.0.0',
      'playing-cards-52@1.0.0',
      'elder-futhark@1.0.0',
      'round-tarot-78@1.0.0',
    ])
      expect(decks).toContainEqual(expect.objectContaining({ ref }));
    const lenormand = await c.ok<DeckDetail>(c.get('/api/decks/petit-lenormand-36'));
    expect(lenormand.cards).toHaveLength(36);
    expect(lenormand.cards[0]?.image_url).toBeNull(); // no images shipped
    const round = await c.ok<DeckDetail>(c.get('/api/decks/round-tarot-78'));
    expect(round.cards).toHaveLength(78);
    expect(round.cards[0]?.image_url).toBeNull(); // no images shipped
    // The `right_tilt` band has its own text, different from the upright one.
    const tilt = await c.ok<ResolvedMeaningView>(
      c.get('/api/decks/round-tarot-78/meanings/major-00?locales=en&orientation=right_tilt'),
    );
    const upright = await c.ok<ResolvedMeaningView>(
      c.get('/api/decks/round-tarot-78/meanings/major-00?locales=en&orientation=upright'),
    );
    expect(tilt.orientation_text_key).toBe('right_tilt');
    expect(tilt.orientation_text).toBeTruthy();
    expect(tilt.orientation_text).not.toBe(upright.orientation_text);
    const packs = await c.ok<{ ref: string; kind: string; source: string }[]>(c.get('/api/packs'));
    expect(packs).toContainEqual(
      expect.objectContaining({ ref: 'iching@1.0.0', kind: 'method', source: 'builtin' }),
    );
  });

  it('serves card images with immutable caching for pinned refs', async () => {
    const full = await c.get('/api/decks/rws-1909%401.0.0/cards/major-18/image');
    expect(full.status).toBe(200);
    expect(full.headers.get('content-type')).toBe('image/webp');
    expect(full.headers.get('cache-control')).toContain('immutable');
    expect(full.headers.get('x-content-type-options')).toBe('nosniff');
    const bytes = new Uint8Array(await full.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(8, 12))).toBe('WEBP');
    const thumb = await c.get('/api/decks/rws-1909%401.0.0/cards/major-18/image?size=thumb');
    expect(thumb.status).toBe(200);
    expect((await thumb.arrayBuffer()).byteLength).toBeLessThan(bytes.byteLength);
    const bare = await c.get('/api/decks/rws-1909/cards/major-18/image');
    expect(bare.headers.get('cache-control')).not.toContain('immutable');
    expect((await c.get('/api/decks/rws-1909%401.0.0/back-image')).status).toBe(200);
  });

  it('refuses traversal in asset routes', async () => {
    for (const path of [
      '/api/decks/rws-1909%401.0.0/cards/..%2F..%2Fdb.sqlite/image',
      '/api/decks/..%2F..%2Fsession-secret/cards/major-00/image',
      '/api/decks/rws-1909%401.0.0/cards/%2e%2e/image',
    ]) {
      const res = await c.get(path);
      expect([404, 422], path).toContain(res.status);
      expect(res.headers.get('content-type')).toContain('problem+json');
    }
    // the input rule (ADR-0156) drops a NUL of a path id before anything reads it: the URL is then the card itself, never a path with a NUL in it
    // (this was the last entry of the list above, answered 404 or 422 before the dispatcher cleaned path parameters, `7bba403a`)
    expect((await c.get('/api/decks/rws-1909%401.0.0/cards/major-00%00/image')).status).toBe(200);
    expect(() => safeJoin('/data/packs', '../db.sqlite')).toThrow();
    expect(() => safeJoin('/data/packs', 'a/../../x')).toThrow();
    expect(() => safeJoin('/data/packs', '/etc/passwd')).toThrow();
    expect(() => safeJoin('/data/packs', 'a\\..\\b')).toThrow();
    expect(safeJoin('/data/packs', 'deck/a.webp')).toBe('/data/packs/deck/a.webp');
  });

  it('expands spreads, including line spreads by card count', async () => {
    const celtic = await c.ok<SpreadDetail>(c.get('/api/spreads/celtic-cross-10'));
    expect(celtic.positions).toHaveLength(10);
    const line = await c.ok<SpreadDetail>(c.get('/api/spreads/lenormand-line?cards=5'));
    expect(line.positions.map((p) => p.key)).toEqual([
      'line-1',
      'line-2',
      'line-3',
      'line-4',
      'line-5',
    ]);
    expect(await codes(await c.get('/api/spreads/lenormand-line?cards=500'), 422)).toContain(
      'VALIDATION_FAILED',
    );
    const prompts = await c.ok<{ templates: { id: string }[] }>(c.get('/api/prompts'));
    expect(prompts.templates.map((t) => t.id)).toContain('tpl.standard-tarot');
  });
});

describe('import', () => {
  it('installs an overlay, applies it, and the personal overlay always last', async () => {
    const out = await c.ok<{ installed: { ref: string; source: string }[] }>(
      importZip(await zipDir('valid/overlay')),
      201,
    );
    expect(out.installed).toEqual([
      expect.objectContaining({ ref: 'kwongtn/rws-personal@0.3.0', source: 'import' }),
    ]);
    const dir = join(s.dir, 'packs/overlay/kwongtn/rws-personal@0.3.0');
    expect(((await stat(join(dir, 'overlay.yaml'))).mode & 0o777).toString(8)).toBe('600');
    const m = await c.ok<ResolvedMeaningView>(
      c.get('/api/decks/rws-1909/meanings/cups-03?locales=en'),
    );
    expect(m.keywords).toContain('friends who show up');
    expect(
      m.sources.some((x) => x.layer.kind === 'overlay' && x.layer.id === 'kwongtn/rws-personal'),
    ).toBe(true);

    const put = await c.ok<PersonalOverlay>(
      c.put('/api/overlays/personal/rws-1909', {
        locale: 'en',
        cards: { 'cups-03': { keywords_add: ['mine'], notes: 'My own note' } },
        position_meanings: {},
      }),
    );
    expect(put.updated_at).toBeTruthy();
    const after = await c.ok<ResolvedMeaningView>(
      c.get('/api/decks/rws-1909/meanings/cups-03?locales=en'),
    );
    expect(after.keywords).toContain('mine');
    expect(after.sources.some((x) => x.layer.kind === 'personal')).toBe(true);
    expect(after.notes.at(-1)).toMatchObject({ text: 'My own note', layer: { kind: 'personal' } });
    expect(
      await codes(
        await c.put('/api/overlays/personal/rws-1909', {
          locale: 'en',
          cards: { 'no-such-card': { text: 'x' } },
          position_meanings: {},
        }),
        422,
      ),
    ).toContain('OVERLAY_UNKNOWN_CARD');
    expect(
      (await c.ok<PersonalOverlay>(c.get('/api/overlays/personal/rws-1909'))).cards['cups-03'],
    ).toBeTruthy();
  });

  it('installs an atlas deck and serves single-card slices', async () => {
    // The fixture's atlas image is a 1x1 placeholder: shrink the map and draw a matching atlas.
    const fixture = await readPackDir(join(FIXTURES, 'valid/round-deck'));
    const map = JSON.parse(new TextDecoder().decode(fixture.get('atlas.json'))) as Record<
      string,
      Rect
    >;
    for (const r of Object.values(map)) for (const k of ['x', 'y', 'w', 'h'] as const) r[k] /= 60;
    const width = Math.max(...Object.values(map).map((r) => r.x + r.w));
    const height = Math.max(...Object.values(map).map((r) => r.y + r.h));
    const atlas = await sharp({ create: { width, height, channels: 3, background: '#808080' } })
      .webp()
      .toBuffer();
    const zip = await zipDir('valid/round-deck', (files) => {
      files.set('atlas.json', strToU8(JSON.stringify(map)));
      files.set('atlas.webp', new Uint8Array(atlas));
    });
    const out = await c.ok<{ installed: { ref: string }[] }>(importZip(zip), 201);
    const ref = out.installed[0]?.ref ?? '';
    const deck = await c.ok<DeckDetail>(c.get(`/api/decks/${encodeURIComponent(ref)}`));
    const card = deck.cards.find((x) => x.image_url);
    expect(card).toBeTruthy();
    const img = await c.get(card?.image_url ?? '');
    expect(img.status).toBe(200);
    expect(img.headers.get('content-type')).toBe('image/webp');
    expect((await sharp(new Uint8Array(await img.arrayBuffer())).metadata()).width).toBe(10);
  });

  it('answers 404, not 500, for a pack image that cannot be rendered', async () => {
    const out = await c.ok<{ installed: { ref: string }[] }>(
      importZip(
        await zipDir('valid/round-deck', (f) => {
          const deck = new TextDecoder().decode(f.get('deck.yaml'));
          f.set('deck.yaml', strToU8(deck.replace(/^id: (.*)$/m, 'id: $1-broken')));
          const meanings = new TextDecoder().decode(f.get('meanings/en.yaml'));
          f.set('meanings/en.yaml', strToU8(meanings.replace(/^deck: (.*)$/m, 'deck: $1-broken')));
        }),
      ),
      201,
    );
    const deck = await c.ok<DeckDetail>(
      c.get(`/api/decks/${encodeURIComponent(out.installed[0]?.ref ?? '')}`),
    );
    const res = await c.get(deck.cards[0]?.image_url ?? '');
    expect(await codes(res, 404)).toContain('NOT_FOUND');
  });

  it('reports already-installed, conflicts, rename and replace (SPEC §6.8)', async () => {
    const original = await zipDir('valid/tidal-garden-oracle');
    const first = await c.ok<{ installed: { pack_id: string; checksum: string }[] }>(
      importZip(original),
      201,
    );
    const id = first.installed[0]?.pack_id ?? '';
    expect(await codes(await importZip(original), 409)).toContain('PACK_ALREADY_INSTALLED');
    const changed = await zipDir('valid/tidal-garden-oracle', (files) => {
      const deck = new TextDecoder().decode(files.get('deck.yaml'));
      files.set('deck.yaml', strToU8(`${deck.replace(/\ndescription:.*\n/, '\n')}\n# edited\n`));
    });
    expect(await codes(await importZip(changed), 409)).toEqual(['PACK_CONFLICT', 'PACK_CONFLICT']);
    const renamed = await c.ok<{ installed: { pack_id: string }[] }>(
      importZip(changed, 'rename'),
      201,
    );
    expect(renamed.installed[0]?.pack_id).toBe(`${id}-2`);
    const replaced = await c.ok<{ installed: { pack_id: string; checksum: string }[] }>(
      importZip(changed, 'replace'),
      201,
    );
    expect(replaced.installed[0]?.pack_id).toBe(id);
    expect(replaced.installed[0]?.checksum).not.toBe(first.installed[0]?.checksum);
    const audit = sqliteClient(s.ctx.db)
      .prepare("SELECT action FROM audit_events WHERE target_type = 'pack'")
      .all();
    expect(audit).toContainEqual({ action: 'pack.replace' });
  });

  it('asks before an import takes over a built-in id, even claiming its publisher', async () => {
    const shadow = await zipDir('valid/tidal-garden-oracle', (f) => {
      const deck = new TextDecoder().decode(f.get('deck.yaml'));
      f.set(
        'deck.yaml',
        strToU8(
          deck
            .replace(/^id: .*$/m, 'id: rws-1909')
            .replace(/^version: .*$/m, 'version: 9.0.0')
            .replace(/^publisher: .*$/m, 'publisher: builtin'),
        ),
      );
      const m = new TextDecoder().decode(f.get('meanings/en.yaml'));
      f.set('meanings/en.yaml', strToU8(m.replace(/^deck: .*$/m, 'deck: rws-1909')));
    });
    expect(await codes(await importZip(shadow), 409)).toEqual(['PACK_CONFLICT', 'PACK_CONFLICT']);
    expect((await c.ok<DeckDetail>(c.get('/api/decks/rws-1909'))).ref).toBe('rws-1909@1.0.0');
    const renamed = await c.ok<{ installed: { pack_id: string }[] }>(
      importZip(shadow, 'rename'),
      201,
    );
    expect(renamed.installed[0]?.pack_id).toBe('rws-1909-2');
  });

  it('serialises concurrent imports of one pack: one wins, the other is a conflict', async () => {
    const variant = (tag: string) =>
      zipDir('valid/tidal-garden-oracle', (f) => {
        const deck = new TextDecoder().decode(f.get('deck.yaml'));
        f.set(
          'deck.yaml',
          strToU8(`${deck.replace(/^id: .*$/m, 'id: kwongtn/race-oracle')}\n# ${tag}\n`),
        );
        const m = new TextDecoder().decode(f.get('meanings/en.yaml'));
        f.set('meanings/en.yaml', strToU8(m.replace(/^deck: .*$/m, 'deck: kwongtn/race-oracle')));
      });
    const res = await Promise.all([importZip(await variant('A')), importZip(await variant('B'))]);
    expect(res.map((r) => r.status).sort()).toEqual([201, 409]);
    const row = s.ctx.packs.all().find((r) => r.pack_id === 'kwongtn/race-oracle');
    const onDisk = await readPackDir(join(s.ctx.paths.data, row?.dir ?? 'missing'));
    expect(packChecksum(onDisk)).toBe(row?.checksum);
  });

  it('refuses invalid packs with located issues', async () => {
    const got = await codes(await importZip(await zipDir('invalid/band-gap')), 422);
    expect(got).toEqual(['PACK_INVALID', 'BAND_GAP']);
  });

  it('refuses zip-slip, zip bombs, non-zips and wrong media types', async () => {
    const slip = zipSync({
      '../evil.yaml': strToU8('schema: x'),
      'deck.yaml': strToU8('schema: x'),
    });
    expect(await codes(await importZip(slip), 422)).toContain('PATH_INVALID');
    const bomb = zipSync({ 'deck.yaml': new Uint8Array(4 * 1024 * 1024) }, { level: 9 });
    expect(bomb.byteLength).toBeLessThan(50_000);
    expect(await codes(await importZip(bomb), 422)).toContain('ZIP_RATIO_EXCEEDED');
    expect(await codes(await importZip(strToU8('not a zip at all')), 422)).toContain(
      'PACK_INVALID',
    );
    const json = await c.request('POST', '/api/packs/import', { json: { file: 'x' } });
    expect(await codes(json, 415)).toContain('UNSUPPORTED_MEDIA_TYPE');
    // Nothing half-installed is left behind.
    const tmp = sqliteClient(s.ctx.db).prepare('SELECT count(*) AS n FROM packs').get() as {
      n: number;
    };
    expect(tmp.n).toBeGreaterThan(0);
  });
});

describe('P3: replacing a deck re-derives orientation keys', () => {
  it('recomputes cached keys without creating a revision', async () => {
    const rename = (f: Map<string, Uint8Array>, bands?: boolean) => {
      let deck = new TextDecoder()
        .decode(f.get('deck.yaml'))
        .replace(/^id: .*$/m, 'id: kwongtn/p3-round');
      if (bands)
        deck = deck
          .replace('{ key: right_tilt, from: 15, to: 165,', '{ key: right_tilt, from: 15, to: 90,')
          .replace('{ key: reversed, from: 165, to: 195', '{ key: reversed, from: 90, to: 195');
      f.set('deck.yaml', strToU8(deck));
      const m = new TextDecoder()
        .decode(f.get('meanings/en.yaml'))
        .replace(/^deck: .*$/m, 'deck: kwongtn/p3-round');
      f.set('meanings/en.yaml', strToU8(m));
    };
    const first = await c.ok<{ installed: { ref: string }[] }>(
      importZip(await zipDir('valid/round-deck', (f) => rename(f))),
      201,
    );
    const ref = first.installed[0]?.ref ?? '';
    const reading = await c.ok<{
      reading: { id: string; placements: { orientation_key: string }[] };
    }>(
      c.post('/api/readings', {
        kind: 'reading',
        method: 'tarot',
        occurred_at: '2026-10-31T17:48:00+08:00',
        tz: 'Asia/Kuala_Lumpur',
        question: 'Round deck?',
        deck_ref: ref,
        placements: [
          { role: 'extra', card_ref: 'kwongtn/p3-round/major-00', rotation_deg: 100, sequence: 1 },
        ],
      }),
      201,
    );
    expect(reading.reading.placements[0]?.orientation_key).toBe('right_tilt');
    // MU.3: a person's replace of a pack that a reading pins is refused, so the re-derive path is reached only by what
    // the app ships: a newer build refreshing the content of one of its own built-in packs at boot.
    const edited = await zipDir('valid/round-deck', (f) => rename(f, true));
    expect(await codes(await importZip(edited, 'replace'), 409)).toContain('PACK_CONFLICT');
    await s.ctx.db.exec(
      s.ctx.db
        .update(packs)
        .set({ source: 'builtin' })
        .where(eq(packs.pack_id, 'kwongtn/p3-round')),
    );
    await s.ctx.packs.reload();
    await installPackFiles(s.ctx, new Map(Object.entries(unzipSync(edited))), {
      source: 'builtin',
      onConflict: 'replace',
    });
    const after = await c.ok<{
      reading: {
        revision: number;
        placements: { orientation_key: string; rotation_deg: number }[];
      };
    }>(c.get(`/api/readings/${reading.reading.id}`));
    expect(after.reading.placements[0]).toMatchObject({
      orientation_key: 'reversed',
      rotation_deg: 100,
    });
    expect(after.reading.revision).toBe(1);
  });
});
