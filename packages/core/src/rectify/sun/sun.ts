// Sun windows for MRE (docs/handoffs/mre-contracts.md section 3, ADR-0102). Built on astronomy-engine, the same library and
// the same call (`SearchRiseSet`) the rest of the app uses; no Node-only import, no clock.
import { Body, Equator, Horizon, Observer, SearchAltitude, SearchRiseSet } from 'astronomy-engine';
import { complement, intersect, normalize, subtract, widen } from '../interval/index.js';
import type { Interval, IntervalSet, SUN_STATE_OPTIONS } from '../types.js';

const RISE = 1;
const SET = -1;
const DAY_MS = 86_400_000;
/** SearchAltitude is asked for at most this many days at a time, so a polar night is crossed in a few calls. */
const SEARCH_CHUNK_DAYS = 400;
/** Altitude of the Sun's centre (no refraction) at which `SearchAltitude` and this file agree on a crossing. */
const sunAltitudeDeg = (ms: number, obs: Observer): number => {
  const date = new Date(ms);
  const eq = Equator(Body.Sun, date, obs, true, true);
  return Horizon(date, obs, eq.ra, eq.dec).altitude;
};

/**
 * Sunrise and sunset (upper limb, with refraction: `SearchRiseSet`) within the 24 h from `dayStartUtcMs`. An event
 * that does not happen in that window is null. When neither happens the Sun stays up or down the whole window: `polar`
 * says which (a property of the window, not a latitude cut).
 */
export function sunriseSunset(
  lat: number,
  lon: number,
  dayStartUtcMs: number,
): { rise: number | null; set: number | null; polar: 'day' | 'night' | null } {
  const obs = new Observer(lat, lon, 0);
  const start = new Date(dayStartUtcMs);
  const rise = SearchRiseSet(Body.Sun, obs, RISE, start, 1)?.date.getTime() ?? null;
  const set = SearchRiseSet(Body.Sun, obs, SET, start, 1)?.date.getTime() ?? null;
  if (rise !== null || set !== null) return { rise, set, polar: null };
  // No crossing in the window: the altitude keeps one sign, so one sample says which. -0.8333 is the rise/set altitude.
  const polar = sunAltitudeDeg(dayStartUtcMs + DAY_MS / 2, obs) > -0.8333 ? 'day' : 'night';
  return { rise, set, polar };
}

/** The instants in `range` where the Sun's centre is above `h` degrees; each crossing is found by `SearchAltitude`
 * (the tests hold it to PARITY.root_found_tolerance_ms). */
function aboveIntervals(obs: Observer, range: Interval, h: number): IntervalSet {
  const out: Interval[] = [];
  let t = range.start;
  let up = sunAltitudeDeg(t, obs) > h;
  let openedAt = t;
  while (t < range.end) {
    const chunkMs = Math.min(range.end - t, SEARCH_CHUNK_DAYS * DAY_MS);
    const hit = SearchAltitude(Body.Sun, obs, up ? SET : RISE, new Date(t), chunkMs / DAY_MS, h);
    if (!hit) {
      t += chunkMs; // no crossing in this chunk (polar day or night): look on
      continue;
    }
    t = Math.max(hit.date.getTime(), t + 1); // always moves forward, even if two crossings fall in one ms
    if (t >= range.end) break;
    if (up) out.push({ start: openedAt, end: t });
    else openedAt = t;
    up = !up;
  }
  if (up) out.push({ start: openedAt, end: range.end });
  return normalize(out);
}

/**
 * The instants of `range` at which the Sun is `dark` (centre below `dark_below_deg`), `light` (above `light_above_deg`) or
 * `dawn_or_dusk` (in between), each edge widened by `marginMin` minutes (so a remembered "it was dark" keeps the twilight
 * the person may not have noticed). Results are clipped to `range`. Cost is about 0.2 ms per day per threshold (`dark` and
 * `light` use one threshold, `dawn_or_dusk` two; 20 years take 1.5 s and 2.9 s): a caller with a long range chunks it by
 * dates with `marginMin: 0`, unions the pieces and widens once (a margin inside a chunk cannot see a state just outside it).
 */
export function sunStateIntervals(a: {
  lat: number;
  lon: number;
  range: Interval;
  state: (typeof SUN_STATE_OPTIONS)[number];
  dark_below_deg: number;
  light_above_deg: number;
  marginMin: number;
}): IntervalSet {
  const { range } = a;
  if (range.end <= range.start) return [];
  const obs = new Observer(a.lat, a.lon, 0);
  let exact: IntervalSet;
  if (a.state === 'light') exact = aboveIntervals(obs, range, a.light_above_deg);
  else if (a.state === 'dark')
    exact = complement(aboveIntervals(obs, range, a.dark_below_deg), range);
  else {
    // A pack that puts dark_below above light_above leaves no twilight: the two states overlap and this one is empty.
    exact = subtract(
      aboveIntervals(obs, range, a.dark_below_deg),
      aboveIntervals(obs, range, a.light_above_deg),
    );
  }
  return intersect(widen(exact, a.marginMin * 60_000), [range]);
}
