// sqlite-only: raw SQLite handle (sqliteClient)
// MRE trash, saved versions and summary cache (brief D2): the trash and purge (tombstone, counts-only audit, the typed confirmation), save and
// restore of a version with the undo that `before_restore` gives, the revision cap, the summary cache, and the ownership wall on every route
// of the three files. Real server and database; the pack is never read here.
import { Writable } from 'node:stream';
import {
  type CaseSummaryCache,
  type CaseView,
  RECTIFY_ENGINE_VERSION,
  RECTIFY_LIMITS,
  type RouteResponse,
  shortId,
} from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  auditEvents,
  rectificationCaseRevisions,
  rectificationCases,
  tombstones,
  users,
} from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { createLogger } from '../log.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

const BASE = '/api/rectify/cases';
const EVE = 'eve-user-0000';
const MARKER = 'Qzxjvmarker';
const lines: string[] = [];
let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  const sink = new Writable({
    write(chunk, _enc, done) {
      lines.push(String(chunk));
      done();
    },
  });
  s = await testServer({}, { log: createLogger('trace', sink) });
  c = s.client;
  await c.setup();
  await s.ctx.db.exec(
    s.ctx.db
      .insert(users)
      .values({ id: EVE, passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
  );
}, 60_000);
afterAll(() => s.close());

const db = () => s.ctx.db;
const create = (body: object = { title: 'A case' }) => c.ok<CaseView>(c.post(BASE, body), 201);
const get = (id: string) => c.ok<CaseView>(c.get(`${BASE}/${id}`));
const patch = (id: string, body: object) => c.ok<CaseView>(c.patch(`${BASE}/${id}`, body));
const day = (weekday: number) => ({ state: 'answered', value: { kind: 'weekday', weekday } });
const weekdayOf = (v: CaseView) => {
  const a = v.answers.weekday?.value;
  return a?.kind === 'weekday' ? a.weekday : undefined;
};
const revisionsOf = async (id: string) =>
  await db().rows(
    db()
      .select()
      .from(rectificationCaseRevisions)
      .where(eq(rectificationCaseRevisions.case_id, id)),
  );
const listOf = (id: string) =>
  c.ok<RouteResponse<'GET /api/rectify/cases/:id/revisions'>>(c.get(`${BASE}/${id}/revisions`));
const save = (id: string, reason?: string) =>
  c.ok<{ revision: number; reason: string }>(c.post(`${BASE}/${id}/revisions`, { reason }), 201);
async function problem(res: Response, status: number, code: string, finding?: string) {
  const body = (await res.json()) as { code: string; errors?: { code: string }[] };
  expect(res.status).toBe(status);
  expect(body.code).toBe(code);
  if (finding) expect(body.errors?.map((e) => e.code)).toContain(finding);
}
const summary = (over: Partial<CaseSummaryCache> = {}): CaseSummaryCache => ({
  input_hash: 'a'.repeat(64),
  engine_version: RECTIFY_ENGINE_VERSION,
  stage: 'hard',
  runner: 'browser-worker',
  capabilities: [],
  computed_at: '2026-11-12T10:00:00+08:00',
  measure: { total_ms: 3_600_000, windows: 4, days: 3, hours_per_day: 1.5 },
  best: [{ start: 1, end: 2 }],
  conflicts: 0,
  ...over,
});

