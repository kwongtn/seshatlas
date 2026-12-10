// sqlite-only: the tar format alone, no database: one run is enough
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { readTar, TarError, type TarFile, type TarMember, tarStream } from './tar.js';

const run = promisify(execFile);
let dir = '';
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'seshatlas-tar-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
async function bytes(source: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const c of source) parts.push(Buffer.from(c));
  return Buffer.concat(parts);
}
/** The archive cut into pieces of `step` bytes, as a file or a decrypting stream hands it over. */
async function* pieces(b: Buffer, step: number): AsyncGenerator<Buffer> {
  for (let at = 0; at < b.length; at += step) yield b.subarray(at, at + step);
}
/** Every member of an archive: path -> bytes. */
async function members(source: AsyncIterable<Uint8Array>): Promise<Map<string, Buffer>> {
  const out = new Map<string, Buffer>();
  await readTar(source, ({ path }) => {
    const parts: Buffer[] = [];
    return {
      write: (c) => {
        parts.push(Buffer.from(c));
      },
      end: () => {
        out.set(path, Buffer.concat(parts));
      },
    };
  });
  return out;
}

describe('the tar reader', () => {
  const long = `${'deep/'.repeat(30)}名前-${'x'.repeat(120)}.txt`;
  const body = Buffer.from('y'.repeat(1000));

  test('reads what the writer wrote, however the bytes arrive, and the writer reports what it wrote', async () => {
    const src = join(dir, 'src.txt');
    await writeFile(src, body);
    const files: TarFile[] = [
      { path: 'a.txt', source: src },
      { path: long, source: src },
      { path: 'empty', data: Buffer.alloc(0) },
      { path: 'exact-block', data: Buffer.alloc(512, 7) },
      { path: 'manifest.json', data: Buffer.from('{"k":"灯塔"}\n'), mtimeMs: 5000 },
    ];
    const done: TarMember[] = [];
    const archive = await bytes(tarStream(files, (m) => done.push(m)));
    const expected = new Map<string, Buffer>([
      ['a.txt', body],
      [long, body],
      ['empty', Buffer.alloc(0)],
      ['exact-block', Buffer.alloc(512, 7)],
      ['manifest.json', Buffer.from('{"k":"灯塔"}\n')],
    ]);
    expect(done).toEqual(
      [...expected].map(([path, b]) => ({ path, bytes: b.length, sha256: sha(b) })),
    );
    for (const step of [archive.length, 4096, 513, 512, 100, 3])
      expect(await members(pieces(archive, step))).toEqual(expected);
  });

  test('reads an archive that the system tar wrote (ustar and PAX headers, folders)', async () => {
    const root = join(dir, 'system');
    await mkdir(join(root, 'sub', 'deeper'), { recursive: true });
    await writeFile(join(root, 'a.txt'), 'first');
    await writeFile(join(root, 'sub', 'b.txt'), 'second 名前');
    await writeFile(join(root, 'sub', 'deeper', 'c.txt'), '');
    const archive = join(dir, 'system.tar');
    await run('tar', ['-cf', archive, '-C', root, 'a.txt', 'sub'], {
      env: { ...process.env, COPYFILE_DISABLE: '1' },
    });
    const got = await members(createReadStream(archive));
    expect(Object.fromEntries([...got].map(([p, b]) => [p, b.toString()]))).toEqual({
      'a.txt': 'first',
      'sub/b.txt': 'second 名前',
      'sub/deeper/c.txt': '',
    });
  });

  const good = async () => bytes(tarStream([{ path: 'f', data: Buffer.alloc(700, 1) }]));

  test.each([
    ['nothing at all', (b: Buffer) => b.subarray(0, 0)],
    ['a header cut in two', (b: Buffer) => b.subarray(0, 100)],
    ['a body cut in two', (b: Buffer) => b.subarray(0, 512 + 300)],
    ['a body without its padding', (b: Buffer) => b.subarray(0, 512 + 700)],
    ['a padding cut in two', (b: Buffer) => b.subarray(0, 512 + 700 + 10)],
    ['the end blocks missing', (b: Buffer) => b.subarray(0, 512 + 1024)],
  ])('refuses an archive that is cut short: %s', async (_name, cut) => {
    await expect(members(pieces(cut(await good()), 200))).rejects.toThrow(TarError);
  });

  test('refuses a header whose checksum is wrong, and text that is not a tar at all', async () => {
    const b = await good();
    b[0] = (b[0] as number) ^ 1;
    await expect(members(pieces(b, 512))).rejects.toThrow(/checksum is wrong/);
    await expect(
      members(pieces(Buffer.from('not a tar archive, '.repeat(60)), 512)),
    ).rejects.toThrow(TarError);
  });

  test('refuses a link or a device: only regular files come out', async () => {
    const b = await good();
    b.write('2', 156, 'ascii'); // a symbolic link
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 0x20 : (b[i] as number);
    b.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii');
    await expect(members(pieces(b, 512))).rejects.toThrow(/not a regular file/);
  });

  test('an error of the source is the source error, not a tar error', async () => {
    async function* broken(): AsyncGenerator<Buffer> {
      yield (await good()).subarray(0, 600);
      throw new Error('the layer underneath failed');
    }
    await expect(members(broken())).rejects.toThrow('the layer underneath failed');
  });

  test('the writer refuses a member with a source and data, or with neither', async () => {
    const both = { path: 'x', data: Buffer.alloc(1), source: '/x' };
    await expect(bytes(tarStream([both]))).rejects.toThrow(/not both and not neither/);
    await expect(bytes(tarStream([{ path: 'x' }]))).rejects.toThrow(/not both and not neither/);
  });
});
