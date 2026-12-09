// M11.0 check-then-write races of the professional area (T2-F; c3 H-H3-10, H-H3-11, review F). Before M11 a report was built from
// many reads and inserted in one synchronous stretch; now every read is an await, so a purge that lands between the reads
// and the insert leaves the purged person's name (or a whole orphan report) in a frozen report. The purge only rewrites text,
// so a "still live" re-check is not enough: the reads that build the report run in the same transaction as the insert.
// The hook runs a competing request at the first `db.tx` the request under test opens, before it takes the gate: that is
// "between the reads and the insert" on the old code, and "just before the whole transaction" on the new one.
import type { ReadingDetail, ReportView } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { auditEvents, reports } from '../db/schema.js';
import { type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
beforeAll(async () => {
  s = await testServer();
  const c = s.client;
  await c.setup();
  const {
    ics_feed_url: _feed,
    providers: _providers,
    updated_at: _at,
    ...doc
  } = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  await c.ok(
    c.put('/api/settings', {
      ...doc,
      professional: { enabled: true, practitioner_name: null, disclaimers: [] },
    }),
  );
}, 60_000);
afterAll(() => s.close());

const NAME = 'Qzxjvmom Lina';
const short = (id: string) => id.slice(0, 8).toLowerCase();
const ASK = { include_followups: false, include_fee: false, disclaimer_ids: [] as string[] };

/** A client with a session that names `mom` in its summary and in an accepted interpretation. */
async function scene(label: string) {
  const c = s.client;
  const mom = await c.ok<{ id: string }>(
    c.post('/api/entities', { type: 'person', name: `${NAME} ${label}`, aliases: [] }),
    201,
  );
  const client = await c.ok<{ id: string }>(
    c.post('/api/entities', { type: 'person', name: `Yara Client ${label}`, is_client: true }),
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
            client_visible_summary: `We talked about ${NAME} ${label}`,
          },
        }),
      ),
      201,
    )
  ).reading.id;
  const interp = (
    await c.ok<{ interpretation: { id: string } }>(
      c.post(`/api/readings/${session}/interpretations`, {
        channel: 'manual',
        body_markdown: `Look after ${NAME} ${label} too`,
      }),
      201,
    )
  ).interpretation.id;
  return { mom, client, session, interp };
}

/** Runs `before` once, at the first `db.tx` that is called (before it takes the gate), then lets the real one go on. */
function atFirstTx(before: () => Promise<void>) {
  const real = s.ctx.db.tx.bind(s.ctx.db);
  let fired = false;
  const spy = vi.spyOn(s.ctx.db, 'tx').mockImplementation(async (fn) => {
    if (!fired) {
      fired = true;
      await before();
    }
    return real(fn);
  });
  return { fired: () => fired, restore: () => spy.mockRestore() };
}

const reportsOf = (where: ReturnType<typeof eq>) =>
  s.ctx.db.rows(s.ctx.db.select().from(reports).where(where));
const purgeEntity = (id: string, replace_with: 'placeholder' | 'anonymous', scrub: boolean) =>
  s.client.post(`/api/entities/${id}/purge`, {
    confirm: short(id),
    replace_with,
    scrub: { mentions: scrub, plain_names: scrub },
  });

