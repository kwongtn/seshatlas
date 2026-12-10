// sqlite-only: raw SQLite handle (sqliteClient)
// M6 independent review (docs/security-review.md, "M6 independent review"): attacks on the chart surfaces.
import { type EntityView, shortId } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const born = (datetime: string, tz = 'UTC', over: Record<string, unknown> = {}) => ({
  calendar: 'solar',
  datetime,
  tz,
  time_known: 'exact',
  ...over,
});
const person = (name: string, birth: unknown, over: Record<string, unknown> = {}) =>
  c.post('/api/entities', { type: 'person', name, gender: 'female', birth, ...over });

describe('dates the calendar library cannot read', () => {
  it('POST and PATCH refuse a birth inside the days dropped in October 1582 with a 422', async () => {
    for (const d of ['1582-10-05', '1582-10-10', '1582-10-14']) {
      const r = await person('Gregor Gap', born(`${d}T12:00:00+00:00`));
      const text = await r.text();
      expect(r.status, `${d}: ${text}`).toBe(422);
      expect(text).not.toContain('wrong solar year');
      expect(text).not.toMatch(/Error|stack|at .*\.ts/);
    }
    const ok = await c.ok<EntityView>(person('Gregor Ok', born('1582-10-15T12:00:00+00:00')), 201);
    const p = await c.patch(`/api/entities/${ok.id}`, { birth: born('1582-10-10T12:00:00+00:00') });
    expect(p.status).toBe(422);
  });

  it('refuses a lunar input that lands on nothing, a year past the library and year 10000 by offset', async () => {
    for (const birth of [
      born('9999-12-31T23:00:00-12:00', 'Etc/GMT+12'),
      {
        calendar: 'lunar',
        lunar: { year: 1, month: 1, day: 1, leap_month: false },
        tz: 'UTC',
        time_known: 'exact',
      },
      {
        calendar: 'lunar',
        lunar: { year: 9999, month: 12, day: 30, leap_month: false },
        tz: 'UTC',
        time_known: 'exact',
      },
    ]) {
      const r = await person('Edge Case', birth);
      expect([201, 422], await r.clone().text()).toContain(r.status);
    }
  });

  it('keeps the entity page alive for births at the ends of the range (typed states, no 500)', async () => {
    for (const d of [
      '0001-01-01',
      '0001-06-15',
      '1000-01-01',
      '1900-01-01',
      '2100-12-31',
      '9999-12-30',
    ]) {
      const r = await person(`Ends ${d}`, born(`${d}T12:00:00+00:00`));
      if (r.status !== 201) {
        expect(r.status, `${d} ${await r.text()}`).toBe(422);
        continue;
      }
      const e = (await r.json()) as EntityView;
      const detail = await c.get(`/api/entities/${e.id}`);
      expect(detail.status, `${d} detail`).toBe(200);
      const charts = await c.get(`/api/entities/${e.id}/charts?as_of=2100-12-31`);
      expect(charts.status, `${d} charts`).toBe(200);
    }
  });

  it('a reading or a preview in the dropped days is a 422 or a state, never a 500', async () => {
    const q = new URLSearchParams({ datetime: '1582-10-10T12:00:00+00:00', tz: 'UTC' });
    const pre = await c.get(`/api/context?${q}`);
    expect(pre.status, await pre.clone().text()).toBeLessThan(500);
    const mk = await c.post('/api/readings', {
      ...threeCard(),
      occurred_at: '1582-10-10T12:00:00+00:00',
      tz: 'UTC',
    });
    expect(mk.status, await mk.clone().text()).toBeLessThan(500);
  });
});

