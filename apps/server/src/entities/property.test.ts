// sqlite-only: raw SQLite handle (sqliteClient)
// The `property` facts of an entity (MM.7.1; SPEC 5.9, A.10): save validation, the views, search, the log, purge, the
// bundle and MCP (which must not carry them) and another account's access. Mirror: mirror/property.test.ts; transfer:
// transfer/property.test.ts and the leak test in transfer/export.test.ts.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import { type EntityDetail, type EntityView, type ReadingDetail, shortId } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { createLogger } from '../log.js';
import { tokenFor } from '../mcp/fixtures-b.js';
import { callTool } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

// Digits that appear nowhere else: a scan for them is a scan for the facing.
const FACING = 287.654321;
const SEEN = String(FACING);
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
    c.post('/api/entities', { type: 'property', name: 'Hollowmere Villa', ...body }),
    201,
  );
const page = (id: string) => c.ok<EntityDetail>(c.get(`/api/entities/${id}`));
const rowOf = (id: string) =>
  sqliteClient(s.ctx.db).prepare('SELECT property FROM entities WHERE id = ?').get(id) as {
    property: string | null;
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
  it('stores the facts and returns them from create, patch and the page; null clears', async () => {
    const made = await create({ property: { facing_degrees: FACING, period: 8 } });
    expect(made.property).toEqual({ facing_degrees: FACING, period: 8 });
    expect(JSON.parse(rowOf(made.id).property ?? 'null')).toEqual({
      facing_degrees: FACING,
      period: 8,
    });
    expect((await page(made.id)).entity.property).toEqual({ facing_degrees: FACING, period: 8 });

    // a sent object replaces the stored one; another field of the patch leaves it alone
    const next = await c.ok<EntityView>(
      c.patch(`/api/entities/${made.id}`, { property: { period: 9 } }),
    );
    expect(next.property).toEqual({ period: 9 });
    const named = await c.ok<EntityView>(
      c.patch(`/api/entities/${made.id}`, { summary: 'A flat.' }),
    );
    expect(named.property).toEqual({ period: 9 });

    const cleared = await c.ok<EntityView>(c.patch(`/api/entities/${made.id}`, { property: null }));
    expect(cleared.property).toBeNull();
    expect(rowOf(made.id).property).toBeNull();
  });

  it('defaults to null and is null for every other type', async () => {
    expect((await create({})).property).toBeNull();
    const p = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Pia Lowe' }),
      201,
    );
    expect(p.property).toBeNull();
  });

  it('the facing: 0 is fine; 360, a negative and a non-number are FACING_INVALID (422, at its pointer; not finite: core test)', async () => {
    expect((await create({ property: { facing_degrees: 0 } })).property).toEqual({
      facing_degrees: 0,
    });
    for (const bad of [360, 361, -0.5, '90', null]) {
      const body = await problem(
        await c.post('/api/entities', {
          type: 'property',
          name: 'Bad Facing',
          property: { facing_degrees: bad },
        }),
        422,
        'VALIDATION_FAILED',
      );
      expect(body.errors, String(bad)).toEqual([
        expect.objectContaining({
          code: 'FACING_INVALID',
          pointer: '/body/property/facing_degrees',
        }),
      ]);
    }
  });

  it('the period: 1 to 9 whole numbers; anything else is PERIOD_INVALID', async () => {
    for (const ok of [1, 9])
      expect((await create({ property: { period: ok } })).property).toEqual({ period: ok });
    for (const bad of [0, 10, 2.5, '3', null]) {
      const body = await problem(
        await c.post('/api/entities', {
          type: 'property',
          name: 'Bad Period',
          property: { period: bad },
        }),
        422,
        'VALIDATION_FAILED',
      );
      expect(body.errors, String(bad)).toEqual([
        expect.objectContaining({ code: 'PERIOD_INVALID', pointer: '/body/property/period' }),
      ]);
    }
  });

  it('refuses an unknown key, and the facts of another type with PROPERTY_NOT_ALLOWED, on create and on patch', async () => {
    await problem(
      await c.post('/api/entities', { type: 'property', name: 'X', property: { floor: 3 } }),
      422,
      'VALIDATION_FAILED',
    );
    await problem(
      await c.post('/api/entities', {
        type: 'person',
        name: 'Not A House',
        property: { period: 8 },
      }),
      422,
      'PROPERTY_NOT_ALLOWED',
    );
    const person = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Quin Hale' }),
      201,
    );
    await problem(
      await c.patch(`/api/entities/${person.id}`, { property: { facing_degrees: 10 } }),
      422,
      'PROPERTY_NOT_ALLOWED',
    );
    // property: null on another type is only a clear: allowed
    expect(
      (await c.ok<EntityView>(c.patch(`/api/entities/${person.id}`, { property: null }))).property,
    ).toBeNull();
    // the patch that sends both the type and the facts is judged as a whole
    await problem(
      await c.patch(`/api/entities/${person.id}`, { type: 'pet', property: { period: 1 } }),
      422,
      'PROPERTY_NOT_ALLOWED',
    );
    expect(
      (
        await c.ok<EntityView>(
          c.patch(`/api/entities/${person.id}`, { type: 'property', property: { period: 1 } }),
        )
      ).property,
    ).toEqual({ period: 1 });
  });

  it('a patch that moves the type away from property is refused while the facts stay, unless it clears them', async () => {
    const home = await create({ property: { facing_degrees: 45, period: 7 } });
    await problem(
      await c.patch(`/api/entities/${home.id}`, { type: 'project' }),
      422,
      'PROPERTY_NOT_ALLOWED',
    );
    expect((await page(home.id)).entity).toMatchObject({
      type: 'property',
      property: { facing_degrees: 45, period: 7 },
    });
    const moved = await c.ok<EntityView>(
      c.patch(`/api/entities/${home.id}`, { type: 'project', property: null }),
    );
    expect(moved).toMatchObject({ type: 'project', property: null });
    // and a property entity with no facts can change type freely
    const bare = await create({});
    expect(
      (await c.ok<EntityView>(c.patch(`/api/entities/${bare.id}`, { type: 'project' }))).type,
    ).toBe('project');
  });
});

