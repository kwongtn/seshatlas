// Attachments (SPEC §5.13, §14.2; docs/IMPLEMENTATION.md §6 "Uploads"). Uploaded bytes are never
// stored or served: they are sniffed, decoded by sharp and re-encoded to WebP with metadata stripped.
import { readFile } from 'node:fs/promises';
import { AppError, LIMITS, newId, shortId } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import sharp, { type Exif } from 'sharp';
import { sha256Hex } from '../auth/crypto.js';
import type { Exec } from '../db/open.js';
import { attachments, readings } from '../db/schema.js';
import { etagMatches, exists, fileResponse, REVALIDATE, writeAtomic } from '../fs.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { ownReading } from '../readings/routes.js';
import { attachmentView } from '../readings/views.js';
import { reqNow } from '../time.js';
import { assertDiskRoom, assertQuota, attachmentPath, thumbPath, withFileLock } from './files.js';

// Caps: 50 MP input (a 48 MP phone photo passes, a pixel bomb does not; checked from the header before
// any pixel is decoded), stored long edge 4096 px, thumbnails 480 px. Bytes: LIMITS.attachment_bytes.
const MAX_PIXELS = 50_000_000;
const MAX_EDGE = 4096;
const THUMB_EDGE = 480;

type Format = 'jpeg' | 'png' | 'webp' | 'heif';

function sniff(b: Buffer): Format | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.toString('latin1', 0, 8) === '\x89PNG\r\n\x1a\n') return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP')
    return 'webp';
  if (b.toString('latin1', 4, 8) === 'ftyp') return 'heif'; // ISO BMFF; only AV1 (AVIF) passes below
  return null;
}

const unsupported = () =>
  new AppError('UNSUPPORTED_MEDIA_TYPE', { detail: 'Upload a JPEG, PNG, WebP or AVIF photo' });

const unreadable = () =>
  new AppError('VALIDATION_FAILED', {
    errors: [
      {
        code: 'IMAGE_UNREADABLE',
        detail: 'The image is damaged or incomplete',
        pointer: '/body/file',
      },
    ],
  });

/**
 * keep_metadata: Make and Model (IFD0) and DateTimeOriginal (Exif IFD), read with a bounded TIFF
 * walk. Sharp cannot drop single tags, so this whitelist is rewritten and the GPS IFD never is.
 */
function keptExif(exif: Buffer | undefined): Exif {
  if (!exif) return {};
  try {
    const t = exif.subarray(exif.toString('latin1', 0, 6) === 'Exif\0\0' ? 6 : 0);
    const le = t.toString('latin1', 0, 2) === 'II';
    const u16 = (o: number) => (le ? t.readUInt16LE(o) : t.readUInt16BE(o));
    const u32 = (o: number) => (le ? t.readUInt32LE(o) : t.readUInt32BE(o));
    let sub = 0;
    /** The short printable ASCII values of one IFD by tag; notes the Exif sub-IFD offset. */
    const ascii = (ifd: number) => {
      const out: Record<number, string> = {};
      for (let i = 0, n = u16(ifd); i < n; i++) {
        const e = ifd + 2 + i * 12;
        const [tag, type, count] = [u16(e), u16(e + 2), u32(e + 4)];
        if (tag === 0x8769) sub = u32(e + 8);
        if (type !== 2 || count > 64) continue;
        const at = count <= 4 ? e + 8 : u32(e + 8);
        const v = t
          .toString('latin1', at, at + count)
          .replace(/[^\x20-\x7e]/g, '')
          .trim();
        if (v) out[tag] = v;
      }
      return out;
    };
    const ifd0 = ascii(u32(4));
    const exifIfd = sub ? ascii(sub) : {};
    const dir = (entries: [string, string | undefined][]) =>
      Object.fromEntries(entries.filter((kv): kv is [string, string] => kv[1] !== undefined));
    return {
      IFD0: dir([
        ['Make', ifd0[0x010f]],
        ['Model', ifd0[0x0110]],
      ]),
      IFD2: dir([['DateTimeOriginal', exifIfd[0x9003]]]),
    };
  } catch {
    return {}; // unreadable EXIF keeps nothing
  }
}

