// MM.7 typed states (SPEC 12.14, status 9.1): a Feng Shui chart that cannot be computed is a state with an exact `code` and
// `reason`, never a guess and never an error. It has THREE blocks and is computed when at least one of `kua` (a birth and a gender)
// and `flying_stars` (a facing, and a period typed or a birth to read it from) can be; the `annual` block needs a typed target and
// never decides. When no block can be computed the code is that of the entity's OWN missing input, which needs its type: a property
// with nothing typed is FACING_REQUIRED (not "add a gender"), any other type is GENDER_REQUIRED or BIRTH_REQUIRED. The codes held
// here: FACING_REQUIRED, PERIOD_REQUIRED, GENDER_REQUIRED, BIRTH_REQUIRED, GENDER_UNSUPPORTED, BIRTH_TIME_UNKNOWN,
// DATE_OUT_OF_RANGE, TARGET_REQUIRED (inside `annual`), OPTION_INVALID and SCHOOL_UNKNOWN. Values are computed, not published.
import type { ChartState, EntityCharts, EntityDetail, EntityView } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import type { ChartSource } from './chart-options.js';
import { chartsAsOf, noonOf } from './charts.js';

let s: TestServer;
let c: TestClient;
const AS_OF = '2026-06-15';
const TZ = 'Asia/Shanghai';

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { feng_shui: { enabled: true } }));
}, 60_000);
afterAll(() => s.close());

const born = (datetime: string, time_known = 'exact', tz = TZ) => ({
  calendar: 'solar',
  datetime,
  tz,
  time_known,
});
const make = (body: Record<string, unknown>) =>
  c.ok<EntityView>(c.post('/api/entities', { name: 'Fen Subject', ...body }), 201);
