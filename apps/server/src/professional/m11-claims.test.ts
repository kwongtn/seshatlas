// M11.0 check-then-write races of the professional area (T2-F; c3 H-H3-10, H-H3-11, H-H3-07, review F). Before M11 a report was built from
// many reads and inserted in one synchronous stretch; now every read is an await, so a purge that lands between the reads
// and the insert leaves the purged person's name (or a whole orphan report) in a frozen report. The purge only rewrites text,
// so a "still live" re-check is not enough: the reads that build the report run in the same transaction as the insert.
// The hook runs a competing request at the first `db.tx` the request under test opens, before it takes the gate: that is
// "between the reads and the insert" on the old code, and "just before the whole transaction" on the new one.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { ReadingDetail, ReportView } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { probeTx } from '../db/fixtures-tx.js';
import { auditEvents, entities, reports } from '../db/schema.js';
import { type TestServer, testServer, threeCard } from '../test/harness.js';

// The subject export reads the client's own rows, then `people` (who keeps a name), then `aliasesOf` for them, then the
// readings. The second `aliasesOf` of an armed export is the point just after its `people` read.
const hook = vi.hoisted(() => ({
  armed: false,
  calls: 0,
  at: undefined as undefined | (() => Promise<void>),
}));
vi.mock('../entities/store.js', async (original) => {
  const real = await original<typeof import('../entities/store.js')>();
  return {
    ...real,
    aliasesOf: async (...a: Parameters<typeof real.aliasesOf>) => {
      const out = await real.aliasesOf(...a);
      if (hook.armed && ++hook.calls === 2) {
        hook.armed = false;
        await hook.at?.();
      }
      return out;
    },
  };
});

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
  const spy = vi.spyOn(s.ctx.db, 'tx').mockImplementation(async (fn, opts) => {
    if (!fired) {
      fired = true;
      await before();
    }
    return real(fn, opts);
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

describe('H-H3-07: the subject export is one snapshot', () => {
  const STRANGER = 'Zed Zane';

  it('a person and a reading that names them, both made after the export read its people, are not in the zip by name', async () => {
    const c = s.client;
    const client = await c.ok<{ id: string }>(
      c.post('/api/entities', { type: 'person', name: 'Clara Zq', is_client: true }),
      201,
    );
    const asked = (question: string) =>
      c.post('/api/readings', threeCard({ querent: { type: 'entity', id: client.id }, question }));
    await c.ok(asked('A quiet question'), 201);
    // Competing writes: the person first, then a reading of the client that names them (as typed text).
    const compete = async () => {
      await c.ok(c.post('/api/entities', { type: 'person', name: STRANGER }), 201);
      await c.ok(asked(`Does ${STRANGER} care?`), 201);
    };
    // A request started inside a transaction body inherits it (and would join it): start the competitor in the context of
    // the test instead, where it waits for the gate like any other request.
    const outside = AsyncLocalStorage.snapshot();
    const real = s.ctx.db.tx.bind(s.ctx.db);
    let open = 0;
    const spy = vi.spyOn(s.ctx.db, 'tx').mockImplementation(async (fn, opts) =>
      real(async (tx) => {
        open++;
        try {
          return await fn(tx);
        } finally {
          open--;
        }
      }, opts),
    );
    let fired = false;
    let landed = false;
    let later: Promise<unknown> = Promise.resolve();
    hook.calls = 0;
    hook.at = async () => {
      fired = true;
      // With no transaction open the writes land in the window and are done before the export goes on. With one open
      // (the fix) they cannot start before it ends, so they are started and awaited after the export.
      if (open) later = outside(compete).catch((e: unknown) => e);
      else {
        await compete();
        landed = true;
      }
    };
    hook.armed = true;
    const res = await c.get(`/api/entities/${client.id}/subject-export`);
    hook.armed = false;
    spy.mockRestore();
    expect(fired).toBe(true);
    expect(res.status).toBe(200);
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    const text = Object.entries(files)
      .filter(([name]) => !name.startsWith('attachments/'))
      .map(([, bytes]) => strFromU8(bytes))
      .join('\n');
    expect(await later).toBeUndefined();
    // Serial order: the export before the two writes (no name, one reading), or after them (the name replaced).
    expect(
      text,
      landed ? 'the writes landed inside the export' : 'the export ran first',
    ).not.toContain(STRANGER);
    const readingFiles = Object.keys(files).filter(
      (n) => n.startsWith('readings/') && n.endsWith('.md'),
    );
    expect(readingFiles).toHaveLength(landed ? 2 : 1);
    // Whichever way, both writes are in the diary now.
    const people = await s.ctx.db.rows(
      s.ctx.db.select({ name: entities.name }).from(entities).where(eq(entities.name, STRANGER)),
    );
    expect(people).toHaveLength(1);
  });
});

describe('the subject export reads in one read-only transaction (ADR-0149)', () => {
  it('a write on its transaction is refused as TX_READ_ONLY, and the export still answers', async () => {
    const c = s.client;
    const client = await c.ok<{ id: string }>(
      c.post('/api/entities', { type: 'person', name: 'Read Only Client', is_client: true }),
      201,
    );
    const probe = probeTx(s.ctx.db);
    let status = 0;
    try {
      status = (await c.get(`/api/entities/${client.id}/subject-export`)).status;
    } finally {
      probe.release();
    }
    expect(status).toBe(200);
    expect(probe.seen).toHaveLength(1); // the export reads in one transaction, and the probe ran on it
    expect(probe.seen[0]?.refused).toMatchObject({ kind: 'misuse', code: 'TX_READ_ONLY' });
  });
});
