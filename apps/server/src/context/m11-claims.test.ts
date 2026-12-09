// M11.0 check-then-write race on the stored context snapshots (c3 H-H4a-06, review B F2). Before M11 `writeSnapshots` (a DELETE
// of the owner's rows, then an INSERT) ran in one synchronous stretch. Now each statement is an await, so two requests that both
// found nothing stored and both computed meet in the middle: A.DELETE, B.DELETE, A.INSERT, B.INSERT, and the unique index
// `context_snapshots_owner` turns B's insert into a 500. The fix is one transaction around the write (and, for an entity, around
// the check that it still exists).
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { contextSnapshots } from '../db/schema.js';
import { type TestServer, testServer, threeCard } from '../test/harness.js';

const BIRTH = {
  datetime: '1990-05-05T08:30:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
};
let s: TestServer;
beforeAll(async () => {
  s = await testServer();
  await s.client.setup('Ada');
}, 60_000);
afterAll(() => s.close());

const owned = (type: 'entity' | 'reading', id: string) =>
  and(eq(contextSnapshots.owner_type, type), eq(contextSnapshots.owner_id, id));
const wipe = (type: 'entity' | 'reading', id: string) =>
  s.ctx.db.exec(s.ctx.db.delete(contextSnapshots).where(owned(type, id)));
const providersOf = async (type: 'entity' | 'reading', id: string) =>
  (
    await s.ctx.db.rows(
      s.ctx.db
        .select({ provider_id: contextSnapshots.provider_id })
        .from(contextSnapshots)
        .where(owned(type, id)),
    )
  ).map((r) => r.provider_id);

it('H-H4a-06: page loads of a person with a birth and no stored charts, started together, all answer 200 and store one set', async () => {
  const c = s.client;
  const e = await c.ok<{ id: string }>(
    c.post('/api/entities', { type: 'person', name: 'Chart Cleo', birth: BIRTH }),
    201,
  );
  await wipe('entity', e.id);
  const answers = await Promise.all([
    ...Array.from({ length: 4 }, () => c.get(`/api/entities/${e.id}`)),
    c.post(`/api/entities/${e.id}/charts/recompute`, {}),
  ]);
  expect(answers.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
  const stored = await providersOf('entity', e.id);
  expect(stored.length).toBeGreaterThan(0);
  expect(new Set(stored).size).toBe(stored.length);
});

it('H-H4a-06: context reads of one reading with no stored snapshots, started together, all answer 200 and store one set', async () => {
  const c = s.client;
  const made = await c.ok<{ reading: { id: string } }>(c.post('/api/readings', threeCard()), 201);
  const id = made.reading.id;
  expect((await providersOf('reading', id)).length).toBeGreaterThan(0);
  await wipe('reading', id);
  const answers = await Promise.all([
    ...Array.from({ length: 4 }, () => c.get(`/api/readings/${id}/context`)),
    c.post(`/api/readings/${id}/context/recompute`, {}),
  ]);
  expect(answers.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
  const stored = await providersOf('reading', id);
  expect(stored.length).toBeGreaterThan(0);
  expect(new Set(stored).size).toBe(stored.length);
});
