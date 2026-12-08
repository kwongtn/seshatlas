// sqlite-only: raw SQLite handle (sqliteClient)
// MU.6b (T12/T13): "Download my data" is a stream that reads one photo per turn. Built whole, a 512 MiB photo set took about a gigabyte of
// memory (measured: twice the photo bytes), more than the shipped Kubernetes limit, so one member pressing Download could take the
// server down for everybody. These tests pin the shape that keeps it small: no photo is read before the response is out, photos
// are read as the reader asks, a reader that leaves frees its slot and leaves no audit line, and the zip is whole when it ends.
import { strFromU8, unzipSync } from 'fflate';
import sharp from 'sharp';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { seedAccount } from '../mirror/testing.js';
import { type TestServer, testServer } from '../test/harness.js';

const reads = vi.hoisted(() => ({ photos: 0 }));
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>();
  return {
    ...real,
    readFile: ((path: unknown, ...rest: unknown[]) => {
      if (String(path).includes('/attachments/')) reads.photos++;
      return (real.readFile as (...a: unknown[]) => unknown)(path, ...rest);
    }) as typeof real.readFile,
  };
});

let s: TestServer;
const PHOTOS = 4;
beforeAll(async () => {
  s = await testServer();
  await s.client.setup('Ada');
  const seeded = await seedAccount(s.client, 'A', 1);
  for (let n = 2; n <= PHOTOS; n++) {
    const f = new FormData();
    const bytes = await sharp({
      create: {
        width: 30 + n,
        height: 20 + n,
        channels: 3,
        background: { r: 20 * n, g: 60, b: 90 },
      },
    })
      .png()
      .toBuffer();
    f.set('file', new File([bytes as Uint8Array<ArrayBuffer>], 'p.png', { type: 'image/png' }));
    await s.client.ok(
      s.client.request('POST', `/api/readings/${seeded.reading}/attachments`, { form: f }),
      201,
    );
  }
}, 60_000);
afterAll(() => s.close());

const audit = () =>
  sqliteClient(s.ctx.db)
    .prepare(`SELECT details FROM audit_events WHERE action = 'account.export'`)
    .all() as {
    details: string;
  }[];

it('reads no photo before the response is out, and reads them as the reader asks', async () => {
  reads.photos = 0;
  const res = await s.client.get('/api/me/export');
  expect(res.status).toBe(200);
  expect(reads.photos, 'photos read before the first byte was asked for').toBe(0);
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  const first = await reader.read();
  expect(first.done).toBe(false);
  expect(reads.photos, 'photos read for the first chunk').toBeLessThan(PHOTOS);
  const chunks: Uint8Array[] = [first.value as Uint8Array];
  for (let r = await reader.read(); !r.done; r = await reader.read()) chunks.push(r.value);
  expect(reads.photos).toBe(PHOTOS);
  // the zip is whole
  const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.length;
  }
  const files = unzipSync(bytes);
  expect(Object.keys(files).filter((n) => n.startsWith('attachments/'))).toHaveLength(PHOTOS);
  expect(strFromU8(files['index.yaml'] ?? new Uint8Array())).toContain('schema');
  // recorded when the last byte went out, with the size
  const rows = audit();
  expect(rows).toHaveLength(1);
  expect(JSON.parse(rows[0]?.details ?? '{}')).toMatchObject({
    attachments: PHOTOS,
    bytes: bytes.length,
  });
});

it('a reader that leaves frees its slot, and nothing is recorded for a download that did not finish', async () => {
  const before = audit().length;
  const res = await s.client.get('/api/me/export');
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  await reader.read();
  expect((await s.client.get('/api/me/export')).status).toBe(429); // the slot is held while the download is open
  await reader.cancel();
  const again = await s.client.get('/api/me/export');
  expect(again.status).toBe(200);
  await again.arrayBuffer();
  expect(audit().length).toBe(before + 1); // only the finished one
});
