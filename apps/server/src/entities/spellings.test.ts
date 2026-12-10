// sqlite-only: raw SQLite handle (sqliteClient)
// The `spellings` of an entity (MM.3c.1; SPEC 5.9, A.10, 10.5): save validation, the views, search, the log, redaction of a
// pasted spelling, purge, the backup, the bundle and MCP (which must not carry them) and another account's access.
// Mirror: mirror/spellings.test.ts; transfer: transfer/spellings.test.ts and the leak test in transfer/export.test.ts.
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import { promisify } from 'node:util';
import { type EntityDetail, type EntityView, type ReadingDetail, shortId } from '@seshatlas/core';
import Database from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { backup } from '../backup/backup.js';
import { sqliteClient } from '../db/sqlite.js';
import { createLogger } from '../log.js';
import { tokenFor } from '../mcp/fixtures-b.js';
import { callTool } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

// Tokens that appear nowhere else: a scan for them is a scan for the spelling.
const LATIN = 'Quorvath Illimbrook';
const POINTED = 'גַּבְרִיאֵל פֶּרְלְמוּטֶר';
const HEBREW = 'גבריאל פרלמוטר';
const lines: string[] = [];
let s: TestServer;
let c: TestClient;
let g: TestClient & { readonly userId: string };

beforeAll(async () => {
  const sink = new Writable({
    write(chunk, _enc, done) {
      lines.push(String(chunk));
      done();
    },
  });
  s = await testServer({ SESHATLAS_MAX_USERS: '10' }, { log: createLogger('trace', sink) });
  c = s.client;
  await c.setup();
  g = await s.addUser({ name: 'Gil' });
}, 60_000);
afterAll(() => s.close());

const create = (body: Record<string, unknown>) =>
  c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name: 'Pelham Ashgrove', ...body }),
    201,
  );
const page = (id: string) => c.ok<EntityDetail>(c.get(`/api/entities/${id}`));
const rowOf = (id: string) =>
  sqliteClient(s.ctx.db).prepare('SELECT spellings FROM entities WHERE id = ?').get(id) as {
    spellings: string | null;
  };

async function problem(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  const body = (await res.json()) as {
    code: string;
    errors?: { code: string; pointer?: string }[];
  };
  expect(body.code).toBe(code);
  return body;
}

