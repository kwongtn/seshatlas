// sqlite-only: opens the backup's db.sqlite with better-sqlite3
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { generateHybridIdentity, generateIdentity, identityToRecipient } from 'age-encryption';
import Database from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { ConfigError, loadConfig } from '../config.js';
import { testServer, threeCard } from '../test/harness.js';
import { AgeError, decryptBackup, parseIdentities, parseRecipients } from './age.js';
import { backup, pruneBackups } from './backup.js';

const run = promisify(execFile);
let work = '';
beforeAll(async () => {
  work = await mkdtemp(join(tmpdir(), 'seshatlas-age-'));
});
afterAll(() => rm(work, { recursive: true, force: true }));

const keyPair = async () => {
  const identity = await generateIdentity();
  return { identity, recipient: await identityToRecipient(identity) };
};
/** The file `age-keygen` writes: comments, then the secret key. */
const keygenFile = (k: { identity: string; recipient: string }) =>
  `# created: 2026-11-01T00:00:00Z\n# public key: ${k.recipient}\n${k.identity}\n`;

async function encryptedBackup(recipients: string) {
  const s = await testServer({ SESHATLAS_BACKUP_AGE_RECIPIENT: recipients });
  await s.client.setup();
  await s.client.ok(
    s.client.post('/api/readings', threeCard({ question: 'Marker-Q-7f3a: stay or go?' })),
  );
  return s;
}

describe('encrypted backups (age)', () => {
  test('the status says new backups will be encrypted before any exists, and never carries a key', async () => {
    // Decision 16: the Settings indicator. The public key is not shown either (it names nothing useful).
    const k = await keyPair();
    const s = await encryptedBackup(k.recipient);
    try {
      const raw = await (await s.client.get('/api/backups')).text();
      expect(JSON.parse(raw)).toMatchObject({ encrypted: true, items: [] });
      for (const secret of [k.recipient, k.identity, 'AGE-SECRET-KEY', 'age1'])
        expect(raw, secret).not.toContain(secret);
    } finally {
      await s.close();
    }
    const plain = await testServer();
    try {
      await plain.client.setup();
      expect(await plain.client.ok(plain.client.get('/api/backups'))).toMatchObject({
        encrypted: false,
      });
    } finally {
      await plain.close();
    }
  });

  test('round trip with a generated key pair: the archive is encrypted, the key restores it', async () => {
    const k = await keyPair();
    const s = await encryptedBackup(k.recipient);
    try {
      const r = await s.client.ok<{ name: string; encrypted: boolean }>(
        s.client.post('/api/backups/run'),
        201,
      );
      expect(r).toMatchObject({ encrypted: true, name: expect.stringMatching(/\.tar\.gz\.age$/) });
      const file = join(s.ctx.paths.backups, r.name);
      expect((await stat(file)).mode & 0o777).toBe(0o600);
      const st = await s.client.ok<{ encrypted: boolean; items: { encrypted: boolean }[] }>(
        s.client.get('/api/backups'),
      );
      expect(st.encrypted).toBe(true);
      expect(st.items[0]?.encrypted).toBe(true);

      // unreadable without the key: age header, no gzip magic, none of the content, the system tar refuses it
      const bytes = await readFile(file);
      expect(bytes.subarray(0, 21).toString('latin1')).toBe('age-encryption.org/v1');
      expect(bytes.includes('SQLite format 3')).toBe(false);
      expect(bytes.includes('Marker-Q-7f3a')).toBe(false);
      await expect(run('tar', ['-tzf', file])).rejects.toThrow();
      // no plaintext snapshot left behind
      expect(await readdir(s.ctx.paths.tmp)).toEqual([]);

      const keyFile = join(work, 'key.txt');
      await writeFile(keyFile, keygenFile(k), { mode: 0o600 });
      const out = join(work, 'restored.tar.gz');
      await decryptBackup(file, keyFile, out);
      expect((await stat(out)).mode & 0o777).toBe(0o600);
      const x = join(work, 'x');
      await mkdir(x);
      await run('tar', ['-xzf', out, '-C', x]);
      const db = new Database(join(x, 'db.sqlite'), { readonly: true });
      try {
        expect(db.prepare('SELECT question FROM readings').pluck().get()).toBe(
          'Marker-Q-7f3a: stay or go?',
        );
      } finally {
        db.close();
      }
    } finally {
      await s.close();
    }
  });

  test('a wrong key fails clearly and leaves nothing behind; so do a non-age file and an existing target', async () => {
    const right = await keyPair();
    const wrong = await keyPair();
    const s = await encryptedBackup(right.recipient);
    try {
      const { name } = await s.client.ok<{ name: string }>(s.client.post('/api/backups/run'), 201);
      const file = join(s.ctx.paths.backups, name);
      const wrongFile = join(work, 'wrong.txt');
      await writeFile(wrongFile, keygenFile(wrong));
      const out = join(work, 'never.tar.gz');
      const err = await decryptBackup(file, wrongFile, out).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(AgeError);
      expect((err as Error).message).toMatch(/different key/);
      expect((err as Error).message).not.toContain(wrong.identity);
      expect(await readdir(work).then((n) => n.filter((f) => f.startsWith('never')))).toEqual([]);

      const junk = join(work, 'junk.age');
      await writeFile(junk, 'this is not an age file');
      const rightFile = join(work, 'right.txt');
      await writeFile(rightFile, keygenFile(right));
      await expect(decryptBackup(junk, rightFile, join(work, 'junk.out'))).rejects.toThrow(
        AgeError,
      );
      expect(await readdir(work).then((n) => n.filter((f) => f.startsWith('junk.out')))).toEqual(
        [],
      );

      await writeFile(join(work, 'taken'), 'x');
      await expect(decryptBackup(file, rightFile, join(work, 'taken'))).rejects.toThrow(
        /already exists/,
      );
      expect(await readFile(join(work, 'taken'), 'utf8')).toBe('x');

      const noKey = join(work, 'nokey.txt');
      await writeFile(noKey, `# public key: ${right.recipient}\n`);
      await expect(decryptBackup(file, noKey, join(work, 'nokey.out'))).rejects.toThrow(
        /no AGE-SECRET-KEY/,
      );

      // a truncated archive is detected, not silently accepted
      const bytes = await readFile(file);
      const cut = join(work, 'cut.age');
      await writeFile(cut, bytes.subarray(0, bytes.length - 40));
      await expect(decryptBackup(cut, rightFile, join(work, 'cut.out'))).rejects.toThrow(AgeError);
      expect(await readdir(work).then((n) => n.filter((f) => f.startsWith('cut.out')))).toEqual([]);
    } finally {
      await s.close();
    }
  });

  test('several recipients (the second one from a post-quantum key); either identity restores it', async () => {
    const a = await keyPair();
    const pq = await generateHybridIdentity();
    const pqRecipient = await identityToRecipient(pq);
    expect(pqRecipient.startsWith('age1pq1')).toBe(true);
    const s = await encryptedBackup(`# the family safe\n${a.recipient}, ${pqRecipient}\n`);
    try {
      const { name } = await s.client.ok<{ name: string }>(s.client.post('/api/backups/run'), 201);
      for (const [i, id] of [a.identity, pq].entries()) {
        const f = join(work, `id${i}.txt`);
        await writeFile(f, `${id}\n`);
        const out = join(work, `multi${i}.tar.gz`);
        await decryptBackup(join(s.ctx.paths.backups, name), f, out);
        expect((await stat(out)).size).toBeGreaterThan(100);
      }
    } finally {
      await s.close();
    }
  });

  test('retention counts encrypted archives too, and the nightly name says .age', async () => {
    const k = await keyPair();
    const s = await encryptedBackup(k.recipient);
    try {
      for (let i = 0; i < 3; i++) {
        s.advance(60_000);
        await backup(s.ctx);
      }
      expect(await pruneBackups(s.ctx.paths.backups, 2)).toBe(1);
      expect((await readdir(s.ctx.paths.backups)).every((n) => n.endsWith('.tar.gz.age'))).toBe(
        true,
      );
      expect(await readdir(s.ctx.paths.backups)).toHaveLength(2);
    } finally {
      await s.close();
    }
  });
});

