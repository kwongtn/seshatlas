// "Download my data" (MU.5a, docs/handoffs/mu-contracts.md section 3.14): one account's mirror files with its photos and
// thumbnails as a zip. It is streamed one file at a time and never written to disk; the instance's pack files are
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
  const r = await renderMirror(app, userId, exportedAt);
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

/**
 * The zip as a stream that adds one file per turn, so memory is about one photo and not the whole archive (a 512 MiB set needed about a
 * gigabyte when it was built whole, more than the shipped Kubernetes limit). Text is deflated; photos and thumbnails are stored
 * (compressed already). `done` runs once: with the size when the last chunk is out, with `undefined` when the reader gave up or failed.
 */
function zipStream(
  a: AccountFiles,
  done: (bytes: number | undefined) => void | Promise<void>,
): ReadableStream<Uint8Array> {
  const ready: Uint8Array[] = [];
  let bytes = 0;
  let last = false;
  let failure: unknown;
  const zip = new Zip((err, chunk, final) => {
    if (err) failure = err;
    else {
      ready.push(chunk);
      bytes += chunk.length;
    }
    if (final) last = true;
  });
  const add = (name: string, data: Uint8Array, stored: boolean) => {
    const f = stored ? new ZipPassThrough(name) : new ZipDeflate(name, { level: 6 });
    f.mtime = MTIME;
    zip.add(f);
    f.push(data, true);
  };
  const texts = [...a.files].sort(([x], [y]) => (x < y ? -1 : 1));
  const photos = [...a.copies].sort(([x], [y]) => (x < y ? -1 : 1));
  let next = 0; // over the texts, then the photos, then the end of the zip
  let reported = false;
  const report = async (n: number | undefined) => {
    if (reported) return;
    reported = true;
    await done(n);
  };
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        // one more file until something is ready to send: a stream is only pulled again after a pull that sent something
        while (!ready.length && !last) {
          const text = texts[next];
          const photo = photos[next - texts.length];
          if (text) add(text[0], Buffer.from(text[1]), false);
          else if (photo) add(photo[0], await readFile(photo[1]), true);
          else zip.end();
          next++;
          if (failure) throw failure;
        }
        for (const c of ready.splice(0)) controller.enqueue(c);
        if (last) {
          await report(bytes);
          controller.close();
        }
      } catch (e) {
        await report(undefined);
        controller.error(e);
      }
    },
    cancel: () => report(undefined),
  });
}

const running = new WeakMap<AppContext, Set<string>>();
/** A person's download is a stream of one photo at a time, but two photo sets at once on a small server is the most it should carry: two for the instance. */
const MAX_PARALLEL = 2;

/**
 * `GET /api/me/export`. One at a time per account and two at a time on the instance: another request meanwhile is a 429. The
 * slot is held until the last byte is sent (or the reader leaves); the audit line is written then, with the size.
 */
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
  let streaming = false;
  try {
    const files = await accountFiles(app, userId, await reqNow(req));
    await assertSmallEnough(files.copies);
    const body = zipStream(files, async (bytes) => {
      busy.delete(userId);
      if (bytes !== undefined)
        await audit(app, {
          userId,
          actor: 'user',
          action: 'account.export',
          target_type: 'account',
          target_id: userId,
          details: { ...files.counts, bytes },
        });
    });
    streaming = true;
    return new Response(body, {
      headers: {
        'content-type': 'application/zip',
        'content-disposition': 'attachment; filename="seshatlas-my-data.zip"',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  } finally {
    if (!streaming) busy.delete(userId);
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
  const account = await accountByUsername(app, username);
  if (!account) throw new MirrorError(`no account named ${username}`);
  if (await exists(dir)) throw new MirrorError(`${dir} already exists; choose a new directory`);
  const files = await accountFiles(app, account.id, await userNow(app, account.id));
  await writeTree(dir, files);
  await audit(app, {
    userId: account.id,
    actor: 'system',
    action: 'account.export',
    target_type: 'account',
    target_id: account.id,
    details: { ...files.counts, trigger: 'seshatctl' },
  });
  return files.counts;
}
