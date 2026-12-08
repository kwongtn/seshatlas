// sqlite-only: raw SQLite handle (sqliteClient)
// The `property` facts through the mirror (MM.7.1; SPEC P5, 5.9): a property entity's facing and period survive an
// export and an import byte for byte, nothing is written for an entity without them, and a file that puts them on
// another type is refused (as is any key the strict Entity does not know: an older build cannot read a newer mirror).
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { EntityDetail, EntityView } from '@seshatlas/core';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { sqliteClient } from '../db/sqlite.js';
import { type TestServer, testServer } from '../test/harness.js';
import { exportMirror } from './export.js';
import { MirrorError } from './format.js';
import { importMirror } from './import.js';

let a: TestServer;
let b: TestServer;
let c: TestServer;
const made: Record<'both' | 'facing' | 'none' | 'person', EntityView> = {} as never;
let dir: string;
let copies = 0;

const entityFiles = async (root: string) =>
  new Map(
    await Promise.all(
      (await readdir(join(root, 'entities'))).map(
        async (f) => [f, await readFile(join(root, 'entities', f), 'utf8')] as const,
      ),
    ),
  );
const rows = (s: TestServer) =>
  sqliteClient(s.ctx.db).prepare('SELECT id, type, property FROM entities ORDER BY id').all();

beforeAll(async () => {
  [a, b, c] = [await testServer(), await testServer(), await testServer()];
  const post = async (body: Record<string, unknown>) =>
    a.client.ok<EntityView>(a.client.post('/api/entities', body), 201);
  await a.client.setup();
  made.both = await post({
    type: 'property',
    name: 'Both Facts',
    property: { facing_degrees: 123.456, period: 8 },
  });
  made.facing = await post({
    type: 'property',
    name: 'Facing Only',
    property: { facing_degrees: 0 },
  });
  made.none = await post({ type: 'property', name: 'No Facts' });
  made.person = await post({ type: 'person', name: 'Pia Lowe' });
  dir = join(a.dir, 'mirror');
  await exportMirror(a.ctx, dir);
}, 60_000);
afterAll(async () => {
  await Promise.all([a, b, c].map((s) => s?.close()));
});

describe('the mirror file', () => {
  it('writes the facts in the front matter, and no key at all when there are none', async () => {
    const files = [...(await entityFiles(dir))];
    const front = (name: string) => {
      const text = files.find(([, t]) => t.includes(`name: ${name}`))?.[1] ?? '';
      return parse(text.slice(4, text.indexOf('\n---\n', 3))) as Record<string, unknown>;
    };
    expect(front('Both Facts').property).toEqual({ facing_degrees: 123.456, period: 8 });
    expect(front('Facing Only').property).toEqual({ facing_degrees: 0 });
    expect(front('No Facts')).not.toHaveProperty('property');
    expect(front('Pia Lowe')).not.toHaveProperty('property');
  });
});

describe('a round trip', () => {
  it('gives the same rows, the same views and the same files', async () => {
    await importMirror(b.ctx, dir);
    expect(rows(b)).toEqual(rows(a));
    const again = join(b.dir, 'mirror');
    await exportMirror(b.ctx, again);
    expect(await entityFiles(again)).toEqual(await entityFiles(dir));
    await b.client.setup();
    for (const e of Object.values(made)) {
      const before = (await a.client.ok<EntityDetail>(a.client.get(`/api/entities/${e.id}`)))
        .entity;
      const after = (await b.client.ok<EntityDetail>(b.client.get(`/api/entities/${e.id}`))).entity;
      expect(after.property, e.name).toEqual(before.property);
    }
    expect(made.both.property).toEqual({ facing_degrees: 123.456, period: 8 });
  });

  it('the entity’s own export carries them too', async () => {
    const res = await a.client.get(`/api/entities/${made.both.id}/export`);
    expect(res.status).toBe(200);
    const zip = unzipSync(new Uint8Array(await res.arrayBuffer()));
    const front = parse(strFromU8(zip['entity.yaml'] ?? new Uint8Array())) as Record<
      string,
      unknown
    >;
    expect(front.property).toEqual({ facing_degrees: 123.456, period: 8 });
    expect(strFromU8(zip['entity.md'] ?? new Uint8Array())).toContain('facing_degrees: 123.456');
  });
});

describe('a file that is wrong', () => {
  const tampered = async (edit: (text: string) => string) => {
    const copy = join(c.dir, `mirror-${++copies}`);
    await exportMirror(a.ctx, copy);
    const file = [...(await entityFiles(copy))].find(([, t]) => t.includes('name: Pia Lowe'));
    expect(file).toBeDefined();
    const path = join(copy, 'entities', file?.[0] ?? '');
    await writeFile(path, edit(file?.[1] ?? ''));
    return copy;
  };

  it('refuses the facts on a person (PROPERTY_NOT_ALLOWED)', async () => {
    const copy = await tampered((t) => t.replace('\nname:', '\nproperty:\n  period: 8\nname:'));
    await expect(importMirror(c.ctx, copy)).rejects.toThrow(MirrorError);
  });

  it('refuses a facing outside the circle and a key it does not know', async () => {
    const out = await tampered((t) =>
      t.replace('\ntype: person', '\ntype: property\nproperty:\n  facing_degrees: 360'),
    );
    await expect(importMirror(c.ctx, out)).rejects.toThrow(MirrorError);
    const unknown = await tampered((t) =>
      t.replace('\ntype: person', '\ntype: property\nproperty:\n  floor: 3'),
    );
    await expect(importMirror(c.ctx, unknown)).rejects.toThrow(MirrorError);
    expect(rows(c)).toEqual([]);
  });
});
