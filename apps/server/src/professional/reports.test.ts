// sqlite-only: raw SQLite handle (sqliteClient)
// M9 reports (contract section 5, D12, D13, P10): a frozen snapshot of a session, built only from the person's own
// text, accepted interpretations and the settings' disclaimers; scoped by the owner like every other route.
import {
  type CreatedInterpretation,
  type EntityView,
  newId,
  Problem,
  type ReadingDetail,
  type ReportList,
  type ReportView,
  type Settings,
  shortId,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readings, reports, users } from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let client: EntityView;
let friend: EntityView;
let sessionId: string;
let accepted: string;
let second: string;

const SESSION = {
  duration_min: 45,
  mode: 'online',
  fee: 98765.43,
  currency: 'MYR',
  booking_ref: 'BOOKREFCANARY',
  client_visible_summary: 'Notes for the client: take it slowly.',
};
const DISCLAIMERS = [
  {
    id: 'not-advice',
    title: 'Not advice',
    body: 'This is reflection, not advice.',
    in_reports: true,
  },
  { id: 'private', title: 'Private', body: 'Keep this to yourself.', in_reports: false },
];
const ASK = { interpretation_ids: [] as string[], include_followups: false, include_fee: false };

const newSession = async (over: Record<string, unknown> = {}) =>
  (
    await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({
          kind: 'session',
          querent: { type: 'entity', id: client.id },
          session: SESSION,
          ...over,
        }),
      ),
      201,
    )
  ).reading.id;
const interpret = async (readingId: string, body: string) =>
  (
    await c.ok<CreatedInterpretation>(
      c.post(`/api/readings/${readingId}/interpretations`, {
        channel: 'manual',
        body_markdown: body,
      }),
      201,
    )
  ).interpretation.id;
/** An interpretation an agent wrote, in the given state (P10). */
function agentInterpretation(readingId: string, status: string, deleted = false) {
  const id = newId();
  sqliteClient(s.ctx.db)
    .prepare(
      `INSERT INTO interpretations (id, reading_id, reading_revision, author, author_type, provider, channel,
        status, body_markdown, language, created_at, updated_at, deleted_at)
       VALUES (?, ?, 1, ?, 'llm', 'anthropic', 'mcp', ?, 'AGENTTEXT', 'en', ?, ?, ?)`,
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
      '2026-10-31T18:00:00+08:00',
      '2026-10-31T18:00:00+08:00',
      deleted ? '2026-10-31T19:00:00+08:00' : null,
    );
  return id;
}
async function problem(res: Response, status = 422) {
  expect(res.status).toBe(status);
  return Problem.parse(await res.json());
}
const make = (readingId: string, body: Record<string, unknown>) =>
  c.post(`/api/readings/${readingId}/reports`, { ...ASK, ...body });
const audits = () =>
  sqliteClient(s.ctx.db)
    .prepare("SELECT * FROM audit_events WHERE action LIKE 'report.%' ORDER BY rowid")
    .all() as { action: string; target_type: string; target_id: string; details: string }[];

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  client = await c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name: 'Clara Client', is_client: true }),
    201,
  );
  friend = await c.ok<EntityView>(c.post('/api/entities', { type: 'person', name: 'Fay' }), 201);
  const {
    ics_feed_url: _feed,
    providers: _providers,
    updated_at: _at,
    ...current
  } = await c.ok<Settings & Record<string, unknown>>(c.get('/api/settings'));
  await c.ok(
    c.put('/api/settings', {
      ...current,
      professional: {
        enabled: true,
        practitioner_name: 'Dr Practitioner',
        disclaimers: DISCLAIMERS,
      },
    }),
  );
  sessionId = await newSession();
  accepted = await interpret(sessionId, 'Take the staged path.');
  second = await interpret(sessionId, 'And rest on Sundays.');
  await c.ok(
    c.post(`/api/readings/${sessionId}/followups`, { outcome: 'happened', text: 'It went well.' }),
    201,
  );
}, 60_000);
afterAll(() => s.close());

