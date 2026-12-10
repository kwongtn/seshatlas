// Per-entity export (SPEC P7, §13 subject access): everything about one entity as a zip, in the mirror
// format: entity.yaml (entity/v1 with its live stories, SPEC §9 form), entity.md (the mirror entity
// file: stories, trashed stories, consent history), readings/… (every reading where it is querent,
// reader or mentioned, live or trashed) and the photos of those readings. Recorded as an AuditEvent
// with counts and the zip's hash only: never a name.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { AppError, newId, shortId } from '@seshatlas/core';
import { type Zippable, zipSync } from 'fflate';
import { auditEvents } from '../db/schema.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';
import { entityFront, entityPaths, entityYaml, renderEntityFile } from '../mirror/entity-file.js';
import { entityDocs, renderJournal } from '../mirror/export.js';
import { reqNow } from '../time.js';
import { ownEntity, readingIdsOf } from './store.js';

/** Fixed, so the same data gives the same zip bytes. */
const MTIME = new Date('1980-01-01T00:00:00Z');

export async function exportEntity(req: Req, id: string): Promise<Response> {
  // A GET carries no CSRF token: refuse requests another site started (a link or form elsewhere).
  const site = req.c.req.header('sec-fetch-site');
  if (site === 'cross-site' || site === 'same-site') throw new AppError('CSRF_FAILED');
  const { app } = req;
  const row = await ownEntity(req, id);
  // Only this account's entities name the files: another account's "Alex" must not push this one to `alex-<id>` (M0-3).
  const docs = await entityDocs(app, uid(req));
  const doc = docs.find((d) => d.row.id === row.id);
  if (!doc) throw new AppError('NOT_FOUND');
  // Links to other entities resolve to their mirror file names, as in the mirror.
  const paths = entityPaths(docs.map((d) => d.row));
  const related = new Set(await readingIdsOf(app.db, uid(req), row.id));
  const journal = await renderJournal(app, uid(req), paths, (readingId) => related.has(readingId));
  const files: Zippable = {
    'entity.yaml': [Buffer.from(entityYaml(doc.row, doc.parts)), { level: 6 }],
    'entity.md': [
      Buffer.from(renderEntityFile(entityFront(doc.row, doc.parts), doc.parts, paths)),
      { level: 6 },
    ],
  };
  for (const [path, text] of [...journal.files].sort(([a], [b]) => (a < b ? -1 : 1)))
    files[`readings/${path}`] = [Buffer.from(text), { level: 6 }];
  for (const [path, from] of [...journal.copies].sort(([a], [b]) => (a < b ? -1 : 1)))
    files[path] = [await readFile(from), { level: 0 }]; // photos are already compressed
  const zip = zipSync(files, { mtime: MTIME });
  const sha256 = createHash('sha256').update(zip).digest('hex');
  await app.db.exec(
    app.db.insert(auditEvents).values({
      id: newId(),
      user_id: uid(req),
      actor: 'user',
      action: 'entity.export',
      target_type: 'entity',
      target_id: row.id,
      details: {
        readings: journal.readings,
        attachments: journal.copies.size,
        bytes: zip.byteLength,
        sha256,
      },
      created_at: await reqNow(req),
    }),
  );
  return new Response(zip, {
    headers: {
      'content-type': 'application/zip',
      'content-disposition': `attachment; filename="seshatlas-entity-${shortId(row.id)}.zip"`,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
