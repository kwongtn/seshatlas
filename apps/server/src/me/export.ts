// "Download my data" (MU.5a, docs/handoffs/mu-contracts.md section 3.14): one account's mirror files with its photos and
// thumbnails as a zip. It is built in memory, one file at a time, and never written to disk; the instance's pack files are
// not in it (they are not the person's). `seshatctl users export` writes the same files to a directory.
import { readFile, stat } from 'node:fs/promises';
import { AppError, ME_EXPORT_MAX_BYTES } from '@seshatlas/core';
import { Zip, ZipDeflate, ZipPassThrough } from 'fflate';
import { thumbPath } from '../attachments/files.js';
import { accountByUsername } from '../auth/accounts.js';
import type { AppContext } from '../context.js';
import { exists } from '../fs.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';
import { audit } from '../jobs/audit.js';
import { renderMirror, writeTree } from '../mirror/export.js';
import { MirrorError } from '../mirror/format.js';
import { reqNow, userNow } from '../time.js';

/** Fixed, so the same data gives the same zip bytes. */
const MTIME = new Date('1980-01-01T00:00:00Z');

export interface AccountFiles {
  /** Path in the export -> text. */
  files: Map<string, string>;
  /** Path in the export -> absolute source: photos (`attachments/`) and thumbnails (`thumbs/`). */
  copies: Map<string, string>;
  counts: { readings: number; entities: number; attachments: number; thumbnails: number };
}

/** The mirror's text files of one account plus its photos and thumbnails, as `renderMirror` reads them (every read by user id). */
export async function accountFiles(
  app: AppContext,
  userId: string,
  exportedAt: string,
): Promise<AccountFiles> {
  const r = renderMirror(app, userId, exportedAt);
  const copies = new Map<string, string>();
  let thumbnails = 0;
  for (const [to, from] of r.copies) {
    if (!to.startsWith('attachments/')) continue; // the packs are the instance's
    copies.set(to, from);
    const sha = to.slice(to.lastIndexOf('/') + 1).split('.')[0] ?? '';
    const thumb = thumbPath(app, sha);
    if (await exists(thumb)) {
      copies.set(`thumbs/${sha.slice(0, 2)}/${sha}.webp`, thumb);
      thumbnails++;
    }
  }
  return {
    files: r.files,
    copies,
    counts: {
      readings: r.counts.readings,
      entities: r.counts.entities,
      attachments: r.counts.attachments,
      thumbnails,
    },
  };
}

/** The bytes of photos and thumbnails: what the cap counts. Throws `EXPORT_TOO_LARGE` over `ME_EXPORT_MAX_BYTES`. */
async function assertSmallEnough(copies: ReadonlyMap<string, string>): Promise<void> {
  let total = 0;
  for (const from of copies.values()) {
    total += (await stat(from)).size;
    if (total > ME_EXPORT_MAX_BYTES) throw new AppError('EXPORT_TOO_LARGE');
  }
}

/** A zip of the account's files. Text is deflated; photos and thumbnails are stored (they are compressed already). */
async function zipOf(a: AccountFiles): Promise<Blob> {
  const chunks: Uint8Array[] = [];
  const zip = new Zip((err, chunk) => {
    if (err) throw err;
    chunks.push(chunk);
  });
  const add = (name: string, data: Uint8Array, stored: boolean) => {
    const f = stored ? new ZipPassThrough(name) : new ZipDeflate(name, { level: 6 });
    f.mtime = MTIME;
    zip.add(f);
    f.push(data, true);
  };
  for (const [path, text] of [...a.files].sort(([x], [y]) => (x < y ? -1 : 1)))
    add(path, Buffer.from(text), false);
  for (const [path, from] of [...a.copies].sort(([x], [y]) => (x < y ? -1 : 1)))
    add(path, await readFile(from), true); // one photo in memory at a time
  zip.end();
  return new Blob(chunks as BlobPart[], { type: 'application/zip' });
}

const running = new WeakMap<AppContext, Set<string>>();
/** A zip is built whole in memory (up to the cap plus the text, twice over while it is copied into a response): two at a time for the whole instance. */
const MAX_PARALLEL = 2;

/** `GET /api/me/export`. One at a time per account and two at a time on the instance: another request meanwhile is a 429. */
export async function exportMe(req: Req): Promise<Response> {
  // A GET carries no CSRF token: refuse requests another site started (a link or form elsewhere).
  const site = req.c.req.header('sec-fetch-site');
  if (site === 'cross-site' || site === 'same-site') throw new AppError('CSRF_FAILED');
  const { app } = req;
  const userId = uid(req);
  const busy = running.get(app) ?? new Set<string>();
  running.set(app, busy);
  if (busy.has(userId) || busy.size >= MAX_PARALLEL) throw new AppError('RATE_LIMITED');
  busy.add(userId);
  try {
    const files = await accountFiles(app, userId, reqNow(req));
    await assertSmallEnough(files.copies);
    const zip = await zipOf(files);
    audit(app, {
      userId,
      actor: 'user',
      action: 'account.export',
      target_type: 'account',
      target_id: userId,
      details: { ...files.counts, bytes: zip.size },
    });
    return new Response(zip, {
      headers: {
        'content-type': 'application/zip',
        'content-length': String(zip.size),
        'content-disposition': 'attachment; filename="seshatlas-my-data.zip"',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  } finally {
    busy.delete(userId);
  }
}

/**
 * `seshatctl users export <username> <dir>`: the same files as the download, written to a new directory by the operator
 * (no size cap: this is how a person whose photos are over the cap gets everything). Any account, disabled ones too.
 */
export async function exportAccountToDir(
  app: AppContext,
  username: string,
  dir: string,
): Promise<AccountFiles['counts']> {
  const account = accountByUsername(app, username);
  if (!account) throw new MirrorError(`no account named ${username}`);
  if (await exists(dir)) throw new MirrorError(`${dir} already exists; choose a new directory`);
  const files = await accountFiles(app, account.id, userNow(app, account.id));
  await writeTree(dir, files);
  audit(app, {
    userId: account.id,
    actor: 'system',
    action: 'account.export',
    target_type: 'account',
    target_id: account.id,
    details: { ...files.counts, trigger: 'seshatctl' },
  });
  return files.counts;
}