async function reencode(input: Buffer, keep: boolean) {
  const format = sniff(input);
  if (!format) throw unsupported();
  // Header only (no pixels decoded), so a tiny file declaring 20000x20000 costs nothing.
  const meta = await sharp(input, { limitInputPixels: false })
    .metadata()
    .catch(() => {
      throw unreadable();
    });
  // Polyglot defence: the decoder must agree with the magic bytes. HEIC (hevc) is not decodable here.
  if (meta.format !== format || (format === 'heif' && meta.compression !== 'av1'))
    throw unsupported();
  if (meta.width * meta.height > MAX_PIXELS)
    throw new AppError('PAYLOAD_TOO_LARGE', {
      detail: `Photos may have up to ${MAX_PIXELS / 1e6} megapixels`,
    });
  let img = sharp(input, { limitInputPixels: MAX_PIXELS, failOn: 'truncated' })
    .autoOrient()
    .resize(MAX_EDGE, MAX_EDGE, { fit: 'inside', withoutEnlargement: true });
  if (keep) img = img.keepIccProfile().withExif(keptExif(meta.exif));
  try {
    const { data, info } = await img.webp({ quality: 85 }).toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch {
    throw unreadable();
  }
}

function ownAttachment(req: Req, id: string, includeDeleted = false) {
  const row = req.app.db
    .select()
    .from(attachments)
    .where(and(eq(attachments.id, id), eq(attachments.user_id, uid(req))))
    .get();
  if (!row || (!includeDeleted && row.deleted_at !== null)) throw notFound('Attachment');
  return row;
}

/** The reading's `attachments` list changed: a non-core edit in place (SPEC §5.2). */
function touch(db: Exec, readingId: string, now: string) {
  // scope: by id; every caller ran ownReading or ownAttachment first
  db.update(readings).set({ updated_at: now }).where(eq(readings.id, readingId)).run();
}

// A trashed reading is read-only (as for PATCH): its photos can be deleted or restored again once the
// reading is restored. Restoring the reading brings back exactly the photos it had when trashed.
function setDeleted(req: Req, id: string, deleted: boolean) {
  const a = ownAttachment(req, id, true);
  ownReading(req, a.owner_id, true);
  const now = reqNow(req);
  const deleted_at = deleted ? now : null;
  req.app.db.transaction((tx) => {
    // scope: by id after ownAttachment(req, id, true)
    tx.update(attachments).set({ deleted_at }).where(eq(attachments.id, id)).run();
    touch(tx, a.owner_id, now);
  });
  return { id, deleted_at };
}

/**
 * Headers for a photo or thumbnail (S7, E2E-005): revalidated on every use, with a strong ETag taken
 * from the content hash. The caller has already checked the session and ownership, so a conditional
 * request gets its 304 only after that: without a session it is a 401 like any other request.
 */
function served(req: Req, etag: string, type: string, name: string) {
  const headers = {
    'content-type': type,
    'content-disposition': `inline; filename="${name}"`,
    'cache-control': REVALIDATE,
    etag,
  };
  const notModified = etagMatches(req.c.req.header('if-none-match'), etag);
  return {
    headers,
    notModified: notModified ? new Response(null, { status: 304, headers }) : null,
  };
}

export const attachmentHandlers = {
  'POST /api/readings/:id/attachments': async ({ params, body }, req) => {
    const { app } = req;
    ownReading(req, params.id, true);
    if (body.file.size > LIMITS.attachment_bytes) throw new AppError('PAYLOAD_TOO_LARGE');
    await assertDiskRoom(app);
    const keep = body.keep_metadata === true;
    const { data, width, height } = await reencode(
      Buffer.from(await body.file.arrayBuffer()),
      keep,
    );
    // shortcut: two uploads in flight can both pass and overrun the limit by one photo; upgrade when a limit must be hard
    assertQuota(app, uid(req), data.byteLength);
    const sha = sha256Hex(data);
    const path = attachmentPath(app, sha, 'webp');
    const now = reqNow(req);
    const row = {
      id: newId(),
      user_id: uid(req),
      owner_type: 'reading',
      owner_id: params.id,
      kind: 'photo',
      mime: 'image/webp',
      bytes: data.byteLength,
      sha256: sha,
      ext: 'webp',
      width,
      height,
      caption: body.caption || null,
      exif_stripped: !keep,
      created_at: now,
      deleted_at: null,
    } as const;
    await withFileLock(sha, async () => {
      await writeAtomic(path, data); // content-addressed: same bytes, one file; always written so a photo another account holds takes the same time (T14)
      ownReading(req, params.id, true); // still live after the await; nothing yields from here to the insert
      app.db.transaction((tx) => {
        // scope: row is built above with user_id: uid(req)
        tx.insert(attachments).values(row).run();
        touch(tx, params.id, now);
      });
    });
    return attachmentView(row);
  },

  'GET /api/attachments/:id': ({ params }, req) => {
    const a = ownAttachment(req, params.id);
    const { headers, notModified } = served(
      req,
      `"${a.sha256}"`,
      a.mime,
      `photo-${shortId(a.id)}.${a.ext}`,
    );
    return notModified ?? fileResponse(attachmentPath(req.app, a.sha256, a.ext), headers);
  },

  'GET /api/attachments/:id/thumb': async ({ params }, req) => {
    const a = ownAttachment(req, params.id);
    const { headers, notModified } = served(
      req,
      `"${a.sha256}-thumb"`,
      'image/webp',
      `photo-${shortId(a.id)}-thumb.webp`,
    );
    if (notModified) return notModified;
    const path = thumbPath(req.app, a.sha256);
    // Rendered on first request from the stored (already clean) file, so a backup without thumbs/ heals.
    if (!(await exists(path))) {
      const stored = await readFile(attachmentPath(req.app, a.sha256, a.ext)).catch(() => {
        throw notFound('Attachment');
      });
      const thumb = await sharp(stored, { limitInputPixels: MAX_PIXELS })
        .resize(THUMB_EDGE, THUMB_EDGE, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();
      await writeAtomic(path, thumb);
    }
    return fileResponse(path, headers);
  },

  'DELETE /api/attachments/:id': ({ params }, req) => setDeleted(req, params.id, true),
  'POST /api/attachments/:id/restore': ({ params }, req) => setDeleted(req, params.id, false),
} satisfies Partial<Handlers>;
