// A stored person's birth, read for the labs (plan 5.3, 8): the pure part. `fromEntity` turns the record's birth into the civil
// reading on the birth clock; the three adapters hand each lab the shape it already takes. Nothing is stored here and nothing is
// guessed: a time the record does not know stays null, a gender that is not female or male stays null, and each lab says so in
// words through the kit's `planView` (date_only, unknown, approximate: plan 5.3).
import { type EntityView, isValidTimeZone, wallClock } from '@seshatlas/core';
import type { BaziBirth, Gender, ZiweiBirth } from '../sandbox.js';

export type TimeKnown = 'exact' | 'approximate' | 'date_only' | 'unknown';

/** The birth of a loaded person, on the birth clock. Held in memory only, for the life of the section. */
export interface LoadedBirth {
  /** `YYYY-MM-DD` on the birth clock. */
  date: string;
  /** `HH:mm` on the birth clock; null when the record says the time is not known (a date only, or unknown). */
  time: string | null;
  /** How well the record knows the time. `approximate` still has a time: it is used as stored and said to be approximate. */
  timeKnown: TimeKnown;
  /** IANA zone of the birth clock. */
  tz: string;
  /** The coordinates of the birth place; null when the record has a place name only, or none. */
  place: { lat: number; lon: number } | null;
  /** `female` or `male`; null for anything else. No chart code reads another value, and none is guessed. */
  gender: Gender | null;
  /** The record says something other than female or male (the lab explains why no chart can use it). */
  genderOther: boolean;
}

/** Why a record cannot be loaded. */
export type LoadProblem = 'no_birth' | 'bad_zone' | 'unreadable';

export type FromEntity =
  | { ok: true; name: string; birth: LoadedBirth }
  | { ok: false; reason: LoadProblem };

const TIME_KNOWN = new Set<string>(['exact', 'approximate', 'date_only', 'unknown']);

export function fromEntity(entity: Pick<EntityView, 'name' | 'birth' | 'gender'>): FromEntity {
  const b = entity.birth;
  if (!b) return { ok: false, reason: 'no_birth' };
  if (!isValidTimeZone(b.tz)) return { ok: false, reason: 'bad_zone' };
  let wall: string;
  try {
    wall = wallClock(b.datetime, b.tz);
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
  const knownRaw: string = b.time_known;
  const timeKnown = (TIME_KNOWN.has(knownRaw) ? knownRaw : 'unknown') as TimeKnown;
  const hasTime = timeKnown === 'exact' || timeKnown === 'approximate';
  const lat = b.location?.lat;
  const lon = b.location?.lon;
  const gender = entity.gender === 'female' || entity.gender === 'male' ? entity.gender : null;
  return {
    ok: true,
    name: entity.name,
    birth: {
      date: wall.slice(0, 10),
      time: hasTime ? wall.slice(11, 16) : null,
      timeKnown,
      tz: b.tz,
      place: lat !== undefined && lon !== undefined ? { lat, lon } : null,
      gender,
      genderOther: entity.gender === 'other',
    },
  };
}

/** The 时辰 index (0 = 子, 11 = 亥) of a clock time. 23:00 to 00:59 is the 子 hour. */
export function shichenOf(time: string): number {
  const h = Number(time.slice(0, 2));
  return Math.floor(((h + 1) % 24) / 2);
}

export const toBaziBirth = (b: LoadedBirth): BaziBirth => ({
  date: b.date,
  time: b.time,
  gender: b.gender,
  tz: b.tz,
  place: b.place ? { ...b.place } : null,
});

/** `time` is the clock time as stored: it is sent as it is, so the 子 hour before and after midnight keeps its own day. */
export const toZiweiBirth = (b: LoadedBirth): ZiweiBirth => ({
  date: b.date,
  shichen: b.time === null ? null : shichenOf(b.time),
  time: b.time,
  gender: b.gender,
  tz: b.tz,
  place: b.place ? { ...b.place } : null,
});

/** What the Western lab needs: the civil date text, the minute of the day (null: only the date is known), the zone and the place. */
export interface WesternBirth {
  date: string;
  minutes: number | null;
  zone: string;
  place: { lat: number; lon: number } | null;
}

export const toWesternBirth = (b: LoadedBirth): WesternBirth => ({
  date: b.date,
  minutes: b.time === null ? null : Number(b.time.slice(0, 2)) * 60 + Number(b.time.slice(3, 5)),
  zone: b.tz,
  place: b.place ? { ...b.place } : null,
});
