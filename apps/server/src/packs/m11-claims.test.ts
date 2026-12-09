// M11.0 check-then-write race on the personal overlay (c3 H-H3-02, review C-2). `PUT /api/overlays/personal/:deck_id` replaced
// the row with a DELETE and an INSERT. Before M11 those two ran in one synchronous stretch. Now two saves that start together
// interleave (A.DELETE, B.DELETE, A.INSERT, B.INSERT) and the primary key (user_id, deck_id) turns B's insert into a 500.
// The second test is review C-5: a failure after the commit of a pack install must not delete the files the rows name.
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { PersonalOverlay } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { eq } from 'drizzle-orm';
import { zipSync } from 'fflate';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { packOverlays, packs } from '../db/schema.js';
import { type TestServer, testServer } from '../test/harness.js';

let s: TestServer;
beforeAll(async () => {
  s = await testServer();
  await s.client.setup('Ada');
}, 60_000);
afterAll(() => s.close());

const overlay = (n: string) => ({
  locale: 'en',
  cards: { 'cups-03': { keywords_add: [n], notes: n } },
  position_meanings: {},
});

it('H-H3-02: personal overlay saves started together all answer 200 and leave one row, the last one saved', async () => {
  const c = s.client;
  const names = ['a', 'b', 'c', 'd', 'e', 'f'];
  const answers = await Promise.all(
    names.map((n) => c.put('/api/overlays/personal/rws-1909', overlay(n))),
  );
  expect(answers.map((r) => r.status)).toEqual(names.map(() => 200));
  const rows = await s.ctx.db.rows(s.ctx.db.select().from(packOverlays));
  expect(rows).toHaveLength(1);
  const kept = await c.ok<PersonalOverlay>(c.get('/api/overlays/personal/rws-1909'));
  expect(names).toContain(kept.cards['cups-03']?.notes);
  expect(kept.updated_at).toBe(rows[0]?.updated_at);
});

it('C-5: a failure after the commit of a pack install leaves the pack files its rows name', async () => {
  const files = await readPackDir(
    join(import.meta.dirname, '../../../../fixtures/packs/valid/overlay'),
  );
  const form = new FormData();
  form.set(
    'file',
    new File([zipSync(Object.fromEntries(files)) as Uint8Array<ArrayBuffer>], 'pack.zip', {
      type: 'application/zip',
    }),
  );
  // the registry reload runs after the COMMIT; if it fails, the install answers 500 but the rows are already there
  const reload = vi.spyOn(s.ctx.packs, 'reload').mockRejectedValueOnce(new Error('boom'));
  try {
    expect((await s.client.request('POST', '/api/packs/import', { form })).status).toBe(500);
  } finally {
    reload.mockRestore();
  }
  const row = await s.ctx.db.row(
    s.ctx.db.select().from(packs).where(eq(packs.pack_id, 'kwongtn/rws-personal')),
  );
  expect(row?.version).toBe('0.3.0');
  const dir = join(s.dir, 'packs/overlay/kwongtn/rws-personal@0.3.0');
  expect((await stat(join(dir, 'overlay.yaml'))).isFile()).toBe(true);
  await s.ctx.packs.reload();
  expect(s.ctx.packs.byRef('kwongtn/rws-personal@0.3.0')).toBeTruthy();
});
