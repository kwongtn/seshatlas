// What Adopt will write, from the person's choices (ADR-0108 decision 2). The server decides by the same rules; this is the
// preview the dialog states before anything is sent, so the two must stay in step (adopt.test.ts pins the cases).
import { adoptSource, type EntityBirth, type Place, toOffsetTimestamp } from '@seshatlas/core';

export interface AdoptChoice {
  caseId: string;
  window: { start: number; end: number };
  /** The chosen instant, or null while the date or time field is incomplete. */
  at: number | null;
  /** The birth the person has now (null: none). */
  previous: EntityBirth | null;
  place: Place | null;
  writeTz: boolean;
  writeLocation: boolean;
  /** The owner's own zone (Settings); used when there is no previous birth and the zone is not ticked. */
  ownerTz: string | null;
  /** The date the source will carry (YYYY-MM-DD). */
  date: string;
}

export interface AdoptPlan {
  /** Null until the owner's zone is known and none is otherwise given. */
  tz: string | null;
  tzFrom: 'place' | 'kept' | 'owner';
  location: NonNullable<EntityBirth['location']> | null;
  locationFrom: 'place' | 'kept' | 'none';
  /** The instant written with the offset of `tz`; null while `at` or `tz` is missing. */
  datetime: string | null;
  source: string;
}

export function adoptPlan(a: AdoptChoice): AdoptPlan {
  const fromPlace = a.writeTz && a.place !== null;
  const tz = fromPlace ? (a.place as Place).tz : (a.previous?.tz ?? a.ownerTz);
  const placed = a.writeLocation && a.place !== null;
  const location = placed
    ? {
        ...(a.place?.name ? { name: a.place.name } : {}),
        lat: (a.place as Place).lat,
        lon: (a.place as Place).lon,
      }
    : (a.previous?.location ?? null);
  return {
    tz,
    tzFrom: fromPlace ? 'place' : a.previous ? 'kept' : 'owner',
    location,
    locationFrom: placed ? 'place' : a.previous?.location ? 'kept' : 'none',
    datetime: tz !== null && a.at !== null ? toOffsetTimestamp(a.at, tz) : null,
    source: adoptSource({ caseId: a.caseId, window: a.window, date: a.date }),
  };
}

/** A place as a short line: its name, its coordinates, or both. */
export function placeLine(p: {
  name?: string | undefined;
  lat?: number | undefined;
  lon?: number | undefined;
}): string {
  const at = p.lat !== undefined && p.lon !== undefined ? `${p.lat}, ${p.lon}` : '';
  return p.name ? (at ? `${p.name} (${at})` : p.name) : at;
}