describe('recipient configuration', () => {
  test('parseRecipients: lists, comments, duplicates; refuses a secret key or garbage without echoing it', async () => {
    const a = await keyPair();
    const b = await keyPair();
    expect(parseRecipients(undefined)).toEqual([]);
    expect(parseRecipients('  \n')).toEqual([]);
    expect(
      parseRecipients(`# comment with age1 words\n${a.recipient}\n${b.recipient},${a.recipient}`),
    ).toEqual([a.recipient, b.recipient]);
    for (const bad of [a.identity, 'age1notakey', 'ssh-ed25519 AAAA']) {
      const err = (() => {
        try {
          parseRecipients(bad);
        } catch (e) {
          return e as Error;
        }
      })();
      expect(err).toBeInstanceOf(AgeError);
      expect(err?.message).not.toContain(bad.split(' ').at(-1) ?? '?');
    }
    expect(parseIdentities(keygenFile(a))).toEqual([a.identity]);
  });

  test('config reads the env or a mounted file, and fails closed on a bad key', async () => {
    const k = await keyPair();
    expect(loadConfig({ SESHATLAS_ENV: 'test' }).backupAgeRecipients).toEqual([]);
    expect(
      loadConfig({ SESHATLAS_ENV: 'test', SESHATLAS_BACKUP_AGE_RECIPIENT: k.recipient })
        .backupAgeRecipients,
    ).toEqual([k.recipient]);
    const file = join(work, 'recipients.txt');
    await writeFile(file, `# owner\n${k.recipient}\n`);
    expect(
      loadConfig({ SESHATLAS_ENV: 'test', SESHATLAS_BACKUP_AGE_RECIPIENT_FILE: file })
        .backupAgeRecipients,
    ).toEqual([k.recipient]);
    expect(() =>
      loadConfig({ SESHATLAS_ENV: 'test', SESHATLAS_BACKUP_AGE_RECIPIENT: k.identity }),
    ).toThrow(ConfigError);
    expect(() =>
      loadConfig({ SESHATLAS_ENV: 'test', SESHATLAS_BACKUP_AGE_RECIPIENT: k.identity }),
    ).toThrow(/SESHATLAS_BACKUP_AGE_RECIPIENT/);
  });
});
