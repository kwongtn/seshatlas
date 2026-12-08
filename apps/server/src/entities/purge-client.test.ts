// sqlite-only: raw SQLite handle (sqliteClient)
// Purging a client (M9, D10; docs/handoffs/m9-contracts.md section 9): every report of the client goes, whatever the
// scrub says; the text of its sessions is rewritten like the question and notes of any reading (only while the scrub is
// on); the tombstone and the audit row stay; and no string of the client is left in the database file or its WAL.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type EntityPurgePreview,
  type EntityPurgeResult,
  type EntityView,
  newId,
  type ReadingDetail,
  type ReportContent,
  shortId,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { encryptField } from '../auth/field-crypto.js';
import { auditEvents, entities, readings, reports, tombstones } from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

const M = 'Qzxjvclient'; // trigram `zxj` appears nowhere else
const KEY = Buffer.alloc(32, 7);
const ALL = { mentions: true, plain_names: true };
const NONE = { mentions: false, plain_names: false };
let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer({ SESHATLAS_FIELD_KEY: KEY.toString('base64') });
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const db = () => s.ctx.db;
const owner = () => sqliteClient(db()).prepare('SELECT id FROM users').pluck().get() as string;
const content = (name: string): ReportContent => ({
  title: `Report for ${name}`,
  created_at: '2026-10-31T17:48:00+08:00',
  practitioner_name: null,
  client: { name },
  session: {
    occurred_at: '2026-10-31T17:48:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    duration_min: 50,
    mode: 'online',
  },
  spread: null,
  summary: `${name} should rest`,
  interpretations: [],
  disclaimers: [],
});

/** A client, a session of it and a report of that session, as slices B1 and B2 write them. */
async function clientWithSession(name: string, summary: string, booking: string) {
  const e = await c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name, aliases: [`${name}y`], is_client: true }),
    201,
  );
  await db().exec(
    db()
      .update(entities)
      .set({
        client: {
          contact: encryptField(KEY, `${name}@contact.example`),
          preferred_language: null,
          intake_notes: `intake of ${name}`,
          referral_source: null,
          purge_after_months: 12,
        },
      })
      .where(eq(entities.id, e.id)),
  );
  const r = await c.ok<ReadingDetail>(
    c.post(
      '/api/readings',
      threeCard({ querent: { type: 'entity', id: e.id }, question: `Will ${name} stay?` }),
    ),
    201,
  );
  await db().exec(
    db()
      .update(readings)
      .set({
        kind: 'session',
        session: {
          duration_min: 50,
          mode: 'online',
          fee: 50,
          currency: 'MYR',
          booking_ref: booking,
          client_visible_summary: summary,
        },
      })
      .where(eq(readings.id, r.reading.id)),
  );
  const reportId = newId();
  await db().exec(
    db()
      .insert(reports)
      .values({
        id: reportId,
        user_id: owner(),
        reading_id: r.reading.id,
        entity_id: e.id,
        template_version: 1,
        title: `Report for ${name}`,
        content: content(name),
        created_at: '2026-10-31T17:48:00+08:00',
        deleted_at: null,
      }),
  );
  // What B2 writes next to the row: ids only.
  await db().exec(
    db()
      .insert(auditEvents)
      .values({
        id: newId(),
        user_id: owner(),
        actor: 'user',
        action: 'report.create',
        target_type: 'report',
        target_id: reportId,
        details: { entity_ids: [e.id], reading_id: r.reading.id },
        created_at: '2026-10-31T17:48:00+08:00',
      }),
  );
  return { e, r, reportId };
}
const reportsOf = async (entityId: string) =>
  await db().rows(db().select().from(reports).where(eq(reports.entity_id, entityId)));
const sessionOf = async (readingId: string) =>
  (
    await db().row(
      db().select({ s: readings.session }).from(readings).where(eq(readings.id, readingId)),
    )
  )?.s;
const purge = (e: EntityView, replace_with: string, scrub: typeof ALL) =>
  c.post(`/api/entities/${e.id}/purge`, { confirm: shortId(e.id), replace_with, scrub });

/** Every value of every table, as text. */
function rows(): string {
  const raw = sqliteClient(db());
  const names = raw
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
    .all() as { name: string }[];
  return names
    .flatMap(({ name }) => raw.prepare(`SELECT * FROM "${name}"`).all() as object[])
    .map((r) => Object.values(r).map((v) => (Buffer.isBuffer(v) ? v.toString('latin1') : v)))
    .join('\n');
}

