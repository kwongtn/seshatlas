// A controllable clock for tests of the kit and of the labs built on it (L5, L6). Two clocks, as in a browser: the timers
// run on a monotonic scale (`advance`), the wall clock can be set on its own (`setWall`, an NTP step or a user change) or
// can run ahead while the machine sleeps (`suspend`, timers do not run while it is asleep).
import type { Clock } from './clock.js';

interface Timer {
  id: number;
  due: number;
  fn: () => void;
}

export class FakeClock implements Clock {
  #wall: number;
  #mono = 0;
  #seq = 0;
  #timers: Timer[] = [];
  /** Every `now()` and `after()` call, so a test can assert on how often the clock was used. */
  calls = { now: 0, after: 0 };

  constructor(startMs = 0) {
    this.#wall = startMs;
  }

  now(): number {
    this.calls.now++;
    return this.#wall;
  }

  after(ms: number, fn: () => void): () => void {
    this.calls.after++;
    const timer = { id: ++this.#seq, due: this.#mono + Math.max(0, ms), fn };
    this.#timers.push(timer);
    return () => {
      this.#timers = this.#timers.filter((t) => t.id !== timer.id);
    };
  }

  /** The wall clock without counting a call. */
  get wall(): number {
    return this.#wall;
  }

  /** Timers that are waiting. */
  get pending(): number {
    return this.#timers.length;
  }

  /** The delay of the next timer, in milliseconds from now; undefined when none waits. */
  get nextIn(): number | undefined {
    const next = this.#timers.reduce<number | undefined>(
      (min, t) => (min === undefined || t.due < min ? t.due : min),
      undefined,
    );
    return next === undefined ? undefined : next - this.#mono;
  }

  /** Time passes: the timers that fall due run in order, each seeing the clock at its own due time. */
  advance(ms: number): void {
    const end = this.#mono + ms;
    for (;;) {
      const next = this.#timers
        .filter((t) => t.due <= end)
        .sort((a, b) => a.due - b.due || a.id - b.id)[0];
      if (!next) break;
      this.#timers = this.#timers.filter((t) => t.id !== next.id);
      this.#wall += next.due - this.#mono;
      this.#mono = next.due;
      next.fn();
    }
    this.#wall += end - this.#mono;
    this.#mono = end;
  }

  /** The wall clock is set (forward or back) while the timers keep their own scale. */
  setWall(ms: number): void {
    this.#wall = ms;
  }

  /** The machine sleeps for `ms`: the wall clock moves on, the timers do not run. */
  suspend(ms: number): void {
    this.#wall += ms;
  }
}
