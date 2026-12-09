// M11.0 check-then-write race on the search row of a reading (c3 H-H4b-03, H-H4b-04; review C-1). `reindexReading` deletes the
// reading's FTS5 row and, some reads later, inserts the new one. Before M11 that was one synchronous stretch. Now two reindexes
// of one reading that start together interleave (A.DELETE, B.DELETE, A.INSERT, B.INSERT) and FTS5 refuses the second row with
// the same rowid: the request answers 500. The fix is one transaction (a savepoint under a caller's) around the whole function.
//
// Reading purge (c3 H-H4b-01, review C-7): the route checked "trashed" and `purgeReading` read its plan before the transaction that
// deletes. A restore in that gap left a LIVE reading without its photos, search row and snapshots (and a tombstone and an audit
// row for it); a double click wrote two tombstones; a photo added in the gap lost its row but kept its file. The windows that
// need a real await run a request just before the first transaction (`before`), and assert that the hook fired.
import { access } from 'node:fs/promises';
import { type ReadingDetail, type SearchResult, shortId } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { attachmentPath } from '../attachments/files.js';
import { attachments, auditEvents, placements, readings, tombstones } from '../db/schema.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import * as time from '../time.js';
import { rederivePlacements } from './store.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup('Ada');
}, 60_000);
afterAll(() => s.close());
afterEach(() => vi.restoreAllMocks());

const WORD = 'wombatine';
const hits = async (q: string) =>
  (await s.client.ok<SearchResult>(s.client.get(`/api/search?q=${encodeURIComponent(q)}`))).readings
    .items;

it('H-H4b-03: interpretations of one reading deleted together all answer 200 and leave its search row current', async () => {
  const made = await c.ok<{ reading: { id: string } }>(
    c.post('/api/readings', threeCard({ question: 'fts claims' })),
    201,
  );
  const rid = made.reading.id;
  const ids: string[] = [];
  for (const n of [1, 2, 3, 4, 5, 6]) {
    const made = await c.ok<{ interpretation: { id: string } }>(
      c.post(`/api/readings/${rid}/interpretations`, {
        channel: 'manual',
        body_markdown: `${WORD} ${n}`,
      }),
      201,
    );
    ids.push(made.interpretation.id);
  }
  expect((await hits(WORD)).map((r) => r.id)).toEqual([rid]);
  const answers = await Promise.all(ids.map((id) => c.delete(`/api/interpretations/${id}`)));
  expect(answers.map((r) => r.status)).toEqual(ids.map(() => 200));
  // every body is gone from the index: the last reindex read the committed state
  expect(await hits(WORD)).toEqual([]);
  expect((await hits('claims')).map((r) => r.id)).toEqual([rid]);
});

const hitIds = async (q: string) => (await hits(q)).map((r) => r.id);
const db = () => s.ctx.db;
const purge = (id: string) => c.post(`/api/readings/${id}/purge`, { confirm: shortId(id) });
const restore = (id: string) => c.post(`/api/readings/${id}/restore`, {});
const trash = (id: string) => c.ok(c.delete(`/api/readings/${id}`));

/** Status and problem code of an answer: `200`, `404 NOT_FOUND`, `409 READING_NOT_DELETED`. */
async function answer(res: Response): Promise<string> {
  if (res.ok) return String(res.status);
  return `${res.status} ${((await res.json()) as { code: string }).code}`;
}

const count = async (rows: Promise<unknown[]>) => (await rows).length;
const readingOf = async (id: string) =>
  await db().row(
    db()
      .select({ id: readings.id, deleted_at: readings.deleted_at })
      .from(readings)
      .where(eq(readings.id, id)),
  );
const tombstonesOf = (id: string) =>
  count(
    db().rows(
      db()
        .select({ id: tombstones.id })
        .from(tombstones)
        .where(and(eq(tombstones.record_type, 'reading'), eq(tombstones.record_id, id))),
    ),
  );
