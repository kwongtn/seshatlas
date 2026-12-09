// M11.0 check-then-write races in llm/routes.ts (c3 H-H4b-04 to H-H4b-09, review C-4 and C-9). Before M11 every handler here ran its
// reads and its writes in one synchronous stretch. Now each statement is an await, so a request can run between a read and the
// write that depends on it. These tests start the competing requests in one tick (`Promise.all`), or break the second step of a
// pair on purpose (fault injection) to see whether the first step was committed alone, and assert the state, not only the statuses.
import {
  type FollowUpResult,
  type Prediction,
  type ReadingDetail,
  type SearchResult,
  shortId,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { followups, interpretations, predictions } from '../db/schema.js';
import * as store from '../readings/store.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import * as records from './records.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup('Ada');
}, 60_000);
afterAll(() => s.close());
afterEach(() => vi.restoreAllMocks());

const db = () => s.ctx.db;
const predictionRow = async (id: string) =>
  await db().row(db().select().from(predictions).where(eq(predictions.id, id)));
const followupRow = async (id: string) =>
  await db().row(db().select().from(followups).where(eq(followups.id, id)));
const interpretationRow = async (id: string) =>
  await db().row(db().select().from(interpretations).where(eq(interpretations.id, id)));
/** Ids of the readings the search finds for a word. */
const hits = async (q: string) =>
  (await c.ok<SearchResult>(c.get(`/api/search?q=${encodeURIComponent(q)}`))).readings.items.map(
    (r) => r.id,
  );

/** Status and problem code of an answer: `200`, `404 NOT_FOUND`. */
async function answer(res: Response): Promise<string> {
  if (res.ok) return String(res.status);
  return `${res.status} ${((await res.json()) as { code: string }).code}`;
}

/** A reading with one accepted interpretation and one open prediction. */
async function fixture(label: string) {
  const made = await c.ok<ReadingDetail>(
    c.post('/api/readings', threeCard({ question: `claims ${label}` })),
    201,
  );
  const reading = made.reading.id;
  const interp = await c.ok<{ interpretation: { id: string } }>(
    c.post(`/api/readings/${reading}/interpretations`, {
      channel: 'manual',
      body_markdown: `${label} body`,
    }),
    201,
  );
  const prediction = await c.ok<Prediction>(
    c.post(`/api/interpretations/${interp.interpretation.id}/predictions`, {
      text: 'original',
      horizon: { kind: 'relative', relative: '4-6 weeks' },
    }),
    201,
  );
  return { reading, interpretation: interp.interpretation.id, prediction: prediction.id };
}

const followUp = async (reading: string, prediction: string | null, body: object = {}) =>
  await c.ok<FollowUpResult>(
    c.post(`/api/readings/${reading}/followups`, {
      prediction_id: prediction,
      outcome: 'partly',
      text: 'original note',
      rating: 3,
      ...body,
    }),
    201,
  );

