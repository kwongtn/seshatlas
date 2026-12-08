// sqlite-only: raw SQLite handle (sqliteClient)
// Packs that are not shared (SPEC 14.3, ADR-0135): the mirror leaves out the files of a deck whose `share_pack` is false and of a diagram
// pack that is `share_pack: false`, carries a `personal` credit or no longer parses; it writes `NOT-SHARED.yaml` in their place, marks the
// entry `shared: false`, and the importer installs nothing for such an entry and names it. The backup keeps every pack.
import { execFile } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { ReadingDetail } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { strFromU8, strToU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { backup } from '../backup/backup.js';
import { exampleCopy, install } from '../context/diagram-export-fixture.js';
import { placements, readings } from '../db/schema.js';
import { installPackFiles } from '../packs/install.js';
import { type TestServer, testServer, threeCard } from '../test/harness.js';
import { exportMirror } from './export.js';
import { fromYaml, toYaml } from './format.js';
import { importMirror } from './import.js';
import { NOT_SHARED_FILE, packIsShared } from './shared.js';
import { textOf, tree } from './testing.js';
import { sqliteClient } from '../db/sqlite.js';

const run = promisify(execFile);
const PACKS = join(import.meta.dirname, '../../../../packages/packs');

/** A built-in pack's files under another id, with `edit` applied to each text file. */
async function copyOf(
  dir: string,
  edit: (name: string, text: string) => string,
): Promise<Map<string, Uint8Array>> {
  const out = new Map<string, Uint8Array>();
  for (const [name, bytes] of await readPackDir(join(PACKS, dir)))
    out.set(name, strToU8(edit(name, new TextDecoder().decode(bytes))));
  return out;
}

/** A deck (the small Elder Futhark one, no images) with the given id and `share_pack`, and the canary in its description and its notes. */
const deckPack = (id: string, sharePack: boolean, canary: string) =>
  copyOf('decks/elder-futhark', (name, text) =>
    name === 'deck.yaml'
      ? text
          .replace('id: elder-futhark', `id: ${id}`)
          .replace('share_pack: true', `share_pack: ${sharePack}`)
          .replace('publisher: builtin', 'publisher: Test publisher\nauthors: [ Test author ]')
          .replace('description: { en: "', `description: { en: "${canary} `)
      : name === 'meanings/en.yaml'
        ? text.replace('deck: elder-futhark', `deck: ${id}`)
        : name === 'ATTRIBUTION.md'
          ? `${text}\n${canary}\n`
          : text,
  );

/** A guide pack with `share_pack: false`: another kind, so it is still copied (SPEC 14.3 names decks and diagram packs only). */
const guidePack = (id: string, canary: string) =>
  copyOf('guides/tarot-glossary', (name, text) =>
    name === 'guide.yaml'
      ? text
          .replace('id: tarot-glossary', `id: ${id}`)
          .replace('version: 1.2.0', 'version: 1.0.0')
          .replace('publisher: builtin', 'publisher: builtin\nexport_policy: { share_pack: false }')
      : name === 'ATTRIBUTION.md'
        ? `${text}\n${canary}\n`
        : text.replace('guide: tarot-glossary', `guide: ${id}`),
  );

/** A copy of an example diagram pack under another id, the canary in its description and its notes. */
const diagramPack = (
  dir: string,
  from: string,
  to: string,
  canary: string,
  edit: (name: string, text: string) => string = (_n, t) => t,
) =>
  exampleCopy(dir, from, to, (name, text) =>
    name === 'ATTRIBUTION.md'
      ? `${text}\n${canary}\n`
      : name === 'method.yaml'
        ? text.replace('description: { en: "', `description: { en: "${canary} `)
        : edit(name, text),
  );

const MAYA = ['maya-numerals', 'diagram-maya-numerals'] as const;
const CANARY = {
  deckPrivate: 'CANARY_deck_private',
  deckOpen: 'CANARY_deck_open',
  guide: 'CANARY_guide_private_policy',
  personal: 'CANARY_diagram_personal',
  off: 'CANARY_diagram_policy_off',
  broken: 'CANARY_diagram_broken',
  open: 'CANARY_diagram_open',
};
/** The credits of the Maya example, as its diagram.yaml writes them (its first one made personal in `diagram-personal`). */
const credits = (layoutUse: 'shared' | 'personal') => [
  {
    what: 'layout',
    licence: 'CC0-1.0',
    author: 'The Seshatlas project',
    attribution: 'Layout by the Seshatlas project, CC0',
    use: layoutUse,
  },
  {
    what: 'art',
    licence: 'CC0-1.0',
    author: 'The Seshatlas project',
    attribution: 'Shell drawn by the Seshatlas project, CC0',
    use: 'shared',
  },
];

/** The parts of a stored `loaded` pack that these tests rewrite. */
type Loose = { manifest: Record<string, unknown>; data: Record<string, unknown> };

/** One installed pack's `loaded` form, rewritten in the database (the way a later build, or a future schema, could leave it). */
/*@m11*/async function rewriteLoaded(t: TestServer, ref: string, edit: (loaded: Loose) => void) {
  const row = t.ctx.packs.byRef(ref);
  if (!row) throw new Error(`${ref} is not installed`);
  const loaded = structuredClone(row.loaded) as unknown as Loose;
  edit(loaded);
  sqliteClient(t.ctx.db)
    .prepare('UPDATE packs SET loaded = ? WHERE pack_id = ? AND version = ?')
    .run(JSON.stringify(loaded), row.pack_id, row.version);
  await t.ctx.packs.reload();
}

const NOT_SHARED = [
  'deck-private@1.0.0',
  'diagram-broken@1.0.0',
  'diagram-off@1.0.0',
  'diagram-personal@1.0.0',
];
const SHARED_EXTRA = ['deck-open@1.0.0', 'diagram-open@1.0.0', 'guide-private@1.0.0'];

type IndexPack = { ref: string; kind: string; path: string; checksum: string; shared?: boolean };
type Index = { counts: { packs: number }; packs: IndexPack[] };
const indexOf = async (dir: string) =>
  fromYaml(await readFile(join(dir, 'index.yaml'), 'utf8'), 'index.yaml') as Index;
const entry = (index: Index, ref: string) => {
  const e = index.packs.find((p) => p.ref === ref);
  if (!e) throw new Error(`${ref} is not in the index`);
  return e;
};
const stubOf = async (dir: string, index: Index, ref: string) =>
  fromYaml(
    await readFile(join(dir, ...entry(index, ref).path.split('/'), NOT_SHARED_FILE), 'utf8'),
    'stub',
  ) as Record<string, unknown>;

let s: TestServer;
let dir: string;
let index: Index;
let privateReading: string;
const open: TestServer[] = [];
const fresh = async () => {
  const t = await testServer();
  open.push(t);
  return t;
};

beforeAll(async () => {
  s = await testServer();
  open.push(s);
  await s.client.setup();
  const add = (files: Map<string, Uint8Array>) =>
    installPackFiles(s.ctx, files, { source: 'import' });
  await add(await deckPack('deck-private', false, CANARY.deckPrivate));
  await add(await deckPack('deck-open', true, CANARY.deckOpen));
  await add(await guidePack('guide-private', CANARY.guide));
  await install(s.ctx, await diagramPack(...MAYA, 'diagram-personal', CANARY.personal, personal));
  await install(s.ctx, await diagramPack(...MAYA, 'diagram-off', CANARY.off));
  await install(s.ctx, await diagramPack(...MAYA, 'diagram-broken', CANARY.broken));
  await install(
    s.ctx,
    await diagramPack('human-design-centres', 'diagram-nine-centres', 'diagram-open', CANARY.open),
  );
  // The method schema has no `export_policy` today, so `share_pack: false` on a diagram pack is written straight into the stored form;
  // a pack that no longer parses (a later build, a damaged row) is made by emptying its diagram file.
  await rewriteLoaded(s, 'diagram-off@1.0.0', (l) => {
    l.manifest.export_policy = { share_pack: false };
  });
  await rewriteLoaded(s, 'diagram-broken@1.0.0', (l) => {
    l.data['./diagram.yaml'] = { nope: true };
  });
  const c = s.client;
  privateReading = (
    await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({
          method: 'runes',
          deck_ref: 'deck-private@1.0.0',
          placements: ['fehu', 'uruz', 'thurisaz'].map((k, i) => ({
            role: 'position',
            position_key: `p${i + 1}`,
            card_ref: `deck-private/${k}`,
            sequence: i + 1,
          })),
        }),
      ),
      201,
    )
  ).reading.id;
  await c.ok(c.post('/api/readings', threeCard()), 201);
  dir = join(s.dir, 'mirror');
  await exportMirror(s.ctx, dir);
  index = await indexOf(dir);
}, 120_000);
afterAll(async () => {
  for (const t of open) await t.close();
});

