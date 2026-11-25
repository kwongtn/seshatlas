// The pure arithmetic that secondary progressions, the solar arc and the annual profection share (the Western timing view,
// SPEC §12.11, and the MRE Western technique). Numbers in, numbers out: no ephemeris, no clock, no cache, no throw (P1, P3).

/** A day of a person's life is one day of the ephemeris per tropical year (secondary progressions and the progressed Sun of the arc). */
export const TROPICAL_YEAR_DAYS = 365.2422;
/** 0 deg 59 min 8.33 s a year: the Sun's mean daily motion (the Naibod rate, 360 / 365.2422). */
export const NAIBOD_DEG_PER_YEAR = 360 / TROPICAL_YEAR_DAYS;

export const norm360 = (x: number): number => ((x % 360) + 360) % 360;

/** The ephemeris instant a life instant stands for: the birth plus the time since birth over the year length (days of life per day). */
export const progressedMs = (natalMs: number, ms: number, yearDays = TROPICAL_YEAR_DAYS): number =>
  natalMs + (ms - natalMs) / yearDays;

/** The true solar arc: the progressed Sun's longitude minus the natal Sun's, [0, 360). */
export const solarArc = (natalSun: number, progressedSun: number): number =>
  norm360(progressedSun - natalSun);

/** The Naibod arc for an age in years. */
export const naibodArc = (ageYears: number): number => ageYears * NAIBOD_DEG_PER_YEAR;

/** The annual profection: the house is the age modulo 12, plus 1; the sign is that many whole signs on from the Ascendant's sign (Aries = 0). */
export const profection = (age: number, ascIndex: number) => ({
  house: (age % 12) + 1,
  signIndex: (ascIndex + (age % 12)) % 12,
});
