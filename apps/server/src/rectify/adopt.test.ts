// MRE Adopt and its undo (brief A2, ADR-0108): the birth time is written only inside the window, never over a documented value without the typed
// confirm, with provenance, and the previous birth comes back on undo. Real server and database; the pack is faked as in cases.test.ts.
import { Writable } from 'node:stream';
import {
  type AdoptResult,
  type CaseView,
  type EntityBirth,
  type EntityView,
  shortId,
  toOffsetTimestamp,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  auditEvents,
  entities,
  rectificationCaseRevisions,
  rectificationCases,
  users,
} from '../db/schema.js';
import { entityRow } from '../entities/store.js';
import { audit } from '../jobs/audit.js';
import { createLogger } from '../log.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { instanceTz } from '../time.js';

vi.mock('./pack.js', async (orig) => ({
  ...(await orig<typeof import('./pack.js')>()),
  loadQuestionPack: () => null,
  currentPackHash: () => null,
}));
vi.mock('./pack-choice.js', () => ({ activePackRef: () => null }));
vi.mock('../jobs/audit.js', async (orig) => {
  const m = await orig<typeof import('../jobs/audit.js')>();
  return { ...m, audit: vi.fn(m.audit) };
});

const lines: string[] = [];
let s: TestServer;
let c: TestClient;
const EVE = 'eve-user-0000';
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
const BASE = '/api/rectify/cases';
const PLACE = { id: 'p1', name: 'Boston', lat: 42.36, lon: -71.06, tz: 'America/New_York' };
const W = { start: Date.parse('1990-05-17T00:00:00Z'), end: Date.parse('1990-05-17T02:00:00Z') };
const HOUR = 3_600_000;
const stamp = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const adoptBody = (o: object = {}) => ({
  window: W,
  birth_time: stamp(W.start + HOUR),
  write_tz: false,
  write_location: false,
  place_id: null,
  ...o,
});

let n = 0;
const person = (birth?: object) =>
  c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name: `Pat ${++n}`, ...(birth ? { birth } : {}) }),
    201,
  );
const caseFor = (entity_id: string | null) =>
  c.ok<CaseView>(
    c.post(BASE, {
      title: 'Case',
      ...(entity_id ? { entity_id } : {}),
      settings: { places: [PLACE] },
    }),
    201,
  );
const adopt = (id: string, o: object = {}) => c.post(`${BASE}/${id}/adopt`, adoptBody(o));
const undo = (id: string) => c.post(`${BASE}/${id}/adopt/undo`);
const birthOf = async (id: string) => (await entityRow(db(), id))?.birth ?? null;
const rawCase = async (id: string) =>
  await db().row(db().select().from(rectificationCases).where(eq(rectificationCases.id, id)));
const revisionsOf = async (id: string) =>
  await db().rows(
    db()
      .select()
      .from(rectificationCaseRevisions)
      .where(eq(rectificationCaseRevisions.case_id, id)),
  );
async function problem(res: Response, status: number, code: string, finding?: string) {
  const body = (await res.json()) as { code: string; errors?: { code: string }[] };
  expect(res.status).toBe(status);
  expect(body.code).toBe(code);
  if (finding) expect(body.errors?.map((e) => e.code)).toContain(finding);
}

const DOCUMENTED = {
  datetime: '1985-03-02T09:40:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  location: { name: 'Ipoh', lat: 4.6, lon: 101.08 },
  time_known: 'exact',
  source: 'birth certificate',
};

