// Pure tween helpers (plan 6.4, 7): easing and interpolation, no randomness, no clock. The caller passes elapsed time
// (from the frame loop). When motion is reduced the duration is 0, so the value is the target at once.
export type Ease = (t: number) => number;

export const easings = {
  linear: (t) => t,
  easeOut: (t) => 1 - (1 - t) ** 3,
  easeInOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
} satisfies Record<string, Ease>;

export type EaseName = keyof typeof easings;

export const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

/** The shortest signed turn from one angle to another, in (-180, 180]. For a wheel that must not spin the long way. */
export function shortestTurn(from: number, to: number): number {
  const d = ((((to - from) % 360) + 540) % 360) - 180;
  return d === -180 ? 180 : d;
}

export interface Tween {
  /** The value `elapsedMs` after the start. */
  at(elapsedMs: number): number;
  /** True once `elapsedMs` has reached the end (always, for a jump). */
  done(elapsedMs: number): boolean;
  readonly duration: number;
}

export function makeTween(
  from: number,
  to: number,
  opts: { duration: number; ease?: EaseName; reduced?: boolean },
): Tween {
  const duration = opts.reduced || !(opts.duration > 0) ? 0 : opts.duration;
  const ease = easings[opts.ease ?? 'easeOut'];
  return {
    duration,
    at: (elapsed) =>
      duration === 0 || elapsed >= duration
        ? to
        : lerp(from, to, ease(Math.max(0, elapsed) / duration)),
    done: (elapsed) => duration === 0 || elapsed >= duration,
  };
}
