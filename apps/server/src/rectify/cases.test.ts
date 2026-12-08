// MRE case repository and routes (brief D1, ADR-0103): save and reload, autosave and the five-deep history, undo, the ownership wall, entity
// references, the measured span, paging, the upgrade revision, the revision cap and what never reaches a log. The pack is faked through two
// module mocks (E6 owns the real one); everything else is the real server on a real database.
import { Writable } from 'node:stream';
import {
  type AnswerInput,
  type AnswerValue,
  type CaseSummaryCache,
  type CaseView,
  QuestionPack,
  RECTIFY_ENGINE_VERSION,
  RECTIFY_LIMITS,
  type RouteResponse,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  auditEvents,
  entities,
  rectificationCaseRevisions,
  rectificationCases,
  users,
} from '../db/schema.js';
import { createLogger } from '../log.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { caseRow, validateAnswers, writeRevision } from './store.js';

const h = vi.hoisted(() => ({
  pack: null as QuestionPack | null,
  hash: null as string | null,
  active: null as { ref: string; hash: string } | null,
}));
vi.mock('./pack.js', async (orig) => ({
  ...(await orig<typeof import('./pack.js')>()),
  loadQuestionPack: () => h.pack,
  currentPackHash: () => h.hash,
}));
vi.mock('./pack-choice.js', () => ({ activePackRef: () => h.active }));

const REF = 'rectification-test@1.0.0';
const HASH_A = 'a'.repeat(16);
const HASH_B = 'b'.repeat(16);
const q = (id: string, predicate: object, extra: object = {}) => ({
  id,
  category: 'date',
  strength: 'hard',
  predicate,
  reliability: 0.9,
  effort: 1,
  text: { en: id },
  why: { en: id },
  ...extra,
});
const PACK = QuestionPack.parse({
  ref: REF,
  hash: HASH_A,
  name: { en: 'Test' },
  questions: [
    q('year_pillar', { kind: 'pillar_equals', pillar: 'year' }),
    q('weekday', { kind: 'weekday' }),
    q(
      'sun',
      { kind: 'sun_state', dark_below_deg: -6, light_above_deg: -0.833 },
      { options: ['dark', 'light'] },
    ),
    q(
      'events',
      { kind: 'technique_rule', technique: 't1' },
      { strength: 'soft', category: 'events', repeat: 5 },
    ),
  ],
  techniques: [],
  schools: [],
  default_school: null,
  margins: {},
  warnings: [],
});

const lines: string[] = [];
let s: TestServer;
let c: TestClient;
const BASE = '/api/rectify/cases';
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
afterEach(() => {
  h.pack = null;
  h.hash = null;
  h.active = null;
});

const db = () => s.ctx.db;
const create = (body: object = { title: 'A case' }) => c.ok<CaseView>(c.post(BASE, body), 201);
const get = (id: string) => c.ok<CaseView>(c.get(`${BASE}/${id}`));
const patch = (id: string, body: object) => c.ok<CaseView>(c.patch(`${BASE}/${id}`, body));
const undo = (id: string, key: string) =>
  c.ok<CaseView>(c.post(`${BASE}/${id}/answers/${encodeURIComponent(key)}/undo`));
const day = (weekday: number) => ({ state: 'answered', value: { kind: 'weekday', weekday } });
const weekdayOf = (v: CaseView, key = 'weekday') => {
  const a = v.answers[key]?.value;
  return a?.kind === 'weekday' ? a.weekday : undefined;
};
const historyOf = (v: CaseView, key = 'weekday') =>
  (v.answers[key]?.history ?? []).map((a) =>
    a.value?.kind === 'weekday' ? a.value.weekday : null,
  );
const revisionsOf = async (id: string) =>
  await db().rows(
    db()
      .select()
      .from(rectificationCaseRevisions)
      .where(eq(rectificationCaseRevisions.case_id, id)),
  );
const rawCase = async (id: string) => {
  const row = await caseRow(db(), id);
  if (!row) throw new Error('no such case');
  return row;
};
async function problem(res: Response, status: number, code: string, finding?: string) {
  const body = (await res.json()) as { code: string; errors?: { code: string }[] };
  expect(res.status).toBe(status);
  expect(body.code).toBe(code);
  if (finding) expect(body.errors?.map((e) => e.code)).toContain(finding);
}

