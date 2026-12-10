// Minimal streaming tar writer (POSIX ustar + PAX extended headers), regular files only, and the reader that checks what
// it wrote. PAX `path` carries names longer than 100 bytes or non-ASCII, PAX `size` files of 8 GiB and more; readers create
// parent directories themselves. Written here instead of a dependency: ~170 lines, checked against the system tar in
// backup.test.ts and tar.test.ts.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';

export interface TarFile {
  /** POSIX path inside the archive, no leading slash. */
  path: string;
  /** Absolute path of the file to store, or: */
  source?: string;
  /** the bytes themselves (the backup manifest), stamped `mtimeMs` (default the epoch). */
  data?: Buffer;
  mtimeMs?: number;
}

/** One member as it went into the archive: what the backup manifest records. */
export interface TarMember {
  path: string;
  bytes: number;
  sha256: string;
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

/**
 * The archive as a stream of chunks (pipe it through gzip and into a file). `files` may be produced lazily: a member
 * that is taken only after the earlier ones are written can hold what `done` heard about them (the backup manifest, last).
 * `done` gets every member's size and sha256 once its bytes are out.
 */
export async function* tarStream(
  files: Iterable<TarFile> | AsyncIterable<TarFile>,
  done?: (member: TarMember) => void,
): AsyncGenerator<Buffer> {
  for await (const f of files) {
    const { data, source } = f;
    if (data === undefined ? source === undefined : source !== undefined)
      throw new Error(
        `${f.path}: a tar member has a source file or data, not both and not neither`,
      );
    const s = data ? { size: data.length, mtimeMs: f.mtimeMs ?? 0 } : await stat(source as string);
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
    const hash = createHash('sha256');
    let n = 0;
    if (data) {
      hash.update(data);
      n = data.length;
      yield data;
    } else
      for await (const chunk of createReadStream(source as string)) {
        n += (chunk as Buffer).length;
        if (n > s.size) throw new Error(`${f.path} grew while archiving`);
        hash.update(chunk as Buffer);
        yield chunk as Buffer;
      }
    if (n !== s.size) throw new Error(`${f.path} shrank while archiving`);
    yield padding(s.size);
    done?.({ path: f.path, bytes: n, sha256: hash.digest('hex') });
  }
  yield Buffer.alloc(BLOCK * 2);
}

/** The archive is not one this reader understands, or it is cut short or damaged. The message names no content. */
export class TarError extends Error {
  override readonly name = 'TarError';
}

/** Where the bytes of one member go; `end` runs once the whole body has been written. */
export interface TarSink {
  write(chunk: Buffer): void | Promise<void>;
  end(): void | Promise<void>;
}

/** Exactly `n` bytes, or what a chunked source has, one piece at a time. */
class Cursor {
  private readonly it: AsyncIterator<Uint8Array>;
  private rest: Buffer = Buffer.alloc(0);
  constructor(source: AsyncIterable<Uint8Array>) {
    this.it = source[Symbol.asyncIterator]();
  }
  /** The next piece of at most `max` bytes, undefined at the end of the source. */
  async take(max: number): Promise<Buffer | undefined> {
    while (!this.rest.length) {
      const r = await this.it.next();
      if (r.done) return undefined;
      const v = r.value;
      this.rest = Buffer.isBuffer(v)
        ? v
        : Buffer.from(v.buffer as ArrayBuffer, v.byteOffset, v.byteLength);
    }
    const out = this.rest.subarray(0, max);
    this.rest = this.rest.subarray(out.length);
    return out;
  }
  async exact(n: number): Promise<Buffer | undefined> {
    const parts: Buffer[] = [];
    for (let got = 0; got < n; ) {
      const piece = await this.take(n - got);
      if (!piece) {
        if (got === 0) return undefined;
        throw new TarError('the archive ends in the middle of a block (it was cut short)');
      }
      parts.push(piece);
      got += piece.length;
    }
    return parts.length === 1 ? (parts[0] as Buffer) : Buffer.concat(parts);
  }
}

const cstring = (b: Buffer, from: number, length: number) => {
  const end = b.indexOf(0, from);
  return b.toString('utf8', from, end < 0 || end > from + length ? from + length : end);
};

/** Octal field; a GNU base-256 size (high bit set) is refused, as the writer uses PAX `size` instead. */
function octalAt(b: Buffer, from: number, length: number, what: string): number {
  if ((b[from] ?? 0) & 0x80) throw new TarError(`a ${what} is in a form this reader does not take`);
  const text = cstring(b, from, length).trim();
  const n = text === '' ? 0 : Number.parseInt(text, 8);
  if (!/^[0-7]*$/.test(text) || !Number.isSafeInteger(n))
    throw new TarError(`a ${what} in a header is not a number`);
  return n;
}

/** The `path` and `size` of a PAX extended header (`"<len> key=value\n"` records). */
function paxFields(body: Buffer): { path?: string; size?: number } {
  const out: { path?: string; size?: number } = {};
  for (let at = 0; at < body.length; ) {
    const space = body.indexOf(0x20, at);
    const len = Number(body.toString('ascii', at, space < 0 ? at : space));
    if (!Number.isSafeInteger(len) || len < 4 || at + len > body.length)
      throw new TarError('an extended header is not well formed');
    const record = body.toString('utf8', space + 1, at + len - 1);
    const eq = record.indexOf('=');
    const key = record.slice(0, eq);
    if (key === 'path') out.path = record.slice(eq + 1);
    if (key === 'size') {
      out.size = Number(record.slice(eq + 1));
      if (!Number.isSafeInteger(out.size) || out.size < 0)
        throw new TarError('an extended header gives a size that is not a number');
    }
    at += len;
  }
  return out;
}

/**
 * Reads an archive as `tarStream` (or another ustar/PAX writer) wrote it: regular files, directories and PAX headers.
 * `visit` is asked for every regular file and returns where its bytes go (or nothing to skip them). Anything else (a link, a
 * device, a GNU long name) is refused, so nothing a hostile archive names is ever created. The whole source is read, to its end:
 * a gzip or age layer under it can only check its own trailer then. The end blocks must be there, or the archive was cut.
 */
export async function readTar(
  source: AsyncIterable<Uint8Array>,
  visit: (entry: {
    path: string;
    size: number;
  }) => TarSink | undefined | Promise<TarSink | undefined>,
): Promise<void> {
  const cur = new Cursor(source);
  const cut = () => new TarError('the archive ends before it is complete (it was cut short)');
  /** `n` bytes that must be there; the padding after a body counts too. */
  const must = async (n: number): Promise<Buffer> => {
    const bytes = await cur.exact(n);
    if (!bytes) throw cut();
    return bytes;
  };
  let pax: { path?: string; size?: number } = {};
  let ordinal = 0;
  for (;;) {
    const h = await cur.exact(BLOCK);
    if (!h) throw cut();
    if (h.every((byte) => byte === 0)) break;
    let sum = 0;
    for (let i = 0; i < BLOCK; i++) sum += i >= 148 && i < 156 ? 0x20 : (h[i] as number);
    if (sum !== octalAt(h, 148, 8, 'checksum'))
      throw new TarError(`block ${ordinal + 1} is not a tar header (its checksum is wrong)`);
    const type = String.fromCharCode(h[156] === 0 ? 0x30 : (h[156] as number));
    const own = octalAt(h, 124, 12, 'size');
    const padding = (n: number) => (BLOCK - (n % BLOCK)) % BLOCK;
    if (type === 'x' || type === 'g') {
      if (own > 1 << 20) throw new TarError('an extended header is too large');
      const body = await must(own);
      await must(padding(own));
      if (type === 'x') pax = paxFields(body);
      continue;
    }
    const size = pax.size ?? own;
    const prefix = cstring(h, 345, 155);
    const path = pax.path ?? (prefix ? `${prefix}/` : '') + cstring(h, 0, 100);
    pax = {};
    ordinal++;
    if (type === '5') continue;
    if (type !== '0')
      throw new TarError(
        `member ${ordinal} is not a regular file (a link or a device): a Seshatlas backup holds only regular files`,
      );
    const sink = await visit({ path, size });
    for (let left = size; left > 0; ) {
      const piece = await cur.take(left);
      if (!piece) throw cut();
      await sink?.write(piece);
      left -= piece.length;
    }
    await must(padding(size));
    await sink?.end();
  }
  while (await cur.take(1 << 20)) {
    // padding after the end blocks; reading it lets the layers underneath check their own trailers
  }
}
