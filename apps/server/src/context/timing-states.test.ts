// MM.4a: the typed states of the Western timing view (SPEC 12.8, 12.11). A request the view cannot answer is `not_computable` with the
// code of the core, its lower-case reason and a fixed English sentence (never an error, never a guess), in the check order of the SPEC:
// birth, birth time, technique, target, body and options, place, dates. A malformed query is refused by the route's schema. A trashed
// entity is still readable (nothing leaves); a typed place and the birth place; the fallback ephemeris is never shown as the Swiss one.
import {
  degradedBackend,
  type EntityTiming,
  setEphemerisBackend,
  westernTimingProvider,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createSwissBackend } from '../ephemeris/swiss.js';
import {
  addPerson,
  B,
  computed,
  type Fixture,
  lon,
  openFixture,
  payloadOf,
  switchOn,
  timing,
  timingPath,
} from './timing-fixture.js';

let f: Fixture;
beforeAll(async () => {
  f = await openFixture();
  await switchOn(f.c);
}, 90_000);
afterAll(() => f.close());

const SR = { technique: 'solar-return', target: '2026' };
/** The not-computable answer of a request, or a failure naming what came back. */
async function refused(q: Record<string, string | number | undefined>, entityId = f.entityId) {
  const r = await timing(f, q, entityId);
  if (r.status !== 'not_computable') throw new Error(`computed: ${JSON.stringify(q)}`);
  expect(r).not.toHaveProperty('payload');
  return r;
}
const state = (r: Extract<EntityTiming, { status: 'not_computable' }>) => [r.code, r.reason];

