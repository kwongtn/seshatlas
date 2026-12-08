// sqlite-only: raw SQLite handle (sqliteClient)
// "Download my data" (MU.5a, docs/handoffs/mu-contracts.md sections 3.14 and 5): GET /api/me/export and seshatctl users export.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { seedAccount, textOf } from '../mirror/testing.js';
import { type TestServer, testServer } from '../test/harness.js';
import { exportAccountToDir } from './export.js';

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup('Ada');
});
afterEach(() => s.close());

const audit = (action: string) =>
  sqliteClient(s.ctx.db)
    .prepare(
      'SELECT user_id, actor, target_type, details, created_at FROM audit_events WHERE action = ?',
    )
    .all(action) as {
    user_id: string;
    actor: string;
    target_type: string;
    details: string;
    created_at: string;
  }[];

describe('GET /api/me/export', () => {
  it('is a zip of the account’s mirror files with its photos and thumbnails, and no packs', async () => {
    const ada = await seedAccount(s.client, 'A', 1);
    await s.client.get(`/api/attachments/${ada.attachment}/thumb`); // thumbnails are made on first use
    const res = await s.client.get('/api/me/export');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/zip');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-disposition')).toMatch(
      /^attachment; filename="[a-z0-9.-]+\.zip"$/,
    );
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(res.headers.get('content-length')).toBeNull(); // streamed one file at a time: its size is not known up front
    const files = unzipSync(bytes);
    const names = Object.keys(files);
    for (const top of ['index.yaml', 'settings.yaml', 'records.yaml']) expect(names).toContain(top);
    expect(names.some((n) => /^journal\/\d{4}\/.+\.md$/.test(n))).toBe(true);
    expect(names.some((n) => n.startsWith('entities/'))).toBe(true);
    expect(names.filter((n) => n.startsWith('attachments/'))).toHaveLength(1);
    expect(names.filter((n) => n.startsWith('thumbs/') && n.endsWith('.webp'))).toHaveLength(1);
    expect(names.some((n) => n.startsWith('packs/'))).toBe(false);
    const text = Object.values(files)
      .map((d) => strFromU8(d, true))
      .join('\n');
    for (const c of ada.canaries) expect(text).toContain(c);
    // the photo is the stored file, byte for byte
    const photo = names.find((n) => n.startsWith('attachments/')) ?? '';
    expect(
      Buffer.from(files[photo] ?? []).equals(await readFile(join(s.ctx.paths.data, photo))),
    ).toBe(true);
  });

  it('is recorded as account.export with counts only, in the account’s own log', async () => {
    await seedAccount(s.client, 'A', 1);
    const res = await s.client.get('/api/me/export');
    const size = (await res.arrayBuffer()).byteLength;
    const [row, ...more] = audit('account.export');
    expect(more).toEqual([]);
    expect(row).toMatchObject({ actor: 'user', target_type: 'account' });
    expect(JSON.parse(row?.details ?? '{}')).toEqual({
      readings: 1,
      entities: 1,
      attachments: 1,
      thumbnails: 0,
      bytes: size,
    });
    expect(row?.details).not.toContain('CANARY');
  });

  it('needs a session, and is not something another site can start', async () => {
    expect((await s.newClient().get('/api/me/export')).status).toBe(401);
    const cross = await s.client.get('/api/me/export', {
      headers: { 'sec-fetch-site': 'cross-site' },
    });
    expect(cross.status).toBe(403);
    expect(audit('account.export')).toEqual([]);
  });

  it('answers a second request of the same account while one runs with 429, and does not block another account', async () => {
    await seedAccount(s.client, 'A', 1);
    const bea = await s.addUser({ name: 'Bea' });
    const [first, second, other] = await Promise.all([
      s.client.get('/api/me/export'),
      s.client.get('/api/me/export'),
      bea.get('/api/me/export'),
    ]);
    expect([first.status, second.status].sort()).toEqual([200, 429]);
    expect(other.status).toBe(200);
    // a slot is held until the last byte is sent: read the downloads, then the slot is free again
    for (const r of [first, second, other]) await r.arrayBuffer();
    expect((await s.client.get('/api/me/export')).status).toBe(200);
  });
});

describe('seshatctl users export', () => {
  it('writes the same files to a new directory, for any account, and records it as the operator’s', async () => {
    const bea = await s.addUser({ name: 'Bea' });
    const mine = await seedAccount(bea, 'B', 2);
    sqliteClient(s.ctx.db)
      .prepare("UPDATE users SET status = 'disabled' WHERE username = 'bea'")
      .run();
    await seedAccount(s.client, 'A', 1);
    const dir = join(s.dir, 'handover');
    const counts = await exportAccountToDir(s.ctx, 'Bea', dir);
    expect(counts).toMatchObject({ readings: 1, entities: 1, attachments: 1 });
    const names = (await readdir(dir, { recursive: true })).map(String);
    expect(names).toContain('index.yaml');
    expect(names.some((n) => n.startsWith('attachments/'))).toBe(true);
    expect(names.some((n) => n.startsWith('packs'))).toBe(false);
    const text = await textOf(dir);
    for (const c of mine.canaries) expect(text).toContain(c);
    expect(text).not.toContain('CANARY_question_A');
    expect(audit('account.export').map((r) => [r.user_id, r.actor])).toEqual([
      [bea.userId, 'system'],
    ]);
    await expect(exportAccountToDir(s.ctx, 'bea', dir)).rejects.toThrow(/already exists/);
    await expect(exportAccountToDir(s.ctx, 'nobody', join(s.dir, 'x'))).rejects.toThrow(
      /no account named/,
    );
  });
});