const chart = async (id: string) =>
  (await c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts?as_of=${AS_OF}`))).charts.find(
    (x) => x.provider_id === 'feng-shui',
  );
const refusal = (code: string, reason: string) => ({
  provider_id: 'feng-shui',
  status: 'not_computable',
  code,
  reason,
  payload: null,
  rendered_text: null,
  provider_version: null,
  input_hash: null,
});
type Block = { status: string; reason?: string; [k: string]: unknown };
const blocks = (x: Awaited<ReturnType<typeof chart>>) =>
  x?.payload as { kua: Block; flying_stars: Block; annual: Block; approximate_time: boolean };

describe('the entity type decides which input a chart with no block asks for', () => {
  it('a property with nothing typed is FACING_REQUIRED / facing_missing, not a request for a gender (the page says the same, with no snapshot)', async () => {
    const e = await make({ type: 'property' });
    expect(await chart(e.id)).toMatchObject(refusal('FACING_REQUIRED', 'facing_missing'));
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'feng-shui')).toMatchObject({
      status: 'not_computable',
      code: 'FACING_REQUIRED',
      reason: 'facing_missing',
    });
    expect(page.derived_charts.some((x) => x.provider_id === 'feng-shui')).toBe(false);
  });

  it('a period alone is not a facing: still FACING_REQUIRED', async () => {
    const e = await make({ type: 'property', property: { period: 9 } });
    expect(await chart(e.id)).toMatchObject(refusal('FACING_REQUIRED', 'facing_missing'));
  });

  it('a person with nothing typed is GENDER_REQUIRED / gender_missing, and a person with a gender and no birth is BIRTH_REQUIRED / birth_missing', async () => {
    const none = await make({ type: 'person' });
    expect(await chart(none.id)).toMatchObject(refusal('GENDER_REQUIRED', 'gender_missing'));
    const noBirth = await make({ type: 'person', gender: 'male' });
    expect(await chart(noBirth.id)).toMatchObject(refusal('BIRTH_REQUIRED', 'birth_missing'));
    const noGender = await make({ type: 'person', birth: born('1981-06-15T12:00:00+08:00') });
    expect(await chart(noGender.id)).toMatchObject(refusal('GENDER_REQUIRED', 'gender_missing'));
    // every other type behaves as a person does: the facing is asked of a property only
    for (const type of ['pet', 'project', 'organization', 'event', 'other']) {
      const e = await make({ type });
      expect((await chart(e.id))?.code, type).toBe('GENDER_REQUIRED');
    }
  });

  it('a facing and no period and no birth is PERIOD_REQUIRED / period_missing: the facing is there, the period is what is asked', async () => {
    const e = await make({ type: 'property', property: { facing_degrees: 165 } });
    expect(await chart(e.id)).toMatchObject(refusal('PERIOD_REQUIRED', 'period_missing'));
    // type it, or give the date the property began, and the chart is computed
    const typed = await make({ type: 'property', property: { facing_degrees: 165, period: 9 } });
    expect(await chart(typed.id)).toMatchObject({ status: 'ok', code: null, reason: null });
    const dated = await make({
      type: 'property',
      property: { facing_degrees: 165 },
      birth: born('2005-06-15T12:00:00+08:00', 'date_only'),
    });
    const d = blocks(await chart(dated.id));
    expect(d.flying_stars).toMatchObject({ status: 'ok', period: { number: 8, source: 'date' } });
    expect(d.kua).toEqual({ status: 'unavailable', reason: 'gender_missing' });
  });
});

describe('the Kua block: GENDER_UNSUPPORTED, BIRTH_TIME_UNKNOWN, DATE_OUT_OF_RANGE', () => {
  it('a gender `other` is GENDER_UNSUPPORTED / gender_unsupported until the shared gender_other_as setting is set; then it is read like 八字 reads it', async () => {
    const e = await make({
      type: 'person',
      gender: 'other',
      birth: born('1981-06-15T12:00:00+08:00'),
    });
    expect(await chart(e.id)).toMatchObject(refusal('GENDER_UNSUPPORTED', 'gender_unsupported'));
    const before = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(before.derived_charts.some((x) => x.provider_id === 'feng-shui')).toBe(false);
    try {
      // the setting of the ziwei group, shared: nothing in the feng_shui group carries it
      await c.ok(c.patch('/api/settings/charts', { ziwei: { gender_other_as: 'female' } }));
      const f = await chart(e.id);
      // 1981 female: raw 5 becomes 8 (computed, not a published value)
      expect(blocks(f).kua).toMatchObject({ status: 'ok', year: 1981, raw: 5, number: 8 });
      await c.ok(c.patch('/api/settings/charts', { ziwei: { gender_other_as: 'male' } }));
      const m = await chart(e.id);
      expect(blocks(m).kua).toMatchObject({ status: 'ok', year: 1981, raw: 1, number: 1 });
      expect(m?.input_hash).not.toBe(f?.input_hash);
    } finally {
      await c.ok(c.patch('/api/settings/charts', { ziwei: { gender_other_as: null } }));
    }
    expect(await chart(e.id)).toMatchObject(refusal('GENDER_UNSUPPORTED', 'gender_unsupported'));
  });

  it('a date-only or unknown time on the 立春 day is BIRTH_TIME_UNKNOWN / birth_time_unknown, and the day before is computed (2024-02-04: the year changes at 16:27)', async () => {
    for (const time_known of ['date_only', 'unknown']) {
      const e = await make({
        type: 'person',
        gender: 'male',
        birth: born('2024-02-04T12:00:00+08:00', time_known),
      });
      expect(await chart(e.id), time_known).toMatchObject(
        refusal('BIRTH_TIME_UNKNOWN', 'birth_time_unknown'),
      );
      const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
      expect(page.chart_states.find((x) => x.provider_id === 'feng-shui')).toMatchObject({
        code: 'BIRTH_TIME_UNKNOWN',
        reason: 'birth_time_unknown',
      });
      expect(page.derived_charts.some((x) => x.provider_id === 'feng-shui')).toBe(false);
    }
    const before = await make({
      type: 'person',
      gender: 'male',
      birth: born('2024-02-03T12:00:00+08:00', 'date_only'),
    });
    expect(blocks(await chart(before.id)).kua).toMatchObject({ year: 2023, number: 4 });
    // the lunar new year has no time of day at the day level: it is read from the date
    try {
      await c.ok(
        c.patch('/api/settings/charts', { feng_shui: { year_boundary: 'lunar_new_year' } }),
      );
      const e = await make({
        type: 'person',
        gender: 'male',
        birth: born('2024-02-04T12:00:00+08:00', 'date_only'),
      });
      expect(blocks(await chart(e.id)).kua).toMatchObject({
        status: 'ok',
        year: 2023,
        year_boundary: 'lunar_new_year',
        number: 4,
      });
    } finally {
      await c.ok(c.patch('/api/settings/charts', { feng_shui: { year_boundary: null } }));
    }
  });

  it('a property with a facing and a date on the 立春 day that turns a period (2024-02-04, date only) is BIRTH_TIME_UNKNOWN too; a 立春 day inside one period is computed (2023-02-04)', async () => {
    const turns = await make({
      type: 'property',
      property: { facing_degrees: 165 },
      birth: born('2024-02-04T12:00:00+08:00', 'date_only'),
    });
    expect(await chart(turns.id)).toMatchObject(
      refusal('BIRTH_TIME_UNKNOWN', 'birth_time_unknown'),
    );
    const stays = await make({
      type: 'property',
      property: { facing_degrees: 165 },
      birth: born('2023-02-04T12:00:00+08:00', 'date_only'),
    });
    expect(blocks(await chart(stays.id)).flying_stars).toMatchObject({
      status: 'ok',
      period: { number: 8, source: 'date' },
    });
  });

  it('a birth before 1582-10-15 or after 2400-12-31 is DATE_OUT_OF_RANGE / date_out_of_range, and both edges are computed', async () => {
    // UTC: Asia/Shanghai had a local mean time before 1901, which the offset check of the entity refuses
    const at = (day: string) =>
      make({
        type: 'person',
        gender: 'male',
        birth: born(`${day}T12:00:00+00:00`, 'exact', 'UTC'),
      });
    // 1582-10-14 never reaches here: the entity itself refuses the days the Gregorian reform dropped
    for (const day of ['1500-01-01', '1582-10-04', '2401-01-01']) {
      const e = await at(day);
      expect(await chart(e.id), day).toMatchObject(
        refusal('DATE_OUT_OF_RANGE', 'date_out_of_range'),
      );
    }
    for (const day of ['1582-10-15', '2400-12-31']) {
      const e = await at(day);
      expect(await chart(e.id), day).toMatchObject({ status: 'ok', code: null });
    }
  });

  it('an approximate time is computed and flagged where the Kua year read it (the 立春 day), and a known time is not flagged', async () => {
    const e = await make({
      type: 'person',
      gender: 'male',
      birth: born('2024-02-04T12:00:00+08:00', 'approximate'),
    });
    const f = await chart(e.id);
    expect(f).toMatchObject({ status: 'ok', approximate_time: true });
    expect(blocks(f).approximate_time).toBe(true);
    expect(f?.rendered_text?.en).toContain('Birth time is approximate');
    const known = await make({
      type: 'person',
      gender: 'male',
      birth: born('2024-02-04T12:00:00+08:00', 'exact'),
    });
    expect(await chart(known.id)).toMatchObject({ status: 'ok', approximate_time: false });
  });
});

describe('the annual block: TARGET_REQUIRED inside the payload, and nowhere else', () => {
  it('is absent until a target is typed, never a default: the chart is ok and the block says target_required; the target comes and goes with the setting', async () => {
    const e = await make({
      type: 'person',
      gender: 'male',
      birth: born('1981-06-15T12:00:00+08:00'),
    });
    const off = await chart(e.id);
    expect(off).toMatchObject({ status: 'ok', code: null, reason: null });
    expect(blocks(off).annual).toEqual({ status: 'unavailable', reason: 'target_required' });
    expect(((off?.payload ?? {}) as { options: { target: unknown } }).options.target).toBeNull();
    expect(off?.rendered_text?.en).not.toContain('Tai Sui');
    try {
      await c.ok(c.patch('/api/settings/charts', { feng_shui: { target: '2026' } }));
      const on = await chart(e.id);
      expect(blocks(on).annual).toMatchObject({ status: 'ok', target: '2026', year: 2026 });
      expect(blocks(on).annual).not.toHaveProperty('month'); // a year has no month
      expect(on?.rendered_text?.en).toContain('Tai Sui');
      expect(on?.input_hash).not.toBe(off?.input_hash);
      // the same entity with the target cleared reads as it did
      await c.ok(c.patch('/api/settings/charts', { feng_shui: { target: null } }));
      const again = await chart(e.id);
      expect(blocks(again).annual).toEqual({ status: 'unavailable', reason: 'target_required' });
      expect(again?.input_hash).toBe(off?.input_hash);
    } finally {
      await c.ok(c.patch('/api/settings/charts', { feng_shui: { target: null } }));
    }
  });

  it('a target outside the supported dates is a block that says date_out_of_range, while the other blocks are computed', async () => {
    const e = await make({
      type: 'person',
      gender: 'male',
      birth: born('1981-06-15T12:00:00+08:00'),
    });
    try {
      for (const target of ['1500', '2401', '1582-10-14', '2401-01-01']) {
        await c.ok(c.patch('/api/settings/charts', { feng_shui: { target } }));
        const f = await chart(e.id);
        expect(f, target).toMatchObject({ status: 'ok', code: null });
        expect(blocks(f).annual, target).toEqual({
          status: 'unavailable',
          reason: 'date_out_of_range',
        });
        expect(blocks(f).kua.status).toBe('ok');
      }
    } finally {
      await c.ok(c.patch('/api/settings/charts', { feng_shui: { target: null } }));
    }
  });
});

describe('a value the request schema would refuse, reached the only way it can be (a source that was not parsed)', () => {
  // Not reachable through the API: the request schema refuses these at save, and the stored settings are parsed again at every
  // read. The mapping of the state is therefore held at the function the routes call.
  const subject = {
    birth: {
      datetime: '1981-06-15T12:00:00+08:00',
      tz: TZ,
      time_known: 'exact' as const,
    },
    gender: 'male' as const,
    type: 'person' as const,
    property: null,
    spellings: null,
  };
  const run = async (feng_shui: Record<string, unknown>) => {
    const source = {
      tz: TZ,
      late_zi_next_day: false,
      ui_locale: 'en',
      charts: { feng_shui: { enabled: true, ...feng_shui } },
    } as unknown as ChartSource;
    const entries = await chartsAsOf(s.ctx, source, subject, {
      at: noonOf(AS_OF, TZ),
      tz: TZ,
    });
    return entries.find((x) => x.state.provider_id === 'feng-shui');
  };
  const state = (e: Awaited<ReturnType<typeof run>>): ChartState | undefined => e?.state;

  it('a year boundary, a target or a school the code or the pack does not hold is OPTION_INVALID or SCHOOL_UNKNOWN, with no snapshot and no echo of the value', async () => {
    const rows: [Record<string, unknown>, string, string][] = [
      [{ year_boundary: 'solar-zzz' }, 'OPTION_INVALID', 'option_invalid'],
      [{ target: '2026-02-30' }, 'OPTION_INVALID', 'option_invalid'],
      [{ target: 'zzz' }, 'OPTION_INVALID', 'option_invalid'],
      [{ target: 2026 }, 'OPTION_INVALID', 'option_invalid'],
      [{ school: 'zzz-no-school' }, 'SCHOOL_UNKNOWN', 'school_unknown'],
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
  });
});