describe('every code of the view is a typed state', () => {
  it('BIRTH_REQUIRED: an entity with no birth', async () => {
    const id = await addPerson(f.c, 'No Birth', undefined);
    expect(state(await refused(SR, id))).toEqual(['BIRTH_REQUIRED', 'birth_missing']);
  });

  it('BIRTH_TIME_UNKNOWN: a birth with only the date, whatever technique is asked', async () => {
    const id = await addPerson(f.c, 'Date Only', { ...B, time_known: 'date_only' });
    for (const technique of ['solar-return', 'profection', 'secondary-progression'])
      expect(state(await refused({ technique, target: '2026' }, id))).toEqual([
        'BIRTH_TIME_UNKNOWN',
        'birth_time_unknown',
      ]);
  });

  it('TARGET_REQUIRED: no target, an empty one, a blank one, and the Moon with a year (it needs a date), never a default', async () => {
    for (const q of [
      { technique: 'solar-return' },
      { technique: 'solar-return', target: '' },
      { technique: 'solar-return', target: '   ' },
      { technique: 'profection' },
      { technique: 'planetary-return', body: 'saturn' },
    ])
      expect(state(await refused(q)), JSON.stringify(q)).toEqual([
        'TARGET_REQUIRED',
        'target_required',
      ]);
    const moon = await refused({ technique: 'lunar-return', target: '2026' });
    expect(state(moon)).toEqual(['TARGET_REQUIRED', 'target_required']);
    expect(moon.message).toMatch(/needs a date/);
    // with a date the Moon is computed
    expect((await timing(f, { technique: 'lunar-return', target: '2026-06-08' })).status).toBe(
      'ok',
    );
  });

  it('OPTION_INVALID: a target that is not a year or a real date, a planetary return with no body, a pass that is not listed', async () => {
    for (const target of ['2026-6-5', '26', 'next-year', '2026-02-30', '2026-13-01', '2026/06/15'])
      expect(state(await refused({ ...SR, target })), target).toEqual([
        'OPTION_INVALID',
        'option_invalid',
      ]);
    expect(state(await refused({ technique: 'planetary-return', target: '2020' }))).toEqual([
      'OPTION_INVALID',
      'option_invalid',
    ]);
    // Saturn crosses its natal longitude once in 2020: a second pass is not there
    expect(
      state(
        await refused({ technique: 'planetary-return', body: 'saturn', target: '2020', pass: 2 }),
      ),
    ).toEqual(['OPTION_INVALID', 'option_invalid']);
    // the sentence is fixed: nothing the client sent is echoed
    const secret = await refused({ ...SR, target: 'zzz-secret' });
    expect(secret.message).not.toContain('zzz-secret');
  });

  it('LONGITUDE_REQUIRED: a birth with no place and no typed place; a typed place answers it', async () => {
    const id = await addPerson(f.c, 'No Place', { ...B, location: undefined });
    expect(state(await refused(SR, id))).toEqual(['LONGITUDE_REQUIRED', 'longitude_missing']);
    expect(state(await refused({ technique: 'profection', target: '2026' }, id))).toEqual([
      'LONGITUDE_REQUIRED',
      'longitude_missing',
    ]);
    const typed = payloadOf(await computed({ c: f.c, entityId: id }, { ...SR, lat: 51.5, lon: 0 }));
    expect(typed.technique.options.place).toEqual({ lat: 51.5, lon: 0, source: 'typed' });
  });

  it('DATE_OUT_OF_RANGE: before the birth, after the supported years, a birth outside them', async () => {
    for (const target of ['1989', '1990-06-14', '3001', '9999'])
      expect(state(await refused({ ...SR, target })), target).toEqual([
        'DATE_OUT_OF_RANGE',
        'date_out_of_range',
      ]);
    // a target of the birth day itself is the birth instant: allowed (a whole number of years: zero)
    const day = payloadOf(await computed(f, { technique: 'profection', target: '1990-06-15' }));
    expect(day.technique.profection).toMatchObject({ age: 0, house: 1, sign: 'virgo' });
    // a birth before the supported years is storable, and the view says it cannot place it
    const id = await addPerson(f.c, 'Long Ago', { ...B, datetime: '0900-01-01T12:00:00+00:00' });
    expect(state(await refused({ technique: 'solar-return', target: '1000' }, id))).toEqual([
      'DATE_OUT_OF_RANGE',
      'date_out_of_range',
    ]);
  });

  it('RETURN_NOT_FOUND: a planetary return with no crossing in the typed calendar year, never widened and never a suggestion', async () => {
    for (const target of ['2019', '2021', '2021-06-15']) {
      const r = await refused({ technique: 'planetary-return', body: 'saturn', target });
      expect(state(r), target).toEqual(['RETURN_NOT_FOUND', 'return_not_found']);
      expect(r.message).toMatch(/calendar year/);
      expect(r.message).not.toMatch(/2020|try|next/i);
      expect(r.message).not.toContain(target.slice(0, 4)); // a fixed sentence, no typed text
    }
  });

  it('EPHEMERIS_UNAVAILABLE: a sidereal zodiac and a profection on the fallback backend, never shown as the tropical or the Swiss answer', async () => {
    await f.c.ok(f.c.patch('/api/settings/charts', { western: { zodiac: 'sidereal' } }));
    try {
      expect((await timing(f, SR)).status).toBe('ok'); // Swiss: a sidereal solar return
      setEphemerisBackend(degradedBackend('swisseph_load_failed', 'native module missing'));
      expect(state(await refused(SR))).toEqual(['EPHEMERIS_UNAVAILABLE', 'ephemeris_unavailable']);
    } finally {
      await f.c.ok(f.c.patch('/api/settings/charts', { western: { zodiac: null } }));
    }
    // tropical on the fallback: a return is computed, with no houses and no angles and the reason in the payload; a profection needs houses
    const ret = payloadOf(await computed(f, SR));
    expect(ret.natal.houses.status).toBe('unavailable');
    expect(ret.natal.angles).toEqual([]);
    expect(state(await refused({ technique: 'profection', target: '2026' }))).toEqual([
      'EPHEMERIS_UNAVAILABLE',
      'ephemeris_unavailable',
    ]);
    setEphemerisBackend(await createSwissBackend({}));
    expect((await timing(f, { technique: 'profection', target: '2026' })).status).toBe('ok');
  });

  it('the check order is the SPEC order: the birth first, then the birth time, the target, then the place', async () => {
    const noBirth = await addPerson(f.c, 'No Birth 2', undefined);
    expect(state(await refused({ technique: 'solar-return' }, noBirth))[0]).toBe('BIRTH_REQUIRED');
    const noTime = await addPerson(f.c, 'No Time', {
      ...B,
      time_known: 'date_only',
      location: undefined,
    });
    expect(state(await refused({ technique: 'solar-return' }, noTime))[0]).toBe(
      'BIRTH_TIME_UNKNOWN',
    );
    const noPlace = await addPerson(f.c, 'No Place 2', { ...B, location: undefined });
    expect(state(await refused({ technique: 'solar-return' }, noPlace))[0]).toBe('TARGET_REQUIRED');
    expect(state(await refused({ technique: 'solar-return', target: '1980' }, noPlace))[0]).toBe(
      'LONGITUDE_REQUIRED',
    );
  });
});

describe('a bug is not a typed state', () => {
  it('anything but a ChartError is a 500 INTERNAL with no detail, never swallowed into not_computable', async () => {
    const compute = vi
      .spyOn(westernTimingProvider, 'compute')
      .mockRejectedValueOnce(new Error('zzz-secret internals'));
    try {
      const res = await f.c.get(timingPath(f.entityId, SR));
      expect(res.status).toBe(500);
      const body = JSON.stringify(await res.json());
      expect(body).toContain('INTERNAL');
      expect(body).not.toContain('zzz-secret');
    } finally {
      compute.mockRestore();
    }
    expect((await timing(f, SR)).status).toBe('ok');
  });
});

