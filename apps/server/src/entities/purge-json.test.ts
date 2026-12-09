// The entity purge's JSON-column work (SPEC P7), on the backend this project runs (SQLite in `server`, PostgreSQL 19 in `server-pg`).
// entities/purge.test.ts reads the database file, so it is sqlite-only; this is the part of the purge the PostgreSQL project can run:
// which readings name the person as querent, reader or mention and which revision snapshots hold the querent (found through the
// JSON fragments of db/fragments.ts), and the export records that list the id (rewritten in TypeScript, so both backends store the
// same compact text). The entity page's list of exports uses the same "array contains" fragment and is checked here too.
import {
  type EntityDetail,
  type EntityPurgeResult,
  type EntityView,
  newId,
  type ReadingDetail,
  shortId,
} from '@seshatlas/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exportRecords, users } from '../db/schema.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

const NONE = { mentions: false, plain_names: false };
const ANON = { type: 'anonymous', label: 'anonymous' };
let s: TestServer;
let c: TestClient;
let me: string;

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  me = (await s.ctx.db.row(s.ctx.db.select({ id: users.id }).from(users)))?.id as string;
}, 60_000);
afterAll(() => s.close());

const person = (name: string) =>
  c.ok<EntityView>(c.post('/api/entities', { type: 'person', name }), 201);
const reading = (extra: Record<string, unknown> = {}) =>
  c.ok<ReadingDetail>(c.post('/api/readings', threeCard({ tags: [], ...extra })), 201);
const named = (e: EntityView) => ({ type: 'entity' as const, id: e.id });
const purge = async (e: EntityView) => {
  await c.ok(c.delete(`/api/entities/${e.id}`));
  return await c.ok<EntityPurgeResult>(
    c.post(`/api/entities/${e.id}/purge`, {
      confirm: shortId(e.id),
      replace_with: 'anonymous',
      scrub: NONE,
    }),
  );
};
/** An export record of the account naming these entities (the app writes them when a bundle is copied out). */
const record = async (entityIds: string[], createdAt: string) => {
  const id = newId();
  await s.ctx.db.exec(
    s.ctx.db.insert(exportRecords).values({
      id,
      user_id: me,
      reading_id: null,
      reading_revision: null,
      entity_ids: entityIds,
      variant: 'minimal',
      redaction_profile: 'none',
      destination: 'clipboard',
      bundle_hash: `sha256:${'0'.repeat(64)}`,
      bytes: 1,
      prompt_ref: null,
      chart_ref: null,
      created_at: createdAt,
    }),
  );
  return id;
};
/** The stored text of every export record's list, id to text: the same on both backends or the purge is not the same purge. */
const stored = async () =>
  Object.fromEntries(
    (
      await s.ctx.db.rawRows<{ id: string; entity_ids: string }>(
        sql`SELECT id, entity_ids FROM export_records`,
      )
    ).map((r) => [r.id, r.entity_ids]),
  );

describe('the purge finds what names the person', () => {
  it('replaces the querent and the reader, drops the mention, rewrites the revision that holds the querent, and leaves the rest alone', async () => {
    const gone = await person('Gone Gil');
    const yan = await person('Yan Yu');
    const zed = await person('Zed Zo');
    const asQuerent = await reading({ querent: named(gone) });
    const asReader = await reading({ reader: named(gone) });
    const mentioned = await reading({ mentions: [yan.id, gone.id, zed.id] });
    const unrelated = await reading({ mentions: [yan.id, zed.id] });

    const done = await purge(gone);

    // Counted by what was found: a filter that finds too little or too much changes these numbers.
    expect(done.changed).toMatchObject({
      readings: 3,
      as_querent: 1,
      as_reader: 1,
      mentioned_in: 1,
      revisions: 1,
    });
    const after = async (r: ReadingDetail) =>
      (await c.ok<ReadingDetail>(c.get(`/api/readings/${r.reading.id}`))).reading;
    expect((await after(asQuerent)).querent).toEqual(ANON);
    expect((await after(asReader)).reader).toEqual(ANON);
    expect((await after(mentioned)).mentions).toEqual([yan.id, zed.id]); // the others, in their order
    expect((await after(unrelated)).mentions).toEqual([yan.id, zed.id]);
    const revisions = await c.ok<{ snapshot: { querent: unknown } }[]>(
      c.get(`/api/readings/${asQuerent.reading.id}/revisions`),
    );
    expect(revisions.map((v) => v.snapshot.querent)).toEqual([ANON]); // the id is in no snapshot either
  });
});

describe('the purge takes the id out of the export records', () => {
  it('writes the rest of each list back as compact JSON, and touches no record that does not name it', async () => {
    const gone = await person('Gone Gus');
    const yan = await person('Yan Yi');
    const zed = await person('Zed Ze');
    const middle = await record([yan.id, gone.id, zed.id], '2026-11-01T10:00:00+08:00');
    const alone = await record([gone.id], '2026-11-01T11:00:00+08:00');
    const twice = await record([gone.id, yan.id, gone.id], '2026-11-01T12:00:00+08:00');
    const other = await record([yan.id], '2026-11-01T13:00:00+08:00');
    // Valid JSON with spaces: a rewrite of this record would show as different bytes.
    await s.ctx.db.rawExec(
      sql`UPDATE export_records SET entity_ids = ${`[ "${yan.id}" ]`} WHERE id = ${other}`,
    );
    const empty = await record([], '2026-11-01T14:00:00+08:00');
    const before = await stored();
    expect(before[middle]).toBe(JSON.stringify([yan.id, gone.id, zed.id]));

    await purge(gone);

    const after = await stored();
    expect(after[middle]).toBe(JSON.stringify([yan.id, zed.id]));
    expect(after[alone]).toBe('[]');
    expect(after[twice]).toBe(JSON.stringify([yan.id]));
    expect(after[other]).toBe(before[other]); // byte for byte
    expect(after[empty]).toBe('[]');
    expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort()); // none lost, none made
  });
});

describe('the entity page lists the exports that named the person', () => {
  it('lists the records that name them, newest first, and none that name someone else', async () => {
    const anna = await person('Anna Ames');
    const ben = await person('Ben Bay');
    const withBen = await record([ben.id, anna.id], '2026-11-02T10:00:00+08:00');
    const justAnna = await record([anna.id], '2026-11-02T09:00:00+08:00');
    const justBen = await record([ben.id], '2026-11-02T11:00:00+08:00');
    await record([], '2026-11-02T12:00:00+08:00'); // names nobody: on no page
    const exportsOf = async (e: EntityView) =>
      (await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`))).left_system.exports.map(
        (x) => x.id,
      );
    expect(await exportsOf(anna)).toEqual([withBen, justAnna]);
    expect(await exportsOf(ben)).toEqual([justBen, withBen]);
  });
});
