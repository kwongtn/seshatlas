// sqlite-only: raw SQLite handle (sqliteClient)
// M9 lifecycle routes (docs/handoffs/m9-contracts.md sections 6 and 8): `GET /api/clients/retention` computed live and
// `GET /api/entities/:id/audit` (the merged per-client timeline). Both are scoped by uid; the subject export is in
// subject-export.test.ts, the monthly job in jobs/scheduler.test.ts.
import {
  type ClientAuditPage,
  type EntityView,
  newId,
  type ReadingDetail,
  type RetentionList,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  auditEvents,
  consentRecords,
  entities,
  exportRecords,
  readings,
  users,
} from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';
import { addMonths } from './retention.js';

// The harness clock is 2026-10-31 17:48 in Kuala Lumpur.
const TODAY = '2026-10-31';
let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

async function problem(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get('content-type')).toMatch(/^application\/problem\+json/);
  expect(((await res.json()) as { code: string }).code).toBe(code);
}

const db = () => s.ctx.db;
/** The user who set the server up (a second `users` row is inserted by hand for the cross-user checks). */
const owner = () =>
  sqliteClient(db())
    .prepare('SELECT id FROM users WHERE passphrase_hash IS NOT NULL')
    .pluck()
    .get() as string;
const person = (name: string, extra: Record<string, unknown> = {}) =>
  c.ok<EntityView>(c.post('/api/entities', { type: 'person', name, ...extra }), 201);
/** A client with a retention policy, as the entity was created at `created`. */
async function client(name: string, months: number | null, created: string) {
  const e = await person(name, { is_client: true });
  await db().exec(
    db()
      .update(entities)
      .set({
        created_at: created,
        client: {
          contact: null,
          preferred_language: null,
          intake_notes: null,
          referral_source: null,
          purge_after_months: months,
        },
      })
      .where(eq(entities.id, e.id)),
  );
  return e;
}
const reading = (extra: Record<string, unknown>) =>
  c.ok<ReadingDetail>(c.post('/api/readings', threeCard(extra)), 201);
const retention = () => c.ok<RetentionList>(c.get('/api/clients/retention'));
const ids = (rows: { entity_id: string }[]) => rows.map((r) => r.entity_id);

describe('addMonths', () => {
  it('adds calendar months and clamps to the last day of a shorter month', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
    expect(addMonths('2026-12-15', 12)).toBe('2027-12-15');
    expect(addMonths('2026-10-31', 240)).toBe('2046-10-31');
    expect(addMonths('2026-03-15', 1)).toBe('2026-04-15');
  });
});

