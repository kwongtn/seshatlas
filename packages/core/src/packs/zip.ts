// Untrusted pack archives. Browser-safe: no Node APIs. We parse the zip structure ourselves because
// fflate's unzip neither exposes external attributes (symlinks) nor verifies CRC-32.
import { Inflate } from 'fflate';
import {
  DEFAULT_PACK_LIMITS,
  isIgnoredPackPath,
  normalizePackPath,
  type PackLimits,
  packFileKind,
} from './files.js';
import {
  issue,
  type PackIssue,
  type PackIssueCode,
  type PackIssueWhere,
  PackReadError,
} from './issues.js';

const SIG_EOCD = 0x06054b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;
const SIG_ZIP64_LOCATOR = 0x07064b50;
const EOCD_SIZE = 22;
const MAX_COMMENT = 0xffff;
// Encrypted (bit 0), strong encryption (bit 6), masked local headers (bit 13).
const ENCRYPTION_FLAGS = 0x2041;
// A deflate chunk expands at most ~1032x, so one push overshoots a lying size by about one file limit.
const INFLATE_CHUNK = 16 * 1024;
const UNIX_HOSTS = new Set([3, 19]);
const S_IFMT = 0o170000;
const S_IFREG = 0o100000;
const S_IFDIR = 0o040000;
const S_IFLNK = 0o120000;

const strictUtf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const lossyUtf8 = new TextDecoder('utf-8', { ignoreBOM: true });

const REZIP = 'Create the zip again with a standard tool (Finder, Explorer, `zip -r`).';
const DAMAGED = 'The file is damaged or truncated; download or export it again.';

interface Entry {
  path: string;
  method: number;
  crc: number;
  compressedSize: number;
  size: number;
  dataStart: number;
}

function fail(code: PackIssueCode, message: string, where: PackIssueWhere = {}): never {
  throw new PackReadError([issue(code, message, where)]);
}

/** A name safe to print: control characters escaped, very long names cut. */
export function showPath(name: string): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: escaping control characters is the point
  const escaped = name.replace(/[\u0000-\u001f\u007f-\u009f]/g, (c) => {
    return `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`;
  });
  return escaped.length > 160 ? `${escaped.slice(0, 160)}...` : escaped;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} bytes`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / 1024 / 1024).toFixed(1)} MiB`;
}

/**
 * PATH_DUPLICATE issues for paths that would collide on a case-insensitive or normalising
 * filesystem, and for a file that is also used as a folder (`a.png` and `a.png/b.yaml`).
 */
export function duplicatePathIssues(paths: Iterable<string>): PackIssue[] {
  const issues: PackIssue[] = [];
  const seen = new Map<string, string>();
  for (const path of paths) {
    const key = path.normalize('NFC').toLowerCase();
    const first = seen.get(key);
    if (first === undefined) seen.set(key, path);
    else {
      const message =
        first === path
          ? `\`${path}\` appears twice (the names differ only in Unicode form, or are repeated).`
          : `\`${first}\` and \`${path}\` differ only in letter case or Unicode form.`;
      issues.push(
        issue('PATH_DUPLICATE', message, {
          file: path,
          hint: 'Rename one of them; on macOS and Windows one would overwrite the other.',
        }),
      );
    }
  }
  for (const [key, path] of seen) {
    for (let i = key.indexOf('/'); i >= 0; i = key.indexOf('/', i + 1)) {
      const file = seen.get(key.slice(0, i));
      if (file !== undefined) {
        issues.push(
          issue('PATH_DUPLICATE', `\`${file}\` is a file but \`${path}\` uses it as a folder.`, {
            file: path,
            hint: 'Rename the file or the folder.',
          }),
        );
      }
    }
  }
  return issues;
}

/**
 * Drop the one top-level folder that zipping a directory adds (`my-pack/deck.yaml` -> `deck.yaml`).
 * Nothing changes when any file sits at the root (a manifest, for instance) or there are two
 * top-level folders; the input map is then returned as is.
 */