describe('PATCH /api/predictions/:id (H-H4b-09, C-4)', () => {
  it('four patches of four different fields, started together, all land', async () => {
    const f = await fixture('predict four');
    const patch = (body: object) => c.patch(`/api/predictions/${f.prediction}`, body);
    const answers = await Promise.all([
      patch({ text: 'changed text' }),
      patch({ status: 'withdrawn' }),
      patch({ confidence: 0.25 }),
      patch({ check_in_at: '2026-11-02T09:00:00+08:00' }),
    ]);
    expect(await Promise.all(answers.map(answer))).toEqual(['200', '200', '200', '200']);
    const stored = await predictionRow(f.prediction);
    expect(stored).toMatchObject({
      text: 'changed text',
      status: 'withdrawn',
      confidence: 0.25,
      check_in_at: '2026-11-02T09:00:00+08:00',
    });
    expect(stored?.check_in_ms).toBe(Date.parse('2026-11-02T09:00:00+08:00'));
  });

  it('a patch started with a follow-up on the prediction does not undo the status the follow-up set', async () => {
    const f = await fixture('predict follow');
    const [patched, created] = await Promise.all([
      c.patch(`/api/predictions/${f.prediction}`, { text: 'edited while the outcome came in' }),
      c.post(`/api/readings/${f.reading}/followups`, {
        prediction_id: f.prediction,
        outcome: 'did_not',
        text: 'it did not',
      }),
    ]);
    expect([patched.status, created.status]).toEqual([200, 201]);
    // Serial order, either way: the text is the edit and the status is the one the outcome set.
    expect(await predictionRow(f.prediction)).toMatchObject({
      text: 'edited while the outcome came in',
      status: 'missed',
    });
  });

  it('a horizon patch writes the horizon and its default check-in, and the answer is the stored row', async () => {
    const f = await fixture('predict horizon');
    const body = await c.ok<Prediction>(
      c.patch(`/api/predictions/${f.prediction}`, {
        horizon: { kind: 'relative', relative: '2 weeks' },
      }),
    );
    const stored = await predictionRow(f.prediction);
    expect(body).toMatchObject({
      id: f.prediction,
      text: 'original',
      status: 'open',
      horizon: { kind: 'relative', relative: '2 weeks' },
      check_in_at: stored?.check_in_at,
      updated_at: stored?.updated_at,
    });
    expect(stored?.horizon).toMatchObject({ relative: '2 weeks' });
    expect(stored?.check_in_ms).toBe(Date.parse(stored?.check_in_at ?? ''));
  });
});

describe('PATCH /api/followups/:id (H-H4b-08, C-4)', () => {
  it('three patches of three different fields, started together, all land and the prediction follows the outcome', async () => {
    const f = await fixture('followup three');
    const made = await followUp(f.reading, f.prediction);
    const id = made.followup.id;
    const patch = (body: object) => c.patch(`/api/followups/${id}`, body);
    const answers = await Promise.all([
      patch({ text: 'changed note' }),
      patch({ rating: 5 }),
      patch({ outcome: 'did_not' }),
    ]);
    expect(await Promise.all(answers.map(answer))).toEqual(['200', '200', '200']);
    expect(await followupRow(id)).toMatchObject({
      text: 'changed note',
      rating: 5,
      outcome: 'did_not',
      deleted_at: null,
    });
    expect((await predictionRow(f.prediction))?.status).toBe('missed');
  });

  it('a patch and a delete started together end as one serial order (a trashed follow-up stays trashed)', async () => {
    const f = await fixture('followup trash');
    const made = await followUp(f.reading, f.prediction);
    const id = made.followup.id;
    const [patched, deleted] = await Promise.all([
      c.patch(`/api/followups/${id}`, { text: 'patched while trashed' }),
      c.delete(`/api/followups/${id}`),
    ]);
    const stored = await followupRow(id);
    // Delete first: the patch finds it trashed (404) and the text is unchanged. Patch first: both answer 200 and the text is the patch.
    expect(deleted.status).toBe(200);
    expect(stored?.deleted_at).not.toBeNull();
    if (patched.status === 200) expect(stored?.text).toBe('patched while trashed');
    else {
      expect(await answer(patched)).toBe('404 NOT_FOUND');
      expect(stored?.text).toBe('original note');
    }
    // Either way the prediction has no live follow-up left.
    expect((await predictionRow(f.prediction))?.status).toBe('open');
  });
});

