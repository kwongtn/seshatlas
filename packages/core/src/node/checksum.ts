import { createHash } from 'node:crypto';
import type { PackFiles } from '../packs/files.js';

/**
 * `sha256:<hex>` over every file sorted by path (code-unit order), each framed as
 * UTF-8(path) 0x00 decimal-byte-length 0x00 content. Strings hash as their UTF-8 bytes, so a file
 * read as text and the same file read as bytes give the same checksum.
 */
export function packChecksum(files: PackFiles): string {
  const hash = createHash('sha256');
  const encoder = new TextEncoder();
  for (const [path, content] of [...files].sort(([a], [b]) => (a < b ? -1 : 1))) {
    // NUL is the frame separator; pack paths can never contain it (normalizePackPath).
    if (path.includes('\0')) throw new Error('A pack path must not contain NUL.');
    const bytes = typeof content === 'string' ? encoder.encode(content) : content;
    hash.update(encoder.encode(`${path}\0${bytes.length}\0`));
    hash.update(bytes);
  }
  return `sha256:${hash.digest('hex')}`;
}