describe('the request is checked by the route before anything is computed', () => {
  it('refuses an unknown technique or body, a pass of 0, half a place, a place off the globe, a long target and an unknown key', async () => {
    const bad: Record<string, string | number>[] = [
      { technique: 'tertiary-progression', target: '2026' },
      { target: '2026' },
      { technique: 'planetary-return', body: 'chiron', target: '2026' },
      { ...SR, pass: 0 },
      { ...SR, pass: 13 },
      { ...SR, pass: 'x' },
      { ...SR, lat: 51.5 },
      { ...SR, lon: 0 },
      { ...SR, lat: 91, lon: 0 },
      { ...SR, lat: 0, lon: 181 },
      { ...SR, target: '2026-06-15T12' },
      { ...SR, solar_arc: 'naibod' },
      { ...SR, as_of: '2026-06-15' },
    ];
    for (const q of bad) {
      const res = await f.c.get(timingPath(f.entityId, q));
      expect(res.status, JSON.stringify(q)).toBe(422);
      expect(((await res.json()) as { code: string }).code).toBe('VALIDATION_FAILED');
    }
  });
});

describe('the place', () => {
  it('a typed place changes the houses and the angles and nothing else; the birth place is the default', async () => {
    const birth = payloadOf(
      await computed(f, { technique: 'secondary-progression', target: '2026' }),
    );
    const typed = payloadOf(
      await computed(f, {
        technique: 'secondary-progression',
        target: '2026',
        lat: 40.7,
        lon: -74,
      }),
    );
    expect(birth.technique.options.place).toEqual({ lat: 51.5, lon: 0, source: 'birth' });
    expect(typed.technique.options.place).toEqual({ lat: 40.7, lon: -74, source: 'typed' });
    expect(lon(typed, 'sun')).toBe(lon(birth, 'sun'));
    expect(typed.technique.instant).toBe(birth.technique.instant);
    expect(lon(typed, 'asc')).not.toBe(lon(birth, 'asc'));
  });
});

describe('the birth time and the birth zone', () => {
  it('an approximate time is computed and flagged, in the answer and in the chart', async () => {
    const id = await addPerson(f.c, 'About Noon', { ...B, time_known: 'approximate' });
    const r = await computed({ c: f.c, entityId: id }, SR);
    expect(r.approximate_time).toBe(true);
    expect(payloadOf(r).natal).toMatchObject({ time_known: 'approximate', approximate_time: true });
    expect((await computed(f, SR)).approximate_time).toBe(false);
  });

  it('a year is the birthday of that year at the birth wall-clock time in the birth zone (UTC+8 here), a date the same time that day', async () => {
    const id = await addPerson(f.c, 'Kuala Lumpur', {
      calendar: 'solar',
      datetime: '2000-08-16T04:00:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'exact',
      location: { lat: 3.139, lon: 101.6869 },
    });
    const at = (target: string) =>
      computed({ c: f.c, entityId: id }, { technique: 'solar-arc', target });
    // the as-of of an arc is the target instant: 04:00 in Kuala Lumpur is 20:00 UT the day before
    expect(payloadOf(await at('2026')).as_of).toBe('2026-08-15T20:00:00.000Z');
    expect(payloadOf(await at('2026-08-16')).as_of).toBe('2026-08-15T20:00:00.000Z');
    expect(payloadOf(await at('2026-12-25')).as_of).toBe('2026-12-24T20:00:00.000Z');
  });

  it('a birth on 29 February has its birthday on 1 March in a year without it, and counts a birthday on that day', async () => {
    const id = await addPerson(f.c, 'Leap Day', { ...B, datetime: '1992-02-29T12:00:00+00:00' });
    const age = async (target: string) =>
      payloadOf(await computed({ c: f.c, entityId: id }, { technique: 'profection', target }))
        .technique.profection?.age;
    expect(await age('2026')).toBe(34); // the birthday of 2026 is 1 March 2026
    expect(await age('2026-02-28')).toBe(33);
    expect(await age('2026-03-01')).toBe(34);
    expect(await age('2028-02-28')).toBe(35); // 2028 is a leap year: the birthday is 29 February
    expect(await age('2028-02-29')).toBe(36);
    expect(
      payloadOf(
        await computed({ c: f.c, entityId: id }, { technique: 'solar-arc', target: '2026' }),
      ).as_of,
    ).toBe('2026-03-01T12:00:00.000Z');
  });
});

describe('a trashed entity', () => {
  it('is still readable (nothing leaves), and an entity that is not there is the 404 of an unknown id', async () => {
    const id = await addPerson(f.c, 'In The Trash', B);
    const live = await computed({ c: f.c, entityId: id }, SR);
    await f.c.ok(f.c.delete(`/api/entities/${id}`));
    const trashed = await computed({ c: f.c, entityId: id }, SR);
    expect(trashed).toEqual(live);
    const ghost = await f.c.get(timingPath('01a21261-0ae4-75f9-9bfd-e3864ef2653f', SR));
    expect(ghost.status).toBe(404);
  });
});
