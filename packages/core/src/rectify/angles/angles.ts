// Angle kernel for MRE (docs/handoffs/mre-contracts.md section 3, ADR-0102): sidereal time, the Ascendant and Midheaven in closed
// form, and the instants at which one of them (or the Moon) is in a zodiac sign. Built on astronomy-engine (`SiderealTime`,
// `e_tilt`), the library the rest of the app uses. No Node-only import, no clock, no randomness.
//
// Both angles are functions of the local sidereal time `theta` (RAMC) and the true obliquity `eps`, and the Ascendant also of
// the latitude. Inside the polar circle the Ascendant is not a one-to-one function of `theta` any more, so there it is undefined
// (`asc: null`, and `signIntervals` refuses). Every edge is the first whole millisecond at which the angle has reached the
// edge's longitude, so two signs that share an edge share the same instant and a partition of the range stays a partition.
import { e_tilt, MakeTime, SiderealTime } from 'astronomy-engine';
import { engineLongitude } from '../../providers/ephemeris-astronomy.js';
import { intersect, normalize } from '../interval/index.js';
import type { Interval, IntervalSet } from '../types.js';

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
/** Mean rate of sidereal time (degrees per UT ms) and the sidereal day it implies; Newton steps use them, so the exact rate is not needed. */
const SIDEREAL_DEG_PER_MS = 360.98564736629 / DAY_MS;
const SIDEREAL_DAY_MS = 360 / SIDEREAL_DEG_PER_MS;
/** The Moon's mean motion, degrees per ms; only the first guess of a root uses it. */
const MOON_DEG_PER_MS = 13.176396 / DAY_MS;
/**
 * The Ascendant is defined for |latitude| up to here. The polar circle is at 90 - obliquity = 66.55 to 66.56 degrees over 1900-2030;
 * the constant keeps clear of it, where the Ascendant moves through half the ecliptic in seconds.
 */
export const ASC_MAX_ABS_LAT = 66.5;

const norm360 = (x: number): number => ((x % 360) + 360) % 360;
const wrap180 = (x: number): number => norm360(x + 180) - 180;
const clamp1 = (x: number): number => Math.max(-1, Math.min(1, x));

/** Greenwich sidereal time in degrees [0, 360). It is the APPARENT sidereal time (`SiderealTime`: mean time plus the equation of the equinoxes, up to 0.005 degrees), which is what the Swiss houses use. */
export function gmstDeg(ms: number): number {
  return norm360(SiderealTime(new Date(ms)) * 15);
}

/** True obliquity of the ecliptic at `ms`, degrees. Cached by astronomy-engine for the instant `SiderealTime` just asked about. */
const obliquityDeg = (ms: number): number => e_tilt(MakeTime(new Date(ms))).tobl;

const ascLon = (theta: number, lat: number, eps: number): number =>
  norm360(
    Math.atan2(
      Math.cos(theta * RAD),
      -(Math.sin(theta * RAD) * Math.cos(eps * RAD) + Math.tan(lat * RAD) * Math.sin(eps * RAD)),
    ) / RAD,
  );
const mcLon = (theta: number, eps: number): number =>
  norm360(Math.atan2(Math.sin(theta * RAD), Math.cos(theta * RAD) * Math.cos(eps * RAD)) / RAD);

/** The sidereal time at which the Midheaven is at ecliptic longitude `lambda`. */
const thetaOfMc = (lambda: number, eps: number): number =>
  norm360(Math.atan2(Math.sin(lambda * RAD) * Math.cos(eps * RAD), Math.cos(lambda * RAD)) / RAD);