describe('adopt', () => {
  it('writes an approximate, C-graded birth inside the window and keeps the previous one', async () => {
    const p = await person();
    const k = await caseFor(p.id);
    const res = await c.ok<AdoptResult>(adopt(k.id));
    const tz = await instanceTz(s.ctx);
    expect(res.birth).toEqual({
      datetime: toOffsetTimestamp(W.start + HOUR, tz),
      tz,
      time_known: 'approximate',
      calendar: 'solar',
      source: `rectified (MRE case ${k.id}, window ${W.start}-${W.end}, ${toOffsetTimestamp(s.ctx.clock(), tz).slice(0, 10)})`,
      reliability: 'C',
    });
    expect(await birthOf(p.id)).toEqual(res.birth);
    expect(res.entity_id).toBe(p.id);
    expect(res.case).toMatchObject({ status: 'adopted', id: k.id });
    // A later edit of the same birth through the entity route keeps the grade when the form sends it back.
    const sent = { ...res.birth, source: 'edited' };
    const edited = await c.ok<EntityView>(c.patch(`/api/entities/${p.id}`, { birth: sent }));
    expect(edited.birth).toMatchObject({ reliability: 'C', source: 'edited' });
    const rev = (await revisionsOf(k.id)).find((r) => r.revision === res.restore_revision);
    expect(rev).toMatchObject({ reason: 'adopt' });
    expect(rev?.snapshot.previous_birth).toBeNull();
    expect((await rawCase(k.id))?.status).toBe('adopted');
  });

  it('writes tz and location only when ticked, otherwise keeps the previous ones', async () => {
    const quiet = await person({ ...DOCUMENTED, time_known: 'approximate', reliability: 'B' });
    const a = await c.ok<AdoptResult>(adopt((await caseFor(quiet.id)).id));
    expect(a.birth).toMatchObject({ tz: DOCUMENTED.tz, location: DOCUMENTED.location });

    const ticked = await person({ ...DOCUMENTED, time_known: 'approximate', reliability: 'B' });
    const b = await c.ok<AdoptResult>(
      adopt((await caseFor(ticked.id)).id, {
        write_tz: true,
        write_location: true,
        place_id: 'p1',
      }),
    );
    expect(b.birth.tz).toBe('America/New_York');
    expect(b.birth.location).toEqual({ name: 'Boston', lat: 42.36, lon: -71.06 });
    expect(b.birth.datetime).toBe(toOffsetTimestamp(W.start + HOUR, 'America/New_York'));
  });

  it('keeps the chart cache current (a date-only person has no charts until the adoption)', async () => {
    const p = await person({
      datetime: '1990-05-17T09:40:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'date_only',
    });
    const before = await c.ok<{ derived_charts: unknown[] }>(c.get(`/api/entities/${p.id}`));
    expect(before.derived_charts).toEqual([]);
    await c.ok(adopt((await caseFor(p.id)).id));
    const after = await c.ok<{ derived_charts: { provider_id: string }[] }>(
      c.get(`/api/entities/${p.id}`),
    );
    expect(after.derived_charts.map((x) => x.provider_id)).toContain('western-astrology');
  });

  it('refuses a time outside the window (the end is exclusive) and changes nothing', async () => {
    const p = await person();
    const k = await caseFor(p.id);
    for (const at of [W.start - 1000, W.end, W.end + HOUR])
      await problem(
        await adopt(k.id, { birth_time: stamp(at) }),
        422,
        'VALIDATION_FAILED',
        'BIRTH_TIME_OUTSIDE_WINDOW',
      );
    await problem(
      await adopt(k.id, { window: { start: W.end, end: W.start } }),
      422,
      'VALIDATION_FAILED',
      'BIRTH_TIME_OUTSIDE_WINDOW',
    );
    expect(await birthOf(p.id)).toBeNull();
    expect((await rawCase(k.id))?.status).toBe('open');
    expect(await revisionsOf(k.id)).toEqual([]);
  });

  it('never replaces a documented value without the typed confirm', async () => {
    const p = await person(DOCUMENTED);
    const k = await caseFor(p.id);
    await problem(await adopt(k.id), 409, 'ADOPT_REPLACES_DOCUMENTED');
    await problem(
      await adopt(k.id, { confirm_replace: 'nope' }),
      422,
      'VALIDATION_FAILED',
      'CONFIRM_MISMATCH',
    );
    expect(await birthOf(p.id)).toMatchObject({ time_known: 'exact', source: 'birth certificate' });
    expect((await rawCase(k.id))?.status).toBe('open');
    expect(await revisionsOf(k.id)).toEqual([]);

    const done = await c.ok<AdoptResult>(
      adopt(k.id, { confirm_replace: ` ${shortId(p.id).toUpperCase()} ` }),
    );
    expect(done.birth.time_known).toBe('approximate');
    const rev = (await revisionsOf(k.id)).find((r) => r.reason === 'adopt');
    expect(rev?.snapshot.previous_birth).toMatchObject({ time_known: 'exact' });
    const row = (
      await db().rows(
        db().select().from(auditEvents).where(eq(auditEvents.action, 'rectify.adopt')),
      )
    ).find((a) => a.target_id === k.id);
    expect(row?.details).toEqual({
      window_ms: W.end - W.start,
      wrote_tz: false,
      wrote_location: false,
      replaced_documented: true,
    });
  });

  it('treats a grade of AA or A as documented, and its own C grade as not', async () => {
    const graded = await person({ ...DOCUMENTED, time_known: 'approximate', reliability: 'AA' });
    expect((await birthOf(graded.id))?.reliability).toBe('AA'); // storedBirth keeps the grade
    await problem(await adopt((await caseFor(graded.id)).id), 409, 'ADOPT_REPLACES_DOCUMENTED');

    const p = await person();
    const first = await caseFor(p.id);
    await c.ok(adopt(first.id));
    const second = await caseFor(p.id);
    await c.ok(adopt(second.id, { birth_time: stamp(W.start + 2 * 60_000) })); // no confirm needed
    expect((await birthOf(p.id))?.datetime).toBe(
      toOffsetTimestamp(W.start + 2 * 60_000, await instanceTz(s.ctx)),
    );
  });

  it('refuses a case without a person, a trashed person and a place the case lacks', async () => {
    await problem(await adopt((await caseFor(null)).id), 422, 'VALIDATION_FAILED', 'NO_ENTITY');

    const gone = await person();
    const k = await caseFor(gone.id);
    await c.ok(c.delete(`/api/entities/${gone.id}`));
    await problem(await adopt(k.id), 422, 'REFERENCE_INVALID');

    const p = await person();
    const kk = await caseFor(p.id);
    await problem(
      await adopt(kk.id, { write_tz: true }),
      422,
      'REFERENCE_INVALID',
      'PLACE_UNKNOWN',
    );
    await problem(
      await adopt(kk.id, { write_location: true, place_id: 'p2' }),
      422,
      'REFERENCE_INVALID',
      'PLACE_UNKNOWN',
    );
    expect(await birthOf(p.id)).toBeNull();
  });

  it('is all or nothing: a failure after the birth was written leaves no trace', async () => {
    const p = await person();
    const k = await caseFor(p.id);
    vi.mocked(audit).mockImplementationOnce(() => {
      throw new Error('disk full');
    });
    expect((await adopt(k.id)).status).toBe(500);
    expect(await birthOf(p.id)).toBeNull();
    expect((await rawCase(k.id))?.status).toBe('open');
    expect(await revisionsOf(k.id)).toEqual([]);
    await c.ok(adopt(k.id)); // and the case can still be adopted
  });

  it('logs and audits counts only', async () => {
    const p = await person();
    const k = await caseFor(p.id);
    await c.ok(adopt(k.id, { write_tz: true, write_location: true, place_id: 'p1' }));
    const text = lines.join('');
    for (const secret of ['Boston', 'rectified (MRE', 'America/New_York', `Pat ${n}`])
      expect(text).not.toContain(secret);
    const rows = await db().rows(
      db().select().from(auditEvents).where(eq(auditEvents.target_id, k.id)),
    );
    expect(rows.map((r) => r.action)).toContain('rectify.adopt');
    for (const r of rows)
      for (const v of Object.values(r.details)) expect(['number', 'boolean']).toContain(typeof v);
  });
});

