import { constants } from 'node:fs';
import { lstat, open, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  DEFAULT_PACK_LIMITS,
  isIgnoredPackPath,
  normalizePackPath,
  type PackLimits,
  packFileKind,
} from '../packs/files.js';
import { issue, type PackIssue, PackReadError } from '../packs/issues.js';
import {
  checkFileCount,
  checkFileSize,
  checkTotalSize,
  duplicatePathIssues,
  invalidPath,
  showPath,
  specialFile,
  typeNotAllowed,
} from '../packs/zip.js';

const MAX_DEPTH = 32;
// NOFOLLOW: a file swapped for a symlink after lstat is not followed. NONBLOCK: a FIFO swapped in
// cannot hang open(). Both are undefined (0) on Windows.
const OPEN_FLAGS = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);
const strictUtf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const lossyUtf8 = new TextDecoder('utf-8', { ignoreBOM: true });

/**
 * Read a pack directory into a path -> bytes map (sorted by path) with the same rules and issue
 * codes as readPackZip. Symlinks inside the pack are refused, never followed; the root itself may
 * be a symlink. Special files (FIFOs, sockets, devices) are refused as SYMLINK_NOT_ALLOWED, the
 * code both readers use for "not a regular file or folder". Throws PackReadError.
 */
export async function readPackDir(
  root: string,
  limits: Partial<PackLimits> = {},
): Promise<Map<string, Uint8Array>> {
  const lim: PackLimits = { ...DEFAULT_PACK_LIMITS, ...limits };
  const issues: PackIssue[] = [];
  const found: { path: string; abs: string }[] = [];
  let seen = 0;
  let total = 0;

  // shortcut: a folder swapped for a symlink between lstat and readdir is followed; fine while
  // the folder is the user's own choice, use fd-relative traversal if it ever is not.
  async function walk(dir: string, rel: string, depth: number): Promise<void> {
    if (depth > MAX_DEPTH) {
      throw new PackReadError([
        issue('PATH_INVALID', `\`${rel}\` is nested more than ${MAX_DEPTH} folders deep.`, {
          file: rel,
          hint: 'Flatten the folder structure.',
        }),
      ]);
    }
    const names = (await readdir(dir, { encoding: 'buffer' })).sort(Buffer.compare);
    for (const raw of names) {
      let name: string;
      try {
        name = strictUtf8.decode(raw);
      } catch {
        const shown = showPath(`${rel ? `${rel}/` : ''}${lossyUtf8.decode(raw)}`);
        issues.push(
          issue('PATH_INVALID', `The name \`${shown}\` is not valid UTF-8.`, {
            file: shown,
            hint: 'Rename the file.',
          }),
        );
        continue;
      }
      const joined = rel ? `${rel}/${name}` : name;
      const path = normalizePackPath(joined);
      if (path === undefined) {
        issues.push(invalidPath(showPath(joined)));
        continue;
      }
      if (isIgnoredPackPath(path)) continue;
      // Same budget as a zip's raw entry count: folders and refused entries count too.
      if (++seen > lim.maxFiles * 2) {
        throw new PackReadError([
          issue('PACK_TOO_MANY_FILES', `The folder has more than ${lim.maxFiles * 2} entries.`, {
            hint: `A pack may have at most ${lim.maxFiles} files; split it into several packs.`,
          }),
        ]);
      }
      const abs = join(dir, name);
      const st = await lstat(abs);
      if (st.isSymbolicLink()) {
        issues.push(specialFile(path, true));
        continue;
      }
      if (st.isDirectory()) {
        await walk(abs, path, depth + 1);
        continue;
      }
      if (!st.isFile()) {
        issues.push(specialFile(path, false));
        continue;
      }
      if (packFileKind(path) === undefined) {
        issues.push(typeNotAllowed(path));
        continue;
      }
      checkFileCount(found.length + 1, lim);
      checkFileSize(path, st.size, lim);
      total += st.size;
      checkTotalSize(path, total, lim);
      found.push({ path, abs });
    }
  }

  await walk(root, '', 0);
  issues.push(...duplicatePathIssues(found.map((f) => f.path)));
  if (issues.length > 0) throw new PackReadError(issues);

  found.sort((a, b) => (a.path < b.path ? -1 : 1));
  const files = new Map<string, Uint8Array>();
  let read = 0;
  for (const { path, abs } of found) {
    const data = await readCapped(path, abs, lim);
    read += data.length;
    checkTotalSize(path, read, lim);
    files.set(path, data);
  }
  return files;
}

// The file may have changed since lstat: re-check on the open handle and read at most size + 1.
async function readCapped(path: string, abs: string, lim: PackLimits): Promise<Uint8Array> {
  const handle = await open(abs, OPEN_FLAGS);
  try {
    const st = await handle.stat();
    if (!st.isFile()) throw new PackReadError([specialFile(path, false)]);
    checkFileSize(path, st.size, lim);
    const buf = new Uint8Array(st.size + 1);
    let n = 0;
    while (n < buf.length) {
      const { bytesRead } = await handle.read(buf, n, buf.length - n, n);
      if (bytesRead === 0) break;
      n += bytesRead;
    }
    if (n > st.size) {
      throw new Error(
        `${path} grew while it was being read; try again when nothing is writing to the pack folder.`,
      );
    }
    return buf.subarray(0, n);
  } finally {
    await handle.close();
  }
}
