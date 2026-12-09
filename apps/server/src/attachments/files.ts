// Content-addressed attachment storage (SPEC §14.2): attachments/<sha[0:2]>/<sha>.<ext> and the same
// layout under thumbs/. Several records may share one file, so files go only when no row needs them.
import { rm, statfs } from 'node:fs/promises';
import { AppError } from '@seshatlas/core';
import { eq, sum } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { attachments, users } from '../db/schema.js';
import { safeJoin } from '../fs.js';
import { instanceDoc } from '../settings/instance.js';

const SHA = /^[0-9a-f]{64}$/;
const EXT = /^[a-z0-9]{1,8}$/;

export function attachmentPath(app: AppContext, sha: string, ext: string): string {
  if (!SHA.test(sha) || !EXT.test(ext)) throw new Error('bad attachment address');
  return safeJoin(app.paths.attachments, sha.slice(0, 2), `${sha}.${ext}`);
}

export function thumbPath(app: AppContext, sha: string): string {
  if (!SHA.test(sha)) throw new Error('bad attachment address');
  return safeJoin(app.paths.thumbs, sha.slice(0, 2), `${sha}.webp`);
}

const locks = new Map<string, Promise<unknown>>();

/**
 * Serialises work on one content-addressed file in this process, so "is it still referenced? then
 * delete" (purge) never interleaves with "file exists? then insert a row using it" (upload).
 */
export async function withFileLock<T>(sha: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(sha) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => undefined);
  locks.set(sha, tail);
  try {
    return await run;
  } finally {
    if (locks.get(sha) === tail) locks.delete(sha);
  }
}

/** Deletes stored files whose hash no attachment row references any more. */
export async function removeUnreferencedFiles(
  app: AppContext,
  files: readonly { sha: string; ext: string }[],
): Promise<void> {
  for (const { sha, ext } of files)
    await withFileLock(sha, async () => {
      // scope: content-addressed files: any row of any user keeps the shared file alive (deliberate)
      const still = await app.db.row(
        app.db.select({ id: attachments.id }).from(attachments).where(eq(attachments.sha256, sha)),
      );
      if (still) return;
      await rm(attachmentPath(app, sha, ext), { force: true });
      await rm(thumbPath(app, sha), { force: true });
    });
}

/** Uploads and pack imports are refused when the data directory has less than this free (plan 3.2 "Quotas", T12). */
export const MIN_FREE_BYTES = 1024 ** 3;

/** The free-space probe; an object so a test can stand in for the disk. */
export const disk = {
  async freeBytes(dir: string): Promise<number> {
    const s = await statfs(dir);
    return s.bavail * s.bsize;
  },
};

/**
 * DISK_LOW when the data directory has under 1 GiB free. It looks at the disk only, never at the request, so an upload of a photo
 * the server already holds (same hash, another account) is answered like any other (T14).
 */
export async function assertDiskRoom(app: AppContext): Promise<void> {
  // shortcut: a filesystem that cannot say how much is free is let through; upgrade if one turns up in a deployment
  const free = await disk.freeBytes(app.paths.data).catch(() => Number.POSITIVE_INFINITY);
  if (free < MIN_FREE_BYTES) throw new AppError('DISK_LOW');
}

/**
 * QUOTA_EXCEEDED when the account's attachment rows (trashed ones too: the files are still there) plus `adding` bytes pass its
 * limit: its own `quota_bytes`, else the instance default, else none. Counts row bytes, not files, so it does not depend on
 * whether another account holds the same photo (T14). A check that must hold for the write that follows it runs inside that
 * write's transaction: pass its `tx` as `db` (the instance default is read through `app.db`, which joins the open transaction).
 */
export async function assertQuota(
  app: AppContext,
  userId: string,
  adding: number,
  db: Exec = app.db,
): Promise<void> {
  const own = (
    await db.row(db.select({ q: users.quota_bytes }).from(users).where(eq(users.id, userId)))
  )?.q;
  const limit = own ?? (await instanceDoc(app)).default_quota_bytes;
  if (limit === null || limit === undefined) return;
  const held = Number(
    (
      await db.row(
        db
          .select({ n: sum(attachments.bytes) })
          .from(attachments)
          .where(eq(attachments.user_id, userId)),
      )
    )?.n ?? 0,
  );
  if (held + adding > limit) throw new AppError('QUOTA_EXCEEDED');
}