const auditsOf = (id: string) =>
  count(
    db().rows(
      db()
        .select({ id: auditEvents.id })
        .from(auditEvents)
        .where(and(eq(auditEvents.action, 'reading.purge'), eq(auditEvents.target_id, id))),
    ),
  );
const photosOf = (id: string) =>
  db().rows(
    db()
      .select({ id: attachments.id, sha: attachments.sha256 })
      .from(attachments)
      .where(and(eq(attachments.owner_type, 'reading'), eq(attachments.owner_id, id))),
  );

/** A reading that has a searchable word, a photo and context snapshots, then trashed. */
async function trashed(word: string, color: string) {
  const made = await c.ok<ReadingDetail>(
    c.post('/api/readings', threeCard({ question: `purge claims ${word}` })),
    201,
  );
  const id = made.reading.id;
  expect(made.reading.context_snapshots.length).toBeGreaterThan(0);
  await upload(id, color);
  expect(await hitIds(word)).toEqual([id]);
  await trash(id);
  return id;
}

async function upload(id: string, color: string) {
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: color } })
    .png()
    .toBuffer();
  const form = new FormData();
  form.set('file', new File([png as Uint8Array<ArrayBuffer>], 'p.png', { type: 'image/png' }));
  return await c.ok<{ id: string }>(
    c.request('POST', `/api/readings/${id}/attachments`, { form }),
    201,
  );
}

/** Nothing of a refused purge was touched: the reading is live and still has its search row, photo and snapshots. */
async function expectIntact(id: string, word: string) {
  expect((await readingOf(id))?.deleted_at).toBeNull();
  expect(await hitIds(word)).toEqual([id]);
  expect(await photosOf(id)).toHaveLength(1);
  const detail = await c.ok<ReadingDetail>(c.get(`/api/readings/${id}`));
  expect(detail.reading.context_snapshots.length).toBeGreaterThan(0);
  expect(await tombstonesOf(id)).toBe(0);
  expect(await auditsOf(id)).toBe(0);
}

/**
 * Runs `during` to completion just before the first transaction that `go` opens, so a write lands exactly where the old code had
 * already read its checks and its plan. It asserts that it fired: without that the test proves nothing.
 */
async function before<T>(during: () => Promise<unknown>, go: () => Promise<T>): Promise<T> {
  const original = db().tx.bind(db());
  let fired = false;
  const holder = db() as unknown as { tx: unknown };
  holder.tx = async (fn: never) => {
    holder.tx = original;
    fired = true;
    await during();
    return await original(fn);
  };
  try {
    const out = await go();
    expect(fired).toBe(true);
    return out;
  } finally {
    holder.tx = original;
  }
}