/** The sidereal time at which the Ascendant is at `lambda`: A cos(theta) + B sin(theta) = C has two roots, the other one is the descending point. */
function thetaOfAsc(lambda: number, lat: number, eps: number): number {
  const l = lambda * RAD;
  const a = Math.cos(l);
  const b = Math.cos(eps * RAD) * Math.sin(l);
  const c = -Math.tan(lat * RAD) * Math.sin(eps * RAD) * Math.sin(l);
  const base = Math.atan2(b, a);
  const d = Math.acos(clamp1(c / Math.hypot(a, b)));
  const roots = [norm360((base + d) / RAD), norm360((base - d) / RAD)];
  const miss = (t: number): number => Math.abs(wrap180(ascLon(t, lat, eps) - lambda));
  return (miss(roots[0] as number) <= miss(roots[1] as number) ? roots[0] : roots[1]) as number;
}

/**
 * Ecliptic longitudes of the Ascendant and Midheaven (tropical, of date, degrees [0, 360)) at the instant `ms` for a place
 * (latitude north positive, longitude east positive). `asc` is null where it is undefined: inside the polar circle (|lat| above `ASC_MAX_ABS_LAT`).
 */
export function ascMc(ms: number, lat: number, lon: number): { asc: number | null; mc: number } {
  const theta = norm360(gmstDeg(ms) + lon);
  const eps = obliquityDeg(ms);
  return {
    asc: Math.abs(lat) > ASC_MAX_ABS_LAT ? null : ascLon(theta, lat, eps),
    mc: mcLon(theta, eps),
  };
}

/**
 * The first whole ms at which `reached` (increasing through zero: negative before, not negative after) holds, searched from
 * `guess`, which is within a few ms of the root. Walking by single ms makes the result independent of where the search began.
 */
function firstMs(reached: (t: number) => number, guess: number): number {
  let t = Math.round(guess);
  for (let i = 0; i < 64 && reached(t) < 0; i++) t++;
  for (let i = 0; i < 64 && reached(t - 1) >= 0; i++) t--;
  return t;
}

function checkSign(sign: number, marginDeg: number): void {
  if (!Number.isInteger(sign) || sign < 0 || sign > 11)
    throw new RangeError('sign must be an integer from 0 (Aries) to 11 (Pisces)');
  if (!Number.isFinite(marginDeg) || marginDeg < 0)
    throw new RangeError('marginDeg must be a finite number of degrees, zero or more');
}

/**
 * The instants of `range` at which the Ascendant or Midheaven is in zodiac sign `sign` (0 Aries to 11 Pisces), the sign
 * widened by `marginDeg` degrees of ecliptic longitude on each side (a remembered sign near its edge). Edges are found on
 * the sidereal time by Newton's method from the closed-form inverse, then settled to the first whole ms (the test holds them to
 * `PARITY.root_found_tolerance_ms`). Throws `RangeError` for `asc` at a latitude where it is undefined: check `ascMc(...).asc` or `ASC_MAX_ABS_LAT` first.
 */
export function signIntervals(a: {
  body: 'asc' | 'mc';
  sign: number;
  lat: number;
  lon: number;
  range: Interval;
  marginDeg: number;
}): IntervalSet {
  const { body, sign, lat, lon, range, marginDeg } = a;
  checkSign(sign, marginDeg);
  if (body === 'asc' && !(Math.abs(lat) <= ASC_MAX_ABS_LAT))
    throw new RangeError(`the Ascendant is undefined above ${ASC_MAX_ABS_LAT} degrees of latitude`);
  if (range.end <= range.start) return [];
  const widthLon = 30 + 2 * marginDeg;
  if (widthLon >= 360) return [{ start: range.start, end: range.end }];
  const target = (lambda: number, eps: number): number =>
    body === 'asc' ? thetaOfAsc(lambda, lat, eps) : thetaOfMc(lambda, eps);
  const lo = norm360(30 * sign - marginDeg);
  const hi = norm360(30 * sign + 30 + marginDeg);
  /** Negative until the sidereal time has reached the longitude's target, then not negative. */
  const reached =
    (lambda: number) =>
    (t: number): number =>
      wrap180(norm360(gmstDeg(t) + lon) - target(lambda, obliquityDeg(t)));
  const reachedLo = reached(lo);
  const reachedHi = reached(hi);
  /** Newton on the sidereal time from `guess`, the first whole ms of the crossing. */
  const crossing = (f: (t: number) => number, guess: number): number => {
    let t = guess;
    for (let i = 0; i < 12; i++) {
      const step = -f(t) / SIDEREAL_DEG_PER_MS;
      t += step;
      if (Math.abs(step) < 0.25) break;
    }
    return firstMs(f, t);
  };
  // The band repeats every sidereal day. Begin at the crossing of `lo` at or before the range start, so a band that is
  // already running at the start is not lost.
  const eps0 = obliquityDeg(range.start);
  const bandMs = norm360(target(hi, eps0) - target(lo, eps0)) / SIDEREAL_DEG_PER_MS;
  const since = norm360(norm360(gmstDeg(range.start) + lon) - target(lo, eps0));
  const out: Interval[] = [];
  let guess = range.start - since / SIDEREAL_DEG_PER_MS;
  for (let k = 0; k < 400_000; k++) {
    const start = crossing(reachedLo, guess);
    if (start >= range.end) break;
    const end = crossing(reachedHi, start + bandMs);
    if (end > start) out.push({ start, end });
    guess = start + SIDEREAL_DAY_MS;
  }
  return intersect(normalize(out), [{ start: range.start, end: range.end }]);
}