/** diagram.yaml with its first credit (the layout) made personal. */
function personal(name: string, text: string): string {
  return name === 'diagram.yaml' ? text.replace('use: shared', 'use: personal') : text;
}

describe('packIsShared', () => {
  const loadedOf = (ref: string) => {
    const row = s.ctx.packs.byRef(ref);
    if (!row) throw new Error(ref);
    return row.loaded;
  };
  const verdict = (ref: string) => {
    const r = packIsShared(ref, loadedOf(ref));
    return r.shared ? 'shared' : r.stub.reason;
  };

  it('is a deck whose share_pack is false, or a diagram pack that is share_pack false, personal or unreadable, that is not shared', () => {
    expect(verdict('deck-private@1.0.0')).toBe('share_pack');
    expect(verdict('diagram-off@1.0.0')).toBe('share_pack');
    expect(verdict('diagram-personal@1.0.0')).toBe('personal_use');
    expect(verdict('diagram-broken@1.0.0')).toBe('unreadable');
  });

  it('shares every other pack, whatever its policy', () => {
    expect(verdict('rws-1909@1.0.0')).toBe('shared'); // share_pack true
    expect(verdict('deck-open@1.0.0')).toBe('shared');
    expect(verdict('diagram-open@1.0.0')).toBe('shared');
    expect(verdict('guide-private@1.0.0')).toBe('shared'); // a guide with share_pack false: not a deck, not a diagram pack
    expect(verdict('three-card@1.0.0')).toBe('shared');
    expect(verdict('iching@1.0.0')).toBe('shared');
  });

  it('reads a deck with no export_policy as shared (the default is true)', () => {
    const loaded = structuredClone(loadedOf('deck-open@1.0.0')) as unknown as Loose;
    delete loaded.manifest.export_policy;
    expect(packIsShared('x@1', loaded as never)).toEqual({ shared: true });
  });

  it('says share_pack, not personal_use, when both hold (the policy is named first)', () => {
    const loaded = structuredClone(loadedOf('diagram-personal@1.0.0')) as unknown as Loose;
    loaded.manifest.export_policy = { share_pack: false };
    const r = packIsShared('x@1', loaded as never);
    expect(r.shared === false && r.stub.reason).toBe('share_pack');
  });

  it('fails closed on a diagram pack that does not parse, and lists no credits for it', () => {
    const r = packIsShared('diagram-broken@1.0.0', loadedOf('diagram-broken@1.0.0'));
    expect(r).toEqual({
      shared: false,
      stub: { ref: 'diagram-broken@1.0.0', kind: 'method', reason: 'unreadable', credits: [] },
    });
  });
});

