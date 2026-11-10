// Step tiers and caps of the learners' window route (M8.5 L1, ADR-0089 decisions 2 and 3, ADR-0094). Pure constants and two small
// functions, shared by the server (which plans and serves a window) and its error-budget test (which proves the steps). They
// are code, not pack data: the error budget is only proved at these steps, so no request chooses its own.
import type { BackendBody } from '../providers/ephemeris.js';

/** Moon, nodes and Lilith move fast: 6 hours up to a month, 12 hours up to a year (True Lilith at 24 hours is over the budget). */
export const FAST_BODIES: ReadonlySet<BackendBody> = new Set<BackendBody>([
  'moon',
  'mean_node',
  'true_node',
  'mean_lilith',
  'true_lilith',
]);
export const FAST_STEP_HOURS = 6;
export const FAST_STEP_LONG_HOURS = 12;
/** The longest window that keeps the 6 hour fast tier, in days. */
export const FAST_SHORT_DAYS = 31;
/** The Sun, the planets, Chiron and the asteroids: one node a day. */
export const SLOW_STEP_HOURS = 24;

/** The step of one body's nodes in days, for a window of `spanDays`. */
export const bodyStepDays = (body: BackendBody, spanDays: number): number =>
  (FAST_BODIES.has(body)
    ? spanDays <= FAST_SHORT_DAYS
      ? FAST_STEP_HOURS
      : FAST_STEP_LONG_HOURS
    : SLOW_STEP_HOURS) / 24;

/** Asc, MC, Vertex and cusps along time: 4 minutes up to latitude 60, 2 up to 66, 1 above (the curvature rule decides the rest). */
export const houseStepMinutes = (lat: number): 1 | 2 | 4 =>
  Math.abs(lat) <= 60 ? 4 : Math.abs(lat) <= 66 ? 2 : 1;

/** Along a latitude axis: one node every half degree from 60 S to 60 N. */
export const LATITUDE_STEP_DEG = 0.5;
export const LATITUDE_FROM_DEG = -60;
export const LATITUDE_TO_DEG = 60;

/** Nodes of a uniform grid over `span` with `step` (same unit): both ends are covered, so the last node is at or past the end. */
export const gridCount = (span: number, step: number): number =>
  Math.max(2, Math.ceil(span / step - 1e-9) + 1);

export const LEARN_LIMITS = Object.freeze({
  /** Swiss calls (body nodes plus houses nodes) one request may cost: about 20 ms quiet, 48 ms loaded (ADR-0089). */
  swiss_calls: 6000,
  /** Numbers in one response (nodes, speeds and axes); with 1e-6 rounding about 650 KB. */
  numbers: 60_000,
  /** The event loop gets a turn after this many calls. */
  slice_calls: 500,
  /** The longest window of interpolated house nodes along time. */
  house_hours: 36,
  /** The longest window of bodies (and of whole-day house nodes along a date axis), in days. */
  body_days: 366,
  /** The most instants one flow request reads. */
  instants: 64,
});
