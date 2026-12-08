// sqlite-only: raw SQLite handle (sqliteClient)
import {
  compareIds,
  type ReadingDetail,
  type ReadingSummary,
  type Revision,
  shortId,
} from '@seshatlas/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { sqliteClient } from '../db/sqlite.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const create = (overrides: Record<string, unknown> = {}) =>
  c.ok<ReadingDetail>(c.post('/api/readings', threeCard(overrides)), 201);

async function codes(res: Response, status: number): Promise<string[]> {
  const body = (await res.json()) as {
    code: string;
    errors?: { code: string; pointer?: string }[];
  };
  expect(res.status, JSON.stringify(body)).toBe(status);
  return [body.code, ...(body.errors ?? []).map((e) => `${e.code}@${e.pointer ?? ''}`)];
}

describe('create', () => {
  it('derives orientation, pins packs, writes revision 1 and normalises tags', async () => {
    const d = await create();
    expect(d.reading.revision).toBe(1);
    expect(d.reading.tags).toEqual(['work', 'lighthouse']);
    expect(d.placements.map((p) => [p.orientation_key, p.orientation_label])).toEqual([
      ['upright', 'Upright'],
      ['reversed', 'Reversed'],
      ['upright', 'Upright'],
    ]);
    // The interface is English, so names follow it (ADR-0020); the Chinese name stays in name_i18n.
    expect(d.placements[0]?.card?.name).toBe('Eight of Pentacles');
    expect(d.placements[0]?.card?.name_i18n['zh-CN']).toBe('星币八');
    expect(d.placements[0]?.position?.label).toBe('Past');
    expect(d.spread?.positions).toHaveLength(3);
    expect(d.deck).toEqual({
      ref: 'rws-1909@1.0.0',
      name: 'Rider–Waite–Smith (1909)',
      installed: true,
    });
    const revs = await c.ok<Revision[]>(c.get(`/api/readings/${d.reading.id}/revisions`));
    expect(revs.map((r) => r.revision)).toEqual([1]);
    expect(revs[0]?.snapshot.placements).toHaveLength(3);
  });

  it('gives each new reading a UUIDv7 id, so later readings sort after earlier ones', async () => {
    const first = await create();
    const second = await create();
    const v7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(first.reading.id).toMatch(v7);
    expect(second.reading.id).toMatch(v7);
    expect(compareIds(first.reading.id, second.reading.id)).toBeLessThan(0);
  });

  it('never accepts orientation_key from the client', async () => {
    const body = threeCard();
    (body.placements[0] as Record<string, unknown>).orientation_key = 'reversed';
    expect(await codes(await c.post('/api/readings', body), 422)).toContain('VALIDATION_FAILED');
  });

  it('checks cards, positions, stacking and rotation against the pinned packs', async () => {
    const bad = threeCard({
      placements: [
        { role: 'position', position_key: 'p1', card_ref: 'rws-1909/major-99', sequence: 1 },
        { role: 'position', position_key: 'nowhere', card_ref: 'rws-1909/major-01', sequence: 2 },
        {
          role: 'position',
          position_key: 'p3',
          card_ref: 'rws-1909/major-02',
          rotation_deg: 90,
          sequence: 3,
        },
        { role: 'position', position_key: 'p3', card_ref: 'rws-1909/major-03', sequence: 4 },
      ],
    });
    const got = await codes(await c.post('/api/readings', bad), 422);
    expect(got[0]).toBe('READING_INVALID');
    expect(got).toEqual(
      expect.arrayContaining([
        'CARD_UNKNOWN@/body/placements/0/card_ref',
        'POSITION_UNKNOWN@/body/placements/1/position_key',
        'ROTATION_INVALID@/body/placements/2/rotation_deg',
        'POSITION_TAKEN@/body/placements/3/position_key',
      ]),
    );
    expect(
      await codes(
        await c.post('/api/readings', threeCard({ deck_ref: 'rws-1909@9.9.9', placements: [] })),
        422,
      ),
    ).toContain('DECK_NOT_INSTALLED@/body/deck_ref');
    expect(
      await codes(
        await c.post(
          '/api/readings',
          threeCard({ placements: [{ role: 'extra', card_ref: 'other/major-01', sequence: 1 }] }),
        ),
        422,
      ),
    ).toContain('CARD_NOT_IN_DECK@/body/placements/0/card_ref');
    expect(
      await codes(
        await c.post('/api/readings', threeCard({ occurred_at: '2026-10-31T17:48:00+02:00' })),
        422,
      ),
    ).toContain('OFFSET_TZ_MISMATCH@/body/occurred_at');
    expect(
      await codes(
        await c.post(
          '/api/readings',
          threeCard({ mentions: ['0192f3a0-aaaa-7bbb-8ccc-ddddeeeeffff'] }),
        ),
        422,
      ),
    ).toContain('REFERENCE_INVALID');
  });

  it('records jumpers and clarifiers (by position and by placement id)', async () => {
    const id = '0192f3b2-0001-7000-8000-000000000001';
    const d = await create({
      placements: [
        { id, role: 'position', position_key: 'p1', card_ref: 'rws-1909/cups-03', sequence: 1 },
        { role: 'jumper', card_ref: 'rws-1909/major-17', sequence: 2 },
        { role: 'clarifier', clarifies: id, card_ref: 'rws-1909/wands-05', sequence: 3 },
        { role: 'clarifier', clarifies: 'p1', card_ref: 'rws-1909/wands-06', sequence: 4 },
      ],
    });
    expect(d.reading.placements[0]?.id).toBe(id);
    expect(d.placements.map((p) => p.role)).toEqual([
      'position',
      'jumper',
      'clarifier',
      'clarifier',
    ]);
    // The same client-chosen id cannot be reused by another reading.
    expect(
      await codes(
        await c.post(
          '/api/readings',
          threeCard({
            placements: [{ id, role: 'extra', card_ref: 'rws-1909/cups-01', sequence: 1 }],
          }),
        ),
        422,
      ),
    ).toContain('REFERENCE_INVALID');
  });

  it('allows a daily draw without a question', async () => {
    const d = await create({
      kind: 'daily_draw',
      question: '',
      spread_ref: 'single-card@1.0.0',
      placements: [
        { role: 'position', position_key: 'card', card_ref: 'rws-1909/major-00', sequence: 1 },
      ],
    });
    expect(d.reading.kind).toBe('daily_draw');
  });
});

