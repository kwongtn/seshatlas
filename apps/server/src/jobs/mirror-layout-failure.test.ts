// sqlite-only: raw SQLite handle (sqliteClient)
// A failure while the mirror's layout changes (the one-account mirror moving into its owner's folder) belongs to nobody in
// particular, so the text every account's `mirror.failed` row gets must hold no account's name (MU.5a, advisor review).
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { type TestServer, testServer } from '../test/harness.js';
import { runMirror } from './run.js';

vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...real,
    rename: async (from: string, to: string) => {
      if (to.endsWith('/ada'))
        throw new Error(`EACCES: permission denied, rename '${from}' -> '${to}'`);
      return real.rename(from, to);
    },
  };
});

let s: TestServer;
beforeEach(async () => {
  s = await testServer();
  await s.client.setup('Ada');
});
afterEach(() => s.close());

const failed = () =>
  sqliteClient(s.ctx.db)
    .prepare("SELECT user_id, details FROM audit_events WHERE action = 'mirror.failed' ORDER BY id")
    .all() as { user_id: string; details: string }[];

it('records one text without any username for every account when the layout change fails', async () => {
  await runMirror(s.ctx, 'manual'); // the one-account mirror, at the top
  const bea = await s.addUser({ name: 'Bea' });
  await expect(runMirror(s.ctx, 'schedule', 3)).rejects.toThrow(/permission denied/);
  const rows = failed();
  expect(rows).toHaveLength(2);
  expect(rows.map((r) => r.user_id)).toContain(bea.userId);
  for (const r of rows) {
    expect(r.details).toContain('<user>');
    expect(r.details).not.toMatch(/ada|bea/);
  }
});