describe('building a report', () => {
  it('freezes the summary, the ticked interpretations, follow-ups, fee and disclaimers', async () => {
    const r = await c.ok<ReportView>(
      make(sessionId, {
        interpretation_ids: [second, accepted],
        include_followups: true,
        include_fee: true,
        disclaimer_ids: ['not-advice'],
      }),
      201,
    );
    expect(r).toMatchObject({
      reading_id: sessionId,
      entity_id: client.id,
      template_version: 1,
      title: 'Clara Client · 2026-10-31',
    });
    const x = r.content;
    expect(x).toMatchObject({
      title: r.title,
      practitioner_name: 'Dr Practitioner',
      client: { name: 'Clara Client' },
      session: {
        occurred_at: '2026-10-31T17:48:00+08:00',
        tz: 'Asia/Kuala_Lumpur',
        duration_min: 45,
        mode: 'online',
        fee: { amount: 98765.43, currency: 'MYR' },
      },
      summary: SESSION.client_visible_summary,
      // In the order the person ticked them.
      interpretations: [
        { id: second, body: 'And rest on Sundays.', position_key: null },
        { id: accepted, body: 'Take the staged path.', position_key: null },
      ],
      followups: [{ text: 'It went well.' }],
      disclaimers: [
        { id: 'not-advice', title: 'Not advice', body: 'This is reflection, not advice.' },
      ],
    });
    // Spread: card names in the deck's language, orientation, and the image (built-in deck: images_in_report).
    expect(x.spread).toMatchObject({ id: 'three-card' });
    expect(x.spread?.name).toBeTruthy();
    expect(x.spread?.positions.map((p) => p.key)).toEqual(['p1', 'p2', 'p3']);
    expect(x.spread?.positions[0]).toMatchObject({
      label: expect.any(String),
      card_key: 'pentacles-08',
      orientation: 'upright',
      card_name: 'Eight of Pentacles',
      image_ref: expect.stringContaining('/api/decks/'),
    });
    expect(x.spread?.positions[1]?.orientation).toBe('reversed');
    // The session's own bookkeeping never goes in.
    expect(JSON.stringify(r)).not.toContain('BOOKREFCANARY');
    const read = await c.ok<ReportView>(c.get(`/api/reports/${r.id}`));
    expect(read).toEqual(r);
  });

  it('leaves out the fee and the follow-ups unless asked, and a null fee never appears', async () => {
    const r = await c.ok<ReportView>(make(sessionId, { interpretation_ids: [accepted] }), 201);
    expect(r.content.session).not.toHaveProperty('fee');
    expect(r.content).not.toHaveProperty('followups');
    expect(r.content.disclaimers).toEqual([]);
    const free = await newSession({ session: { mode: 'in_person' } });
    const withFee = await c.ok<ReportView>(
      make(free, { include_fee: true, interpretation_ids: [await interpret(free, 'x')] }),
      201,
    );
    expect(withFee.content.session).not.toHaveProperty('fee');
    expect(withFee.content.summary).toBeNull();
  });

  it('is frozen: later edits to the session change nothing in a stored report', async () => {
    const id = await newSession();
    const r = await c.ok<ReportView>(make(id, {}), 201);
    await c.ok(
      c.patch(`/api/readings/${id}`, {
        expected_revision: 1,
        session: { ...SESSION, client_visible_summary: 'Changed afterwards.' },
      }),
    );
    const again = await c.ok<ReportView>(c.get(`/api/reports/${r.id}`));
    expect(again.content.summary).toBe(SESSION.client_visible_summary);
  });

  it('shows card names only when the deck says no images (D12)', async () => {
    const deck = s.ctx.packs.resolve('deck', 'rws-1909@1.0.0');
    const manifest = deck?.loaded.manifest as unknown as {
      export_policy?: Record<string, boolean>;
    };
    const before = manifest.export_policy;
    manifest.export_policy = { ...before, images_in_report: false };
    try {
      const r = await c.ok<ReportView>(make(sessionId, { interpretation_ids: [accepted] }), 201);
      expect(r.content.spread?.positions.map((p) => p.image_ref)).toEqual([null, null, null]);
      expect(r.content.spread?.positions[0]?.card_name).toBe('Eight of Pentacles');
    } finally {
      if (before) manifest.export_policy = before;
      else delete manifest.export_policy;
    }
  });

  it('lists newest first', async () => {
    const id = await newSession();
    const first = await c.ok<ReportView>(make(id, {}), 201);
    s.advance(60_000);
    const later = await c.ok<ReportView>(make(id, {}), 201);
    const list = await c.ok<ReportList>(c.get(`/api/readings/${id}/reports`));
    expect(list.items.map((i) => i.id)).toEqual([later.id, first.id]);
  });
});

describe('what a report refuses', () => {
  it('is for sessions only', async () => {
    const plain = (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard()), 201)).reading.id;
    expect((await problem(await make(plain, {}))).code).toBe('REPORT_NOT_SESSION');
  });

  it('takes accepted interpretations of this reading only (P10)', async () => {
    const other = await newSession();
    const foreign = await interpret(other, 'Belongs to another session.');
    const pending = agentInterpretation(sessionId, 'pending');
    const rejected = agentInterpretation(sessionId, 'rejected');
    const deleted = agentInterpretation(sessionId, 'accepted', true);
    for (const id of [pending, rejected, deleted, foreign, newId()]) {
      const p = await problem(await make(sessionId, { interpretation_ids: [accepted, id] }));
      expect(p.code).toBe('INTERPRETATION_NOT_ACCEPTED');
      expect(p.errors?.map((e) => e.pointer)).toEqual(['/body/interpretation_ids/1']);
    }
    // And nothing the agent wrote is in any report already made.
    const stored = await s.ctx.db.rows(s.ctx.db.select().from(reports));
    expect(JSON.stringify(stored)).not.toContain('AGENTTEXT');
  });

  it('is never empty', async () => {
    const quiet = await newSession({ session: { mode: 'in_person' } });
    expect((await problem(await make(quiet, {}))).code).toBe('REPORT_NOTHING_SELECTED');
    // A fee and a disclaimer alone do not make a report.
    expect(
      (await problem(await make(quiet, { include_fee: true, disclaimer_ids: ['not-advice'] })))
        .code,
    ).toBe('REPORT_NOTHING_SELECTED');
    await c.ok(make(quiet, { interpretation_ids: [await interpret(quiet, 'One thing.')] }), 201);
  });

  it('names only disclaimers that are in the settings', async () => {
    const p = await problem(await make(sessionId, { disclaimer_ids: ['not-advice', 'nope'] }));
    expect(p.code).toBe('VALIDATION_FAILED');
    expect(p.errors).toEqual([
      expect.objectContaining({ code: 'DISCLAIMER_UNKNOWN', pointer: '/body/disclaimer_ids/1' }),
    ]);
  });

  it('needs a live client and a live session', async () => {
    const id = await newSession();
    await c.ok(c.delete(`/api/entities/${client.id}`));
    expect((await problem(await make(id, {}))).code).toBe('SESSION_CLIENT_REQUIRED');
    await c.ok(c.post(`/api/entities/${client.id}/restore`));
    await c.ok(c.delete(`/api/readings/${id}`));
    await problem(await make(id, {}), 404);
    expect(friend.is_client).toBe(false);
  });
});

