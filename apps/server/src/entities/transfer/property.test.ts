// The `property` facts through an entity transfer (MM.7.1): a brought entry carries them, a merge fills key by key, a file
// that puts them on another type is refused, and a placeholder never carries them (the export half: export.test.ts).
import { newId } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { entities } from '../../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../../test/harness.js';
import { dump, importOk, importZip, transferZip } from './testing.js';

let s: TestServer;
let c: TestClient;

const row = async (id: string) =>
  await s.ctx.db.row(s.ctx.db.select().from(entities).where(eq(entities.id, id)));
const make = async (body: Record<string, unknown>) =>
  (await c.ok<{ id: string }>(c.post('/api/entities', body), 201)).id;
const merge = (into: string, prefer: 'mine' | 'theirs' = 'mine') => ({
  action: 'merge',
  into,
  prefer,
});

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup('Ada');
}, 60_000);
afterAll(() => s?.close());

describe('import', () => {
  it('creates a brought property entry with its facts', async () => {
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          type: 'property',
          name: 'The Flat',
          front: { property: { facing_degrees: 123.456, period: 8 } },
        },
      ],
    });
    await importOk(c, zip, {}, false);
    expect(await row(i)).toMatchObject({
      type: 'property',
      property: { facing_degrees: 123.456, period: 8 },
    });
  });

  it('refuses a file that puts the facts on another type, or a facing outside the circle', async () => {
    const i = newId();
    for (const [type, property] of [
      ['person', { period: 8 }],
      ['property', { facing_degrees: 360 }],
      ['property', { period: 10 }],
      ['property', { floor: 3 }],
    ] as const) {
      const res = await importZip(
        c,
        transferZip({
          root: i,
          entities: [{ id: i, type, name: 'Bad File', front: { property } }],
        }),
        {},
        false,
      );
      expect(res.status, JSON.stringify(property)).toBe(422);
      expect(((await res.json()) as { code: string }).code).toBe('TRANSFER_INVALID');
    }
    expect(await row(i)).toBeUndefined();
  });

  it('a placeholder stub never carries them, whatever a hostile file puts in it', async () => {
    const root = newId();
    const stub = newId();
    const zip = transferZip({
      root,
      entities: [
        { id: root, name: 'Quill Root', links: [{ entity_id: stub, relation: 'lives in' }] },
        {
          id: stub,
          role: 'placeholder',
          type: 'property',
          name: 'Stand In House',
          front: { property: { facing_degrees: 287.654, period: 3 } },
        },
      ],
    });
    await importOk(c, zip, {}, false);
    expect(JSON.stringify(await dump(s))).not.toContain('287.654');
    const made = await s.ctx.db.row(
      s.ctx.db.select().from(entities).where(eq(entities.name, 'Stand In House')),
    );
    expect(made).toBeDefined();
    expect(made?.property).toBeNull();
  });
});

describe('a merge', () => {
  const into = async (name: string, property: Record<string, number>) => {
    const target = await make({ type: 'property', name, property });
    const i = newId();
    return { target, i };
  };

  it('fills what is empty key by key, shows the difference, and a second run changes nothing', async () => {
    const { target, i } = await into('Old House', { facing_degrees: 200 });
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          type: 'property',
          name: 'Old House',
          front: { property: { facing_degrees: 100, period: 5 } },
        },
      ],
    });
    const dry = await importOk(c, zip, { decisions: { [i]: merge(target) } });
    expect(dry.entities[0]?.diffs).toEqual([
      { field: 'property', mine: 'facing 200', theirs: 'facing 100, period 5' },
    ]);
    await importOk(c, zip, { decisions: { [i]: merge(target) } }, false);
    expect((await row(target))?.property).toEqual({ facing_degrees: 200, period: 5 });
    const frozen = await row(target);
    await importOk(c, zip, { decisions: { [i]: merge(target) } }, false);
    expect(await row(target)).toEqual(frozen);
  });

  it('prefer theirs takes the file’s facts, but a file without any never erases', async () => {
    const { target, i } = await into('Newer House', { facing_degrees: 10, period: 2 });
    const withFacts = transferZip({
      root: i,
      entities: [
        {
          id: i,
          type: 'property',
          name: 'Newer House',
          front: { property: { facing_degrees: 20 } },
        },
      ],
    });
    await importOk(c, withFacts, { decisions: { [i]: merge(target, 'theirs') } }, false);
    expect((await row(target))?.property).toEqual({ facing_degrees: 20, period: 2 });
    const without = transferZip({
      root: i,
      entities: [{ id: i, type: 'property', name: 'Newer House' }],
    });
    await importOk(c, without, { decisions: { [i]: merge(target, 'theirs') } }, false);
    expect((await row(target))?.property).toEqual({ facing_degrees: 20, period: 2 });
  });
});
