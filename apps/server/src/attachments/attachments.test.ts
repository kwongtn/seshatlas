import { readdir, readFile } from 'node:fs/promises';
import { crc32 } from 'node:zlib';
import {
  type AttachmentView,
  LIMITS,
  newId,
  PROBLEM_CONTENT_TYPE,
  Problem,
  type ReadingDetail,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { attachments, readings, users } from '../db/schema.js';
import { REVALIDATE } from '../fs.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { attachmentPath } from './files.js';

const CANARY = 'GPSCANARY42';
const PAYLOAD = '<html><script>alert(1)</script></html>';

/** 40x20 JPEG tagged orientation 6 (stored as 20x40), with camera tags and a GPS IFD. */
const photo = () =>
  sharp({ create: { width: 40, height: 20, channels: 3, background: '#c33' } })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .withExif({
      IFD0: { Make: 'AcmeCam', Model: 'X1' },
      IFD2: { DateTimeOriginal: '2026:10:31 17:48:00' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '3/1 8/1 0/1', GPSMapDatum: CANARY },
    })
    .toBuffer();

let s: TestServer;
let c: TestClient;
let readingId: string;

beforeEach(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  readingId = await newReading();
});
afterEach(() => s.close());

async function newReading() {
  return (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()))).reading.id;
}

function form(
  bytes: Uint8Array,
  name = 'photo.jpg',
  type = 'image/jpeg',
  fields: Record<string, string> = {},
) {
  const f = new FormData();
  f.set('file', new File([bytes as Uint8Array<ArrayBuffer>], name, { type }));
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

const upload = (
  bytes: Uint8Array,
  opts: { name?: string; type?: string; fields?: Record<string, string>; id?: string } = {},
) =>
  c.request('POST', `/api/readings/${opts.id ?? readingId}/attachments`, {
    form: form(bytes, opts.name, opts.type, opts.fields),
  });

const uploaded = async (bytes: Uint8Array, opts: Parameters<typeof upload>[1] = {}) =>
  c.ok<AttachmentView>(upload(bytes, opts), 201);

const stored = (a: AttachmentView) => readFile(attachmentPath(s.ctx, a.sha256, 'webp'));

async function problem(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get('content-type')).toContain(PROBLEM_CONTENT_TYPE);
  const body = Problem.parse(await res.json());
  expect(body.code).toBe(code);
  return body;
}

const detail = () => c.ok<ReadingDetail>(c.get(`/api/readings/${readingId}`));