describe('audit and delete', () => {
  it('records report.create and report.delete with the client id and no text', async () => {
    const id = await newSession();
    const r = await c.ok<ReportView>(
      make(id, {
        interpretation_ids: [await interpret(id, 'AUDITSECRET text')],
        include_fee: true,
      }),
      201,
    );
    const created = audits().find((a) => a.action === 'report.create' && a.target_id === r.id);
    expect(created).toMatchObject({ target_type: 'report' });
    expect(JSON.parse(created?.details ?? '{}')).toMatchObject({
      entity_ids: [client.id],
      reading_id: id,
      interpretations: 1,
      fee: true,
    });
    expect(created?.details).not.toMatch(/AUDITSECRET|Clara|take it slowly|98765/i);
    expect(await c.ok(c.delete(`/api/reports/${r.id}`))).toEqual({ id: r.id });
    expect(
      await s.ctx.db.rows(s.ctx.db.select().from(reports).where(eq(reports.id, r.id))),
    ).toEqual([]);
    const gone = audits().find((a) => a.action === 'report.delete' && a.target_id === r.id);
    expect(gone).toMatchObject({ target_type: 'report' });
    expect(JSON.parse(gone?.details ?? '{}')).toEqual({ entity_ids: [client.id], reading_id: id });
    await problem(await c.get(`/api/reports/${r.id}`), 404);
    await problem(await c.delete(`/api/reports/${r.id}`), 404);
  });

  it('goes with the session when the reading is purged', async () => {
    const id = await newSession();
    const r = await c.ok<ReportView>(make(id, {}), 201);
    await c.ok(c.delete(`/api/readings/${id}`));
    await c.ok(c.post(`/api/readings/${id}/purge`, { confirm: shortId(id) }));
    expect(
      await s.ctx.db.rows(s.ctx.db.select().from(reports).where(eq(reports.id, r.id))),
    ).toEqual([]);
  });
});

describe('scoped by the owner', () => {
  // M9: scoped by uid
  it('answers 404 for another user, as for an unknown id, and lists nothing of theirs', async () => {
    const mine = await newSession();
    const keep = await c.ok<ReportView>(make(mine, {}), 201);
    const theirs = await newSession();
    const report = await c.ok<ReportView>(make(theirs, {}), 201);
    const eve = newId();
    await s.ctx.db.exec(
      s.ctx.db
        .insert(users)
        .values({ id: eve, passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
    );
    await s.ctx.db.exec(
      s.ctx.db.update(readings).set({ user_id: eve }).where(eq(readings.id, theirs)),
    );
    await s.ctx.db.exec(
      s.ctx.db.update(reports).set({ user_id: eve }).where(eq(reports.id, report.id)),
    );
    const unknown = newId();
    for (const [method, path] of [
      ['GET', `/api/readings/${theirs}/reports`],
      ['POST', `/api/readings/${theirs}/reports`],
      ['GET', `/api/reports/${report.id}`],
      ['DELETE', `/api/reports/${report.id}`],
    ] as const) {
      const foreign = await problem(
        await c.request(method, path, method === 'GET' ? {} : { json: ASK }),
        404,
      );
      const missing = await problem(
        await c.request(
          method,
          path.replace(/[0-9a-f-]{36}/, unknown),
          method === 'GET' ? {} : { json: ASK },
        ),
        404,
      );
      expect(foreign.code).toBe(missing.code);
    }
    expect(
      await s.ctx.db.rows(s.ctx.db.select().from(reports).where(eq(reports.id, report.id))),
    ).toHaveLength(1);
    // A report of theirs on my own reading is not in my list either.
    await s.ctx.db.exec(
      s.ctx.db.update(reports).set({ reading_id: mine }).where(eq(reports.id, report.id)),
    );
    const list = await c.ok<ReportList>(c.get(`/api/readings/${mine}/reports`));
    expect(list.items.map((i) => i.id)).toEqual([keep.id]);
    expect(JSON.stringify(list)).not.toContain(report.id);
  });
});
