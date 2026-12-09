// M11.0 check-then-write races in llm/routes.ts (c3 H-H4b-04 to H-H4b-09, review C-4 and C-9). Before M11 every handler here ran its
// reads and its writes in one synchronous stretch. Now each statement is an await, so a request can run between a read and the
// write that depends on it. These tests start the competing requests in one tick (`Promise.all`), or break the second step of a
// pair on purpose (fault injection) to see whether the first step was committed alone, and assert the state, not only the statuses.
import type { FollowUpResult, Prediction, ReadingDetail } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { followups, predictions } from '../db/schema.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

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
