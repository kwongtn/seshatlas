// The sandbox of the Western lab (plan 5.5, 8): an invented place with a real IANA zone and the ranges of every control.
// shortcut: this is the placeholder for the `sandbox` file of the `guide` pack kind (L7). The SPEC edit round for that file is not
// authorised yet, so the sample is a fixed constant in code. It is fictional: not a real or a famous place, and not a person.
import { dayNumber } from '../axis-format.js';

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
