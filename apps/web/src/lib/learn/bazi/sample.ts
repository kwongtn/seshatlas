// The sandbox of the 八字 time stack (plan 5.5, 8): an invented person with a birth. Nobody real.
// shortcut: this is the placeholder for the `sandbox` file of the `guide` pack kind (L7). The SPEC edit round for that file is not
// authorised yet, so the sample is a fixed constant in code. It is fictional: not a real or a famous person, and not a stored one.

export type Gender = 'female' | 'male';

/** What the person typed, each field optional (plan 5.3): a missing time or gender is never filled in. */
export interface BirthInput {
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

export const SAMPLE_PERSON = {
  /** An invented person and an invented place: nobody lives there and nobody was born then. */
  name: 'Sample person',
  place: 'Sampleton',
  birth: {
    date: '1990-03-15',
    time: '08:30',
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

/** A birth date the sandbox reads: `YYYY-MM-DD`, in the years the libraries chart (not a calendar check: the server refuses a day that does not exist). */
export function dateOk(date: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return false;
  const y = Number(m[1]);
  return y >= BIRTH_YEAR_MIN && y <= BIRTH_YEAR_MAX;
}

/** `HH:mm`, 00:00 to 23:59. */
export const timeOk = (time: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
