// sqlite-only: raw SQLite handle (sqliteClient)
// M9 clients in the plain-file mirror (docs/handoffs/m9-contracts.md D4, section 3): the entity file carries `client` as the
// stored string (the contact stays `enc:v1:` ciphertext) and the consent records carry their text version, hash and
// channel; consent texts travel in settings.yaml. A rebuilt database gives the same rows and the same views, and a
// plaintext contact is in no mirror file.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ConsentTextView, EntityDetail, EntityView } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { type TestServer, testServer } from '../test/harness.js';
import { exportMirror } from './export.js';
import { importMirror } from './import.js';

const KEY = Buffer.alloc(32, 9).toString('base64');
const OTHER_KEY = Buffer.alloc(32, 3).toString('base64');
const CONTACT = 'zq-contact-5e41@canary.example';
const INTAKE = 'zq-intake-77aa';

let a: TestServer;
let b: TestServer;
let client: EntityView;
let mirror: string;

async function files(root: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const d of await readdir(root, { recursive: true, withFileTypes: true }))
    if (d.isFile()) {
      const path = join(d.parentPath, d.name);
      out.set(path.slice(root.length + 1), (await readFile(path)).toString('latin1'));
    }
  return out;
}
const rows = (srv: TestServer, sql: string) => sqliteClient(srv.ctx.db).prepare(sql).all();

beforeAll(async () => {
  a = await testServer({ SESHATLAS_FIELD_KEY: KEY });
  b = await testServer({ SESHATLAS_FIELD_KEY: KEY });
  const c = a.client;
  await c.setup();
  await c.ok(c.post('/api/consent-texts', { title: 'Terms', body: 'First text.' }), 201);
  await c.ok(c.post('/api/consent-texts', { title: 'Terms', body: 'Second text.' }), 201);
  client = await c.ok<EntityView>(
    c.post('/api/entities', {
      type: 'person',
      name: 'Clara Client',
      is_client: true,
      client: {
        contact: CONTACT,
        preferred_language: 'en',
        intake_notes: INTAKE,
        referral_source: 'a friend',
        purge_after_months: 36,
      },
    }),
    201,
  );
  await c.ok(c.post('/api/entities', { type: 'person', name: 'Plain Person' }), 201);
  await c.ok(
    c.post(`/api/entities/${client.id}/consent`, {
      llm_export: true,
      text_version: 1,
      channel: 'in_person',
      note: 'signed at the desk',
    }),
    201,
  );
  a.advance(1000);
  await c.ok(
    c.post(`/api/entities/${client.id}/consent`, {
      llm_export: true,
      redaction_min: 'strip',
      text_version: 2,
      channel: 'email',
    }),
    201,
  );
  mirror = join(a.dir, 'mirror');
  await exportMirror(a.ctx, mirror);
}, 60_000);
afterAll(async () => {
  await a.close();
  await b.close();
});

describe('client fields in the mirror', () => {
  it('writes the contact only as ciphertext, in no file as plaintext', async () => {
    const all = await files(mirror);
    const entityFile = [...all].find(([path]) => path.startsWith('entities/clara-client'));
    expect(entityFile?.[1]).toMatch(/^ {2}contact: enc:v1:[A-Za-z0-9+/=]+$/m);
    for (const [path, text] of all)
      expect([path, text.includes('zq-contact')]).toEqual([path, false]);
    // the key itself is in no file either
    for (const [path, text] of all) expect([path, text.includes(KEY)]).toEqual([path, false]);
  });

  it('carries the consent text, version and channel on the consent blocks, and the texts in settings.yaml', async () => {
    const all = await files(mirror);
    const entityFile =
      [...all].find(([path]) => path.startsWith('entities/clara-client'))?.[1] ?? '';
    expect(entityFile).toMatch(
      /<!-- consent [^>]*text_version=1 text_hash=[0-9a-f]{64} channel=in_person [^>]*-->/,
    );
    expect(entityFile).toMatch(/<!-- consent [^>]*text_version=2 [^>]*channel=email /);
    const settings = all.get('settings.yaml') ?? '';
    expect(settings).toContain('consent_texts:');
    expect(settings).toContain('First text.');
  });

  it('rebuilds the same rows, the same files and the same views in an empty database', async () => {
    await importMirror(b.ctx, mirror);
    for (const sql of [
      'SELECT * FROM entities ORDER BY id',
      'SELECT * FROM consent_records ORDER BY id',
      'SELECT id, user_id, version, title, body, text_hash, created_at FROM consent_texts ORDER BY version',
    ])
      expect([sql, rows(b, sql)]).toEqual([sql, rows(a, sql)]);

    const again = join(b.dir, 'mirror-b');
    await exportMirror(b.ctx, again);
    const [x, y] = [await files(mirror), await files(again)];
    x.set('index.yaml', (x.get('index.yaml') ?? '').replace(/^exported_at: .*$/m, ''));
    y.set('index.yaml', (y.get('index.yaml') ?? '').replace(/^exported_at: .*$/m, ''));
    expect(y).toEqual(x);

    await b.client.setup();
    const before = await a.client.ok<EntityDetail>(a.client.get(`/api/entities/${client.id}`));
    const after = await b.client.ok<EntityDetail>(b.client.get(`/api/entities/${client.id}`));
    expect(after).toEqual(before);
    expect(after.entity.client).toMatchObject({
      contact: CONTACT,
      intake_notes: INTAKE,
      contact_locked: false,
    });
    expect(after.consent).toMatchObject({ current_text_version: 2, text_changed: false });
    expect(after.consent.history.map((h) => [h.text_version, h.channel])).toEqual([
      [2, 'email'],
      [1, 'in_person'],
    ]);
    const texts = (srv: TestServer) =>
      srv.client.ok<{ items: ConsentTextView[] }>(srv.client.get('/api/consent-texts'));
    expect(await texts(b)).toEqual(await texts(a));
  });

  it('with another key the imported contact is shown as locked', async () => {
    const c = await testServer({ SESHATLAS_FIELD_KEY: OTHER_KEY });
    try {
      await importMirror(c.ctx, mirror);
      await c.client.setup();
      const e = (await c.client.ok<EntityDetail>(c.client.get(`/api/entities/${client.id}`)))
        .entity;
      expect(e.client).toMatchObject({ contact: null, contact_locked: true, intake_notes: INTAKE });
    } finally {
      await c.close();
    }
  });

  it('refuses a mirror whose contact is not ciphertext', async () => {
    const d = await testServer({ SESHATLAS_FIELD_KEY: KEY });
    try {
      const dir = join(d.dir, 'bad');
      await exportMirror(a.ctx, dir);
      const entityPath = [...(await files(dir)).keys()].find((p) =>
        p.startsWith('entities/clara-client'),
      );
      const full = join(dir, entityPath ?? '');
      await writeFile(
        full,
        (await readFile(full, 'utf8')).replace(/contact: enc:v1:\S+/, 'contact: plain text'),
      );
      await expect(importMirror(d.ctx, dir)).rejects.toThrow(/contact/);
    } finally {
      await d.close();
    }
  });
});