describe('purging a client', () => {
  it('deletes its reports, rewrites its sessions, keeps the tombstone and the audit, and leaves no byte of it', async () => {
    const keeper = await clientWithSession('Keeper Kim', 'Kim should keep going', 'ref-keep');
    const gone = await clientWithSession(`${M} Lin`, `${M} Lin should rest`, `ref ${M} Lin 77`);
    expect(rows()).toContain(M);
    await c.ok(c.delete(`/api/entities/${gone.e.id}`));

    const dry = await c.ok<EntityPurgePreview>(
      c.post(`/api/entities/${gone.e.id}/purge-preview`, { scrub: ALL }),
    );
    expect(dry.removed.reports).toBe(1);
    expect(dry.changes.readings).toBe(1);
    expect(await reportsOf(gone.e.id)).toHaveLength(1); // a preview writes nothing

    const done = await c.ok<EntityPurgeResult>(purge(gone.e, 'placeholder', ALL));
    const p = done.replaced_with;
    expect(done.purged.reports).toBe(1);
    expect(done.changed).toEqual(dry.changes);

    // The reports of the client are gone; the other client's report is not.
    expect(await reportsOf(gone.e.id)).toEqual([]);
    expect(await reportsOf(keeper.e.id)).toHaveLength(1);
    // The session text carries the placeholder where the name was; the rest of the session is as it was.
    expect(await sessionOf(gone.r.reading.id)).toEqual({
      duration_min: 50,
      mode: 'online',
      fee: 50,
      currency: 'MYR',
      booking_ref: `ref ${p} 77`,
      client_visible_summary: `${p} should rest`,
    });
    expect((await sessionOf(keeper.r.reading.id))?.client_visible_summary).toBe(
      'Kim should keep going',
    );

    // No string of the client in any row, in the database file, its WAL or a snapshot.
    expect(rows().toLowerCase()).not.toContain(M.toLowerCase());
    const file = join(s.dir, 'db.sqlite');
    for (const f of [file, `${file}-wal`])
      expect((await readFile(f).catch(() => Buffer.alloc(0))).includes('zxj'), f).toBe(false);
    const snap = join(s.dir, 'snapshot-client.sqlite');
    sqliteClient(db()).prepare('VACUUM INTO ?').run(snap);
    expect((await readFile(snap)).includes('zxj')).toBe(false);
    // The ciphertext of the contact went with the row.
    expect(await db().rows(db().select().from(entities).where(eq(entities.id, gone.e.id)))).toEqual(
      [],
    );

    // The tombstone and the audit row stay: counts and the two choices, no name.
    expect(
      await db().row(
        db()
          .select({ t: tombstones.record_type })
          .from(tombstones)
          .where(eq(tombstones.record_id, gone.e.id)),
      ),
    ).toEqual({ t: 'entity' });
    const audit = await db().rows(
      db().select().from(auditEvents).where(eq(auditEvents.action, 'entity.purge')),
    );
    expect(audit.filter((a) => a.target_id === gone.e.id)).toHaveLength(1);
    expect(audit.find((a) => a.target_id === gone.e.id)?.details).toMatchObject({
      reports: 1,
      replace_with: 'placeholder',
      scrub: ALL,
    });
    expect(JSON.stringify(audit)).not.toContain(M);
    // report.create stays too (ids only).
    expect(
      await db().rows(
        db().select().from(auditEvents).where(eq(auditEvents.target_id, gone.reportId)),
      ),
    ).toHaveLength(1);
  }, 60_000);

  it('deletes the reports even with the scrub off, and then leaves the session text as the person wrote it', async () => {
    const lena = await clientWithSession('Lena Plain', 'Lena should rest', 'ref-lena');
    await c.ok(c.delete(`/api/entities/${lena.e.id}`));
    const dry = await c.ok<EntityPurgePreview>(
      c.post(`/api/entities/${lena.e.id}/purge-preview`, { scrub: NONE }),
    );
    expect(dry.removed.reports).toBe(1);
    const done = await c.ok<EntityPurgeResult>(purge(lena.e, 'anonymous', NONE));
    expect(done.purged.reports).toBe(1);
    expect(await reportsOf(lena.e.id)).toEqual([]);
    // The existing rule: reading text is rewritten only when the person asked for the scrub. The session is reading text.
    expect((await sessionOf(lena.r.reading.id))?.client_visible_summary).toBe('Lena should rest');
    const after = await c.ok<ReadingDetail>(c.get(`/api/readings/${lena.r.reading.id}`));
    expect(after.reading.querent).toEqual({ type: 'anonymous', label: 'anonymous' });
  }, 60_000);

  it('counts a client without reports as zero', async () => {
    const e = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'No Reports Nia', is_client: true }),
      201,
    );
    await c.ok(c.delete(`/api/entities/${e.id}`));
    const dry = await c.ok<EntityPurgePreview>(
      c.post(`/api/entities/${e.id}/purge-preview`, { scrub: NONE }),
    );
    expect(dry.removed.reports).toBe(0);
    expect((await c.ok<EntityPurgeResult>(purge(e, 'anonymous', NONE))).purged.reports).toBe(0);
  });
});
