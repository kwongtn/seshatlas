// The Western timing panel's plain helpers (SPEC §12.11, MM.4a): the request the form makes and the payload shape the result
// needs. The view is computed by the server when asked; nothing here interprets it, and nothing is kept.
import type { EntityTimingQuery, TimingBody, WesternTimingPayload } from '@seshatlas/core';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** The timing payload as the server sends it (plain JSON): the parts the result reads must be there, else the result is not shown. */
export function timingPayload(p: unknown): WesternTimingPayload | null {
  if (!isObj(p) || !isObj(p.options) || !Array.isArray(p.transit) || !isObj(p.natal)) return null;
  const k = p.technique;
  if (!isObj(k) || typeof k.technique !== 'string' || typeof k.target !== 'string') return null;
  return isObj(k.options) && isObj(k.options.place) ? (p as unknown as WesternTimingPayload) : null;
}

/** The typed place: both numbers in range, nothing (the birth place), or the two ways it can be wrong. */
export function readPlace(
  lat: string,
  lon: string,
): { lat: number; lon: number } | null | 'pair' | 'range' {
  const [a, b] = [lat.trim(), lon.trim()];
  if (!a && !b) return null;
  if (!a || !b) return 'pair';
  const [la, lo] = [Number(a), Number(b)];
  return Number.isFinite(la) && Number.isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180
    ? { lat: la, lon: lo }
    : 'range';
}

export type TimingForm = {
  technique: EntityTimingQuery['technique'];
  target: string;
  body: TimingBody | '';
  /** The number of a listed crossing (a planetary return), blank for the nearest. */
  pass: number | null;
  place: { lat: number; lon: number } | null;
};

/** The query of one Compute. The target is sent as typed (trimmed) and left out when empty: the server answers `target_required`. */
export function timingQuery(f: TimingForm): EntityTimingQuery {
  const planetary = f.technique === 'planetary-return';
  const target = f.target.trim();
  return {
    technique: f.technique,
    ...(target && { target }),
    ...(planetary && f.body && { body: f.body }),
    ...(planetary && f.pass !== null && { pass: f.pass }),
    ...(f.place && { lat: f.place.lat, lon: f.place.lon }),
  };
}

/** `2026-06-15T04:53:42.123Z` as `2026-06-15 04:53:42 UTC` (the moment the render of the core shows). */
export const momentOf = (ts: string): string => `${ts.slice(0, 19).replace('T', ' ')} UTC`;