describe('upload', () => {
  it('re-encodes a JPEG, serves it and its thumbnail, and lists it on the reading', async () => {
    const input = await photo();
    const a = await uploaded(input, { fields: { caption: '  the spread  ' } });
    expect(a).toMatchObject({
      owner_id: readingId,
      kind: 'photo',
      mime: 'image/webp',
      caption: 'the spread',
    });
    expect(a.exif_stripped).toBe(true);
    const bytes = await stored(a);
    expect(bytes.equals(input)).toBe(false);
    expect((await sharp(bytes).metadata()).format).toBe('webp');
    expect(a.bytes).toBe(bytes.length);

    const res = await c.get(a.url);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/webp');
    expect(res.headers.get('content-disposition')).toBe(
      `inline; filename="photo-${a.id.slice(0, 8)}.webp"`,
    );
    expect(res.headers.get('cache-control')).toBe(REVALIDATE);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Buffer.from(await res.arrayBuffer()).equals(bytes)).toBe(true);

    const thumb = await c.get(a.thumb_url);
    expect(thumb.status).toBe(200);
    expect(thumb.headers.get('content-type')).toBe('image/webp');
    expect((await sharp(Buffer.from(await thumb.arrayBuffer())).metadata()).format).toBe('webp');

    const d = await detail();
    expect(d.attachments.map((x) => x.id)).toEqual([a.id]);
    expect(d.reading.attachments).toEqual([a.id]);
  });

  it('re-encodes a PNG and caps the stored size at 4096 px and the thumbnail at 480 px', async () => {
    const png = await sharp({
      create: { width: 5000, height: 1000, channels: 4, background: '#0a0' },
    })
      .png()
      .toBuffer();
    const a = await uploaded(png, { name: 'wide.png', type: 'image/png' });
    expect([a.width, a.height]).toEqual([4096, 819]);
    const meta = await sharp(await stored(a)).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['webp', 4096, 819]);
    const thumb = await sharp(
      Buffer.from(await (await c.get(a.thumb_url)).arrayBuffer()),
    ).metadata();
    expect([thumb.width, thumb.height]).toEqual([480, 96]);
  });

  it('accepts AVIF (decodable by the bundled libvips) and stores WebP', async () => {
    const avif = await sharp({ create: { width: 30, height: 20, channels: 3, background: '#33c' } })
      .avif()
      .toBuffer();
    const a = await uploaded(avif, { name: 'p.avif', type: 'image/avif' });
    expect([a.mime, a.width, a.height]).toEqual(['image/webp', 30, 20]);
  });

  it('applies EXIF orientation 6 (width and height swap)', async () => {
    const a = await uploaded(await photo());
    expect([a.width, a.height]).toEqual([20, 40]);
    const meta = await sharp(await stored(a)).metadata();
    expect([meta.width, meta.height]).toEqual([20, 40]);
    expect(meta.orientation ?? 1).toBe(1);
  });

  it('strips all metadata, GPS included, by default', async () => {
    const input = await photo();
    expect(input.includes(CANARY)).toBe(true);
    const a = await uploaded(input);
    const bytes = await stored(a);
    const meta = await sharp(bytes).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    expect(meta.iptc).toBeUndefined();
    expect(bytes.includes(CANARY)).toBe(false);
    expect(bytes.includes('AcmeCam')).toBe(false);
  });

  it('keep_metadata keeps camera and date tags but never GPS', async () => {
    const a = await uploaded(await photo(), { fields: { keep_metadata: 'true' } });
    expect(a.exif_stripped).toBe(false);
    expect([a.width, a.height]).toEqual([20, 40]);
    const bytes = await stored(a);
    const exif = (await sharp(bytes).metadata()).exif;
    expect(exif).toBeDefined();
    for (const kept of ['AcmeCam', 'X1', '2026:10:31 17:48:00'])
      expect(exif?.includes(kept)).toBe(true);
    expect(bytes.includes(CANARY)).toBe(false);
    const thumb = Buffer.from(await (await c.get(a.thumb_url)).arrayBuffer());
    expect(thumb.includes('AcmeCam')).toBe(false);
  });

  it('stores identical uploads once (content addressing)', async () => {
    const input = await photo();
    const a = await uploaded(input);
    const b = await uploaded(input, { id: await newReading() });
    expect(b.id).not.toBe(a.id);
    expect(b.sha256).toBe(a.sha256);
    const dir = await readdir(attachmentPath(s.ctx, a.sha256, 'webp').replace(/\/[^/]+$/, ''));
    expect(dir).toEqual([`${a.sha256}.webp`]);
    expect((await c.get(b.url)).status).toBe(200);
  });
});

describe('hostile files', () => {
  it('re-encodes a JPEG polyglot so the appended HTML never reaches storage', async () => {
    const poly = Buffer.concat([await photo(), Buffer.from(PAYLOAD)]);
    const a = await uploaded(poly);
    const bytes = await stored(a);
    expect(bytes.includes('<script')).toBe(false);
    expect(Buffer.from(await (await c.get(a.url)).arrayBuffer()).includes('<script')).toBe(false);
  });

  it('rejects files whose magic bytes are not an accepted image with 415', async () => {
    const cases: [string, string, string][] = [
      [PAYLOAD, 'photo.jpg', 'image/jpeg'],
      ['just some text', 'photo.png', 'image/png'],
      [
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
        'photo.svg',
        'image/svg+xml',
      ],
      ['GIF89a\x01\x00\x01\x00', 'photo.gif', 'image/gif'],
    ];
    for (const [body, name, type] of cases)
      await problem(
        await upload(Buffer.from(body, 'latin1'), { name, type }),
        415,
        'UNSUPPORTED_MEDIA_TYPE',
      );
  });

  it('rejects a truncated or corrupt image with 422 IMAGE_UNREADABLE', async () => {
    const jpeg = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#123' } })
      .jpeg()
      .toBuffer();
    for (const bytes of [
      jpeg.subarray(0, jpeg.length - 40),
      Buffer.from([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0]),
    ]) {
      const p = await problem(await upload(bytes), 422, 'VALIDATION_FAILED');
      expect(p.errors?.[0]).toMatchObject({ code: 'IMAGE_UNREADABLE', pointer: '/body/file' });
    }
  });

  it('rejects a non-image ISO BMFF file (MP4 brand) without storing it', async () => {
    const mp4 = Buffer.from('\0\0\0\x18ftypisom\0\0\0\0isomiso2\0\0\0\x08free', 'latin1');
    const res = await upload(mp4, { name: 'photo.avif', type: 'image/avif' });
    expect([415, 422]).toContain(res.status);
    expect(res.headers.get('content-type')).toContain(PROBLEM_CONTENT_TYPE);
  });

  it('rejects a pixel bomb from its header with 413', async () => {
    const png = Buffer.from(
      await sharp({ create: { width: 1, height: 1, channels: 3, background: '#000' } })
        .png()
        .toBuffer(),
    );
    png.writeUInt32BE(20000, 16); // IHDR width
    png.writeUInt32BE(20000, 20); // IHDR height
    png.writeUInt32BE(crc32(png.subarray(12, 29)), 29);
    expect((await sharp(png, { limitInputPixels: false }).metadata()).width).toBe(20000);
    const p = await problem(
      await upload(png, { name: 'bomb.png', type: 'image/png' }),
      413,
      'PAYLOAD_TOO_LARGE',
    );
    expect(p.detail).toContain('megapixels');
  });

  it('rejects a body over the attachment limit with 413', async () => {
    const big = new Uint8Array(LIMITS.attachment_bytes + 128 * 1024);
    big.set([0xff, 0xd8, 0xff]);
    // Pre-serialised: undici's FormData stream throws if the server cancels it mid-stream in-process.
    const multipart = new Request('http://x', { method: 'POST', body: form(big) });
    const headers = { 'content-type': multipart.headers.get('content-type') ?? '' };
    const body = await multipart.arrayBuffer();
    const path = `/api/readings/${readingId}/attachments`;
    await problem(await c.request('POST', path, { body, headers }), 413, 'PAYLOAD_TOO_LARGE');
    const declared = { ...headers, 'content-length': String(body.byteLength) };
    await problem(
      await c.request('POST', path, { body, headers: declared }),
      413,
      'PAYLOAD_TOO_LARGE',
    );
  });
});

