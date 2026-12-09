// M11.0 check-then-write race on the stored context snapshots (c3 H-H4a-06, review B F2). Before M11 `writeSnapshots` (a DELETE
// of the owner's rows, then an INSERT) ran in one synchronous stretch. Now each statement is an await, so two requests that both
// found nothing stored and both computed meet in the middle: A.DELETE, B.DELETE, A.INSERT, B.INSERT, and the unique index
// `context_snapshots_owner` turns B's insert into a 500. The fix is one transaction around the write (and, for an entity, around
// the check that it still exists).
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { contextSnapshots, entities, readings } from '../db/schema.js';
import { type TestServer, testServer, threeCard } from '../test/harness.js';
import type { ChartSource } from './chart-options.js';
import {
  type ChartSubject,
  chartCacheSize,
  chartsAsOf,
  clearChartCache,
  noonOf,
} from './charts.js';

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

// A purge that commits between the compute and the write: the owner is gone, and nothing may be written for it (no foreign
// key: `owner_id` is polymorphic, so the rows would stay for good, with the birth data or the reading's time and place).
const short = (id: string) => id.slice(0, 8).toLowerCase();
/** Runs `before` once, at the first `db.tx` of the request under test (before it takes the gate), then lets the real one go on. */
function atFirstTx(before: () => Promise<void>) {
  const real = s.ctx.db.tx.bind(s.ctx.db);
  let fired = false;
  const spy = vi.spyOn(s.ctx.db, 'tx').mockImplementation(async (fn, opts) => {
    if (!fired) {
      fired = true;
      await before();
    }
    return real(fn, opts);
  });
  return { fired: () => fired, restore: () => spy.mockRestore() };
}

it('H-H4a-06: a person purged just before the chart snapshots are written gets none', async () => {
  const c = s.client;
  const e = await c.ok<{ id: string }>(
    c.post('/api/entities', { type: 'person', name: 'Purge Pat', birth: BIRTH }),
    201,
  );
  await c.ok(c.delete(`/api/entities/${e.id}`));
  await wipe('entity', e.id);
  let purged = 0;
  const hook = atFirstTx(async () => {
    purged = (
      await c.post(`/api/entities/${e.id}/purge`, {
        confirm: short(e.id),
        replace_with: 'anonymous',
        scrub: { mentions: false, plain_names: false },
      })
    ).status;
  });
  await c.get(`/api/entities/${e.id}`);
  hook.restore();
  expect(hook.fired()).toBe(true);
  expect(purged).toBe(200);
  expect(
    await s.ctx.db.rows(s.ctx.db.select().from(entities).where(eq(entities.id, e.id))),
  ).toEqual([]);
  expect(await providersOf('entity', e.id)).toEqual([]);
});

it('H-H5-05: a reading purged just before its context snapshots are written gets none', async () => {
  const c = s.client;
  const made = await c.ok<{ reading: { id: string } }>(c.post('/api/readings', threeCard()), 201);
  const id = made.reading.id;
  await wipe('reading', id);
  await c.ok(c.delete(`/api/readings/${id}`)); // the context route reads a trashed reading too
  let purged = 0;
  const hook = atFirstTx(async () => {
    purged = (await c.post(`/api/readings/${id}/purge`, { confirm: short(id) })).status;
  });
  const res = await c.get(`/api/readings/${id}/context`);
  hook.restore();
  expect(hook.fired()).toBe(true);
  expect(purged).toBe(200);
  expect(res.status).toBe(200); // as if the read came first
  expect(await s.ctx.db.rows(s.ctx.db.select().from(readings).where(eq(readings.id, id)))).toEqual(
    [],
  );
  expect(await providersOf('reading', id)).toEqual([]);
});

// C7 (review F6): `chartsAsOf` took its cache epoch after its first await, so a clear (a purge, a birth edit) that landed
// during that hop was not seen and the chart computed from the old row was remembered after it. The epoch is read at entry.
it('C7: a chart computed while the chart cache was cleared is not remembered', async () => {
  const tz = 'Asia/Kuala_Lumpur';
  const source: ChartSource = { tz, late_zi_next_day: false, ui_locale: 'en' };
  const subject: ChartSubject = {
    birth: { datetime: BIRTH.datetime, tz, time_known: 'exact' },
    gender: 'female',
    type: 'person',
    property: null,
    spellings: null,
  };
  clearChartCache();
  expect(chartCacheSize()).toBe(0);
  const computing = chartsAsOf(s.ctx, source, subject, { at: noonOf('2026-11-24', tz), tz });
  clearChartCache(); // while chartsAsOf waits at its first await
  const entries = await computing;
  expect(entries.some((e) => e.snapshot !== null)).toBe(true);
  expect(chartCacheSize()).toBe(0);
});
