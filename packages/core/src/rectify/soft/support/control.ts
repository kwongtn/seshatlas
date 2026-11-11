// MRE soft/support: the shifted-window control (brief SO5). The same rules are counted for copies of each window moved every 20
// minutes either side, up to two hours (twelve copies, the cap of `TimeWindow.support.control`). If the rules hold as often for a
// copy as for the window, the rules say little about where in time the window is.
import type { Interval } from '../../types.js';

export const CONTROL_STEP_MIN = 20;
export const CONTROL_STEPS_PER_SIDE = 6;
/** -120, -100 ... -20, 20 ... 120. */
export const CONTROL_SHIFTS_MIN: readonly number[] = Array.from(
  { length: 2 * CONTROL_STEPS_PER_SIDE + 1 },
  (_, i) => (i - CONTROL_STEPS_PER_SIDE) * CONTROL_STEP_MIN,
).filter((m) => m !== 0);

/** The window moved by `minutes`; the width is the same. */
export const shiftedWindow = (w: Interval, minutes: number): Interval => ({
  start: w.start + minutes * 60_000,
  end: w.end + minutes * 60_000,
});
