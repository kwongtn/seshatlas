// sqlite-only: raw SQLite handle (sqliteClient)
// The mirror after MU.5a (docs/handoffs/mu-contracts.md section 3.10): one folder per person from the second account on, each
// written by the same swap code with every read filtered by user, and the one-account layout unchanged.
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { audit } from '../jobs/audit.js';
import { runMirror } from '../jobs/run.js';
import { type TestServer, testServer } from '../test/harness.js';
import { exportMirror, mirrorTargets } from './export.js';
import { type Seeded, seedAccount, textOf, tree } from './testing.js';

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup('Ada');
});
afterEach(() => s.close());

const root = () => s.ctx.paths.mirror;
const idOf = (username: string) =>
  (
    sqliteClient(s.ctx.db).prepare('SELECT id FROM users WHERE username = ?').get(username) as {
      id: string;
    }
  ).id;

describe('the one-account layout', () => {
  it('is the mirror directory itself, with the same top level as always', async () => {
    await seedAccount(s.client, 'A', 1);
    await runMirror(s.ctx, 'manual');
    expect((await readdir(root())).sort()).toEqual([
      'attachments',
      'entities',
      'index.yaml',
      'journal',
      'packs',
      'records.yaml',
      'settings.yaml',
    ]);
    expect(await stat(root()).then((x) => x.mode & 0o777)).toBe(0o700);
  });

  it('keeps the instance rows (a backup line, an old tombstone) in the one person’s mirror, and drops them from the second account on', async () => {
    await audit(s.ctx, {
      userId: null,
      actor: 'system',
      action: 'backup.created',
      target_type: 'backup',
      target_id: 'INSTANCE_ROW_backup',
      details: {},
    });
    sqliteClient(s.ctx.db)
      .prepare(
        "INSERT INTO tombstones (id, record_type, record_id, purged_at, user_id) VALUES ('t1', 'reading', 'INSTANCE_ROW_tombstone', '2026-10-01T00:00:00+08:00', NULL)",
      )
      .run();
    await runMirror(s.ctx, 'manual');
    expect(await textOf(root())).toContain('INSTANCE_ROW_backup');
    expect(await textOf(root())).toContain('INSTANCE_ROW_tombstone');
    await s.addUser({ name: 'Bea' });
    await runMirror(s.ctx, 'manual');
    expect(await textOf(root())).not.toContain('INSTANCE_ROW_');
  });
});

