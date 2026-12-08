// sqlite-only: opens the backup's db.sqlite with better-sqlite3
import { execFile } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import Database from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { type TestServer, testServer, threeCard } from '../test/harness.js';
import { backup } from './backup.js';
import { tarStream } from './tar.js';

const run = promisify(execFile);
let s: TestServer;
let out = '';

beforeAll(async () => {
  s = await testServer();
  out = await mkdtemp(join(tmpdir(), 'seshatlas-backup-'));
});
afterAll(async () => {
  await s?.close();
  await rm(out, { recursive: true, force: true });
});

describe('backup', () => {
  test('snapshot, attachments, thumbs and packs in a 0600 tar.gz; no session secret', async () => {
    await s.client.setup();
    await s.client.ok(s.client.post('/api/readings', threeCard()));
    const sha = 'ab'.repeat(32);
    await mkdir(join(s.ctx.paths.attachments, 'ab'), { recursive: true });
    await writeFile(join(s.ctx.paths.attachments, 'ab', `${sha}.webp`), 'photo');
    await mkdir(join(s.ctx.paths.thumbs, 'ab'), { recursive: true });
    await writeFile(join(s.ctx.paths.thumbs, 'ab', `${sha}.webp`), 'thumb');

    const r = await backup(s.ctx, join(out, 'dest'));
    expect(r.path).toMatch(/seshatlas-backup-20261031T094800Z\.tar\.gz$/);
    expect((await stat(r.path)).mode & 0o777).toBe(0o600);
    const list = (await run('tar', ['-tzf', r.path])).stdout.split('\n').filter(Boolean);
    expect(list).toContain('db.sqlite');
    expect(list).toContain(`attachments/ab/${sha}.webp`);
    expect(list).toContain(`thumbs/ab/${sha}.webp`);
    expect(list).toContain('packs/deck/rws-1909@1.0.0/deck.yaml');
    expect(list.some((p) => p.includes('session-secret') || p.startsWith('mirror'))).toBe(false);

    const x = join(out, 'x');
    await mkdir(x);
    await run('tar', ['-xzf', r.path, '-C', x]);
    expect(await readFile(join(x, 'attachments', 'ab', `${sha}.webp`), 'utf8')).toBe('photo');
    const db = new Database(join(x, 'db.sqlite'), { readonly: true });
    try {
      expect(db.prepare('SELECT count(*) FROM readings').pluck().get()).toBe(1);
    } finally {
      db.close();
    }
    await expect(backup(s.ctx, join(out, 'dest'))).rejects.toThrow(/already exists/);
  });

  test('tar writer: long and non-ASCII paths via PAX, read back by the system tar', async () => {
    const long = `${'deep/'.repeat(30)}名前-${'x'.repeat(120)}.txt`;
    const src = join(out, 'src.txt');
    const content = 'y'.repeat(1000);
    await writeFile(src, content);
    const archive = join(out, 'plain.tar');
    await pipeline(
      tarStream([
        { path: long, source: src },
        { path: 'short.txt', source: src },
      ]),
      createWriteStream(archive),
    );
    const x = join(out, 'plain');
    await mkdir(x);
    await run('tar', ['-xf', archive, '-C', x]);
    expect(await readFile(join(x, ...long.split('/')), 'utf8')).toBe(content);
    expect(await readFile(join(x, 'short.txt'), 'utf8')).toBe(content);
  });
});