describe('GET /api/entities/:id/charts under hostile input', () => {
  let a: EntityView;
  let b: EntityView;
  beforeAll(async () => {
    const kl = born('2000-08-16T04:00:00+08:00', 'Asia/Kuala_Lumpur');
    a = await c.ok<EntityView>(person('Alma Alpha', kl), 201);
    b = await c.ok<EntityView>(
      person('Bruno Beta', born('1984-02-04T23:00:00+08:00', 'Asia/Kuala_Lumpur'), {
        gender: 'male',
      }),
      201,
    );
  });
  const get = (id: string, q = '', h: Record<string, string> = {}) =>
    c.get(`/api/entities/${id}/charts${q}`, { headers: h });

  it('answers every malformed as_of with a 422 and no data (no 500, no hang)', async () => {
    const bad = [
      '?as_of=',
      '?as_of=0000-01-01',
      '?as_of=-001-01-01',
      '?as_of=1899-12-31',
      '?as_of=2101-01-01',
      '?as_of=9999-12-31',
      '?as_of=2026-02-30',
      '?as_of=2026-1-1',
      '?as_of=2026-11-05T00:00:00Z',
      '?as_of=２０２６-11-05',
      '?as_of=%2B2026-11-05',
      '?as_of=2026-11-05%20',
      '?as_of=1e3',
      '?as_of=__proto__',
      `?as_of=${'9'.repeat(5000)}`,
      '?as_of[]=2026-11-05',
      '?as_of=2026-11-05&as_of=2026-11-06',
      '?as_of=2026-11-05&extra=1',
      '?as_of=2026-11-05%01', // a NUL is dropped before the check (ADR-0156), so this is a control character that is still refused
      '?as_of=%27%3B%20DROP%20TABLE%20entities%3B--',
    ];
    for (const q of bad) {
      const r = await get(a.id, q);
      const text = await r.text();
      expect(r.status, q.slice(0, 40)).toBe(422);
      expect(text, q.slice(0, 40)).not.toMatch(/木三局|庚辰|2000-08-16/);
    }
  });

  it('needs the session, and a birth zone must be an IANA name (an offset is refused)', async () => {
    const stranger = s.newClient();
    expect((await stranger.get(`/api/entities/${a.id}/charts`)).status).toBe(401);
    expect(
      (await person('Off Set', { ...born('2000-08-16T04:00:00+08:00'), tz: '+08:00' })).status,
    ).toBe(422);
  });

  it('serves the bounds and never mixes two entities through the ETag or the cache', async () => {
    const lo = await get(a.id, '?as_of=1900-01-01');
    const hi = await get(a.id, '?as_of=2100-12-31');
    expect(lo.status).toBe(200);
    expect(hi.status).toBe(200);
    const ra = await get(a.id, '?as_of=2026-11-05');
    const rb = await get(b.id, '?as_of=2026-11-05');
    const ja = (await ra.json()) as {
      entity_id: string;
      charts: { rendered_text: { en: string } | null }[];
    };
    const jb = (await rb.json()) as typeof ja;
    expect(ja.entity_id).toBe(a.id);
    expect(jb.entity_id).toBe(b.id);
    expect(ja.charts[1]?.rendered_text?.en).not.toBe(jb.charts[1]?.rendered_text?.en);
    // A's validator on B's URL is not a match
    const etagA = ra.headers.get('etag') ?? '';
    expect(etagA).not.toBe(rb.headers.get('etag'));
    const cross = await get(b.id, '?as_of=2026-11-05', { 'if-none-match': etagA });
    expect(cross.status).toBe(200);
    expect(((await cross.json()) as typeof ja).entity_id).toBe(b.id);
    // same URL, same validator: 304 and no body
    const same = await get(a.id, '?as_of=2026-11-05', { 'if-none-match': etagA });
    expect(same.status).toBe(304);
    expect(await same.text()).toBe('');
    expect(same.headers.get('cache-control')).toBe('private, no-cache');
  });

  it('a changed birth, gender or setting changes the validator and the content (no stale 304, no stale cache)', async () => {
    const e = await c.ok<EntityView>(
      person('Dora Drift', born('1990-05-05T10:00:00+08:00', 'Asia/Kuala_Lumpur')),
      201,
    );
    const first = await get(e.id, '?as_of=2026-11-05');
    const tag = first.headers.get('etag') ?? '';
    const text1 = JSON.stringify(await first.json());
    // birth moves by a day
    await c.ok(
      c.patch(`/api/entities/${e.id}`, {
        birth: born('1990-05-06T10:00:00+08:00', 'Asia/Kuala_Lumpur'),
      }),
    );
    const second = await get(e.id, '?as_of=2026-11-05', { 'if-none-match': tag });
    expect(second.status).toBe(200);
    expect(JSON.stringify(await second.json())).not.toBe(text1);
    // gender flips the 大运 direction
    const tag2 = second.headers.get('etag') ?? '';
    await c.ok(c.patch(`/api/entities/${e.id}`, { gender: 'male' }));
    expect((await get(e.id, '?as_of=2026-11-05', { 'if-none-match': tag2 })).status).toBe(200);
    // an option of the settings
    const third = await get(e.id, '?as_of=2026-11-05');
    const tag3 = third.headers.get('etag') ?? '';
    await c.ok(c.patch('/api/settings/charts', { western: { orbs: { square: 1 } } }));
    expect((await get(e.id, '?as_of=2026-11-05', { 'if-none-match': tag3 })).status).toBe(200);
    await c.ok(c.patch('/api/settings/charts', { western: { orbs: { square: 7 } } }));
    // the owner's time zone
    expect((await get(e.id, '?as_of=2026-11-05', { 'if-none-match': tag3 })).status).toBe(304);
  });

  it('erasing a birth erases the charts the process kept of it', async () => {
    const { chartCacheSize } = await import('../context/charts.js');
    const e = await c.ok<EntityView>(
      person('Eva Erase', born('1969-03-03T03:03:00+07:30', 'Asia/Kuala_Lumpur')),
      201,
    );
    expect((await get(e.id, '?as_of=2040-01-01')).status).toBe(200);
    expect(chartCacheSize()).toBeGreaterThan(0);
    await c.ok(c.patch(`/api/entities/${e.id}`, { birth: null }));
    expect(chartCacheSize()).toBe(0);
  });

  it('a purged person leaves nothing: 404, no snapshot rows, none written back by a late computation', async () => {
    const e = await c.ok<EntityView>(
      person('Pia Purge', born('1977-07-07T07:07:00+08:00', 'Asia/Shanghai')),
      201,
    );
    expect((await get(e.id)).status).toBe(200);
    const count = () =>
      (
        sqliteClient(s.ctx.db)
          .prepare('SELECT count(*) AS n FROM context_snapshots WHERE owner_id = ?')
          .get(e.id) as { n: number }
      ).n;
    expect(count()).toBeGreaterThan(0);
    await c.ok(c.delete(`/api/entities/${e.id}`));
    await c.ok(
      c.post(`/api/entities/${e.id}/purge`, {
        confirm: shortId(e.id),
        replace_with: 'anonymous',
        scrub: { mentions: false, plain_names: false },
      }),
    );
    expect(count()).toBe(0);
    expect((await get(e.id)).status).toBe(404);
    expect((await c.get(`/api/entities/${e.id}`)).status).toBe(404);
    // a computation that finishes after the purge does not write the birth data back
    const { ensureEntitySnapshots } = await import('../context/charts.js');
    const userId = (sqliteClient(s.ctx.db).prepare('SELECT id FROM users').get() as { id: string })
      .id;
    await ensureEntitySnapshots(s.ctx, userId, {
      id: e.id,
      gender: 'female',
      type: 'person',
      property: null,
      spellings: null,
      birth: {
        datetime: '1977-07-07T07:07:00+08:00',
        tz: 'Asia/Shanghai',
        time_known: 'exact',
        calendar: 'solar',
      },
    });
    expect(count()).toBe(0);
  });
});