describe('trash and purge', () => {
  it('moves a case to the trash and back, keeping the first time, and audits each change once', async () => {
    const { id } = await create({ title: 'To the bin' });
    const first = await c.ok<{ id: string; deleted_at: string }>(c.delete(`${BASE}/${id}`));
    expect(first.id).toBe(id);
    expect(first.deleted_at).toBeTruthy();
    s.advance(60_000);
    expect(await c.ok(c.delete(`${BASE}/${id}`))).toEqual(first);
    expect((await get(id)).deleted_at).toBe(first.deleted_at);
    const listed = await c.ok<{ items: { id: string }[] }>(c.get(`${BASE}?deleted=only`));
    expect(listed.items.map((i) => i.id)).toContain(id);
    expect(await c.ok(c.post(`${BASE}/${id}/restore`))).toEqual({ id, deleted_at: null });
    expect(await c.ok(c.post(`${BASE}/${id}/restore`))).toEqual({ id, deleted_at: null });
    expect((await get(id)).deleted_at).toBeNull();
    const actions = (
      await db().rows(db().select().from(auditEvents).where(eq(auditEvents.target_id, id)))
    ).map((a) => [a.action, a.details]);
    expect(actions).toEqual([
      ['rectify.case.create', {}],
      ['rectify.case.delete', {}],
      ['rectify.case.restore', {}],
    ]);
  });

  it('purges only a trashed case, only with the short id typed, and leaves a tombstone and counts', async () => {
    const { id } = await create({
      title: `t ${MARKER}`,
      answers: { weekday: day(2) },
    });
    await patch(id, { notes: `n ${MARKER}`, answers: { weekday: day(3) } });
    await save(id, 'manual');
    const n = (await revisionsOf(id)).length;
    expect(n).toBe(1);

    await problem(
      await c.post(`${BASE}/${id}/purge`, { confirm: shortId(id) }),
      422,
      'VALIDATION_FAILED',
      'CASE_NOT_DELETED',
    );
    await c.ok(c.delete(`${BASE}/${id}`));
    await problem(
      await c.post(`${BASE}/${id}/purge`, { confirm: 'nope' }),
      422,
      'PURGE_CONFIRMATION_MISMATCH',
    );
    expect(await get(id)).toMatchObject({ id });

    const done = await c.ok(
      c.post(`${BASE}/${id}/purge`, { confirm: ` ${shortId(id).toUpperCase()} ` }),
    );
    expect(done).toEqual({ id, purged: { revisions: n } });
    await problem(await c.get(`${BASE}/${id}`), 404, 'NOT_FOUND');
    expect(await revisionsOf(id)).toEqual([]);
    const stone = await db().rows(
      db().select().from(tombstones).where(eq(tombstones.record_id, id)),
    );
    expect(stone.map((t) => t.record_type)).toEqual(['rectification_case']);
    const audit = await db().rows(
      db()
        .select()
        .from(auditEvents)
        .where(and(eq(auditEvents.target_id, id), eq(auditEvents.action, 'rectify.case.purge'))),
    );
    expect(audit.map((a) => a.details)).toEqual([{ revisions: n }]);
    // Nothing of the words is left in any row, and none went into a log line or an audit detail.
    const raw = sqliteClient(db());
    const tables = raw
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
      .all() as { name: string }[];
    const all = tables
      .flatMap(({ name }) => raw.prepare(`SELECT * FROM "${name}"`).all() as object[])
      .map((r) => JSON.stringify(Object.values(r)))
      .join('\n');
    expect(all).not.toContain(MARKER);
    expect(lines.join('')).not.toContain(MARKER);
  });
});

describe('saved versions', () => {
  it('saves a version, lists them newest first without content, and reads one with its snapshot', async () => {
    const { id } = await create({ title: 'Versions', answers: { weekday: day(1) } });
    const a = await save(id, 'manual');
    await patch(id, { answers: { weekday: day(2), extra: day(0) } });
    const b = await save(id, 'leave');
    const dflt = await c.ok<{ reason: string }>(c.post(`${BASE}/${id}/revisions`, {}), 201);
    expect([a, b].map((r) => [r.revision, r.reason])).toEqual([
      [1, 'manual'],
      [2, 'leave'],
    ]);
    expect(dflt.reason).toBe('manual');
    const list = await listOf(id);
    expect(list.items.map((i) => [i.revision, i.reason, i.answer_count])).toEqual([
      [3, 'manual', 2],
      [2, 'leave', 2],
      [1, 'manual', 1],
    ]);
    expect(list.items[0]).not.toHaveProperty('snapshot');
    const one = await c.ok<{ snapshot: CaseView; engine_version: string }>(
      c.get(`${BASE}/${id}/revisions/1`),
    );
    expect(one.engine_version).toBe(RECTIFY_ENGINE_VERSION);
    expect(weekdayOf(one.snapshot)).toBe(1);
    expect((await get(id)).revision).toBe(3);
    await problem(await c.get(`${BASE}/${id}/revisions/99`), 404, 'NOT_FOUND');
    await problem(await c.post(`${BASE}/${id}/revisions/99/restore`), 404, 'NOT_FOUND');
  });

  it('restores a version after saving the current state, so the restore can itself be undone', async () => {
    const { id } = await create({ title: 'Restore', answers: { weekday: day(1) } });
    await save(id, 'manual'); // revision 1 holds weekday 1
    await patch(id, {
      notes: 'kept',
      answers: { weekday: day(5) },
      selection: { start: 1, end: 2, variant: null, selected_at: '2026-11-12T10:00:00+08:00' },
    });
    await c.ok(c.put(`${BASE}/${id}/summary`, summary()));
    expect((await get(id)).summary).not.toBeNull();

    const back = await c.ok<CaseView>(c.post(`${BASE}/${id}/revisions/1/restore`));
    expect(weekdayOf(back)).toBe(1);
    expect(back).toMatchObject({ selection: null, summary: null, input_hash: null, revision: 2 });
    expect(back.notes).toBe('kept'); // notes are not part of a version
    const kept = await c.ok<{ reason: string; snapshot: CaseView }>(
      c.get(`${BASE}/${id}/revisions/2`),
    );
    expect(kept.reason).toBe('before_restore');
    expect(weekdayOf(kept.snapshot)).toBe(5);

    const undone = await c.ok<CaseView>(c.post(`${BASE}/${id}/revisions/2/restore`));
    expect(weekdayOf(undone)).toBe(5);
    expect(undone.selection).not.toBeNull();
    expect((await listOf(id)).items.map((i) => i.reason)).toEqual([
      'before_restore',
      'before_restore',
      'manual',
    ]);
  });

  it('keeps the newest revisions at the cap and drops the oldest leave version first', async () => {
    const { id } = await create({ title: 'Cap' });
    const cap = RECTIFY_LIMITS.max_revisions_per_case;
    const row = await db().row(
      db().select().from(rectificationCases).where(eq(rectificationCases.id, id)),
    );
    if (!row) throw new Error('no case');
    const snapshot = {
      answers: row.answers,
      settings: row.settings,
      packs: row.packs,
      engine_version: row.engine_version,
      selection: null,
    };
    // Revision 1 is a manual one and the oldest; 2..cap-1... are leave versions, written straight to the table.
    for (let revision = 1; revision < cap; revision++)
      await db().exec(
        db()
          .insert(rectificationCaseRevisions)
          .values({
            id: `0192f3b2-7c4e-7a10-8f3d-${String(revision).padStart(12, '0')}`,
            case_id: id,
            revision,
            snapshot,
            reason: revision === 1 ? 'manual' : 'leave',
            created_at: row.created_at,
          }),
      );
    await db().exec(
      db()
        .update(rectificationCases)
        .set({ revision: cap - 1 })
        .where(eq(rectificationCases.id, id)),
    );

    expect((await save(id, 'manual')).revision).toBe(cap);
    expect(await revisionsOf(id)).toHaveLength(cap);
    expect((await save(id, 'leave')).revision).toBe(cap + 1);
    const numbers = (await revisionsOf(id)).map((r) => r.revision);
    expect(numbers).toHaveLength(cap);
    expect(numbers).toContain(1); // the manual one outlives the oldest leave version
    expect(numbers).not.toContain(2);
    expect(numbers).toContain(cap + 1);
  });
});