export function stripSingleRootFolder(files: Map<string, Uint8Array>): Map<string, Uint8Array> {
  let root: string | undefined;
  for (const path of files.keys()) {
    const slash = path.indexOf('/');
    if (slash < 0) return files;
    const top = path.slice(0, slash + 1);
    if (root === undefined) root = top;
    else if (top !== root) return files;
  }
  if (root === undefined) return files;
  const prefix = root.length;
  return new Map([...files].map(([path, content]) => [path.slice(prefix), content]));
}

/**
 * Read a pack zip into a path -> bytes map (sorted by path), refusing anything unsafe: path
 * traversal, symlinks and special files, disallowed types, case/Unicode duplicates, oversized or
 * suspiciously compressible entries, overlapping entries, encryption, Zip64 and multi-disk archives.
 * Size limits are checked on declared sizes before anything is inflated, and inflation stops as
 * soon as an entry produces more than it declared. Throws PackReadError.
 */
export function readPackZip(
  bytes: Uint8Array,
  limits: Partial<PackLimits> = {},
): Map<string, Uint8Array> {
  const lim: PackLimits = { ...DEFAULT_PACK_LIMITS, ...limits };
  return stripSingleRootFolder(readZipEntries(bytes, packPolicy(lim)));
}

/**
 * What a reader of untrusted zips decides for itself: which names are allowed and how big each file may be. The structural
 * checks (CRC-32, declared sizes, overlaps, encryption, Zip64, symlinks, the ratio cap, duplicates) are the same for every reader.
 */
export interface ZipPolicy {
  limits: PackLimits;
  /** The path to keep for a decoded entry name, `undefined` to skip the entry quietly, or an issue that refuses the zip. */
  path(name: string, shown: string): string | PackIssue | undefined;
  /** A refusal for a regular file this reader does not accept, else `undefined`. Runs after directories are skipped. */
  allow(path: string): PackIssue | undefined;
  /** Throws a PackReadError when `size` is over the cap for `path`. */
  checkSize(path: string, size: number): void;
  /**
   * Optional: refuse, by the declared sizes and before anything is inflated, a zip whose files together expand to more than
   * `max` times the zip's own size (many files each under the per-file ratio floor still make a bomb). Counted only above `minBytes`.
   */
  totalRatio?: { minBytes: number; max: number };
}

const packPolicy = (lim: PackLimits): ZipPolicy => ({
  limits: lim,
  path(name, shown) {
    const path = normalizePackPath(name);
    if (path === undefined) return invalidPath(shown);
    return isIgnoredPackPath(path) ? undefined : path;
  },
  allow: (path) => (packFileKind(path) === undefined ? typeNotAllowed(path) : undefined),
  checkSize: (path, size) => checkFileSize(path, size, lim),
});

