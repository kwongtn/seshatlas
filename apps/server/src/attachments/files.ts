// Content-addressed attachment storage (SPEC §14.2): attachments/<sha[0:2]>/<sha>.<ext> and the same
// layout under thumbs/. Several records may share one file, so files go only when no row needs them.
import { rm } from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import { attachments } from '../db/schema.js';
import { safeJoin } from '../fs.js';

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
      const still = app.db
        .select({ id: attachments.id })
        .from(attachments)
        .where(eq(attachments.sha256, sha))
        .get();
      if (still) return;
      await rm(attachmentPath(app, sha, ext), { force: true });
      await rm(thumbPath(app, sha), { force: true });
    });
}
