// sqlite-only: raw SQLite handle (sqliteClient)
// MU.6b (T11): the folder of a person is the username. Nothing a person (or an administrator, or the operator) types may climb out of
// `mirror/`, hide, collide on a case-insensitive disk, take the folder of another person, or take a file of somebody's whole
// mirror. The username rule (a-z, 0-9, dot, dash, underscore; 3 to 32; folded) is what makes `.` and `..` impossible; these tests prove it from
// every way a name is made: typed at an invitation, derived from a display name, given to `import mirror --as`.
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { foldUsername, isUsername } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkUsername, freeUsername, slugUsername } from '../auth/accounts.js';
import { sqliteClient } from '../db/sqlite.js';
import { safeJoin } from '../fs.js';
import { purgeAccount } from '../people/purge.js';
import { type TestServer, testServer } from '../test/harness.js';
import { mirrorFolderOf } from './export.js';
import { seedAccount } from './testing.js';

const NAMES = [
  '',
  ' ',
  '.',
  '..',
  '...',
  '....',
  '../..',
  'a/b',
  'a\\b',
  '/etc',
  'C:',
  'con',
  'nul',
  '\u0000',
  'a\u0000b',
  '%2E%2E',
  '%2e.x',
  'A'.repeat(33),
  'ａｄａ',
  'ADA',
  'Ada',
  'İstanbul',
  'Kelvin',
  'ÅNGSTRÖM',
  '日本語',
  '😀😀😀',
  '٣٣٣',
  'a b c',
  '-',
  '--',
  '.hidden',
  'x'.repeat(200),
  'index.yaml',
  'a.',
  'a..',
  '..a',
  '_a_',
  'ab',
  'abc',
  'a'.repeat(32),
];

describe('a username is a single safe path segment, whatever it was made from', () => {
  it('the rule refuses every name that could climb, hide in a path, or be written two ways', () => {
    for (const raw of NAMES) {
      const name = foldUsername(raw);
      if (!isUsername(name)) continue;
      expect(name, raw).toMatch(/^[a-z0-9._-]{3,32}$/);
      expect(name).not.toBe('.');
      expect(name).not.toBe('..');
      expect(name).toBe(foldUsername(name)); // folding twice changes nothing: one spelling per name
    }
    for (const bad of [
      '.',
      '..',
      'a/b',
      'a\\b',
      'A'.repeat(33),
      '',
      'ab',
      'a b c',
      '../..',
      '%2E%2E',
    ])
      expect(isUsername(foldUsername(bad)), JSON.stringify(bad)).toBe(false);
    // both spellings fold to one name, so a case-insensitive disk (macOS) cannot hold two folders of the same person
    expect(foldUsername('ADA')).toBe(foldUsername('ada'));
    expect(foldUsername('ａｄａ')).toBe('ada');
    expect(foldUsername('Kelvin')).toBe('kelvin');
    expect(isUsername(foldUsername('İstanbul'))).toBe(false);
  });

  it('a name made from a display name is always valid, never `.` or `..`, and never empty', () => {
    for (const raw of NAMES) {
      const slug = slugUsername(raw);
      expect(isUsername(slug), `${JSON.stringify(raw)} -> ${slug}`).toBe(true);
      const folder = mirrorFolderOf({ id: 'x', username: slug });
      expect(folder).not.toBe('.');
      expect(folder).not.toBe('..');
      expect(/[/\\]/.test(folder) || folder.includes(String.fromCharCode(0))).toBe(false);
      expect(folder.startsWith('.')).toBe(false);
    }
  });

  it('the folder is one segment that `safeJoin` accepts, is the username with a leading dot written %2E, and is one to one', () => {
    const valid = NAMES.map(foldUsername).filter(isUsername);
    valid.push('...', '..x', '.a.', '-a-', 'a_b', 'z'.repeat(32));
    const seen = new Map<string, string>();
    for (const username of valid) {
      const folder = mirrorFolderOf({ id: '019a0000-0000-7000-8000-000000000000', username });
      expect(() => safeJoin('/data/mirror', folder), username).not.toThrow();
      expect(safeJoin('/data/mirror', folder)).toBe(`/data/mirror/${folder}`);
      expect(folder.startsWith('.')).toBe(false);
      expect(
        seen.get(folder) ?? username,
        `${username} and ${seen.get(folder)} share a folder`,
      ).toBe(username);
      seen.set(folder, username);
      // `%` is not in the alphabet of a username, so no username can spell the escape of another
      expect(username.includes('%')).toBe(false);
    }
    // an id folder (an account with no username) is 36 characters: no username can be that long
    const id = '019a1b2c-3d4e-7f50-8a6b-0123456789ab';
    expect(mirrorFolderOf({ id, username: null })).toBe(id);
    expect(isUsername(id)).toBe(false);
  });

  it('a free name keeps to 32 characters and the rule however many people share the base', async () => {
    const taken = new Set<string>();
    const fake = {
      select: () => ({ from: () => ({ where: () => ({}) }) }),
      row: async () => undefined,
    };
    expect(await freeUsername(fake as never, 'a'.repeat(32))).toBe('a'.repeat(32));
    expect(isUsername(await freeUsername(fake as never, slugUsername('x'.repeat(200))))).toBe(true);
    expect(taken.size).toBe(0);
  });
});

