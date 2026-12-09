// The pending queue (SPEC §8.6): what the person sees before accepting, paging and filtering, the badge,
// accepting with an edit, rejecting without deleting, a trashed reading, and a mirror round trip.
import { join } from 'node:path';
import type { PendingItem, ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { importMirror } from '../mirror/import.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { addPending, countOf, interpretationRow, tokenFor } from './fixtures-b.js';
import { rowsOf, withTrailer } from './testing.js';

let srv: TestServer;
let owner: TestClient;
let appA: { token: string; id: string };
let appB: { token: string; id: string };

const reading = async (over: Record<string, unknown> = {}) =>
  (await owner.ok<ReadingDetail>(owner.post('/api/readings', threeCard(over)), 201)).reading.id;
const queue = (q = '') =>
  owner.ok<{ items: PendingItem[]; next_cursor: string | null }>(owner.get(`/api/pending${q}`));
const count = async () =>
  (await owner.ok<{ count: number }>(owner.get('/api/pending/count'))).count;
const session = async (c: TestClient) =>
  (await c.ok(c.get('/api/session'))) as { pending_count?: number };
const badge = async () => (await session(owner)).pending_count;

beforeAll(async () => {
  srv = await testServer();
  owner = srv.client;
  await owner.setup();
  appA = await tokenFor(srv, { scopes: ['readings:read', 'interpretations:write'], name: 'App A' });
  appB = await tokenFor(srv, { scopes: ['readings:read', 'interpretations:write'], name: 'App B' });
}, 60_000);
afterAll(() => srv.close());

describe('the queue item', () => {
  let r1: string;
  let full: string;
  let broken: string;
  let plain: string;
  beforeAll(async () => {
    r1 = await reading({ question: 'Queue shape' });
    full = (
      await addPending(
        srv,
        appA.token,
        r1,
        withTrailer('A full answer.', {
          summary: 'The summary.',
          predictions: [
            { text: 'First thing', check_in_after_days: 2, confidence: 0.7 },
            {
              text: 'Second thing',
              horizon: { kind: 'absolute', from: '2026-11-05', to: '2026-11-20' },
            },
          ],
          cards_referenced: ['The Moon', 'The Tower'],
        }),
      )
    ).id;
    srv.advance(1000);
    broken = (
      await addPending(
        srv,
        appA.token,
        r1,
        'Half a trailer.\n\n```json\n{"seshatlas_trailer": 1, \n```\n',
      )
    ).id;
    srv.advance(1000);
    plain = (await addPending(srv, appB.token, r1, 'No trailer at all.')).id;
  });

  it('shows who sent it, when, the text, and what accepting would create', async () => {
    const item = (await queue()).items.find((i) => i.id === full) as PendingItem;
    expect(item).toMatchObject({
      id: full,
      stale: false,
      reading_revision: 1,
      reading: { id: r1, revision: 1, question: 'Queue shape', tz: 'Asia/Kuala_Lumpur' },
      client: { id: appA.id, name: 'App A', status: 'approved' },
      author: { type: 'llm', provider: 'anthropic', model: 'claude-test-1', client_id: appA.id },
      body_markdown: 'A full answer.',
      trailer_error: null,
      invented_cards: ['The Tower'],
      warnings: ['invented_card'],
    });
    expect(item.received_at).toMatch(/^2026-10-31T/);
    expect(typeof item.language).toBe('string');
    expect(item.structured).toMatchObject({ seshatlas_trailer: 1, summary: 'The summary.' });
    expect(item.predictions).toHaveLength(2);
    expect(item.predictions[0]).toMatchObject({
      text: 'First thing',
      confidence: 0.7,
      check_in_at: '2026-11-02T17:48:00+08:00',
    });
    expect(item.predictions[1]).toMatchObject({
      text: 'Second thing',
      horizon: { kind: 'absolute', from: '2026-11-05', to: '2026-11-20' },
    });
    // Nothing exists yet: the preview is not a record.
    expect(await countOf(srv, 'predictions')).toBe(0);
  });

  it('warns about a trailer that did not parse (text kept) and about a text with no trailer', async () => {
    const items = (await queue()).items;
    const b = items.find((i) => i.id === broken) as PendingItem;
    expect(b.warnings).toEqual(['trailer_error']);
    expect(b.trailer_error).toMatch(/could not be parsed/);
    expect(b.structured).toBeNull();
    expect(b.predictions).toEqual([]);
    expect(b.body_markdown).toContain('"seshatlas_trailer"'); // the text was kept as written
    const p = items.find((i) => i.id === plain) as PendingItem;
    expect(p.warnings).toEqual(['no_trailer']);
    expect(p.client).toMatchObject({ id: appB.id, name: 'App B' });
  });

  it('warns when the reading was edited after the agent answered, and only for those items', async () => {
    const r2 = await reading({ question: 'Before the edit' });
    const old = (
      await addPending(
        srv,
        appA.token,
        r2,
        withTrailer('Written for the old question.', { predictions: [{ text: 'old' }] }),
      )
    ).id;
    await owner.ok(
      owner.patch(`/api/readings/${r2}`, { expected_revision: 1, question: 'After the edit' }),
    );
    const fresh = (
      await addPending(
        srv,
        appA.token,
        r2,
        withTrailer('Written after.', { predictions: [{ text: 'new' }] }),
      )
    ).id;
    const items = (await queue()).items;
    const stale = items.find((i) => i.id === old) as PendingItem;
    expect(stale).toMatchObject({
      stale: true,
      reading_revision: 1,
      reading: { revision: 2, question: 'After the edit' },
    });
    expect(stale.warnings).toEqual(['stale_reading']);
    const ok = items.find((i) => i.id === fresh) as PendingItem;
    expect(ok).toMatchObject({ stale: false, reading_revision: 2 });
    expect(ok.warnings).toEqual([]);
    // Staleness is a warning, not a lock: the person may still accept.
    await owner.ok(owner.post(`/api/interpretations/${old}/accept`, {}));
  });

  it('is gone from the queue for anyone but the signed-in person', async () => {
    const anon = srv.newClient();
    expect((await anon.get('/api/pending')).status).toBe(401);
    expect((await anon.get('/api/pending/count')).status).toBe(401);
    expect((await session(anon)).pending_count).toBeUndefined();
  });
});

describe('paging, filtering and the badge', () => {
  it('pages in order of arrival without gaps or repeats, and filters by app', async () => {
    const target = await reading({ question: 'Paging' });
    const added: string[] = [];
    for (let i = 0; i < 7; i++) {
      added.push(
        (await addPending(srv, i % 2 ? appB.token : appA.token, target, `Paged item ${i}.`)).id,
      );
      if (i % 2) srv.advance(1000);
    }
    const all = (await queue('?limit=100')).items;
    const mine = all.filter((i) => i.reading.id === target).map((i) => i.id);
    expect(mine).toEqual(added); // arrival order
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const page: { items: PendingItem[]; next_cursor: string | null } = await queue(
        `?limit=3${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
      );
      expect(page.items.length).toBeLessThanOrEqual(3);
      seen.push(...page.items.map((i) => i.id));
      cursor = page.next_cursor;
      pages++;
    } while (cursor && pages < 50);
    expect(seen).toEqual(all.map((i) => i.id));
    expect(new Set(seen).size).toBe(seen.length);
    expect(pages).toBe(Math.ceil(all.length / 3));
    // By app.
    const onlyA = (await queue(`?limit=100&client_id=${appA.id}`)).items;
    expect(onlyA.length).toBeGreaterThan(0);
    expect(onlyA.every((i) => i.client?.id === appA.id)).toBe(true);
    const onlyB = (await queue(`?limit=100&client_id=${appB.id}`)).items;
    expect(onlyA.length + onlyB.length).toBe(all.length);
    expect((await queue('?client_id=nobody')).items).toEqual([]);
    // Validation.
    expect((await owner.get('/api/pending?limit=0')).status).toBe(422);
    expect((await owner.get('/api/pending?limit=101')).status).toBe(422);
    expect((await owner.get('/api/pending?cursor=%25%25')).status).toBe(400);
    expect((await owner.get('/api/pending?other=1')).status).toBe(422);
  });

  it('counts the same items the queue lists, in /api/pending/count and on the session', async () => {
    const all = (await queue('?limit=100')).items;
    expect(await count()).toBe(all.length);
    expect(await badge()).toBe(all.length);
    const one = await addPending(
      srv,
      appA.token,
      await reading({ question: 'Badge' }),
      'One more.',
    );
    expect(await count()).toBe(all.length + 1);
    expect(await badge()).toBe(all.length + 1);
    await owner.ok(owner.post(`/api/interpretations/${one.id}/reject`, {}));
    expect(await count()).toBe(all.length);
    expect(await badge()).toBe(all.length);
  });
});

describe('accepting with an edit, and rejecting', () => {
  it('stores the edited text; the predictions are the ones the queue showed unless the edit brings its own', async () => {
    const r = await reading({ question: 'Edit in the queue' });
    const id = (
      await addPending(
        srv,
        appA.token,
        r,
        withTrailer('The agent wording.', {
          predictions: [{ text: 'Shown in the queue', check_in_after_days: 3 }],
        }),
      )
    ).id;
    const shown = (await queue('?limit=100')).items.find((i) => i.id === id) as PendingItem;
    const res = await owner.ok<{
      interpretation: {
        id: string;
        body_markdown: string;
        channel: string;
        author: { client_id?: string };
      };
      predictions: { text: string; check_in_at: string }[];
    }>(
      owner.post(`/api/interpretations/${id}/accept`, {
        body_markdown: 'My own wording, after editing.',
      }),
    );
    expect(res.interpretation.body_markdown).toBe('My own wording, after editing.');
    expect(res.interpretation).toMatchObject({ channel: 'mcp', author: { client_id: appA.id } });
    expect(res.predictions.map((p) => [p.text, p.check_in_at])).toEqual(
      shown.predictions.map((p) => [p.text, p.check_in_at]),
    );
    const row = await interpretationRow(srv, id);
    expect(row).toMatchObject({
      status: 'accepted',
      body_markdown: 'My own wording, after editing.',
    });
    expect(row.status_changed_at).not.toBeNull();
    expect(JSON.parse(row.structured as string).predictions[0].text).toBe('Shown in the queue');
    // Gone from the queue and the count; present for the reading.
    expect((await queue('?limit=100')).items.map((i) => i.id)).not.toContain(id);
    const detail = await owner.ok<ReadingDetail>(owner.get(`/api/readings/${r}`));
    expect(detail.interpretations.map((i) => i.body_markdown)).toEqual([
      'My own wording, after editing.',
    ]);
    // The person's decision is on the audit trail, without the text.
    const audit = await owner.ok<{
      items: { action: string; target_id: string; details: Record<string, unknown> }[];
    }>(owner.get('/api/audit-events?actor=user&action=interpretation.accepted&limit=200'));
    const ev = audit.items.find((a) => a.target_id === id);
    expect(ev?.details).toEqual({ client_id: appA.id, edited: true, predictions: 1 });
    // An edit that is empty is refused, and nothing changes.
    const again = await addPending(srv, appA.token, r, 'Second.');
    expect(
      (await owner.post(`/api/interpretations/${again.id}/accept`, { body_markdown: '' })).status,
    ).toBe(422);
    expect(
      (await owner.post(`/api/interpretations/${again.id}/accept`, { status: 'accepted', x: 1 }))
        .status,
    ).toBe(422);
    expect((await interpretationRow(srv, again.id)).status).toBe('pending');
    await owner.ok(owner.post(`/api/interpretations/${again.id}/reject`, {}));
  });

  it('keeps a rejected row, with the time of the decision, and leaves a note on the audit trail', async () => {
    const r = await reading({ question: 'Reject in the queue' });
    const id = (
      await addPending(
        srv,
        appB.token,
        r,
        withTrailer('Not for me.', { predictions: [{ text: 'never recorded' }] }),
      )
    ).id;
    srv.advance(5000);
    const res = await owner.ok<{ id: string; status: string; status_changed_at: string }>(
      owner.post(`/api/interpretations/${id}/reject`, {}),
    );
    expect(res.status).toBe('rejected');
    const row = await interpretationRow(srv, id);
    expect(row).toMatchObject({
      status: 'rejected',
      status_changed_at: res.status_changed_at,
      body_markdown: 'Not for me.',
    });
    expect(row.status_changed_at).toMatch(/^2026-10-31T/);
    expect(await countOf(srv, 'predictions WHERE reading_id = ?', r)).toBe(0);
    expect((await queue('?limit=100')).items.map((i) => i.id)).not.toContain(id);
    const audit = await owner.ok<{
      items: { target_id: string; details: Record<string, unknown> }[];
    }>(owner.get('/api/audit-events?actor=user&action=interpretation.rejected&limit=200'));
    expect(audit.items.find((a) => a.target_id === id)?.details).toEqual({ client_id: appB.id });
    expect(JSON.stringify(audit)).not.toContain('Not for me');
  });
});

describe('a trashed reading', () => {
  it('hides its pending items from the queue and the count, accepts nothing, and brings them back on restore', async () => {
    const r = await reading({ question: 'About to be trashed' });
    const id = (await addPending(srv, appA.token, r, 'Waiting in the trash.')).id;
    const before = await count();
    expect((await queue('?limit=100')).items.map((i) => i.id)).toContain(id);
    await owner.ok(owner.delete(`/api/readings/${r}`));
    expect((await queue('?limit=100')).items.map((i) => i.id)).not.toContain(id);
    expect(await count()).toBe(before - 1);
    expect(await badge()).toBe(before - 1);
    expect((await owner.post(`/api/interpretations/${id}/accept`, {})).status).toBe(404);
    expect((await owner.post(`/api/interpretations/${id}/reject`, {})).status).toBe(404);
    expect((await interpretationRow(srv, id)).status).toBe('pending');
    // The app cannot add to it either.
    const add = await addPending(srv, appA.token, r, 'Into the trash.');
    expect(add.isError).toBe(true);
    await owner.ok(owner.post(`/api/readings/${r}/restore`, {}));
    expect((await queue('?limit=100')).items.map((i) => i.id)).toContain(id);
    expect(await count()).toBe(before);
  });
});

describe('mirror round trip', () => {
  it('keeps pending, rejected and accepted items, their channel and author, and keeps them invisible', async () => {
    const r = await reading({ question: 'Mirror trip', tags: ['mirrortrip'] });
    const pending = (
      await addPending(
        srv,
        appA.token,
        r,
        withTrailer('Still waiting.', {
          predictions: [{ text: 'queued prediction', check_in_after_days: 4 }],
          cards_referenced: ['The Tower'],
        }),
      )
    ).id;
    const rejected = (
      await addPending(srv, appB.token, r, 'Rejected wording, marker rejectedzebra.')
    ).id;
    const accepted = (
      await addPending(
        srv,
        appA.token,
        r,
        withTrailer('Accepted wording, marker acceptedzebra.', {
          predictions: [{ text: 'kept prediction' }],
        }),
      )
    ).id;
    await owner.ok(owner.post(`/api/interpretations/${rejected}/reject`, {}));
    await owner.ok(owner.post(`/api/interpretations/${accepted}/accept`, {}));
    const queued = (await queue('?limit=100')).items.find((i) => i.id === pending) as PendingItem;
    const rows = (s: TestServer) =>
      rowsOf<{
        id: string;
        status: string;
        channel: string;
        author: string;
        status_changed_at: string | null;
        reading_revision: number;
        body_markdown: string;
      }>(
        s,
        'SELECT id, status, channel, author, status_changed_at, reading_revision, body_markdown FROM interpretations WHERE reading_id = ? ORDER BY id',
        r,
      );
    const before = await rows(srv);

    const exported = await owner.ok<{ path: string }>(owner.post('/api/mirror/export', {}));
    const t = await testServer();
    try {
      await importMirror(t.ctx, join(srv.dir, exported.path));
      await t.client.setup();
      const after = await rows(t);
      expect(after).toEqual(before); // status, channel, author.client_id, time of decision, revision, text
      expect(Object.fromEntries(after.map((x) => [x.id, x.status]))).toEqual({
        [pending]: 'pending',
        [rejected]: 'rejected',
        [accepted]: 'accepted',
      });
      expect(after.every((x) => x.channel === 'mcp' && JSON.parse(x.author).client_id)).toBe(true);
      expect(JSON.parse(after.find((x) => x.id === pending)?.author ?? '{}').client_id).toBe(
        appA.id,
      );
      // Invisible as before: the reading shows the accepted item only, the search finds only its words.
      const detail = await t.client.ok<ReadingDetail>(t.client.get(`/api/readings/${r}`));
      expect(detail.interpretations.map((i) => i.id)).toEqual([accepted]);
      expect(detail.predictions.map((p) => p.text)).toEqual(['kept prediction']);
      const find = async (q: string) =>
        (
          await t.client.ok<{ items: { id: string }[] }>(t.client.get(`/api/readings?q=${q}`))
        ).items.map((i) => i.id);
      expect(await find('acceptedzebra')).toEqual([r]);
      expect(await find('rejectedzebra')).toEqual([]);
      expect(await find('queued')).toEqual([]);
      const loops = await t.client.ok<{
        items: { reading: { id: string }; prediction: { text: string } }[];
      }>(t.client.get('/api/open-loops?until=2028-01-01T00:00:00Z'));
      expect(loops.items.filter((i) => i.reading.id === r).map((i) => i.prediction.text)).toEqual([
        'kept prediction',
      ]);
      // Still waiting in the queue, with what the person saw before; the app that sent it is not in this copy.
      const q2 = await t.client.ok<{ items: PendingItem[] }>(
        t.client.get('/api/pending?limit=100'),
      );
      const again = q2.items.find((i) => i.id === pending) as PendingItem;
      expect(q2.items.filter((i) => i.reading.id === r).map((i) => i.id)).toEqual([pending]);
      expect(again).toMatchObject({
        body_markdown: queued.body_markdown,
        invented_cards: ['The Tower'],
        warnings: ['invented_card'],
        stale: false,
        received_at: queued.received_at,
      });
      expect(again.predictions).toEqual(queued.predictions);
      expect(again.author).toMatchObject({ client_id: appA.id });
      expect(again.client).toBeNull();
      expect((await t.client.ok<{ count: number }>(t.client.get('/api/pending/count'))).count).toBe(
        q2.items.length,
      );
      // It can still be decided there.
      const res = await t.client.ok<{ predictions: { text: string }[] }>(
        t.client.post(`/api/interpretations/${pending}/accept`, {}),
      );
      expect(res.predictions.map((p) => p.text)).toEqual(['queued prediction']);
      expect((await t.client.post(`/api/interpretations/${rejected}/accept`, {})).status).toBe(409);
    } finally {
      await t.close();
    }
  }, 60_000);
});