const RANGE = { from: '1980-01-01', to: '1999-12-31', entered_as: 'solar' };
const PLACE = { id: 'p1', name: 'Kuala Lumpur', lat: 3.1, lon: 101.7, tz: 'Asia/Kuala_Lumpur' };

describe('create, read, autosave', () => {
  it('saves a case and reads back exactly what was saved', async () => {
    const made = await create({
      title: 'My case',
      settings: { range: RANGE, places: [PLACE], gender: 'female' },
      answers: { weekday: day(3) },
    });
    expect(made).toMatchObject({
      title: 'My case',
      status: 'open',
      entity_id: null,
      revision: 0,
      engine_version: RECTIFY_ENGINE_VERSION,
      packs: { rectification: null },
      selection: null,
      notes: '',
      summary: null,
      input_hash: null,
      answer_count: 1,
      stale: ['no_summary'],
      deleted_at: null,
    });
    expect(made.settings).toMatchObject({ range: RANGE, places: [PLACE], gender: 'female' });
    expect(made.answers.weekday).toMatchObject({ state: 'answered', history: [] });
    expect(await get(made.id)).toEqual(made);

    const saved = await patch(made.id, {
      title: 'Renamed',
      notes: 'some notes',
      selection: { start: 1, end: 2, variant: null, selected_at: made.created_at },
      status: 'archived',
    });
    expect(saved).toMatchObject({ title: 'Renamed', notes: 'some notes', status: 'archived' });
    expect(await get(made.id)).toEqual(saved);

    const audit = await db().rows(
      db().select().from(auditEvents).where(eq(auditEvents.target_id, made.id)),
    );
    expect(audit.map((a) => [a.action, a.details])).toEqual([['rectify.case.create', {}]]);
  });

  it('counts only answered questions and writes nothing for a patch that changes nothing', async () => {
    const made = await create({
      title: 'Counts',
      answers: { weekday: day(1), year_pillar: { state: 'skipped' } },
    });
    expect(made.answer_count).toBe(1);
    s.advance(60_000);
    const same = await patch(made.id, { title: 'Counts', answers: { weekday: day(1) } });
    expect(same).toEqual(made);
    expect((await rawCase(made.id)).updated_at).toBe(made.updated_at);
  });

  it('keeps the last five states of an answer, newest first, and undo walks back one at a time', async () => {
    const { id } = await create();
    for (let n = 1; n <= 8; n++) {
      s.advance(1000);
      await patch(id, { answers: { weekday: day(n % 7) } });
    }
    const v = await get(id);
    expect(weekdayOf(v)).toBe(1); // 8 % 7
    expect(historyOf(v)).toEqual([0, 6, 5, 4, 3]); // 7, 6, 5, 4, 3: the oldest three are gone
    const first = await undo(id, 'weekday');
    expect(weekdayOf(first)).toBe(0);
    expect(historyOf(first)).toEqual([6, 5, 4, 3]);
    const second = await undo(id, 'weekday');
    expect(weekdayOf(second)).toBe(6);
    expect(historyOf(second)).toEqual([5, 4, 3]); // the displaced current is not pushed back
  });

  it('undo returns to the first state, and with no history it is a no-op that writes nothing', async () => {
    const { id } = await create({ title: 'Undo', answers: { weekday: day(2) } });
    s.advance(1000);
    await patch(id, { answers: { weekday: day(4) } });
    s.advance(1000);
    const back = await undo(id, 'weekday');
    expect(weekdayOf(back)).toBe(2);
    expect(historyOf(back)).toEqual([]);
    s.advance(1000);
    expect(await undo(id, 'weekday')).toEqual(back);
    expect(await undo(id, 'sun')).toEqual(back); // no such answer
    expect((await rawCase(id)).updated_at).toBe(back.updated_at);
  });

  it('undoes a repeatable answer by its key with a #', async () => {
    const { id } = await create();
    const ev = (note: string) => ({
      state: 'answered',
      value: { kind: 'event', category: 'marriage', date: '2010-05', note },
    });
    await patch(id, { answers: { 'events#1': ev('first') } });
    await patch(id, { answers: { 'events#1': ev('second') } });
    const back = await undo(id, 'events#1');
    expect(back.answers['events#1']?.value).toMatchObject({ note: 'first' });
  });

  it('refuses a 201st answer and a case over the byte cap, and changes nothing', async () => {
    const { id } = await create({ title: 'Big' });
    for (let b = 0; b < 4; b++) {
      const batch = Object.fromEntries(
        Array.from({ length: 50 }, (_, i) => [`qa_${b}_${i}`, { state: 'skipped' }]),
      );
      await patch(id, { answers: batch });
    }
    const full = await get(id);
    expect(Object.keys(full.answers)).toHaveLength(RECTIFY_LIMITS.max_answers);
    await problem(
      await c.patch(`${BASE}/${id}`, { answers: { one_more: { state: 'skipped' } } }),
      422,
      'VALIDATION_FAILED',
      'ANSWERS_TOO_MANY',
    );
    expect(await get(id)).toEqual(full);

    // A row already over the cap (written around the API) refuses any edit that keeps it over.
    await db().exec(
      db()
        .update(rectificationCases)
        .set({ notes: 'x'.repeat(RECTIFY_LIMITS.max_case_bytes) })
        .where(eq(rectificationCases.id, id)),
    );
    await problem(await c.patch(`${BASE}/${id}`, { title: 'Still big' }), 413, 'PAYLOAD_TOO_LARGE');
    expect((await rawCase(id)).title).toBe('Big');
  });
});