describe('GET /api/clients/retention', () => {
  it('needs a session', async () => {
    await problem(await s.newClient().get('/api/clients/retention'), 401, 'UNAUTHENTICATED');
  });

  it('lists the clients past their policy and those due within 60 days, soonest first', async () => {
    const past = await client('Retention Past', 12, '2025-01-15T10:00:00+08:00'); // due 2026-01-15
    const today = await client('Retention Today', 12, '2025-10-31T09:00:00+08:00'); // due 2026-10-31: on the day
    const soon = await client('Retention Soon', 12, '2025-12-15T09:00:00+08:00'); // due 2026-12-15
    const edge = await client('Retention Edge', 12, '2025-12-30T09:00:00+08:00'); // due 2026-12-30: day 60
    const late = await client('Retention Late', 12, '2025-12-31T09:00:00+08:00'); // due 2026-12-31: day 61
    const none = await client('Retention None', null, '2020-01-01T09:00:00+08:00'); // no policy
    const gone = await client('Retention Trashed', 1, '2020-01-01T09:00:00+08:00');
    await c.ok(c.delete(`/api/entities/${gone.id}`));
    const plain = await person('Retention Plain'); // not a client
    await db().exec(
      db()
        .update(entities)
        .set({ created_at: '2020-01-01T09:00:00+08:00' })
        .where(eq(entities.id, plain.id)),
    );

    const r = await retention();
    expect(ids(r.due)).toEqual([past.id, today.id]);
    expect(ids(r.upcoming)).toEqual([soon.id, edge.id]);
    const all = JSON.stringify(r);
    for (const x of [late, none, gone, plain]) expect(all).not.toContain(x.id);
    expect(r.due[0]).toEqual({
      entity_id: past.id,
      name: 'Retention Past',
      purge_after_months: 12,
      reference_at: '2025-01-15T10:00:00+08:00',
      due_on: '2026-01-15',
    });
    expect(r.due[1]?.due_on).toBe(TODAY);
    // Nothing was deleted or changed by looking.
    expect(
      (await c.ok<{ entity: EntityView }>(c.get(`/api/entities/${past.id}`))).entity.name,
    ).toBe('Retention Past');
  });

  it('counts the latest live reading or session with the client as querent or mention', async () => {
    const a = await client('Reference Querent', 12, '2024-01-01T09:00:00+08:00'); // alone: due 2025-01-01
    const b = await client('Reference Mention', 12, '2024-01-01T09:00:00+08:00');
    const t = await client('Reference Trashed Reading', 12, '2024-01-01T09:00:00+08:00');
    const r = await client('Reference Reader', 12, '2024-01-01T09:00:00+08:00');
    expect(ids((await retention()).due)).toEqual(expect.arrayContaining([a.id, b.id, t.id, r.id]));

    await reading({
      occurred_at: '2026-06-10T10:00:00+08:00',
      querent: { type: 'entity', id: a.id },
    });
    await reading({ occurred_at: '2026-07-20T10:00:00+08:00', mentions: [b.id] });
    const old = await reading({
      occurred_at: '2026-08-20T10:00:00+08:00',
      querent: { type: 'entity', id: t.id },
    });
    await c.ok(c.delete(`/api/readings/${old.reading.id}`)); // a trashed reading does not count
    await reading({
      occurred_at: '2026-09-01T10:00:00+08:00',
      reader: { type: 'entity', id: r.id }, // the reader is not the client's own reading
    });
    // a session counts like any other reading
    const session = await reading({
      occurred_at: '2026-05-01T10:00:00+08:00',
      querent: { type: 'entity', id: a.id },
    });
    await db().exec(
      db().update(readings).set({ kind: 'session' }).where(eq(readings.id, session.reading.id)),
    );

    const after = await retention();
    const row = (id: string) => [...after.due, ...after.upcoming].find((x) => x.entity_id === id);
    expect(row(a.id)).toBeUndefined(); // 2026-06-10 + 12 months: far away
    expect(row(b.id)).toBeUndefined(); // 2026-07-20 + 12 months
    expect(row(t.id)?.due_on).toBe('2025-01-01'); // the trashed reading is ignored
    expect(row(r.id)?.due_on).toBe('2025-01-01');
    expect(ids(after.due)).toEqual(expect.arrayContaining([t.id, r.id]));
  });

  it('answers for the caller only', async () => {
    const mine = await client('Retention Mine', 1, '2020-01-01T09:00:00+08:00');
    const eve = newId();
    await db().exec(
      db()
        .insert(users)
        .values({ id: eve, passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
    );
    await db().exec(db().update(entities).set({ user_id: eve }).where(eq(entities.id, mine.id)));
    const r = await retention();
    expect(JSON.stringify(r)).not.toContain(mine.id);
    expect(JSON.stringify(r)).not.toContain('Retention Mine');
    await db().exec(
      db().update(entities).set({ user_id: owner() }).where(eq(entities.id, mine.id)),
    );
    expect(ids((await retention()).due)).toContain(mine.id);
  });
});

describe('GET /api/entities/:id/audit', () => {
  const stamp = (n: number) => `2026-10-${String(n).padStart(2, '0')}T12:00:00+08:00`;

  it('merges exports, MCP reads, consent, reports, subject exports and retention, newest first', async () => {
    const cl = await client('Audit Client', 12, '2026-10-01T09:00:00+08:00');
    const other = await client('Audit Other', 12, '2026-10-01T09:00:00+08:00');
    const r = await reading({ querent: { type: 'entity', id: cl.id } });
    const user = owner();
    const rec = async (
      id: string,
      ids: string[],
      destination: string,
      at: string,
      readingId?: string,
    ) =>
      await db().exec(
        db()
          .insert(exportRecords)
          .values({
            id,
            user_id: user,
            reading_id: readingId ?? null,
            reading_revision: null,
            entity_ids: ids,
            variant: 'full',
            redaction_profile: 'pseudonymize',
            destination,
            bundle_hash: 'h',
            bytes: 1,
            prompt_ref: null,
            chart_ref: null,
            created_at: at,
          }),
      );
    const event = async (
      action: string,
      at: string,
      target: string | null,
      details: Record<string, unknown>,
      u = user,
    ) =>
      await db().exec(
        db()
          .insert(auditEvents)
          .values({
            id: newId(),
            user_id: u,
            actor: action === 'retention.due' ? 'system' : 'user',
            action,
            target_type: target ? 'entity' : 'retention',
            target_id: target,
            details,
            created_at: at,
          }),
      );
    await rec(newId(), [cl.id, other.id], 'clipboard', stamp(2), r.reading.id);
    await rec(newId(), [cl.id], 'mcp:app-1', stamp(3));
    await rec(newId(), [other.id], 'clipboard', stamp(4)); // another client's export: not here
    await c.ok(c.post(`/api/entities/${cl.id}/consent`, { llm_export: true }), 201);
    const consent = await db().row(
      db().select().from(consentRecords).where(eq(consentRecords.entity_id, cl.id)),
    );
    const reportId = newId();
    await event('report.create', stamp(6), reportId, {
      entity_ids: [cl.id],
      reading_id: r.reading.id,
    });
    await event('report.delete', stamp(7), reportId, {
      entity_ids: [cl.id],
      reading_id: r.reading.id,
    });
    await event('entity.subject_export', stamp(8), cl.id, { readings: 1 });
    await event('retention.due', stamp(9), null, { count: 2, entity_ids: [cl.id, other.id] });
    await event('retention.due', stamp(10), null, { count: 1, entity_ids: [other.id] }); // not this client
    await event('report.create', stamp(11), newId(), { entity_ids: [other.id] });
    const eve = newId();
    await db().exec(
      db()
        .insert(users)
        .values({ id: eve, passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
    );
    await event('entity.subject_export', stamp(12), cl.id, {}, eve); // someone else's row naming this id

    const page = await c.ok<ClientAuditPage>(c.get(`/api/entities/${cl.id}/audit`));
    expect(page.next_cursor).toBeNull();
    // The consent row is made at the frozen clock (2026-10-31), later than every stamped event above.
    expect(page.items.map((i) => [i.kind, i.summary])).toEqual([
      ['consent', 'consent.granted'],
      ['retention', 'retention.due'],
      ['subject_export', 'subject_export.created'],
      ['report', 'report.deleted'],
      ['report', 'report.created'],
      ['mcp', 'mcp.read'],
      ['export', 'export.bundle'],
    ]);
    expect(page.items[0]).toMatchObject({
      actor: 'user',
      ref: { type: 'consent', id: consent?.id },
    });
    expect(page.items[1]).toMatchObject({ actor: 'system', ref: null });
    expect(page.items[4]?.ref).toEqual({ type: 'report', id: reportId });
    expect(page.items[3]?.ref).toEqual({ type: 'reading', id: r.reading.id });
    expect(page.items[5]).toMatchObject({ actor: 'mcp:app-1', ref: null });
    expect(page.items[6]?.ref).toEqual({ type: 'reading', id: r.reading.id });
    // Fixed phrase keys and ids only: nothing the person wrote.
    expect(JSON.stringify(page)).not.toMatch(/Audit Client|Audit Other/);

    // Keyset paging: two at a time, no repeat and no gap.
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let i = 0; i < 10; i++) {
      const q: string = `limit=2${cursor ? `&cursor=${cursor}` : ''}`;
      const p: ClientAuditPage = await c.ok(c.get(`/api/entities/${cl.id}/audit?${q}`));
      expect(p.items.length).toBeLessThanOrEqual(2);
      seen.push(...p.items.map((x) => `${x.at}|${x.summary}`));
      cursor = p.next_cursor;
      if (!cursor) break;
    }
    expect(seen).toEqual(page.items.map((x) => `${x.at}|${x.summary}`));

    // A cursor belongs to its client; limits are validated.
    const first = await c.ok<ClientAuditPage>(c.get(`/api/entities/${cl.id}/audit?limit=1`));
    await problem(
      await c.get(`/api/entities/${other.id}/audit?cursor=${first.next_cursor}`),
      400,
      'BAD_REQUEST',
    );
    await problem(await c.get(`/api/entities/${cl.id}/audit?limit=0`), 422, 'VALIDATION_FAILED');
    await problem(await c.get(`/api/entities/${cl.id}/audit?limit=201`), 422, 'VALIDATION_FAILED');
    // The other client's own timeline holds its rows only.
    const theirs = await c.ok<ClientAuditPage>(c.get(`/api/entities/${other.id}/audit`));
    expect(theirs.items.map((i) => i.summary)).toEqual([
      'report.created',
      'retention.due',
      'retention.due',
      'export.bundle',
      'export.bundle',
    ]);
  });

  it('refuses a non-client (409) and never answers for another user (404, like an unknown id)', async () => {
    const plain = await person('Audit Plain');
    await problem(await c.get(`/api/entities/${plain.id}/audit`), 409, 'NOT_A_CLIENT');
    await problem(
      await s.newClient().get(`/api/entities/${plain.id}/audit`),
      401,
      'UNAUTHENTICATED',
    );
    await problem(await c.get(`/api/entities/${newId()}/audit`), 404, 'NOT_FOUND');

    const mine = await client('Audit Foreign', 12, '2026-10-01T09:00:00+08:00');
    const eve = newId();
    await db().exec(
      db()
        .insert(users)
        .values({ id: eve, passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
    );
    await db().exec(db().update(entities).set({ user_id: eve }).where(eq(entities.id, mine.id)));
    await db().exec(db().update(entities).set({ user_id: eve }).where(eq(entities.id, plain.id)));
    await problem(await c.get(`/api/entities/${mine.id}/audit`), 404, 'NOT_FOUND');
    await problem(await c.get(`/api/entities/${plain.id}/audit`), 404, 'NOT_FOUND'); // not 409: no hint
  });
});

describe('with the real writers (sessions, reports, consent)', () => {
  it('a report made through the API shows in the client timeline and in the subject export', async () => {
    const cl = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Rhea Real', is_client: true }),
      201,
    );
    const session = await reading({
      kind: 'session',
      querent: { type: 'entity', id: cl.id },
      session: {
        duration_min: 45,
        mode: 'online',
        fee: 60,
        currency: 'MYR',
        booking_ref: null,
        client_visible_summary: 'RealSummary for Rhea Real',
      },
    });
    const report = await c.ok<{ id: string }>(
      c.post(`/api/readings/${session.reading.id}/reports`, {
        interpretation_ids: [],
        include_followups: false,
        include_fee: true,
        disclaimer_ids: [],
      }),
      201,
    );
    const page = await c.ok<ClientAuditPage>(c.get(`/api/entities/${cl.id}/audit`));
    expect(page.items.map((i) => i.summary)).toEqual(['report.created']);
    expect(page.items[0]?.ref).toEqual({ type: 'report', id: report.id });
    const zip = unzipSync(
      new Uint8Array(
        await (
          await c.get(`/api/entities/${cl.id}/subject-export`, {
            headers: { 'sec-fetch-site': 'same-origin' },
          })
        ).arrayBuffer(),
      ),
    );
    expect(Object.keys(zip)).toContain(`reports/${report.id}.html`);
    expect(strFromU8(zip[`reports/${report.id}.html`] ?? new Uint8Array())).toContain(
      'RealSummary for Rhea Real',
    );
    expect(Object.keys(zip)).toContain(`readings/${session.reading.id}.md`);
    // and the retention policy of the same client is read from the field B1 writes
    await c.ok(c.patch(`/api/entities/${cl.id}`, { client: { purge_after_months: 1 } }));
    await db().exec(
      db()
        .update(entities)
        .set({ created_at: '2020-01-01T09:00:00+08:00' })
        .where(eq(entities.id, cl.id)),
    );
    await db().exec(
      db()
        .update(readings)
        .set({ deleted_at: '2026-10-31T17:48:00+08:00' })
        .where(eq(readings.id, session.reading.id)),
    ); // the session no longer counts as a reference
    expect(ids((await retention()).due)).toContain(cl.id);
  });
});
