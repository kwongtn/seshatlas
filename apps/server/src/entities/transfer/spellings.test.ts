// The `spellings` through an entity transfer (MM.3c.1): a brought entry carries them, a merge fills key by key, a file with a
// spelling that breaks the rules is refused, and a placeholder never carries them (the export half: export.test.ts).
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
  (await c.ok<{ id: string }>(c.post('/api/entities', { type: 'person', ...body }), 201)).id;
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
  it('creates a brought entry with its spellings, and with the points of a hand-edited file removed', async () => {
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          name: 'Brought One',
          front: { spellings: { latin: 'Brought Wun', hebrew: 'שָׁלוֹם' } },
        },
      ],
    });
    await importOk(c, zip, {}, false);
    expect((await row(i))?.spellings).toEqual({ latin: 'Brought Wun', hebrew: 'שלום' });
  });

  it('an entry with none is created with none', async () => {
    const i = newId();
    await importOk(
      c,
      transferZip({ root: i, entities: [{ id: i, name: 'Brought Bare' }] }),
      {},
      false,
    );
    expect((await row(i))?.spellings).toBeNull();
  });

  it('refuses a file with a spelling that breaks the rules, or a key it does not know', async () => {
    const i = newId();
    for (const spellings of [
      { latin: 'x'.repeat(201) },
      { latin: '' },
      { hebrew: 'abc' },
      { hebrew: 'של-ום' },
      { greek: 'x' },
      'Alex',
    ]) {
      const res = await importZip(
        c,
        transferZip({ root: i, entities: [{ id: i, name: 'Bad File', front: { spellings } }] }),
        {},
        false,
      );
      expect(res.status, JSON.stringify(spellings).slice(0, 40)).toBe(422);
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
        { id: root, name: 'Quill Root', links: [{ entity_id: stub, relation: 'friend of' }] },
        {
          id: stub,
          role: 'placeholder',
          name: 'Stand In Person',
          front: { spellings: { latin: 'Vexilbrook Hollander', hebrew: 'ווקסיל' } },
        },
      ],
    });
    await importOk(c, zip, {}, false);
    const text = JSON.stringify(await dump(s));
    expect(text).not.toContain('Vexilbrook');
    expect(text).not.toContain('ווקסיל');
    const made = await s.ctx.db.row(
      s.ctx.db.select().from(entities).where(eq(entities.name, 'Stand In Person')),
    );
    expect(made).toBeDefined();
    expect(made?.spellings).toBeNull();
  });
});

describe('a merge', () => {
  const into = async (name: string, spellings: Record<string, string>) => ({
    target: await make({ name, spellings }),
    i: newId(),
  });

  it('fills what is empty key by key, shows the difference, and a second run changes nothing', async () => {
    const { target, i } = await into('Old Person', { latin: 'Old Persson' });
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          name: 'Old Person',
          front: { spellings: { latin: 'Olde Person', hebrew: 'אולד' } },
        },
      ],
    });
    const dry = await importOk(c, zip, { decisions: { [i]: merge(target) } });
    expect(dry.entities[0]?.diffs).toEqual([
      { field: 'spellings', mine: 'latin Old Persson', theirs: 'latin Olde Person, hebrew אולד' },
    ]);
    await importOk(c, zip, { decisions: { [i]: merge(target) } }, false);
    expect((await row(target))?.spellings).toEqual({ latin: 'Old Persson', hebrew: 'אולד' });
    const frozen = await row(target);
    await importOk(c, zip, { decisions: { [i]: merge(target) } }, false);
    expect(await row(target)).toEqual(frozen);
  });

  it('prefer theirs takes the file’s spellings, but a file without any never erases', async () => {
    const { target, i } = await into('Newer Person', { latin: 'Newer Persson', hebrew: 'חדש' });
    const withSpelling = transferZip({
      root: i,
      entities: [{ id: i, name: 'Newer Person', front: { spellings: { latin: 'Neuer Person' } } }],
    });
    await importOk(c, withSpelling, { decisions: { [i]: merge(target, 'theirs') } }, false);
    expect((await row(target))?.spellings).toEqual({ latin: 'Neuer Person', hebrew: 'חדש' });
    const without = transferZip({ root: i, entities: [{ id: i, name: 'Newer Person' }] });
    await importOk(c, without, { decisions: { [i]: merge(target, 'theirs') } }, false);
    expect((await row(target))?.spellings).toEqual({ latin: 'Neuer Person', hebrew: 'חדש' });
  });
});