describe('the mirror export', () => {
  it('marks exactly the packs that are not shared with `shared: false`, and counts every pack', () => {
    expect(index.packs.filter((p) => p.shared === false).map((p) => p.ref)).toEqual(NOT_SHARED);
    for (const p of index.packs) if (p.shared !== false) expect('shared' in p).toBe(false);
    expect(index.counts.packs).toBe(index.packs.length);
    expect(index.counts.packs).toBe(s.ctx.packs.all().length);
    const refs = index.packs.map((p) => p.ref);
    for (const ref of [...SHARED_EXTRA, 'rws-1909@1.0.0']) expect(refs).toContain(ref);
  });

  it('writes one NOT-SHARED.yaml in a stub folder, and copies a shared pack whole', async () => {
    for (const ref of NOT_SHARED)
      expect(await readdir(join(dir, ...entry(index, ref).path.split('/')))).toEqual([
        NOT_SHARED_FILE,
      ]);
    for (const ref of SHARED_EXTRA) {
      const names = await readdir(join(dir, ...entry(index, ref).path.split('/')));
      expect(names).not.toContain(NOT_SHARED_FILE);
      expect(names.length).toBeGreaterThan(1);
    }
    expect(await readdir(dir, { recursive: true })).not.toContain('decks/NOT-SHARED.yaml');
  });

  it('holds in a stub the ref, kind, reason and credits or licence of the pack, and nothing else', async () => {
    const deck = await stubOf(dir, index, 'deck-private@1.0.0');
    expect(Object.keys(deck).sort()).toEqual([
      'authors',
      'kind',
      'license',
      'publisher',
      'reason',
      'ref',
    ]);
    expect(deck).toMatchObject({
      ref: 'deck-private@1.0.0',
      kind: 'deck',
      reason: 'share_pack',
      publisher: 'Test publisher',
      authors: ['Test author'],
      license: { spdx: 'CC0-1.0' },
    });
    expect(Object.keys(deck.license as object).sort()).toEqual(['note', 'spdx']);

    expect(await stubOf(dir, index, 'diagram-personal@1.0.0')).toEqual({
      ref: 'diagram-personal@1.0.0',
      kind: 'method',
      reason: 'personal_use',
      credits: credits('personal'),
    });
    expect(await stubOf(dir, index, 'diagram-off@1.0.0')).toEqual({
      ref: 'diagram-off@1.0.0',
      kind: 'method',
      reason: 'share_pack',
      credits: credits('shared'),
    });
    expect(await stubOf(dir, index, 'diagram-broken@1.0.0')).toEqual({
      ref: 'diagram-broken@1.0.0',
      kind: 'method',
      reason: 'unreadable',
      credits: [],
    });
  });

  it('lets no word of an unshared pack into the mirror, and still copies the shared ones', async () => {
    const all = await textOf(dir);
    for (const k of ['deckPrivate', 'personal', 'off', 'broken'] as const)
      expect(all, CANARY[k]).not.toContain(CANARY[k]);
    for (const k of ['deckOpen', 'guide', 'open'] as const)
      expect(all, CANARY[k]).toContain(CANARY[k]);
  });

  it('writes the same bytes twice (records.yaml apart: the first export is an audit line of the second)', async () => {
    const again = join(s.dir, 'mirror-again');
    await exportMirror(s.ctx, again);
    const [x, y] = [await tree(again), await tree(dir)];
    x.delete('records.yaml');
    y.delete('records.yaml');
    expect(x).toEqual(y);
    expect([...x.keys()].filter((k) => k.endsWith(NOT_SHARED_FILE))).toHaveLength(
      NOT_SHARED.length,
    );
  });
});

