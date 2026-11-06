// Pack file map conventions shared by the validator and the readers (zip, directory).
// A pack is held in memory as path -> content; paths are POSIX, relative, NFC, already safe.

export type PackFileContent = Uint8Array | string;
export type PackFiles = ReadonlyMap<string, PackFileContent>;

export interface PackLimits {
  /** Maximum number of files (directories and ignored entries do not count). */
  maxFiles: number;
  /** Maximum size of any one file, in bytes. */
  maxFileBytes: number;
  /** Maximum size of a YAML/JSON/text file, in bytes (parse cost guard). */
  maxTextFileBytes: number;
  /** Maximum total uncompressed size, in bytes. */
  maxTotalBytes: number;
  /** Maximum uncompressed/compressed ratio for a zip entry of at least `ratioMinBytes`. */
  maxCompressionRatio: number;
  ratioMinBytes: number;
}

const MiB = 1024 * 1024;

export const DEFAULT_PACK_LIMITS: Readonly<PackLimits> = Object.freeze({
  maxFiles: 2000,
  maxFileBytes: 16 * MiB,
  maxTextFileBytes: 4 * MiB,
  maxTotalBytes: 256 * MiB,
  maxCompressionRatio: 100,
  ratioMinBytes: 1 * MiB,
});

export const MAX_PATH_LENGTH = 255;

export type PackFileKind = 'yaml' | 'json' | 'text' | 'image';

// SVG is refused: it can carry script and would be served from our origin.
const EXTENSIONS: Record<string, PackFileKind> = {
  yaml: 'yaml',
  yml: 'yaml',
  json: 'json',
  md: 'text',
  txt: 'text',
  hbs: 'text',
  webp: 'image',
  jpg: 'image',
  jpeg: 'image',
  png: 'image',
};
const BARE_TEXT_FILES = new Set(['LICENSE', 'NOTICE', 'COPYING', 'AUTHORS']);
const JUNK_NAMES = new Set(['__MACOSX', 'Thumbs.db', 'desktop.ini']);

/**
 * Normalise a raw archive or directory path to the pack form, or return undefined when it is unsafe:
 * absolute, drive-lettered, `.`/`..` segments, empty segments, control characters, or too long.
 * Backslashes are treated as separators (zips made on Windows). A trailing `/` (directory) is kept off.
 */
export function normalizePackPath(raw: string): string | undefined {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: rejecting control characters is the point
  if (raw.length === 0 || /[\u0000-\u001f\u007f]/.test(raw)) return undefined;
  let p = raw.normalize('NFC').replaceAll('\\', '/');
  if (p.startsWith('/') || /^[A-Za-z]:/.test(p)) return undefined;
  while (p.startsWith('./')) p = p.slice(2);
  if (p.endsWith('/')) p = p.slice(0, -1);
  if (p.length === 0 || p.length > MAX_PATH_LENGTH) return undefined;
  const segments = p.split('/');
  if (segments.some((s) => s === '' || s === '.' || s === '..')) return undefined;
  return p;
}

/** OS and VCS clutter (dotfiles, `.git/`, `__MACOSX/`, `Thumbs.db`) that readers drop silently. */
export function isIgnoredPackPath(path: string): boolean {
  return path.split('/').some((s) => s.startsWith('.') || JUNK_NAMES.has(s));
}

/** The kind of an allowed file, or undefined when the type is not on the allow-list. */
export function packFileKind(path: string): PackFileKind | undefined {
  const base = path.slice(path.lastIndexOf('/') + 1);
  if (BARE_TEXT_FILES.has(base)) return 'text';
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return undefined;
  const ext = base.slice(dot + 1).toLowerCase();
  return Object.hasOwn(EXTENSIONS, ext) ? EXTENSIONS[ext] : undefined;
}

export type ImageFormat = 'png' | 'jpeg' | 'webp';

/** Detect PNG, JPEG or WebP from magic bytes. */
export function sniffImage(bytes: Uint8Array): ImageFormat | undefined {
  const b = (i: number) => bytes[i];
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return 'png';
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return 'jpeg';
  const riff = b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46;
  if (riff && b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50) return 'webp';
  return undefined;
}

export function imageFormatForPath(path: string): ImageFormat | undefined {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  if (ext === 'jpg' || ext === 'jpeg') return 'jpeg';
  return ext === 'png' || ext === 'webp' ? ext : undefined;
}

const utf8 = new TextDecoder('utf-8', { fatal: true });

/** Decode UTF-8 strictly (BOM stripped); undefined when the bytes are not valid UTF-8. */
export function decodeText(content: PackFileContent): string | undefined {
  if (typeof content === 'string') return content.startsWith('﻿') ? content.slice(1) : content;
  try {
    return utf8.decode(content);
  } catch {
    return undefined;
  }
}

export function byteLength(content: PackFileContent): number {
  return typeof content === 'string' ? new TextEncoder().encode(content).length : content.length;
}

export function dirname(path: string): string {
  const i = path.lastIndexOf('/');
  return i < 0 ? '' : path.slice(0, i);
}

/** Join a base directory and a manifest-relative reference; undefined when the result escapes. */
export function joinPackPath(base: string, ref: string): string | undefined {
  const rel = ref.replace(/^(?:\.\/)+/, '');
  return normalizePackPath(base ? `${base}/${rel}` : rel);
}
