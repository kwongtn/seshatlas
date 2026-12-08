// sqlite-only: raw SQLite handle (sqliteClient)
// The `spellings` of an entity through the mirror (MM.3c.1; SPEC P5, 5.9): they survive an export and an import byte for
// byte, nothing is written for an entity without them, and a file that holds one that breaks the rules is refused (as is
// any key the strict Entity does not know: an older build cannot read a newer mirror that carries `spellings`).
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { EntityDetail, EntityView } from '@seshatlas/core';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { type TestServer, testServer } from '../test/harness.js';
import { exportMirror } from './export.js';
import { MirrorError } from './format.js';
import { importMirror } from './import.js';
import { sqliteClient } from '../db/sqlite.js';

let a: TestServer;
let b: TestServer;
let c: TestServer;
const made: Record<'both' | 'latin' | 'hebrew' | 'none', EntityView> = {} as never;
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
  sqliteClient(s.ctx.db).prepare('SELECT id, type, spellings FROM entities ORDER BY id').all();
const front = (files: [string, string][], name: string) => {
  const text = files.find(([, t]) => t.includes(`name: ${name}`))?.[1] ?? '';
  return parse(text.slice(4, text.indexOf('\n---\n', 3))) as Record<string, unknown>;
};

beforeAll(async () => {
  [a, b, c] = [await testServer(), await testServer(), await testServer()];
  const post = async (body: Record<string, unknown>) =>
    a.client.ok<EntityView>(a.client.post('/api/entities', { type: 'person', ...body }), 201);
  await a.client.setup();
  made.both = await post({
    name: 'Both Spellings',
    spellings: { latin: 'Rohan Quillfeather', hebrew: 'שָׁלוֹם עֲלֵיכֶם' },
  });
  made.latin = await post({ name: 'Latin Only', spellings: { latin: 'Ünal Çelik' } });
  made.hebrew = await post({ name: 'Hebrew Only', spellings: { hebrew: 'דוד' } });
  made.none = await post({ name: 'No Spelling' });
  dir = join(a.dir, 'mirror');
  await exportMirror(a.ctx, dir);
}, 60_000);
afterAll(async () => {
  await Promise.all([a, b, c].map((s) => s?.close()));
});

describe('the mirror file', () => {
  it('writes the spellings in the front matter, between gender and birth, and no key when there are none', async () => {
    const files = [...(await entityFiles(dir))];
    expect(front(files, 'Both Spellings').spellings).toEqual({
      latin: 'Rohan Quillfeather',
      hebrew: 'שלום עליכם', // saved without its points
    });
    expect(front(files, 'Latin Only').spellings).toEqual({ latin: 'Ünal Çelik' });
    expect(front(files, 'Hebrew Only').spellings).toEqual({ hebrew: 'דוד' });
    expect(front(files, 'No Spelling')).not.toHaveProperty('spellings');
    const keys = Object.keys(front(files, 'Both Spellings'));
    expect(keys.indexOf('spellings')).toBe(keys.indexOf('gender') + 1);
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
      expect(after.spellings, e.name).toEqual(before.spellings);
    }
    expect(made.both.spellings).toEqual({ latin: 'Rohan Quillfeather', hebrew: 'שלום עליכם' });
  });

  it('the entity’s own export carries them too', async () => {
    const res = await a.client.get(`/api/entities/${made.both.id}/export`);
    expect(res.status).toBe(200);
    const zip = unzipSync(new Uint8Array(await res.arrayBuffer()));
    const yaml = parse(strFromU8(zip['entity.yaml'] ?? new Uint8Array())) as Record<
      string,
      unknown
    >;
    expect(yaml.spellings).toEqual({ latin: 'Rohan Quillfeather', hebrew: 'שלום עליכם' });
    expect(strFromU8(zip['entity.md'] ?? new Uint8Array())).toContain('Rohan Quillfeather');
  });
});

describe('a file that is wrong', () => {
  const tampered = async (edit: (text: string) => string) => {
    const copy = join(c.dir, `mirror-${++copies}`);
    await exportMirror(a.ctx, copy);
    const file = [...(await entityFiles(copy))].find(([, t]) => t.includes('name: No Spelling'));
    expect(file).toBeDefined();
    await writeFile(join(copy, 'entities', file?.[0] ?? ''), edit(file?.[1] ?? ''));
    return copy;
  };

  it('refuses a spelling of 201 characters, a Latin letter in the Hebrew one, and a key it does not know', async () => {
    for (const spellings of [
      `\n  latin: ${'x'.repeat(201)}`,
      '\n  hebrew: abc',
      '\n  hebrew: ""',
      '\n  greek: x',
    ]) {
      const bad = await tampered((t) => t.replace('\nname:', `\nspellings:${spellings}\nname:`));
      await expect(importMirror(c.ctx, bad), spellings).rejects.toThrow(MirrorError);
    }
    expect(rows(c)).toEqual([]);
  });

  it('removes the points of a Hebrew spelling that a person typed into the file by hand', async () => {
    const hand = await tampered((t) => t.replace('\nname:', '\nspellings:\n  hebrew: שָׁלוֹם\nname:'));
    await importMirror(c.ctx, hand);
    const stored = sqliteClient(c.ctx.db)
      .prepare("SELECT spellings FROM entities WHERE name = 'No Spelling'")
      .pluck()
      .get() as string;
    expect(JSON.parse(stored)).toEqual({ hebrew: 'שלום' });
  });
});
