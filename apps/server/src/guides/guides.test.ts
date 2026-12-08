// sqlite-only: opens the backup's db.sqlite with better-sqlite3
// Guide packs end to end (SPEC §6.10, ADR-0079): import through the pack path, the catalog, the active guide per
// scope, the per-file and scope-merged views with their ETags, and the mirror and backup carrying the pack.
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type {
  GuideBackgroundView,
  GuideList,
  GuideScopeView,
  GuideTermsView,
  InstalledPack,
  Settings,
} from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import Database from 'better-sqlite3';
import { strToU8, zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { backup } from '../backup/backup.js';
import { exportMirror } from '../mirror/export.js';
import { importMirror } from '../mirror/import.js';
import { installPackFiles } from '../packs/install.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

const run = promisify(execFile);
const FIXTURES = join(import.meta.dirname, '../../../../fixtures/packs');
let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

async function files(dir: string, edit?: (f: Map<string, Uint8Array>) => void) {
  const map = await readPackDir(join(FIXTURES, dir));
  map.delete('expect.json');
  edit?.(map);
  return map;
}
const zip = (map: Map<string, Uint8Array>) => zipSync(Object.fromEntries(map), { level: 6 });
function importZip(bytes: Uint8Array, onConflict?: 'replace' | 'rename') {
  const form = new FormData();
  form.set(
    'file',
    new File([bytes as Uint8Array<ArrayBuffer>], 'guide.zip', { type: 'application/zip' }),
  );
  if (onConflict) form.set('on_conflict', onConflict);
  return c.request('POST', '/api/packs/import', { form });
}
async function problem(res: Response, status: number) {
  const body = (await res.json()) as {
    code: string;
    errors?: { code: string; file?: string; pointer?: string; line?: number }[];
  };
  expect(res.status, JSON.stringify(body).slice(0, 400)).toBe(status);
  return body;
}
const guides = () => c.ok<GuideList>(c.get('/api/guides'));
const enc = encodeURIComponent;

describe('import', () => {
  it('installs a guide through the pack import path, with the same report as other kinds', async () => {
    const out = await c.ok<{ installed: InstalledPack[]; warnings: unknown[] }>(
      importZip(zip(await files('valid/guide-terms'))),
      201,
    );
    expect(out.installed).toEqual([
      expect.objectContaining({ ref: 'tarot-terms@1.0.0', kind: 'guide', source: 'import' }),
    ]);
    expect(out.warnings).toEqual([]);
    const all = await c.ok<InstalledPack[]>(c.get('/api/packs'));
    expect(all).toContainEqual(
      expect.objectContaining({ ref: 'tarot-terms@1.0.0', kind: 'guide' }),
    );
  });

  it('refuses an invalid guide with the validator code, file and pointer', async () => {
    const body = await problem(
      await importZip(zip(await files('invalid/guide-markdown-html'))),
      422,
    );
    expect(body.code).toBe('PACK_INVALID');
    expect(body.errors).toEqual([
      expect.objectContaining({
        code: 'GUIDE_MARKDOWN_HTML',
        file: 'terms/en.yaml',
        pointer: '/terms/tarot:arcana/body',
      }),
    ]);
    const missing = await problem(
      await importZip(zip(await files('invalid/guide-see-unresolved'))),
      422,
    );
    expect(missing.errors?.map((e) => e.code)).toEqual(['GUIDE_SEE_UNRESOLVED']);
    // nothing half-installed (the built-in guide of the scope is there from boot, ADR-0082)
    expect((await guides()).items.filter((g) => !g.builtin).map((g) => g.id)).toEqual([
      'tarot-terms',
    ]);
  });

  it('warnings come back and do not block', async () => {
    const out = await c.ok<{ warnings: { code: string }[] }>(
      importZip(zip(await files('valid/guide-parity-http'))),
      201,
    );
    expect(out.warnings.map((w) => w.code).sort()).toEqual([
      'GUIDE_LINK_HTTP',
      'GUIDE_LOCALE_PARITY',
      'GUIDE_RESERVED_FOLDER',
    ]);
  });

  it('refuses a path that leaves the pack, like every kind', async () => {
    const evil = zipSync({ 'guide.yaml': strToU8('x'), '../evil.yaml': strToU8('x') });
    expect((await problem(await importZip(evil), 422)).errors?.map((e) => e.code)).toContain(
      'PATH_INVALID',
    );
  });

  it('the same id with other content conflicts; renaming rewrites the guide field of its files', async () => {
    const changed = await files('valid/guide-terms', (f) => {
      const p = 'terms/en.yaml';
      f.set(p, strToU8(new TextDecoder().decode(f.get(p)).replace('"Arcana"', '"Arcana, again"')));
    });
    expect((await problem(await importZip(zip(changed)), 409)).code).toBe('PACK_CONFLICT');
    const out = await c.ok<{ installed: InstalledPack[] }>(importZip(zip(changed), 'rename'), 201);
    expect(out.installed.map((p) => p.ref)).toEqual(['tarot-terms-2@1.0.0']);
    const terms = await c.ok<GuideTermsView>(c.get('/api/guides/tarot-terms-2/1.0.0/terms/en'));
    expect(terms.guide).toBe('tarot-terms-2');
    expect(terms.terms['tarot:arcana']?.term).toBe('Arcana, again');
  });
});

describe('catalog', () => {
  it('lists guides with scope, locales, counts and review status; the built-in guide is marked', async () => {
    const list = await guides();
    const g = list.items.find((x) => x.id === 'tarot-terms');
    expect(g).toMatchObject({
      ref: 'tarot-terms@1.0.0',
      scope: 'tarot',
      namespaces: ['tarot'],
      locales: ['en', 'zh-CN'],
      has: { terms: ['en', 'zh-CN'], background: [] },
      counts: { terms: 3, entries: 0 },
      review: { draft: 2, reviewed: 1, unmarked: 3 },
      builtin: false,
      source: 'import',
      license_spdx: 'CC0-1.0',
      latest: true,
    });
    expect(list.scopes).toContain('tarot'); // other built-in guides add their own scopes
    expect(list.active).toEqual({});
  });

  it('needs a session', async () => {
    const anon = s.newClient();
    for (const path of [
      '/api/guides',
      '/api/guides/scopes/tarot',
      '/api/guides/tarot-terms/1.0.0/terms/en',
      '/api/guides/tarot-terms/1.0.0/background/en',
    ])
      expect((await anon.get(path)).status, path).toBe(401);
  });
});

describe('the active guide per scope', () => {
  it('is a setting; the default is the built-in guide, else the first enabled one', async () => {
    // The built-in `tarot-glossary` (installed at boot) is the default of the scope `tarot`, ahead of the three imported ones.
    const list = await guides();
    const tarot = list.items.filter((g) => g.scope === 'tarot');
    expect(tarot.map((g) => [g.id, g.active, g.default])).toEqual([
      ['fx-guide', false, false],
      ['tarot-glossary', true, true],
      ['tarot-terms', false, false],
      ['tarot-terms-2', false, false],
    ]);
  });

  it('refuses an id that is not an installed guide, and a guide of another scope', async () => {
    const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    for (const k of ['updated_at', 'ics_feed_url', 'providers']) delete cur[k];
    const put = (active: Record<string, string>) =>
      c.put('/api/settings', { ...cur, guide_packs: { active } });
    const unknown = await problem(await put({ tarot: 'no-such-guide' }), 422);
    expect(unknown.errors).toEqual([
      expect.objectContaining({
        code: 'GUIDE_PACK_UNKNOWN',
        pointer: '/body/guide_packs/active/tarot',
      }),
    ]);
    // `fx-guide` (guide-parity-http) is about `tarot` too; a deck id is not a guide at all.
    expect((await problem(await put({ tarot: 'rws-1909' }), 422)).errors?.[0]?.code).toBe(
      'GUIDE_PACK_UNKNOWN',
    );
    const wrongScope = await problem(await put({ lenormand: 'tarot-terms' }), 422);
    expect(wrongScope.errors?.[0]).toMatchObject({
      code: 'GUIDE_PACK_SCOPE_MISMATCH',
      pointer: '/body/guide_packs/active/lenormand',
    });
  });

  it('accepts a guide of the scope, shows it in the list, and a later save without the group keeps it', async () => {
    const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    for (const k of ['updated_at', 'ics_feed_url', 'providers']) delete cur[k];
    const saved = await c.ok<Settings>(
      c.put('/api/settings', { ...cur, guide_packs: { active: { tarot: 'tarot-terms-2' } } }),
    );
    expect(saved.guide_packs).toEqual({ active: { tarot: 'tarot-terms-2' } });
    const list = await guides();
    expect(list.active).toEqual({ tarot: 'tarot-terms-2' });
    expect(list.items.filter((g) => g.scope === 'tarot').map((g) => [g.id, g.active])).toEqual([
      ['fx-guide', false],
      ['tarot-glossary', false],
      ['tarot-terms', false],
      ['tarot-terms-2', true],
    ]);
    delete cur.guide_packs;
    await c.ok(c.put('/api/settings', { ...cur, name: 'Ada again' }));
    expect((await c.ok<Settings>(c.get('/api/settings'))).guide_packs).toEqual({
      active: { tarot: 'tarot-terms-2' },
    });
  });

  it('importing, replacing or updating a guide does not change the choice', async () => {
    const v2 = await files('valid/guide-terms', (f) => {
      const g = new TextDecoder()
        .decode(f.get('guide.yaml'))
        .replace('version: 1.0.0', 'version: 1.1.0');
      f.set('guide.yaml', strToU8(g));
    });
    await c.ok(importZip(zip(v2)), 201);
    expect((await guides()).active).toEqual({ tarot: 'tarot-terms-2' });
    expect((await c.ok<Settings>(c.get('/api/settings'))).guide_packs?.active.tarot).toBe(
      'tarot-terms-2',
    );
  });
});

describe('files and ETags', () => {
  it('serves the validated terms file with a strong ETag per pack and version, and answers 304', async () => {
    const res = await c.get('/api/guides/tarot-terms/1.0.0/terms/en');
    expect(res.status).toBe(200);
    const etag = res.headers.get('etag') ?? '';
    expect(etag).toMatch(/^"tarot-terms@1\.0\.0:sha256:[0-9a-f]+:terms:en"$/);
    expect(res.headers.get('cache-control')).toBe('private, no-cache');
    const body = (await res.json()) as GuideTermsView;
    expect(body).toMatchObject({ guide: 'tarot-terms', version: '1.0.0', locale: 'en' });
    expect(Object.keys(body.terms)).toEqual([
      'tarot:arcana',
      'tarot:major-arcana',
      'tarot:minor-arcana',
    ]);
    expect(body.terms['tarot:arcana']).toMatchObject({
      term: 'Arcana',
      aliases: ['arcanum'],
      see: ['tarot:major-arcana', 'tarot:minor-arcana'],
      review: { status: 'draft', drafted_by: 'agent', date: '2026-11-08' },
    });
    const again = await c.get('/api/guides/tarot-terms/1.0.0/terms/en', {
      headers: { 'if-none-match': etag },
    });
    expect(again.status).toBe(304);
    expect(await again.text()).toBe('');
    const stale = await c.get('/api/guides/tarot-terms/1.0.0/terms/en', {
      headers: { 'if-none-match': '"other"' },
    });
    expect(stale.status).toBe(200);
    // another version has its own tag
    const v2 = await c.get('/api/guides/tarot-terms/1.1.0/terms/en');
    expect(v2.headers.get('etag')).not.toBe(etag);
    expect(v2.headers.get('etag')).toContain('tarot-terms@1.1.0');
  });

  it('serves zh-CN text as written, and answers 404 for a locale, a version or a guide it has not', async () => {
    const zh = await c.ok<GuideTermsView>(c.get('/api/guides/tarot-terms/1.0.0/terms/zh-CN'));
    expect(zh.terms['tarot:arcana']?.term).toBe('阿卡纳');
    for (const path of [
      '/api/guides/tarot-terms/1.0.0/terms/de',
      '/api/guides/tarot-terms/1.0.0/background/en', // a terms-only guide
      '/api/guides/tarot-terms/9.9.9/terms/en',
      '/api/guides/nope-guide/1.0.0/terms/en',
      `/api/guides/${enc('rws-1909')}/1.0.0/terms/en`, // a deck is not a guide
    ])
      expect((await c.get(path)).status, path).toBe(404);
  });

  it('serves a background file; a pack id with a publisher travels as one encoded segment', async () => {
    const files2 = await files('valid/guide-background', (f) => {
      for (const p of ['guide.yaml', 'terms/en.yaml', 'background/en.yaml']) {
        const text = new TextDecoder()
          .decode(f.get(p))
          .replaceAll('lenormand-background', 'kwongtn/lenormand-notes');
        f.set(p, strToU8(text));
      }
    });
    await c.ok(importZip(zip(files2)), 201);
    const bg = await c.get(`/api/guides/${enc('kwongtn/lenormand-notes')}/1.0.0/background/en`);
    expect(bg.status).toBe(200);
    const body = (await bg.json()) as GuideBackgroundView;
    expect(body.guide).toBe('kwongtn/lenormand-notes');
    expect(body.entries.map((e) => [e.id, e.certainty])).toEqual([
      ['name-origin', 'disputed'],
      ['tableau-term', 'documented'],
    ]);
    expect(body.entries[0]?.sources[1]).toMatchObject({
      reports_dispute: true,
      accessed: '2026-11-05',
    });
    const etag = bg.headers.get('etag') ?? '';
    expect(
      (
        await c.get(`/api/guides/${enc('kwongtn/lenormand-notes')}/1.0.0/background/en`, {
          headers: { 'if-none-match': etag },
        })
      ).status,
    ).toBe(304);
  });
});

describe('the scope-merged view', () => {
  const view = (scope: string, locale?: string, headers?: Record<string, string>) =>
    c.get(
      `/api/guides/scopes/${scope}${locale ? `?locale=${locale}` : ''}`,
      headers ? { headers } : {},
    );

  it('answers with the chosen guide first, then the built-in guide, per term id', async () => {
    // A built-in guide of the scope `tarot`, installed the way the app's own guides will be.
    const builtin = await files('valid/guide-terms', (f) => {
      for (const p of ['guide.yaml', 'terms/en.yaml', 'terms/zh-CN.yaml']) {
        let text = new TextDecoder().decode(f.get(p)).replaceAll('tarot-terms', 'tarot-builtin');
        if (p === 'terms/en.yaml')
          text +=
            '  tarot:suit:\n    term: "Suit"\n    short: "One of four groups of cards in a tarot deck."\n';
        f.set(p, strToU8(text));
      }
    });
    await installPackFiles(s.ctx, builtin, { source: 'builtin' });
    const list = await guides();
    expect(list.items.find((g) => g.id === 'tarot-builtin')).toMatchObject({
      builtin: true,
      source: 'builtin',
      default: true,
      active: false,
    });

    const v = (await (await view('tarot')).json()) as GuideScopeView;
    expect(v.scope).toBe('tarot');
    expect(v.locale_chain).toEqual(['en']);
    expect(v.guides.map((g) => [g.id, g.builtin, g.active])).toEqual([
      ['tarot-terms-2', false, true],
      ['tarot-builtin', true, false],
    ]);
    expect(v.terms['tarot:arcana']).toMatchObject({
      term: 'Arcana, again',
      from: {
        guide: 'tarot-terms-2',
        version: '1.0.0',
        name: 'Tarot terms',
        builtin: false,
        locale: 'en',
      },
    });
    expect(v.terms['tarot:suit']?.from).toMatchObject({ guide: 'tarot-builtin', builtin: true });
    expect(Object.keys(v.terms).sort()).toEqual([
      'tarot:arcana',
      'tarot:major-arcana',
      'tarot:minor-arcana',
      'tarot:suit',
    ]);
    expect(v.terms['tarot:arcana']?.review).toMatchObject({ status: 'draft' });
  });

  it('reads in the interface language by default and in ?locale= when given; zh-TW falls back to converted zh-CN', async () => {
    const zh = (await (await view('tarot', 'zh-CN')).json()) as GuideScopeView;
    expect(zh.terms['tarot:major-arcana']).toMatchObject({
      term: '大阿卡纳',
      from: { locale: 'zh-CN' },
    });
    expect(zh.terms['tarot:suit']?.from.locale).toBe('en'); // the built-in has no zh text for it
    const tw = (await (await view('tarot', 'zh-TW')).json()) as GuideScopeView;
    expect(tw.locale_chain[0]).toBe('zh-TW');
    expect(tw.locale_chain).toContain('zh-CN');
    expect(tw.terms['tarot:major-arcana']?.from).toMatchObject({
      locale: 'zh-CN',
      converted: true,
    });
    const bad = await view('tarot', 'not_a_locale');
    expect(bad.status).toBe(422);
  });

  it('with no choice the built-in guide answers alone; a scope without guides is empty, not an error', async () => {
    const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    for (const k of ['updated_at', 'ics_feed_url', 'providers']) delete cur[k];
    await c.ok(c.put('/api/settings', { ...cur, guide_packs: { active: {} } }));
    const v = (await (await view('tarot')).json()) as GuideScopeView;
    expect(v.guides.map((g) => g.id)).toEqual(['tarot-builtin']);
    expect(v.terms['tarot:arcana']?.from.guide).toBe('tarot-builtin');
    // A custom scope id: no built-in guide will ever be written for it.
    const none = 'test-scope-without-guides';
    const empty = (await (await view(none)).json()) as GuideScopeView;
    expect(empty).toMatchObject({ scope: none, guides: [], terms: {}, background: [] });
  });

  it('entries come from the first guide that has the target', async () => {
    // The built-in `lenormand-glossary` is the default of the scope and has no background; choose the imported notes.
    const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    for (const k of ['updated_at', 'ics_feed_url', 'providers']) delete cur[k];
    await c.ok(
      c.put('/api/settings', {
        ...cur,
        guide_packs: { active: { lenormand: 'kwongtn/lenormand-notes' } },
      }),
    );
    const v = (await (await view('lenormand')).json()) as GuideScopeView;
    // The chosen guide answers first; the built-in guide only adds entries for targets the chosen one lacks.
    expect(v.background.slice(0, 2).map((e) => [e.id, e.from.guide])).toEqual([
      ['name-origin', 'kwongtn/lenormand-notes'],
      ['tableau-term', 'kwongtn/lenormand-notes'],
    ]);
    expect(v.background.slice(2).every((e) => e.from.builtin)).toBe(true);
    expect(v.background[0]).toMatchObject({
      target: { kind: 'deck', id: 'petit-lenormand-36' },
      certainty: 'disputed',
      kind: 'provenance',
    });
  });

  it('has an ETag that follows the choice and the packs, and answers 304', async () => {
    const first = await view('tarot');
    const etag = first.headers.get('etag') ?? '';
    expect(etag).toMatch(/^"guides:tarot:[0-9a-f]{16}"$/);
    expect((await view('tarot', undefined, { 'if-none-match': etag })).status).toBe(304);
    expect((await view('tarot', 'zh-CN')).headers.get('etag')).not.toBe(etag);
    const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    for (const k of ['updated_at', 'ics_feed_url', 'providers']) delete cur[k];
    await c.ok(
      c.put('/api/settings', { ...cur, guide_packs: { active: { tarot: 'tarot-terms' } } }),
    );
    const after = await view('tarot', undefined, { 'if-none-match': etag });
    expect(after.status).toBe(200);
    expect(after.headers.get('etag')).not.toBe(etag);
  });
});

describe('the mirror and the backup carry the pack', () => {
  it('writes guides under packs/guides, and a rebuilt server has the same pack and the same choice', async () => {
    const out = await mkdtemp(join(tmpdir(), 'seshatlas-guides-'));
    const b = await testServer();
    try {
      const dir = join(out, 'mirror');
      await exportMirror(s.ctx, dir);
      const guideDirs = (await readdir(join(dir, 'packs', 'guides'), { recursive: true })).filter(
        (p) => p.endsWith('guide.yaml'),
      );
      // The imported test guides plus every built-in guide the catalog lists (their number grows).
      const builtins = (await guides()).items.filter((g) => g.builtin);
      const expected = new Set([
        'fx-guide@1.0.0/guide.yaml',
        'kwongtn/lenormand-notes@1.0.0/guide.yaml',
        'tarot-builtin@1.0.0/guide.yaml',
        'tarot-terms-2@1.0.0/guide.yaml',
        'tarot-terms@1.0.0/guide.yaml',
        'tarot-terms@1.1.0/guide.yaml',
        ...builtins.map((g) => `${g.id}@${g.version}/guide.yaml`),
      ]);
      expect(builtins.map((g) => g.id)).toContain('tarot-glossary');
      expect(guideDirs.sort()).toEqual([...expected].sort());
      const index = await readFile(join(dir, 'index.yaml'), 'utf8');
      expect(index).toContain('kind: guide');
      expect(await readFile(join(dir, 'settings.yaml'), 'utf8')).toContain('guide_packs:');

      await importMirror(b.ctx, dir);
      const rows = (ctx: TestServer['ctx']) =>
        ctx.packs
          .ofKind('guide')
          .map((r) => [r.pack_id, r.version, r.source, r.checksum, JSON.stringify(r.loaded)]);
      expect(rows(b.ctx)).toEqual(rows(s.ctx));
      expect(rows(b.ctx).find((r) => r[0] === 'tarot-builtin')?.[2]).toBe('builtin');
    } finally {
      await b.close();
      await rm(out, { recursive: true, force: true });
    }
  }, 60_000);

  it('the backup tar holds the installed guide files and the packs table that lists them', async () => {
    const out = await mkdtemp(join(tmpdir(), 'seshatlas-guides-backup-'));
    try {
      const r = await backup(s.ctx, join(out, 'dest'));
      const list = (await run('tar', ['-tzf', r.path])).stdout.split('\n').filter(Boolean);
      expect(list).toContain('packs/guide/tarot-terms@1.0.0/guide.yaml');
      expect(list).toContain('packs/guide/tarot-terms@1.0.0/terms/zh-CN.yaml');
      expect(list).toContain('packs/guide/kwongtn/lenormand-notes@1.0.0/background/en.yaml');
      const x = join(out, 'x');
      await mkdir(x);
      await run('tar', ['-xzf', r.path, '-C', x]);
      const db = new Database(join(x, 'db.sqlite'), { readonly: true });
      try {
        const rows = db
          .prepare(
            "SELECT pack_id, version FROM packs WHERE kind = 'guide' ORDER BY pack_id, version",
          )
          .all();
        expect(rows).toHaveLength(s.ctx.packs.ofKind('guide').length);
        expect(rows).toContainEqual({ pack_id: 'tarot-terms', version: '1.0.0' });
      } finally {
        db.close();
      }
    } finally {
      await rm(out, { recursive: true, force: true });
    }
  }, 60_000);
});
