// Attachments (SPEC §5.13, §14.2; docs/IMPLEMENTATION.md §6 "Uploads"). Uploaded bytes are never
// stored or served: they are sniffed, decoded by sharp and re-encoded to WebP with metadata stripped.
import { readFile } from 'node:fs/promises';
import { AppError, LIMITS, newId, shortId } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import sharp from 'sharp';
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
import { MAX_PIXELS, reencode, THUMB_EDGE } from './image.js';

/*@m11*/async function ownAttachment(req: Req, id: string, includeDeleted = false) {
  const row = await req.app.db.row(req.app.db
    .select()
    .from(attachments)
    .where(and(eq(attachments.id, id), eq(attachments.user_id, uid(req)))));
  if (!row || (!includeDeleted && row.deleted_at !== null)) throw notFound('Attachment');
  return row;
}

/** The reading's `attachments` list changed: a non-core edit in place (SPEC §5.2). */
/*@m11*/async function touch(db: Exec, readingId: string, now: string) {
  // scope: by id; every caller ran ownReading or ownAttachment first
  await db.exec(db.update(readings).set({ updated_at: now }).where(eq(readings.id, readingId)));
}

// A trashed reading is read-only (as for PATCH): its photos can be deleted or restored again once the
// reading is restored. Restoring the reading brings back exactly the photos it had when trashed.
/*@m11*/async function setDeleted(req: Req, id: string, deleted: boolean) {
  const a = await ownAttachment(req, id, true);
  await ownReading(req, a.owner_id, true);
  const now = await reqNow(req);
  const deleted_at = deleted ? now : null;
  await req.app.db.tx(async (tx) => {
    // scope: by id after ownAttachment(req, id, true)
    await tx.exec(tx.update(attachments).set({ deleted_at }).where(eq(attachments.id, id)));
    await touch(tx, a.owner_id, now);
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
    await ownReading(req, params.id, true);
    if (body.file.size > LIMITS.attachment_bytes) throw new AppError('PAYLOAD_TOO_LARGE');
    await assertDiskRoom(app);
    const keep = body.keep_metadata === true;
    const { data, width, height } = await reencode(
      Buffer.from(await body.file.arrayBuffer()),
      keep,
    );
    // shortcut: two uploads in flight can both pass and overrun the limit by one photo; upgrade when a limit must be hard
    await assertQuota(app, uid(req), data.byteLength);
    const sha = sha256Hex(data);
    const path = attachmentPath(app, sha, 'webp');
    const now = await reqNow(req);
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
      await ownReading(req, params.id, true); // still live after the await; nothing yields from here to the insert
      await app.db.tx(async (tx) => {
        // scope: row is built above with user_id: uid(req)
        await tx.exec(tx.insert(attachments).values(row));
        await touch(tx, params.id, now);
      });
    });
    return attachmentView(row);
  },

  'GET /api/attachments/:id': /*@m11*/async ({ params }, req) => {
    const a = await ownAttachment(req, params.id);
    const { headers, notModified } = served(
      req,
      `"${a.sha256}"`,
      a.mime,
      `photo-${shortId(a.id)}.${a.ext}`,
    );
    return notModified ?? fileResponse(attachmentPath(req.app, a.sha256, a.ext), headers);
  },

  'GET /api/attachments/:id/thumb': async ({ params }, req) => {
    const a = await ownAttachment(req, params.id);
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

  'DELETE /api/attachments/:id': /*@m11*/async ({ params }, req) => await setDeleted(req, params.id, true),
  'POST /api/attachments/:id/restore': /*@m11*/async ({ params }, req) => await setDeleted(req, params.id, false),
} satisfies Partial<Handlers>;