describe('ownership', () => {
  it('another user is a plain 404 on every route, and the case is untouched', async () => {
    const mine = await create({ title: 'Not yours', answers: { weekday: day(1) } });
    const before = await rawCase(mine.id);
    await db().exec(
      db()
        .update(rectificationCases)
        .set({ user_id: EVE })
        .where(eq(rectificationCases.id, mine.id)),
    );
    await problem(await c.get(`${BASE}/${mine.id}`), 404, 'NOT_FOUND');
    await problem(await c.patch(`${BASE}/${mine.id}`, { title: 'Mine now' }), 404, 'NOT_FOUND');
    await problem(await c.post(`${BASE}/${mine.id}/answers/weekday/undo`), 404, 'NOT_FOUND');
    const list = await c.ok<RouteResponse<'GET /api/rectify/cases'>>(c.get(BASE));
    expect(list.items.map((i) => i.id)).not.toContain(mine.id);
    expect(await rawCase(mine.id)).toEqual({ ...before, user_id: EVE });
    await problem(await c.get(`${BASE}/0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e`), 404, 'NOT_FOUND');
  });

  it('a trashed case can be read but not edited', async () => {
    const mine = await create({ title: 'In the bin' });
    await db().exec(
      db()
        .update(rectificationCases)
        .set({ deleted_at: mine.created_at })
        .where(eq(rectificationCases.id, mine.id)),
    );
    expect((await get(mine.id)).deleted_at).toBe(mine.created_at);
    await problem(await c.patch(`${BASE}/${mine.id}`, { title: 'Edit' }), 404, 'NOT_FOUND');
    await problem(await c.post(`${BASE}/${mine.id}/answers/weekday/undo`), 404, 'NOT_FOUND');
  });
});

describe('entity reference', () => {
  const person = async (name: string) =>
    (await c.ok<{ id: string }>(c.post('/api/entities', { type: 'person', name }), 201)).id;

  it('accepts a live or trashed person of this user and refuses any other', async () => {
    const live = await person('Live Person');
    const gone = await person('Trashed Person');
    await c.ok(c.delete(`/api/entities/${gone}`));
    const theirs = await person('Eves Person');
    await db().exec(db().update(entities).set({ user_id: EVE }).where(eq(entities.id, theirs)));
    const unknown = '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e';

    const a = await create({ title: 'Linked', entity_id: live });
    const b = await create({ title: 'Linked to trash', entity_id: gone });
    expect([a.entity_id, b.entity_id]).toEqual([live, gone]);
    for (const entity_id of [theirs, unknown]) {
      await problem(
        await c.post(BASE, { title: 'Bad', entity_id }),
        422,
        'REFERENCE_INVALID',
        'ENTITY_UNKNOWN',
      );
      await problem(
        await c.patch(`${BASE}/${a.id}`, { entity_id }),
        422,
        'REFERENCE_INVALID',
        'ENTITY_UNKNOWN',
      );
    }
    expect((await get(a.id)).entity_id).toBe(live);
    expect((await patch(a.id, { entity_id: null })).entity_id).toBeNull();

    const list = await c.ok<RouteResponse<'GET /api/rectify/cases'>>(
      c.get(`${BASE}?entity_id=${gone}`),
    );
    expect(list.items.map((i) => i.id)).toEqual([b.id]);
  });
});

