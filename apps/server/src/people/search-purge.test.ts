// An account purge and the search index, on the backend of the project (M11.2; P7; ADR-0140, ADR-0150): `server` runs it on FTS5,
// `server-pg` on readings_search and entities_search. The index rows hold no user id, so what a purge leaves is checked in the
// tables themselves: every row of the removed account's readings and people (trashed ones too) is gone, none of the other
// account's is, and no row holds a word of the removed account. The rows are read straight from the tables (test/search-tables.ts).
import type { EntityView, ReadingDetail } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { entities, readings } from '../db/schema.js';
import { seedAccount } from '../mirror/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { ownerSeqs, type SearchKind, searchRows, searchSeqs } from '../test/search-tables.js';
import { purgeAccount } from './purge.js';

let s: TestServer;
let ada: TestClient;
let bea: TestClient & { readonly userId: string };
beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  ada = s.client;
  await ada.setup('Ada');
  bea = await s.addUser({ name: 'Bea' });
}, 60_000);
afterAll(() => s.close());

const db = () => s.ctx.db;
/** The `seq` of every reading or person of one account, trashed ones included. */
const seqsOf = async (kind: SearchKind, userId: string): Promise<number[]> =>
  (kind === 'readings'
    ? await db().rows(
        db().select({ seq: readings.seq }).from(readings).where(eq(readings.user_id, userId)),
      )
    : await db().rows(
        db().select({ seq: entities.seq }).from(entities).where(eq(entities.user_id, userId)),
      )
  )
    .map((r) => Number(r.seq))
    .sort((x, y) => x - y);
const text = async () =>
  JSON.stringify([
    ...(await searchRows(db(), 'readings')),
    ...(await searchRows(db(), 'entities')),
  ]).toLowerCase();

describe('an account purge', () => {
  it('drops every search row of the account, trashed readings and people included, and leaves the other account whole', async () => {
    // both accounts hold a person of the same name; their summaries and questions carry a marker of their own
    await seedAccount(ada, 'A', 5);
    await seedAccount(bea, 'B', 6);
    // what only the removed account has besides: a story, an accepted interpretation, a trashed person, a trashed reading
    const person = await bea.ok<EntityView>(
      bea.post('/api/entities', { type: 'person', name: 'Beaonly Strand', aliases: ['Strandy'] }),
      201,
    );
    await bea.ok(
      bea.post(`/api/entities/${person.id}/stories`, {
        date: '2026-05-06',
        text: 'beastory marker',
      }),
      201,
    );
    const reading = (
      await bea.ok<ReadingDetail>(
        bea.post(
          '/api/readings',
          threeCard({ question: 'Beaonly question?', mentions: [person.id] }),
        ),
        201,
      )
    ).reading.id;
    await bea.ok(
      bea.post(`/api/readings/${reading}/interpretations`, {
        channel: 'manual',
        body_markdown: 'beainterpretation marker',
      }),
      201,
    );
    const trashedPerson = await bea.ok<EntityView>(
      bea.post('/api/entities', { type: 'person', name: 'Beatrashed Ivy' }),
      201,
    );
    await bea.ok(bea.delete(`/api/entities/${trashedPerson.id}`));
    const trashedReading = (
      await bea.ok<ReadingDetail>(
        bea.post('/api/readings', threeCard({ question: 'Beatrashed question?', tags: [] })),
        201,
      )
    ).reading.id;
    await bea.ok(bea.delete(`/api/readings/${trashedReading}`));

    const mine = {
      readings: await seqsOf('readings', bea.userId),
      entities: await seqsOf('entities', bea.userId),
    };
    expect(mine.readings).toHaveLength(3);
    expect(mine.entities).toHaveLength(3);
    // before: the index holds every row of both accounts
    for (const kind of ['readings', 'entities'] as const)
      expect(await searchSeqs(db(), kind), kind).toEqual(await ownerSeqs(db(), kind));
    expect(await text()).toContain('canary_summary_b');
    expect(await text()).toContain('beainterpretation');

    const done = await purgeAccount(s.ctx, bea.userId);
    expect(done).toMatchObject({ readings: 3, entities: 3 });

    // after: not one row of the removed account, and the index holds exactly the rows of what is left
    for (const kind of ['readings', 'entities'] as const) {
      const left = await searchSeqs(db(), kind);
      for (const seq of mine[kind]) expect(left, `${kind} ${seq}`).not.toContain(seq);
      expect(left, kind).toEqual(await ownerSeqs(db(), kind));
    }
    const after = await text();
    for (const word of [
      'beaonly',
      'beatrashed',
      'beastory',
      'beainterpretation',
      'canary_summary_b',
      'canary_question_b',
    ])
      expect(after, word).not.toContain(word);
    // the other account is whole: its rows, and what its search finds
    expect(after).toContain('canary_summary_a');
    const mineLeft = (
      await ada.ok<{ items: { id: string }[] }>(ada.get('/api/entities?q=CANARY_summary_A'))
    ).items;
    expect(mineLeft).toHaveLength(1);
    const found = await ada.ok<{ items: { id: string }[] }>(
      ada.get('/api/readings?q=CANARY_question_A'),
    );
    expect(found.items).toHaveLength(1);
  });
});
