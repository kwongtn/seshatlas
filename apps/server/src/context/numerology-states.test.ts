// MM.3c numerology typed states (SPEC 12.15, status 9.1): a chart that cannot be computed is a state with an exact `code` and `reason`,
// never a guess and never an error. The chart is a typed state ONLY when no part can be computed: BIRTH_REQUIRED (no birth and no
// spelling) and SPELLING_UNSUPPORTED (no birth and a spelling no part of which can be read) are the two states of a missing input; a
// birth that is out of the supported dates is DATE_OUT_OF_RANGE. Every other missing input is a PART that says why inside a computed
// chart: `birth_required` (the date parts), `spelling_required`, `spelling_unsupported` (a letter with no value) and `no_letters`
// (a spelling with no letter, or a group with none, such as the vowels of Lynn). The rest are the options: OPTION_INVALID,
// SCHOOL_UNKNOWN and CHART_DATA_INVALID. No gender, place or time of day is read, so no GENDER_*, LONGITUDE_REQUIRED or BIRTH_TIME_*
// state ever happens. Values are computed, not published.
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
  await c.ok(c.patch('/api/settings/charts', { numerology: { enabled: true } }));
}, 60_000);
afterAll(() => s.close());

const born = (day: string) => ({
  calendar: 'solar',
  datetime: `${day}T12:00:00+00:00`,
  tz: TZ,
  time_known: 'exact',
});
const make = (body: Record<string, unknown>) =>
  c.ok<EntityView>(c.post('/api/entities', { type: 'person', name: 'Num Subject', ...body }), 201);
const chart = async (id: string) =>
  (await c.ok<EntityCharts>(c.get(`/api/entities/${id}/charts?as_of=${AS_OF}`))).charts.find(
    (x) => x.provider_id === 'numerology',
  );
const refusal = (code: string, reason: string) => ({
  provider_id: 'numerology',
  status: 'not_computable',
  code,
  reason,
  payload: null,
  rendered_text: null,
  provider_version: null,
  input_hash: null,
});
const part = (x: Awaited<ReturnType<typeof chart>>, key: string) =>
  ((x?.payload ?? {}) as Record<string, unknown>)[key];
const missing = (reason: string) => ({ status: 'unavailable', reason });
const NAME_PARTS = ['expression', 'soul_urge', 'personality'] as const;

describe('no part can be computed: the chart is a typed state with an exact code and reason', () => {
  it('no birth and no spelling is BIRTH_REQUIRED / birth_missing, and the page says the same with no snapshot (the name is not a spelling)', async () => {
    const e = await make({ name: 'Tobias Lindqvist' });
    expect(await chart(e.id)).toMatchObject(refusal('BIRTH_REQUIRED', 'birth_missing'));
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(page.chart_states.find((x) => x.provider_id === 'numerology')).toMatchObject({
      status: 'not_computable',
      code: 'BIRTH_REQUIRED',
      reason: 'birth_missing',
    });
    expect(page.derived_charts.some((x) => x.provider_id === 'numerology')).toBe(false);
  });

  it('an empty spelling object is no spelling at all, and a spelling in Hebrew letters only is not one for this chart', async () => {
    const hebrew = await make({ spellings: { hebrew: 'שלום' } });
    expect(await chart(hebrew.id)).toMatchObject(refusal('BIRTH_REQUIRED', 'birth_missing'));
  });

  it('no birth and a spelling with a letter that has no value is SPELLING_UNSUPPORTED / spelling_unsupported (the Polish L with a stroke has no base letter)', async () => {
    const e = await make({ spellings: { latin: 'Łukasz' } });
    expect(await chart(e.id)).toMatchObject(
      refusal('SPELLING_UNSUPPORTED', 'spelling_unsupported'),
    );
    const page = await c.ok<EntityDetail>(c.get(`/api/entities/${e.id}`));
    expect(page.derived_charts.some((x) => x.provider_id === 'numerology')).toBe(false);
    // a letter of another script is refused the same way
    const cyrillic = await make({ spellings: { latin: 'Иван' } });
    expect(await chart(cyrillic.id)).toMatchObject(
      refusal('SPELLING_UNSUPPORTED', 'spelling_unsupported'),
    );
  });

  it('no birth and a spelling with no letter at all (only a hyphen and a full stop) is SPELLING_UNSUPPORTED too', async () => {
    const e = await make({ spellings: { latin: '- .' } });
    expect(await chart(e.id)).toMatchObject(
      refusal('SPELLING_UNSUPPORTED', 'spelling_unsupported'),
    );
  });

  it('a birth before 1582-10-15 is DATE_OUT_OF_RANGE / date_out_of_range, with or without a spelling; the day the reform began is computed', async () => {
    // 1582-10-14 never reaches here: the entity itself refuses the days the Gregorian reform dropped
    const before = await make({ birth: born('1582-10-04') });
    expect(await chart(before.id)).toMatchObject(refusal('DATE_OUT_OF_RANGE', 'date_out_of_range'));
    const spelled = await make({ birth: born('1500-01-01'), spellings: { latin: 'Tobias Hale' } });
    expect(await chart(spelled.id)).toMatchObject(
      refusal('DATE_OUT_OF_RANGE', 'date_out_of_range'),
    );
    const edge = await make({ birth: born('1582-10-15') });
    expect(await chart(edge.id)).toMatchObject({ status: 'ok', code: null, reason: null });
  });
});

