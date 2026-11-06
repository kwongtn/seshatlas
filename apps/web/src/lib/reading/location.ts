// The "Add location" fields of a reading as text, and their conversion to the core `Location`
// (name and/or decimal-degree coordinates; no geocoding anywhere). Pure, so the rules are table-tested.
import type { Location } from '@seshatlas/core';

export interface LocationFields {
  name: string;
  lat: string;
  lon: string;
}

export type LocationProblem = 'empty' | 'number' | 'latRange' | 'lonRange' | 'pair' | 'nameLong';
export type LocationProblems = Partial<Record<keyof LocationFields, LocationProblem>>;

const NAME_MAX = 200;
// Decimal degrees: an optional sign and digits with one decimal point (a comma is read as the point
// when it is the only separator). No exponents, no N/S/E/W letters, no degree-minute-second.
const DECIMAL = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/;

/** The number a coordinate field holds; null for empty, NaN for text that is not decimal degrees. */
export function parseDegrees(text: string): number | null {
  const s = text.trim();
  if (!s) return null;
  if (!DECIMAL.test(s)) return Number.NaN;
  return Number(s.replace(',', '.'));
}

/** `location` is null when the fields are empty or have problems; `problems` is keyed by field. */
export function parseLocation(f: LocationFields): {
  location: Location | null;
  problems: LocationProblems;
} {
  const name = f.name.trim();
  const lat = parseDegrees(f.lat);
  const lon = parseDegrees(f.lon);
  const problems: LocationProblems = {};
  if (name.length > NAME_MAX) problems.name = 'nameLong';
  if (lat !== null && Number.isNaN(lat)) problems.lat = 'number';
  else if (lat !== null && Math.abs(lat) > 90) problems.lat = 'latRange';
  if (lon !== null && Number.isNaN(lon)) problems.lon = 'number';
  else if (lon !== null && Math.abs(lon) > 180) problems.lon = 'lonRange';
  if (!problems.lat && !problems.lon && (lat === null) !== (lon === null))
    problems[lat === null ? 'lat' : 'lon'] = 'pair';
  if (!name && lat === null && lon === null) problems.name = 'empty';
  if (Object.keys(problems).length) return { location: null, problems };
  return {
    location: {
      ...(name ? { name } : {}),
      ...(lat !== null && lon !== null ? { lat, lon } : {}),
    },
    problems,
  };
}

/** A stored location back as field text. */
export function fieldsOf(l: Location | null): LocationFields {
  return {
    name: l?.name ?? '',
    lat: l?.lat === undefined ? '' : String(l.lat),
    lon: l?.lon === undefined ? '' : String(l.lon),
  };
}

/** A position from the browser as field text: four decimals is about 11 m, enough for a place. */
export function coordText(degrees: number): string {
  return String(Number(degrees.toFixed(4)));
}

/** One line for a place: its name, with coordinates in brackets when it has both. */
export function describeLocation(l: Location): string {
  const coords = l.lat !== undefined && l.lon !== undefined ? `${l.lat}°, ${l.lon}°` : undefined;
  return l.name ? (coords ? `${l.name} (${coords})` : l.name) : (coords ?? '');
}
