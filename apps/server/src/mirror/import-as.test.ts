// sqlite-only: raw SQLite handle (sqliteClient)
// `seshatctl import mirror --as <username>` (MU.5a, docs/handoffs/mu-contracts.md sections 3.10 and 5): a mirror comes in as a NEW
// account of a database that already has accounts, and nothing of the others changes or becomes visible to it.
import { cp, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { PASSPHRASE, type TestServer, testServer } from '../test/harness.js';
import { exportMirror } from './export.js';
import { MirrorError } from './format.js';
import { importMirror } from './import.js';
import { type Seeded, seedAccount, textOf, tree } from './testing.js';

let x: TestServer; // the source: Ada and Bea
let ada: Seeded;
let adaId: string;
let beaId: string;
let dirA: string;
let dirB: string;
const open: TestServer[] = [];

beforeAll(async () => {
  x = await testServer();
  open.push(x);
  await x.client.setup('Ada');
  const b = await x.addUser({ name: 'Bea' });
  ada = await seedAccount(x.client, 'A', 1);
  await seedAccount(b, 'B', 2);
  adaId = (
    sqliteClient(x.ctx.db).prepare("SELECT id FROM users WHERE username = 'ada'").get() as {
      id: string;
    }
  ).id;
  beaId = b.userId;
  dirA = join(x.dir, 'out-a');
  dirB = join(x.dir, 'out-b');
  await exportMirror(x.ctx, dirA, { userId: adaId });
  await exportMirror(x.ctx, dirB, { userId: beaId });
}, 60_000);
afterAll(async () => {
  for (const s of open) await s.close();
});

/** A database with one account of its own, Bob, that already holds data and has room for more accounts. */
async function target(): Promise<{ t: TestServer; bob: Seeded; bobId: string }> {
  const t = await testServer({ SESHATLAS_MAX_USERS: '5' });
  open.push(t);
  await t.client.setup('Bob');
  const bob = await seedAccount(t.client, 'T', 5);
  const bobId = (
    sqliteClient(t.ctx.db).prepare("SELECT id FROM users WHERE username = 'bob'").get() as {
      id: string;
    }
  ).id;
  return { t, bob, bobId };
}

const countsOf = (t: TestServer, userId: string) =>
  Object.fromEntries(
    ['readings', 'entities', 'attachments', 'tags', 'audit_events', 'export_records'].map((n) => [
      n,
      (
        sqliteClient(t.ctx.db)
          .prepare(`SELECT COUNT(*) AS n FROM ${n} WHERE user_id = ?`)
          .get(userId) as { n: number }
      ).n,
    ]),
  );

describe('import into an empty database (no --as)', () => {
  it('gives account A’s mirror back byte for byte from a mirror that was written on an instance with two accounts', async () => {
    const t = await testServer();
    open.push(t);
    await importMirror(t.ctx, dirA);
    const again = join(t.dir, 'again');
    await exportMirror(t.ctx, again);
    expect(await tree(again)).toEqual(await tree(dirA));
    expect(await textOf(again)).not.toContain('CANARY_question_B');
  });
});

describe('import --as', () => {
  it('adds A as a new member account, keeps every id, and leaves the account that was there untouched', async () => {
    const { t, bob, bobId } = await target();
    const bobBefore = join(t.dir, 'bob-before');
    await exportMirror(t.ctx, bobBefore, { userId: bobId });
    const counts = countsOf(t, bobId);

    const r = await importMirror(t.ctx, dirA, { as: 'Ada2' });
    expect(r).toMatchObject({ readings: 1, entities: 1, attachments: 1 });

    const row = sqliteClient(t.ctx.db)
      .prepare(
        'SELECT id, username, username_key, role, status, passphrase_hash FROM users WHERE id = ?',
      )
      .get(adaId);
    expect(row).toEqual({
      id: adaId,
      username: 'ada2',
      username_key: 'ada2',
      role: 'member',
      status: 'active',
      passphrase_hash: null,
    });
    // every id stays as in the file
    for (const id of [ada.reading, ada.entity, ada.attachment])
      expect(
        await sqliteClient(t.ctx.db)
          .prepare(
            'SELECT 1 AS n FROM (SELECT id FROM readings UNION SELECT id FROM entities UNION SELECT id FROM attachments) WHERE id = ?',
          )
          .get(id),
      ).toBeTruthy();

    // Bob: the same rows, and the same mirror (the audit line of the export itself is the only thing that moves)
    const bobAfter = join(t.dir, 'bob-after');
    await exportMirror(t.ctx, bobAfter, { userId: bobId });
    expect(countsOf(t, bobId)).toEqual({ ...counts, audit_events: (counts.audit_events ?? 0) + 1 });
    const [was, is] = [await tree(bobBefore), await tree(bobAfter)];
    for (const k of [...was.keys()].filter((p) => p !== 'records.yaml'))
      expect(is.get(k), k).toBe(was.get(k));
    expect([...is.keys()].sort()).toEqual([...was.keys()].sort());
    expect(await textOf(bobAfter)).not.toContain('CANARY_question_A');
    expect(await textOf(bobAfter)).toContain(bob.canaries[1]);
    // the instance's own settings are Bob's instance's, not A's file's
    expect(
      sqliteClient(t.ctx.db).prepare('SELECT default_tz FROM instance_settings').get(),
    ).toEqual({
      default_tz: 'Asia/Kuala_Lumpur',
    });
  });

  it('gives the new account a way in (a reset link), and neither account sees a row of the other', async () => {
    const { t, bob } = await target();
    await importMirror(t.ctx, dirA, { as: 'ada2' });
    // no passphrase yet: nobody can log in as ada2
    expect((await t.newClient().login('anything at all', 'ada2')).status).toBe(401);
    const link = await t.client.ok<{ token: string }>(
      t.client.post(`/api/people/${adaId}/reset-link`, { passphrase: PASSPHRASE }),
      201,
    );
    const a2 = t.newClient();
    await a2.get('/api/session');
    await a2.ok(
      a2.post('/api/reset/accept', { token: link.token, passphrase: 'a2 chose this passphrase' }),
    );
    // a2 sees A's data, and only A's
    const mine = await a2.ok<{ items: { id: string }[] }>(a2.get('/api/readings'));
    expect(mine.items.map((i) => i.id)).toEqual([ada.reading]);
    const bobs = await t.client.ok<{ items: { id: string }[] }>(t.client.get('/api/readings'));
    expect(bobs.items.map((i) => i.id)).toEqual([bob.reading]);
    expect((await a2.get(`/api/readings/${bob.reading}`)).status).toBe(404);
    expect((await t.client.get(`/api/readings/${ada.reading}`)).status).toBe(404);
    expect((await a2.get(`/api/attachments/${bob.attachment}`)).status).toBe(404);
    expect((await a2.get(`/api/attachments/${ada.attachment}`)).status).toBe(200);
    expect((await t.client.get(`/api/entities/${ada.entity}`)).status).toBe(404);
    const names = await a2.ok<{ items: { id: string }[] }>(a2.get('/api/entities'));
    expect(names.items.map((e) => e.id)).toEqual([ada.entity]);
  });

  it('refuses a username that is taken, a name that is not one, a user id that is already here, and a database with no room', async () => {
    const { t } = await target();
    await expect(importMirror(t.ctx, dirA, { as: 'bob' })).rejects.toThrow(/already exists/);
    await expect(importMirror(t.ctx, dirA, { as: 'no' })).rejects.toThrow(MirrorError);
    await importMirror(t.ctx, dirA, { as: 'ada2' });
    await expect(importMirror(t.ctx, dirA, { as: 'ada3' })).rejects.toThrow(/same user id/);
    // the plain import still wants an empty database
    await expect(importMirror(t.ctx, dirB)).rejects.toThrow(/not empty/);

    const empty = await testServer();
    open.push(empty);
    await expect(importMirror(empty.ctx, dirA, { as: 'ada2' })).rejects.toThrow(/has none/);

    const tight = await testServer({ SESHATLAS_MAX_USERS: '1' });
    open.push(tight);
    await tight.client.setup('Bob');
    await expect(importMirror(tight.ctx, dirA, { as: 'ada2' })).rejects.toThrow(
      /SESHATLAS_MAX_USERS is 1/,
    );
  });

  it('refuses ids that another account already holds, names the kind of record and not its content, and changes nothing', async () => {
    const { t, bobId } = await target();
    await importMirror(t.ctx, dirB, { as: 'bea2' });
    // the same mirror under another user id: every other id is the same, so it collides with b2's rows
    const copy = join(t.dir, 'copy-b');
    await cp(dirB, copy, { recursive: true });
    const file = join(copy, 'settings.yaml');
    await writeFile(
      file,
      (await readFile(file, 'utf8')).replaceAll(beaId, '01900000-0000-7000-8000-00000000f00d'),
    );
    const before = countsOf(t, bobId);
    const rows = (
      sqliteClient(t.ctx.db).prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }
    ).n;
    const err = await importMirror(t.ctx, copy, { as: 'bea3' }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MirrorError);
    expect((err as Error).message).toMatch(
      /\((entities|readings|attachments|context_snapshots|audit_events)\)/,
    );
    expect((err as Error).message).not.toContain('CANARY');
    expect(
      (sqliteClient(t.ctx.db).prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n,
    ).toBe(rows);
    expect(countsOf(t, bobId)).toEqual(before);
  });

  it('refuses a hand-edited mirror whose photo points at another account’s reading', async () => {
    const { t, bob } = await target();
    const copy = join(t.dir, 'copy-a-owner');
    await cp(dirA, copy, { recursive: true });
    let edited = 0;
    for (const name of await readdir(copy, { recursive: true })) {
      if (!String(name).endsWith('.md')) continue;
      const file = join(copy, String(name));
      const text = await readFile(file, 'utf8');
      const next = text.replace(
        new RegExp(`(owner_id["']?: ["']?)${ada.reading}`, 'g'),
        `$1${bob.reading}`,
      );
      if (next !== text) {
        await writeFile(file, next);
        edited++;
      }
    }
    expect(edited).toBe(1);
    await expect(importMirror(t.ctx, copy, { as: 'ada2' })).rejects.toThrow(/another account/);
    expect(
      (sqliteClient(t.ctx.db).prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n,
    ).toBe(1);
  });

  it('keeps a pack that is already installed exactly as it is, and refuses one that differs', async () => {
    const { t } = await target();
    const r = await importMirror(t.ctx, dirA, { as: 'ada2' });
    expect(r.packs.installed).toEqual([]); // the built-ins are all here already
    expect(r.packs.unchanged.length).toBeGreaterThan(0);

    const t2 = await target();
    const copy = join(t2.t.dir, 'copy-a');
    await cp(dirA, copy, { recursive: true });
    const index = join(copy, 'index.yaml');
    const text = await readFile(index, 'utf8');
    await writeFile(index, text.replace(/checksum: (\S+)/, 'checksum: "0000"'));
    await expect(importMirror(t2.t.ctx, copy, { as: 'ada2' })).rejects.toThrow(/different content/);
  });
});
