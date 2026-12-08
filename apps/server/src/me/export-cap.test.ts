// sqlite-only: raw SQLite handle (sqliteClient)
// The size cap of "Download my data" (MU.5a): over it the route answers 413 EXPORT_TOO_LARGE and the operator exports with seshatctl.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { seedAccount } from '../mirror/testing.js';
import { type TestServer, testServer } from '../test/harness.js';
import { exportAccountToDir } from './export.js';
import { sqliteClient } from '../db/sqlite.js';

vi.mock('@seshatlas/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@seshatlas/core')>()),
  ME_EXPORT_MAX_BYTES: 10, // any photo is bigger
}));

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup('Ada');
});
afterEach(() => s.close());

it('answers 413 EXPORT_TOO_LARGE over the cap, writes nothing, frees the slot, and the operator can still export', async () => {
  await seedAccount(s.client, 'A', 1);
  const res = await s.client.get('/api/me/export');
  expect(res.status).toBe(413);
  expect(await res.json()).toMatchObject({ code: 'EXPORT_TOO_LARGE', status: 413 });
  const rows = sqliteClient(s.ctx.db)
    .prepare("SELECT 1 FROM audit_events WHERE action = 'account.export'")
    .all();
  expect(rows).toEqual([]);
  expect((await s.client.get('/api/me/export')).status).toBe(413); // not 429: the slot was freed
  const counts = await exportAccountToDir(s.ctx, 'ada', `${s.dir}/big`);
  expect(counts.attachments).toBe(1);
});