describe('reading purge (H-H4b-01, C-7)', () => {
  for (const purgeFirst of [true, false])
    it(`a purge and a restore of one trashed reading, started together (${purgeFirst ? 'purge' : 'restore'} first), end as one serial order`, async () => {
      const word = `purgeraced${purgeFirst ? 'a' : 'b'}`;
      const id = await trashed(word, purgeFirst ? '#c33' : '#33c');
      const [x, y] = purgeFirst
        ? await Promise.all([purge(id), restore(id)])
        : (await Promise.all([restore(id), purge(id)])).reverse();
      const state = {
        purge: await answer(x as Response),
        restore: await answer(y as Response),
        gone: (await readingOf(id)) === undefined,
        tombstones: await tombstonesOf(id),
        audits: await auditsOf(id),
      };
      expect([
        { purge: '200', restore: '404 NOT_FOUND', gone: true, tombstones: 1, audits: 1 },
        { purge: '409 READING_NOT_DELETED', restore: '200', gone: false, tombstones: 0, audits: 0 },
      ]).toContainEqual(state);
      if (state.gone) {
        expect(await hitIds(word)).toEqual([]);
        expect(await photosOf(id)).toEqual([]);
      } else await expectIntact(id, word);
    });

  it('a double click on purge answers 200 then 404 and writes one tombstone and one audit row', async () => {
    const id = await trashed('purgetwice', '#3c3');
    const both = await Promise.all([purge(id), purge(id)]);
    expect((await Promise.all(both.map(answer))).sort()).toEqual(['200', '404 NOT_FOUND']);
    expect(await readingOf(id)).toBeUndefined();
    expect(await tombstonesOf(id)).toBe(1);
    expect(await auditsOf(id)).toBe(1);
  });

  it('a restore that lands after the purge was planned makes it a refusal that touches nothing', async () => {
    const id = await trashed('purgegap', '#cc3');
    const res = await before(
      async () => {
        await c.ok(restore(id));
      },
      () => purge(id),
    );
    expect(await answer(res)).toBe('409 READING_NOT_DELETED');
    await expectIntact(id, 'purgegap');
  });

  it('a photo that lands after the purge was planned is removed with its file', async () => {
    const id = await trashed('purgephoto', '#3cc');
    let sha = '';
    const res = await before(
      async () => {
        // Serial order reachable through the routes: restore, add a photo, trash again.
        await c.ok(restore(id));
        const late = (await upload(id, '#c3c')).id;
        sha =
          (
            await db().row(
              db()
                .select({ sha: attachments.sha256 })
                .from(attachments)
                .where(eq(attachments.id, late)),
            )
          )?.sha ?? '';
        await trash(id);
      },
      () => purge(id),
    );
    expect(await answer(res)).toBe('200');
    expect(sha).toMatch(/^[0-9a-f]{64}$/);
    expect(await photosOf(id)).toEqual([]);
    await expect(access(attachmentPath(s.ctx, sha, 'webp'))).rejects.toThrow();
    expect(await readingOf(id)).toBeUndefined();
    expect(await tombstonesOf(id)).toBe(1);
    expect(await auditsOf(id)).toBe(1);
  });
  it('a trash that a purge overtakes answers 404, not 200 for a reading that is gone', async () => {
    const id = await trashed('purgeovertake', '#963');
    const real = time.reqNow;
    let fired = false;
    vi.spyOn(time, 'reqNow').mockImplementationOnce(async (req) => {
      // The trash has passed ownReading and is about to stamp; the purge commits first.
      fired = true;
      await c.ok(purge(id));
      return await real(req);
    });
    const res = await c.delete(`/api/readings/${id}`);
    expect(fired).toBe(true);
    expect(await answer(res)).toBe('404 NOT_FOUND');
    expect(await readingOf(id)).toBeUndefined();
    expect(await tombstonesOf(id)).toBe(1);
  });
});

describe('rederivePlacements (H-H4b-11, C-8)', () => {
  it('derives from the placements as they are when its transaction reads them, not from an earlier read', async () => {
    const made = await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ question: 'rederive claims' })),
      201,
    );
    const id = made.reading.id;
    const first = made.reading.placements[0];
    expect(first?.orientation_key).toBe('upright');
    // The pack that was just replaced derives differently: the stored key of the first card is out of date, so a re-derive writes it.
    await db().exec(
      db()
        .update(placements)
        .set({ orientation_key: 'stale' })
        .where(eq(placements.id, first?.id ?? '')),
    );
    const turned = made.reading.placements.map(({ orientation_key: _o, ...p }) =>
      p.id === first?.id ? { ...p, rotation_deg: 180 } : p,
    );
    // A patch turns that card over just before the re-derive's transaction: the key it writes must be the one of the new rotation.
    await before(
      async () => {
        await c.ok(c.patch(`/api/readings/${id}`, { expected_revision: 1, placements: turned }));
      },
      () => rederivePlacements(s.ctx, 'rws-1909@1.0.0'),
    );
    const now = await db().row(
      db()
        .select({ rotation: placements.rotation_deg, key: placements.orientation_key })
        .from(placements)
        .where(eq(placements.id, first?.id ?? '')),
    );
    expect(now).toEqual({ rotation: 180, key: 'reversed' });
  });
});