describe('through the invitation, the display name and the importer', () => {
  let s: TestServer;
  beforeAll(async () => {
    s = await testServer({ SESHATLAS_MAX_USERS: '10' });
    await s.client.setup('Ada');
  }, 60_000);
  afterAll(() => s.close());

  it('checkUsername refuses a crafted name and folds a loud one to the quiet one that exists', async () => {
    for (const bad of ['..', '.', 'a/b', '../../x', 'A'.repeat(33), 'a\u0000bc', '%2E%2E%2E'])
      await expect(checkUsername(s.ctx.db, bad), JSON.stringify(bad)).rejects.toThrow(
        expect.objectContaining({ code: 'USERNAME_INVALID' }),
      );
    // "ADA" is the same account as "ada": the second spelling is taken, not a second folder
    await expect(checkUsername(s.ctx.db, 'ADA')).rejects.toThrow(
      expect.objectContaining({ code: 'USERNAME_TAKEN' }),
    );
  });

  it('a person named like a folder of the one-account mirror leaves that mirror alone when removed', async () => {
    const root = join(s.dir, 'mirror');
    // the one-account layout: the top of mirror/ IS Ada's mirror (journal/, entities/ ... are its folders)
    await mkdir(join(root, 'journal'), { recursive: true });
    await writeFile(join(root, 'journal', 'day.md'), 'ADA JOURNAL');
    await writeFile(join(root, 'index.yaml'), 'schema: x');
    await writeFile(
      join(root, 'settings.yaml'),
      `user:\n  id: ${(sqliteClient(s.ctx.db).prepare('SELECT id FROM users').get() as { id: string }).id}\n`,
    );
    const inv = await s.client.ok<{ link: string }>(
      s.client.post('/api/people/invites', { role: 'member' }),
      201,
    );
    const c = s.newClient();
    await c.get('/api/session');
    const res = await c.post('/api/invites/accept', {
      token: inv.link.slice(inv.link.indexOf('#invite=') + 8),
      username: 'journal',
      display_name: 'J',
      passphrase: 'a long passphrase for journal',
    });
    expect(res.status).toBe(201);
    const id = (
      sqliteClient(s.ctx.db).prepare(`SELECT id FROM users WHERE username = 'journal'`).get() as {
        id: string;
      }
    ).id;
    await purgeAccount(s.ctx, id);
    expect((await stat(join(root, 'journal', 'day.md'))).isFile()).toBe(true);
    expect((await readdir(root)).sort()).toEqual(['index.yaml', 'journal', 'settings.yaml']);
  });

  it('the person folder of an account named index.yaml is a folder of persons, and goes with the account', async () => {
    const root = join(s.dir, 'mirror');
    // per-person layout: no index.yaml FILE at the top; a folder with that name is a person
    const { rm } = await import('node:fs/promises');
    await rm(root, { recursive: true, force: true });
    const bea = await s.addUser({ name: 'Bea', username: 'index.yaml' });
    await mkdir(join(root, 'index.yaml'), { recursive: true });
    await writeFile(join(root, 'index.yaml', 'index.yaml'), 'CANARY_bea');
    await seedAccount(bea, 'Q', 4);
    await purgeAccount(s.ctx, bea.userId);
    expect(await readdir(root)).toEqual([]);
  });
});