describe('summary cache', () => {
  it('stores a summary of this engine version with its input hash', async () => {
    const { id, updated_at } = await create({ title: 'Cache' });
    const put = await c.ok(c.put(`${BASE}/${id}/summary`, summary()));
    expect(put).toEqual({ updated_at });
    const v = await get(id);
    expect(v.summary).toEqual(summary());
    expect(v.input_hash).toBe('a'.repeat(64));
    expect(v.stale).toEqual([]);
    expect(v.updated_at).toBe(updated_at);
  });

  it('refuses a summary from another engine version, an unknown field and a trashed case', async () => {
    const { id } = await create({ title: 'Stale cache' });
    await problem(
      await c.put(`${BASE}/${id}/summary`, summary({ engine_version: '0.0.1' })),
      422,
      'VALIDATION_FAILED',
      'SUMMARY_STALE',
    );
    await problem(
      await c.put(`${BASE}/${id}/summary`, { ...summary(), extra: 1 }),
      422,
      'VALIDATION_FAILED',
    );
    expect((await get(id)).summary).toBeNull();
    await c.ok(c.delete(`${BASE}/${id}`));
    await problem(await c.put(`${BASE}/${id}/summary`, summary()), 404, 'NOT_FOUND');
  });
});

describe('ownership', () => {
  it('answers 404 on every route of the three files for a case of another user', async () => {
    const { id } = await create({ title: 'Eves now' });
    const rev = await save(id, 'manual');
    await c.ok(c.delete(`${BASE}/${id}`)); // trashed, so purge reaches its confirmation check
    await db().exec(
      db().update(rectificationCases).set({ user_id: EVE }).where(eq(rectificationCases.id, id)),
    );
    const calls: [string, Promise<Response>][] = [
      ['delete', c.delete(`${BASE}/${id}`)],
      ['restore', c.post(`${BASE}/${id}/restore`)],
      ['purge', c.post(`${BASE}/${id}/purge`, { confirm: shortId(id) })],
      ['list', c.get(`${BASE}/${id}/revisions`)],
      ['save', c.post(`${BASE}/${id}/revisions`, {})],
      ['one', c.get(`${BASE}/${id}/revisions/${rev.revision}`)],
      ['restore version', c.post(`${BASE}/${id}/revisions/${rev.revision}/restore`)],
      ['summary', c.put(`${BASE}/${id}/summary`, summary())],
    ];
    for (const [, res] of calls) await problem(await res, 404, 'NOT_FOUND');
    const still = await db().row(
      db().select().from(rectificationCases).where(eq(rectificationCases.id, id)),
    );
    expect(still?.deleted_at).not.toBeNull();
    expect(still?.summary).toBeNull();
    expect(await revisionsOf(id)).toHaveLength(1);
    expect(
      await db().rows(db().select().from(tombstones).where(eq(tombstones.record_id, id))),
    ).toEqual([]);
  });

  it('refuses an edit of a trashed case (save, restore a version, summary) but lets it be read', async () => {
    const { id } = await create({ title: 'In the bin' });
    const rev = await save(id, 'manual');
    await c.ok(c.delete(`${BASE}/${id}`));
    expect((await listOf(id)).items).toHaveLength(1);
    await c.ok(c.get(`${BASE}/${id}/revisions/${rev.revision}`));
    await problem(await c.post(`${BASE}/${id}/revisions`, {}), 404, 'NOT_FOUND');
    await problem(
      await c.post(`${BASE}/${id}/revisions/${rev.revision}/restore`),
      404,
      'NOT_FOUND',
    );
    expect(await revisionsOf(id)).toHaveLength(1);
  });
});
