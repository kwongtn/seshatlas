// sqlite-only: raw SQLite handle (sqliteClient)
// Per-entity export (SPEC P7, §13): one zip with everything about the entity, nothing else.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type EntityDetail, type EntityView, newId, type ReadingDetail } from '@seshatlas/core';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { attachmentPath } from '../attachments/files.js';
import { attachments, auditEvents } from '../db/schema.js';
import { type TestServer, testServer, threeCard } from '../test/harness.js';
import { sqliteClient } from '../db/sqlite.js';

let s: TestServer;
let alex: string;
let lighthouse: string;
const readingIds: Record<string, string> = {};

const schema = JSON.parse(
  await readFile(new URL('../../../../schemas/entity.v1.json', import.meta.url), 'utf8'),
);
const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true });
addFormats(ajv);
const validateEntity = ajv.compile(schema);

beforeAll(async () => {
  s = await testServer();
  const c = s.client;
  await c.setup();
  const entity = async (body: unknown) =>
    (await c.ok<EntityView>(c.post('/api/entities', body), 201)).id;
  alex = await entity({
    type: 'person',
    name: 'Alex Tan',
    aliases: ['Alex'],
    summary: 'Colleague.',
  });
  lighthouse = await entity({ type: 'project', name: 'Project Lighthouse' });
  await c.ok(
    c.put(`/api/entities/${alex}/links`, {
      links: [{ entity_id: lighthouse, relation: 'works on' }],
    }),
  );
  await c.ok(c.post(`/api/entities/${alex}/consent`, { llm_export: true }), 201);
  await c.ok(
    c.post(`/api/entities/${alex}/stories`, { date: '2026-09-12', text: 'Kept story.' }),
    201,
  );
  const gone = await c.ok<{ id: string }>(
    c.post(`/api/entities/${alex}/stories`, { date: '2026-09-20', text: 'Trashed story.' }),
    201,
  );
  await c.ok(c.delete(`/api/stories/${gone.id}`));
  const post = async (body: unknown) =>
    (await c.ok<ReadingDetail>(c.post('/api/readings', body), 201)).reading.id;
  readingIds.querent = await post(
    threeCard({ question: 'Querent reading', querent: { type: 'entity', id: alex } }),
  );
  readingIds.mention = await post(threeCard({ question: 'Ask about @Alex today' }));
  readingIds.unrelated = await post(threeCard({ question: 'Nothing about anyone' }));
  readingIds.trashed = await post(threeCard({ question: 'Trashed one', mentions: [alex] }));
  await c.ok(c.delete(`/api/readings/${readingIds.trashed}`));

  const photo = Buffer.from('photo bytes of the querent reading');
  const sha = createHash('sha256').update(photo).digest('hex');
  const file = attachmentPath(s.ctx, sha, 'webp');
  await mkdir(join(file, '..'), { recursive: true });
  await writeFile(file, photo);
  await s.ctx.db.exec(s.ctx.db
    .insert(attachments)
    .values({
      id: newId(),
      user_id: sqliteClient(s.ctx.db).prepare('SELECT id FROM users').pluck().get() as string,
      owner_type: 'reading',
      owner_id: readingIds.querent,
      kind: 'photo',
      mime: 'image/webp',
      bytes: photo.length,
      sha256: sha,
      ext: 'webp',
      width: null,
      height: null,
      caption: null,
      exif_stripped: true,
      created_at: '2026-10-31T18:00:00+08:00',
      deleted_at: null,
    }));
}, 60_000);
afterAll(() => s?.close());

describe('GET /api/entities/:id/export', () => {
  it('needs a session and refuses requests started by another site', async () => {
    expect((await s.newClient().get(`/api/entities/${alex}/export`)).status).toBe(401);
    for (const site of ['cross-site', 'same-site']) {
      const res = await s.client.get(`/api/entities/${alex}/export`, {
        headers: { 'sec-fetch-site': site },
      });
      expect(res.status).toBe(403);
      expect(((await res.json()) as { code: string }).code).toBe('CSRF_FAILED');
    }
    expect((await s.client.get(`/api/entities/${newId()}/export`)).status).toBe(404);
  });

  it('zips the entity, its readings and their photos, and records the export by counts only', async () => {
    const res = await s.client.get(`/api/entities/${alex}/export`, {
      headers: { 'sec-fetch-site': 'same-origin' },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/zip');
    const disposition = res.headers.get('content-disposition') ?? '';
    expect(disposition).toMatch(/^attachment; filename="seshatlas-entity-[0-9a-f]{8}\.zip"$/);
    expect(disposition).not.toMatch(/alex/i);
    const zip = new Uint8Array(await res.arrayBuffer());
    const entries = unzipSync(zip);
    const names = Object.keys(entries).sort();
    expect(
      names.filter((n) => !n.startsWith('readings/') && !n.startsWith('attachments/')),
    ).toEqual(['entity.md', 'entity.yaml']);
    expect(names.filter((n) => n.startsWith('attachments/'))).toHaveLength(1);
    const readingFiles = names.filter((n) => n.startsWith('readings/'));
    expect(readingFiles).toHaveLength(3);
    expect(readingFiles.filter((n) => n.startsWith('readings/trash/'))).toHaveLength(1);
    const texts = readingFiles.map((n) => strFromU8(entries[n] ?? new Uint8Array()));
    expect(texts.some((t) => t.includes('Nothing about anyone'))).toBe(false);
    expect(texts.some((t) => t.includes('Querent: [[entities/alex-tan]]'))).toBe(true);

    const front = parse(strFromU8(entries['entity.yaml'] ?? new Uint8Array()));
    expect(validateEntity(front), JSON.stringify(validateEntity.errors)).toBe(true);
    expect(front).toMatchObject({
      schema: 'seshatlas/entity/v1',
      id: alex,
      name: 'Alex Tan',
      consent: { llm_export: true },
      links: [{ entity_id: lighthouse, relation: 'works on' }],
    });
    expect(front.stories.map((x: { text: string }) => x.text)).toEqual(['Kept story.']);
    const md = strFromU8(entries['entity.md'] ?? new Uint8Array());
    expect(md).toContain('## Trash');
    expect(md).toContain('Trashed story.');
    expect(md).toContain('<!-- consent id=');

    const again = new Uint8Array(
      await (await s.client.get(`/api/entities/${alex}/export`)).arrayBuffer(),
    );
    expect(Buffer.from(again).equals(Buffer.from(zip))).toBe(true); // same data, same bytes

    const events = (await s.ctx.db.rows(s.ctx.db
      .select()
      .from(auditEvents)))
      .filter((e) => e.action === 'entity.export');
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ target_type: 'entity', target_id: alex, actor: 'user' });
    expect(events[0]?.details).toEqual({
      readings: 3,
      attachments: 1,
      bytes: zip.byteLength,
      sha256: createHash('sha256').update(zip).digest('hex'),
    });
    expect(JSON.stringify(events)).not.toMatch(/Alex|Lighthouse|story/i);
    const page = await s.client.ok<EntityDetail>(s.client.get(`/api/entities/${alex}`));
    expect(page.left_system.entity_exports).toHaveLength(2);
  });
});