/** The files of an untrusted zip, sorted by path, as the policy allows them. Throws PackReadError. */
export function readZipEntries(bytes: Uint8Array, policy: ZipPolicy): Map<string, Uint8Array> {
  const lim = policy.limits;
  if (bytes.length > lim.maxTotalBytes) {
    fail(
      'PACK_TOO_LARGE',
      `The zip is ${formatBytes(bytes.length)}; a pack may be at most ${formatBytes(lim.maxTotalBytes)}.`,
      { hint: 'Split it into several packs or shrink the images.' },
    );
  }
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = findEocd(v);
  const count = v.getUint16(eocd + 10, true);
  const cdSize = v.getUint32(eocd + 12, true);
  const cdOffset = v.getUint32(eocd + 16, true);
  if (
    v.getUint16(eocd + 4, true) !== 0 ||
    v.getUint16(eocd + 6, true) !== 0 ||
    v.getUint16(eocd + 8, true) !== count
  ) {
    fail('ZIP_INVALID', 'The zip is split across several files (a multi-part archive).', {
      hint: 'Create a single zip file.',
    });
  }
  if (
    count === 0xffff ||
    cdSize === 0xffffffff ||
    cdOffset === 0xffffffff ||
    (eocd >= 20 && v.getUint32(eocd - 20, true) === SIG_ZIP64_LOCATOR)
  ) {
    fail('ZIP_INVALID', 'The zip uses Zip64 extensions, which packs do not support.', {
      hint: REZIP,
    });
  }
  if (count > lim.maxFiles * 2) {
    fail(
      'PACK_TOO_MANY_FILES',
      `The zip has ${count} entries; a pack may have at most ${lim.maxFiles} files.`,
      { hint: 'Split it into several packs.' },
    );
  }
  if (cdOffset + cdSize !== eocd) {
    fail('ZIP_INVALID', 'The zip central directory is not where the zip says it is.', {
      hint: DAMAGED,
    });
  }

  const issues: PackIssue[] = [];
  const entries: Entry[] = [];
  const ranges: { start: number; end: number; name: string }[] = [];
  let total = 0;
  let p = cdOffset;
  for (let k = 0; k < count; k++) {
    if (p + 46 > eocd || v.getUint32(p, true) !== SIG_CENTRAL) {
      fail('ZIP_INVALID', `The zip central directory is damaged at entry ${k + 1}.`, {
        hint: DAMAGED,
      });
    }
    const host = v.getUint8(p + 5);
    const flags = v.getUint16(p + 8, true);
    const method = v.getUint16(p + 10, true);
    const crc = v.getUint32(p + 16, true);
    const compressedSize = v.getUint32(p + 20, true);
    const size = v.getUint32(p + 24, true);
    const nameEnd = p + 46 + v.getUint16(p + 28, true);
    const next = nameEnd + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    const mode = v.getUint32(p + 38, true) >>> 16;
    const local = v.getUint32(p + 42, true);
    if (next > eocd) {
      fail('ZIP_INVALID', `The zip central directory is damaged at entry ${k + 1}.`, {
        hint: DAMAGED,
      });
    }
    const nameBytes = bytes.subarray(p + 46, nameEnd);
    const shown = showPath(lossyUtf8.decode(nameBytes));
    const at = { file: shown };
    if (v.getUint16(p + 34, true) !== 0) {
      fail('ZIP_INVALID', `\`${shown}\` is in another part of a multi-part archive.`, {
        ...at,
        hint: 'Create a single zip file.',
      });
    }
    if (compressedSize === 0xffffffff || size === 0xffffffff || local === 0xffffffff) {
      fail('ZIP_INVALID', `\`${shown}\` uses Zip64 extensions, which packs do not support.`, {
        ...at,
        hint: REZIP,
      });
    }
    if (flags & ENCRYPTION_FLAGS) {
      fail('ZIP_INVALID', `\`${shown}\` is encrypted (password-protected).`, {
        ...at,
        hint: 'Create the zip without a password.',
      });
    }
    if (method !== 0 && method !== 8) {
      fail(
        'ZIP_INVALID',
        `\`${shown}\` uses compression method ${method}; only stored (0) and deflate (8) are supported.`,
        { ...at, hint: REZIP },
      );
    }
    if (method === 0 && compressedSize !== size) {
      fail('ZIP_INVALID', `\`${shown}\` is stored uncompressed but declares two different sizes.`, {
        ...at,
        hint: DAMAGED,
      });
    }
    if (local + 30 > cdOffset || v.getUint32(local, true) !== SIG_LOCAL) {
      fail('ZIP_INVALID', `The zip entry for \`${shown}\` points at a missing local header.`, {
        ...at,
        hint: DAMAGED,
      });
    }
    const localNameLength = v.getUint16(local + 26, true);
    const dataStart = local + 30 + localNameLength + v.getUint16(local + 28, true);
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > cdOffset) {
      fail('ZIP_INVALID', `The data of \`${shown}\` runs past the end of the archive.`, {
        ...at,
        hint: DAMAGED,
      });
    }
    if (
      v.getUint16(local + 8, true) !== method ||
      !sameBytes(bytes.subarray(local + 30, local + 30 + localNameLength), nameBytes)
    ) {
      fail(
        'ZIP_INVALID',
        `The local header of \`${shown}\` does not match the zip central directory.`,
        { ...at, hint: REZIP },
      );
    }
    ranges.push({ start: local, end: dataEnd, name: shown });
    p = next;

    let name: string;
    try {
      name = strictUtf8.decode(nameBytes);
    } catch {
      issues.push(
        issue('PATH_INVALID', `The name \`${shown}\` is not valid UTF-8.`, {
          ...at,
          hint: 'Rename the file, or zip it with a tool that stores UTF-8 names.',
        }),
      );
      continue;
    }
    const path = policy.path(name, shown);
    if (path === undefined) continue;
    if (typeof path !== 'string') {
      issues.push(path);
      continue;
    }
    const type = mode & S_IFMT;
    if (UNIX_HOSTS.has(host) && type !== 0 && type !== S_IFREG && type !== S_IFDIR) {
      issues.push(specialFile(path, type === S_IFLNK));
      continue;
    }
    if (name.endsWith('/') || name.endsWith('\\')) continue;
    const refused = policy.allow(path);
    if (refused) {
      issues.push(refused);
      continue;
    }
    checkFileCount(entries.length + 1, lim);
    policy.checkSize(path, size);
    total += size;
    checkTotalSize(path, total, lim);
    if (size >= lim.ratioMinBytes && size > compressedSize * lim.maxCompressionRatio) {
      fail(
        'ZIP_RATIO_EXCEEDED',
        `\`${path}\` expands from ${formatBytes(compressedSize)} to ${formatBytes(size)}, more than ${lim.maxCompressionRatio} times; this looks like a zip bomb.`,
        { file: path, hint: 'If the file is genuine, store it without compression.' },
      );
    }
    entries.push({ path, method, crc, compressedSize, size, dataStart });
  }
  if (p !== eocd) {
    fail('ZIP_INVALID', 'The zip central directory has more data than its entry count says.', {
      hint: DAMAGED,
    });
  }

  const tr = policy.totalRatio;
  if (tr && total > tr.minBytes && total > bytes.length * tr.max) {
    fail(
      'ZIP_RATIO_EXCEEDED',
      `The files expand from ${formatBytes(bytes.length)} to ${formatBytes(total)}, more than ${tr.max} times; this looks like a zip bomb.`,
      { hint: 'If the files are genuine, store them without compression.' },
    );
  }

  ranges.sort((a, b) => a.start - b.start);
  let previous: (typeof ranges)[number] | undefined;
  for (const range of ranges) {
    if (previous && range.start < previous.end) {
      fail(
        'ZIP_INVALID',
        `The zip entries \`${previous.name}\` and \`${range.name}\` share bytes; overlapping entries are a zip-bomb technique.`,
        { file: range.name, hint: REZIP },
      );
    }
    if (!previous || range.end > previous.end) previous = range;
  }

  issues.push(...duplicatePathIssues(entries.map((e) => e.path)));
  if (issues.length > 0) throw new PackReadError(issues);

  entries.sort((a, b) => (a.path < b.path ? -1 : 1));
  const files = new Map<string, Uint8Array>();
  for (const entry of entries) files.set(entry.path, extract(bytes, entry));
  return files;
}

