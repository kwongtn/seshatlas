// M9 contract 6.1: the check-ins feed also holds one event per live session. The event says when and how long and
// links back; no name, question, fee or summary leaves in it (P7). Check-in events stay as they were.
import type { EntityView, Prediction, ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let client: EntityView;
let feed: string;
let checkin: Prediction;

const SESSION = {
  duration_min: 90,
  mode: 'in_person',
  fee: 98765.43,
  currency: 'MYR',
  booking_ref: 'BOOKREFCANARY',
  client_visible_summary: 'SUMMARYCANARY',
};
const session = async (occurred_at: string, over: Record<string, unknown> = {}) =>
  (
    await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({
          kind: 'session',
          occurred_at,
          question: 'QUESTIONCANARY?',
          querent: { type: 'entity', id: client.id },
          session: SESSION,
          ...over,
        }),
      ),
      201,
    )
  ).reading.id;
const ics = async () => {
  const res = await s.newClient().get(feed);
  expect(res.status).toBe(200);
  return res.text();
};
const events = (text: string) => text.split('BEGIN:VEVENT\r\n').slice(1);

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  client = await c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name: 'Clara Client', is_client: true }),
    201,
  );
  const { url } = await c.ok<{ url: string }>(c.post('/api/settings/ics-feed'));
  feed = new URL(url).pathname + new URL(url).search;
  // One ordinary check-in, so the session events can be compared with what was there before.
  const reading = await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201);
  const i = await c.ok<{ interpretation: { id: string } }>(
    c.post(`/api/readings/${reading.reading.id}/interpretations`, {
      channel: 'manual',
      body_markdown: 'x',
    }),
    201,
  );
  checkin = await c.ok<Prediction>(
    c.post(`/api/interpretations/${i.interpretation.id}/predictions`, {
      text: 'Launch slips a week.',
      horizon: { kind: 'relative', relative: '4-6 weeks' },
    }),
    201,
  );
}, 60_000);
afterAll(() => s.close());

describe('sessions in the ICS feed', () => {
  it('adds one generic event per live session from a week ago on, after the check-ins', async () => {
    const before = await ics();
    expect(events(before)).toHaveLength(1);
    const ahead = await session('2026-11-02T10:00:00+08:00');
    const noLength = await session('2026-10-30T10:00:00+08:00', { session: { mode: 'online' } });
    const old = await session('2026-10-20T10:00:00+08:00'); // more than a week back
    const trashed = await session('2026-11-03T10:00:00+08:00');
    await c.ok(c.delete(`/api/readings/${trashed}`));

    const after = await ics();
    // The check-in event and the header are byte for byte what they were.
    expect(after.startsWith(before.replace('END:VCALENDAR\r\n', ''))).toBe(true);
    expect(after.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(after).toContain(`UID:${checkin.id}@seshatlas\r\n`);
    const mine = events(after).filter((e) => e.includes('@seshatlas-session'));
    expect(mine).toHaveLength(2);
    expect(mine[0]).toContain(`UID:${noLength}@seshatlas-session\r\n`);
    expect(mine[1]).toContain(`UID:${ahead}@seshatlas-session\r\n`);
    for (const id of [old, trashed]) expect(after).not.toContain(id);

    // 10:00 +08:00 is 02:00 UTC; ninety minutes by the session, thirty without a length.
    expect(mine[1]).toContain('DTSTART:20261102T020000Z\r\n');
    expect(mine[1]).toContain('DTEND:20261102T033000Z\r\n');
    expect(mine[0]).toContain('DTSTART:20261030T020000Z\r\n');
    expect(mine[0]).toContain('DTEND:20261030T023000Z\r\n');
    for (const e of mine) {
      expect(e).toContain('SUMMARY:Seshatlas session\r\n');
      expect(e).toContain('TRANSP:OPAQUE\r\n');
      expect(e).toContain('http://localhost/readings/');
      expect(e).toMatch(/\r\nURL:http:\/\/localhost\/readings\/[0-9a-f-]+\r\n/);
    }
    // P7: no name, question, fee, booking reference or summary.
    for (const secret of ['Clara', 'QUESTIONCANARY', '98765', 'BOOKREFCANARY', 'SUMMARYCANARY'])
      expect(after).not.toContain(secret);
    expect(after.split('\r\n').every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
  });
});