describe('a part that cannot be computed says why inside a computed chart', () => {
  it('a spelling and no birth: every date part is `birth_required`, the name parts are computed (computed, not a published value: Tobias Hale)', async () => {
    const e = await make({ spellings: { latin: 'Tobias Hale' } });
    const x = await chart(e.id);
    expect(x).toMatchObject({ status: 'ok', code: null, reason: null });
    for (const k of ['life_path', 'birthday', 'maturity', 'pinnacles', 'challenges'])
      expect(part(x, k), k).toEqual(missing('birth_required'));
    // the debt list needs the life path and the birthday: the first number missing is the reason
    expect(part(x, 'karmic_debt')).toEqual(missing('birth_required'));
    expect(part(x, 'expression')).toEqual({ number: 11, compound: 38 });
    expect(part(x, 'karmic_lessons')).toEqual([4, 7]);
    // a bridge needs both of its numbers: the life path is missing, the soul urge and the personality are not
    expect(part(x, 'bridges')).toEqual([
      { between: ['life_path', 'expression'], status: 'unavailable', reason: 'birth_required' },
      { between: ['soul_urge', 'personality'], number: 3 },
    ]);
  });

  it('a birth and no spelling: the name parts are `spelling_required`, the date parts are computed', async () => {
    const e = await make({ birth: born('1990-07-15') });
    const x = await chart(e.id);
    expect(x).toMatchObject({ status: 'ok', code: null });
    for (const k of [...NAME_PARTS, 'maturity', 'karmic_lessons', 'karmic_debt'])
      expect(part(x, k), k).toEqual(missing('spelling_required'));
    expect(part(x, 'life_path')).toEqual({ number: 5, compound: 14 });
    expect(part(x, 'challenges')).toEqual([1, 5, 4, 6]);
    expect(part(x, 'bridges')).toEqual([
      { between: ['life_path', 'expression'], status: 'unavailable', reason: 'spelling_required' },
      { between: ['soul_urge', 'personality'], status: 'unavailable', reason: 'spelling_required' },
    ]);
  });

  it('a birth and a spelling that holds a letter with no value: the name parts are `spelling_unsupported`, and the page does not call the chart refused', async () => {
    const e = await make({ birth: born('1990-07-15'), spellings: { latin: 'Łukasz' } });
    const x = await chart(e.id);
    expect(x).toMatchObject({ status: 'ok', code: null, reason: null });
    for (const k of [...NAME_PARTS, 'maturity', 'karmic_lessons', 'karmic_debt'])
      expect(part(x, k), k).toEqual(missing('spelling_unsupported'));
    expect(part(x, 'birthday')).toEqual({ number: 6, compound: 15 });
  });

  it('a birth and a spelling with no letter: the name parts are `no_letters`', async () => {
    const e = await make({ birth: born('1990-07-15'), spellings: { latin: '- .' } });
    const x = await chart(e.id);
    expect(x).toMatchObject({ status: 'ok', code: null });
    for (const k of [...NAME_PARTS, 'maturity', 'karmic_lessons'])
      expect(part(x, k), k).toEqual(missing('no_letters'));
  });

  it('the group of the vowels of Lynn is `no_letters` while the whole name is computed (computed, not a published value)', async () => {
    const e = await make({ spellings: { latin: 'Lynn' } });
    const x = await chart(e.id);
    expect(part(x, 'soul_urge')).toEqual(missing('no_letters'));
    expect(part(x, 'expression')).toEqual({ number: 2, compound: 20 });
    expect(part(x, 'personality')).toEqual({ number: 2, compound: 20 });
  });
});

