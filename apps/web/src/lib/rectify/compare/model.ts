// What the compare view draws and says, as plain functions (MRE.7 C1): which instant a window is drawn at, as which birth, and the facts that
// need no network (the Ascendant and Midheaven at the window's two ends, the 紫微 palace summary). Pure: no Svelte, no clock, no fetch.
import {
  ascMc,
  type CaseSettings,
  defaultAdoptTime,
  type TimeWindow,
  type ZiweiAstrolabe,
  ZODIAC_SIGNS,
  type ZodiacSign,
} from '@seshatlas/core';

/** Two or three windows side by side; the Candidates screen picks them. */
export const COMPARE_MAX = 3;

const MINUTE_MS = 60_000;

/** The birth a window is drawn as: the middle of the window, as typed values (the learners' routes store nothing). */
export interface Drawn {
  /** The instant, UTC epoch ms, a whole minute of the wall clock below. */
  ms: number;
  /** The wall clock the routes take: `YYYY-MM-DD` and `HH:mm` in `tz`. */
  date: string;
  time: string;
  tz: string;
  place: { lat: number; lon: number } | null;
  placeName: string | undefined;
  /** The gender of the variant drawn; a case with an unknown gender is drawn as the first variant that fits the window. */
  gender: 'female' | 'male';
  /** The id of the civil-time variant the clock belongs to. */
  civil: string;
  /** The window on that clock, to the minute: `YYYY-MM-DD HH:mm`. */
  clock: { from: string; to: string };
}

const minuteClock = (c: string): string => c.slice(0, 16).replace('T', ' ');

/** An IANA zone name for a whole-hour offset east of UTC (`Etc/GMT-8` is UTC+8: the sign of the name is inverted). */
export function fixedZone(offsetS: number): string | null {
  if (offsetS % 3600 !== 0) return null;
  const h = offsetS / 3600;
  if (h < -12 || h > 14) return null;
  return h === 0 ? 'Etc/UTC' : `Etc/GMT${h > 0 ? '-' : '+'}${Math.abs(h)}`;
}

/**
 * The birth the window is drawn as, from the first variant of the window that a typed birth can say: a place's own zone for the tz rule, a
 * whole-hour offset otherwise (a fixed offset or the UTC+8 clock of a case with no place). Local mean time has no IANA name, so a window
 * that fits only that variant is `null` and the view says why.
 */
export function drawnAt(w: TimeWindow, settings: CaseSettings): Drawn | null {
  const ms0 = defaultAdoptTime({ start: w.start, end: w.end });
  for (const v of w.variants) {
    const local = w.local.find((l) => l.civil === v.civil && l.place === v.place) ?? w.local[0];
    if (!local) continue;
    const place = v.place === null ? undefined : settings.places.find((p) => p.id === v.place);
    const civil = settings.civil.find((c) => c.id === v.civil);
    const tz = civil?.kind === 'tz_rule' && place ? place.tz : fixedZone(local.offset_s);
    if (!tz) continue;
    // The wall clock is cut to the minute (the routes take HH:mm), and the instant with it, so the picture and the table agree.
    const cut = (((ms0 + local.offset_s * 1000) % MINUTE_MS) + MINUTE_MS) % MINUTE_MS;
    const ms = ms0 - cut;
    const wall = new Date(ms + local.offset_s * 1000).toISOString();
    return {
      ms,
      date: wall.slice(0, 10),
      time: wall.slice(11, 16),
      tz,
      place: place ? { lat: place.lat, lon: place.lon } : null,
      placeName: place?.name,
      gender: v.gender,
      civil: v.civil,
      clock: { from: minuteClock(local.from), to: minuteClock(local.to) },
    };
  }
  return null;
}

/** An ecliptic longitude as a sign and a position in it. */
export interface SignAt {
  sign: ZodiacSign;
  deg: number;
  min: number;
}

export function signAt(lon: number): SignAt {
  const inSign = ((lon % 360) + 360) % 360;
  const whole = Math.floor(inSign / 30) % 12;
  const within = inSign - whole * 30;
  let deg = Math.floor(within);
  let min = Math.round((within - deg) * 60);
  if (min === 60) {
    deg += 1;
    min = 0;
  }
  return { sign: ZODIAC_SIGNS[whole] ?? 'aries', deg, min };
}

export const signText = (s: SignAt, name: string): string =>
  `${name} ${s.deg}°${String(s.min).padStart(2, '0')}′`;

/** The Ascendant and the Midheaven (tropical, as the search reads them) at one end of a window; `asc` is null in the polar circle. */
export type Angles = { asc: SignAt | null; mc: SignAt };

/** `null` without a place: the angles need a latitude and a longitude. */
export function anglesAt(ms: number, place: Drawn['place']): Angles | null {
  if (!place) return null;
  const a = ascMc(ms, place.lat, place.lon);
  return { asc: a.asc === null ? null : signAt(a.asc), mc: signAt(a.mc) };
}

/** The palace of the 命宫 and of the 身宫 with their 主星: names and indexes of the calculation, nothing said about them. */
export interface PalaceLine {
  /** The palace's name in the chart language and its branch. */
  name: string;
  branch: string;
  stars: string[];
}
export interface ZiweiSummary {
  life: PalaceLine | null;
  body: PalaceLine | null;
  /** 五行局. */
  five: string;
}

export function ziweiSummary(natal: ZiweiAstrolabe): ZiweiSummary {
  const line = (p: ZiweiAstrolabe['palaces'][number] | undefined): PalaceLine | null =>
    p
      ? {
          name: p.name,
          branch: p.earthlyBranch,
          stars: p.majorStars.map((s) => s.name),
        }
      : null;
  return {
    // The 命宫 is the palace whose branch the astrolabe names (the same fact the chart page prints).
    life: line(natal.palaces.find((p) => p.earthlyBranch === natal.earthlyBranchOfSoulPalace)),
    body: line(natal.palaces.find((p) => p.isBodyPalace)),
    five: natal.fiveElementsClass,
  };
}