/**
 * The instants of `range` at which the Moon is in zodiac sign `sign` (0 Aries to 11 Pisces), widened by `marginDeg` degrees on each side.
 * Capability `ephemeris.astronomy`: the apparent geocentric tropical longitude of date of astronomy-engine (the default backend of
 * the app), which differs from the Swiss one by up to 0.0183 degrees (about 2 minutes of an ingress, ADR-0051). The Moon never moves
 * backwards, so each ingress is a single crossing; edges are found by a secant search and settled to the first whole ms.
 */
export function moonSignIntervals(a: {
  sign: number;
  range: Interval;
  marginDeg: number;
}): IntervalSet {
  const { sign, range, marginDeg } = a;
  checkSign(sign, marginDeg);
  if (range.end <= range.start) return [];
  const widthLon = 30 + 2 * marginDeg;
  if (widthLon >= 360) return [{ start: range.start, end: range.end }];
  const lo = norm360(30 * sign - marginDeg);
  const hi = norm360(30 * sign + 30 + marginDeg);
  const moon = (t: number): number => engineLongitude('moon', t);
  /** Negative until the Moon has reached `lambda`, then not negative (valid within half a turn of the crossing). */
  const reached =
    (lambda: number) =>
    (t: number): number =>
      wrap180(moon(t) - lambda);
  /** The first whole ms at or after `from` at which the Moon is at `lambda`, `from` being no more than a turn before it. */
  const next = (lambda: number, from: number): number => {
    const f = reached(lambda);
    // A first guess at the mean motion lands within some 50 degrees of the root, then one Newton step and secant steps.
    let t0 = from + norm360(lambda - moon(from)) / MOON_DEG_PER_MS;
    let f0 = f(t0);
    let t1 = t0 - f0 / MOON_DEG_PER_MS;
    let f1 = f(t1);
    for (let i = 0; i < 20 && Math.abs(f1) > 1e-9; i++) {
      const slope = (f1 - f0) / (t1 - t0);
      const step = slope > 0 ? -f1 / slope : -f1 / MOON_DEG_PER_MS;
      t0 = t1;
      f0 = f1;
      t1 += step;
      f1 = f(t1);
      if (Math.abs(step) < 0.25) break;
    }
    return firstMs(f, t1);
  };
  const out: Interval[] = [];
  let t = range.start;
  if (norm360(moon(t) - lo) < widthLon) {
    const end = next(hi, t);
    out.push({ start: range.start, end });
    t = end;
  }
  for (let k = 0; k < 400_000 && t < range.end; k++) {
    const start = next(lo, t);
    if (start >= range.end) break;
    const end = next(hi, start);
    out.push({ start, end });
    t = end;
  }
  return intersect(normalize(out), [{ start: range.start, end: range.end }]);
}