describe('where the facts do not go', () => {
  it('is not indexed by search', async () => {
    const e = await create({
      name: 'Searchable Villa',
      property: { facing_degrees: FACING, period: 3 },
    });
    const byName = await c.ok<{ items: { id: string }[] }>(c.get('/api/entities?q=Searchable'));
    expect(byName.items.map((i) => i.id)).toContain(e.id);
    for (const q of ['287', '654321', SEEN]) {
      const hit = await c.ok<{ items: { id: string }[] }>(
        c.get(`/api/entities?q=${encodeURIComponent(q)}`),
      );
      expect(
        hit.items.map((i) => i.id),
        q,
      ).not.toContain(e.id);
    }
    const fts = sqliteClient(s.ctx.db).prepare('SELECT * FROM entities_fts').all();
    expect(JSON.stringify(fts)).not.toContain('654321');
  });

  it('is not in the bundle of a reading about the entity, and not in MCP reads, at any redaction profile', async () => {
    const e = await create({
      name: 'Bundled Villa',
      property: { facing_degrees: FACING, period: 6 },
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
        expect(text).not.toContain('654321');
        expect(text).not.toContain('facing_degrees');
        expect(text).not.toContain('"property":'); // the key; `"type":"property"` is the entity's type
      }
    const token = (await tokenFor(s, { redaction_profile: 'none' })).token;
    for (const [name, args] of [
      ['get_entity', { entity_id: e.id }],
      ['list_entities', {}],
      ['get_context_bundle', { reading_id: reading }],
    ] as const) {
      const r = await callTool(s.app, token, name, args);
      expect(r.status, name).toBe(200);
      expect(r.rpc.raw, name).not.toContain('654321');
      expect(r.text, name).not.toContain('facing_degrees');
      expect(r.text, name).not.toContain('"property":');
    }
    // the control: the entity is there, so the absence is the field's, not the call's
    const got = await callTool(s.app, token, 'get_entity', { entity_id: e.id });
    expect(got.text).toContain('Bundled Villa');
  });

  it('is never logged', () => {
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join('')).not.toContain('654321');
  });
});

describe('purge', () => {
  it('leaves no facing in a row, the database file, its WAL or a snapshot', async () => {
    const e = await create({
      name: 'Purged Villa',
      property: { facing_degrees: 111.222333, period: 5 },
    });
    expect(
      JSON.stringify(
        sqliteClient(s.ctx.db).prepare('SELECT * FROM entities WHERE id = ?').get(e.id),
      ),
    ).toContain('111.222333');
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
    const file = join(s.dir, 'db.sqlite');
    for (const f of [file, `${file}-wal`])
      expect((await readFile(f).catch(() => Buffer.alloc(0))).includes('111.222333'), f).toBe(
        false,
      );
    const snap = join(s.dir, 'snapshot.sqlite');
    db.prepare('VACUUM INTO ?').run(snap);
    expect((await readFile(snap)).includes('111.222333')).toBe(false);
  });
});

describe('another account', () => {
  it('cannot read, change or list the facts of this account (404, as for any entity)', async () => {
    const e = await create({
      name: 'Private Villa',
      property: { facing_degrees: 12.5, period: 4 },
    });
    expect((await g.get(`/api/entities/${e.id}`)).status).toBe(404);
    expect((await g.patch(`/api/entities/${e.id}`, { property: null })).status).toBe(404);
    expect(rowOf(e.id).property).not.toBeNull();
    const list = await g.ok<{ items: { id: string }[] }>(g.get('/api/entities'));
    expect(list.items).toEqual([]);
    // a property sent by the other account lands in that account only
    const theirs = await g.ok<EntityView>(
      g.post('/api/entities', { type: 'property', name: 'Gil House', property: { period: 2 } }),
      201,
    );
    expect(theirs.property).toEqual({ period: 2 });
    expect((await page(e.id)).entity.property).toEqual({ facing_degrees: 12.5, period: 4 });
  });
});