describe('the measured span', () => {
  it('refuses a range outside 1900-2030 on create and patch, and accepts its edges', async () => {
    const range = (from: string, to: string) => ({ range: { from, to, entered_as: 'solar' } });
    for (const settings of [range('1899-12-31', '1950-01-01'), range('2000-01-01', '2031-01-01')]) {
      await problem(
        await c.post(BASE, { title: 'Out', settings }),
        422,
        'VALIDATION_FAILED',
        'RANGE_OUT_OF_SPAN',
      );
    }
    const edge = await create({ title: 'Edge', settings: range('1900-01-01', '2030-12-31') });
    await problem(
      await c.patch(`${BASE}/${edge.id}`, { settings: range('1850-01-01', '1900-01-01') }),
      422,
      'VALIDATION_FAILED',
      'RANGE_OUT_OF_SPAN',
    );
    expect((await get(edge.id)).settings.range?.from).toBe('1900-01-01');
  });
});

describe('the list', () => {
  it('lists the newest change first, pages by cursor, filters, and keeps the trash apart', async () => {
    const ids: string[] = [];
    for (const title of ['L1', 'L2', 'L3']) {
      s.advance(1000);
      ids.push((await create({ title })).id);
    }
    s.advance(1000);
    await patch(ids[0] as string, { title: 'L1 edited' }); // now the newest
    const all = await c.ok<RouteResponse<'GET /api/rectify/cases'>>(c.get(`${BASE}?limit=100`));
    const mine = all.items.filter((i) => ids.includes(i.id)).map((i) => i.id);
    expect(mine).toEqual([ids[0], ids[2], ids[1]]);

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const url: string = `${BASE}?limit=2${cursor ? `&cursor=${cursor}` : ''}`;
      const page = await c.ok<RouteResponse<'GET /api/rectify/cases'>>(c.get(url));
      expect(page.items.length).toBeLessThanOrEqual(2);
      seen.push(...page.items.map((i) => i.id));
      cursor = page.next_cursor;
    } while (cursor);
    expect(seen).toEqual(all.items.map((i) => i.id));

    const first = await c.ok<RouteResponse<'GET /api/rectify/cases'>>(c.get(`${BASE}?limit=1`));
    await problem(
      await c.get(`${BASE}?limit=1&status=archived&cursor=${first.next_cursor}`),
      400,
      'BAD_REQUEST',
    );
    await problem(await c.get(`${BASE}?cursor=not-a-cursor`), 400, 'BAD_REQUEST');

    await patch(ids[1] as string, { status: 'archived' });
    const archived = await c.ok<RouteResponse<'GET /api/rectify/cases'>>(
      c.get(`${BASE}?status=archived`),
    );
    expect(archived.items.filter((i) => ids.includes(i.id)).map((i) => i.id)).toEqual([ids[1]]);

    await db().exec(
      db()
        .update(rectificationCases)
        .set({ deleted_at: '2026-11-12T10:00:00+08:00' })
        .where(eq(rectificationCases.id, ids[2] as string)),
    );
    const live = await c.ok<RouteResponse<'GET /api/rectify/cases'>>(c.get(`${BASE}?limit=100`));
    const trash = await c.ok<RouteResponse<'GET /api/rectify/cases'>>(
      c.get(`${BASE}?deleted=only`),
    );
    expect(live.items.map((i) => i.id)).not.toContain(ids[2]);
    expect(trash.items.filter((i) => ids.includes(i.id)).map((i) => i.id)).toEqual([ids[2]]);
  });
});

