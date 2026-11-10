// The sandbox of the 紫微 time stack (plan 5.5, 8): an invented person with a birth, and the 时辰 table. Nobody real.
// shortcut: this is the placeholder for the `sandbox` file of the `guide` pack kind (L7). The SPEC edit round for that file is not
// authorised yet, so the sample is a fixed constant in code. It is fictional: not a real or a famous person, and not a stored one.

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

/** What the person typed, each field optional (plan 5.3): a missing 时辰 or gender is never filled in. */
export interface BirthInput {
  /** `YYYY-MM-DD` on the birth clock, or '' when not given. */
  date: string;
  /** Index into `SHICHEN`, or null when not known. */
  shichen: number | null;
  gender: Gender | null;
  /** IANA zone of the birth clock. */
  tz: string;
  /** Used only when the person's 真太阳时 option is on. */
  place: { lat: number; lon: number } | null;
}

export const SAMPLE_PERSON = {
  /** An invented person and an invented place: nobody lives there and nobody was born then. */
  name: 'Sample person',
  place: 'Sampleton',
  birth: {
    date: '1990-03-15',
    shichen: 4,
    gender: 'female',
    tz: 'Asia/Shanghai',
    place: { lat: 30, lon: 120 },
  } satisfies BirthInput,
} as const;

export const sampleBirth = (): BirthInput => ({
  ...SAMPLE_PERSON.birth,
  place: { ...SAMPLE_PERSON.birth.place },
});

/** The years the sandbox reads (the libraries' range, with margin): the date control is bounded by them. */
export const BIRTH_YEAR_MIN = 1901;
export const BIRTH_YEAR_MAX = 2100;
