// sqlite-only: raw SQLite handle (sqliteClient)
// M9 security review (slice G2), finding G3: in the zip of client X, a reading that only MENTIONS X (its querent is
// another client Y) keeps its text but loses Y's `session` block and photos; a reading of X itself stays complete.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { type EntityView, newId, type ReadingDetail } from '@seshatlas/core';
import { unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attachmentPath } from '../attachments/files.js';
import { attachments } from '../db/schema.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { sqliteClient } from '../db/sqlite.js';

let s: TestServer;
let c: TestClient;
let x: EntityView;
let y: EntityView;
const PHOTO = Buffer.from('zq-g3-photo-bytes-of-yvonne');

const session = (querent: string, fields: Record<string, unknown>, over: Record<string, unknown>) =>
  c
    .ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({
          kind: 'session',
          querent: { type: 'entity', id: querent },
          session: {
            duration_min: 50,
            mode: 'online',
            fee: null,
            currency: null,
            booking_ref: null,
            client_visible_summary: null,
            ...fields,
          },
          ...over,
        }),
      ),
      201,
    )
    .then((r) => r.reading.id);

async function photoOf(readingId: string, bytes: Buffer) {
  const real = createHash('sha256').update(bytes).digest('hex');
  await mkdir(dirname(attachmentPath(s.ctx, real, 'webp')), { recursive: true });
  await writeFile(attachmentPath(s.ctx, real, 'webp'), bytes);
  const owner = sqliteClient(s.ctx.db).prepare('SELECT id FROM users').pluck().get() as string;
  await s.ctx.db.exec(s.ctx.db
    .insert(attachments)
    .values({
      id: newId(),
      user_id: owner,
      owner_type: 'reading',
      owner_id: readingId,
      kind: 'photo',
      mime: 'image/webp',
      bytes: bytes.length,
      sha256: real,
      ext: 'webp',
      width: null,
      height: null,
      caption: null,
      exif_stripped: true,
      created_at: '2026-10-31T17:10:00+08:00',
      deleted_at: null,
    }));
  return real;
}

const unzipped = async (id: string) => {
  const res = await c.get(`/api/entities/${id}/subject-export`);
  expect(res.status).toBe(200);
  return unzipSync(new Uint8Array(await res.arrayBuffer()));
};
const textOf = (f: Record<string, Uint8Array>) =>
  Object.entries(f)
    .filter(([n]) => !n.startsWith('attachments/'))
    .map(([n, b]) => `${n}\n${Buffer.from(b).toString('utf8')}`)
    .join('\n');

let mention: string;
let own: string;
let shaY: string;
let shaX: string;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  x = await c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name: 'Xavier Xu', is_client: true }),
    201,
  );
  y = await c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name: 'Yvonne Yeo', is_client: true }),
    201,
  );
  // Y's session mentions X
  mention = await session(
    y.id,
    {
      fee: 123.45,
      currency: 'EUR',
      booking_ref: 'zq-g3-booking-77',
      client_visible_summary: 'zq-g3-summary-of-Y',
    },
    { question: 'Yvonne Yeo asks about her brother Xavier Xu', mentions: [x.id] },
  );
  shaY = await photoOf(mention, PHOTO);
  // X's own session
  own = await session(
    x.id,
    {
      fee: 80,
      currency: 'MYR',
      booking_ref: 'zq-g3-own-booking',
      client_visible_summary: 'zq-g3-own-summary',
    },
    { question: 'Xavier asks about work' },
  );
  shaX = await photoOf(own, Buffer.from('zq-g3-photo-bytes-of-xavier'));
}, 60_000);
afterAll(() => s.close());

describe('G3: a reading that only mentions the client', () => {
  it('keeps the text and loses the other client’s session block and photos; the client’s own reading stays complete', async () => {
    const files = await unzipped(x.id);
    const mentionMd = Buffer.from(files[`readings/${mention}.md`] ?? []).toString('utf8');
    const mentionYaml = Buffer.from(files[`readings/${mention}.yaml`] ?? []).toString('utf8');
    // the mention text is there (Y's name is replaced, X's own stays)
    expect(mentionMd).toContain('Xavier Xu');
    expect(mentionMd).toContain('asks about her brother');
    expect(mentionMd).not.toContain('Yvonne Yeo');
    // none of Y's session data, in either file or anywhere in the zip
    const all = textOf(files);
    for (const secret of ['zq-g3-booking-77', 'zq-g3-summary-of-Y', '123.45'])
      expect([secret, all.includes(secret)]).toEqual([secret, false]);
    expect(mentionYaml).not.toMatch(/^session:/m);
    expect(mentionMd).not.toMatch(/^session:/m);
    expect(mentionYaml).toMatch(/^attachments: \[\]/m);
    // Y's photo is not in the zip, by name or by bytes
    const names = Object.keys(files);
    expect(names.some((n) => n.includes(shaY))).toBe(false);
    for (const [n, b] of Object.entries(files))
      expect([n, Buffer.from(b).includes(PHOTO)]).toEqual([n, false]);
    // X's own session reading is complete: session block and photo
    const ownYaml = Buffer.from(files[`readings/${own}.yaml`] ?? []).toString('utf8');
    expect(ownYaml).toContain('zq-g3-own-summary');
    expect(ownYaml).toContain('zq-g3-own-booking');
    expect(names).toContain(`attachments/${shaX}.webp`);
  });

  it('does not change what the owner’s own export of Y holds (Y is the querent there)', async () => {
    const files = await unzipped(y.id);
    const yaml = Buffer.from(files[`readings/${mention}.yaml`] ?? []).toString('utf8');
    expect(yaml).toContain('zq-g3-summary-of-Y');
    expect(Object.keys(files)).toContain(`attachments/${shaY}.webp`);
  });
});