describe('the pack', () => {
  it('records the active pack and checks answer values against it', async () => {
    h.pack = PACK;
    h.active = { ref: REF, hash: HASH_A };
    h.hash = HASH_A;
    const made = await create({ title: 'Packed' });
    expect(made.packs).toEqual({ rectification: { ref: REF, hash: HASH_A } });
    expect(made.stale).toEqual(['no_summary']);

    await problem(
      await c.patch(`${BASE}/${made.id}`, {
        answers: { weekday: { state: 'answered', value: { kind: 'sign', sign: 3 } } },
      }),
      422,
      'VALIDATION_FAILED',
      'ANSWER_VALUE_KIND',
    );
    await problem(
      await c.patch(`${BASE}/${made.id}`, {
        answers: { sun: { state: 'answered', value: { kind: 'choice', option: 'twilight' } } },
      }),
      422,
      'VALIDATION_FAILED',
      'ANSWER_OPTION_UNKNOWN',
    );
    await problem(
      await c.post(BASE, {
        title: 'Bad',
        answers: { weekday: { state: 'answered', value: { kind: 'sign', sign: 3 } } },
      }),
      422,
      'VALIDATION_FAILED',
      'ANSWER_VALUE_KIND',
    );
    const ok = await patch(made.id, {
      answers: {
        weekday: day(2),
        sun: { state: 'answered', value: { kind: 'choice', option: 'dark' } },
        not_in_this_pack: { state: 'answered', value: { kind: 'text', text: 'kept' } },
      },
    });
    expect(ok.answer_count).toBe(3);
  });

  it('validateAnswers: kinds, options, unknown questions kept, no pack no findings', () => {
    const answered = (value: AnswerValue): AnswerInput => ({ state: 'answered', value });
    expect(validateAnswers({ weekday: answered({ kind: 'sign', sign: 1 }) }, null)).toEqual([]);
    expect(validateAnswers({ ghost: answered({ kind: 'sign', sign: 1 }) }, PACK)).toEqual([]);
    expect(
      validateAnswers(
        { year_pillar: answered({ kind: 'ganzhi', ganzhi: { stem: 0, branch: 0 } }) },
        PACK,
      ),
    ).toEqual([]);
    expect(validateAnswers({ 'events#2': { state: 'skipped' } }, PACK)).toEqual([]);
    expect(
      validateAnswers({ 'events#1': answered({ kind: 'choice', option: 'zzz' }) }, PACK),
    ).toEqual([]); // a soft question lists no options: SO1 owns its kinds
    const bad = validateAnswers({ weekday: answered({ kind: 'text', text: 'SECRET' }) }, PACK);
    expect(bad.map((p) => p.code)).toEqual(['ANSWER_VALUE_KIND']);
    expect(JSON.stringify(bad)).not.toContain('SECRET');
  });
});