describe('the account export', () => {
  it('holds no pack file, a stub included, though its index.yaml marks the entries', async () => {
    const res = await s.client.get('/api/me/export');
    expect(res.status).toBe(200);
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    const names = Object.keys(files);
    expect(names.some((n) => n.startsWith('packs/') || n.endsWith(NOT_SHARED_FILE))).toBe(false);
    const idx = fromYaml(strFromU8(files['index.yaml'] as Uint8Array), 'index.yaml') as Index;
    expect(idx.packs.filter((p) => p.shared === false).map((p) => p.ref)).toEqual(NOT_SHARED);
  });
});

describe('the backup keeps every pack', () => {
  it('holds the files of a deck and of a diagram pack that the mirror leaves out', async () => {
    const r = await backup(s.ctx, join(s.dir, 'backups'));
    const list = (await run('tar', ['-tzf', r.path])).stdout.split('\n').filter(Boolean);
    for (const ref of NOT_SHARED) {
      const row = s.ctx.packs.byRef(ref);
      const main = row?.kind === 'deck' ? 'deck.yaml' : 'method.yaml';
      expect(list, ref).toContain(`${row?.dir}/${main}`);
    }
    const attribution = (id: string, kind: string) =>
      run('tar', ['-xzOf', r.path, `packs/${kind}/${id}@1.0.0/ATTRIBUTION.md`]).then(
        (x) => x.stdout,
      );
    expect(await attribution('deck-private', 'deck')).toContain(CANARY.deckPrivate);
    expect(await attribution('diagram-personal', 'method')).toContain(CANARY.personal);
    expect(await attribution('diagram-off', 'method')).toContain(CANARY.off);
  });
});

