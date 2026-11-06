// Filesystem helpers shared by packs, attachments and the mirror.
import { createReadStream } from 'node:fs';
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { AppError, newId } from '@seshatlas/core';

/**
 * `root` joined with relative POSIX segments, refusing anything that would leave `root` (absolute
 * parts, `..`, NUL, backslashes). Throws NOT_FOUND so a traversal attempt looks like a missing file.
 */
export function safeJoin(root: string, ...parts: string[]): string {
  const base = resolve(root);
  for (const part of parts)
    if (!part || isAbsolute(part) || part.includes('\0') || part.includes('\\'))
      throw new AppError('NOT_FOUND');
  const target = resolve(base, ...parts.flatMap((p) => p.split('/')));
  const rel = relative(base, target);
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel) || rel.split(sep).includes('..'))
    throw new AppError('NOT_FOUND');
  return target;
}

/** Writes via a temp file in the same directory and renames, so readers never see half a file. */
export async function writeAtomic(path: string, bytes: Uint8Array | string): Promise<void> {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const tmp = `${path}.${newId()}.tmp`;
  await writeFile(tmp, bytes, { mode: 0o600 });
  await rename(tmp, path);
}

export async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/** A file as a streamed Response; NOT_FOUND when it is missing or not a regular file. */
export async function fileResponse(
  path: string,
  headers: Record<string, string>,
): Promise<Response> {
  let size: number;
  try {
    const s = await stat(path);
    if (!s.isFile()) throw new Error('not a file');
    size = s.size;
  } catch {
    throw new AppError('NOT_FOUND');
  }
  const body = Readable.toWeb(createReadStream(path)) as ReadableStream<Uint8Array>;
  return new Response(body, { headers: { 'content-length': String(size), ...headers } });
}

export const IMAGE_TYPES: Record<string, string> = {
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  avif: 'image/avif',
};

/** Cache headers for content that never changes at its URL. */
export const IMMUTABLE = 'private, max-age=31536000, immutable';

/**
 * Private user content (photos): the browser may keep the bytes but must ask the server, with its
 * session cookie, before every use. With a strong ETag that is a cheap 304, and after logout it is a 401.
 */
export const REVALIDATE = 'private, no-cache';

/** `If-None-Match` against one strong ETag (weak comparison, as RFC 9110 requires for this header). */
export function etagMatches(header: string | undefined, etag: string): boolean {
  if (!header) return false;
  if (header.trim() === '*') return true;
  return header.split(',').some((t) => t.trim().replace(/^W\//, '') === etag);
}