describe('edit', () => {
  it('updates non-core fields in place and versions core fields', async () => {
    const d = await create();
    const id = d.reading.id;
    const tagged = await c.ok<ReadingDetail>(
      c.patch(`/api/readings/${id}`, { expected_revision: 1, tags: ['later'] }),
    );
    expect(tagged.reading.revision).toBe(1);
    const placements = d.reading.placements.map(({ orientation_key: _o, ...p }) => p);
    placements[0] = { ...(placements[0] as (typeof placements)[number]), rotation_deg: 180 };
    const moved = await c.ok<ReadingDetail>(
      c.patch(`/api/readings/${id}`, {
        expected_revision: 1,
        placements,
        reason: 'card was reversed',
      }),
    );
    expect(moved.reading.revision).toBe(2);
    expect(moved.reading.placements[0]?.orientation_key).toBe('reversed');
    expect(moved.reading.placements.map((p) => p.id)).toEqual(
      d.reading.placements.map((p) => p.id),
    );
    const revs = await c.ok<Revision[]>(c.get(`/api/readings/${id}/revisions`));
    expect(revs.map((r) => [r.revision, r.reason])).toEqual([
      [1, null],
      [2, 'card was reversed'],
    ]);
    expect(revs[0]?.snapshot.placements[0]?.orientation_key).toBe('upright');
    // Stale write.
    expect(
      await codes(
        await c.patch(`/api/readings/${id}`, { expected_revision: 1, question: 'x?' }),
        409,
      ),
    ).toContain('REVISION_CONFLICT');
    // A placement id from elsewhere.
    expect(
      await codes(
        await c.patch(`/api/readings/${id}`, {
          expected_revision: 2,
          placements: [
            {
              id: '0192f3b2-0001-7000-8000-00000000ffff',
              role: 'extra',
              card_ref: 'rws-1909/cups-01',
              sequence: 1,
            },
          ],
        }),
        422,
      ),
    ).toContain('REFERENCE_INVALID');
    // Re-sending the same placements in another order is not a change.
    const same = await c.ok<ReadingDetail>(
      c.patch(`/api/readings/${id}`, {
        expected_revision: 2,
        placements: [...moved.reading.placements]
          .reverse()
          .map(({ orientation_key: _o, ...p }) => p),
      }),
    );
    expect(same.reading.revision).toBe(2);
  });
});

