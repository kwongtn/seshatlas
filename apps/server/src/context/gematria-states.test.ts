// MM.3c gematria typed states (SPEC 12.16, status 9.1): the chart needs the Hebrew spelling typed on the entity and nothing else, so its
// one state of a missing input is SPELLING_REQUIRED / spelling_missing. No birth, gender, place or time of day is read: BIRTH_*,
// GENDER_*, LONGITUDE_REQUIRED and DATE_OUT_OF_RANGE never happen, and no part is "unavailable" inside a computed chart (there is one
// table of values). The entity's `name` is never read, even when it is Hebrew; a Latin spelling is not an input of this chart. The rest
// are the options: OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID. Values are computed, not published.
import type { ChartState, EntityCharts, EntityDetail, EntityView } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { packs } from '../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import type { ChartSource } from './chart-options.js';
import { chartsAsOf, noonOf } from './charts.js';

let s: TestServer;
let c: TestClient;
const AS_OF = '2026-06-15';
const TZ = 'UTC';

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { gematria: { enabled: true } }));
}, 60_000);
afterAll(() => s.close());

const make = (body: Record<string, unknown>) =>
  c.ok<EntityView>(c.post('/api/entities', { type: 'person', name: 'Gem Subject', ...body }), 201);
const chart = async (id: string) =>
  (await c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts?as_of=${AS_OF}`))).charts.find(
    (x) => x.provider_id === 'gematria',
  );
const refusal = (code: string, reason: string) => ({
  provider_id: 'gematria',
  status: 'not_computable',
  code,
  reason,
  payload: null,
  rendered_text: null,
  provider_version: null,
  input_hash: null,
});

describe('SPELLING_REQUIRED: the one state of a missing input', () => {
  it('an entity with no spelling is SPELLING_REQUIRED / spelling_missing, and the page says the same with no snapshot', async () => {
    const e = await make({});
    expect(await chart(e.id)).toMatchObject(refusal('SPELLING_REQUIRED', 'spelling_missing'));
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'gematria')).toMatchObject({
      status: 'not_computable',
      code: 'SPELLING_REQUIRED',
      reason: 'spelling_missing',
    });
    expect(page.derived_charts.some((x) => x.provider_id === 'gematria')).toBe(false);
  });

  it('the name is never read: a name in Hebrew letters is not a spelling', async () => {
    const e = await make({ name: 'שלום' });
    expect(await chart(e.id)).toMatchObject(refusal('SPELLING_REQUIRED', 'spelling_missing'));
  });

  it('a spelling in Latin letters is not an input of this chart (no transliteration is built)', async () => {
    const e = await make({ spellings: { latin: 'Shalom' } });
    expect(await chart(e.id)).toMatchObject(refusal('SPELLING_REQUIRED', 'spelling_missing'));
  });

  it('a birth, a gender and a Latin spelling do not make up for it: still SPELLING_REQUIRED, never a BIRTH_* or GENDER_* state', async () => {
    const e = await make({
      gender: 'female',
      birth: {
        calendar: 'solar',
        datetime: '1990-07-15T12:00:00+00:00',
        tz: TZ,
        time_known: 'exact',
      },
      spellings: { latin: 'Tobias Lindqvist' },
    });
    expect(await chart(e.id)).toMatchObject(refusal('SPELLING_REQUIRED', 'spelling_missing'));
  });

  it('a Hebrew spelling is all it needs: no birth, no gender, no place, no time (computed, not a published value: שלום is 376)', async () => {
    const e = await make({ spellings: { hebrew: 'שלום' } });
    const x = await chart(e.id);
    expect(x).toMatchObject({ status: 'ok', code: null, reason: null, approximate_time: false });
    expect(((x?.payload ?? {}) as { values: Record<string, number> }).values.standard).toBe(376);
  });

  it('typing the spelling after the fact turns the state into a chart, and clearing it turns it back', async () => {
    const e = await make({});
    expect((await chart(e.id))?.code).toBe('SPELLING_REQUIRED');
    await c.ok(c.patch(`/api/entities/${e.id}`, { spellings: { hebrew: 'חי' } }));
    expect(await chart(e.id)).toMatchObject({ status: 'ok' });
    await c.ok(c.patch(`/api/entities/${e.id}`, { spellings: null }));
    expect(await chart(e.id)).toMatchObject(refusal('SPELLING_REQUIRED', 'spelling_missing'));
  });
});

describe('the options: OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID', () => {
  let person: EntityView;
  beforeAll(async () => {
    person = await make({ spellings: { hebrew: 'שלום' } });
  });

  // Not reachable through the API: the request schema refuses these at save, and the stored settings are parsed again at every read. The
  // mapping of the state is therefore held at the function the routes call.
  const subject = {
    birth: null,
    gender: null,
    type: 'person' as const,
    property: null,
    spellings: { hebrew: 'שלום' },
  };
  const run = async (gematria: Record<string, unknown>) => {
    const source = {
      tz: TZ,
      late_zi_next_day: false,
      ui_locale: 'en',
      charts: { gematria: { enabled: true, ...gematria } },
    } as unknown as ChartSource;
    const entries = await chartsAsOf(s.ctx, source, subject, { at: noonOf(AS_OF, TZ), tz: TZ });
    return entries.find((x) => x.state.provider_id === 'gematria');
  };
  const state = (e: Awaited<ReturnType<typeof run>>): ChartState | undefined => e?.state;

  it('a school the pack does not hold is SCHOOL_UNKNOWN, and one that is not text is OPTION_INVALID, with no snapshot and no echo of the value', async () => {
    const rows: [Record<string, unknown>, string, string][] = [
      [{ school: 'zzz-no-school' }, 'SCHOOL_UNKNOWN', 'school_unknown'],
      [{ school: 7 }, 'OPTION_INVALID', 'option_invalid'],
    ];
    for (const [bad, code, reason] of rows) {
      const e = await run(bad);
      expect(e?.snapshot, JSON.stringify(bad)).toBeNull();
      expect(state(e), JSON.stringify(bad)).toMatchObject({
        status: 'not_computable',
        code,
        reason,
      });
      expect(JSON.stringify(state(e))).not.toContain('zzz');
    }
    expect((await run({}))?.state).toMatchObject({ status: 'ok' });
    expect((await run({ school: 'default' }))?.state).toMatchObject({ status: 'ok' });
  });

  it('no pack at all (the built-in removed from the registry) is CHART_DATA_INVALID / chart_data_invalid, with no guess; the other systems are not touched', async () => {
    const before = await s.ctx.db.rows(
      s.ctx.db.select().from(packs).where(eq(packs.pack_id, 'gematria-default')),
    );
    expect(before).toHaveLength(1);
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'gematria-default')));
    await s.ctx.packs.reload();
    try {
      expect(await chart(person.id)).toMatchObject(
        refusal('CHART_DATA_INVALID', 'chart_data_invalid'),
      );
      const d = await c.ok<EntityCharts>(c.get(`/api/entities/${person.id}/charts?as_of=${AS_OF}`));
      expect(d.charts.map((x) => x.provider_id)).toEqual([
        'ziwei',
        'bazi',
        'western-astrology',
        'gematria',
      ]);
    } finally {
      for (const row of before) await s.ctx.db.exec(s.ctx.db.insert(packs).values(row));
      await s.ctx.packs.reload();
    }
    expect((await chart(person.id))?.status).toBe('ok');
  });
});