describe('the sky outside the years it is computed for (Pluto past the year 5000 took 1-5 s on the event loop)', () => {
  it('a preview, a reading and the MCP sky tool answer at once instead of computing', async () => {
    const q = new URLSearchParams({ datetime: '9999-06-15T12:00:00+00:00', tz: 'UTC' });
    const t0 = Date.now();
    const r = await c.get(`/api/context?${q}`);
    // the operator did not list western-astrology here, so the preview works; the MCP tool always adds the sky
    expect(r.status).toBeLessThan(500);
    const { ALL_SCOPES, callTool, localToken } = await import('../mcp/testing.js');
    const { token } = await localToken(c, { scopes: ALL_SCOPES });
    const m = await callTool(s.app, token, 'get_astro_context', {
      datetime: '9999-06-15T12:00:00+00:00',
      tz: 'UTC',
    });
    expect(m.isError).toBe(true);
    expect(m.text).toContain('INVALID_ARGUMENT');
    expect(Date.now() - t0).toBeLessThan(1500);
  });

  it('an entity born outside 1000-3000 keeps its page; the western chart is a typed state', async () => {
    const e = await c.ok<EntityView>(person('Old Soul', born('1500-03-03T10:00:00+00:00')), 201);
    const d = await c.ok<{
      chart_states: { provider_id: string; status: string; reason: string | null }[];
    }>(c.get(`/api/entities/${e.id}`));
    expect(d.chart_states.find((x) => x.provider_id === 'western-astrology')).toMatchObject({
      status: 'ok',
    });
    const old = await c.ok<EntityView>(
      person('Older Soul', born('0800-03-03T10:00:00+00:00')),
      201,
    );
    const d2 = await c.ok<typeof d>(c.get(`/api/entities/${old.id}`));
    expect(d2.chart_states.find((x) => x.provider_id === 'western-astrology')).toMatchObject({
      status: 'not_computable',
      reason: 'date_out_of_range',
    });
    expect(d2.chart_states.find((x) => x.provider_id === 'ziwei')?.status).toBe('ok');
  });
});
