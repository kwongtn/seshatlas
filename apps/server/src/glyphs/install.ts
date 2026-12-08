// Installing and deleting a person's own glyph set (CP-3, T1). The set arrives as a zip that `readGlyphZip` has already refused or
// passed (the same check the validate route shows), so what is written here is exactly its manifest and the pictures it lists. The
// files go into a staging folder first (`writeAtomic`), then one synchronous swap puts the folder in place, with the audit row in the
// same transaction: no audit row without a set, no set without its acknowledgement. Nothing here logs a set's name or files.
import { createHash } from 'node:crypto';
import { lstatSync, renameSync, rmSync } from 'node:fs';
import {
  AppError,
  BUILTIN_GLYPH_SET_ID,
  type GlyphUpload,
  newId,
  type ProblemDetail,
} from '@seshatlas/core';
import type { AppContext } from '../context.js';
import { safeJoin, writeAtomic } from '../fs.js';
import { recordAudit } from '../oauth/audit.js';

const refuse = (code: string, detail: string, pointer: string): AppError =>
  new AppError('VALIDATION_FAILED', {
    errors: [{ code, detail, pointer } satisfies ProblemDetail],
  });

/** Puts the set in `<data dir>/glyph-sets/<id>/`. `userId` is the administrator who acknowledged the licence sentence. */
export async function installGlyphSet(
  app: AppContext,
  userId: string,
  set: GlyphUpload,
  zip: Uint8Array,
  replace: boolean,
): Promise<{ id: string; replaced: boolean }> {
  const root = app.paths.glyphSets;
  const id = set.manifest.id;
  const final = safeJoin(root, id);
  // a leading dot: `listGlyphSets` skips it (it is not a set id), so a half-written folder is never listed
  const staging = safeJoin(root, `.incoming-${newId()}`);
  try {
    await writeAtomic(safeJoin(staging, 'set.yaml'), set.manifestBytes);
    for (const [name, bytes] of set.files) await writeAtomic(safeJoin(staging, name), bytes);
    // shortcut: a crash between the two renames leaves `.old-*` or `.incoming-*` folders behind (harmless, never listed);
    // upgrade to a sweep at boot if sets are replaced often.
    return await app.db.tx(async (tx) => {
      const replaced = lstatSync(final, { throwIfNoEntry: false }) !== undefined;
      if (replaced && !replace)
        throw refuse(
          'GLYPH_SET_EXISTS',
          'A set with this id is installed. Send replace=true to replace it.',
          '/body/replace',
        );
      await recordAudit(app, tx, {
        userId,
        actor: 'user',
        action: replaced ? 'glyph_set.replace' : 'glyph_set.install',
        targetType: 'glyph_set',
        targetId: id,
        details: {
          set_id: id,
          licence: set.manifest.licence,
          sha256: createHash('sha256').update(zip).digest('hex'),
          acknowledged: true,
        },
      });
      const old = replaced ? safeJoin(root, `.old-${newId()}`) : null;
      if (old) renameSync(final, old);
      try {
        renameSync(staging, final);
      } catch (e) {
        if (old) renameSync(old, final);
        throw e;
      }
      if (old) rmSync(old, { recursive: true, force: true });
      return { id, replaced };
    });
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

/** Removes an installed set's folder (a folder that fails its checks too: this is also how a broken one is cleaned up). */
export /*@m11*/async function deleteGlyphSet(app: AppContext, userId: string, id: string): Promise<void> {
  if (id === BUILTIN_GLYPH_SET_ID)
    throw refuse('GLYPH_SET_BUILTIN', 'The built-in set cannot be deleted.', '/params/id');
  const dir = safeJoin(app.paths.glyphSets, id);
  await app.db.tx(async (tx) => {
    if (lstatSync(dir, { throwIfNoEntry: false }) === undefined) throw new AppError('NOT_FOUND');
    await recordAudit(app, tx, {
      userId,
      actor: 'user',
      action: 'glyph_set.delete',
      targetType: 'glyph_set',
      targetId: id,
      details: { set_id: id },
    });
    rmSync(dir, { recursive: true, force: true });
  });
}