describe('from the second account on', () => {
  it('moves the one-account mirror whole into its owner’s folder, then replaces it, leaving no file at the top', async () => {
    const ada = await seedAccount(s.client, 'A', 1);
    await runMirror(s.ctx, 'manual');
    const before = await tree(root());
    await writeFile(join(root(), 'stray.txt'), 'left by somebody');

    await s.addUser({ name: 'Bea' });
    // the move alone: every byte, the stray file too (it is a rename, not a render)
    await mirrorTargets(s.ctx, root());
    expect(await readdir(root())).toEqual(['ada']);
    expect(await readFile(join(root(), 'ada', 'stray.txt'), 'utf8')).toBe('left by somebody');
    expect([...(await tree(join(root(), 'ada')))]).toEqual(
      [...before, ['stray.txt', expect.any(String)]].sort(([a], [b]) => (a < b ? -1 : 1)),
    );

    // the job: every person's folder written by the swap, so nothing that is not in the database stays
    await runMirror(s.ctx, 'manual');
    expect((await readdir(root())).sort()).toEqual(['ada', 'bea']);
    await expect(stat(join(root(), 'ada', 'stray.txt'))).rejects.toThrow();
    const after = await tree(join(root(), 'ada'));
    for (const [path, sha] of before)
      if (/^(journal|entities|attachments)\//.test(path)) expect(after.get(path)).toBe(sha);
    expect((await textOf(join(root(), 'ada'))).includes(ada.canaries[1] ?? '')).toBe(true);
    // no leftover swap directories next to the folders
    expect((await readdir(root())).filter((n) => n.startsWith('.'))).toEqual([]);
  });

  it('replaces a one-account mirror whose settings.yaml cannot be read instead of stopping everybody', async () => {
    await seedAccount(s.client, 'A', 1);
    await runMirror(s.ctx, 'manual');
    await writeFile(join(root(), 'settings.yaml'), ': : [\n  - {');
    await s.addUser({ name: 'Bea' });
    await runMirror(s.ctx, 'manual'); // no owner can be named: the old tree goes, and each person is written afresh
    expect((await readdir(root())).sort()).toEqual(['ada', 'bea']);
    expect(await textOf(join(root(), 'ada'))).toContain('CANARY_question_A');
  });

  it('writes each person’s folder with mode 0700 and holds nothing of the other two', async () => {
    const seeds: Record<string, Seeded> = { ada: await seedAccount(s.client, 'A', 1) };
    for (const [name, no] of [
      ['Bea', 2],
      ['Cyd', 3],
    ] as const) {
      const c = await s.addUser({ name });
      seeds[name.toLowerCase()] = await seedAccount(c, name.slice(0, 1), no);
    }
    await runMirror(s.ctx, 'manual');
    expect((await readdir(root())).sort()).toEqual(['ada', 'bea', 'cyd']);
    for (const [who, mine] of Object.entries(seeds)) {
      const dir = join(root(), who);
      expect(await stat(dir).then((x) => x.mode & 0o777)).toBe(0o700);
      const all = await textOf(dir);
      for (const c of mine.canaries) expect(all, `${who} lacks ${c}`).toContain(c);
      for (const [other, theirs] of Object.entries(seeds))
        if (other !== who) {
          for (const c of theirs.canaries) expect(all, `${who} holds ${c}`).not.toContain(c);
          for (const id of [theirs.reading, theirs.entity, theirs.attachment, idOf(other)])
            expect(all, `${who} holds an id of ${other}`).not.toContain(id);
        }
    }
  });

  it('refuses an export that does not say whose, and one for an account that does not exist', async () => {
    await s.addUser({ name: 'Bea' });
    await expect(exportMirror(s.ctx, join(root(), 'x'))).rejects.toThrow(/more than one account/);
    await expect(
      exportMirror(s.ctx, join(root(), 'x'), { userId: 'no-such-account' }),
    ).rejects.toThrow(/No such account/);
  });

  it('exports a person’s own mirror to any directory (seshatctl export mirror --user)', async () => {
    const bea = await s.addUser({ name: 'Bea' });
    const mine = await seedAccount(bea, 'B', 2);
    const out = join(s.dir, 'bea-only');
    await exportMirror(s.ctx, out, { userId: bea.userId });
    expect(await textOf(out)).toContain(mine.canaries[1]);
    expect((await readdir(out)).sort()).toContain('index.yaml');
  });

  it('keeps a disabled account’s folder as it was, and does not write it again', async () => {
    const bea = await s.addUser({ name: 'Bea' });
    await seedAccount(bea, 'B', 2);
    await runMirror(s.ctx, 'manual');
    const before = await tree(join(root(), 'bea'));
    sqliteClient(s.ctx.db)
      .prepare("UPDATE users SET status = 'disabled' WHERE username = 'bea'")
      .run();
    await seedAccount(s.client, 'A', 1);
    await runMirror(s.ctx, 'manual');
    expect(await tree(join(root(), 'bea'))).toEqual(before);
    expect(await textOf(join(root(), 'ada'))).toContain('CANARY_question_A');
  });

  it('does not use a username as a path that could climb or hide', async () => {
    const dots = await s.addUser({ name: 'Dots', username: '..x' });
    await runMirror(s.ctx, 'manual');
    expect((await readdir(root())).sort()).toEqual(['%2E.x', 'ada']);
    expect(dots.userId).toBeTruthy();
    await mkdir(join(root(), 'later'), { recursive: true }); // a stray folder is not a person and is left alone
    await runMirror(s.ctx, 'manual');
    expect((await readdir(root())).sort()).toEqual(['%2E.x', 'ada', 'later']);
  });
});