describe('save', () => {
  it('stores the spellings and returns them from create, patch and the page; null clears', async () => {
    const made = await create({ spellings: { latin: LATIN, hebrew: HEBREW } });
    expect(made.spellings).toEqual({ latin: LATIN, hebrew: HEBREW });
    expect(JSON.parse(rowOf(made.id).spellings ?? 'null')).toEqual({
      latin: LATIN,
      hebrew: HEBREW,
    });
    expect((await page(made.id)).entity.spellings).toEqual({ latin: LATIN, hebrew: HEBREW });

    // a sent object replaces the stored one (no key-by-key merge); another field of the patch leaves it alone
    const next = await c.ok<EntityView>(
      c.patch(`/api/entities/${made.id}`, { spellings: { hebrew: HEBREW } }),
    );
    expect(next.spellings).toEqual({ hebrew: HEBREW });
    const named = await c.ok<EntityView>(
      c.patch(`/api/entities/${made.id}`, { summary: 'A person.' }),
    );
    expect(named.spellings).toEqual({ hebrew: HEBREW });

    const cleared = await c.ok<EntityView>(
      c.patch(`/api/entities/${made.id}`, { spellings: null }),
    );
    expect(cleared.spellings).toBeNull();
    expect(rowOf(made.id).spellings).toBeNull();
  });

  it('defaults to null, and an empty object is stored as null too', async () => {
    const plain = await create({});
    expect(plain.spellings).toBeNull();
    expect(rowOf(plain.id).spellings).toBeNull();
    const empty = await create({ name: 'Empty Spell', spellings: {} });
    expect(empty.spellings).toBeNull();
    expect(rowOf(empty.id).spellings).toBeNull();
    const later = await c.ok<EntityView>(
      c.patch(`/api/entities/${plain.id}`, { spellings: { latin: LATIN } }),
    );
    expect(later.spellings).toEqual({ latin: LATIN });
    const wiped = await c.ok<EntityView>(c.patch(`/api/entities/${plain.id}`, { spellings: {} }));
    expect(wiped.spellings).toBeNull();
    expect(rowOf(plain.id).spellings).toBeNull();
  });

  it('is never taken from the name: nothing is filled in', async () => {
    const e = await create({ name: 'Zoë Park' });
    expect(e.spellings).toBeNull();
    const renamed = await c.ok<EntityView>(
      c.patch(`/api/entities/${e.id}`, { name: 'Zoë Parkes' }),
    );
    expect(renamed.spellings).toBeNull();
  });

  it('saves a Hebrew spelling without its points and direction marks, and the Latin one as NFC', async () => {
    const e = await create({
      name: 'Pointed One',
      spellings: { latin: ' Renée Lowe ', hebrew: `‏${POINTED}‎` },
    });
    expect(e.spellings).toEqual({ latin: 'Renée Lowe', hebrew: HEBREW });
    expect(rowOf(e.id).spellings).not.toContain('ְ');
  });

  it('is allowed on every type of entity', async () => {
    for (const type of ['person', 'property', 'project', 'pet', 'event', 'organization', 'other']) {
      const e = await create({
        type,
        name: `Typed ${type}`,
        spellings: { latin: `Typed ${type}` },
      });
      expect(e.spellings).toEqual({ latin: `Typed ${type}` });
    }
  });

  it('refuses a bad spelling with SPELLING_INVALID at the field (422, on create and on patch)', async () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ latin: '' }, '/body/spellings/latin'],
      [{ latin: 'x'.repeat(201) }, '/body/spellings/latin'],
      [{ latin: 'Al\u0001ex' }, '/body/spellings/latin'], // a NUL would be dropped at the boundary (ADR-0156)
      [{ hebrew: 'שלוםx' }, '/body/spellings/hebrew'],
      [{ hebrew: 'של-ום' }, '/body/spellings/hebrew'],
      [{ hebrew: 'ְ' }, '/body/spellings/hebrew'],
      [{ hebrew: 'א'.repeat(201) }, '/body/spellings/hebrew'],
    ];
    const other = await create({ name: 'Patch Target' });
    for (const [spellings, pointer] of cases) {
      const onCreate = await problem(
        await c.post('/api/entities', { type: 'person', name: 'Bad Spelling', spellings }),
        422,
        'VALIDATION_FAILED',
      );
      expect(onCreate.errors, JSON.stringify(spellings).slice(0, 40)).toEqual([
        expect.objectContaining({ code: 'SPELLING_INVALID', pointer }),
      ]);
      const onPatch = await problem(
        await c.patch(`/api/entities/${other.id}`, { spellings }),
        422,
        'VALIDATION_FAILED',
      );
      expect(onPatch.errors?.[0]).toMatchObject({ code: 'SPELLING_INVALID', pointer });
    }
    expect(rowOf(other.id).spellings).toBeNull();
  });

  it('refuses an unknown key, a non-object and a null key', async () => {
    for (const spellings of [{ greek: 'x' }, 'Alex', 5, { latin: null }]) {
      await problem(
        await c.post('/api/entities', { type: 'person', name: 'Bad Shape', spellings }),
        422,
        'VALIDATION_FAILED',
      );
    }
  });
});