describe('H-H3-10: creating a report while a purge lands', () => {
  it('P1: a person the report names is purged first: the report is built from the scrubbed text', async () => {
    const c = s.client;
    const a = await scene('A');
    await c.ok(c.delete(`/api/entities/${a.mom.id}`));
    let purged = 0;
    const hook = atFirstTx(async () => {
      purged = (await purgeEntity(a.mom.id, 'placeholder', true)).status;
    });
    const res = await c.post(`/api/readings/${a.session}/reports`, {
      ...ASK,
      interpretation_ids: [a.interp],
    });
    hook.restore();
    expect(hook.fired()).toBe(true);
    expect(purged).toBe(200);
    expect(res.status).toBe(201);
    const rows = await reportsOf(eq(reports.reading_id, a.session));
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows[0]?.content)).not.toContain(NAME);
  });

  it('P1b: a person the report names is purged after the report was made: the purge scrubs the report too', async () => {
    const c = s.client;
    const a = await scene('B');
    await c.ok(c.delete(`/api/entities/${a.mom.id}`));
    let made = 0;
    // The report lands between the purge's plan and its transaction: only a purge that reads its plan inside its own
    // transaction (T2-B1, H-H4a-01) sees it.
    const hook = atFirstTx(async () => {
      made = (
        await c.post(`/api/readings/${a.session}/reports`, {
          ...ASK,
          interpretation_ids: [a.interp],
        })
      ).status;
    });
    const purged = await purgeEntity(a.mom.id, 'placeholder', true);
    hook.restore();
    expect(hook.fired()).toBe(true);
    expect(made).toBe(201);
    expect(purged.status).toBe(200);
    const rows = await reportsOf(eq(reports.reading_id, a.session));
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows[0]?.content)).not.toContain(NAME);
  });

  it('P2: the client is purged first: no report is made, and no orphan report with the client name is left', async () => {
    const c = s.client;
    const b = await scene('C');
    let purged = 0;
    const hook = atFirstTx(async () => {
      await c.ok(c.delete(`/api/entities/${b.client.id}`));
      purged = (await purgeEntity(b.client.id, 'anonymous', false)).status;
    });
    const res = await c.post(`/api/readings/${b.session}/reports`, {
      ...ASK,
      interpretation_ids: [b.interp],
    });
    hook.restore();
    expect(hook.fired()).toBe(true);
    expect(purged).toBe(200);
    expect(res.status).toBe(422);
    expect(((await res.json()) as { code: string }).code).toBe('SESSION_CLIENT_REQUIRED');
    expect(await reportsOf(eq(reports.entity_id, b.client.id))).toEqual([]);
    expect(await reportsOf(eq(reports.reading_id, b.session))).toEqual([]);
  });

  it('P2b: the reading is purged first: the answer is a 404, not a database error', async () => {
    const c = s.client;
    const d = await scene('D');
    let purged = 0;
    const hook = atFirstTx(async () => {
      await c.ok(c.delete(`/api/readings/${d.session}`));
      purged = (await c.post(`/api/readings/${d.session}/purge`, { confirm: short(d.session) }))
        .status;
    });
    const res = await c.post(`/api/readings/${d.session}/reports`, {
      ...ASK,
      interpretation_ids: [d.interp],
    });
    hook.restore();
    expect(hook.fired()).toBe(true);
    expect(purged).toBe(200);
    expect(res.status).toBe(404);
    expect(await reportsOf(eq(reports.reading_id, d.session))).toEqual([]);
  });

  it('a report made with no purge about is unchanged: 201, one row, the same view back', async () => {
    const c = s.client;
    const e = await scene('E');
    const made = await c.ok<ReportView>(
      c.post(`/api/readings/${e.session}/reports`, { ...ASK, interpretation_ids: [e.interp] }),
      201,
    );
    expect(made.entity_id).toBe(e.client.id);
    expect(made.content.client.name).toBe('Yara Client E');
    const rows = await reportsOf(eq(reports.reading_id, e.session));
    expect(rows.map((r) => r.id)).toEqual([made.id]);
  });
});

describe('H-H3-11: deleting one report from several requests at once', () => {
  it('started together, one DELETE wins (200) and the others are 404, with one audit row', async () => {
    const c = s.client;
    const f = await scene('F');
    const made = await c.ok<ReportView>(
      c.post(`/api/readings/${f.session}/reports`, { ...ASK, interpretation_ids: [f.interp] }),
      201,
    );
    const answers = await Promise.all(
      Array.from({ length: 8 }, () => c.delete(`/api/reports/${made.id}`)),
    );
    expect(answers.map((r) => r.status).sort()).toEqual([200, 404, 404, 404, 404, 404, 404, 404]);
    expect(await reportsOf(eq(reports.id, made.id))).toEqual([]);
    const audited = await s.ctx.db.rows(
      s.ctx.db
        .select()
        .from(auditEvents)
        .where(and(eq(auditEvents.action, 'report.delete'), eq(auditEvents.target_id, made.id))),
    );
    expect(audited).toHaveLength(1);
  });
});