function findEocd(v: DataView): number {
  const last = v.byteLength - EOCD_SIZE;
  for (let i = last; i >= 0 && i >= last - MAX_COMMENT; i--) {
    // The comment length must reach the end exactly, so a signature inside a comment is skipped.
    if (
      v.getUint32(i, true) === SIG_EOCD &&
      i + EOCD_SIZE + v.getUint16(i + 20, true) === v.byteLength
    ) {
      return i;
    }
  }
  return fail('ZIP_INVALID', 'This is not a zip file, or it is truncated.', {
    hint: 'Choose the pack .zip file; if it is one, download or export it again.',
  });
}

function extract(bytes: Uint8Array, entry: Entry): Uint8Array {
  const at = { file: entry.path, hint: DAMAGED };
  const raw = bytes.subarray(entry.dataStart, entry.dataStart + entry.compressedSize);
  let data: Uint8Array;
  // A copy, not a view: callers must not keep the whole archive alive (or alias a Node Buffer).
  if (entry.method === 0) data = new Uint8Array(raw);
  else {
    const out = new Uint8Array(entry.size);
    let n = 0;
    const inflater = new Inflate((chunk) => {
      if (n + chunk.length > entry.size) {
        fail(
          'ZIP_INVALID',
          `\`${entry.path}\` inflates to more than the ${entry.size} bytes it declares.`,
          at,
        );
      }
      out.set(chunk, n);
      n += chunk.length;
    });
    try {
      for (let start = 0; ; start += INFLATE_CHUNK) {
        const end = Math.min(start + INFLATE_CHUNK, raw.length);
        inflater.push(raw.subarray(start, end), end === raw.length);
        if (end === raw.length) break;
      }
    } catch (err) {
      if (err instanceof PackReadError) throw err;
      fail('ZIP_INVALID', `\`${entry.path}\` could not be decompressed; its data is corrupt.`, at);
    }
    if (n !== entry.size) {
      fail(
        'ZIP_INVALID',
        `\`${entry.path}\` inflates to ${n} bytes but declares ${entry.size}.`,
        at,
      );
    }
    data = out;
  }
  if (crc32(data) !== entry.crc) {
    fail('ZIP_INVALID', `\`${entry.path}\` fails its CRC-32 check; its data is corrupt.`, at);
  }
  return data;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

export function invalidPath(shown: string): PackIssue {
  return issue(
    'PATH_INVALID',
    `\`${shown}\` is not a safe path inside a pack (absolute, a drive letter, \`.\` or \`..\`, an empty segment, a control character, or over 255 characters).`,
    { file: shown, hint: 'Use a relative path such as `cards/the-fool.webp`.' },
  );
}

export function specialFile(path: string, symlink: boolean): PackIssue {
  return symlink
    ? issue('SYMLINK_NOT_ALLOWED', `\`${path}\` is a symbolic link.`, {
        file: path,
        hint: 'Replace the link with a copy of the file it points to.',
      })
    : issue(
        'SYMLINK_NOT_ALLOWED',
        `\`${path}\` is a special file (FIFO, device or socket), not a regular file.`,
        {
          file: path,
          hint: 'Remove it; packs may contain only regular files and folders.',
        },
      );
}

export function checkFileCount(count: number, lim: PackLimits): void {
  if (count <= lim.maxFiles) return;
  fail('PACK_TOO_MANY_FILES', `The pack has more than ${lim.maxFiles} files.`, {
    hint: 'Split it into several packs.',
  });
}

export function checkFileSize(path: string, size: number, lim: PackLimits): void {
  const image = packFileKind(path) === 'image';
  const cap = image ? lim.maxFileBytes : Math.min(lim.maxFileBytes, lim.maxTextFileBytes);
  if (size <= cap) return;
  fail(
    'FILE_TOO_LARGE',
    `\`${path}\` is ${formatBytes(size)}; ${image ? 'images' : 'text files'} may be at most ${formatBytes(cap)}.`,
    { file: path, hint: image ? 'Resize or recompress the image.' : 'Split the file.' },
  );
}

export function checkTotalSize(path: string, total: number, lim: PackLimits): void {
  if (total <= lim.maxTotalBytes) return;
  fail(
    'PACK_TOO_LARGE',
    `The pack's files add up to more than ${formatBytes(lim.maxTotalBytes)}.`,
    {
      file: path,
      hint: 'Split it into several packs or shrink the images.',
    },
  );
}

export function typeNotAllowed(path: string): PackIssue {
  return issue('FILE_TYPE_NOT_ALLOWED', `\`${path}\` is not a file type packs may contain.`, {
    file: path,
    hint: 'Packs may contain YAML, JSON, Markdown, text and Handlebars files and PNG, JPEG or WebP images. Remove the file.',
  });
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = (CRC_TABLE[(c ^ (data[i] as number)) & 0xff] as number) ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}