describe('adopt undo', () => {
  it('restores the previous birth exactly, solar or lunar, and reopens the case', async () => {
    const solar = await person({ ...DOCUMENTED, time_known: 'approximate', reliability: 'B' });
    const lunar = await person({
      calendar: 'lunar',
      lunar: { year: 2025, month: 6, day: 1, leap_month: true },
      time: '09:30',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'exact',
    });
    for (const p of [solar, lunar]) {
      const before = await entityRow(db(), p.id);
      const k = await caseFor(p.id);
      await c.ok(adopt(k.id, p === lunar ? { confirm_replace: shortId(p.id) } : {}));
      expect((await birthOf(p.id))?.reliability).toBe('C');
      const back = await c.ok<{ case: CaseView; entity_id: string; birth: EntityBirth | null }>(
        undo(k.id),
      );
      expect(back.case.status).toBe('open');
      expect(back.birth).toEqual(before?.birth);
      expect((await entityRow(db(), p.id))?.birth).toEqual(before?.birth);
      expect((await entityRow(db(), p.id))?.birth_lunar).toEqual(before?.birth_lunar);
      await problem(await undo(k.id), 422, 'VALIDATION_FAILED', 'NOTHING_TO_UNDO');
    }
  });

  it('removes a birth that was not there before, and undoes the newest adoption first', async () => {
    const p = await person();
    const k = await caseFor(p.id);
    await c.ok(adopt(k.id));
    const one = await birthOf(p.id);
    await c.ok(undo(k.id));
    expect(await birthOf(p.id)).toBeNull();
    await c.ok(adopt(k.id, { birth_time: stamp(W.start + 2 * 60_000) }));
    await c.ok(adopt(k.id, { birth_time: stamp(W.start + 4 * 60_000) }));
    const back = await c.ok<{ birth: EntityBirth | null }>(undo(k.id));
    expect(back.birth?.time_known).toBe('approximate'); // the second adoption's previous value is the first one's
    expect(back.birth?.datetime).toBe(
      toOffsetTimestamp(W.start + 2 * 60_000, await instanceTz(s.ctx)),
    );
    expect(one?.reliability).toBe('C');
  });

  it('has nothing to undo for a case that was never adopted', async () => {
    const k = await caseFor((await person()).id);
    await problem(await undo(k.id), 422, 'VALIDATION_FAILED', 'NOTHING_TO_UNDO');
  });
});

describe('ownership', () => {
  it('is a plain 404 for another user, and for a trashed case', async () => {
    const p = await person();
    const k = await caseFor(p.id);
    await db().exec(
      db().update(rectificationCases).set({ user_id: EVE }).where(eq(rectificationCases.id, k.id)),
    );
    await problem(await adopt(k.id), 404, 'NOT_FOUND');
    await problem(await undo(k.id), 404, 'NOT_FOUND');
    expect(await birthOf(p.id)).toBeNull();

    const mine = await caseFor(p.id);
    await c.ok(c.delete(`${BASE}/${mine.id}`));
    await problem(await adopt(mine.id), 404, 'NOT_FOUND');
    expect(
      (await db().row(db().select().from(entities).where(eq(entities.id, p.id))))?.birth,
    ).toBeNull();
  });
});
