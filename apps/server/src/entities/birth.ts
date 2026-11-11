// Birth data entry (SPEC §9): solar or 农历 input. Lunar input is converted with lunar-typescript (the
// lunar provider's library) and checked by converting back with the provider itself, so an
// impossible date (a 闰月 the year lacks, day 30 of a short month) is refused, never shifted.
import {
  AppError,
  type BirthInput,
  type EntityBirth,
  type LunarDate,
  lunarFacts,
  moonFacts,
  renderMoonBody,
  zonedTimestamp,
} from '@seshatlas/core';
import { Lunar } from 'lunar-typescript';

const pad = (n: number) => String(n).padStart(2, '0');

const invalid = (detail: string) =>
  new AppError('VALIDATION_FAILED', {
    errors: [{ code: 'LUNAR_DATE_INVALID', detail, pointer: '/body/birth/lunar' }],
  });

const unsupported = () =>
  new AppError('VALIDATION_FAILED', {
    errors: [
      {
        code: 'BIRTH_DATE_UNSUPPORTED',
        detail:
          'The calendars cannot read that date (the days from 5 to 14 October 1582 do not exist, and only the years 1 to 9999 are supported).',
        pointer: '/body/birth/datetime',
      },
    ],
  });

/** The 农历 date of a stored birth, on its local civil date (as the lunar provider reads it). */
export function lunarDateOf(b: Pick<EntityBirth, 'datetime' | 'tz'>): LunarDate {
  const d = lunarFacts({ occurred_at: b.datetime, tz: b.tz }).date;
  return { year: d.year, month: d.month, day: d.day, leap_month: d.leap_month };
}

/**
 * The 农历 date of a birth, after checking that everything stored with it can be derived: the moon facts reach a month
 * either side of the instant, and near the ends of the calendar they fail. Throws RangeError or TypeError when the
 * libraries cannot read the date (callers answer 422, or refuse the mirror file).
 */
export function readableBirth(b: Pick<EntityBirth, 'datetime' | 'tz'>): LunarDate {
  const lunar = lunarDateOf(b);
  renderMoonBody(moonFacts({ occurred_at: b.datetime, tz: b.tz }), 'en');
  return lunar;
}

/** The stored form of an entered birth, and its 农历 date (both calendars are kept). */
export function storedBirth(input: BirthInput): { birth: EntityBirth; lunar: LunarDate } {
  let datetime = input.datetime;
  if (input.calendar === 'lunar') {
    const l = input.lunar;
    if (!l) throw invalid('Lunar input needs lunar');
    const [h = 0, m = 0] = (input.time ?? '00:00').split(':').map(Number);
    let solar: ReturnType<ReturnType<typeof Lunar.fromYmdHms>['getSolar']>;
    try {
      solar = Lunar.fromYmdHms(
        l.year,
        l.leap_month ? -l.month : l.month,
        l.day,
        h,
        m,
        0,
      ).getSolar();
    } catch {
      throw invalid(`No ${l.leap_month ? 'leap ' : ''}month ${l.month} in lunar year ${l.year}`);
    }
    const wall = `${solar.getYear()}-${pad(solar.getMonth())}-${pad(solar.getDay())}T${pad(h)}:${pad(m)}:00`;
    datetime = zonedTimestamp(wall, input.tz, 'compatible');
  }
  if (!datetime) throw new AppError('VALIDATION_FAILED');
  const birth: EntityBirth = {
    datetime,
    tz: input.tz,
    ...(input.location ? { location: input.location } : {}),
    time_known: input.time_known,
    calendar: input.calendar,
    ...(input.source ? { source: input.source } : {}),
    ...(input.reliability ? { reliability: input.reliability } : {}),
  };
  let lunar: LunarDate;
  try {
    lunar = readableBirth(birth);
  } catch (e) {
    // A date the libraries cannot read is the person's input to fix, not a server error.
    if (e instanceof RangeError || e instanceof TypeError) throw unsupported();
    throw e;
  }
  const l = input.lunar;
  if (
    input.calendar === 'lunar' &&
    l &&
    (lunar.year !== l.year ||
      lunar.month !== l.month ||
      lunar.day !== l.day ||
      lunar.leap_month !== l.leap_month)
  )
    throw invalid(
      `Lunar ${l.year}-${l.leap_month ? 'leap ' : ''}${l.month}-${l.day} does not exist`,
    );
  return { birth, lunar };
}