describe('the pseudonym', () => {
  it('cannot be a spelling of the same entry or of another, as for names and aliases', async () => {
    await problem(
      await c.post('/api/entities', {
        type: 'person',
        name: 'Pseudo Own',
        pseudonym: 'Spelled Self',
        spellings: { latin: 'Spelled Self' },
      }),
      422,
      'VALIDATION_FAILED',
    );
    const other = await create({ name: 'Pseudo Holder', spellings: { latin: 'Borrowed Label' } });
    const body = await problem(
      await c.post('/api/entities', {
        type: 'person',
        name: 'Pseudo Taker',
        pseudonym: 'borrowed label',
      }),
      422,
      'VALIDATION_FAILED',
    );
    expect(body.errors?.[0]?.code).toBe('PSEUDONYM_IS_NAME');
    // and the spelling of the entry that holds the label is fine for the entry itself to keep
    expect((await page(other.id)).entity.spellings).toEqual({ latin: 'Borrowed Label' });
  });

  it('a patch that gives an entry a spelling equal to its own pseudonym is refused', async () => {
    const e = await create({ name: 'Patch Pseudo', pseudonym: 'Label Patched' });
    const body = await problem(
      await c.patch(`/api/entities/${e.id}`, { spellings: { latin: 'Label Patched' } }),
      422,
      'VALIDATION_FAILED',
    );
    expect(body.errors?.[0]?.code).toBe('PSEUDONYM_IS_NAME');
    expect(rowOf(e.id).spellings).toBeNull();
  });
});

describe('where the spellings do not go', () => {
  it('are not indexed by search', async () => {
    const e = await create({
      name: 'Searchable Person',
      spellings: { latin: LATIN, hebrew: HEBREW },
    });
    const byName = await c.ok<{ items: { id: string }[] }>(c.get('/api/entities?q=Searchable'));
    expect(byName.items.map((i) => i.id)).toContain(e.id);
    for (const q of ['Quorvath', 'Illimbrook', LATIN, 'גבריאל', HEBREW]) {
      const hit = await c.ok<{ items: { id: string }[] }>(
        c.get(`/api/entities?q=${encodeURIComponent(q)}`),
      );
      expect(
        hit.items.map((i) => i.id),
        q,
      ).not.toContain(e.id);
    }
    const fts = JSON.stringify(sqliteClient(s.ctx.db).prepare('SELECT * FROM entities_fts').all());
    expect(fts).not.toContain('Quorvath');
    expect(fts).not.toContain('גבריאל');
  });

  it('are not in the bundle of a reading about the entity, and not in MCP reads, at any redaction profile', async () => {
    const e = await create({
      name: 'Bundled Person',
      spellings: { latin: LATIN, hebrew: HEBREW },
    });
    const reading = (
      await c.ok<ReadingDetail>(
        c.post(
          '/api/readings',
          threeCard({ querent: { type: 'entity', id: e.id }, mentions: [e.id] }),
        ),
        201,
      )
    ).reading.id;
    for (const redaction_profile of ['none', 'pseudonymize', 'strip'])
      for (const variant of ['full', 'minimal'] as const) {
        const res = await c.post(`/api/readings/${reading}/bundle-preview`, {
          variant,
          redaction_profile,
        });
        const text = await res.text();
        expect(res.status, text).toBe(200);
        expect(text).not.toContain('Quorvath');
        expect(text).not.toContain('Illimbrook');
        expect(text).not.toContain('גבריאל');
        expect(text).not.toContain('spellings');
      }
    // the control: the entity is in the bundle (under none, by its name), so the absence is the field's
    const control = await (
      await c.post(`/api/readings/${reading}/bundle-preview`, {
        variant: 'full',
        redaction_profile: 'none',
      })
    ).text();
    expect(control).toContain('Bundled Person');

    const token = (await tokenFor(s, { redaction_profile: 'none' })).token;
    for (const [name, args] of [
      ['get_entity', { entity_id: e.id }],
      ['list_entities', {}],
      ['get_context_bundle', { reading_id: reading }],
    ] as const) {
      const r = await callTool(s.app, token, name, args);
      expect(r.status, name).toBe(200);
      for (const text of [r.rpc.raw, r.text]) {
        expect(text, name).not.toContain('Quorvath');
        expect(text, name).not.toContain('גבריאל');
        expect(text, name).not.toContain('spellings');
      }
    }
    const got = await callTool(s.app, token, 'get_entity', { entity_id: e.id });
    expect(got.text).toContain('Bundled Person');
  });

  it('are never logged', () => {
    expect(lines.length).toBeGreaterThan(0);
    const log = lines.join('');
    expect(log).not.toContain('Quorvath');
    expect(log).not.toContain('Illimbrook');
    expect(log).not.toContain('גבריאל');
  });
});