describe('the mirror import', () => {
  it('installs the shared packs, installs nothing for a stub, names the stubs, and brings the readings in', async () => {
    const t = await fresh();
    const r = await importMirror(t.ctx, dir);
    expect([...r.packs.not_installed].sort()).toEqual(NOT_SHARED);
    for (const ref of SHARED_EXTRA) {
      expect(t.ctx.packs.byRef(ref), ref).toBeDefined();
      expect(t.ctx.packs.byRef(ref)?.checksum).toBe(entry(index, ref).checksum);
    }
    for (const ref of NOT_SHARED) {
      expect(t.ctx.packs.byRef(ref), ref).toBeUndefined();
      expect(r.packs.installed).not.toContain(ref);
      expect(r.packs.unchanged).not.toContain(ref);
    }
    expect(
      (await t.ctx.db.rows(t.ctx.db
        .select()
        .from(readings)))
        .map((x) => x.id),
    ).toContain(privateReading);
    expect(r.readings).toBe(2);
    // a reading that cites the deck that was left out still comes in: its orientation is the file's, its canonical name waits for the deck
    const cards = await t.ctx.db.rows(t.ctx.db.select().from(placements));
    expect(cards.filter((c) => c.reading_id === privateReading).map((c) => c.canonical)).toEqual([
      null,
      null,
      null,
    ]);
  }, 60_000);

  it('does not read a stub folder or compare its checksum', async () => {
    const copy = join(s.dir, 'tampered');
    await exportMirror(s.ctx, copy);
    const idx = await indexOf(copy);
    for (const p of idx.packs)
      if (p.shared === false) Object.assign(p, { path: 'packs/nowhere', checksum: 'sha256:0' });
    const text = await readFile(join(copy, 'index.yaml'), 'utf8');
    await writeFile(
      join(copy, 'index.yaml'),
      toYaml({ ...(fromYaml(text, 'i') as object), packs: idx.packs }),
    );
    const r = await importMirror((await fresh()).ctx, copy);
    expect([...r.packs.not_installed].sort()).toEqual(NOT_SHARED);
  }, 60_000);

  it('leaves an installed pack of the same ref alone when the mirror lists it as not shared', async () => {
    const copy = join(s.dir, 'collides');
    await exportMirror(s.ctx, copy);
    const idx = await indexOf(copy);
    const rws = entry(idx, 'rws-1909@1.0.0');
    Object.assign(rws, { shared: false, source: 'import', enabled: false });
    const text = await readFile(join(copy, 'index.yaml'), 'utf8');
    await writeFile(
      join(copy, 'index.yaml'),
      toYaml({ ...(fromYaml(text, 'i') as object), packs: idx.packs }),
    );
    const t = await fresh();
    const r = await importMirror(t.ctx, copy);
    expect(r.packs.not_installed).toContain('rws-1909@1.0.0');
    expect(t.ctx.packs.byRef('rws-1909@1.0.0')).toMatchObject({ source: 'builtin', enabled: true });
  }, 60_000);

  it('does the same into a database that has accounts (import --as)', async () => {
    const t = await testServer({ SESHATLAS_MAX_USERS: '5' });
    open.push(t);
    await t.client.setup('Bob');
    const r = await importMirror(t.ctx, dir, { as: 'newbie' });
    expect([...r.packs.not_installed].sort()).toEqual(NOT_SHARED);
    for (const ref of NOT_SHARED) expect(t.ctx.packs.byRef(ref), ref).toBeUndefined();
    for (const ref of SHARED_EXTRA) expect(t.ctx.packs.byRef(ref), ref).toBeDefined();
  }, 60_000);

  it('leaves the stubbed packs out of the next mirror (a stub is not a pack to rebuild)', async () => {
    const t = await fresh();
    await importMirror(t.ctx, dir);
    const again = join(t.dir, 'again');
    await exportMirror(t.ctx, again);
    const refs = (await indexOf(again)).packs.map((p) => p.ref);
    for (const ref of NOT_SHARED) expect(refs).not.toContain(ref);
    for (const ref of SHARED_EXTRA) expect(refs).toContain(ref);
  }, 60_000);
});

describe('a database whose packs are all shared', () => {
  it('writes no stub and no `shared` key, and round-trips byte for byte', async () => {
    const u = await fresh();
    await u.client.setup();
    await installPackFiles(u.ctx, await deckPack('deck-open', true, CANARY.deckOpen), {
      source: 'import',
    });
    await installPackFiles(u.ctx, await guidePack('guide-private', CANARY.guide), {
      source: 'import',
    });
    await install(
      u.ctx,
      await diagramPack(
        'human-design-centres',
        'diagram-nine-centres',
        'diagram-open',
        CANARY.open,
      ),
    );
    await u.client.ok(u.client.post('/api/readings', threeCard()), 201);
    const a = join(u.dir, 'a');
    await exportMirror(u.ctx, a);
    expect(await readdir(a, { recursive: true })).not.toContain(NOT_SHARED_FILE);
    expect(await textOf(a)).not.toContain(NOT_SHARED_FILE);
    const idx = await indexOf(a);
    expect(idx.packs.some((p) => 'shared' in p)).toBe(false);
    expect(idx.counts.packs).toBe(idx.packs.length);

    const t = await fresh();
    const r = await importMirror(t.ctx, a);
    expect(r.packs.not_installed).toEqual([]);
    const b = join(t.dir, 'b');
    await exportMirror(t.ctx, b);
    expect(await tree(b)).toEqual(await tree(a));
  }, 120_000);
});