describe('trash and restore of a follow-up (H-H4b-06, H-H4b-07, C-9)', () => {
  it('two deletes started together answer 200 then 404, two restores the same', async () => {
    const f = await fixture('followup twice');
    const { followup } = await followUp(f.reading, f.prediction);
    const sorted = async (rs: Response[]) => (await Promise.all(rs.map(answer))).sort();
    expect(
      await sorted(
        await Promise.all([
          c.delete(`/api/followups/${followup.id}`),
          c.delete(`/api/followups/${followup.id}`),
        ]),
      ),
    ).toEqual(['200', '404 NOT_FOUND']);
    expect((await followupRow(followup.id))?.deleted_at).not.toBeNull();
    expect((await predictionRow(f.prediction))?.status).toBe('open');
    expect(
      await sorted(
        await Promise.all([
          c.post(`/api/followups/${followup.id}/restore`),
          c.post(`/api/followups/${followup.id}/restore`),
        ]),
      ),
    ).toEqual(['200', '404 NOT_FOUND']);
    expect((await followupRow(followup.id))?.deleted_at).toBeNull();
    expect((await predictionRow(f.prediction))?.status).toBe('partly');
  });

  it('overlapping deletes and a withdrawal leave the status the serial order gives', async () => {
    const f = await fixture('followup status');
    const older = await followUp(f.reading, f.prediction, {
      recorded_at: '2026-10-31T10:00:00+08:00',
      outcome: 'happened',
    });
    const newer = await followUp(f.reading, f.prediction, {
      recorded_at: '2026-10-31T11:00:00+08:00',
      outcome: 'did_not',
    });
    expect((await predictionRow(f.prediction))?.status).toBe('missed');
    const [a, b] = await Promise.all([
      c.delete(`/api/followups/${newer.followup.id}`),
      c.delete(`/api/followups/${older.followup.id}`),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect((await predictionRow(f.prediction))?.status).toBe('open'); // no live follow-up left
    const [r, w] = await Promise.all([
      c.post(`/api/followups/${older.followup.id}/restore`),
      c.patch(`/api/predictions/${f.prediction}`, { status: 'withdrawn' }),
    ]);
    expect([r.status, w.status]).toEqual([200, 200]);
    expect((await predictionRow(f.prediction))?.status).toBe('withdrawn'); // the person's choice wins in both orders
  });

  it('a failed status sync leaves the follow-up as it was: the trash and the sync are one transaction', async () => {
    const f = await fixture('followup fault');
    const { followup } = await followUp(f.reading, f.prediction);
    const fail = () =>
      vi.spyOn(records, 'syncPredictionStatus').mockRejectedValueOnce(new Error('injected'));
    let spy = fail();
    const trashed = await c.delete(`/api/followups/${followup.id}`);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(trashed.status).toBe(500);
    expect((await followupRow(followup.id))?.deleted_at).toBeNull();
    expect((await predictionRow(f.prediction))?.status).toBe('partly');
    spy.mockRestore();
    await c.ok(c.delete(`/api/followups/${followup.id}`));
    spy = fail();
    const restored = await c.post(`/api/followups/${followup.id}/restore`);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(restored.status).toBe(500);
    expect((await followupRow(followup.id))?.deleted_at).not.toBeNull();
    expect((await predictionRow(f.prediction))?.status).toBe('open');
  });
});

describe('trash and restore of an interpretation (H-H4b-04, H-H4b-05)', () => {
  const manual = async (reading: string, word: string) =>
    (
      await c.ok<{ interpretation: { id: string } }>(
        c.post(`/api/readings/${reading}/interpretations`, {
          channel: 'manual',
          body_markdown: `${word} is in this body`,
        }),
        201,
      )
    ).interpretation.id;

  it('two deletes started together answer 200 then 404, two restores the same, and the search row follows', async () => {
    const f = await fixture('interp twice');
    const id = await manual(f.reading, 'zibbleflox');
    expect(await hits('zibbleflox')).toEqual([f.reading]);
    const sorted = async (rs: Response[]) => (await Promise.all(rs.map(answer))).sort();
    expect(
      await sorted(
        await Promise.all([
          c.delete(`/api/interpretations/${id}`),
          c.delete(`/api/interpretations/${id}`),
        ]),
      ),
    ).toEqual(['200', '404 NOT_FOUND']);
    expect(await hits('zibbleflox')).toEqual([]);
    expect(
      await sorted(
        await Promise.all([
          c.post(`/api/interpretations/${id}/restore`),
          c.post(`/api/interpretations/${id}/restore`),
        ]),
      ),
    ).toEqual(['200', '404 NOT_FOUND']);
    expect(await hits('zibbleflox')).toEqual([f.reading]);
  });

  it('a failed reindex leaves the interpretation as it was: the trash and the search row are one transaction', async () => {
    const f = await fixture('interp fault');
    const id = await manual(f.reading, 'quibblemoss');
    const fail = () =>
      vi.spyOn(store, 'reindexReading').mockRejectedValueOnce(new Error('injected'));
    let spy = fail();
    const trashed = await c.delete(`/api/interpretations/${id}`);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(trashed.status).toBe(500);
    expect((await interpretationRow(id))?.deleted_at).toBeNull();
    expect(await hits('quibblemoss')).toEqual([f.reading]); // still live, so still indexed
    spy.mockRestore();
    await c.ok(c.delete(`/api/interpretations/${id}`));
    expect(await hits('quibblemoss')).toEqual([]);
    spy = fail();
    const restored = await c.post(`/api/interpretations/${id}/restore`);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(restored.status).toBe(500);
    expect((await interpretationRow(id))?.deleted_at).not.toBeNull();
    expect(await hits('quibblemoss')).toEqual([]); // still trashed, so still not indexed
  });
});

// The follow-up POST read the reading and the prediction (`liveReading`, `assertPredictionOfReading`) and, some statements later,
// inserted the row in a transaction. A reading trashed and purged in that gap made the INSERT fail on its foreign key: a 500 where
// either serial order gives an answer (404 if the purge came first). The two checks are now the first statements of the transaction.
// The window needs a real await, so the competing requests run just before the first transaction (`before`), which asserts that it fired.
describe('POST /api/readings/:id/followups (the checks run inside the transaction)', () => {
  async function before<T>(during: () => Promise<unknown>, go: () => Promise<T>): Promise<T> {
    const original = db().tx.bind(db());
    let fired = false;
    const holder = db() as unknown as { tx: unknown };
    holder.tx = async (fn: never, opts?: never) => {
      holder.tx = original;
      fired = true;
      await during();
      return await original(fn, opts);
    };
    try {
      const out = await go();
      expect(fired).toBe(true);
      return out;
    } finally {
      holder.tx = original;
    }
  }

  const purged = async (reading: string) => {
    await c.ok(c.delete(`/api/readings/${reading}`));
    await c.ok(c.post(`/api/readings/${reading}/purge`, { confirm: shortId(reading) }));
  };

  for (const withPrediction of [false, true])
    it(`a reading trashed and purged after the checks answers the 404 serial order gives, not a foreign key 500 (${withPrediction ? 'with' : 'without'} a prediction)`, async () => {
      const f = await fixture(`followup purge ${withPrediction}`);
      const res = await before(
        () => purged(f.reading),
        () =>
          c.post(`/api/readings/${f.reading}/followups`, {
            prediction_id: withPrediction ? f.prediction : null,
            outcome: 'partly',
            text: 'too late',
          }),
      );
      expect(await answer(res)).toBe('404 NOT_FOUND');
      expect(
        await db().rows(db().select().from(followups).where(eq(followups.reading_id, f.reading))),
      ).toEqual([]);
    });

  it('a follow-up of a live reading and of its own prediction is recorded as before', async () => {
    const f = await fixture('followup plain');
    const made = await followUp(f.reading, f.prediction, { outcome: 'happened', text: 'it did' });
    expect(made.followup).toMatchObject({ reading_id: f.reading, prediction_id: f.prediction });
    expect(made.prediction).toMatchObject({ id: f.prediction, status: 'confirmed' });
    expect(await followupRow(made.followup.id)).toMatchObject({
      outcome: 'happened',
      text: 'it did',
    });
  });

  it('a prediction of another reading is the same 422 as before', async () => {
    const f = await fixture('followup mine');
    const other = await fixture('followup other');
    const res = await c.post(`/api/readings/${f.reading}/followups`, {
      prediction_id: other.prediction,
      outcome: 'happened',
      text: 'not mine',
    });
    expect(await answer(res)).toBe('422 REFERENCE_INVALID');
    expect(
      await db().rows(db().select().from(followups).where(eq(followups.reading_id, f.reading))),
    ).toEqual([]);
  });
});