describe('a spelling pasted into a note is a name (SPEC 10.5)', () => {
  const NOTE_LATIN = 'Torvald Ostrander-Finch';
  const NOTE_HEBREW = 'שִׁמְעוֹן בַּר־כּוֹכְבָא'; // has a maqaf: not a spelling, only text in the note

  it('is replaced under pseudonymize and strip, for an entity the reading links and for one it does not', async () => {
    const linked = await create({
      name: 'Linked Person',
      pseudonym: 'Alpha Label',
      spellings: { latin: NOTE_LATIN, hebrew: 'שמעון' },
    });
    const stranger = await create({
      name: 'Stranger Person',
      pseudonym: 'Omega Label',
      spellings: { latin: 'Cornelius Vandermeer', hebrew: 'קורנליוס' },
    });
    const reading = (
      await c.ok<ReadingDetail>(
        c.post(
          '/api/readings',
          threeCard({
            querent: { type: 'entity', id: linked.id },
            mentions: [linked.id],
            question: `Should ${NOTE_LATIN} wait? Also לשמעון and Cornelius Vandermeer, קורנליוס ${NOTE_HEBREW}.`,
          }),
        ),
        201,
      )
    ).reading.id;
    const bundle = async (redaction_profile: string) =>
      (
        await c.post(`/api/readings/${reading}/bundle-preview`, {
          variant: 'full',
          redaction_profile,
        })
      ).text();

    const none = await bundle('none');
    expect(none).toContain(NOTE_LATIN);
    expect(none).toContain('Cornelius Vandermeer');
    for (const profile of ['pseudonymize', 'strip']) {
      const text = await bundle(profile);
      expect(text, profile).not.toContain(NOTE_LATIN);
      expect(text, profile).not.toContain('Cornelius Vandermeer');
      expect(text, profile).not.toContain('שמעון');
      expect(text, profile).not.toContain('קורנליוס');
    }
    // under pseudonymize the stand-in is the pseudonym of the entry the spelling belongs to
    const pseudo = await bundle('pseudonymize');
    expect(pseudo).toContain('Alpha Label');
    expect(stranger.pseudonym).toBe('Omega Label');
  });
});