describe('list, trash and purge', () => {
  beforeEach(() => s.advance(1000));

  it('filters, paginates with opaque cursors and hides the trash', async () => {
    const a = await create({ tags: ['alpha'], occurred_at: '2026-01-02T09:00:00+08:00' });
    const b = await create({ tags: ['alpha', 'beta'], occurred_at: '2026-01-03T09:00:00+08:00' });
    await create({ tags: ['gamma'], occurred_at: '2026-01-04T09:00:00+08:00' });
    const ids = async (q: string) =>
      (await c.ok<{ items: ReadingSummary[] }>(c.get(`/api/readings?${q}`))).items.map((r) => r.id);
    expect(await ids('tags=alpha')).toEqual([b.reading.id, a.reading.id]);
    expect(await ids('tags=alpha&tags=beta')).toEqual([b.reading.id]);
    expect(await ids('tags=alpha&sort=occurred_asc')).toEqual([a.reading.id, b.reading.id]);
    expect(await ids('tags=alpha&from=2026-01-03T00:00:00%2B08:00')).toEqual([b.reading.id]);
    expect(
      await ids('tags=alpha&card_ref=rws-1909/swords-02&orientation_key=reversed'),
    ).toHaveLength(2);
    expect(await ids('tags=alpha&canonical=tarot:major:18')).toHaveLength(2);
    expect(
      await ids('tags=alpha&has_followup=false&has_photo=false&deck_id=rws-1909'),
    ).toHaveLength(2);

    const first = await c.ok<{ items: ReadingSummary[]; next_cursor: string }>(
      c.get('/api/readings?limit=2'),
    );
    expect(first.items).toHaveLength(2);
    const second = await c.ok<{ items: ReadingSummary[] }>(
      c.get(`/api/readings?limit=2&cursor=${first.next_cursor}`),
    );
    expect(second.items.map((r) => r.id)).not.toContain(first.items[0]?.id);
    expect(
      await codes(await c.get(`/api/readings?limit=2&tags=alpha&cursor=${first.next_cursor}`), 400),
    ).toContain('BAD_REQUEST');
    expect(await codes(await c.get('/api/readings?cursor=garbage'), 400)).toContain('BAD_REQUEST');

    const del = await c.ok<{ deleted_at: string }>(c.delete(`/api/readings/${a.reading.id}`));
    expect(del.deleted_at).toBeTruthy();
    expect(await ids('tags=alpha')).toEqual([b.reading.id]);
    expect(await ids('deleted=only')).toContain(a.reading.id);
    // Trashed readings still open by id, but cannot be edited.
    expect(
      (await c.ok<ReadingDetail>(c.get(`/api/readings/${a.reading.id}`))).reading.deleted_at,
    ).toBeTruthy();
    expect(
      await codes(
        await c.patch(`/api/readings/${a.reading.id}`, { expected_revision: 1, tags: [] }),
        404,
      ),
    ).toContain('NOT_FOUND');
    await c.ok(c.post(`/api/readings/${a.reading.id}/restore`));
    expect(await ids('tags=alpha')).toHaveLength(2);
  });

  it('purges only trashed readings with the typed short id, leaving a tombstone', async () => {
    const d = await create({ tags: ['purge-me'] });
    const id = d.reading.id;
    expect(
      await codes(await c.post(`/api/readings/${id}/purge`, { confirm: shortId(id) }), 409),
    ).toContain('READING_NOT_DELETED');
    await c.ok(c.delete(`/api/readings/${id}`));
    expect(
      await codes(await c.post(`/api/readings/${id}/purge`, { confirm: 'nope' }), 422),
    ).toContain('PURGE_CONFIRMATION_MISMATCH');
    const out = await c.ok<{ purged: { revisions: number } }>(
      c.post(`/api/readings/${id}/purge`, { confirm: shortId(id) }),
    );
    expect(out.purged.revisions).toBe(1);
    expect(await codes(await c.get(`/api/readings/${id}`), 404)).toContain('NOT_FOUND');
    const db = sqliteClient(s.ctx.db);
    expect(db.prepare('SELECT record_id FROM tombstones WHERE record_id = ?').get(id)).toBeTruthy();
    expect(
      db
        .prepare("SELECT action FROM audit_events WHERE target_id = ? AND action = 'reading.purge'")
        .get(id),
    ).toBeTruthy();
    expect(db.prepare('SELECT count(*) AS n FROM placements WHERE reading_id = ?').get(id)).toEqual(
      { n: 0 },
    );
    expect(
      db.prepare("SELECT count(*) AS n FROM readings_fts WHERE tags LIKE '%purge-me%'").get(),
    ).toEqual({ n: 0 });
  });

  it('serves the calendar per local day', async () => {
    await create({ occurred_at: '2026-03-01T23:30:00+08:00', tags: ['cal'] });
    const days = await c.ok<{ days: { date: string; count: number }[] }>(
      c.get('/api/calendar?from=2026-03-01&to=2026-03-02'),
    );
    expect(days.days).toEqual([{ date: '2026-03-01', count: 1 }]);
  });
});
