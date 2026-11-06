// Minimal streaming tar writer (POSIX ustar + PAX extended headers), regular files only. PAX `path`
// carries names longer than 100 bytes or non-ASCII, PAX `size` files of 8 GiB and more; readers create
// parent directories themselves. Written here instead of a dependency: ~80 lines, checked against
// the system tar in backup.test.ts.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';

export interface TarFile {
  /** POSIX path inside the archive, no leading slash. */
  path: string;
  /** Absolute path of the file to store. */
  source: string;
}

const BLOCK = 512;
const MAX_OCTAL_SIZE = 0o77777777777;

function octal(buf: Buffer, offset: number, length: number, value: number): void {
  buf.write(`${value.toString(8).padStart(length - 1, '0')}\0`, offset, length, 'ascii');
}

function header(name: string, size: number, mtime: number, type: '0' | 'x'): Buffer {
  const h = Buffer.alloc(BLOCK);
  h.write(name, 0, 100, 'utf8');
  octal(h, 100, 8, type === 'x' ? 0o644 : 0o600);
  octal(h, 108, 8, 0);
  octal(h, 116, 8, 0);
  octal(h, 124, 12, Math.min(size, MAX_OCTAL_SIZE));
  octal(h, 136, 12, mtime);
  h.fill(' ', 148, 156);
  h.write(type, 156, 1, 'ascii');
  h.write('ustar\u000000', 257, 8, 'ascii');
  let sum = 0;
  for (const byte of h) sum += byte;
  h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii');
  return h;
}

/** `"<len> key=value\n"` where len counts the whole record, its own digits included. */
function paxRecord(key: string, value: string): string {
  const rest = ` ${key}=${value}\n`;
  const restBytes = Buffer.byteLength(rest);
  let len = restBytes + 1;
  while (String(len).length + restBytes !== len) len = String(len).length + restBytes;
  return `${len}${rest}`;
}

const padding = (size: number) => Buffer.alloc((BLOCK - (size % BLOCK)) % BLOCK);

/** The archive as a stream of chunks (pipe it through gzip and into a file). */
export async function* tarStream(files: Iterable<TarFile>): AsyncGenerator<Buffer> {
  for (const f of files) {
    const s = await stat(f.source);
    const mtime = Math.floor(s.mtimeMs / 1000);
    let pax = '';
    if (Buffer.byteLength(f.path) > 100 || !/^[\x20-\x7e]*$/.test(f.path))
      pax += paxRecord('path', f.path);
    if (s.size > MAX_OCTAL_SIZE) pax += paxRecord('size', String(s.size));
    if (pax) {
      const body = Buffer.from(pax, 'utf8');
      yield header('PaxHeader', body.length, mtime, 'x');
      yield body;
      yield padding(body.length);
    }
    // The ustar name is only a fallback when a PAX path is present; keep it ASCII and short.
    yield header(
      pax ? f.path.replace(/[^\x20-\x7e]/g, '_').slice(-100) : f.path,
      s.size,
      mtime,
      '0',
    );
    let n = 0;
    for await (const chunk of createReadStream(f.source)) {
      n += (chunk as Buffer).length;
      if (n > s.size) throw new Error(`${f.path} grew while archiving`);
      yield chunk as Buffer;
    }
    if (n !== s.size) throw new Error(`${f.path} shrank while archiving`);
    yield padding(s.size);
  }
  yield Buffer.alloc(BLOCK * 2);
}
