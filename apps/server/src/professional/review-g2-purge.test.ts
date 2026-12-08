// sqlite-only: raw SQLite handle (sqliteClient)
// M9 security review (slice G2), finding G1: purging a person must not leave their name in the M9 text that sits
// outside readings: another client's intake notes, referral source and frozen reports. The check is a byte scan of
// the database file, its WAL and a snapshot, like the D1 test, with every row written through the real routes.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type CreatedInterpretation,
  type EntityPurgePreview,
  type EntityPurgeResult,
  type EntityView,
  type ReadingDetail,
  type ReportView,
  type Settings,
  shortId,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { entities, reports } from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

// Two names with the trigram `zxj`, which appears nowhere else in the database.
const NAME_A = 'Qzxjvmom Lina';
const NAME_B = 'Qzxjvmom Linb';
const KEY = Buffer.alloc(32, 9).toString('base64');
const ALL = { mentions: true, plain_names: true };
const NONE = { mentions: false, plain_names: false };
let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer({ SESHATLAS_FIELD_KEY: KEY });
  c = s.client;
  await c.setup();
  const {
    ics_feed_url: _f,
    providers: _p,
    updated_at: _u,
    ...doc
  } = await c.ok<Settings>(c.get('/api/settings'));
  await c.ok(
    c.put('/api/settings', {
      ...doc,
      professional: { enabled: true, practitioner_name: null, disclaimers: [] },
    }),
  );
}, 60_000);
afterAll(() => s.close());

/** The person to purge, a client who names them in every M9 text, and a frozen report of that client. */
async function scene(name: string, who: string) {
  const mom = await c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name, aliases: [] }),
    201,
  );
  const client = await c.ok<EntityView>(
    c.post('/api/entities', {
      type: 'person',
      name: `Yara Client ${who}`,
      is_client: true,
      client: {
        contact: 'yara@example.org',
        intake_notes: `Her mother ${name} is ill`,
        referral_source: `Sent by ${name}`,
        purge_after_months: 12,
      },
    }),
    201,
  );
  const session = (
    await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({
          kind: 'session',
          querent: { type: 'entity', id: client.id },
          question: 'How is the family?',
          session: {
            duration_min: 50,
            mode: 'online',
            fee: null,
            currency: null,
            booking_ref: null,
            client_visible_summary: `We talked about ${name}`,
          },
        }),
      ),
      201,
    )
  ).reading.id;
  const interpretation = (
    await c.ok<CreatedInterpretation>(
      c.post(`/api/readings/${session}/interpretations`, {
        channel: 'manual',
        body_markdown: `Look after ${name} too`,
      }),
      201,
    )
  ).interpretation.id;
  const report = await c.ok<ReportView>(
    c.post(`/api/readings/${session}/reports`, {
      interpretation_ids: [interpretation],
      include_followups: false,
      include_fee: false,
      disclaimer_ids: [],
    }),
    201,
  );
  return { mom, client, session, report };
}

const db = () => s.ctx.db;
const purge = (e: EntityView, replace_with: string, scrub: typeof ALL) =>
  c.post(`/api/entities/${e.id}/purge`, { confirm: shortId(e.id), replace_with, scrub });
const stored = async (id: string) =>
  (await db().row(db().select({ c: entities.client }).from(entities).where(eq(entities.id, id))))
    ?.c;
const frozen = async (id: string) =>
  (await db().row(db().select({ c: reports.content }).from(reports).where(eq(reports.id, id))))?.c;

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

describe('G1: purging a person scrubs the M9 text of other clients', () => {
  it('rewrites intake notes, the referral source and the frozen reports of another client, and leaves no byte', async () => {
    const a = await scene(NAME_A, 'A');
    expect(rows()).toContain('zxj');
    await c.ok(c.delete(`/api/entities/${a.mom.id}`));
    const dry = await c.ok<EntityPurgePreview>(
      c.post(`/api/entities/${a.mom.id}/purge-preview`, { scrub: ALL }),
    );
    // the preview counts the report it will rewrite (nothing is written by a preview)
    expect(dry.changes.reports).toBe(1);
    expect(JSON.stringify(await frozen(a.report.id))).toContain(NAME_A);

    const done = await c.ok<EntityPurgeResult>(purge(a.mom, 'placeholder', ALL));
    const p = done.replaced_with;
    expect(done.changed.reports).toBe(1);

    // intake notes and referral source of the OTHER client: rewritten; contact (ciphertext) and the rest untouched
    const k = await stored(a.client.id);
    expect(k?.intake_notes).toBe(`Her mother ${p} is ill`);
    expect(k?.referral_source).toBe(`Sent by ${p}`);
    expect(k?.contact?.startsWith('enc:v1:')).toBe(true);
    expect(k?.purge_after_months).toBe(12);
    // the frozen report of the other client: title (the client's own name stays), summary and interpretation
    const r = await frozen(a.report.id);
    expect(r?.summary).toBe(`We talked about ${p}`);
    expect(r?.interpretations[0]?.body).toBe(`Look after ${p} too`);
    expect(r?.client.name).toBe('Yara Client A');
    // and no byte of the name in any row, the database file, its WAL or a snapshot
    expect(rows().toLowerCase()).not.toContain('zxj');
    const file = join(s.dir, 'db.sqlite');
    for (const f of [file, `${file}-wal`])
      expect((await readFile(f).catch(() => Buffer.alloc(0))).includes('zxj'), f).toBe(false);
    const snap = join(s.dir, 'snapshot-g1.sqlite');
    sqliteClient(db()).prepare('VACUUM INTO ?').run(snap);
    expect((await readFile(snap)).includes('zxj')).toBe(false);
  }, 60_000);

  it('leaves the text as the person wrote it when the scrub is off (the existing rule), and keeps every report', async () => {
    const b = await scene(NAME_B, 'B');
    await c.ok(c.delete(`/api/entities/${b.mom.id}`));
    const dry = await c.ok<EntityPurgePreview>(
      c.post(`/api/entities/${b.mom.id}/purge-preview`, { scrub: NONE }),
    );
    expect(dry.changes.reports).toBeUndefined();
    const done = await c.ok<EntityPurgeResult>(purge(b.mom, 'anonymous', NONE));
    expect(done.changed.reports).toBeUndefined();
    expect((await stored(b.client.id))?.intake_notes).toBe(`Her mother ${NAME_B} is ill`);
    expect((await frozen(b.report.id))?.summary).toBe(`We talked about ${NAME_B}`);
    expect(
      await db().rows(db().select().from(reports).where(eq(reports.id, b.report.id))),
    ).toHaveLength(1);
  }, 60_000);
});
