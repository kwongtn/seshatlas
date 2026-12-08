// sqlite-only: raw SQLite handle (sqliteClient)
import { type EntityName, type EntityView, type LunarToSolar, Problem } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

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
  expect(Problem.parse(await res.json()).code).toBe(code);
}
const entity = (body: Record<string, unknown>) =>
  c.ok<EntityView>(c.post('/api/entities', body), 201);
const names = (ids: string[]) =>
  c.ok<EntityName[]>(c.get(`/api/entity-names?${ids.map((i) => `ids=${i}`).join('&')}`));

describe('GET /api/entity-names', () => {
  test('answers many ids in one request: live and trashed, aliases included, unknown ids left out', async () => {
    const a = await entity({ type: 'person', name: 'Alice Lim', aliases: ['Ali', '小丽'] });
    const b = await entity({ type: 'project', name: 'Project Lighthouse' });
    const gone = await entity({ type: 'pet', name: 'Mochi' });
    await c.ok(c.delete(`/api/entities/${gone.id}`));
    const unknown = '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e';

    const got = await names([a.id, b.id, gone.id, unknown, a.id]);
    expect(got).toHaveLength(3);
    const by = new Map(got.map((g) => [g.id, g]));
    expect(by.get(a.id)).toEqual({
      id: a.id,
      type: 'person',
      name: 'Alice Lim',
      aliases: ['Ali', '小丽'],
      deleted: false,
    });
    expect(by.get(b.id)).toMatchObject({ type: 'project', aliases: [], deleted: false });
    expect(by.get(gone.id)).toMatchObject({ name: 'Mochi', deleted: true });
    expect(by.has(unknown)).toBe(false);
    // only what a chip needs: no summary, birth data, consent or pseudonym
    expect(Object.keys(by.get(a.id) ?? {}).sort()).toEqual([
      'aliases',
      'deleted',
      'id',
      'name',
      'type',
    ]);
  });

  test('one id works, and the single key form is the same as a list', async () => {
    const a = await entity({ type: 'person', name: 'Solo Person' });
    expect((await names([a.id])).map((x) => x.name)).toEqual(['Solo Person']);
  });

  test('is bounded: 50 ids at most; ids must be ids; at least one is needed', async () => {
    const some = Array.from(
      { length: 50 },
      (_, i) => `0192f3b2-7c4e-7a10-8f3d-${String(i).padStart(12, '0')}`,
    );
    expect(await names(some)).toEqual([]);
    await problem(
      await c.get(`/api/entity-names?${[...some, some[0]].map((i) => `ids=${i}`).join('&')}`),
      422,
      'VALIDATION_FAILED',
    );
    await problem(await c.get('/api/entity-names?ids=not-an-id'), 422, 'VALIDATION_FAILED');
    await problem(await c.get('/api/entity-names'), 422, 'VALIDATION_FAILED');
    await problem(
      await c.get('/api/entity-names?ids=0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e&x=1'),
      422,
      'VALIDATION_FAILED',
    );
  });

  test('needs a session', async () => {
    await problem(
      await s.app.request('/api/entity-names?ids=0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e'),
      401,
      'UNAUTHENTICATED',
    );
  });
});

describe('GET /api/birth/lunar-to-solar', () => {
  const get = (q: string) => c.ok<LunarToSolar>(c.get(`/api/birth/lunar-to-solar?${q}`));
  const tz = 'tz=Asia%2FKuala_Lumpur';

  test('converts a 农历 date; a 闰月 is its own month', async () => {
    expect(await get(`year=2025&month=6&day=1&${tz}`)).toEqual({
      found: true,
      solar_date: '2025-06-25',
      datetime: '2025-06-25T00:00:00+08:00',
    });
    expect(await get(`year=2025&month=6&day=1&leap_month=true&time=09:30&${tz}`)).toEqual({
      found: true,
      solar_date: '2025-07-25',
      datetime: '2025-07-25T09:30:00+08:00',
    });
  });

  test('says found: false for a day the calendar lacks, instead of an error', async () => {
    // 2024 has a leap fourth month, not a leap sixth
    expect(await get(`year=2024&month=6&day=1&leap_month=true&${tz}`)).toEqual({
      found: false,
      solar_date: null,
      datetime: null,
    });
  });

  test('gives the same day the entity form stores on save', async () => {
    const lunar = { year: 2025, month: 6, day: 1, leap_month: true };
    const made = await entity({
      type: 'person',
      name: 'Born Leap',
      birth: {
        calendar: 'lunar',
        lunar,
        time: '09:30',
        tz: 'Asia/Kuala_Lumpur',
        time_known: 'exact',
      },
    });
    const dry = await get(`year=2025&month=6&day=1&leap_month=true&time=09:30&${tz}`);
    expect(made.birth?.datetime).toBe(dry.datetime);
    expect(made.birth_lunar).toEqual(lunar);
  });

  test('validates its query and needs a session; nothing is stored', async () => {
    const before = sqliteClient(s.ctx.db).prepare('SELECT count(*) AS n FROM entities').get();
    for (const q of [
      `year=1900&month=1&day=1&${tz}`,
      `year=2025&month=13&day=1&${tz}`,
      `year=2025&month=1&day=31&${tz}`,
      'year=2025&month=1&day=1',
      'year=2025&month=1&day=1&tz=Mars%2FOlympus',
      `year=2025&month=1&day=1&time=25:00&${tz}`,
      `year=2025&month=1&day=1&${tz}&extra=1`,
    ])
      await problem(await c.get(`/api/birth/lunar-to-solar?${q}`), 422, 'VALIDATION_FAILED');
    await problem(
      await s.app.request(`/api/birth/lunar-to-solar?year=2025&month=1&day=1&${tz}`),
      401,
      'UNAUTHENTICATED',
    );
    expect(sqliteClient(s.ctx.db).prepare('SELECT count(*) AS n FROM entities').get()).toEqual(
      before,
    );
  });
});
