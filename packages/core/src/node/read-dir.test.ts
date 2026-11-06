import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PackLimits } from '../packs/files.js';
import { PackReadError } from '../packs/issues.js';
import { readPackDir } from './read-dir.js';

let root: string;
let outside: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'seshatlas-pack-'));
  outside = await mkdtemp(join(tmpdir(), 'seshatlas-outside-'));
  await write(outside, 'secret.yaml', 'secret: true\n');
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  await rm(outside, { recursive: true, force: true });
});

async function write(base: string, rel: string, content: string | Uint8Array): Promise<void> {
  await mkdir(dirname(join(base, rel)), { recursive: true });
  await writeFile(join(base, rel), content);
}

async function readError(dir: string, limits?: Partial<PackLimits>): Promise<PackReadError> {
  try {
    await readPackDir(dir, limits);
  } catch (err) {
    if (err instanceof PackReadError) return err;
    throw err;
  }
  throw new Error('expected readPackDir to throw a PackReadError');
}

const issuesOf = async (limits?: Partial<PackLimits>) =>
  (await readError(root, limits)).issues.map((i) => [i.code, i.file]);

describe('readPackDir', () => {
  it('reads nested files with POSIX paths, sorted, through a symlinked root', async () => {
    await write(root, 'deck.yaml', 'schema: deck/1\n');
    await write(root, 'cards/major/fool.png', Uint8Array.of(0x89, 0x50, 0x4e, 0x47));
    await write(root, 'meanings/zh-CN.yaml', '愚者\n');
    await write(root, 'LICENSE', 'MIT');
    const link = `${root}-link`;
    await symlink(root, link);
    try {
      const files = await readPackDir(link);
      expect([...files.keys()]).toEqual([
        'LICENSE',
        'cards/major/fool.png',
        'deck.yaml',
        'meanings/zh-CN.yaml',
      ]);
      expect(files.get('cards/major/fool.png')).toEqual(Uint8Array.of(0x89, 0x50, 0x4e, 0x47));
      expect(new TextDecoder().decode(files.get('meanings/zh-CN.yaml'))).toBe('愚者\n');
    } finally {
      await rm(link);
    }
  });

  it('skips dotfiles, OS clutter and .git without descending into it', async () => {
    await write(root, 'deck.yaml', 'a: 1\n');
    await write(root, '.hidden.yaml', 'a: 1\n');
    await write(root, '.DS_Store', 'junk');
    await write(root, '__MACOSX/._deck.yaml', 'junk');
    await write(root, 'Thumbs.db', 'junk');
    await write(root, '.git/config', 'junk');
    await symlink(outside, join(root, '.git', 'escape'));
    expect([...(await readPackDir(root)).keys()]).toEqual(['deck.yaml']);
  });

  it('refuses symlinks to files and folders without following them', async () => {
    await write(root, 'deck.yaml', 'a: 1\n');
    await symlink(join(outside, 'secret.yaml'), join(root, 'linked.yaml'));
    await symlink(outside, join(root, 'cards'));
    expect(await issuesOf()).toEqual([
      ['SYMLINK_NOT_ALLOWED', 'cards'],
      ['SYMLINK_NOT_ALLOWED', 'linked.yaml'],
    ]);
  });

  it('refuses a FIFO without blocking on it', async ({ skip }) => {
    await write(root, 'deck.yaml', 'a: 1\n');
    try {
      execFileSync('mkfifo', [join(root, 'pipe.yaml')]);
    } catch {
      skip();
    }
    expect(await issuesOf()).toEqual([['SYMLINK_NOT_ALLOWED', 'pipe.yaml']]);
  });

  it('lists every disallowed file type at once', async () => {
    await write(root, 'deck.yaml', 'a: 1\n');
    await write(root, 'run.exe', 'MZ');
    await write(root, 'cards/app.js', 'alert(1)');
    await write(root, 'logo.svg', '<svg/>');
    expect(await issuesOf()).toEqual([
      ['FILE_TYPE_NOT_ALLOWED', 'cards/app.js'],
      ['FILE_TYPE_NOT_ALLOWED', 'logo.svg'],
      ['FILE_TYPE_NOT_ALLOWED', 'run.exe'],
    ]);
  });

  it('refuses names that differ only in case or Unicode form, where the filesystem allows both', async ({
    skip,
  }) => {
    await write(root, 'café.yaml', 'a: 1\n');
    await write(root, 'café.yaml', 'a: 2\n');
    await write(root, 'Deck.yaml', 'a: 1\n');
    await write(root, 'deck.yaml', 'a: 2\n');
    if ((await readdir(root)).length < 4) skip();
    const codes = (await readError(root)).issues.map((i) => i.code);
    expect(codes).toEqual(['PATH_DUPLICATE', 'PATH_DUPLICATE']);
  });

  describe('limits', () => {
    it('stops at too many files', async () => {
      await write(root, 'a.yaml', 'a');
      await write(root, 'b.yaml', 'b');
      expect(await issuesOf({ maxFiles: 1 })).toEqual([['PACK_TOO_MANY_FILES', undefined]]);
    });

    it('stops at too many entries of any kind', async () => {
      for (const name of ['a.exe', 'b.exe', 'c.exe']) await write(root, name, 'x');
      expect(await issuesOf({ maxFiles: 1 })).toEqual([['PACK_TOO_MANY_FILES', undefined]]);
    });

    it('caps one file, with a lower cap for text', async () => {
      await write(root, 'a.png', 'x'.repeat(20));
      expect(await issuesOf({ maxFileBytes: 10 })).toEqual([['FILE_TOO_LARGE', 'a.png']]);
      expect((await readPackDir(root, { maxTextFileBytes: 10 })).size).toBe(1);
      await write(root, 'b.yaml', 'x'.repeat(20));
      expect(await issuesOf({ maxTextFileBytes: 10 })).toEqual([['FILE_TOO_LARGE', 'b.yaml']]);
    });

    it('caps the total', async () => {
      await write(root, 'a.yaml', 'x'.repeat(10));
      await write(root, 'b.yaml', 'x'.repeat(10));
      expect(await issuesOf({ maxTotalBytes: 15 })).toEqual([['PACK_TOO_LARGE', 'b.yaml']]);
    });

    it('caps folder depth', async () => {
      const deep = Array.from({ length: 33 }, (_, i) => `d${i}`).join('/');
      await write(root, `${deep}/x.yaml`, 'a');
      const err = await readError(root);
      expect(err.issues.map((i) => i.code)).toEqual(['PATH_INVALID']);
      expect(err.message).toContain('nested more than 32 folders deep');
    });
  });
});
