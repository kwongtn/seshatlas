// sqlite-only: raw SQLite handle (sqliteClient)
// `GET /api/stats` (SPEC §5.14): live readings only, accepted interpretations only (P10), follow-ups only
// when live and visible, the reading's own wall clock, and the filter applied as core defines it.
import { newId, type ReadingDetail, type StatsResult } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let alexId: string;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const stats = (q = '') => c.ok<StatsResult>(c.get(`/api/stats${q}`));
const create = async (o: Record<string, unknown>) =>
  (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard(o)), 201)).reading.id;

function interpretation(
  readingId: string,
  status: string,
  deleted = false,
  rating: number | null = 4,
) {
  const id = newId();
  sqliteClient(s.ctx.db)
    .prepare(
      `INSERT INTO interpretations (id, reading_id, reading_revision, author, author_type, provider, channel,
        status, body_markdown, language, rating, created_at, updated_at, deleted_at)
       VALUES (?, ?, 1, ?, 'llm', 'anthropic', 'mcp', ?, 'x', 'en', ?, ?, ?, ?)`,
    )
    .run(
      id,
      readingId,
      JSON.stringify({
        type: 'llm',
        name: 'm',
        provider: 'anthropic',
        model: 'm1',
        client_id: null,
      }),
      status,
      rating,
      '2026-10-31T18:00:00+08:00',
      '2026-10-31T18:00:00+08:00',
      deleted ? '2026-10-31T19:00:00+08:00' : null,
    );
  return id;
}

describe('stats', () => {
  it('counts live records, accepted interpretations and visible follow-ups only', async () => {
    const alex = await c.ok<{ id: string }>(
      c.post('/api/entities', { type: 'person', name: 'Alex' }),
      201,
    );
    alexId = alex.id;
    // Local March in Kuala Lumpur (still February in UTC).
    const kl = await create({
      occurred_at: '2026-03-01T00:30:00+08:00',
      querent: { type: 'entity', id: alex.id },
    });
    // Sunday evening in New York (already Monday in UTC).
    await create({ occurred_at: '2026-03-01T23:30:00-05:00', tz: 'America/New_York' });
    const trashed = await create({ occurred_at: '2026-04-01T10:00:00+08:00' });
    await c.ok(c.delete(`/api/readings/${trashed}`));

    const human = await c.ok<{ interpretation: { id: string } }>(
      c.post(`/api/readings/${kl}/interpretations`, { channel: 'manual', body_markdown: 'mine' }),
      201,
    );
    await c.ok(c.patch(`/api/interpretations/${human.interpretation.id}`, { rating: 5 }));
    interpretation(kl, 'pending');
    interpretation(kl, 'rejected');
    interpretation(kl, 'accepted', true);
    await c.ok(c.post(`/api/readings/${kl}/followups`, { outcome: 'happened', text: 'yes' }), 201);
    const gone = await c.ok<{ followup: { id: string } }>(
      c.post(`/api/readings/${kl}/followups`, { outcome: 'did_not', text: 'no' }),
      201,
    );
    await c.ok(c.delete(`/api/followups/${gone.followup.id}`));

    const all = await stats();
    expect(all.readings).toBe(2);
    expect(all.placements).toBe(6);
    expect(all.time_series.month).toEqual([{ key: '2026-03', count: 2 }]);
    expect(all.time_series.weekday.find((w) => w.weekday === 'sun')?.count).toBe(2);
    expect(all.interpretation_quality.accepted).toBe(1);
    expect(all.interpretation_quality.by_author).toEqual([
      expect.objectContaining({
        key: 'human',
        interpretations: 1,
        rated: 1,
        // Whole-reading follow-ups count for the reading's interpretations; the trashed one does not.
        followups: 1,
        outcomes: [
          { outcome: 'happened', count: 1 },
          { outcome: 'partly', count: 0 },
          { outcome: 'did_not', count: 0 },
          { outcome: 'unclear', count: 0 },
        ],
      }),
    ]);
    expect(all.card_frequency).toMatchObject({
      heuristic: true,
      rule: { min_count: 2, alpha: 0.05 },
    });
    expect(all.card_frequency.groups[0]).toMatchObject({ n: 6, deck_size: 78 });
    expect(all.card_frequency.groups[0]?.caveats).toEqual(['multiple_comparisons', 'small_sample']);
    expect(all.filter).toEqual({ include_roles: ['position'] });
  });

  it('filters by querent, date range, role and granularity, and validates the range', async () => {
    const mine = await stats(`?querent=${alexId}`);
    expect(mine.readings).toBe(1);
    expect(mine.filter).toMatchObject({ querent: alexId });
    const ranged = await stats(
      `?from=${encodeURIComponent('2026-03-01T12:00:00+08:00')}&to=${encodeURIComponent('2026-04-01T00:00:00+08:00')}`,
    );
    expect(ranged.readings).toBe(1);
    expect(ranged.filter.date_range).toEqual({
      from: '2026-03-01T12:00:00+08:00',
      to: '2026-04-01T00:00:00+08:00',
    });
    const weeks = await stats('?granularity=iso_week');
    expect(weeks.categories.granularity).toBe('iso_week');
    const none = await stats('?include_roles=jumper');
    expect(none.placements).toBe(0);
    const bad = await c.get(
      `/api/stats?from=${encodeURIComponent('2026-05-01T00:00:00Z')}&to=${encodeURIComponent('2026-04-01T00:00:00Z')}`,
    );
    expect(bad.status).toBe(422);
    expect((await c.get('/api/stats?deck=Bad Deck')).status).toBe(422);
  });
});
