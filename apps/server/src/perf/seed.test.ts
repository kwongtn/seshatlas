// The performance seed (perf/seed.ts, SPEC §14.6) goes through the real write path, on both backends (M11.2): `server` seeds FTS5,
// `server-pg` readings_search. A small seed here proves what the opt-in run of perf.test.ts (10 000 readings) relies on: every
// seeded reading has its search row, the readings with an accepted interpretation (every fifth) are indexed again after the
// interpretation is inserted, and the API finds them. The rows are read straight from the tables (test/search-tables.ts).
import { asc } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readings, users } from '../db/schema.js';
import { type TestServer, testServer } from '../test/harness.js';
import { ownerSeqs, searchRowOf, searchSeqs } from '../test/search-tables.js';
import { seedReadings } from './seed.js';

let s: TestServer;
beforeAll(async () => {
  s = await testServer();
  await s.client.setup();
}, 60_000);
afterAll(() => s.close());

describe('seedReadings', () => {
  it('indexes every reading it writes, and the accepted interpretation of every fifth', async () => {
    const db = s.ctx.db;
    const user = await db.row(db.select({ id: users.id }).from(users).limit(1));
    const done = await seedReadings(s.ctx, user?.id ?? '', 11, 3);
    expect(done).toMatchObject({ readings: 11, placements: 33 });

    // one row per reading, no other
    expect(await searchSeqs(db, 'readings')).toHaveLength(11);
    expect(await searchSeqs(db, 'readings')).toEqual(await ownerSeqs(db, 'readings'));

    const ids = (
      await db.rows(db.select({ id: readings.id }).from(readings).orderBy(asc(readings.seq)))
    ).map((r) => r.id);
    for (const [i, id] of ids.entries()) {
      const row = await searchRowOf(db, 'readings', id);
      expect(row?.question, `reading ${i}`).toContain('Should the');
      expect(row?.cards, `reading ${i}`).toContain('rws-1909/');
      // readings 0, 5 and 10 carry an interpretation, which the seed inserts after the reading was indexed
      if (i % 5 === 0) expect(row?.interpretations, `reading ${i}`).toContain(' point to ');
      else expect(row?.interpretations, `reading ${i}`).toBe('');
    }

    // found through the API: all of them by a word of every question, the three by a word of their interpretation
    const c = s.client;
    const hits = async (q: string) =>
      (
        await c.ok<{ items: { id: string }[] }>(c.get(`/api/readings?q=${encodeURIComponent(q)}`))
      ).items
        .map((x) => x.id)
        .sort();
    expect(await hits('Should the')).toEqual([...ids].sort());
    expect(await hits('point to')).toEqual([ids[0], ids[5], ids[10]].sort());
    expect(await hits('xyzzy')).toEqual([]);
  });
});