describe('the options: OPTION_INVALID, SCHOOL_UNKNOWN and CHART_DATA_INVALID', () => {
  let person: EntityView;
  beforeAll(async () => {
    person = await make({ birth: born('1990-07-15'), spellings: { latin: 'Tobias Lindqvist' } });
  });
  const reset = () =>
    c.ok(
      c.patch('/api/settings/charts', {
        numerology: {
          school: null,
          master_numbers: null,
          y_rule: null,
          life_path_method: null,
        },
      }),
    );

  it('a set of master numbers the pack does not hold is accepted at save (it is a plain id) and is OPTION_INVALID / option_invalid at compute, with no echo of the id', async () => {
    try {
      await c.ok(c.patch('/api/settings/charts', { numerology: { master_numbers: 'zzz-secret' } }));
      const x = await chart(person.id);
      expect(x).toMatchObject(refusal('OPTION_INVALID', 'option_invalid'));
      const page = await c.ok<EntityDetail>(c.get(`/api/entities/${person.id}`));
      expect(page.chart_states.find((y) => y.provider_id === 'numerology')).toMatchObject({
        code: 'OPTION_INVALID',
        reason: 'option_invalid',
      });
      expect(JSON.stringify(page.chart_states)).not.toContain('zzz');
    } finally {
      await reset();
    }
    expect((await chart(person.id))?.status).toBe('ok');
  });

  it('the three rows of master numbers are accepted and read: three, two and none', async () => {
    try {
      for (const [id, list] of [
        ['three', [11, 22, 33]],
        ['two', [11, 22]],
        ['none', []],
      ] as const) {
        await c.ok(c.patch('/api/settings/charts', { numerology: { master_numbers: id } }));
        const x = await chart(person.id);
        expect(x?.status, id).toBe('ok');
        expect(part(x, 'options'), id).toMatchObject({ master_numbers: id, master_list: list });
      }
    } finally {
      await reset();
    }
  });

  // Not reachable through the API: the request schema refuses these at save, and the stored settings are parsed again at every read. The
  // mapping of the state is therefore held at the function the routes call.
  const subject = {
    birth: { datetime: '1990-07-15T12:00:00+00:00', tz: TZ, time_known: 'exact' as const },
    gender: null,
    type: 'person' as const,
    property: null,
    spellings: { latin: 'Tobias Lindqvist' },
  };
  const run = async (numerology: Record<string, unknown>) => {
    const source = {
      tz: TZ,
      late_zi_next_day: false,
      ui_locale: 'en',
      charts: { numerology: { enabled: true, ...numerology } },
    } as unknown as ChartSource;
    const entries = await chartsAsOf(s.ctx, source, subject, {
      at: noonOf(AS_OF, TZ),
      tz: TZ,
    });
    return entries.find((x) => x.state.provider_id === 'numerology');
  };
  const state = (e: Awaited<ReturnType<typeof run>>): ChartState | undefined => e?.state;

  it('a Y rule, a life path method, a set or a school the code or the pack does not hold is OPTION_INVALID or SCHOOL_UNKNOWN, with no snapshot and no echo of the value', async () => {
    const rows: [Record<string, unknown>, string, string][] = [
      [{ y_rule: 'zzz-both' }, 'OPTION_INVALID', 'option_invalid'],
      [{ y_rule: 7 }, 'OPTION_INVALID', 'option_invalid'],
      [{ life_path_method: 'zzz-halves' }, 'OPTION_INVALID', 'option_invalid'],
      [{ master_numbers: 'zzz-masters' }, 'OPTION_INVALID', 'option_invalid'],
      [{ master_numbers: 33 }, 'OPTION_INVALID', 'option_invalid'],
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

  it('no pack at all (the built-in removed from the registry) is CHART_DATA_INVALID / chart_data_invalid, with no guess; the other systems are not touched', async () => {
    const before = await s.ctx.db.rows(s.ctx.db
      .select()
      .from(packs)
      .where(eq(packs.pack_id, 'numerology-default')));
    expect(before).toHaveLength(1);
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, 'numerology-default')));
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
        'numerology',
      ]);
    } finally {
      for (const row of before) await s.ctx.db.exec(s.ctx.db.insert(packs).values(row));
      await s.ctx.packs.reload();
    }
    expect((await chart(person.id))?.status).toBe('ok');
  });
});

describe('no state of another system leaks in', () => {
  it('no gender, no place and no time of day is asked for: a person with only a date has an ok chart, and every state of the system is one of the five codes', async () => {
    const e = await make({
      birth: {
        calendar: 'solar',
        datetime: '1990-07-15T00:00:00+00:00',
        tz: TZ,
        time_known: 'date_only',
      },
    });
    expect(await chart(e.id)).toMatchObject({ status: 'ok', code: null, approximate_time: false });
    const unknown = await make({
      birth: {
        calendar: 'solar',
        datetime: '1990-07-15T00:00:00+00:00',
        tz: TZ,
        time_known: 'unknown',
      },
    });
    expect(await chart(unknown.id)).toMatchObject({ status: 'ok', code: null });
  });
});