describe('purge', () => {
  it('leaves no spelling in a row, the database file, its WAL or a snapshot, and scrubs it from other text', async () => {
    const e = await create({
      name: 'Purged Person',
      spellings: { latin: 'Marcellus Hartigan-Roe', hebrew: 'מרקלוס' },
    });
    const note = (
      await c.ok<ReadingDetail>(
        c.post(
          '/api/readings',
          threeCard({ question: 'About Marcellus Hartigan-Roe and למרקלוס, nothing else' }),
        ),
        201,
      )
    ).reading;
    expect(
      JSON.stringify(
        sqliteClient(s.ctx.db).prepare('SELECT * FROM entities WHERE id = ?').get(e.id),
      ),
    ).toContain('Marcellus Hartigan-Roe');
    await c.ok(c.delete(`/api/entities/${e.id}`));
    await c.ok(
      c.post(`/api/entities/${e.id}/purge`, {
        confirm: shortId(e.id),
        replace_with: 'placeholder',
        scrub: { mentions: true, plain_names: true },
      }),
    );
    const db = sqliteClient(s.ctx.db);
    expect(db.prepare('SELECT count(*) FROM entities WHERE id = ?').pluck().get(e.id)).toBe(0);
    const question = db.prepare('SELECT question FROM readings WHERE id = ?').pluck().get(note.id);
    expect(question).not.toContain('Marcellus');
    expect(question).not.toContain('מרקלוס');
    expect(question).toContain('nothing else');
    const file = join(s.dir, 'db.sqlite');
    for (const f of [file, `${file}-wal`]) {
      const bytes = await readFile(f).catch(() => Buffer.alloc(0));
      expect(bytes.includes('Hartigan-Roe'), f).toBe(false);
      expect(bytes.includes('מרקלוס'), f).toBe(false);
    }
    const snap = join(s.dir, 'snapshot-spellings.sqlite');
    db.prepare('VACUUM INTO ?').run(snap);
    expect((await readFile(snap)).includes('Hartigan-Roe')).toBe(false);
  });

  it('a purge that does not scrub text leaves the note alone, and the row is still gone', async () => {
    const e = await create({ name: 'Unscrubbed Person', spellings: { latin: 'Leopold Wexcombe' } });
    const note = (
      await c.ok<ReadingDetail>(
        c.post('/api/readings', threeCard({ question: 'About Leopold Wexcombe' })),
        201,
      )
    ).reading;
    await c.ok(c.delete(`/api/entities/${e.id}`));
    await c.ok(
      c.post(`/api/entities/${e.id}/purge`, {
        confirm: shortId(e.id),
        replace_with: 'anonymous',
        scrub: { mentions: false, plain_names: false },
      }),
    );
    expect(
      sqliteClient(s.ctx.db)
        .prepare('SELECT question FROM readings WHERE id = ?')
        .pluck()
        .get(note.id),
    ).toBe('About Leopold Wexcombe');
    expect(
      sqliteClient(s.ctx.db)
        .prepare('SELECT count(*) FROM entities WHERE id = ?')
        .pluck()
        .get(e.id),
    ).toBe(0);
  });
});

describe('the backup', () => {
  it('is a copy of the database, so the spellings are in it and read back', async () => {
    const e = await create({ name: 'Backed Up', spellings: { latin: LATIN, hebrew: HEBREW } });
    const out = await mkdtemp(join(tmpdir(), 'seshatlas-spellings-'));
    try {
      const r = await backup(s.ctx, join(out, 'dest'));
      const x = join(out, 'x');
      await mkdir(x);
      await promisify(execFile)('tar', ['-xzf', r.path, '-C', x]);
      const db = new Database(join(x, 'db.sqlite'), { readonly: true });
      try {
        const row = db.prepare('SELECT spellings FROM entities WHERE id = ?').get(e.id) as {
          spellings: string;
        };
        expect(JSON.parse(row.spellings)).toEqual({ latin: LATIN, hebrew: HEBREW });
      } finally {
        db.close();
      }
    } finally {
      await rm(out, { recursive: true, force: true });
    }
  });
});

describe('another account', () => {
  it('cannot read, change or list the spellings of this account (404, as for any entity)', async () => {
    const e = await create({ name: 'Private Person', spellings: { latin: 'Hidden Spelling' } });
    expect((await g.get(`/api/entities/${e.id}`)).status).toBe(404);
    expect((await g.patch(`/api/entities/${e.id}`, { spellings: null })).status).toBe(404);
    expect(rowOf(e.id).spellings).not.toBeNull();
    const list = await g.ok<{ items: { id: string }[] }>(g.get('/api/entities'));
    expect(list.items).toEqual([]);
    // a spelling sent by the other account lands in that account only, and the same text is no clash across accounts
    const theirs = await g.ok<EntityView>(
      g.post('/api/entities', {
        type: 'person',
        name: 'Gil Self',
        pseudonym: 'Hidden Spelling',
        spellings: { latin: 'Gil S' },
      }),
      201,
    );
    expect(theirs.spellings).toEqual({ latin: 'Gil S' });
    expect((await page(e.id)).entity.spellings).toEqual({ latin: 'Hidden Spelling' });
  });
});
