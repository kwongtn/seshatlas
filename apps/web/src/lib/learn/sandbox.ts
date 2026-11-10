// The sandbox of the learners' section (plan 5.5, 8, 9): the invented place and the invented person the three labs start from, and the
// ranges of their controls. Nobody real and nobody famous; nothing here is a stored person.
// shortcut: this ONE file is the placeholder for the `sandbox` file of the `guide` pack kind (L7). The SPEC edit round for that file is
// not authorised yet, so the sample people stay constants in code; L7 replaces this file's data with the pack file and keeps the names.
import { dayNumber } from './axis-format.js';

// ---- the Western lab: an invented place --------------------------------------------------------------------------------------------

export const SAMPLE_PLACE = {
  /** An invented name; nobody lives there. */
  name: 'Sampleton',
  lat: 49,
  lon: 12,
  /** A real zone, for the offset rules (daylight saving) and the history of the clock. */
  zone: 'Europe/Berlin',
} as const;

/** The years the Western sky is computed for (SPEC 12.4). The first and the last day are left out so that every zone stays inside. */
export const YEAR_FROM = 1000;
export const YEAR_TO = 3000;
export const DATE_MIN = dayNumber(YEAR_FROM, 1, 2);
export const DATE_MAX = dayNumber(YEAR_TO, 12, 30);

/** The noon of the clock: what a chart with no known birth time is read at (the provider's own rule for a date only). */
export const NOON_MINUTES = 12 * 60;

export const LAT_MIN = -89;
export const LAT_MAX = 89;
/** The polar circle in degrees: Placidus and Koch are undefined beyond it (the obliquity of the ecliptic, 23.44 degrees, from 90). */
export const POLAR_CIRCLE = 66.56;
export const LON_MIN = -180;
export const LON_MAX = 180;
/** The what-if UTC offset, in hours: the real offsets of the world run from -12 to +14. */
export const OFFSET_MIN_H = -12;
export const OFFSET_MAX_H = 14;

// ---- the two time stacks: an invented person ---------------------------------------------------------------------------------------

/** The twelve 时辰 by branch, in order from 子. The late-子 hour (23:00 to 00:00) is read as the 子 hour: the server's `late_zi_next_day` setting decides its day. */
export const SHICHEN = [
  '子',
  '丑',
  '寅',
  '卯',
  '辰',
  '巳',
  '午',
  '未',
  '申',
  '酉',
  '戌',
  '亥',
] as const;
/** The clock span of each 时辰 as plain text (a fixed table, not a calculation). */
export const SHICHEN_SPAN = [
  '23:00–01:00',
  '01:00–03:00',
  '03:00–05:00',
  '05:00–07:00',
  '07:00–09:00',
  '09:00–11:00',
  '11:00–13:00',
  '13:00–15:00',
  '15:00–17:00',
  '17:00–19:00',
  '19:00–21:00',
  '21:00–23:00',
] as const;
/**
 * The birth clock time sent for a 时辰: the middle of its span, away from both edges (the person chose a double-hour, not a minute).
 * The 子 hour is read at 00:00, the early 子: the server's own `late_zi_next_day` rule decides what the late 子 hour does.
 */
export const SHICHEN_TIME = [
  '00:00',
  '02:00',
  '04:00',
  '06:00',
  '08:00',
  '10:00',
  '12:00',
  '14:00',
  '16:00',
  '18:00',
  '20:00',
  '22:00',
] as const;

export type Gender = 'female' | 'male';

/** What the person typed for the 紫微 stack, each field optional (plan 5.3): a missing 时辰 or gender is never filled in. */
export interface ZiweiBirth {
  /** `YYYY-MM-DD` on the birth clock, or '' when not given. */
  date: string;
  /** Index into `SHICHEN`, or null when not known. */
  shichen: number | null;
  /** A loaded person's clock time as stored (`HH:mm`): sent instead of the middle of the 时辰, so the 子 hour keeps its own day. Dropped when the 时辰 is edited. */
  time?: string | null;
  gender: Gender | null;
  /** IANA zone of the birth clock. */
  tz: string;
  /** Used only when the person's 真太阳时 option is on. */
  place: { lat: number; lon: number } | null;
}

/** What the person typed for the 八字 stack, each field optional (plan 5.3): a missing time or gender is never filled in. */
export interface BaziBirth {
  /** `YYYY-MM-DD` on the birth clock, or '' when not given. */
  date: string;
  /** `HH:mm` on the birth clock, or null when not known (no hour pillar, and the 起运 is approximate). */
  time: string | null;
  gender: Gender | null;
  /** IANA zone of the birth clock. */
  tz: string;
  /** Used only when the person's 真太阳时 option is on (natal only). */
  place: { lat: number; lon: number } | null;
}

/**
 * One invented person for both stacks. 08:30 is in the 辰 hour (index 4), so the two stacks describe the same birth.
 * "Sampleton" here is the invented town of the stacks (30 N 120 E); the Western lab's own invented place has other coordinates.
 */
export const SAMPLE_PERSON = {
  name: 'Sample person',
  place: 'Sampleton',
  birth: {
    date: '1990-03-15',
    time: '08:30',
    shichen: 4,
    gender: 'female',
    tz: 'Asia/Shanghai',
    place: { lat: 30, lon: 120 },
  },
} as const;

export const sampleZiweiBirth = (): ZiweiBirth => {
  const b = SAMPLE_PERSON.birth;
  return { date: b.date, shichen: b.shichen, gender: b.gender, tz: b.tz, place: { ...b.place } };
};

export const sampleBaziBirth = (): BaziBirth => {
  const b = SAMPLE_PERSON.birth;
  return { date: b.date, time: b.time, gender: b.gender, tz: b.tz, place: { ...b.place } };
};

/** The years the stacks read (the libraries' range, with margin): the date control is bounded by them. */
export const BIRTH_YEAR_MIN = 1901;
export const BIRTH_YEAR_MAX = 2100;

/** A birth date the sandbox reads: `YYYY-MM-DD`, in the years the libraries chart (not a calendar check: the server refuses a day that does not exist). */
export function dateOk(date: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return false;
  const y = Number(m[1]);
  return y >= BIRTH_YEAR_MIN && y <= BIRTH_YEAR_MAX;
}

/** `HH:mm`, 00:00 to 23:59. */
export const timeOk = (time: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
