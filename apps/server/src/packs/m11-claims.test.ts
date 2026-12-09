// M11.0 check-then-write race on the personal overlay (c3 H-H3-02, review C-2). `PUT /api/overlays/personal/:deck_id` replaced
// the row with a DELETE and an INSERT. Before M11 those two ran in one synchronous stretch. Now two saves that start together
// interleave (A.DELETE, B.DELETE, A.INSERT, B.INSERT) and the primary key (user_id, deck_id) turns B's insert into a 500.
import type { PersonalOverlay } from '@seshatlas/core';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { packOverlays } from '../db/schema.js';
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