describe('access', () => {
  it('needs a session and the CSRF header', async () => {
    const jpeg = await photo();
    const anon = s.newClient();
    await anon.get('/api/session');
    await problem(
      await anon.request('POST', `/api/readings/${readingId}/attachments`, { form: form(jpeg) }),
      401,
      'UNAUTHENTICATED',
    );
    await problem(
      await c.request('POST', `/api/readings/${readingId}/attachments`, {
        form: form(jpeg),
        noCsrf: true,
      }),
      403,
      'CSRF_FAILED',
    );
    const a = await uploaded(jpeg);
    await problem(await anon.get(a.url), 401, 'UNAUTHENTICATED');
    await problem(await c.delete(`/api/attachments/${a.id}`, { noCsrf: true }), 403, 'CSRF_FAILED');
  });

  it('404s for unknown ids, trashed readings and another user’s attachments', async () => {
    const jpeg = await photo();
    await problem(await upload(jpeg, { id: newId() }), 404, 'NOT_FOUND');
    const a = await uploaded(jpeg);
    for (const path of [
      `/api/attachments/${newId()}`,
      `/api/attachments/${newId()}/thumb`,
      `/api/attachments/${readingId}`,
    ])
      await problem(await c.get(path), 404, 'NOT_FOUND');
    await problem(await c.delete(`/api/attachments/${newId()}`), 404, 'NOT_FOUND');
    await problem(await c.post(`/api/attachments/${newId()}/restore`), 404, 'NOT_FOUND');

    const other = await newReading();
    await c.ok(c.delete(`/api/readings/${other}`));
    await problem(await upload(jpeg, { id: other }), 404, 'NOT_FOUND');

    const eve = newId();
    await s.ctx.db.exec(
      s.ctx.db
        .insert(users)
        .values({ id: eve, passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
    );
    await s.ctx.db.exec(
      s.ctx.db.update(readings).set({ user_id: eve }).where(eq(readings.id, readingId)),
    );
    await s.ctx.db.exec(
      s.ctx.db.update(attachments).set({ user_id: eve }).where(eq(attachments.id, a.id)),
    );
    await problem(await c.get(a.url), 404, 'NOT_FOUND');
    await problem(await c.get(a.thumb_url), 404, 'NOT_FOUND');
    await problem(await c.delete(`/api/attachments/${a.id}`), 404, 'NOT_FOUND');
    await problem(await upload(jpeg), 404, 'NOT_FOUND');
  });
});

describe('soft delete', () => {
  it('hides the attachment from the reading and from GET; restore brings it back', async () => {
    const a = await uploaded(await photo());
    const del = await c.ok<{ id: string; deleted_at: string | null }>(
      c.delete(`/api/attachments/${a.id}`),
    );
    expect(del.id).toBe(a.id);
    expect(del.deleted_at).not.toBeNull();
    const d = await detail();
    expect(d.attachments).toEqual([]);
    expect(d.reading.attachments).toEqual([]);
    await problem(await c.get(a.url), 404, 'NOT_FOUND');
    await problem(await c.get(a.thumb_url), 404, 'NOT_FOUND');

    const back = await c.ok<{ deleted_at: string | null }>(
      c.post(`/api/attachments/${a.id}/restore`),
    );
    expect(back.deleted_at).toBeNull();
    expect((await detail()).attachments.map((x) => x.id)).toEqual([a.id]);
    expect((await c.get(a.url)).status).toBe(200);
  });

  it('leaves the photos of a trashed reading as they were until the reading is restored', async () => {
    const a = await uploaded(await photo());
    await c.ok(c.delete(`/api/attachments/${a.id}`));
    await c.ok(c.delete(`/api/readings/${readingId}`));
    await problem(await c.post(`/api/attachments/${a.id}/restore`), 404, 'NOT_FOUND');
    await c.ok(c.post(`/api/readings/${readingId}/restore`));
    await c.ok(c.post(`/api/attachments/${a.id}/restore`));
    expect((await detail()).attachments.map((x) => x.id)).toEqual([a.id]);
  });
});

describe('withFileLock', () => {
  it('runs work on one hash strictly in order, even after a failure', async () => {
    const { withFileLock } = await import('./files.js');
    const order: string[] = [];
    const slow = withFileLock('a', async () => {
      await new Promise((r) => setTimeout(r, 20));
      order.push('first');
      throw new Error('boom');
    });
    const fast = withFileLock('a', async () => {
      order.push('second');
    });
    await expect(slow).rejects.toThrow('boom');
    await fast;
    expect(order).toEqual(['first', 'second']);
  });
});

describe('caching (S7, E2E-005)', () => {
  const ask = (client: TestClient, url: string, etag?: string) =>
    client.get(url, etag === undefined ? {} : { headers: { 'if-none-match': etag } });

  it('revalidates photos and thumbnails every time: no-cache, strong ETag, 304 with the session', async () => {
    const a = await uploaded(await photo());
    for (const [url, suffix] of [
      [a.url, ''],
      [a.thumb_url, '-thumb'],
    ] as const) {
      const first = await ask(c, url);
      expect(first.status).toBe(200);
      expect(first.headers.get('cache-control')).toBe('private, no-cache');
      expect(first.headers.get('cache-control')).not.toMatch(/max-age|immutable|public/);
      const etag = first.headers.get('etag') ?? '';
      expect(etag).toBe(`"${a.sha256}${suffix}"`); // strong, from the content hash
      await first.arrayBuffer();

      for (const header of [etag, `W/${etag}`, `"x", ${etag}`, '*']) {
        const res = await ask(c, url, header);
        expect([header, res.status]).toEqual([header, 304]);
        expect(await res.text()).toBe('');
        expect(res.headers.get('etag')).toBe(etag);
        expect(res.headers.get('cache-control')).toBe('private, no-cache');
        expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      }
      const other = await ask(c, url, '"something-else"');
      expect(other.status).toBe(200);
      await other.arrayBuffer();
    }
  });

  it('never answers a conditional request without a valid session, or for a deleted photo', async () => {
    const a = await uploaded(await photo());
    const etag = (await ask(c, a.url)).headers.get('etag') ?? '';
    const thumbEtag = (await ask(c, a.thumb_url)).headers.get('etag') ?? '';
    const stranger = s.newClient();
    const same = (x: Response) => [x.status, x.headers.get('content-type')];
    for (const [url, tag] of [
      [a.url, etag],
      [a.thumb_url, thumbEtag],
    ] as const)
      for (const header of [undefined, tag, '*']) {
        const res = await ask(stranger, url, header);
        expect(same(res), `${url} ${header}`).toEqual([401, PROBLEM_CONTENT_TYPE]);
        expect(res.headers.get('etag')).toBeNull();
      }

    // The same holds right after logout, with the very cookie the browser still holds.
    const cookie = [...c.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    await c.ok(c.post('/api/logout'));
    for (const [url, tag] of [
      [a.url, etag],
      [a.thumb_url, thumbEtag],
    ] as const) {
      const res = await s.app.request(url, { headers: { cookie, 'if-none-match': tag } });
      expect(res.status, url).toBe(401);
    }

    // A trashed photo is gone for conditional requests too.
    await c.login();
    await c.ok(c.delete(`/api/attachments/${a.id}`));
    for (const [url, tag] of [
      [a.url, etag],
      [a.thumb_url, thumbEtag],
    ] as const)
      expect((await ask(c, url, tag)).status, url).toBe(404);
  });

  it('asks the browser to drop its HTTP cache on logout, and only then', async () => {
    const before = await c.get('/api/session');
    expect(before.headers.get('clear-site-data')).toBeNull();
    const out = await c.post('/api/logout');
    expect(out.status).toBe(200);
    expect(out.headers.get('clear-site-data')).toBe('"cache"');
    expect((await c.login()).headers.get('clear-site-data')).toBeNull();
  });
});
