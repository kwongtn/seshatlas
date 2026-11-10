// A stored person's birth for the labs (plan 5.3, 8): the civil reading on the birth clock, the gaps left as gaps, and the three adapters.
import { describe, expect, it } from 'vitest';
import { entityView } from '../../entities/test-fixtures.js';
import { fromEntity, shichenOf, toBaziBirth, toWesternBirth, toZiweiBirth } from './person.js';

const KL = 'Asia/Kuala_Lumpur';
const born = (
  over: Record<string, unknown> = {},
  gender: 'female' | 'male' | 'other' | null = 'female',
) =>
  entityView({
    name: 'Ada',
    gender,
    birth: {
      datetime: '2000-08-16T04:00:00+08:00',
      tz: KL,
      time_known: 'exact',
      location: { name: 'Kuala Lumpur', lat: 3.139, lon: 101.687 },
      ...over,
    },
  });

function loaded(entity = born()) {
  const read = fromEntity(entity);
  if (!read.ok) throw new Error(read.reason);
  return read;
}

describe('fromEntity', () => {
  it('reads the date and the time on the birth clock, the place, the gender and the name', () => {
    const { name, birth } = loaded();
    expect(name).toBe('Ada');
    expect(birth).toEqual({
      date: '2000-08-16',
      time: '04:00',
      timeKnown: 'exact',
      tz: KL,
      place: { lat: 3.139, lon: 101.687 },
      gender: 'female',
      genderOther: false,
    });
  });

  it('reads the clock of the birth zone, not the one the offset happens to be written in', () => {
    // 23:30 at -05:00 on 15 August is 12:30 on 16 August in Kuala Lumpur
    const { birth } = loaded(born({ datetime: '2000-08-15T23:30:00-05:00' }));
    expect(birth.date).toBe('2000-08-16');
    expect(birth.time).toBe('12:30');
  });

  it('a date only and an unknown time leave the time null; an approximate time is kept and said', () => {
    expect(loaded(born({ time_known: 'date_only' })).birth).toMatchObject({
      time: null,
      timeKnown: 'date_only',
      date: '2000-08-16',
    });
    expect(loaded(born({ time_known: 'unknown' })).birth).toMatchObject({
      time: null,
      timeKnown: 'unknown',
    });
    expect(loaded(born({ time_known: 'approximate' })).birth).toMatchObject({
      time: '04:00',
      timeKnown: 'approximate',
    });
  });

  it('a place name without coordinates, or no place at all, is no place', () => {
    expect(loaded(born({ location: { name: 'Somewhere' } })).birth.place).toBeNull();
    expect(loaded(born({ location: undefined })).birth.place).toBeNull();
  });

  it('only female and male are genders the charts read; another one is said, never mapped', () => {
    expect(loaded(born({}, 'male')).birth).toMatchObject({ gender: 'male', genderOther: false });
    expect(loaded(born({}, 'other')).birth).toMatchObject({ gender: null, genderOther: true });
    expect(loaded(born({}, null)).birth).toMatchObject({ gender: null, genderOther: false });
  });

  it('refuses a record with no birth, and one whose zone the browser does not know', () => {
    expect(fromEntity(entityView({ birth: null }))).toEqual({ ok: false, reason: 'no_birth' });
    expect(fromEntity(born({ tz: 'Mars/Olympus_Mons' }))).toEqual({
      ok: false,
      reason: 'bad_zone',
    });
  });
});

describe('the 时辰 of a clock time', () => {
  it.each([
    ['00:00', 0],
    ['00:59', 0],
    ['01:00', 1],
    ['02:59', 1],
    ['04:00', 2],
    ['12:00', 6],
    ['22:59', 11],
    ['23:00', 0],
    ['23:59', 0],
  ])('%s is %i', (time, index) => {
    expect(shichenOf(time)).toBe(index);
  });
});

describe('what each lab is handed', () => {
  it('the 八字 stack takes the birth as it is', () => {
    const { birth } = loaded();
    expect(toBaziBirth(birth)).toEqual({
      date: '2000-08-16',
      time: '04:00',
      gender: 'female',
      tz: KL,
      place: { lat: 3.139, lon: 101.687 },
    });
  });

  it('the 紫微 stack gets the 时辰 and the clock time as stored, so a late 子 keeps its own day', () => {
    const late = loaded(born({ datetime: '2000-08-16T23:30:00+08:00' })).birth;
    expect(toZiweiBirth(late)).toMatchObject({ shichen: 0, time: '23:30' });
    const none = loaded(born({ time_known: 'date_only' })).birth;
    expect(toZiweiBirth(none)).toMatchObject({ shichen: null, time: null });
  });

  it('the Western lab gets the minute of the day, null when only the date is known', () => {
    const { birth } = loaded();
    expect(toWesternBirth(birth)).toEqual({
      date: '2000-08-16',
      minutes: 240,
      zone: KL,
      place: { lat: 3.139, lon: 101.687 },
    });
    expect(toWesternBirth(loaded(born({ time_known: 'date_only' })).birth).minutes).toBeNull();
  });

  it('the adapters copy the place: editing a lab never reaches the loaded birth', () => {
    const { birth } = loaded();
    const a = toBaziBirth(birth);
    expect(a.place).not.toBe(birth.place);
    expect(toZiweiBirth(birth).place).not.toBe(birth.place);
    expect(toWesternBirth(birth).place).not.toBe(birth.place);
  });
});
