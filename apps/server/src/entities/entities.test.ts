// Entity routes (SPEC §5.9, §9): CRUD, validation, CSRF, trash, stories, links, consent, birth data,
// derived charts, suggestions and the purge rules. Privacy of the purge itself: privacy.test.ts.
import {
  buildPath,
  type EntityConsentState,
  type EntityDetail,
  type EntityStoryView,
  type EntitySuggestion,
  type EntityView,
  type ReadingDetail,
  type RouteResponse,
  shortId,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

type ReadingPage = RouteResponse<'GET /api/readings'>;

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
  const body = (await res.json()) as {
    code: string;
    errors?: { code: string; pointer?: string }[];
  };
  expect(body.code).toBe(code);
  return body;
}

const entity = (body: Record<string, unknown>) =>
  c.ok<EntityView>(c.post('/api/entities', body), 201);
const page = (id: string) => c.ok<EntityDetail>(c.get(`/api/entities/${id}`));

describe('entities', () => {
  it('creates with auto pseudonyms per type and refuses bad input as problem+json', async () => {
    const a = await entity({ type: 'person', name: 'Alice Lim', aliases: ['Ali', 'ali', 'AL'] });
    const b = await entity({ type: 'person', name: 'Bob Ong' });
    const p = await entity({ type: 'project', name: 'Project Lighthouse' });
    expect([a.pseudonym, b.pseudonym, p.pseudonym]).toEqual(['Person A', 'Person B', 'Project A']);
    expect(a.aliases).toEqual(['Ali', 'AL']); // case-insensitive duplicates dropped
    expect(a).toMatchObject({ privacy_class: 'private', is_client: false, consent: null });

    const bad = await problem(
      await c.post('/api/entities', { type: 'robot', name: '', extra: 1 }),
      422,
      'VALIDATION_FAILED',
    );
    expect(bad.errors?.map((e) => e.pointer).sort()).toEqual(
      expect.arrayContaining(['/body/type', '/body/name']),
    );
    await problem(
      await c.post('/api/entities', { type: 'person', name: 'Carl', pseudonym: 'person a' }),
      409,
      'PSEUDONYM_TAKEN',
    );
    const own = await problem(
      await c.post('/api/entities', {
        type: 'person',
        name: 'Dee',
        aliases: ['DD'],
        pseudonym: 'ＤＤ',
      }),
      422,
      'VALIDATION_FAILED',
    );
    expect(own.errors?.[0]?.code).toBe('PSEUDONYM_IS_NAME');
    const other = await problem(
      await c.patch(`/api/entities/${b.id}`, { pseudonym: 'Alice Lim' }),
      422,
      'VALIDATION_FAILED',
    );
    expect(other.errors?.[0]?.code).toBe('PSEUDONYM_IS_NAME');
    await problem(
      await c.get('/api/entities/0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e'),
      404,
      'NOT_FOUND',
    );
    await problem(await c.patch(`/api/entities/${b.id}`, {}), 422, 'VALIDATION_FAILED');
  });

  it('needs the CSRF token on every state-changing entity route', async () => {
    const e = await entity({ type: 'pet', name: 'Mochi' });
    const id = e.id;
    const writes: [string, string][] = [
      ['POST', '/api/entities'],
      ['PATCH', `/api/entities/${id}`],
      ['DELETE', `/api/entities/${id}`],
      ['POST', `/api/entities/${id}/restore`],
      ['POST', `/api/entities/${id}/purge`],
      ['POST', `/api/entities/${id}/purge-preview`],
      ['POST', `/api/entities/${id}/stories`],
      ['PATCH', buildPath('/api/stories/:id', { id })],
      ['DELETE', buildPath('/api/stories/:id', { id })],
      ['POST', `/api/stories/${id}/restore`],
      ['PUT', `/api/entities/${id}/links`],
      ['POST', `/api/entities/${id}/consent`],
      ['POST', `/api/entities/${id}/charts/recompute`],
      ['POST', `/api/readings/${id}/context/recompute`],
    ];
    for (const [method, path] of writes)
      await problem(await c.request(method, path, { json: {}, noCsrf: true }), 403, 'CSRF_FAILED');
  });

  it('trashes, restores and lists; the trash is separate and suggestions skip it', async () => {
    const e = await entity({ type: 'person', name: 'Trashy Tan', aliases: ['TT2'] });
    const list = async (q = '') =>
      (await c.ok<{ items: { id: string }[] }>(c.get(`/api/entities${q}`))).items.map((x) => x.id);
    expect(await list()).toContain(e.id);
    const del = await c.ok<{ deleted_at: string | null }>(c.delete(`/api/entities/${e.id}`));
    expect(del.deleted_at).not.toBeNull();
    expect(await list()).not.toContain(e.id);
    expect(await list('?deleted=only')).toContain(e.id);
    const sug = await c.ok<EntitySuggestion[]>(c.get('/api/entity-suggestions?q=trash'));
    expect(sug.map((x) => x.id)).not.toContain(e.id);
    // A trashed entity opens by id (to restore or purge) but takes no edits.
    expect((await page(e.id)).entity.deleted_at).not.toBeNull();
    await problem(await c.patch(`/api/entities/${e.id}`, { summary: 'x' }), 404, 'NOT_FOUND');
    await c.ok(c.post(`/api/entities/${e.id}/restore`));
    expect(await list()).toContain(e.id);
    expect(
      (await c.ok<EntitySuggestion[]>(c.get('/api/entity-suggestions?q=trash'))).map((x) => x.id),
    ).toContain(e.id);
  });

  it('suggests by name or alias prefix first, folding width and case', async () => {
    const z = await entity({ type: 'person', name: 'Zhang Wei', aliases: ['张伟', 'ZW'] });
    for (const q of ['zha', 'ＺＨＡ', '张', 'wei', 'zw'])
      expect(
        (
          await c.ok<EntitySuggestion[]>(
            c.get(`/api/entity-suggestions?q=${encodeURIComponent(q)}`),
          )
        )[0],
        q,
      ).toEqual({ id: z.id, type: 'person', name: 'Zhang Wei', aliases: ['张伟', 'ZW'] });
    const none = await c.ok<EntitySuggestion[]>(c.get('/api/entity-suggestions?q=qqqqq'));
    expect(none).toEqual([]);
  });

  it('adds, edits, trashes and restores stories; full text finds live ones only', async () => {
    const e = await entity({ type: 'person', name: 'Story Teller' });
    const st = await c.ok<EntityStoryView>(
      c.post(`/api/entities/${e.id}/stories`, {
        date: '2026-09-12',
        text: 'Offered a quasar job',
        tags: ['career'],
      }),
      201,
    );
    const find = async (q: string) =>
      (await c.ok<{ items: { id: string }[] }>(c.get(`/api/entities?q=${q}`))).items.map(
        (x) => x.id,
      );
    expect(await find('quasar')).toEqual([e.id]);
    await c.ok(c.patch(`/api/stories/${st.id}`, { text: 'Offered a pulsar job' }));
    expect(await find('quasar')).toEqual([]);
    expect(await find('pulsar')).toEqual([e.id]);
    await c.ok(c.delete(`/api/stories/${st.id}`));
    expect(await find('pulsar')).toEqual([]);
    expect((await page(e.id)).stories).toEqual([]);
    await problem(await c.patch(`/api/stories/${st.id}`, { text: 'x' }), 404, 'NOT_FOUND');
    await c.ok(c.post(`/api/stories/${st.id}/restore`));
    expect((await page(e.id)).stories.map((x) => x.text)).toEqual(['Offered a pulsar job']);
    await problem(
      await c.post(`/api/entities/${e.id}/stories`, { date: '2026-13-01', text: '' }),
      422,
      'VALIDATION_FAILED',
    );
  });

  it('links entities (validated targets) and shows them both ways', async () => {
    const a = await entity({ type: 'person', name: 'Linker A' });
    const b = await entity({ type: 'organization', name: 'Linked Org' });
    const bad = await problem(
      await c.put(`/api/entities/${a.id}/links`, {
        links: [
          { entity_id: a.id, relation: 'self' },
          { entity_id: '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e', relation: 'x' },
        ],
      }),
      422,
      'REFERENCE_INVALID',
    );
    expect(bad.errors?.map((e) => e.code)).toEqual(['LINK_SELF', 'ENTITY_UNKNOWN']);
    const v = await c.ok<EntityView>(
      c.put(`/api/entities/${a.id}/links`, {
        links: [
          { entity_id: b.id, relation: 'works at', note: 'since 2024' },
          { entity_id: b.id, relation: 'works at' },
        ],
      }),
    );
    expect(v.links).toEqual([{ entity_id: b.id, relation: 'works at', note: 'since 2024' }]);
    expect((await page(b.id)).related).toEqual([
      expect.objectContaining({
        direction: 'incoming',
        relation: 'works at',
        entity: expect.objectContaining({ id: a.id }),
      }),
    ]);
    await c.ok(c.delete(`/api/entities/${a.id}`));
    expect((await page(b.id)).related).toEqual([]); // trashed entities are hidden
    await c.ok(c.post(`/api/entities/${a.id}/restore`));
  });

  it('records consent with history; clients without consent are blocked', async () => {
    const cl = await entity({ type: 'person', name: 'Client Chan', is_client: true });
    let st = (await page(cl.id)).consent;
    expect(st).toMatchObject({
      status: 'missing',
      export_allowed: false,
      redaction_min: 'pseudonymize',
    });
    const tooLow = await c.post(`/api/entities/${cl.id}/consent`, {
      llm_export: true,
      redaction_min: 'none',
    });
    expect(tooLow.status).toBe(422);
    expect((await page(cl.id)).consent.status).toBe('missing');
    await c.ok(
      c.post(`/api/entities/${cl.id}/consent`, { llm_export: false, note: 'asked to wait' }),
      201,
    );
    st = await c.ok<EntityConsentState>(
      c.post(`/api/entities/${cl.id}/consent`, {
        llm_export: true,
        redaction_min: 'strip',
        recorded_at: '2026-10-20T10:00:00+08:00',
      }),
      201,
    );
    expect(st).toMatchObject({ status: 'granted', export_allowed: true, redaction_min: 'strip' });
    expect(st.history.map((h) => h.llm_export)).toEqual([true, false]);
    expect((await page(cl.id)).entity.consent).toEqual({
      llm_export: true,
      redaction_min: 'strip',
      recorded_at: '2026-10-20T10:00:00+08:00',
    });
    const friend = await entity({ type: 'person', name: 'Friend Foo' });
    expect((await page(friend.id)).consent).toMatchObject({
      status: 'not_required',
      export_allowed: true,
      redaction_min: 'none',
    });
  });

  it('stores lunar birth input in both calendars and derives lunar and moon charts', async () => {
    const e = await entity({
      type: 'person',
      name: 'Lunar Lee',
      birth: {
        calendar: 'lunar',
        lunar: { year: 2025, month: 6, day: 1, leap_month: true },
        time: '09:30',
        tz: 'Asia/Kuala_Lumpur',
        time_known: 'exact',
      },
    });
    expect(e.birth).toEqual({
      datetime: '2025-07-25T09:30:00+08:00', // 闰六月初一 (HKO 2025)
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'exact',
      calendar: 'lunar',
    });
    expect(e.birth_lunar).toEqual({ year: 2025, month: 6, day: 1, leap_month: true });
    const p = await page(e.id);
    // No gender: 紫微 and 八字 are not computed (a typed reason, never a guess); the western natal part is.
    expect(p.derived_charts.map((x) => x.provider_id)).toEqual([
      'lunar',
      'moon',
      'western-astrology',
    ]);
    expect(p.chart_states.map((x) => [x.provider_id, x.status, x.reason])).toEqual([
      ['ziwei', 'not_computable', 'gender_missing'],
      ['bazi', 'not_computable', 'gender_missing'],
      ['western-astrology', 'ok', null],
    ]);
    const again = await c.ok<{ derived_charts: { id: string; input_hash: string }[] }>(
      c.post(`/api/entities/${e.id}/charts/recompute`),
    );
    expect(again.derived_charts.map((x) => x.input_hash)).toEqual(
      p.derived_charts.map((x) => x.input_hash),
    );
    expect(again.derived_charts[0]?.id).not.toBe(p.derived_charts[0]?.id);
    const solar = await c.ok<EntityView>(
      c.patch(`/api/entities/${e.id}`, {
        birth: {
          datetime: '1995-03-02T09:40:00+08:00',
          tz: 'Asia/Kuala_Lumpur',
          time_known: 'date_only',
        },
      }),
    );
    expect(solar.birth_lunar).toEqual({ year: 1995, month: 2, day: 2, leap_month: false });
    expect((await page(e.id)).derived_charts).toEqual([]); // no known time, no charts
    for (const lunar of [
      { year: 2026, month: 6, day: 1, leap_month: true }, // 2026 has no 闰六月
      { year: 2026, month: 2, day: 30 }, // 二月 2026 has 29 days (三月初一 is 17 April)
    ]) {
      const bad = await problem(
        await c.post('/api/entities', {
          type: 'person',
          name: 'Nobody',
          birth: { calendar: 'lunar', lunar, tz: 'Asia/Kuala_Lumpur', time_known: 'date_only' },
        }),
        422,
        'VALIDATION_FAILED',
      );
      expect(bad.errors?.[0]).toMatchObject({
        code: 'LUNAR_DATE_INVALID',
        pointer: '/body/birth/lunar',
      });
    }
    await problem(
      await c.post('/api/entities', {
        type: 'person',
        name: 'Offset Off',
        birth: {
          datetime: '1995-03-02T09:40:00+00:00',
          tz: 'Asia/Kuala_Lumpur',
          time_known: 'exact',
        },
      }),
      422,
      'VALIDATION_FAILED',
    );
  });

  it('purges only a trashed entity, with the typed id, and replaces a querent (ADR-0024)', async () => {
    const q = await entity({ type: 'person', name: 'Querent Quek' });
    const r = await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ querent: { type: 'entity', id: q.id } })),
      201,
    );
    const choice = { replace_with: 'anonymous', scrub: { mentions: false, plain_names: false } };
    await problem(
      await c.post(`/api/entities/${q.id}/purge`, { confirm: shortId(q.id), ...choice }),
      409,
      'ENTITY_NOT_DELETED',
    );
    await c.ok(c.delete(`/api/entities/${q.id}`));
    await problem(
      await c.post(`/api/entities/${q.id}/purge`, { confirm: 'nope', ...choice }),
      422,
      'PURGE_CONFIRMATION_MISMATCH',
    );
    // The reading keeps working while its querent is trashed (no name shown).
    const d = await c.ok<ReadingDetail>(c.get(`/api/readings/${r.reading.id}`));
    expect(d.querent_name).toBeNull();
    // A querent no longer blocks the purge: the person is replaced where they were the querent.
    const done = await c.ok<{ purged: Record<string, number>; changed: Record<string, number> }>(
      c.post(`/api/entities/${q.id}/purge`, { confirm: shortId(q.id), ...choice }),
    );
    expect(done.purged).toMatchObject({ readings_unlinked: 0 });
    expect(done.changed).toMatchObject({ readings: 1, as_querent: 1, as_reader: 0 });
    const after = await c.ok<ReadingDetail>(c.get(`/api/readings/${r.reading.id}`));
    expect(after.reading.querent).toEqual({ type: 'anonymous', label: 'anonymous' });
    await problem(await c.get(`/api/entities/${q.id}`), 404, 'NOT_FOUND');
    const page2 = await c.ok<ReadingPage>(c.get(`/api/readings?entity_id=${q.id}`));
    expect(page2.items).toEqual([]);
  });
});