describe('summary and the upgrade revision', () => {
  const SUMMARY: CaseSummaryCache = {
    input_hash: 'c'.repeat(64),
    engine_version: RECTIFY_ENGINE_VERSION,
    stage: 'hard',
    runner: 'browser-worker',
    capabilities: ['civil.tz'],
    computed_at: '2026-11-12T10:00:00+08:00',
    measure: { total_ms: 1, windows: 1, days: 1, hours_per_day: 1 },
    best: [],
    conflicts: 0,
  };
  const withSummary = async (id: string) =>
    await db().exec(
      db()
        .update(rectificationCases)
        .set({ summary: SUMMARY, input_hash: SUMMARY.input_hash })
        .where(eq(rectificationCases.id, id)),
    );

  it('clears the summary when the derive input changes and keeps it otherwise', async () => {
    const { id } = await create({ title: 'Cache' });
    await withSummary(id);
    expect((await get(id)).stale).toEqual([]);
    const title = await patch(id, {
      title: 'Cache 2',
      notes: 'n',
      settings: { runner_order: ['server'] },
    });
    expect(title.summary).not.toBeNull();
    expect(title.input_hash).toBe(SUMMARY.input_hash);
    const answer = await patch(id, { answers: { weekday: day(1) } });
    expect([answer.summary, answer.input_hash]).toEqual([null, null]);
    await withSummary(id);
    const range = await patch(id, { settings: { range: RANGE } });
    expect([range.summary, range.input_hash]).toEqual([null, null]);
    await withSummary(id);
    const undone = await undo(id, 'weekday'); // history is empty: nothing changed
    expect(undone.summary).not.toBeNull();
  });

  it('a new engine version makes the first PATCH keep the old state once; a GET never writes', async () => {
    const { id } = await create({ title: 'Old engine', answers: { weekday: day(5) } });
    await withSummary(id);
    await db().exec(
      db()
        .update(rectificationCases)
        .set({ engine_version: '0.1.0' })
        .where(eq(rectificationCases.id, id)),
    );
    const before = await rawCase(id);
    const view = await get(id);
    expect(view.stale).toEqual(['engine']);
    expect(await rawCase(id)).toEqual(before);
    expect(await revisionsOf(id)).toHaveLength(0);

    const first = await patch(id, { title: 'Upgraded' });
    expect(first).toMatchObject({
      engine_version: RECTIFY_ENGINE_VERSION,
      revision: 1,
      summary: null,
    });
    const [rev] = await revisionsOf(id);
    expect(rev).toMatchObject({ revision: 1, reason: 'upgrade' });
    expect(rev?.snapshot.engine_version).toBe('0.1.0');
    expect(rev?.snapshot.answers.weekday?.value).toEqual({ kind: 'weekday', weekday: 5 });

    await patch(id, { title: 'Again' });
    expect(await revisionsOf(id)).toHaveLength(1);
  });

  it('a changed pack hash does the same, and a pack that is gone is left alone', async () => {
    h.active = { ref: REF, hash: HASH_A };
    h.hash = HASH_A;
    const { id } = await create({ title: 'Pack moves' });
    h.hash = HASH_B;
    expect((await get(id)).stale).toEqual(['pack', 'no_summary']);
    expect(await revisionsOf(id)).toHaveLength(0);
    const upgraded = await patch(id, { notes: 'x' });
    expect(upgraded.packs).toEqual({ rectification: { ref: REF, hash: HASH_B } });
    expect(upgraded.stale).toEqual(['no_summary']);
    const [rev] = await revisionsOf(id);
    expect(rev).toMatchObject({ reason: 'upgrade' });
    expect(rev?.snapshot.packs).toEqual({ rectification: { ref: REF, hash: HASH_A } });

    h.hash = null; // uninstalled: not stale, not rewritten
    expect((await get(id)).stale).toEqual(['no_summary']);
    await patch(id, { notes: 'y' });
    expect(await revisionsOf(id)).toHaveLength(1);
  });
});

describe('writeRevision', () => {
  it('numbers revisions per case and at the cap drops the oldest leave first', async () => {
    const { id } = await create({ title: 'Many versions' });
    const cap = RECTIFY_LIMITS.max_revisions_per_case;
    const row = await rawCase(id);
    await db().tx(async (tx) => {
      expect(await writeRevision(s.ctx, tx, row, 'manual', { previous_birth: null })).toBe(1);
      for (let n = 0; n < cap; n++) await writeRevision(s.ctx, tx, row, 'leave');
    });
    const kept = (await revisionsOf(id)).map((r) => r.revision).sort((a, b) => a - b);
    expect(kept).toHaveLength(cap);
    expect(kept[0]).toBe(1); // the manual version survives
    expect(kept[1]).toBe(3); // revision 2 was the oldest leave
    expect(kept.at(-1)).toBe(cap + 1);
    expect((await rawCase(id)).revision).toBe(cap + 1);
    expect(
      (await revisionsOf(id)).find((r) => r.revision === 1)?.snapshot.previous_birth,
    ).toBeNull();
  }, 30_000);
});

describe('privacy', () => {
  it('never lets a title, note, answer, place or event note reach a log line or an audit detail', async () => {
    const M = 'Qzxjmarker';
    const made = await create({
      title: `${M} title`,
      settings: { places: [{ ...PLACE, name: `${M} place` }] },
      answers: {
        weekday: day(2),
        'events#1': {
          state: 'answered',
          value: { kind: 'event', category: 'marriage', date: '2010-05', note: `${M} note` },
        },
      },
    });
    await patch(made.id, { notes: `${M} notes` });
    await undo(made.id, 'weekday');
    await c.get(`${BASE}?limit=5`);
    await problem(await c.patch(`${BASE}/${made.id}`, { title: '' }), 422, 'VALIDATION_FAILED');
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join('')).not.toContain(M);
    expect(JSON.stringify(await db().rows(db().select().from(auditEvents)))).not.toContain(M);
  });
});
